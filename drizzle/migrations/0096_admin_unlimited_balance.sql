CREATE OR REPLACE FUNCTION public.can_overdraw(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.credit_accounts WHERE user_id = _user AND enabled)
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = 'admin')
$$;
REVOKE EXECUTE ON FUNCTION public.can_overdraw(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_overdraw(uuid) TO service_role;

DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.place_order(uuid,text,integer,numeric,text,text)'::regprocedure);
  n := replace(d, 'select exists(select 1 from public.credit_accounts where user_id=_user and enabled) into cr;', 'select public.can_overdraw(_user) into cr;');
  IF n = d THEN RAISE EXCEPTION 'place_order pattern not found'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.glory_wallet_charge(uuid)'::regprocedure);
  n := replace(d, 'select exists(select 1 from public.credit_accounts where user_id=o.user_id and enabled) into cr;', 'select public.can_overdraw(o.user_id) into cr;');
  IF n = d THEN RAISE EXCEPTION 'glory_wallet_charge pattern not found'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.prepare_tcp_order_v2(uuid,uuid,integer,text,text,boolean,text[],boolean)'::regprocedure);
  n := replace(d, 'IF p.telegram_id IS NULL AND p.balance<cost THEN', 'IF p.telegram_id IS NULL AND p.balance<cost AND NOT public.can_overdraw(_user) THEN');
  IF n = d THEN RAISE EXCEPTION 'prepare_tcp_order_v2 pattern not found'; END IF;
  EXECUTE n;

  d := pg_get_functiondef('public.reserve_sms(uuid,text,text,text)'::regprocedure);
  n := replace(d, 'IF p.balance<pr THEN', 'IF p.balance<pr AND NOT public.can_overdraw(_user) THEN');
  IF n = d THEN RAISE EXCEPTION 'reserve_sms pattern not found'; END IF;
  EXECUTE n;
END
$mig$;