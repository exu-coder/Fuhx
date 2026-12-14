CREATE TABLE public.user_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  kind text NOT NULL,
  ok boolean NOT NULL DEFAULT true,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.user_activity TO service_role;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
CREATE INDEX user_activity_created_idx ON public.user_activity (created_at DESC);
CREATE INDEX user_activity_user_idx ON public.user_activity (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS profiles_phone_idx ON public.profiles (phone);