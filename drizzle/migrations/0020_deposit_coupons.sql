CREATE TABLE public.deposit_coupons(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 title text NOT NULL DEFAULT '',
 bonus_type text NOT NULL DEFAULT 'percent' CHECK (bonus_type IN ('percent','fixed')),
 bonus_value numeric NOT NULL CHECK (bonus_value>0),
 max_bonus numeric,
 min_deposit numeric NOT NULL DEFAULT 0,
 max_uses integer,
 per_user integer NOT NULL DEFAULT 1,
 used_count integer NOT NULL DEFAULT 0,
 total_given numeric NOT NULL DEFAULT 0,
 is_public boolean NOT NULL DEFAULT true,
 active boolean NOT NULL DEFAULT true,
 expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.deposit_coupons TO service_role;
ALTER TABLE public.deposit_coupons ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.deposit_coupon_redemptions(
 id bigserial PRIMARY KEY,
 coupon_id uuid NOT NULL REFERENCES public.deposit_coupons(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 intent_id uuid UNIQUE,
 deposit numeric NOT NULL,
 bonus numeric NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.deposit_coupon_redemptions TO service_role;
ALTER TABLE public.deposit_coupon_redemptions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.settle_gateway_payment(_intent uuid, _transaction text, _amount numeric)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.payment_intents; oid bigint; c public.deposit_coupons; b numeric:=0; used int;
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
 UPDATE public.profiles SET balance=balance+p.amount+b WHERE id=p.user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_UNAVAILABLE'; END IF;
 INSERT INTO public.deposits(user_id,amount,method,trx_id,status) VALUES(p.user_id,p.amount,'nagorikpay',_transaction,'approved');
 ELSE
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id,note)
 VALUES(p.user_id,p.snapshot->>'name',(p.snapshot->>'likes')::integer,p.amount,p.snapshot->>'uid',p.snapshot->>'nickname','paid',p.snapshot->>'categoryName',NULLIF(p.snapshot->>'packageId','')::uuid,'Gateway payment confirmed') RETURNING id INTO oid;
 END IF;
 UPDATE public.payment_intents SET status='paid',transaction_id=_transaction,paid_at=now(),order_id=oid WHERE id=p.id;
 RETURN jsonb_build_object('kind',p.kind,'order_id',oid,'duplicate',false,'bonus',b);
END; $function$;