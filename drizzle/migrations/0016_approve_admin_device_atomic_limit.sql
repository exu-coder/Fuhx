CREATE OR REPLACE FUNCTION public.approve_admin_device(_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE approved_count integer;
BEGIN
  LOCK TABLE public.admin_devices IN SHARE ROW EXCLUSIVE MODE;
  PERFORM 1 FROM public.admin_devices WHERE id = _id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'DEVICE_NOT_PENDING'; END IF;
  SELECT count(*) INTO approved_count FROM public.admin_devices WHERE status = 'approved';
  IF approved_count >= 3 THEN RAISE EXCEPTION 'DEVICE_LIMIT'; END IF;
  UPDATE public.admin_devices SET status = 'approved', decided_at = now() WHERE id = _id;
END
$function$;
REVOKE ALL ON FUNCTION public.approve_admin_device(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_admin_device(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_admin_device(uuid) TO service_role;