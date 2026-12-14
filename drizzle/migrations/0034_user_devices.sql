CREATE TABLE public.user_devices (
  user_id uuid NOT NULL,
  device_id text NOT NULL CHECK (char_length(device_id) BETWEEN 16 AND 80),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, device_id)
);
GRANT ALL ON public.user_devices TO service_role;
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
CREATE INDEX user_devices_device_idx ON public.user_devices(device_id);