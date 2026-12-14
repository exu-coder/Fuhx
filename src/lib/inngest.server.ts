import { Inngest } from 'inngest';
import { serve } from 'inngest/edge';
import { z } from 'zod';
import { processTcpOperation, recoverTcpCharges, wakeTcp } from './tcp-bot.server';
import { queueRpc, executeQueueAttempt, settleQueueJob, flushQueueRefunds, wakeLikeQueue } from './like-queue.server';

/** Construct inside the route request: signing secrets are never read at module scope. */
export function inngestHandler(signingKey: string) {
  const client = new Inngest({ id: 'arafat-like-queue', signingKey, isDev: false });
  const drain = client.createFunction({
    id: 'serialized-like-dispatch', retries: 0,
    onFailure: async ({ event }) => {
      const owner = event.data.event.id;
      if (!owner) return;
      const state = await queueRpc('recover_like_queue_owner', { _owner: owner });
      if (state === 'recoverable') await wakeLikeQueue();
      if (state === 'uncertain') {
        const { logAlert } = await import('./alerts.server');
        await logAlert(null, 'like_queue_uncertain', { action: 'Verify active delivery before releasing queue' });
      }
    },
    concurrency: { limit: 1, scope: 'env', key: '"arafat-global-likes"' },
    triggers: [{ event: 'arafat/likes.wake' }],
  }, async ({ event, step }) => {
    if (!event.id) throw new Error('Dispatcher event identity is missing');
    const owner = event.id;
    // Bounded run size, not a time gap. Every step makes at most one 60s provider call.
    for (let n = 0; n < 100; n++) {
      const raw = await step.run(`claim-${n}`, () => queueRpc('claim_like_queue_job', { _owner: owner }));
      if (!raw) return { drained: n };
      const j = z.object({ id: z.string().uuid(), blocked: z.boolean().optional(), status: z.string().optional(), kind: z.string().optional() }).parse(raw);
      if (j.blocked) return { blocked: true };
      let flags = { unavailable: false, cancelled: false, failed: false };
      if (j.status === 'ready' || j.status === 'failed_attempt') {
        flags = await step.run(`attempt-${j.id}-1`, () => executeQueueAttempt(j.id, owner));
        if (flags.unavailable && j.kind === 'test') flags = { unavailable: false, cancelled: true, failed: false };
        if (flags.failed && j.kind !== 'test' && j.status !== 'failed_attempt') {
          flags = await step.run(`attempt-${j.id}-2`, () => executeQueueAttempt(j.id, owner));
        }
      }
      const result = await step.run(`settle-${j.id}`, () => settleQueueJob(j.id, owner, flags));
      if (result && typeof result === 'object' && 'waiting' in result) return { waiting: true };
      await step.run(`refund-${j.id}`, () => flushQueueRefunds());
    }
    await step.run('continue-draining', () => wakeLikeQueue());
    return { continued: true };
  });
  const reset = client.createFunction({ id: 'reset-like-day', retries: 3,
    triggers: [{ cron: '0 22 * * *' }] }, async ({ step }) => {
    await step.run('reset-day-and-pair', () => queueRpc('reset_like_queue_day'));
    await step.run('wake-carried-orders', () => wakeLikeQueue());
    return { reset: true };
  });
  const daily = client.createFunction({ id: 'enqueue-daily-auto-likes', retries: 3,
    triggers: [{ cron: '30 22 * * *' }] }, async ({ step }) => {
    await step.run('settle-small-remainders', async () => (await import('./money.server')).settleAutoLikeRemainders());
    const count = await step.run('enqueue-once-per-day', () => queueRpc('enqueue_daily_like_jobs'));
    await step.run('wake-daily-queue', () => wakeLikeQueue());
    return { enqueued: count };
  });
  // Low-frequency reconciliation recovers lost wake events and external refunds, not provider calls.
  const recover = client.createFunction({ id: 'queue-reconciliation', retries: 3,
    triggers: [{ cron: '15 * * * *' }] }, async ({ step }) => {
    await step.run('recover-refunds', () => flushQueueRefunds());
    await step.run('recover-referral-credits', async () => (await import('./referral-credit.server')).flushReferralCredits());
    await step.run('settle-small-remainders', async () => (await import('./money.server')).settleAutoLikeRemainders());
    await step.run('daily-autolike-report', async () => (await import('./autolike-report.server')).reportDailyAutoLike().catch(() => ({ skipped: 'error' })));
    await step.run('daily-autolike-miss-monitor', async () => (await import('./autolike-report.server')).monitorAutoLikeMiss().catch(() => ({ skipped: 'error' })));
    await step.run('purge-old-devices', async () => (await import('./device-purge.server')).purgeOldDevices().catch(() => ({ purged: 0, skipped: true })));
    return step.run('wake-pending-only', async () => {
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { count, error } = await supabaseAdmin.from('like_delivery_queue').select('id', { count: 'exact', head: true }).in('status', ['pending', 'ready', 'failed_attempt', 'settling']);
      if (error) throw new Error('Queue reconciliation failed');
      if (count) await wakeLikeQueue();
      return { pending: count ?? 0 };
    });
  });
  const tcp = client.createFunction({id:'tcp-dispatch',retries:0,concurrency:{limit:1,scope:'env',key:'"arafat-tcp"'},triggers:[{event:'arafat/tcp.wake'}]},async({step})=>{
    for(let n=0;n<50;n++){
      const id=await step.run(`tcp-claim-${n}`,async()=>{const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {data,error}=await db.from('tcp_operations').select('id').eq('status','pending').order('created_at').limit(1).maybeSingle();if(error)throw new Error('TCP dispatch unavailable');return data?.id??null;});
      if(!id)return {drained:n};const result=await step.run(`tcp-call-${id}`,()=>processTcpOperation(id));if('skipped'in result)return {blocked:true};
    }
    await step.run('tcp-continue',()=>wakeTcp());return {continued:true};
  });
  const tcpRecovery=client.createFunction({id:'tcp-reconciliation',retries:3,triggers:[{cron:'35 * * * *'}]},async({step})=>{
    await step.run('tcp-charges',()=>recoverTcpCharges());await step.run('tcp-pending',async()=>{const {supabaseAdmin:db}=await import('@/integrations/supabase/client.server');const {count,error}=await db.from('tcp_operations').select('id',{count:'exact',head:true}).eq('status','pending');if(error)throw new Error('TCP reconciliation unavailable');if(count)await wakeTcp();});
  });
  // Owner alert only: reports like orders stuck in processing; never refunds or resends.
  const stuck = client.createFunction({ id: 'stuck-order-alert', retries: 2,
    triggers: [{ cron: '0 */12 * * *' }] }, async ({ step }) =>
    step.run('alert-stuck-orders', async () => (await import('./stuck-orders.server')).alertStuckOrders()));
  // Auto-retry: every 10 min, re-attempt delivery once per stuck order (deliverDirect + settle RPC); result posted to the owner log bot.
  const stuckRecovery = client.createFunction({ id: 'stuck-order-recovery', retries: 2,
    triggers: [{ cron: '*/10 * * * *' }] }, async ({ step }) =>
    step.run('recover-stuck-orders', async () => (await import('./stuck-orders.server')).recoverStuckOrders()));
  return serve({ client, functions: [drain, reset, daily, recover, tcp, tcpRecovery, stuck, stuckRecovery] });
}