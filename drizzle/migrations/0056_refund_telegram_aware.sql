CREATE OR REPLACE FUNCTION public.admin_refund_auto_like(_sub uuid, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.auto_like_subscriptions; r numeric; tg text;
BEGIN
 SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=_sub AND status IN ('active','paused') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 IF EXISTS (SELECT 1 FROM public.like_delivery_queue WHERE subscription_id=_sub AND status NOT IN ('pending','done','failed','cancelled','unavailable')) THEN RAISE EXCEPTION 'DELIVERY_IN_PROGRESS'; END IF;
 r := CASE WHEN s.likes_total>0 THEN round(s.order_price * s.likes_left / s.likes_total, 2) ELSE 0 END;
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=s.user_id FOR UPDATE;
 UPDATE public.auto_like_subscriptions SET status='cancelled', likes_left=0 WHERE id=_sub;
 UPDATE public.like_delivery_queue SET status='cancelled', finished_at=now() WHERE subscription_id=_sub AND status='pending';
 -- Telegram-linked balances live in Firebase; the server credits them with key alrefund-<sub>.
 UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN r ELSE 0 END, total_spend=GREATEST(total_spend-r,0) WHERE id=s.user_id;
 UPDATE public.orders SET refunded_amount=refunded_amount+r, status=CASE WHEN r>=price THEN 'refunded' ELSE 'completed' END, delivered_likes=s.likes_total-s.likes_left, updated_at=now() WHERE id=s.order_id;
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'autolike_refund',_sub::text,jsonb_build_object('amount',r,'likes_left',s.likes_left,'telegram',tg IS NOT NULL),_ip);
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.admin_refund_order(_id bigint, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders; paid numeric; tg text;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status IN ('completed','processing','paid') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 paid := o.price - o.refunded_amount;
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=o.user_id FOR UPDATE;
 UPDATE public.orders SET status='refunded', refunded_amount=o.price, note='Refunded by admin', updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN paid ELSE 0 END, total_spend=GREATEST(total_spend-CASE WHEN o.status='completed' THEN paid ELSE 0 END,0) WHERE id=o.user_id;
 UPDATE public.auto_like_subscriptions SET status='cancelled' WHERE order_id=_id AND status IN ('active','paused');
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'order_refund',_id::text,jsonb_build_object('amount',paid,'telegram',tg IS NOT NULL),_ip);
 RETURN paid;
END $$;

REVOKE ALL ON FUNCTION public.admin_refund_auto_like(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_refund_order(bigint,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_refund_auto_like(uuid,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_refund_order(bigint,uuid,text) TO service_role;