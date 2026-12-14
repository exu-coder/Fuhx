ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ref_code text UNIQUE, ADD COLUMN IF NOT EXISTS referred_by uuid, ADD COLUMN IF NOT EXISTS ref_earned numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.gen_ref_code() RETURNS text LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE c text; BEGIN
 LOOP c := 'FHX' || lpad((floor(random()*100000000))::bigint::text, 8, '0');
  EXIT WHEN NOT EXISTS(SELECT 1 FROM public.profiles WHERE ref_code=c); END LOOP;
 RETURN c; END $$;

UPDATE public.profiles SET ref_code = public.gen_ref_code() WHERE ref_code IS NULL;

CREATE OR REPLACE FUNCTION public.profiles_ref_code() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN IF NEW.ref_code IS NULL THEN NEW.ref_code := public.gen_ref_code(); END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_profiles_ref_code ON public.profiles;
CREATE TRIGGER trg_profiles_ref_code BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_ref_code();

CREATE TABLE IF NOT EXISTS public.referral_commissions (
 id bigserial PRIMARY KEY,
 referrer_id uuid NOT NULL,
 buyer_id uuid NOT NULL,
 order_id bigint NOT NULL UNIQUE,
 amount numeric NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referral_commissions TO authenticated;
GRANT ALL ON public.referral_commissions TO service_role;
ALTER TABLE public.referral_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own commissions" ON public.referral_commissions FOR SELECT TO authenticated USING (referrer_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

-- Called once by a freshly created account (within 48h) to bind its referrer. Cannot self-refer or change later.
CREATE OR REPLACE FUNCTION public.claim_referral(_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me public.profiles; r uuid;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 SELECT * INTO me FROM public.profiles WHERE id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR me.referred_by IS NOT NULL OR me.created_at < now() - interval '48 hours' THEN RETURN false; END IF;
 SELECT id INTO r FROM public.profiles WHERE ref_code = upper(trim(_code));
 IF r IS NULL OR r = me.id THEN RETURN false; END IF;
 UPDATE public.profiles SET referred_by = r WHERE id = me.id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.claim_referral(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_referral(text) TO authenticated;

-- 10% of the net charged amount, credited once per order when it completes.
CREATE OR REPLACE FUNCTION public.pay_referral_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r uuid; amt numeric;
BEGIN
 IF NEW.status <> 'completed' OR OLD.status = 'completed' THEN RETURN NEW; END IF;
 SELECT referred_by INTO r FROM public.profiles WHERE id = NEW.user_id;
 IF r IS NULL OR r = NEW.user_id THEN RETURN NEW; END IF;
 amt := round((COALESCE(NEW.price,0) - COALESCE(NEW.refunded_amount,0)) * 0.10, 2);
 IF amt <= 0 THEN RETURN NEW; END IF;
 INSERT INTO public.referral_commissions(referrer_id,buyer_id,order_id,amount) VALUES (r,NEW.user_id,NEW.id,amt) ON CONFLICT (order_id) DO NOTHING;
 IF FOUND THEN UPDATE public.profiles SET balance = balance + amt, ref_earned = ref_earned + amt WHERE id = r; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_referral_commission ON public.orders;
CREATE TRIGGER trg_referral_commission AFTER UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.pay_referral_commission();

CREATE OR REPLACE FUNCTION public.my_referral_stats() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('code', p.ref_code, 'earned', p.ref_earned, 'count', (SELECT count(*) FROM public.profiles x WHERE x.referred_by = p.id))
 FROM public.profiles p WHERE p.id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_referral_stats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_referral_stats() TO authenticated;