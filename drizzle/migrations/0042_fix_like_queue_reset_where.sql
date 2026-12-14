CREATE OR REPLACE FUNCTION public.reset_like_queue_day() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; d date:=public.quota_day();
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.rotation_day IS DISTINCT FROM d THEN
  UPDATE public.like_apis SET used_today=0,delivered_today=0 WHERE id IS NOT NULL;
  UPDATE public.like_api_state SET active_pair=0,next_member=0,active_index=0,rotation_day=d WHERE id=1;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.reset_like_queue_day() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reset_like_queue_day() TO service_role;