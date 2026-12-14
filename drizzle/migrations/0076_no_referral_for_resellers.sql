CREATE OR REPLACE FUNCTION public.pay_referral_deposit_commission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r uuid; amt numeric;
BEGIN
 IF NEW.status <> 'approved' THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' AND OLD.status = 'approved' THEN RETURN NEW; END IF;
 SELECT referred_by INTO r FROM public.profiles WHERE id = NEW.user_id;
 IF r IS NULL OR r = NEW.user_id THEN RETURN NEW; END IF;
 IF EXISTS (SELECT 1 FROM public.tcp_resellers WHERE user_id = r) THEN RETURN NEW; END IF;
 amt := round(COALESCE(NEW.amount,0) * 0.10, 2);
 IF amt <= 0 THEN RETURN NEW; END IF;
 INSERT INTO public.referral_commissions(referrer_id,buyer_id,deposit_id,amount) VALUES (r,NEW.user_id,NEW.id,amt) ON CONFLICT (deposit_id) DO NOTHING;
 IF FOUND THEN UPDATE public.profiles SET balance = balance + amt, ref_earned = ref_earned + amt WHERE id = r; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pay_referral_deposit_commission() FROM PUBLIC, anon, authenticated;