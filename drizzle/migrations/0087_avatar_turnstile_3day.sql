ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_changed_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_avatar_for(_uid uuid, _url text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE last timestamptz;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _url IS NOT NULL AND NOT (
       (length(_url) <= 60000 AND _url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$')
    OR _url ~ '^/__l5e/assets-v1/[0-9a-f-]{36}/pi_[0-9]{6,12}\.jpg$') THEN
    RETURN 'invalid';
  END IF;
  SELECT avatar_changed_at INTO last FROM public.profiles WHERE id = _uid FOR UPDATE;
  IF last IS NOT NULL AND last > now() - interval '3 days' THEN
    RETURN 'wait:' || to_char((last + interval '3 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  END IF;
  UPDATE public.profiles SET avatar_url = _url, avatar_changed_at = now() WHERE id = _uid;
  RETURN 'ok';
END $function$;
REVOKE ALL ON FUNCTION public.set_avatar_for(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_avatar_for(uuid, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.set_my_avatar(text) FROM authenticated;

CREATE OR REPLACE FUNCTION public.complete_profile_setup(_name text, _avatar text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE nm text := btrim(coalesce(_name,''));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF nm <> '' AND (char_length(nm) < 2 OR char_length(nm) > 24) THEN RAISE EXCEPTION 'Name must be 2-24 characters'; END IF;
  UPDATE public.profiles SET setup_done = true,
    display_name = CASE WHEN nm <> '' THEN nm ELSE display_name END
  WHERE id = auth.uid();
END $function$;