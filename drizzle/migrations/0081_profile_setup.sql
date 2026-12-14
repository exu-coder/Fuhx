ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS setup_done boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET setup_done = true;

CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _url IS NOT NULL AND NOT (
       (length(_url) <= 150000 AND _url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$')
    OR _url ~ '^/__l5e/assets-v1/[0-9a-f-]{36}/pi_[0-9]{6,12}\.jpg$') THEN
    RAISE EXCEPTION 'Invalid image';
  END IF;
  SELECT count(*) INTO n FROM public.tool_hits WHERE actor = 'avatar:' || auth.uid() AND created_at > now() - interval '1 minute';
  IF n >= 6 THEN RAISE EXCEPTION 'Too many photo changes, wait a minute'; END IF;
  INSERT INTO public.tool_hits(actor) VALUES ('avatar:' || auth.uid());
  UPDATE public.profiles SET avatar_url = _url WHERE id = auth.uid();
END $function$;

CREATE OR REPLACE FUNCTION public.complete_profile_setup(_name text, _avatar text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE nm text := btrim(coalesce(_name,''));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF nm <> '' AND (char_length(nm) < 2 OR char_length(nm) > 24) THEN RAISE EXCEPTION 'Name must be 2-24 characters'; END IF;
  IF _avatar IS NOT NULL THEN PERFORM public.set_my_avatar(_avatar); END IF;
  UPDATE public.profiles SET setup_done = true,
    display_name = CASE WHEN nm <> '' THEN nm ELSE display_name END
  WHERE id = auth.uid();
END $function$;
REVOKE ALL ON FUNCTION public.complete_profile_setup(text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_profile_setup(text,text) TO authenticated;