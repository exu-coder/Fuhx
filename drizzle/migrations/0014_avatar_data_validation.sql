CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _url IS NOT NULL AND (length(_url) > 150000 OR _url !~ '^data:image/(jpeg|png|webp);base64,') THEN
    RAISE EXCEPTION 'Invalid image';
  END IF;
  UPDATE public.profiles SET avatar_url = _url WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.set_my_avatar(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_avatar(text) TO authenticated;