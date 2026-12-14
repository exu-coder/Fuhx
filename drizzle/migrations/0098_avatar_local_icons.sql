-- Avatar URLs now live locally at /profile-icons/pi_*.jpg (Cloudflare serves them).
-- The old /__l5e/ pattern is kept so already-saved avatar URLs still validate.
-- NOTE: single backslash \.jpg is correct here (standard_conforming_strings=on);
-- a double backslash would make the regex demand a literal backslash in the URL.
CREATE OR REPLACE FUNCTION public.set_my_avatar(_url text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _url IS NOT NULL AND NOT (
       (length(_url) <= 150000 AND _url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$')
    OR _url ~ '^/__l5e/assets-v1/[0-9a-f-]{36}/pi_[0-9]{6,12}\.jpg$'
    OR _url ~ '^/profile-icons/pi_[0-9]{6,12}\.jpg$') THEN
    RAISE EXCEPTION 'Invalid image';
  END IF;
  SELECT count(*) INTO n FROM public.tool_hits WHERE actor = 'avatar:' || auth.uid() AND created_at > now() - interval '1 minute';
  IF n >= 6 THEN RAISE EXCEPTION 'Too many photo changes, wait a minute'; END IF;
  INSERT INTO public.tool_hits(actor) VALUES ('avatar:' || auth.uid());
  UPDATE public.profiles SET avatar_url = _url WHERE id = auth.uid();
END $function$;

CREATE OR REPLACE FUNCTION public.set_avatar_for(_uid uuid, _url text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE last timestamptz;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _url IS NOT NULL AND NOT (
       (length(_url) <= 60000 AND _url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$')
    OR _url ~ '^/__l5e/assets-v1/[0-9a-f-]{36}/pi_[0-9]{6,12}\.jpg$'
    OR _url ~ '^/profile-icons/pi_[0-9]{6,12}\.jpg$') THEN
    RETURN 'invalid';
  END IF;
  SELECT avatar_changed_at INTO last FROM public.profiles WHERE id = _uid FOR UPDATE;
  IF last IS NOT NULL AND last > now() - interval '3 days' THEN
    RETURN 'wait:' || to_char((last + interval '3 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  END IF;
  UPDATE public.profiles SET avatar_url = _url, avatar_changed_at = now() WHERE id = _uid;
  RETURN 'ok';
END $function$;
