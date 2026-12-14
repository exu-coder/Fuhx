CREATE TABLE public.banned_devices (
  device_id text PRIMARY KEY CHECK (char_length(device_id) BETWEEN 16 AND 80),
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.banned_devices TO service_role;
ALTER TABLE public.banned_devices ENABLE ROW LEVEL SECURITY;
CREATE INDEX banned_devices_user_idx ON public.banned_devices(user_id);
INSERT INTO public.settings(key, value) VALUES ('ban_redirect_url', '"https://fflikesbd.shop/banned"'::jsonb) ON CONFLICT (key) DO NOTHING;