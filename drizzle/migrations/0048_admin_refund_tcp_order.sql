CREATE OR REPLACE FUNCTION public.admin_refund_tcp_order(_id uuid, _admin uuid, _ip text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.tcp_orders;
BEGIN
 SELECT * INTO o FROM public.tcp_orders WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR o.status IN ('refunded','charge_failed','awaiting_charge') THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 UPDATE public.tcp_orders SET status='refunded', expires_at=LEAST(expires_at, now()) WHERE id=_id;
 IF o.telegram_id IS NULL THEN
  UPDATE public.profiles SET balance=balance+o.price, total_spend=GREATEST(total_spend-o.price,0) WHERE id=o.user_id;
 ELSE
  UPDATE public.profiles SET total_spend=GREATEST(total_spend-o.price,0) WHERE id=o.user_id;
 END IF;
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'tcp_refund',_id::text,jsonb_build_object('amount',o.price,'token',o.token),_ip);
 RETURN jsonb_build_object('amount',o.price,'telegram_id',o.telegram_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_refund_tcp_order(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_refund_tcp_order(uuid,uuid,text) TO service_role;