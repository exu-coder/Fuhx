-- Custom email OTP (replaces Supabase Auth OTP): only SHA-256 hashes are stored, never the plain code.
CREATE TABLE public.email_otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_otp_codes_email_created_idx ON public.email_otp_codes (email, created_at DESC);
GRANT ALL ON public.email_otp_codes TO service_role;
ALTER TABLE public.email_otp_codes ENABLE ROW LEVEL SECURITY;

-- Service-only lookup of an auth user id by email (mirrors email_registered, 0083).
CREATE OR REPLACE FUNCTION public.get_auth_user_id(_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_auth_user_id(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_auth_user_id(text) TO service_role;
