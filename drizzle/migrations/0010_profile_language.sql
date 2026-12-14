ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';
CREATE OR REPLACE FUNCTION public.set_my_language(_lang text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _lang NOT IN ('en','bn') THEN RAISE EXCEPTION 'invalid language'; END IF;
  UPDATE public.profiles SET language = _lang WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.set_my_language(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_my_language(text) TO authenticated;