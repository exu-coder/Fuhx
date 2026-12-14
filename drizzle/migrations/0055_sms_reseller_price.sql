ALTER TABLE public.sms_config ADD COLUMN IF NOT EXISTS reseller_price numeric(10,2) NOT NULL DEFAULT 0.80 CHECK (reseller_price > 0);
CREATE OR REPLACE FUNCTION public.reserve_sms(_user uuid,_key text,_number text,_msg text) RETURNS public.sms_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p record; c record; m public.sms_messages; pr numeric;
BEGIN
 SELECT * INTO m FROM sms_messages WHERE user_id=_user AND request_key=_key; IF FOUND THEN RETURN m; END IF;
 SELECT * INTO c FROM sms_config WHERE id=1; IF c.maintenance THEN RAISE EXCEPTION 'MAINTENANCE'; END IF;
 SELECT id,balance,telegram_id INTO p FROM profiles WHERE id=_user FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NO_PROFILE'; END IF;
 pr := CASE WHEN EXISTS(SELECT 1 FROM tcp_resellers WHERE user_id=_user) THEN LEAST(c.reseller_price,c.price) ELSE c.price END;
 IF p.telegram_id IS NULL THEN
  IF p.balance<pr THEN RAISE EXCEPTION 'INSUFFICIENT'; END IF;
  UPDATE profiles SET balance=balance-pr WHERE id=_user;
  INSERT INTO sms_messages(user_id,request_key,number,message,price) VALUES(_user,_key,_number,_msg,pr) RETURNING * INTO m;
 ELSE
  INSERT INTO sms_messages(user_id,request_key,number,message,price,telegram_id,status) VALUES(_user,_key,_number,_msg,pr,p.telegram_id,'awaiting_charge') RETURNING * INTO m;
 END IF;
 RETURN m;
END $$;
REVOKE ALL ON FUNCTION public.reserve_sms(uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_sms(uuid,text,text,text) TO service_role;