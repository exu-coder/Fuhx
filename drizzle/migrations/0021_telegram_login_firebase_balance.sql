ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telegram_id text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_telegram_id_key ON public.profiles(telegram_id) WHERE telegram_id IS NOT NULL;

-- Insert an order for a Telegram-balance user (balance already deducted in Firebase). No wallet touch.
CREATE OR REPLACE FUNCTION public.place_order_telegram(_user uuid,_name text,_likes int,_price numeric,_uid text,_nick text,_category text,_product uuid)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE oid bigint; BEGIN
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id)
 VALUES(_user,_name,_likes,_price,_uid,_nick,'processing',_category,_product) RETURNING id INTO oid;
 RETURN oid; END $$;

-- Settle a Telegram-balance order: charge only delivered likes, report refund (credited in Firebase by the server). No wallet touch.
CREATE OR REPLACE FUNCTION public.settle_order_telegram(_id bigint,_delivered integer,_note text,_resp jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; d integer; charge numeric; refund numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 IF d = 0 OR o.likes <= 0 THEN charge := 0; ELSE charge := round(o.price * d / o.likes, 2); END IF;
 refund := o.price - charge;
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund);
END $$;

-- Approve a manual deposit for a Telegram-balance user without touching the wallet (server credits Firebase).
CREATE OR REPLACE FUNCTION public.approve_deposit_telegram(_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.deposits; BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO d FROM public.deposits WHERE id=_id AND status='pending' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE public.deposits SET status='approved' WHERE id=_id;
 RETURN jsonb_build_object('user_id',d.user_id,'amount',d.amount); END $$;

-- Gateway settlement: Telegram-balance users skip wallet credit; the server credits Firebase with external_credit instead.
CREATE OR REPLACE FUNCTION public.settle_gateway_payment(_intent uuid, _transaction text, _amount numeric)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.payment_intents; oid bigint; c public.deposit_coupons; b numeric:=0; used int; tg text;
BEGIN
 SELECT * INTO p FROM public.payment_intents WHERE id=_intent FOR UPDATE;
 IF NOT FOUND OR p.amount<>_amount THEN RAISE EXCEPTION 'PAYMENT_MISMATCH'; END IF;
 IF p.status='paid' THEN
 IF p.transaction_id<>_transaction THEN RAISE EXCEPTION 'TRANSACTION_MISMATCH'; END IF;
 RETURN jsonb_build_object('kind',p.kind,'order_id',p.order_id,'duplicate',true);
 END IF;
 IF p.status<>'pending' THEN RAISE EXCEPTION 'PAYMENT_NOT_PENDING'; END IF;
 IF p.kind='deposit' THEN
 IF p.snapshot ? 'coupon_id' THEN
  SELECT * INTO c FROM public.deposit_coupons WHERE id=(p.snapshot->>'coupon_id')::uuid FOR UPDATE;
  IF FOUND AND c.active AND (c.expires_at IS NULL OR c.expires_at>now()) AND p.amount>=c.min_deposit AND (c.max_uses IS NULL OR c.used_count<c.max_uses) THEN
   SELECT count(*) INTO used FROM public.deposit_coupon_redemptions WHERE coupon_id=c.id AND user_id=p.user_id;
   IF used<c.per_user THEN
    b:=CASE WHEN c.bonus_type='percent' THEN round(p.amount*c.bonus_value/100,2) ELSE c.bonus_value END;
    IF c.max_bonus IS NOT NULL THEN b:=least(b,c.max_bonus); END IF;
    INSERT INTO public.deposit_coupon_redemptions(coupon_id,user_id,intent_id,deposit,bonus) VALUES(c.id,p.user_id,p.id,p.amount,b);
    UPDATE public.deposit_coupons SET used_count=used_count+1,total_given=total_given+b WHERE id=c.id;
   END IF;
  END IF;
 END IF;
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=p.user_id;
 IF tg IS NULL THEN
  UPDATE public.profiles SET balance=balance+p.amount+b WHERE id=p.user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_UNAVAILABLE'; END IF;
 END IF;
 INSERT INTO public.deposits(user_id,amount,method,trx_id,status) VALUES(p.user_id,p.amount,'nagorikpay',_transaction,'approved');
 ELSE
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id,note)
 VALUES(p.user_id,p.snapshot->>'name',(p.snapshot->>'likes')::integer,p.amount,p.snapshot->>'uid',p.snapshot->>'nickname','paid',p.snapshot->>'categoryName',NULLIF(p.snapshot->>'packageId','')::uuid,'Gateway payment confirmed') RETURNING id INTO oid;
 END IF;
 UPDATE public.payment_intents SET status='paid',transaction_id=_transaction,paid_at=now(),order_id=oid WHERE id=p.id;
 RETURN jsonb_build_object('kind',p.kind,'order_id',oid,'duplicate',false,'bonus',b,'external_credit',CASE WHEN p.kind='deposit' AND tg IS NOT NULL THEN p.amount+b ELSE 0 END);
END; $function$;

REVOKE ALL ON FUNCTION public.place_order_telegram(uuid,text,integer,numeric,text,text,text,uuid), public.settle_order_telegram(bigint,integer,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_telegram(uuid,text,integer,numeric,text,text,text,uuid), public.settle_order_telegram(bigint,integer,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.approve_deposit_telegram(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_deposit_telegram(bigint) TO authenticated;