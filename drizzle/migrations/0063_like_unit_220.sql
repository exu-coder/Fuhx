-- 220-like unit: delivery at or above the 200-like base of an order is charged in full; below it, charge per 200-like base.
CREATE OR REPLACE FUNCTION public.like_charge(_price numeric, _ordered integer, _delivered integer)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN _delivered<=0 OR _ordered<=0 THEN 0::numeric
  WHEN _ordered % 220 = 0 AND _delivered >= _ordered/220*200 THEN _price
  WHEN _ordered % 220 = 0 THEN round(_price * _delivered / (_ordered/220*200), 2)
  ELSE round(_price * _delivered / _ordered, 2) END
$$;
REVOKE ALL ON FUNCTION public.like_charge(numeric,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.like_charge(numeric,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.settle_likes_order(_id bigint, _delivered integer, _note text, _resp jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o public.orders; d integer; charge numeric; refund numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 charge := public.like_charge(o.price, o.likes, d);
 refund := o.price - charge;
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET balance=balance+refund, total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund);
END $function$;

CREATE OR REPLACE FUNCTION public.settle_order_telegram(_id bigint, _delivered integer, _note text, _resp jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o public.orders; d integer; charge numeric; refund numeric;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 d := LEAST(GREATEST(COALESCE(_delivered,0),0), o.likes);
 charge := public.like_charge(o.price, o.likes, d);
 refund := o.price - charge;
 UPDATE public.orders SET status = CASE WHEN d=0 THEN 'refunded' ELSE 'completed' END, delivered_likes=d, refunded_amount=refund, api_response=_resp, note=_note, updated_at=now() WHERE id=_id;
 UPDATE public.profiles SET total_spend=total_spend+charge WHERE id=o.user_id;
 RETURN jsonb_build_object('delivered',d,'charged',charge,'refunded',refund);
END $function$;

CREATE OR REPLACE FUNCTION public.enqueue_daily_like_jobs()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE st public.like_api_state; s public.auto_like_subscriptions; n integer:=0; d date:=public.quota_day();
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF (now() AT TIME ZONE 'Asia/Dhaka')::time < time '04:30' OR st.last_batch_day=d OR coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM public.auto_like_subscriptions WHERE status='active' AND likes_left>0 AND (last_run_date IS NULL OR last_run_date<d) ORDER BY created_at,id LOOP
  PERFORM public.enqueue_like_delivery('daily:'||s.id||':'||d,'subscription',s.player_uid,least(220,s.likes_left),'daily',NULL,s.id);
  n:=n+1;
 END LOOP;
 UPDATE public.like_api_state SET last_batch_day=d WHERE id=1;
 RETURN n;
END $function$;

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
   IF j.source<>'retry' AND d>0 AND d<50 AND l>0 THEN
    PERFORM public.enqueue_like_delivery('retry:'||j.subscription_id||':'||public.quota_day(),'subscription',j.uid,least(greatest(220-d,1),greatest(l,0)),'retry',NULL,j.subscription_id);
   END IF;
  END IF;
 END IF;
 UPDATE public.like_delivery_queue SET status=CASE WHEN _cancelled THEN 'cancelled' ELSE 'completed' END,finished_at=now(),external_refund=CASE WHEN telegram_id IS NOT NULL THEN coalesce((r->>'refunded')::numeric,0) ELSE 0 END,result=coalesce(result,'{}')||jsonb_build_object('settlement',r,'left',l) WHERE id=_job RETURNING * INTO j;
 UPDATE public.like_api_state SET active_job=NULL,dispatcher_owner=NULL WHERE id=1;
 RETURN to_jsonb(j);
END $function$;

-- Running packages now receive 220 likes per day.
UPDATE public.auto_like_subscriptions SET likes_per_day=220, days_left=ceil(likes_left/220.0)::int WHERE status IN ('active','paused') AND likes_per_day=200;