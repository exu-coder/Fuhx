import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Admin deposit approval that credits Firebase for Telegram-linked users, wallet otherwise. */
export const approveDeposit = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminGate } = await import('./admin.server');
    await requireAdminGate(context).catch(() => { throw new Error('Admins only'); });
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: dep } = await supabaseAdmin
      .from('deposits').select('user_id,amount,status').eq('id', data.id).single();
    if (!dep || dep.status !== 'pending') throw new Error('Deposit is not pending.');
    const { data: prof } = await supabaseAdmin
      .from('profiles').select('telegram_id').eq('id', dep.user_id).maybeSingle();
    if (prof?.telegram_id) {
      const { data: approved, error } = await supabaseAdmin.rpc('approve_deposit_telegram', { _id: data.id });
      if (error) throw new Error(error.message);
      if (!approved) throw new Error('Deposit is not pending.');
      const { fbCreditBalance } = await import('./firebase.server');
      await fbCreditBalance(prof.telegram_id, Number(dep.amount), `dep-${data.id}`);
    } else {
      const { error } = await context.supabase.rpc('approve_deposit', { _id: data.id });
      if (error) throw new Error(error.message);
    }
    await (await import('./referral-credit.server')).flushDepositReferrals(dep.user_id);
    const { tgLog } = await import('./tg-log.server');
    await tgLog(`Deposit #${data.id} approved`, { Amount: `৳${dep.amount}`, Credited: prof?.telegram_id ? 'Telegram balance' : 'Wallet' }, dep.user_id);
    return { ok: true as const };
  });
