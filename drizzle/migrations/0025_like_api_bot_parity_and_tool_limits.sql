ALTER TABLE public.like_apis ADD COLUMN IF NOT EXISTS consecutive_fails integer NOT NULL DEFAULT 0;
ALTER TABLE public.like_apis ADD COLUMN IF NOT EXISTS cooldown_until timestamptz;
COMMENT ON COLUMN public.like_apis.preferred IS 'DEPRECATED: rotation pointer lives in like_api_state.active_index';
ALTER TABLE public.auto_like_subscriptions ADD COLUMN IF NOT EXISTS last_delivered integer NOT NULL DEFAULT 0;
ALTER TABLE public.auto_like_subscriptions ADD COLUMN IF NOT EXISTS retried_on date;

-- Like API pool is server-only: no browser access at all, admins included.
DROP POLICY IF EXISTS "admin apis" ON public.like_apis;
REVOKE ALL ON public.like_apis FROM anon, authenticated;
GRANT ALL ON public.like_apis TO service_role;

CREATE TABLE IF NOT EXISTS public.like_api_state (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  active_index integer NOT NULL DEFAULT 0,
  next_slot_at timestamptz NOT NULL DEFAULT now(),
  last_batch_day date
);
GRANT ALL ON public.like_api_state TO service_role;
ALTER TABLE public.like_api_state ENABLE ROW LEVEL SECURITY;
INSERT INTO public.like_api_state(id) VALUES (1) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.tool_hits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tool_hits_actor_at ON public.tool_hits(actor, created_at);
GRANT ALL ON public.tool_hits TO service_role;
ALTER TABLE public.tool_hits ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.tool_cache (
  uid text PRIMARY KEY,
  info jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.tool_cache TO service_role;
ALTER TABLE public.tool_cache ENABLE ROW LEVEL SECURITY;

-- Quota day starts at 04:00 Asia/Dhaka.
CREATE OR REPLACE FUNCTION public.quota_day() RETURNS date LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT ((now() AT TIME ZONE 'Asia/Dhaka') - interval '4 hours')::date $$;

DROP FUNCTION IF EXISTS public.claim_like_api();
-- Strict round-robin from active_index; skips cooled-down / exhausted / excluded APIs and advances the pointer. Does NOT consume quota.
CREATE OR REPLACE FUNCTION public.claim_like_api(_skip uuid DEFAULT NULL) RETURNS public.like_apis
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st public.like_api_state; ids uuid[]; n int; i int; idx int; a public.like_apis;
BEGIN
  SELECT * INTO st FROM public.like_api_state WHERE id = 1 FOR UPDATE;
  SELECT array_agg(id ORDER BY created_at, id) INTO ids FROM public.like_apis WHERE active;
  n := coalesce(array_length(ids, 1), 0);
  IF n = 0 THEN RETURN NULL; END IF;
  FOR i IN 0..n-1 LOOP
    idx := ((st.active_index % n) + n + i) % n;
    SELECT * INTO a FROM public.like_apis WHERE id = ids[idx + 1];
    IF a.id IS DISTINCT FROM _skip
       AND (a.cooldown_until IS NULL OR a.cooldown_until <= now())
       AND (a.daily_limit IS NULL
            OR (a.quota_mode = 'fixed' AND a.used_total < a.daily_limit)
            OR (a.quota_mode <> 'fixed' AND a.used_today < a.daily_limit)) THEN
      UPDATE public.like_api_state SET active_index = idx WHERE id = 1;
      RETURN a;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- Quota counts only when likes were delivered; 5 consecutive failures -> 30 min cooldown.
CREATE OR REPLACE FUNCTION public.record_like_api_result(_id uuid, _delivered integer, _ok boolean, _note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(_delivered, 0) > 0 THEN
    UPDATE public.like_apis SET used_today = used_today + 1, used_total = used_total + 1,
      delivered_today = delivered_today + _delivered, success_count = success_count + 1,
      consecutive_fails = 0, cooldown_until = NULL, last_error = NULL, last_used_at = now() WHERE id = _id;
  ELSIF NOT _ok THEN
    UPDATE public.like_apis SET fail_count = fail_count + 1,
      consecutive_fails = CASE WHEN consecutive_fails + 1 >= 5 THEN 0 ELSE consecutive_fails + 1 END,
      cooldown_until = CASE WHEN consecutive_fails + 1 >= 5 THEN now() + interval '30 minutes' ELSE cooldown_until END,
      last_error = _note, last_used_at = now() WHERE id = _id;
  ELSE
    UPDATE public.like_apis SET last_error = _note, last_used_at = now() WHERE id = _id;
  END IF;
END $$;

-- Global 7-second slot between every like API hit. Returns milliseconds to wait before calling.
CREATE OR REPLACE FUNCTION public.reserve_api_slot() RETURNS double precision
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t timestamptz;
BEGIN
  SELECT greatest(now(), next_slot_at) INTO t FROM public.like_api_state WHERE id = 1 FOR UPDATE;
  UPDATE public.like_api_state SET next_slot_at = t + interval '7 seconds' WHERE id = 1;
  RETURN extract(epoch FROM (t - now())) * 1000;
END $$;

-- Admin pointer move (quota untouched).
CREATE OR REPLACE FUNCTION public.shift_like_api(_dir integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; r int;
BEGIN
  SELECT count(*) INTO n FROM public.like_apis WHERE active;
  IF n = 0 THEN RETURN -1; END IF;
  UPDATE public.like_api_state SET active_index = (((active_index % n) + n + _dir) % n + n) % n WHERE id = 1 RETURNING active_index INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.apply_auto_like_run(_sub uuid, _requested integer, _delivered integer, _note text, _source text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s public.auto_like_subscriptions; d integer; left_ integer; qd date := public.quota_day();
BEGIN
 SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=_sub FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), s.likes_left);
 left_ := s.likes_left - d;
 INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,note,source)
 VALUES(s.id,s.user_id,qd,_requested,d,_note,_source);
 UPDATE public.auto_like_subscriptions SET likes_left=left_, last_run_date=qd,
  last_delivered=CASE WHEN _source='retry' AND s.last_run_date=qd THEN s.last_delivered+d ELSE d END,
  retried_on=CASE WHEN _source='retry' THEN qd ELSE retried_on END,
  last_status=CASE WHEN d>0 THEN 'sent' ELSE 'failed' END, last_sent_at=CASE WHEN d>0 THEN now() ELSE last_sent_at END,
  days_left=CASE WHEN d>0 AND _source<>'retry' THEN GREATEST(days_left-1,0) ELSE days_left END,
  status=CASE WHEN left_<=0 THEN 'completed' ELSE status END WHERE id=s.id;
 UPDATE public.orders SET delivered_likes=COALESCE(delivered_likes,0)+d, updated_at=now() WHERE id=s.order_id;
 RETURN left_;
END $function$;

REVOKE ALL ON FUNCTION public.claim_like_api(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_like_api_result(uuid, integer, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reserve_api_slot() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.shift_like_api(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_auto_like_run(uuid, integer, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_like_api(uuid), public.record_like_api_result(uuid, integer, boolean, text), public.reserve_api_slot(), public.shift_like_api(integer), public.apply_auto_like_run(uuid, integer, integer, text, text), public.quota_day() TO service_role;