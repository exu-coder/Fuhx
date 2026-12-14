CREATE OR REPLACE FUNCTION public.begin_like_queue_attempt(_job uuid,_owner text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue; a public.like_apis; s public.auto_like_subscriptions; p integer; m integer; maxp integer; chosen integer;
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS DISTINCT FROM _job OR st.dispatcher_owner IS DISTINCT FROM _owner THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=_job FOR UPDATE;
 IF j.status NOT IN ('ready','failed_attempt') OR j.attempt>=2 THEN RETURN NULL; END IF;
 IF j.kind='subscription' THEN
  SELECT * INTO s FROM public.auto_like_subscriptions WHERE id=j.subscription_id FOR UPDATE;
  IF NOT FOUND OR s.status<>'active' OR s.likes_left<=0 THEN RETURN jsonb_build_object('cancelled',true); END IF;
  IF j.attempt=0 AND j.source IN ('daily','first') AND s.last_run_date=public.quota_day() THEN RETURN jsonb_build_object('cancelled',true); END IF;
  IF j.source<>'manual' AND coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN jsonb_build_object('unavailable',true); END IF;
  UPDATE public.like_delivery_queue SET requested=least(requested,s.likes_left) WHERE id=j.id RETURNING * INTO j;
 END IF;
 IF j.kind='order' AND NOT EXISTS(SELECT 1 FROM public.orders WHERE id=j.order_id AND status='processing') THEN RETURN jsonb_build_object('cancelled',true); END IF;
 IF j.attempt=1 THEN
  SELECT * INTO a FROM public.like_apis WHERE (queue_position-1)/2=j.pair AND id<>j.api_id AND active AND (cooldown_until IS NULL OR cooldown_until<=now()) AND (daily_limit IS NULL OR CASE WHEN quota_mode='fixed' THEN used_total ELSE used_today END<daily_limit) ORDER BY queue_position LIMIT 1;
 ELSIF j.target_api IS NOT NULL THEN
  SELECT * INTO a FROM public.like_apis WHERE id=j.target_api AND active AND (cooldown_until IS NULL OR cooldown_until<=now()) AND (daily_limit IS NULL OR CASE WHEN quota_mode='fixed' THEN used_total ELSE used_today END<daily_limit);
 ELSE
  SELECT coalesce(max((queue_position-1)/2),0) INTO maxp FROM public.like_apis;
  FOR p IN st.active_pair..maxp LOOP
   FOR m IN 0..1 LOOP
    chosen:=CASE WHEN p=st.active_pair THEN (st.next_member+m)%2 ELSE m END;
    SELECT * INTO a FROM public.like_apis WHERE queue_position=p*2+chosen+1 AND active AND (cooldown_until IS NULL OR cooldown_until<=now()) AND (daily_limit IS NULL OR CASE WHEN quota_mode='fixed' THEN used_total ELSE used_today END<daily_limit);
    EXIT WHEN a.id IS NOT NULL;
   END LOOP;
   EXIT WHEN a.id IS NOT NULL;
  END LOOP;
 END IF;
 IF a.id IS NULL THEN RETURN jsonb_build_object('unavailable',true); END IF;
 UPDATE public.like_api_state SET active_pair=(a.queue_position-1)/2,next_member=1-((a.queue_position-1)%2),active_index=a.queue_position-1 WHERE id=1;
 UPDATE public.like_delivery_queue SET status='calling',attempt=attempt+1,api_id=a.id,pair=(a.queue_position-1)/2,started_at=now() WHERE id=j.id RETURNING * INTO j;
 RETURN jsonb_build_object('id',j.id,'api_id',a.id,'url',a.url,'uid',j.uid,'requested',j.requested,'attempt',j.attempt);
END $$;
REVOKE ALL ON FUNCTION public.begin_like_queue_attempt(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_like_queue_attempt(uuid,text) TO service_role;