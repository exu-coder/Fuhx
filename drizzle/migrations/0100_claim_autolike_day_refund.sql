-- Atomic day-refund claim for the AUTO LIKE admin page.
-- The old check-then-act guard (SELECT refund_events, then move money, then log)
-- races: two concurrent requests both pass the SELECT and both move money
-- (double refund). This table + RPC make the claim atomic: the
-- (subscription_id, day) pair can only be claimed once (PRIMARY KEY). A
-- concurrent second claim hits the unique violation and the RPC returns
-- false, so no money moves. Follows the admin_refund_auto_like pattern
-- (SECURITY DEFINER, row-lock the subscription first).
-- Idempotent: CREATE TABLE IF NOT EXISTS + CREATE OR REPLACE FUNCTION.
CREATE TABLE IF NOT EXISTS public.autolike_day_refund_claims (
  subscription_id uuid NOT NULL,
  day text NOT NULL,
  user_id uuid NOT NULL,
  uid text NOT NULL,
  amount numeric NOT NULL,
  missed integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subscription_id, day)
);

ALTER TABLE public.autolike_day_refund_claims ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_autolike_day_refund(_sub uuid, _day text, _user uuid, _uid text, _amount numeric, _missed integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Serialize claims for the same subscription (same pattern as admin_refund_auto_like).
  PERFORM 1 FROM public.auto_like_subscriptions WHERE id = _sub FOR UPDATE;
  INSERT INTO public.autolike_day_refund_claims(subscription_id, day, user_id, uid, amount, missed)
  VALUES(_sub, _day, _user, _uid, _amount, _missed);
  RETURN true;
EXCEPTION WHEN unique_violation THEN
  RETURN false;
END $function$;
