CREATE TABLE public.auto_like_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 order_id bigint UNIQUE REFERENCES public.orders(id),
 package_name text NOT NULL DEFAULT '',
 player_uid text NOT NULL,
 nickname text,
 likes_per_day integer NOT NULL DEFAULT 220,
 days_total integer NOT NULL,
 days_left integer NOT NULL,
 status text NOT NULL DEFAULT 'active',
 last_run_date date,
 last_status text NOT NULL DEFAULT 'waiting',
 last_sent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.auto_like_subscriptions TO authenticated;
GRANT ALL ON public.auto_like_subscriptions TO service_role;
ALTER TABLE public.auto_like_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin subs read" ON public.auto_like_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.admin_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 device_hash text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'pending',
 ip text,
 user_agent text,
 info jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_seen timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz
);
GRANT ALL ON public.admin_devices TO service_role;
ALTER TABLE public.admin_devices ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.admin_login_attempts (
 id bigserial PRIMARY KEY,
 user_id uuid,
 ip text,
 ok boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_login_attempts TO service_role;
GRANT USAGE ON SEQUENCE public.admin_login_attempts_id_seq TO service_role;
ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.job_locks (name text PRIMARY KEY, locked_until timestamptz NOT NULL);
GRANT ALL ON public.job_locks TO service_role;
ALTER TABLE public.job_locks ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.acquire_job_lock(_name text, _seconds integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
 INSERT INTO public.job_locks(name,locked_until) VALUES(_name, now()+make_interval(secs=>_seconds))
 ON CONFLICT (name) DO UPDATE SET locked_until=excluded.locked_until WHERE public.job_locks.locked_until < now();
 RETURN FOUND;
END $$;
REVOKE EXECUTE ON FUNCTION public.acquire_job_lock(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_job_lock(text,integer) TO service_role;