CREATE OR REPLACE FUNCTION public.recover_like_queue_owner(_owner text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue;
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.dispatcher_owner IS DISTINCT FROM _owner OR st.active_job IS NULL THEN RETURN 'idle'; END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=st.active_job FOR UPDATE;
 IF j.status IN ('calling','uncertain') THEN
  UPDATE public.like_delivery_queue SET status='uncertain' WHERE id=j.id;
  RETURN 'uncertain';
 END IF;
 UPDATE public.like_api_state SET dispatcher_owner=NULL WHERE id=1;
 RETURN 'recoverable';
END $$;
CREATE OR REPLACE FUNCTION public.claim_like_queue_job(_owner text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue;
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS NOT NULL THEN
  SELECT * INTO j FROM public.like_delivery_queue WHERE id=st.active_job;
  IF j.status IN ('calling','uncertain') THEN RETURN jsonb_build_object('blocked',true,'id',j.id); END IF;
  IF st.dispatcher_owner IS NOT NULL AND st.dispatcher_owner IS DISTINCT FROM _owner THEN RETURN NULL; END IF;
  UPDATE public.like_api_state SET dispatcher_owner=_owner WHERE id=1;
  RETURN to_jsonb(j);
 END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE status='pending'
 AND (kind<>'subscription' OR source='manual' OR NOT coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false)) ORDER BY seq LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE public.like_api_state SET active_job=j.id,dispatcher_owner=_owner WHERE id=1;
 UPDATE public.like_delivery_queue SET status='ready' WHERE id=j.id RETURNING * INTO j;
 RETURN to_jsonb(j);
END $$;
CREATE OR REPLACE FUNCTION public.resolve_uncertain_like_job(_job uuid,_delivered integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j public.like_delivery_queue; st public.like_api_state;
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=_job FOR UPDATE;
 IF st.active_job IS DISTINCT FROM _job OR j.status NOT IN ('calling','uncertain') OR j.started_at>now()-interval '2 minutes' OR _delivered<0 OR _delivered>j.requested THEN RAISE EXCEPTION 'NOT_RESOLVABLE'; END IF;
 PERFORM public.record_like_api_result(j.api_id,_delivered,true,'Delivery verified by admin');
 UPDATE public.like_delivery_queue SET status='settling',result=jsonb_build_object('delivered',_delivered,'body','{}'::jsonb,'note','Delivery verified by admin','ok',true) WHERE id=_job;
 UPDATE public.like_api_state SET dispatcher_owner=NULL WHERE id=1;
END $$;
CREATE OR REPLACE FUNCTION public.enqueue_like_delivery(_key text,_kind text,_uid text,_requested integer,_source text,_order bigint DEFAULT NULL,_sub uuid DEFAULT NULL,_telegram text DEFAULT NULL,_target uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j uuid; s public.auto_like_subscriptions;
BEGIN
 IF _requested<=0 OR _requested>1000000 OR _uid !~ '^[0-9]{5,15}$' OR _kind NOT IN ('order','subscription','test') OR length(_key)>200 THEN RAISE EXCEPTION 'INVALID_JOB'; END IF;
 IF _kind='subscription' THEN
  SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=_sub FOR UPDATE;
  IF NOT FOUND OR s.status<>'active' OR s.likes_left<=0 THEN RETURN NULL; END IF;
  IF _source IN ('first','daily') THEN
   SELECT id INTO j FROM public.like_delivery_queue WHERE subscription_id=_sub AND source IN ('first','daily') AND ((created_at AT TIME ZONE 'Asia/Dhaka')-interval '4 hours')::date=public.quota_day() AND status<>'cancelled' ORDER BY seq LIMIT 1;
   IF j IS NOT NULL THEN RETURN j; END IF;
  END IF;
 END IF;
 INSERT INTO public.like_delivery_queue(delivery_key,kind,uid,requested,source,order_id,subscription_id,telegram_id,target_api)
 VALUES(_key,_kind,_uid,_requested,_source,_order,_sub,_telegram,_target) ON CONFLICT(delivery_key) DO NOTHING;
 SELECT id INTO j FROM public.like_delivery_queue WHERE delivery_key=_key;
 RETURN j;
END $$;
REVOKE ALL ON FUNCTION public.recover_like_queue_owner(text),public.resolve_uncertain_like_job(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recover_like_queue_owner(text),public.resolve_uncertain_like_job(uuid,integer) TO service_role;