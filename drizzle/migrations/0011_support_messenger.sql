CREATE TABLE public.support_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  name text NOT NULL,
  phone text NOT NULL,
  device text NOT NULL DEFAULT '',
  ip text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  admin_unread integer NOT NULL DEFAULT 0,
  user_unread integer NOT NULL DEFAULT 0,
  last_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.support_messages (
  id bigserial PRIMARY KEY,
  thread_id uuid NOT NULL REFERENCES public.support_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  from_admin boolean NOT NULL DEFAULT false,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_messages_thread_idx ON public.support_messages(thread_id, id);
GRANT SELECT ON public.support_threads, public.support_messages TO authenticated;
GRANT ALL ON public.support_threads, public.support_messages TO service_role;
GRANT USAGE ON SEQUENCE public.support_messages_id_seq TO service_role;
ALTER TABLE public.support_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or admin threads" ON public.support_threads FOR SELECT TO authenticated USING (user_id = auth.uid() OR has_role(auth.uid(),'admin'));
CREATE POLICY "own or admin messages" ON public.support_messages FOR SELECT TO authenticated USING (user_id = auth.uid() OR has_role(auth.uid(),'admin'));
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;