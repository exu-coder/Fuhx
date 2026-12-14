CREATE TABLE public.refund_events (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  stage text NOT NULL CHECK (stage IN ('preview','confirm','success','failure')),
  source text NOT NULL,
  user_id uuid,
  uid text,
  amount numeric NOT NULL DEFAULT 0,
  detail text
);
GRANT ALL ON public.refund_events TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.refund_events_id_seq TO service_role;
ALTER TABLE public.refund_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX refund_events_created_idx ON public.refund_events (created_at DESC);