CREATE TABLE public.security_alerts (
  id bigserial PRIMARY KEY,
  user_id uuid,
  kind text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  user_agent text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_alerts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.security_alerts_id_seq TO service_role;
ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;
CREATE INDEX security_alerts_created_idx ON public.security_alerts(created_at DESC);

CREATE OR REPLACE FUNCTION public.place_order(_user uuid, _name text, _likes integer, _price numeric, _uid text, _nick text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare oid bigint; bal numeric; ban boolean; begin
 if _price is null or _price <= 0 then raise exception 'INVALID_PRICE'; end if;
 select balance, banned into bal, ban from public.profiles where id=_user for update;
 if not found or ban then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
 if bal < _price then raise exception 'INSUFFICIENT_BALANCE'; end if;
 update public.profiles set balance=balance-_price where id=_user;
 insert into public.orders(user_id,package_name,likes,price,player_uid,nickname,status) values(_user,_name,_likes,_price,_uid,_nick,'processing') returning id into oid;
 return oid; end $$;

ALTER TABLE public.referral_commissions ALTER COLUMN order_id DROP NOT NULL;
ALTER TABLE public.referral_commissions ADD COLUMN deposit_id bigint UNIQUE;

DROP TRIGGER IF EXISTS trg_referral_commission ON public.orders;

CREATE OR REPLACE FUNCTION public.pay_referral_deposit_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid; amt numeric;
BEGIN
 IF NEW.status <> 'approved' THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' AND OLD.status = 'approved' THEN RETURN NEW; END IF;
 SELECT referred_by INTO r FROM public.profiles WHERE id = NEW.user_id;
 IF r IS NULL OR r = NEW.user_id THEN RETURN NEW; END IF;
 amt := round(COALESCE(NEW.amount,0) * 0.10, 2);
 IF amt <= 0 THEN RETURN NEW; END IF;
 INSERT INTO public.referral_commissions(referrer_id,buyer_id,deposit_id,amount) VALUES (r,NEW.user_id,NEW.id,amt) ON CONFLICT (deposit_id) DO NOTHING;
 IF FOUND THEN UPDATE public.profiles SET balance = balance + amt, ref_earned = ref_earned + amt WHERE id = r; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pay_referral_deposit_commission() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_referral_deposit_commission
AFTER INSERT OR UPDATE OF status ON public.deposits
FOR EACH ROW EXECUTE FUNCTION public.pay_referral_deposit_commission();

CREATE INDEX IF NOT EXISTS direct_messages_conn_sender_time_idx ON public.direct_messages(connection_id, sender, created_at);
CREATE INDEX IF NOT EXISTS direct_messages_created_idx ON public.direct_messages(created_at);

CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('purge-old-direct-messages', '15 22 * * *', $$DELETE FROM public.direct_messages WHERE created_at < now() - interval '7 days'$$);