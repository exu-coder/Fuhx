ALTER TABLE public.auto_like_subscriptions ADD COLUMN IF NOT EXISTS remainder_notified boolean NOT NULL DEFAULT true;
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
    remainder_tg=tg, remainder_credit_done=(tg IS NULL OR r<=0), remainder_notified=false, remainder_at=now() WHERE id=s.id;
  UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN r ELSE 0 END, total_spend=GREATEST(total_spend-r,0) WHERE id=s.user_id;
  UPDATE public.orders SET refunded_amount=refunded_amount+r, status='completed', delivered_likes=s.likes_total-s.likes_left, updated_at=now() WHERE id=s.order_id;
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.settle_auto_like_remainders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_auto_like_remainders() TO service_role;