CREATE SEQUENCE public.like_api_position_seq;
ALTER TABLE public.like_apis ADD COLUMN queue_position integer;
WITH ranked AS (SELECT id,row_number() OVER(ORDER BY created_at,id)::int AS n FROM public.like_apis) UPDATE public.like_apis a SET queue_position=r.n FROM ranked r WHERE a.id=r.id;
DO $$ BEGIN PERFORM setval('public.like_api_position_seq',GREATEST((SELECT coalesce(max(queue_position),0) FROM public.like_apis),1),(SELECT count(*)>0 FROM public.like_apis)); END $$;
ALTER TABLE public.like_apis ALTER COLUMN queue_position SET DEFAULT nextval('public.like_api_position_seq');
CREATE UNIQUE INDEX like_api_queue_position ON public.like_apis(queue_position);
GRANT USAGE,SELECT ON SEQUENCE public.like_api_position_seq TO service_role;
ALTER TABLE public.like_api_state ADD COLUMN active_pair integer NOT NULL DEFAULT 0, ADD COLUMN next_member integer NOT NULL DEFAULT 0, ADD COLUMN rotation_day date, ADD COLUMN active_job uuid, ADD COLUMN dispatcher_owner text;
UPDATE public.like_api_state SET rotation_day=public.quota_day() WHERE id=1;
CREATE TABLE public.like_delivery_queue (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 delivery_key text NOT NULL UNIQUE, kind text NOT NULL, order_id bigint REFERENCES public.orders(id),
 subscription_id uuid REFERENCES public.auto_like_subscriptions(id), uid text NOT NULL, requested integer NOT NULL,
 source text NOT NULL DEFAULT 'instant', telegram_id text, target_api uuid REFERENCES public.like_apis(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'pending', attempt integer NOT NULL DEFAULT 0, api_id uuid REFERENCES public.like_apis(id) ON DELETE SET NULL,
 pair integer, started_at timestamptz, result jsonb, external_refund numeric NOT NULL DEFAULT 0,
 refund_done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
GRANT ALL ON public.like_delivery_queue TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.like_delivery_queue_seq_seq TO service_role;
ALTER TABLE public.like_delivery_queue ENABLE ROW LEVEL SECURITY;
CREATE INDEX like_queue_pending ON public.like_delivery_queue(seq) WHERE status IN ('pending','ready','failed_attempt');
REVOKE ALL ON public.like_apis FROM anon,authenticated;
CREATE OR REPLACE FUNCTION public.reset_like_queue_day() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; d date:=public.quota_day();
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.rotation_day IS DISTINCT FROM d THEN
  UPDATE public.like_apis SET used_today=0,delivered_today=0;
  UPDATE public.like_api_state SET active_pair=0,next_member=0,active_index=0,rotation_day=d WHERE id=1;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.enqueue_like_delivery(_key text,_kind text,_uid text,_requested integer,_source text,_order bigint DEFAULT NULL,_sub uuid DEFAULT NULL,_telegram text DEFAULT NULL,_target uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j uuid;
BEGIN
 IF _requested<=0 OR _requested>1000000 OR _uid !~ '^[0-9]{5,15}$' OR _kind NOT IN ('order','subscription','test') OR length(_key)>200 THEN RAISE EXCEPTION 'INVALID_JOB'; END IF;
 INSERT INTO public.like_delivery_queue(delivery_key,kind,uid,requested,source,order_id,subscription_id,telegram_id,target_api)
 VALUES(_key,_kind,_uid,_requested,_source,_order,_sub,_telegram,_target) ON CONFLICT(delivery_key) DO NOTHING;
 SELECT id INTO j FROM public.like_delivery_queue WHERE delivery_key=_key;
 RETURN j;
END $$;
CREATE OR REPLACE FUNCTION public.enqueue_daily_like_jobs() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; s public.auto_like_subscriptions; n integer:=0; d date:=public.quota_day();
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF (now() AT TIME ZONE 'Asia/Dhaka')::time < time '04:30' OR st.last_batch_day=d OR coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM public.auto_like_subscriptions WHERE status='active' AND likes_left>0 AND (last_run_date IS NULL OR last_run_date<d) ORDER BY created_at,id LOOP
  PERFORM public.enqueue_like_delivery('daily:'||s.id||':'||d,'subscription',s.player_uid,least(200,s.likes_left),'daily',NULL,s.id);
  n:=n+1;
 END LOOP;
 UPDATE public.like_api_state SET last_batch_day=d WHERE id=1;
 RETURN n;
END $$;
CREATE OR REPLACE FUNCTION public.claim_like_queue_job(_owner text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue;
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS NOT NULL THEN
  IF st.dispatcher_owner IS DISTINCT FROM _owner THEN RETURN NULL; END IF;
  SELECT * INTO j FROM public.like_delivery_queue WHERE id=st.active_job;
  IF j.status IN ('calling','uncertain') THEN RETURN jsonb_build_object('blocked',true,'id',j.id); END IF;
  RETURN to_jsonb(j);
 END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE status='pending'
 AND (kind<>'subscription' OR source='manual' OR NOT coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false)) ORDER BY seq LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE public.like_api_state SET active_job=j.id,dispatcher_owner=_owner WHERE id=1;
 UPDATE public.like_delivery_queue SET status='ready' WHERE id=j.id RETURNING * INTO j;
 RETURN to_jsonb(j);
END $$;
CREATE OR REPLACE FUNCTION public.begin_like_queue_attempt(_job uuid,_owner text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue; a public.like_apis; p integer; m integer; maxp integer; chosen integer;
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS DISTINCT FROM _job OR st.dispatcher_owner IS DISTINCT FROM _owner THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=_job FOR UPDATE;
 IF j.status NOT IN ('ready','failed_attempt') OR j.attempt>=2 THEN RETURN NULL; END IF;
 IF j.kind='subscription' AND j.source<>'manual' AND coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN jsonb_build_object('unavailable',true); END IF;
 IF j.kind='subscription' THEN UPDATE public.like_delivery_queue SET requested=least(requested,(SELECT likes_left FROM public.auto_like_subscriptions WHERE id=j.subscription_id)) WHERE id=j.id RETURNING * INTO j; END IF;
 IF j.kind='subscription' AND NOT EXISTS(SELECT 1 FROM public.auto_like_subscriptions WHERE id=j.subscription_id AND status='active' AND likes_left>0) THEN RETURN jsonb_build_object('cancelled',true); END IF;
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
CREATE OR REPLACE FUNCTION public.record_like_queue_attempt(_job uuid,_owner text,_attempt integer,_ok boolean,_delivered integer,_body jsonb,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE st public.like_api_state; j public.like_delivery_queue;
BEGIN
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF st.active_job IS DISTINCT FROM _job OR st.dispatcher_owner IS DISTINCT FROM _owner THEN RAISE EXCEPTION 'NOT_OWNER'; END IF;
 SELECT * INTO j FROM public.like_delivery_queue WHERE id=_job FOR UPDATE;
 IF j.status<>'calling' OR j.attempt<>_attempt THEN RETURN; END IF;
 PERFORM public.record_like_api_result(j.api_id,_delivered,_ok,_note);
 UPDATE public.like_delivery_queue SET status=CASE WHEN NOT _ok AND attempt<2 AND kind<>'test' THEN 'failed_attempt' ELSE 'settling' END,result=jsonb_build_object('delivered',_delivered,'body',_body,'note',_note,'ok',_ok) WHERE id=_job;
END $$;
CREATE OR REPLACE FUNCTION public.finish_like_queue_job(_job uuid,_owner text,_unavailable boolean DEFAULT false,_cancelled boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
    PERFORM public.enqueue_like_delivery('retry:'||j.subscription_id||':'||public.quota_day(),'subscription',j.uid,least(200-d,greatest(l,0)),'retry',NULL,j.subscription_id);
   END IF;
  END IF;
 END IF;
 UPDATE public.like_delivery_queue SET status=CASE WHEN _cancelled THEN 'cancelled' ELSE 'completed' END,finished_at=now(),external_refund=CASE WHEN telegram_id IS NOT NULL THEN coalesce((r->>'refunded')::numeric,0) ELSE 0 END,result=coalesce(result,'{}')||jsonb_build_object('settlement',r,'left',l) WHERE id=_job RETURNING * INTO j;
 UPDATE public.like_api_state SET active_job=NULL,dispatcher_owner=NULL WHERE id=1;
 RETURN to_jsonb(j);
END $$;
CREATE OR REPLACE FUNCTION public.shift_like_queue_pair(_dir integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer; p integer;
BEGIN
 SELECT coalesce(max((queue_position-1)/2)+1,0) INTO n FROM public.like_apis;
 IF n=0 THEN RETURN -1; END IF;
 UPDATE public.like_api_state SET active_pair=((active_pair+_dir)%n+n)%n,next_member=0 WHERE id=1 RETURNING active_pair INTO p;
 RETURN p;
END $$;
DO $$ DECLARE f record; BEGIN FOR f IN SELECT oid::regprocedure AS sig FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('reset_like_queue_day','enqueue_like_delivery','enqueue_daily_like_jobs','claim_like_queue_job','begin_like_queue_attempt','record_like_queue_attempt','finish_like_queue_job','shift_like_queue_pair') LOOP EXECUTE 'REVOKE ALL ON FUNCTION '||f.sig||' FROM PUBLIC,anon,authenticated'; EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.sig||' TO service_role'; END LOOP; END $$;
COMMENT ON FUNCTION public.reserve_api_slot() IS 'DEPRECATED: serialized Inngest queue requires no intentional gap; retained for published legacy code during rollout.';
