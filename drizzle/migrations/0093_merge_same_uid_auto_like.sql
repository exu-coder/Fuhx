ALTER TABLE public.auto_like_subscriptions ADD COLUMN IF NOT EXISTS merged_into uuid REFERENCES public.auto_like_subscriptions(id);
COMMENT ON COLUMN public.auto_like_subscriptions.merged_into IS 'Set when this order''s likes were merged into another active package for the same user and UID (status = merged).';

-- New auto-like orders: one running package per user + UID. A second order adds its likes to the running one.
CREATE OR REPLACE FUNCTION public.merge_auto_like_order(_order bigint, _user uuid, _name text, _uid text, _nick text, _total integer, _price numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.auto_like_subscriptions; ex public.auto_like_subscriptions; sid uuid; nt integer; nl integer; d date := public.quota_day(); busy boolean;
BEGIN
 IF _total IS NULL OR _total<=0 OR _price IS NULL OR _price<0 THEN RAISE EXCEPTION 'INVALID_PACKAGE'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('autolike-uid:'||_uid));
 SELECT * INTO ex FROM public.auto_like_subscriptions WHERE order_id=_order;
 IF FOUND THEN
  RETURN jsonb_build_object('sub_id',coalesce(ex.merged_into,ex.id),'merged',ex.status='merged','fresh',ex.status<>'merged' AND ex.likes_left=ex.likes_total,
   'likes_left',CASE WHEN ex.status='merged' THEN (SELECT likes_left FROM public.auto_like_subscriptions WHERE id=ex.merged_into) ELSE ex.likes_left END,
   'send_now',NOT EXISTS(SELECT 1 FROM public.auto_like_subscriptions o WHERE o.player_uid=_uid AND o.status='active' AND o.last_run_date=d));
 END IF;
 busy := EXISTS(SELECT 1 FROM public.auto_like_subscriptions o WHERE o.player_uid=_uid AND o.status='active' AND o.last_run_date=d);
 SELECT * INTO p FROM public.auto_like_subscriptions WHERE player_uid=_uid AND user_id=_user AND status='active' AND likes_left>0 ORDER BY created_at, id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN
  INSERT INTO public.auto_like_subscriptions(order_id,user_id,package_name,player_uid,nickname,likes_per_day,days_total,days_left,likes_total,likes_left,order_price)
  VALUES(_order,_user,_name,_uid,_nick,220,ceil(_total/220.0)::int,ceil(_total/220.0)::int,_total,_total,_price) RETURNING id INTO sid;
  RETURN jsonb_build_object('sub_id',sid,'merged',false,'fresh',true,'likes_left',_total,'send_now',NOT busy);
 END IF;
 nt := p.likes_total+_total; nl := p.likes_left+_total;
 UPDATE public.auto_like_subscriptions SET likes_total=nt, likes_left=nl, order_price=order_price+_price,
  days_total=ceil(nt/220.0)::int, days_left=ceil(nl/220.0)::int, package_name='Custom '||nt||' Likes', nickname=coalesce(_nick,nickname) WHERE id=p.id;
 INSERT INTO public.auto_like_subscriptions(order_id,user_id,package_name,player_uid,nickname,likes_per_day,days_total,days_left,likes_total,likes_left,order_price,status,last_status,merged_into)
 VALUES(_order,_user,_name,_uid,_nick,220,ceil(_total/220.0)::int,0,_total,0,_price,'merged','merged',p.id);
 INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,note,source)
 VALUES(p.id,_user,d,_total,0,'Order #'||_order||' merged: +'||_total||' likes','merge');
 RETURN jsonb_build_object('sub_id',p.id,'merged',true,'fresh',false,'into_order',p.order_id,'likes_left',nl,'send_now',NOT busy);
