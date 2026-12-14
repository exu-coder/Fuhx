CREATE TABLE public.tool_nonces (
  nonce text PRIMARY KEY,
  user_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.tool_nonces TO service_role;
ALTER TABLE public.tool_nonces ENABLE ROW LEVEL SECURITY;
CREATE INDEX tool_nonces_exp_idx ON public.tool_nonces(expires_at);