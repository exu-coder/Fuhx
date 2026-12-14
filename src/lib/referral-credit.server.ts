import { z } from 'zod';
import { queueRpc } from './like-queue.server';

const pendingSchema = z.array(z.object({
  id: z.number().int().positive(), referrer_id: z.string().uuid(),
  telegram_id: z.string().regex(/^\d{3,20}$/), amount: z.coerce.number().positive(),
  deposit_id: z.number().int().positive(),
}));

/** Durable outbox: snapshot target/amount in SQL, credit and receipt atomically in Firebase,
 * then acknowledge SQL. Parallel calls and lost responses reuse the same receipt. */
export async function flushReferralCredits(filter: { referrer?: string; buyer?: string } = {}) {
  const rows = pendingSchema.parse(await queueRpc('pending_referral_credits', {
    _referrer: filter.referrer ?? null, _buyer: filter.buyer ?? null,
  }));
  if (!rows.length) return { credited: 0 };
  const { fbCreditBalance } = await import('./firebase.server');
  let credited = 0;
  let failed = false;
  for (const row of rows) {
    try {
      const result = await fbCreditBalance(row.telegram_id, row.amount, `ref-dep-${row.deposit_id}`);
      if (!result.ok) throw new Error('Referral wallet credit unavailable');
      await queueRpc('finish_referral_credit', { _id: row.id });
      credited++;
    } catch {
      // Keep pending; do not drop other referrers' credits when one wallet is unavailable.
      failed = true;
      console.error('Referral commission remains pending', row.id);
    }
  }
  if (failed) throw new Error('Referral credit pending retry');
  return { credited };
}

/** A referral outage never turns an already-paid deposit into a failed checkout. */
export async function flushDepositReferrals(buyer: string) {
  try { await flushReferralCredits({ buyer }); }
  catch { console.error('Deposit referral credit pending recovery'); }
}