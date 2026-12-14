CREATE TABLE public.payment_intents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('deposit','instant')), amount numeric(12,2) NOT NULL CHECK(amount>0), status text NOT NULL DEFAULT 'pending', transaction_id text UNIQUE, payment_url text, snapshot jsonb, order_id bigint REFERENCES public.orders(id), created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz
);
GRANT SELECT ON public.payment_intents TO authenticated;
GRANT ALL ON public.payment_intents TO service_role;
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner payment reads" ON public.payment_intents FOR SELECT TO authenticated USING(user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.settle_gateway_payment(_intent uuid,_transaction text,_amount numeric) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.payment_intents; oid bigint;
BEGIN
 SELECT * INTO p FROM public.payment_intents WHERE id=_intent FOR UPDATE;
 IF NOT FOUND OR p.amount<>_amount THEN RAISE EXCEPTION 'PAYMENT_MISMATCH'; END IF;
 IF p.status='paid' THEN
 IF p.transaction_id<>_transaction THEN RAISE EXCEPTION 'TRANSACTION_MISMATCH'; END IF;
 RETURN jsonb_build_object('kind',p.kind,'order_id',p.order_id,'duplicate',true);
 END IF;
 IF p.status<>'pending' THEN RAISE EXCEPTION 'PAYMENT_NOT_PENDING'; END IF;
 IF p.kind='deposit' THEN
 UPDATE public.profiles SET balance=balance+p.amount WHERE id=p.user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROFILE_UNAVAILABLE'; END IF;
 INSERT INTO public.deposits(user_id,amount,method,trx_id,status) VALUES(p.user_id,p.amount,'nagorikpay',_transaction,'approved');
 ELSE
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id,note)
 VALUES(p.user_id,p.snapshot->>'name',(p.snapshot->>'likes')::integer,p.amount,p.snapshot->>'uid',p.snapshot->>'nickname','paid',p.snapshot->>'categoryName',NULLIF(p.snapshot->>'packageId','')::uuid,'Gateway payment confirmed') RETURNING id INTO oid;
 END IF;
 UPDATE public.payment_intents SET status='paid',transaction_id=_transaction,paid_at=now(),order_id=oid WHERE id=p.id;
 RETURN jsonb_build_object('kind',p.kind,'order_id',oid,'duplicate',false);
END; $$;
REVOKE ALL ON FUNCTION public.settle_gateway_payment(uuid,text,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_gateway_payment(uuid,text,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_paid_order(_id bigint) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.orders SET status='processing',updated_at=now() WHERE id=_id AND status='paid';
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.claim_paid_order(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_paid_order(bigint) TO service_role;