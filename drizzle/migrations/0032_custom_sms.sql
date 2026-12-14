CREATE TABLE public.sms_config(id int PRIMARY KEY DEFAULT 1 CHECK(id=1), price numeric(10,2) NOT NULL DEFAULT 1.30 CHECK(price>0), api_url text NOT NULL DEFAULT 'https://fflikesbd.shop/sms.php', success_field text NOT NULL DEFAULT 'success', maintenance boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.sms_config TO service_role;
ALTER TABLE public.sms_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.sms_config(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE public.sms_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, request_key text NOT NULL, number text NOT NULL, message text NOT NULL, price numeric(10,2) NOT NULL, telegram_id text, status text NOT NULL DEFAULT 'charged', gateway_response text, created_at timestamptz NOT NULL DEFAULT now(), settled_at timestamptz, UNIQUE(user_id,request_key));
CREATE INDEX sms_messages_created_idx ON public.sms_messages(created_at DESC);
GRANT ALL ON public.sms_messages TO service_role;
ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.reserve_sms(_user uuid,_key text,_number text,_msg text) RETURNS public.sms_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p record; c record; m public.sms_messages;
BEGIN
 SELECT * INTO m FROM sms_messages WHERE user_id=_user AND request_key=_key; IF FOUND THEN RETURN m; END IF;
 SELECT * INTO c FROM sms_config WHERE id=1; IF c.maintenance THEN RAISE EXCEPTION 'MAINTENANCE'; END IF;
 SELECT id,balance,telegram_id INTO p FROM profiles WHERE id=_user FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NO_PROFILE'; END IF;
 IF p.telegram_id IS NULL THEN
  IF p.balance<c.price THEN RAISE EXCEPTION 'INSUFFICIENT'; END IF;
  UPDATE profiles SET balance=balance-c.price WHERE id=_user;
  INSERT INTO sms_messages(user_id,request_key,number,message,price) VALUES(_user,_key,_number,_msg,c.price) RETURNING * INTO m;
 ELSE
  INSERT INTO sms_messages(user_id,request_key,number,message,price,telegram_id,status) VALUES(_user,_key,_number,_msg,c.price,p.telegram_id,'awaiting_charge') RETURNING * INTO m;
 END IF;
 RETURN m;
END $$;
CREATE OR REPLACE FUNCTION public.settle_sms(_id uuid,_status text,_resp text) RETURNS public.sms_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.sms_messages;
BEGIN
 IF _status NOT IN ('charged','sent','refunded','uncertain','charge_failed') THEN RAISE EXCEPTION 'BAD_STATUS'; END IF;
 SELECT * INTO m FROM sms_messages WHERE id=_id FOR UPDATE;
 IF m.status NOT IN ('charged','awaiting_charge','uncertain') THEN RETURN m; END IF;
 IF _status='refunded' AND m.telegram_id IS NULL THEN UPDATE profiles SET balance=balance+m.price WHERE id=m.user_id; END IF;
 UPDATE sms_messages SET status=_status,gateway_response=left(coalesce(_resp,gateway_response),2000),settled_at=CASE WHEN _status='charged' THEN NULL ELSE now() END WHERE id=_id RETURNING * INTO m;
 RETURN m;
END $$;
REVOKE ALL ON FUNCTION public.reserve_sms(uuid,text,text,text) FROM public,anon,authenticated;
REVOKE ALL ON FUNCTION public.settle_sms(uuid,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_sms(uuid,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_sms(uuid,text,text) TO service_role;