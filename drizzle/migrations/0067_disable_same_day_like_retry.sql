CREATE OR REPLACE FUNCTION public.finish_like_queue_job(_job uuid, _owner text, _unavailable boolean DEFAULT false, _cancelled boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE st public.like_api_state; j public.like_delivery_queue; r jsonb; l integer; d integer;
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS DISTINCT FROM _job OR st.dispatcher_owner IS DISTINCT FROM _owner THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=_job FOR UPDATE;
 IF j.status='calling' OR j.status='uncertain' THEN RETURN NULL; END IF;
 IF _unavailable AND j.attempt=0 THEN
  UPDATE public.like_delivery_queue SET status='pending' WHERE id=_job;
  UPDATE public.like_api_state SET active_job=NULL,dispatcher_owner=NULL WHERE id=1;
  RETURN jsonb_build_object('waiting',true);
 END IF;
 d:=coalesce((j.result->>'delivered')::integer,0);
 IF NOT _cancelled THEN
  IF j.kind='order' THEN
   IF j.telegram_id IS NULL THEN r:=public.settle_likes_order(j.order_id,d,j.result->>'note',j.result->'body');
   ELSE r:=public.settle_order_telegram(j.order_id,d,j.result->>'note',j.result->'body'); END IF;
  ELSIF j.kind='subscription' THEN
   l:=public.apply_auto_like_run(j.subscription_id,j.requested,least(d,j.requested),j.result->>'note',j.source);
  END IF;
 END IF;
 UPDATE public.like_delivery_queue SET status=CASE WHEN _cancelled THEN 'cancelled' ELSE 'completed' END,finished_at=now(),external_refund=CASE WHEN telegram_id IS NOT NULL THEN coalesce((r->>'refunded')::numeric,0) ELSE 0 END,result=coalesce(result,'{}')||jsonb_build_object('settlement',r,'left',l) WHERE id=_job RETURNING * INTO j;
 UPDATE public.like_api_state SET active_job=NULL,dispatcher_owner=NULL WHERE id=1;
 RETURN to_jsonb(j);
END $function$;
REVOKE ALL ON FUNCTION public.finish_like_queue_job(uuid,text,boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_like_queue_job(uuid,text,boolean,boolean) TO service_role;