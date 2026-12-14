CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _url IS NOT NULL AND (length(_url) > 150000 OR _url !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$') THEN
    RAISE EXCEPTION 'Invalid image';
  END IF;
  SELECT count(*) INTO n FROM public.tool_hits WHERE actor = 'avatar:' || auth.uid() AND created_at > now() - interval '1 minute';
  IF n >= 3 THEN RAISE EXCEPTION 'Too many photo changes, wait a minute'; END IF;
  INSERT INTO public.tool_hits(actor) VALUES ('avatar:' || auth.uid());
  UPDATE public.profiles SET avatar_url = _url WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.set_my_avatar(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_avatar(text) TO authenticated;