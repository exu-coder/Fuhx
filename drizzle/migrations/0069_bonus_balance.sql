ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bonus_balance numeric NOT NULL DEFAULT 0 CHECK (bonus_balance >= 0);
ALTER TABLE public.deposit_coupons ADD COLUMN IF NOT EXISTS balance_target text NOT NULL DEFAULT 'bonus' CHECK (balance_target IN ('bonus','real'));
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS bonus_paid numeric NOT NULL DEFAULT 0;

-- Website wallet: like orders spend bonus first, rest from main balance.
CREATE OR REPLACE FUNCTION public.place_order(_user uuid, _name text, _likes integer, _price numeric, _uid text, _nick text)
 RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare oid bigint; bal numeric; bb numeric; ban boolean; cr boolean; ub numeric:=0; begin
 if _price is null or _price <= 0 then raise exception 'INVALID_PRICE'; end if;
 select balance, bonus_balance, banned into bal, bb, ban from public.profiles where id=_user for update;
 if not found or ban then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
 if _likes > 0 then ub := least(bb, _price); end if;
 select exists(select 1 from public.credit_accounts where user_id=_user and enabled) into cr;
 if bal < _price - ub and not cr then raise exception 'INSUFFICIENT_BALANCE'; end if;
 update public.profiles set balance=balance-(_price-ub), bonus_balance=bonus_balance-ub where id=_user;
 insert into public.orders(user_id,package_name,likes,price,player_uid,nickname,status,bonus_paid) values(_user,_name,_likes,_price,_uid,_nick,'processing',ub) returning id into oid;
 return oid; end $function$;

-- Telegram path: reserve bonus before the Firebase deduction of the remainder.
CREATE OR REPLACE FUNCTION public.take_bonus(_user uuid, _price numeric)
 RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ declare ub numeric; begin
 select least(bonus_balance, greatest(_price,0)) into ub from public.profiles where id=_user for update;
 if ub is null then return 0; end if;
 update public.profiles set bonus_balance=bonus_balance-ub where id=_user;
 return ub; end $function$;
CREATE OR REPLACE FUNCTION public.return_bonus(_user uuid, _amount numeric)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ update public.profiles set bonus_balance=bonus_balance+greatest(_amount,0) where id=_user $$;
REVOKE ALL ON FUNCTION public.take_bonus(uuid,numeric), public.return_bonus(uuid,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_bonus(uuid,numeric), public.return_bonus(uuid,numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.settle_likes_order(_id bigint, _delivered integer, _note text, _resp jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE o public.orders; d integer; charge numeric; refund numeric; rb numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 charge := public.like_charge(o.price, o.likes, d);
 refund := o.price - charge;
 rb := least(refund, o.bonus_paid);
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, bonus_paid=o.bonus_paid-rb, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+(refund-rb), bonus_balance=bonus_balance+rb, total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund);
END $function$;

-- Returned 'refunded' is the real-money part callers credit to Firebase; bonus part goes back to bonus_balance.
CREATE OR REPLACE FUNCTION public.settle_order_telegram(_id bigint, _delivered integer, _note text, _resp jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE o public.orders; d integer; charge numeric; refund numeric; rb numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 charge := public.like_charge(o.price, o.likes, d);
 refund := o.price - charge;
 rb := least(refund, o.bonus_paid);
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, bonus_paid=o.bonus_paid-rb, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET bonus_balance=bonus_balance+rb, total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund-rb,'bonus_refunded',rb);
END $function$;

CREATE OR REPLACE FUNCTION public.finish_order(_id bigint, _ok boolean, _note text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare o public.orders; begin
 select * into o from public.orders where id=_id and status='processing' for update;
 if not found then return; end if;
 if _ok then update public.orders set status='completed',note=_note,updated_at=now() where id=_id;
   update public.profiles set total_spend=total_spend+o.price where id=o.user_id;
 else update public.orders set status='refunded',note=_note,bonus_paid=0,updated_at=now() where id=_id;
   update public.profiles set balance=balance+o.price-o.bonus_paid, bonus_balance=bonus_balance+o.bonus_paid where id=o.user_id; end if; end $function$;

CREATE OR REPLACE FUNCTION public.admin_refund_order(_id bigint, _admin uuid, _ip text)
 RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE o public.orders; paid numeric; tg text; rb numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status IN ('completed','processing','paid') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 paid := o.price - o.refunded_amount;
 rb := least(paid, o.bonus_paid);
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=o.user_id FOR UPDATE;
 UPDATE public.orders SET status='refunded', refunded_amount=o.price, bonus_paid=0, note='Refunded by admin', updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN paid-rb ELSE 0 END, bonus_balance=bonus_balance+rb, total_spend=GREATEST(total_spend-CASE WHEN o.status='completed' THEN paid ELSE 0 END,0) WHERE id=o.user_id;
 UPDATE public.auto_like_subscriptions SET status='cancelled' WHERE order_id=_id AND status IN ('active','paused');
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'order_refund',_id::text,jsonb_build_object('amount',paid,'bonus',rb,'telegram',tg IS NOT NULL),_ip);
 RETURN paid-rb;
END $function$;

-- Deposits: coupon bonus goes to bonus_balance unless the coupon targets main balance.
CREATE OR REPLACE FUNCTION public.settle_gateway_payment(_intent uuid, _transaction text, _amount numeric)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.payment_intents; oid bigint; c public.deposit_coupons; b numeric:=0; tgt text:='bonus'; used int; tg text; pr public.profiles; cfg public.tcp_config; n bigint; tid uuid; d int; fr text[]; ob numeric:=0; nb numeric:=0;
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
    tgt:=c.balance_target;
    INSERT INTO public.deposit_coupon_redemptions(coupon_id,user_id,intent_id,deposit,bonus) VALUES(c.id,p.user_id,p.id,p.amount,b);
    UPDATE public.deposit_coupons SET used_count=used_count+1,total_given=total_given+b WHERE id=c.id;
   END IF;
  END IF;
 END IF;
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=p.user_id;
 IF tgt='bonus' AND b>0 THEN UPDATE public.profiles SET bonus_balance=bonus_balance+b WHERE id=p.user_id; END IF;
 IF tg IS NULL THEN
  SELECT balance INTO ob FROM public.profiles WHERE id=p.user_id FOR UPDATE;
  UPDATE public.profiles SET balance=balance+p.amount+CASE WHEN tgt='real' THEN b ELSE 0 END WHERE id=p.user_id RETURNING balance INTO nb;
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
 ELSE
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id,note)
 VALUES(p.user_id,p.snapshot->>'name',(p.snapshot->>'likes')::integer,p.amount,p.snapshot->>'uid',p.snapshot->>'nickname','paid',p.snapshot->>'categoryName',NULLIF(p.snapshot->>'packageId','')::uuid,'Gateway payment confirmed') RETURNING id INTO oid;
 END IF;
 UPDATE public.payment_intents SET status='paid',transaction_id=_transaction,paid_at=now(),order_id=oid WHERE id=p.id;
 RETURN jsonb_build_object('kind',p.kind,'order_id',oid,'duplicate',false,'bonus',b,'bonus_target',tgt,'coupon_code',p.snapshot->>'coupon_code','old_balance',ob,'new_balance',nb,'external_credit',CASE WHEN p.kind='deposit' AND tg IS NOT NULL THEN p.amount+CASE WHEN tgt='real' THEN b ELSE 0 END ELSE 0 END);
END; $function$;