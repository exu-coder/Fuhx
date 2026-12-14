-- MANUAL ONLY. Do not run as a migration. Take a full backup in Supabase first.
-- Purpose: find old users who still hold money before deleting anything.
-- Money held by an old user must be paid out or refunded first; deleting it loses the customer's money.

-- 1) Summary: how much money is still held (check these numbers first)
select
  count(*)                                                        as total_profiles,
  count(*) filter (where telegram_id is not null)                 as telegram_linked,
  count(*) filter (where balance > 0 or bonus_balance > 0)        as users_with_balance,
  coalesce(sum(balance), 0)                                       as total_main_balance,
  coalesce(sum(bonus_balance), 0)                                 as total_bonus_balance
from public.profiles;

-- 2) Who holds money (pay out or refund each one, then zero the balance)
select id, display_name, support_pin, telegram_id, balance, bonus_balance, created_at
from public.profiles
where balance > 0 or bonus_balance > 0 or telegram_id is not null
order by balance desc;

-- 3) Only after every balance above is settled (paid out or zeroed) and the backup is saved:
-- begin;
-- delete from auth.users where id in (select id from public.profiles where balance <= 0 and coalesce(bonus_balance, 0) <= 0 and telegram_id is null);
-- commit;
-- Telegram-linked balances live in Firebase too; settle those there before deleting.
