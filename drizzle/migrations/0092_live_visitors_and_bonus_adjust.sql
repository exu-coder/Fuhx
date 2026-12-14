CREATE TABLE public.live_visitors (
  visitor_id text PRIMARY KEY CHECK (visitor_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  user_id uuid,
  path text NOT NULL DEFAULT '/' CHECK (char_length(path) <= 120),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_visitors_last_seen_idx ON public.live_visitors (last_seen);
CREATE INDEX live_visitors_user_idx ON public.live_visitors (user_id);
GRANT ALL ON public.live_visitors TO service_role;
ALTER TABLE public.live_visitors ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.admin_adjust_bonus(_user uuid, _amount numeric, _reason text, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b numeric;
BEGIN
 IF _amount IS NULL OR _amount = 0 OR abs(_amount) > 100000 THEN RAISE EXCEPTION 'AMOUNT_INVALID'; END IF;
 UPDATE public.profiles SET bonus_balance = bonus_balance + _amount WHERE id = _user AND bonus_balance + _amount >= 0 RETURNING bonus_balance INTO b;
 IF b IS NULL THEN RAISE EXCEPTION 'BONUS_INVALID'; END IF;
 INSERT INTO public.admin_audit_log(admin_id, action, target, details, ip)
 VALUES (_admin, 'bonus_adjust', _user::text, jsonb_build_object('amount', _amount, 'reason', _reason, 'bonus_balance', b), _ip);
 RETURN b;
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_bonus(uuid,numeric,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_bonus(uuid,numeric,text,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_live_stats(_window_seconds integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE since timestamptz := now() - make_interval(secs => greatest(30, least(_window_seconds, 3600)));
DECLARE r jsonb;
BEGIN
 DELETE FROM public.live_visitors WHERE last_seen < now() - interval '1 hour';
 SELECT jsonb_build_object(
  'live', (SELECT count(*) FROM public.live_visitors WHERE last_seen >= since),
  'live_signed_in', (SELECT count(DISTINCT user_id) FROM public.live_visitors WHERE last_seen >= since AND user_id IS NOT NULL),
  'paid', (SELECT count(*) FROM public.profiles p WHERE p.balance > 0 OR p.total_spend > 0 OR p.telegram_id IS NOT NULL
            OR EXISTS (SELECT 1 FROM public.deposits d WHERE d.user_id = p.id AND d.status = 'approved')),
  'people', coalesce((SELECT jsonb_agg(x ORDER BY x->>'last_seen' DESC) FROM (
     SELECT jsonb_build_object('user_id', v.user_id, 'name', coalesce(pr.display_name, ''), 'pin', coalesce(pr.support_pin, ''), 'path', v.path, 'last_seen', v.last_seen) AS x
     FROM public.live_visitors v LEFT JOIN public.profiles pr ON pr.id = v.user_id
     WHERE v.last_seen >= since ORDER BY v.last_seen DESC LIMIT 30) s), '[]'::jsonb)
 ) INTO r;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.admin_live_stats(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_live_stats(integer) TO service_role;