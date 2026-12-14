import { parseSmsResponse, SMS_TIMEOUT_MS } from './sms-rules';

/** Shared SMS send flow (website + public API): reserve (server-priced, reseller-aware) → gateway → settle/refund. */
export async function runSms(userId: string, number: string, message: string, requestKey: string) {
  const key = process.env['SMS_API_KEY']; if (!key) throw new Error('SMS is not configured');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const db = supabaseAdmin as any;
  const { data: c, error: ce } = await db.from('sms_config').select('*').eq('id', 1).single();
  if (ce || !c) throw new Error('SMS unavailable');
  const { data: row, error } = await db.rpc('reserve_sms', { _user: userId, _key: requestKey, _number: number, _msg: message });
  if (error) throw new Error(error.message.includes('INSUFFICIENT') ? 'Insufficient balance' : error.message.includes('MAINTENANCE') ? 'Custom SMS is under maintenance' : 'SMS could not be started');
  let m = row as any;
  if (m.status === 'awaiting_charge') {
    const { fbDeductBalance } = await import('./firebase.server');
    const { isCreditUser } = await import('./credit.server');
    const r = await fbDeductBalance(m.telegram_id, Number(m.price), `sms-${m.id}`, await isCreditUser(userId)).catch(() => ({ ok: false }));
    const s = await db.rpc('settle_sms', { _id: m.id, _status: r.ok ? 'charged' : 'charge_failed', _resp: null }); m = s.data;
    if (!r.ok) throw new Error('Insufficient balance');
  }
  if (m.status !== 'charged') return { status: m.status as string, price: Number(m.price), id: m.id as string };
  let outcome: 'sent' | 'rejected' | 'uncertain' = 'uncertain'; let body = '';
  try {
    const url = new URL(c.api_url); url.searchParams.set('key', key); url.searchParams.set('number', number); url.searchParams.set('msg', message);
    const res = await fetch(url, { signal: AbortSignal.timeout(SMS_TIMEOUT_MS) }); body = (await res.text()).slice(0, 2000);
    outcome = parseSmsResponse(res.status, body, c.success_field);
  } catch { outcome = 'uncertain'; body = 'timeout_or_network'; }
  if (outcome === 'rejected' && m.telegram_id) {
    const { fbCreditBalance } = await import('./firebase.server');
    const r = await fbCreditBalance(m.telegram_id, Number(m.price), `sms-refund-${m.id}`).catch(() => ({ ok: false }));
    if (!r.ok) outcome = 'uncertain';
  }
  const final = outcome === 'sent' ? 'sent' : outcome === 'rejected' ? 'refunded' : 'uncertain';
  await db.rpc('settle_sms', { _id: m.id, _status: final, _resp: body });
  { const { tgLog } = await import('./tg-log.server'); await tgLog('Custom SMS order', { Number: number, Price: `৳${m.price}`, Status: final }, userId).catch(() => undefined); }
  if (final === 'uncertain') await db.from('admin_audit_log').insert({ admin_id: userId, action: 'sms_uncertain', target: m.id, details: {} }).then(() => undefined, () => undefined);
  return { status: final, price: Number(m.price), id: m.id as string };
}

/** Price the caller pays per SMS (reseller rate never above normal). */
export async function smsPriceFor(userId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const db = supabaseAdmin as any;
  const [{ data: c }, { data: r }] = await Promise.all([
    db.from('sms_config').select('price,reseller_price,maintenance').eq('id', 1).single(),
    db.from('tcp_resellers').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  const normal = Number(c?.price ?? 1);
  const reseller = !!r;
  return { price: reseller ? Math.min(Number(c?.reseller_price ?? normal), normal) : normal, normal, reseller, maintenance: !!c?.maintenance };
}
