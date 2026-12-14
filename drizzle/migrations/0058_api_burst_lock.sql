CREATE OR REPLACE FUNCTION public.admit_api_request(_key uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c30 integer; c60 integer; admitted_at timestamptz;
BEGIN
  PERFORM 1 FROM public.api_keys WHERE id = _key AND revoked_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN -1; END IF;
  admitted_at := clock_timestamp();
  -- Burst lock: 60+ requests inside 30 seconds locks the key for 60 seconds.
  IF EXISTS (SELECT 1 FROM public.tool_hits WHERE actor = 'apilock:' || _key::text AND created_at > admitted_at - interval '60 seconds') THEN RETURN 62; END IF;
  SELECT count(*) FILTER (WHERE created_at >= admitted_at - interval '30 seconds'), count(*)
    INTO c30, c60 FROM public.api_requests WHERE key_id = _key AND created_at >= admitted_at - interval '1 minute';
  IF c30 >= 60 THEN
    INSERT INTO public.tool_hits(actor, created_at) VALUES ('apilock:' || _key::text, admitted_at);
    RETURN 62;
  END IF;
  IF c60 >= 60 THEN RETURN 61; END IF;
  INSERT INTO public.api_requests(key_id, created_at) VALUES (_key, admitted_at);
  RETURN c60 + 1;
END $$;
REVOKE ALL ON FUNCTION public.admit_api_request(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_api_request(uuid) TO service_role;