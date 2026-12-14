import { z } from 'zod';
import { likeDeliveryUrl } from './api-rules';
import { isLikeLimitResponse, LIKE_API_TIMEOUT_MS, normalizeLikeResponseMap, parseLikeBody, parseLikeResponse, quotaDay } from './rules';

export const queueJobSchema = z.object({
  id: z.string().uuid(), kind: z.enum(['order', 'subscription', 'test']), status: z.string(),
  attempt: z.number(), telegram_id: z.string().nullable(), external_refund: z.coerce.number(),
  order_id: z.number().nullable(), refund_done: z.boolean(), blocked: z.boolean().optional(),
});

export async function queueRpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  // Dynamic RPC names share a checked runtime boundary; generated types cover table reads below.
  const { data, error } = await (supabaseAdmin as unknown as {
    rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  }).rpc(name, args);
  if (error) throw new Error(`Queue operation failed: ${name}`);
  return data;
}

/**
 * Sends one Inngest event. Self-hosted: set INNGEST_EVENT_KEY (sent straight to Inngest).
 * On Lovable: falls back to the Lovable connector gateway (LOVABLE_API_KEY + INNGEST_API_KEY).
 */
export async function sendInngestEvent(name: string) {
  const eventKey = process.env['INNGEST_EVENT_KEY'];
  let response: Response;
  if (eventKey) {
    response = await fetch(`https://fflikesbd.shop/e/${encodeURIComponent(eventKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, data: {} }), signal: AbortSignal.timeout(10000),
    });
  } else {
    const key = process.env['LOVABLE_API_KEY'];
    const connection = process.env['INNGEST_API_KEY'];
    if (!key || !connection) throw new Error('Inngest is not configured');
    response = await fetch('https://fflikesbd.shop/inngest/e/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'X-Connection-Api-Key': connection, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, data: {} }),
      signal: AbortSignal.timeout(10000),
    });
  }
  // Provider errors may contain echoed credentials; never log unredacted bodies.
  if (!response.ok) throw new Error(`Inngest event delivery failed [${response.status}]`);
}

/** Wake contains no UID, API URL, payment data or credentials. Failed sends leave durable jobs intact. */
export async function wakeLikeQueue() {
  await sendInngestEvent('arafat/likes.wake');
}

export async function enqueueLikeJob(input: {
  key: string; kind: 'order' | 'subscription' | 'test'; uid: string; likes: number;
  source: string; orderId?: number; subId?: string; telegramId?: string; targetApi?: string;
}, wake = true) {
  const result = await queueRpc('enqueue_like_delivery', {
    _key: input.key, _kind: input.kind, _uid: input.uid, _requested: input.likes, _source: input.source,
    _order: input.orderId ?? null, _sub: input.subId ?? null,
    _telegram: input.telegramId ?? null, _target: input.targetApi ?? null,
  });
  if (!result) return null;
  const id = z.string().uuid().parse(result);
  if (wake) await wakeLikeQueue().catch(async () => {
    const { logAlert } = await import('./alerts.server');
    await logAlert(null, 'like_queue_wake_failed', { job: id }).catch(() => undefined);
  });
  return id;
}

/** Only the serialized dispatcher calls this. The URL never enters durable step output. */
export async function executeQueueAttempt(jobId: string, owner: string) {
  const selection = await queueRpc('begin_like_queue_attempt', { _job: jobId, _owner: owner });
  if (!selection) throw new Error('Queue attempt cannot be replayed; review the active job');
  if (typeof selection === 'object' && 'cancelled' in selection) return { cancelled: true, unavailable: false, failed: false };
  if (typeof selection === 'object' && 'unavailable' in selection) return { unavailable: true, cancelled: false, failed: false };
  const a = z.object({ url: z.string().url(), uid: z.string(), requested: z.number(), attempt: z.number() }).parse(selection);
  let ok = false, delivered = 0, body: Record<string, unknown> | null = null, note = 'API request failed or timed out';
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: mapRow } = await supabaseAdmin.from('settings').select('value').eq('key', 'like_response_map').maybeSingle();
  const map = normalizeLikeResponseMap(mapRow?.value);
  // Resolve immutable region from the owning order on EVERY attempt, including failover.
  const { data: job, error: jobError } = await supabaseAdmin.from('like_delivery_queue').select('order_id').eq('id', jobId).single();
  if (jobError || !job) throw new Error('Could not resolve delivery region');
  let server = 'BD';
  if (job.order_id) {
    const { data: order, error } = await supabaseAdmin.from('orders').select('server_name').eq('id', job.order_id).single();
    if (error || !order) throw new Error('Could not resolve delivery region');
    server = order.server_name;
  }
  try {
    const url = likeDeliveryUrl(a.url, a.uid, a.requested, server);
    const response = await fetch(url, { signal: AbortSignal.timeout(LIKE_API_TIMEOUT_MS) });
    const text = await response.text();
    // Provider may send concatenated JSON objects; never persist arbitrary provider text.
    const raw: unknown = parseLikeBody(text);
    if (isLikeLimitResponse(response.status, raw)) {
      // Limit over: close instant orders until the 04:00 quota reset; packages keep queueing.
      await supabaseAdmin.from('settings').upsert({ key: 'like_limit_hit', value: { day: quotaDay() } as never }, { onConflict: 'key' });
    }
    const outcome = response.ok ? parseLikeResponse(raw, map) : null;
    // Unparseable or failing-status responses count as api_failed and follow partner failover.
    ok = !!outcome && outcome.kind !== 'api_failed';
    delivered = ok && outcome ? outcome.delivered : 0;
    if (raw && typeof raw === 'object') {
      const values = raw as Record<string, unknown>;
      // Only numeric counters; even a provider embedding its API URL in status cannot leak it.
      body = Object.fromEntries([map.given_field, map.before_field, map.after_field, map.status_field, map.token_success_field, map.token_sent_field]
        .flatMap(k => { const v = values[k]; return (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && /^\d+$/.test(v)) ? [[k, Number(v)]] : []; }));
    }
    note = !response.ok ? `API error ${response.status}` : !ok ? 'API response not recognized' : delivered ? `Delivered ${delivered} likes` : 'API sent 0 likes';
  } catch { /* Ambiguous network failure follows the owner's single partner failover policy. */ }
  // If this write fails the job remains calling, blocking every later provider call. Never replay it.
  await queueRpc('record_like_queue_attempt', { _job: jobId, _owner: owner, _attempt: a.attempt,
    _ok: ok, _delivered: delivered, _body: body, _note: note });
  return { failed: !ok, unavailable: false, cancelled: false };
}

export async function settleQueueJob(jobId: string, owner: string, flags?: { unavailable?: boolean; cancelled?: boolean }) {
  return await queueRpc('finish_like_queue_job', { _job: jobId, _owner: owner,
    _unavailable: flags?.unavailable ?? false, _cancelled: flags?.cancelled ?? false });
}

/** Refunds retry independently; API calls are never replayed to retry a Firebase credit. */
export async function flushQueueRefunds() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('like_delivery_queue').select('id,telegram_id,order_id,external_refund')
    .eq('status', 'completed').eq('refund_done', false).gt('external_refund', 0).limit(100);
  if (error) throw new Error('Could not read queued refunds');
  const { fbCreditBalance } = await import('./firebase.server');
  for (const j of data ?? []) {
    if (!j.telegram_id || !j.order_id) continue;
    await fbCreditBalance(j.telegram_id, Number(j.external_refund), `order-${j.order_id}-refund`);
    const { error: updateError } = await supabaseAdmin.from('like_delivery_queue').update({ refund_done: true }).eq('id', j.id);
    if (updateError) throw new Error('Refund confirmation needs retry');
  }
}

export async function enqueueSubscription(subId: string, source: 'first' | 'daily' | 'manual' | 'retry', wake = true) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: s, error } = await supabaseAdmin.from('auto_like_subscriptions').select('player_uid,likes_left,status').eq('id', subId).single();
  if (error || !s || s.status !== 'active' || s.likes_left <= 0) return { delivered: 0, left: 0, queued: false };
  // Packages from different buyers on one UID run oldest first; only the first in line may use the UID's daily limit.
  const { data: head, error: headError } = await supabaseAdmin.rpc('auto_like_uid_head', { _uid: s.player_uid });
  if (headError) throw new Error('Queue check unavailable');
  if (head && head !== subId) return { delivered: 0, left: s.likes_left, queued: false, note: 'Waiting: an earlier package on this UID runs first' };
  const job = await enqueueLikeJob({ key: `${source}:${subId}:${quotaDay()}`, kind: 'subscription', uid: s.player_uid,
    likes: Math.min(220, s.likes_left), source, subId }, wake);
  return { delivered: 0, left: s.likes_left, queued: !!job, note: job ? 'Queued' : 'Package is not active' };
}