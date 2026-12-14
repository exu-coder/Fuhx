ALTER TABLE public.payment_intents DROP CONSTRAINT IF EXISTS payment_intents_kind_check;
--> statement-breakpoint
ALTER TABLE public.payment_intents ADD CONSTRAINT payment_intents_kind_check CHECK(kind IN ('deposit','instant','tcp','glory'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.settle_gateway_payment(_intent uuid, _transaction text, _amount numeric)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.payment_intents; oid bigint; c public.deposit_coupons; b numeric:=0; used int; tg text; pr public.profiles; cfg public.tcp_config; n bigint; tid uuid; d int; fr text[]; ob numeric:=0; nb numeric:=0;
BEGIN
 SELECT * INTO p FROM public.payment_intents WHERE id=_intent FOR UPDATE;
 IF NOT FOUND OR p.amount<>_amount THEN RAISE EXCEPTION 'PAYMENT_MISMATCH'; END IF;
 IF p.status='paid' THEN
 IF p.transaction_id<>_transaction THEN RAISE EXCEPTION 'TRANSACTION_MISMATCH'; END IF;
 RETURN jsonb_build_object('kind',p.kind,'order_id',p.order_id,'duplicate',true);
 END IF;
 IF p.status<>'pending' THEN RAISE EXCEPTION 'PAYMENT_NOT_PENDING'; END IF;
 IF p.created_at < now() - interval '15 minutes' THEN RAISE EXCEPTION 'PAYMENT_EXPIRED'; END IF;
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
  SELECT balance INTO ob FROM public.profiles WHERE id=p.user_id FOR UPDATE;
  UPDATE public.profiles SET balance=balance+p.amount+b WHERE id=p.user_id RETURNING balance INTO nb;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_UNAVAILABLE'; END IF;
 END IF;
 INSERT INTO public.deposits(user_id,amount,method,trx_id,status) VALUES(p.user_id,p.amount,'nagorikpay',_transaction,'approved');
 ELSIF p.kind='tcp' THEN
  SELECT * INTO pr FROM public.profiles WHERE id=p.user_id FOR UPDATE;
  IF pr.id IS NULL THEN RAISE EXCEPTION 'PROFILE_UNAVAILABLE'; END IF;
  INSERT INTO public.tcp_config(id) VALUES(1) ON CONFLICT DO NOTHING; SELECT * INTO cfg FROM public.tcp_config WHERE id=1;
  d:=(p.snapshot->>'days')::int;
  fr:=ARRAY(SELECT jsonb_array_elements_text(p.snapshot->'friend_uids'));
  INSERT INTO public.tcp_counters(user_id,seq) VALUES(p.user_id,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
  INSERT INTO public.tcp_orders(user_id,request_key,support_pin,token,name,days,timer,guildid,guild_join,friend_uids,price,audience,status,telegram_id,expires_at,resets_limit,notice,photo)
  VALUES(p.user_id,p.id,pr.support_pin,pr.support_pin||'-('||n||')',p.snapshot->>'name',d,d||'d',coalesce(p.snapshot->>'guildid',''),coalesce((p.snapshot->>'guild_join')::boolean,false),fr,p.amount,coalesce(p.snapshot->>'audience','normal'),'pending',NULL,now()+make_interval(days=>d),coalesce((cfg.reset_limits->>d::text)::integer,0),cfg.notice,cfg.photo)
  ON CONFLICT (user_id,request_key) DO NOTHING RETURNING id INTO tid;
  IF tid IS NOT NULL THEN
   UPDATE public.profiles SET total_spend=total_spend+p.amount WHERE id=p.user_id;
   INSERT INTO public.tcp_operations(order_id,request_key,action) VALUES(tid,p.id,'purchase') ON CONFLICT DO NOTHING;
  END IF;
 ELSIF p.kind='glory' THEN
  SELECT telegram_id INTO tg FROM public.profiles WHERE id=p.user_id;
  INSERT INTO public.glory_orders(user_id,request_key,credits,price,paid,telegram_id,status,note)
  VALUES(p.user_id,'pay-'||p.id::text,(p.snapshot->>'credits')::integer,p.amount,p.amount,tg,'processing','instant pay')
  ON CONFLICT (request_key) DO NOTHING;
  UPDATE public.profiles SET total_spend=total_spend+p.amount WHERE id=p.user_id;
 ELSE
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id,note)
 VALUES(p.user_id,p.snapshot->>'name',(p.snapshot->>'likes')::integer,p.amount,p.snapshot->>'uid',p.snapshot->>'nickname','paid',p.snapshot->>'categoryName',NULLIF(p.snapshot->>'packageId','')::uuid,'Gateway payment confirmed') RETURNING id INTO oid;
 END IF;
 UPDATE public.payment_intents SET status='paid',transaction_id=_transaction,paid_at=now(),order_id=oid WHERE id=p.id;
 RETURN jsonb_build_object('kind',p.kind,'order_id',oid,'duplicate',false,'bonus',b,'coupon_code',p.snapshot->>'coupon_code','old_balance',ob,'new_balance',nb,'external_credit',CASE WHEN p.kind='deposit' AND tg IS NOT NULL THEN p.amount+b ELSE 0 END);
END; $function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.settle_gateway_payment(uuid,text,numeric) FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.settle_gateway_payment(uuid,text,numeric) TO service_role;
