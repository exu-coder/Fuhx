CREATE UNIQUE INDEX IF NOT EXISTS api_keys_one_active ON public.api_keys(user_id) WHERE revoked_at IS NULL;

CREATE OR REPLACE FUNCTION public.swap_api_key(_user uuid, _hash text, _prefix text, _last4 text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id uuid; attempt integer;
BEGIN
  IF _hash !~ '^[a-f0-9]{64}$' OR length(_prefix) <> 8 OR length(_last4) <> 4 THEN RAISE EXCEPTION 'INVALID_KEY'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('api-key:' || _user::text, 0));
  FOR attempt IN 1..2 LOOP
    BEGIN
      UPDATE public.api_keys SET revoked_at = clock_timestamp() WHERE user_id = _user AND revoked_at IS NULL;
      INSERT INTO public.api_keys(user_id, key_hash, prefix, last4) VALUES (_user, _hash, _prefix, _last4) RETURNING id INTO new_id;
      RETURN new_id;
    EXCEPTION WHEN unique_violation THEN
      IF attempt = 2 THEN RAISE; END IF;
    END;
  END LOOP;
  RAISE EXCEPTION 'KEY_SWAP_FAILED';
END;
$$;
REVOKE ALL ON FUNCTION public.swap_api_key(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.swap_api_key(uuid,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admit_api_request(_key uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE request_count integer; admitted_at timestamptz;
BEGIN
  PERFORM 1 FROM public.api_keys WHERE id = _key AND revoked_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN -1; END IF;
  admitted_at := clock_timestamp();
  SELECT count(*) INTO request_count FROM public.api_requests WHERE key_id = _key AND created_at >= admitted_at - interval '1 minute';
  IF request_count >= 60 THEN RETURN 61; END IF;
  INSERT INTO public.api_requests(key_id, created_at) VALUES (_key, admitted_at);
  RETURN request_count + 1;
END;
$$;
REVOKE ALL ON FUNCTION public.admit_api_request(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_api_request(uuid) TO service_role;