END $$;
REVOKE ALL ON FUNCTION public.merge_auto_like_order(bigint,uuid,text,text,text,integer,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_auto_like_order(bigint,uuid,text,text,text,integer,numeric) TO service_role;

-- Safety net: the daily batch sends to each UID once per day (oldest running package first), so two packages never race for the same UID's daily limit.
CREATE OR REPLACE FUNCTION public.enqueue_daily_like_jobs()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE st public.like_api_state; s public.auto_like_subscriptions; n integer:=0; d date:=public.quota_day();
BEGIN
 PERFORM public.reset_like_queue_day();
 SELECT * INTO st FROM public.like_api_state WHERE id=1 FOR UPDATE;
 IF (now() AT TIME ZONE 'Asia/Dhaka')::time < time '04:30' OR st.last_batch_day=d OR coalesce((SELECT (value->>'on')::boolean FROM public.settings WHERE key='auto_like_paused'),false) THEN RETURN 0; END IF;
 FOR s IN SELECT x.* FROM (
   SELECT DISTINCT ON (a.player_uid) a.* FROM public.auto_like_subscriptions a
   WHERE a.status='active' AND a.likes_left>150 AND (a.last_run_date IS NULL OR a.last_run_date<d)
     AND NOT EXISTS (SELECT 1 FROM public.auto_like_subscriptions b WHERE b.player_uid=a.player_uid AND b.status='active' AND b.last_run_date=d)
   ORDER BY a.player_uid, a.created_at, a.id) x ORDER BY x.created_at, x.id LOOP
  PERFORM public.enqueue_like_delivery('daily:'||s.id||':'||d,'subscription',s.player_uid,least(220,s.likes_left),'daily',NULL,s.id);
  n:=n+1;
 END LOOP;
 UPDATE public.like_api_state SET last_batch_day=d WHERE id=1;
 RETURN n;
END $function$;

-- Backfill merged_into: combine packages already running twice for the same user + UID into the oldest one.
DO $$
DECLARE g record; p public.auto_like_subscriptions; o public.auto_like_subscriptions; d date := public.quota_day();
BEGIN
 FOR g IN SELECT user_id, player_uid FROM public.auto_like_subscriptions WHERE status='active' AND likes_left>0
   GROUP BY user_id, player_uid HAVING count(*)>1 LOOP
  IF EXISTS (SELECT 1 FROM public.like_delivery_queue q JOIN public.auto_like_subscriptions s ON s.id=q.subscription_id
     WHERE s.user_id=g.user_id AND s.player_uid=g.player_uid AND q.status IN ('pending','calling','processing','ready','failed_attempt','settling','uncertain')) THEN CONTINUE; END IF;
  SELECT * INTO p FROM public.auto_like_subscriptions WHERE user_id=g.user_id AND player_uid=g.player_uid AND status='active' AND likes_left>0 ORDER BY created_at, id LIMIT 1 FOR UPDATE;
  FOR o IN SELECT * FROM public.auto_like_subscriptions WHERE user_id=g.user_id AND player_uid=g.player_uid AND status='active' AND likes_left>0 AND id<>p.id ORDER BY created_at, id FOR UPDATE LOOP
   UPDATE public.auto_like_subscriptions SET likes_total=likes_total+o.likes_total, likes_left=likes_left+o.likes_left, order_price=order_price+o.order_price,
     last_run_date=GREATEST(last_run_date,o.last_run_date),
     last_status=CASE WHEN o.last_run_date=d AND o.last_status='sent' THEN 'sent' ELSE last_status END,
     last_delivered=CASE WHEN o.last_run_date=d AND last_run_date=d THEN last_delivered+o.last_delivered ELSE last_delivered END
   WHERE id=p.id;
   UPDATE public.auto_like_runs SET subscription_id=p.id WHERE subscription_id=o.id;
   INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,note,source)
   VALUES(p.id,o.user_id,d,o.likes_left,0,'Order #'||o.order_id||' merged: +'||o.likes_left||' likes','merge');
   UPDATE public.auto_like_subscriptions SET status='merged', last_status='merged', merged_into=p.id, likes_left=0, days_left=0 WHERE id=o.id;
  END LOOP;
  UPDATE public.auto_like_subscriptions SET days_total=ceil(likes_total/220.0)::int, days_left=ceil(likes_left/220.0)::int, package_name='Custom '||likes_total||' Likes' WHERE id=p.id;
 END LOOP;
END $$;