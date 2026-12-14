-- Queue head for a UID: the oldest running package (any buyer). Only the head is ever sent, so packages from different buyers run one after another.
CREATE OR REPLACE FUNCTION public.auto_like_uid_head(_uid text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT id FROM public.auto_like_subscriptions WHERE player_uid=_uid AND status='active' AND likes_left>0 ORDER BY created_at, id LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.auto_like_uid_head(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_like_uid_head(text) TO service_role;

CREATE INDEX IF NOT EXISTS auto_like_subs_uid_running_idx ON public.auto_like_subscriptions(player_uid, created_at, id) WHERE status='active';

-- Same as before, plus: the first batch goes now only when this package is first in line for the UID.
CREATE OR REPLACE FUNCTION public.merge_auto_like_order(_order bigint, _user uuid, _name text, _uid text, _nick text, _total integer, _price numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.auto_like_subscriptions; ex public.auto_like_subscriptions; sid uuid; nt integer; nl integer; d date := public.quota_day(); busy boolean;
BEGIN
 IF _total IS NULL OR _total<=0 OR _price IS NULL OR _price<0 THEN RAISE EXCEPTION 'INVALID_PACKAGE'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('autolike-uid:'||_uid));
 busy := EXISTS(SELECT 1 FROM public.auto_like_subscriptions o WHERE o.player_uid=_uid AND o.status='active' AND o.last_run_date=d);
 SELECT * INTO ex FROM public.auto_like_subscriptions WHERE order_id=_order;
 IF FOUND THEN
  sid := coalesce(ex.merged_into,ex.id);
  RETURN jsonb_build_object('sub_id',sid,'merged',ex.status='merged','fresh',ex.status<>'merged' AND ex.likes_left=ex.likes_total,
   'likes_left',CASE WHEN ex.status='merged' THEN (SELECT likes_left FROM public.auto_like_subscriptions WHERE id=ex.merged_into) ELSE ex.likes_left END,
   'send_now',NOT busy AND public.auto_like_uid_head(_uid) IS NOT DISTINCT FROM sid);
 END IF;
 SELECT * INTO p FROM public.auto_like_subscriptions WHERE player_uid=_uid AND user_id=_user AND status='active' AND likes_left>0 ORDER BY created_at, id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN
  INSERT INTO public.auto_like_subscriptions(order_id,user_id,package_name,player_uid,nickname,likes_per_day,days_total,days_left,likes_total,likes_left,order_price)
  VALUES(_order,_user,_name,_uid,_nick,220,ceil(_total/220.0)::int,ceil(_total/220.0)::int,_total,_total,_price) RETURNING id INTO sid;
  RETURN jsonb_build_object('sub_id',sid,'merged',false,'fresh',true,'likes_left',_total,'send_now',NOT busy AND public.auto_like_uid_head(_uid)=sid);
 END IF;
 nt := p.likes_total+_total; nl := p.likes_left+_total;
 UPDATE public.auto_like_subscriptions SET likes_total=nt, likes_left=nl, order_price=order_price+_price,
  days_total=ceil(nt/220.0)::int, days_left=ceil(nl/220.0)::int, package_name='Custom '||nt||' Likes', nickname=coalesce(_nick,nickname) WHERE id=p.id;
 INSERT INTO public.auto_like_subscriptions(order_id,user_id,package_name,player_uid,nickname,likes_per_day,days_total,days_left,likes_total,likes_left,order_price,status,last_status,merged_into)
 VALUES(_order,_user,_name,_uid,_nick,220,ceil(_total/220.0)::int,0,_total,0,_price,'merged','merged',p.id);
 INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,note,source)
 VALUES(p.id,_user,d,_total,0,'Order #'||_order||' merged: +'||_total||' likes','merge');
 RETURN jsonb_build_object('sub_id',p.id,'merged',true,'fresh',false,'into_order',p.order_id,'likes_left',nl,'send_now',NOT busy AND public.auto_like_uid_head(_uid)=p.id);
END $$;
REVOKE ALL ON FUNCTION public.merge_auto_like_order(bigint,uuid,text,text,text,integer,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_auto_like_order(bigint,uuid,text,text,text,integer,numeric) TO service_role;

-- Caller's own running packages only: line position on the UID as likes counts. Never returns other buyers' ids, names or prices.
CREATE OR REPLACE FUNCTION public.my_uid_queue()
RETURNS TABLE(sub_id uuid, is_head boolean, ahead_likes integer, ahead_count integer, behind_likes integer, behind_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT m.id,
  coalesce(a.n,0)=0,
  coalesce(a.l,0)::int, coalesce(a.n,0)::int,
  coalesce(b.l,0)::int, coalesce(b.n,0)::int
 FROM public.auto_like_subscriptions m
 LEFT JOIN LATERAL (SELECT sum(o.likes_left) l, count(*) n FROM public.auto_like_subscriptions o
   WHERE o.player_uid=m.player_uid AND o.status='active' AND o.likes_left>0 AND o.id<>m.id AND (o.created_at,o.id)<(m.created_at,m.id)) a ON true
 LEFT JOIN LATERAL (SELECT sum(o.likes_left) l, count(*) n FROM public.auto_like_subscriptions o
   WHERE o.player_uid=m.player_uid AND o.status='active' AND o.likes_left>0 AND o.id<>m.id AND (o.created_at,o.id)>(m.created_at,m.id)) b ON true
 WHERE m.user_id=(SELECT auth.uid()) AND m.status='active' AND m.likes_left>0
$$;
REVOKE ALL ON FUNCTION public.my_uid_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_uid_queue() TO authenticated, service_role;