CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  key_hash text NOT NULL UNIQUE,
  prefix text NOT NULL,
  last4 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX api_keys_one_active ON public.api_keys(user_id) WHERE revoked_at IS NULL;

CREATE TABLE public.api_requests (
  id bigserial PRIMARY KEY,
  key_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.api_requests TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.api_requests_id_seq TO service_role;
ALTER TABLE public.api_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX api_requests_key_time ON public.api_requests(key_id, created_at);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'web';