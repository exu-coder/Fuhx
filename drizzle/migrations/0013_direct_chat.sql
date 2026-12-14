ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chat_id text;
UPDATE public.profiles SET chat_id = upper(substr(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),1,20)) WHERE chat_id IS NULL;
ALTER TABLE public.profiles ALTER COLUMN chat_id SET DEFAULT upper(substr(replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),1,20));
CREATE UNIQUE INDEX IF NOT EXISTS profiles_chat_id_key ON public.profiles(chat_id);

CREATE TABLE public.chat_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester uuid NOT NULL,
  addressee uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.chat_connections(requester);
CREATE INDEX ON public.chat_connections(addressee);
GRANT SELECT ON public.chat_connections TO authenticated;
GRANT ALL ON public.chat_connections TO service_role;
ALTER TABLE public.chat_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "participants read connections" ON public.chat_connections FOR SELECT TO authenticated
  USING (auth.uid() IN (requester, addressee) OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.direct_messages (
  id bigserial PRIMARY KEY,
  connection_id uuid NOT NULL REFERENCES public.chat_connections(id) ON DELETE CASCADE,
  sender uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.direct_messages(connection_id, id);
GRANT SELECT ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;
GRANT USAGE ON SEQUENCE public.direct_messages_id_seq TO service_role;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "participants read messages" ON public.direct_messages FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR EXISTS (SELECT 1 FROM public.chat_connections c WHERE c.id = connection_id AND c.status = 'accepted' AND auth.uid() IN (c.requester, c.addressee)));

ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_connections;
ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;

CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET avatar_url = _url WHERE id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.set_my_avatar(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_avatar(text) TO authenticated;

CREATE POLICY "avatar own upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatar own update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "avatar public read" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');