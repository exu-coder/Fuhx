CREATE TABLE public.turnstile_daily (user_id uuid PRIMARY KEY, day text NOT NULL, verified_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.turnstile_daily TO authenticated;
GRANT ALL ON public.turnstile_daily TO service_role;
ALTER TABLE public.turnstile_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own daily verification" ON public.turnstile_daily FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE TABLE public.turnstile_used_tokens (token_hash text PRIMARY KEY, used_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.turnstile_used_tokens TO service_role;
ALTER TABLE public.turnstile_used_tokens ENABLE ROW LEVEL SECURITY;