ALTER TABLE public.referral_commissions ADD COLUMN telegram_id text, ADD COLUMN credit_done boolean NOT NULL DEFAULT true, ADD COLUMN credited_at timestamptz;
CREATE INDEX referral_pending_firebase ON public.referral_commissions(id) WHERE NOT credit_done;
CREATE OR REPLACE FUNCTION public.pay_referral_deposit_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r uuid; amt numeric; tg text;
BEGIN
 IF NEW.status <> 'approved' THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' AND OLD.status = 'approved' THEN RETURN NEW; END IF;
 SELECT referred_by INTO r FROM public.profiles WHERE id=NEW.user_id;
 IF r IS NULL OR r=NEW.user_id THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.tcp_resellers WHERE user_id=r) THEN RETURN NEW; END IF;
 SELECT telegram_id INTO tg FROM public.profiles WHERE id=r FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW; END IF;
 tg:=nullif(tg,'');
 amt:=round(coalesce(NEW.amount,0)*0.10,2);
 IF amt<=0 THEN RETURN NEW; END IF;
 INSERT INTO public.referral_commissions(referrer_id,buyer_id,deposit_id,amount,telegram_id,credit_done,credited_at)
 VALUES(r,NEW.user_id,NEW.id,amt,tg,tg IS NULL,CASE WHEN tg IS NULL THEN now() ELSE NULL END) ON CONFLICT(deposit_id) DO NOTHING;
 IF FOUND THEN UPDATE public.profiles SET balance=balance+CASE WHEN tg IS NULL THEN amt ELSE 0 END,ref_earned=ref_earned+amt WHERE id=r; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.pending_referral_credits(_referrer uuid DEFAULT NULL,_buyer uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT id,referrer_id,telegram_id,amount,deposit_id FROM public.referral_commissions WHERE NOT credit_done AND telegram_id IS NOT NULL AND (_referrer IS NULL OR referrer_id=_referrer) AND (_buyer IS NULL OR buyer_id=_buyer) ORDER BY id LIMIT 100) x;
$$;
CREATE OR REPLACE FUNCTION public.finish_referral_credit(_id bigint) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
 UPDATE public.referral_commissions SET credit_done=true,credited_at=now() WHERE id=_id AND NOT credit_done AND telegram_id IS NOT NULL;
$$;
CREATE OR REPLACE FUNCTION public.stage_legacy_referral_credit(_user uuid,_ids bigint[],_expected numeric) RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE tg text; amt numeric; n integer;
BEGIN
 SELECT nullif(telegram_id,'') INTO tg FROM public.profiles WHERE id=_user FOR UPDATE;
 IF tg IS NULL THEN RAISE EXCEPTION 'NOT_TELEGRAM'; END IF;
 PERFORM 1 FROM public.referral_commissions WHERE id=ANY(_ids) ORDER BY id FOR UPDATE;
 SELECT sum(amount),count(*) INTO amt,n FROM public.referral_commissions WHERE id=ANY(_ids) AND referrer_id=_user AND deposit_id IS NOT NULL;
 IF n<>cardinality(_ids) OR amt IS DISTINCT FROM _expected OR _expected<=0 THEN RAISE EXCEPTION 'LEGACY_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.referral_commissions WHERE id=ANY(_ids) AND telegram_id IS NULL) THEN RETURN 0; END IF;
 IF EXISTS(SELECT 1 FROM public.referral_commissions WHERE id=ANY(_ids) AND (telegram_id IS NOT NULL OR NOT credit_done)) THEN RAISE EXCEPTION 'PARTIAL_LEGACY'; END IF;
 UPDATE public.profiles SET balance=balance-amt WHERE id=_user AND balance>=amt;
 IF NOT FOUND THEN RAISE EXCEPTION 'LEGACY_BALANCE_MISMATCH'; END IF;
 UPDATE public.referral_commissions SET telegram_id=tg,credit_done=false,credited_at=NULL WHERE id=ANY(_ids);
 INSERT INTO public.admin_audit_log(action,target,details,ip) VALUES('referral_wallet_transfer',_user::text,jsonb_build_object('amount',amt,'commission_ids',_ids,'target','telegram'),'owner-request');
 RETURN amt;
END $$;
REVOKE ALL ON FUNCTION public.pending_referral_credits(uuid,uuid),public.finish_referral_credit(bigint),public.stage_legacy_referral_credit(uuid,bigint[],numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pending_referral_credits(uuid,uuid),public.finish_referral_credit(bigint),public.stage_legacy_referral_credit(uuid,bigint[],numeric) TO service_role;
REVOKE INSERT,UPDATE,DELETE ON public.referral_commissions FROM anon,authenticated;
GRANT ALL ON public.referral_commissions TO service_role;