ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivered_likes integer, ADD COLUMN IF NOT EXISTS refunded_amount numeric NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS api_response jsonb;
ALTER TABLE public.auto_like_subscriptions ADD COLUMN IF NOT EXISTS likes_total integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS likes_left integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS order_price numeric NOT NULL DEFAULT 0;
UPDATE public.auto_like_subscriptions s SET likes_total = s.days_total*s.likes_per_day, likes_left = CASE WHEN s.status IN ('active','paused') THEN s.days_left*s.likes_per_day ELSE 0 END, order_price = COALESCE((SELECT o.price FROM public.orders o WHERE o.id=s.order_id),0) WHERE likes_total=0;
COMMENT ON COLUMN public.auto_like_subscriptions.days_left IS 'DEPRECATED: replaced by likes_left';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false;
ALTER TABLE public.like_apis ADD COLUMN IF NOT EXISTS success_count integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS fail_count integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS delivered_today integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS last_error text, ADD COLUMN IF NOT EXISTS last_used_at timestamptz;

CREATE TABLE public.auto_like_runs (
 id bigserial PRIMARY KEY, subscription_id uuid NOT NULL REFERENCES public.auto_like_subscriptions(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, run_date date NOT NULL, requested integer NOT NULL, delivered integer NOT NULL DEFAULT 0,
 note text, source text NOT NULL DEFAULT 'daily', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.auto_like_runs TO authenticated;
GRANT ALL ON public.auto_like_runs TO service_role;
GRANT USAGE ON SEQUENCE public.auto_like_runs_id_seq TO service_role;
ALTER TABLE public.auto_like_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own runs read" ON public.auto_like_runs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE INDEX ON public.auto_like_runs(subscription_id, created_at DESC);

CREATE TABLE public.admin_audit_log (
 id bigserial PRIMARY KEY, admin_id uuid, action text NOT NULL, target text, details jsonb NOT NULL DEFAULT '{}'::jsonb, ip text, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.admin_audit_log TO service_role;
GRANT USAGE ON SEQUENCE public.admin_audit_log_id_seq TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Charge only for delivered likes; refund the rest. Runs once per processing order.
CREATE OR REPLACE FUNCTION public.settle_likes_order(_id bigint, _delivered integer, _note text, _resp jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; d integer; charge numeric; refund numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 IF d = 0 OR o.likes <= 0 THEN charge := 0; ELSE charge := round(o.price * d / o.likes, 2); END IF;
 refund := o.price - charge;
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+refund, total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund);
END $$;

-- Record one auto-like send and subtract the delivered likes.
CREATE OR REPLACE FUNCTION public.apply_auto_like_run(_sub uuid, _requested integer, _delivered integer, _note text, _source text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.auto_like_subscriptions; d integer; left_ integer;
BEGIN
 SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=_sub FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), s.likes_left);
 left_ := s.likes_left - d;
 INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,note,source)
 VALUES(s.id,s.user_id,(now() AT TIME ZONE 'Asia/Dhaka')::date,_requested,d,_note,_source);
 UPDATE public.auto_like_subscriptions SET likes_left=left_, last_run_date=(now() AT TIME ZONE 'Asia/Dhaka')::date,
  last_status=CASE WHEN d>0 THEN 'sent' ELSE 'failed' END, last_sent_at=CASE WHEN d>0 THEN now() ELSE last_sent_at END,
  days_left=CASE WHEN d>0 THEN GREATEST(days_left-1,0) ELSE days_left END,
  status=CASE WHEN left_<=0 THEN 'completed' ELSE status END WHERE id=s.id;
 UPDATE public.orders SET delivered_likes=COALESCE(delivered_likes,0)+d, updated_at=now() WHERE id=s.order_id;
 RETURN left_;
END $$;

CREATE OR REPLACE FUNCTION public.admin_adjust_balance(_user uuid, _amount numeric, _reason text, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b numeric;
BEGIN
 UPDATE public.profiles SET balance=balance+_amount WHERE id=_user AND balance+_amount>=0 RETURNING balance INTO b;
 IF NOT FOUND THEN RAISE EXCEPTION 'BALANCE_INVALID'; END IF;
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'balance_adjust',_user::text,jsonb_build_object('amount',_amount,'reason',_reason,'balance',b),_ip);
 RETURN b;
END $$;

-- Refund what the customer actually paid for a completed order.
CREATE OR REPLACE FUNCTION public.admin_refund_order(_id bigint, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; paid numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status IN ('completed','processing','paid') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 paid := o.price - o.refunded_amount;
 UPDATE public.orders SET status='refunded', refunded_amount=o.price, note='Refunded by admin', updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+paid, total_spend=GREATEST(total_spend-CASE WHEN o.status='completed' THEN paid ELSE 0 END,0) WHERE id=o.user_id;
 UPDATE public.auto_like_subscriptions SET status='cancelled' WHERE order_id=_id AND status IN ('active','paused');
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'order_refund',_id::text,jsonb_build_object('amount',paid),_ip);
 RETURN paid;
END $$;

-- Refund the undelivered share of an auto-like package and stop it.
CREATE OR REPLACE FUNCTION public.admin_refund_auto_like(_sub uuid, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.auto_like_subscriptions; r numeric;
BEGIN
 SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=_sub AND status IN ('active','paused') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_REFUNDABLE'; END IF;
 r := CASE WHEN s.likes_total>0 THEN round(s.order_price * s.likes_left / s.likes_total, 2) ELSE 0 END;
 UPDATE public.auto_like_subscriptions SET status='cancelled', likes_left=0 WHERE id=_sub;
 UPDATE public.profiles SET balance=balance+r, total_spend=GREATEST(total_spend-r,0) WHERE id=s.user_id;
 UPDATE public.orders SET refunded_amount=refunded_amount+r, updated_at=now() WHERE id=s.order_id;
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'autolike_refund',_sub::text,jsonb_build_object('amount',r,'likes_left',s.likes_left),_ip);
 RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.settle_likes_order(bigint,integer,text,jsonb), public.apply_auto_like_run(uuid,integer,integer,text,text), public.admin_adjust_balance(uuid,numeric,text,uuid,text), public.admin_refund_order(bigint,uuid,text), public.admin_refund_auto_like(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_likes_order(bigint,integer,text,jsonb), public.apply_auto_like_run(uuid,integer,integer,text,text), public.admin_adjust_balance(uuid,numeric,text,uuid,text), public.admin_refund_order(bigint,uuid,text), public.admin_refund_auto_like(uuid,uuid,text) TO service_role;

INSERT INTO public.settings(key,value) VALUES('announcement','{"text":"","active":false}'::jsonb) ON CONFLICT (key) DO NOTHING;
DROP POLICY IF EXISTS "read public settings" ON public.settings;
CREATE POLICY "read public settings" ON public.settings FOR SELECT TO anon, authenticated USING (key IN ('custom_price_per_220','announcement'));