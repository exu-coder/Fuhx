ALTER TABLE public.auto_like_subscriptions
 ADD COLUMN IF NOT EXISTS remainder_likes integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS remainder_refund numeric NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS remainder_tg text,
 ADD COLUMN IF NOT EXISTS remainder_credit_done boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS remainder_at timestamptz;

-- Closes active packages whose remaining likes are 150 or fewer and refunds them at the paid price.
-- Wallet users are credited here; Telegram users are left pending for an idempotent Firebase credit.
CREATE OR REPLACE FUNCTION public.settle_auto_like_remainders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE s public.auto_like_subscriptions; r numeric; tg text; n integer:=0;
BEGIN
 FOR s IN SELECT * FROM public.auto_like_subscriptions WHERE status='active' AND likes_left>0 AND likes_left<=150
   AND NOT EXISTS (SELECT 1 FROM public.like_delivery_queue q WHERE q.subscription_id=auto_like_subscriptions.id AND q.status IN ('pending','calling','processing','ready','failed_attempt','settling','uncertain'))
   ORDER BY created_at FOR UPDATE SKIP LOCKED LOOP
  r := CASE WHEN s.likes_total>0 THEN round(s.order_price * s.likes_left / s.likes_total, 2) ELSE 0 END;
  SELECT telegram_id INTO tg FROM public.profiles WHERE id=s.user_id FOR UPDATE;
  UPDATE public.auto_like_subscriptions SET status='completed', remainder_likes=s.likes_left, remainder_refund=r, likes_left=0,
    remainder_tg=tg, remainder_credit_done=(tg IS NULL OR r<=0), remainder_at=now() WHERE id=s.id;
  UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN r ELSE 0 END, total_spend=GREATEST(total_spend-r,0) WHERE id=s.user_id;
  UPDATE public.orders SET refunded_amount=refunded_amount+r, status='completed', delivered_likes=s.likes_total-s.likes_left, updated_at=now() WHERE id=s.order_id;
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_daily_like_jobs()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE st public.like_api_state; s public.auto_like_subscriptions; n integer:=0; d date:=public.quota_day();
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF (now() AT TIME ZONE 'Asia/Dhaka')::time < time '04:30' OR st.last_batch_day=d OR coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM public.auto_like_subscriptions WHERE status='active' AND likes_left>150 AND (last_run_date IS NULL OR last_run_date<d) ORDER BY created_at,id LOOP
  PERFORM public.enqueue_like_delivery('daily:'||s.id||':'||d,'subscription',s.player_uid,least(220,s.likes_left),'daily',NULL,s.id);
  n:=n+1;
 END LOOP;
 UPDATE public.like_api_state SET last_batch_day=d WHERE id=1;
 RETURN n;
END $function$;

REVOKE ALL ON FUNCTION public.settle_auto_like_remainders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_auto_like_remainders() TO service_role;