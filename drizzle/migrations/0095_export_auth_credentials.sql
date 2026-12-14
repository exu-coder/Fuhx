CREATE OR REPLACE FUNCTION public.export_auth_credentials()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'users', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', u.id,
        'encrypted_password', u.encrypted_password,
        'confirmed_at', u.email_confirmed_at,
        'banned_until', u.banned_until,
        'is_anonymous', u.is_anonymous))
      FROM auth.users u), '[]'::jsonb),
    'identities', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', i.id,
        'user_id', i.user_id,
        'identity_data', i.identity_data,
        'provider', i.provider,
        'provider_id', i.provider_id,
        'last_sign_in_at', i.last_sign_in_at,
        'created_at', i.created_at,
        'updated_at', i.updated_at))
      FROM auth.identities i), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.export_auth_credentials() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_auth_credentials() TO service_role;

COMMENT ON FUNCTION public.export_auth_credentials() IS 'Owner DB-copy only (scripts/sync-target-db.ts); service_role only; never expose to clients or Telegram backups.';