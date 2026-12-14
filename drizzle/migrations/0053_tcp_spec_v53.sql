ALTER TABLE public.tcp_orders ADD COLUMN IF NOT EXISTS admin_approved boolean NOT NULL DEFAULT false;
ALTER TABLE public.tcp_orders ADD COLUMN IF NOT EXISTS panel_msg text NOT NULL DEFAULT '';
ALTER TABLE public.tcp_orders ALTER COLUMN provisioning SET DEFAULT 'waiting';

DROP FUNCTION IF EXISTS public.finish_tcp_operation(uuid, text);
CREATE OR REPLACE FUNCTION public.finish_tcp_operation(_id uuid, _outcome text, _msg text DEFAULT '', _panel_name text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE op tcp_operations; o tcp_orders; m text:=left(coalesce(_msg,''),500); nm text;
BEGIN SELECT * INTO op FROM tcp_operations WHERE id=_id; IF op.id IS NULL THEN RAISE EXCEPTION 'MISSING_OPERATION'; END IF;
 SELECT * INTO o FROM tcp_orders WHERE id=op.order_id FOR UPDATE; SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.status<>'calling' THEN RETURN; END IF;
 IF _outcome NOT IN('ok','rejected','unknown') THEN RAISE EXCEPTION 'INVALID_OUTCOME'; END IF;
 nm:=CASE WHEN _panel_name IS NOT NULL AND char_length(_panel_name) BETWEEN 1 AND 30 THEN _panel_name ELSE NULL END;
 IF op.action='purchase' THEN
  UPDATE tcp_orders SET status=CASE _outcome WHEN 'ok' THEN 'active' WHEN 'rejected' THEN 'failed' ELSE 'pending' END,
   provisioning=CASE _outcome WHEN 'ok' THEN 'ok' WHEN 'rejected' THEN 'rejected' ELSE 'timeout' END,
   panel_msg=CASE WHEN _outcome='unknown' THEN 'Panel timeout 300s — pending admin check' ELSE m END,
   api_response=jsonb_build_object('outcome',_outcome) WHERE id=o.id;
 ELSIF _outcome='ok' THEN
  IF op.action IN('reset','reset_new') THEN UPDATE tcp_orders SET name=coalesce(nm,op.payload->>'name'),resets_used=resets_used+1,last_reset_at=now(),panel_msg=m WHERE id=o.id; END IF;
  IF op.action='reset_new' THEN UPDATE tcp_orders SET token=op.payload->>'new_token',guildid=op.payload->>'guildid',guild_join=(op.payload->>'guild_join')::boolean,friend_uids=ARRAY(SELECT jsonb_array_elements_text(op.payload->'friend_uids')) WHERE id=o.id; END IF;
  IF op.action='restart' THEN UPDATE tcp_orders SET last_restart_at=now(),panel_msg=m WHERE id=o.id; END IF;
 ELSIF _outcome='rejected' THEN UPDATE tcp_orders SET panel_msg=m WHERE id=o.id;
 END IF;
 IF op.action='add_guild' AND _outcome IN('ok','unknown') THEN UPDATE tcp_orders SET guildid=op.payload->>'guildid',guild_join=true WHERE id=o.id; END IF;
 IF op.action='add_friend' AND _outcome IN('ok','unknown') THEN UPDATE tcp_orders SET friend_uids=ARRAY(SELECT DISTINCT unnest(friend_uids||ARRAY[op.payload->>'uid'])) WHERE id=o.id; END IF;
 UPDATE tcp_operations SET status=CASE WHEN _outcome='unknown' AND op.action IN('reset','reset_new','restart') THEN 'uncertain' ELSE 'done' END,outcome=_outcome,finished_at=now() WHERE id=_id;
END $function$;
REVOKE ALL ON FUNCTION public.finish_tcp_operation(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_tcp_operation(uuid,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_tcp_operation(_id uuid, _outcome text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE op tcp_operations;
BEGIN
 PERFORM pg_advisory_xact_lock(739281);
 SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.id IS NULL OR op.status NOT IN('calling','uncertain') THEN RAISE EXCEPTION 'NOT_UNCERTAIN'; END IF;
 IF op.status='calling' AND op.created_at>now()-interval '6 minutes' THEN RAISE EXCEPTION 'CALL_MAY_BE_RUNNING'; END IF;
 IF _outcome NOT IN('ok','rejected','unknown') OR (_outcome='unknown' AND op.action IN('reset','reset_new','restart')) THEN RAISE EXCEPTION 'CONFIRM_CONTROL_OUTCOME'; END IF;
 UPDATE tcp_operations SET status='calling' WHERE id=_id;
 PERFORM finish_tcp_operation(_id,_outcome);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_decide_tcp_order(_id uuid, _approve boolean, _admin uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o tcp_orders;
BEGIN
 SELECT * INTO o FROM tcp_orders WHERE id=_id FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'MISSING_ORDER'; END IF;
 IF o.status<>'pending' OR o.provisioning<>'timeout' THEN RAISE EXCEPTION 'NOT_PENDING'; END IF;
 IF _approve THEN
  UPDATE tcp_orders SET status='active',admin_approved=true,panel_msg='Admin approved after panel timeout',
   expires_at=CASE WHEN expires_at<=now() THEN now()+make_interval(days=>days) ELSE expires_at END WHERE id=_id;
 ELSE
  UPDATE tcp_orders SET status='declined',panel_msg='Admin declined after panel timeout' WHERE id=_id;
 END IF;
 INSERT INTO admin_audit_log(admin_id,action,target,details) VALUES(_admin,CASE WHEN _approve THEN 'tcp_approve' ELSE 'tcp_decline' END,_id::text,jsonb_build_object('token',o.token));
 SELECT * INTO o FROM tcp_orders WHERE id=_id; RETURN to_jsonb(o);
END $function$;
REVOKE ALL ON FUNCTION public.admin_decide_tcp_order(uuid,boolean,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_decide_tcp_order(uuid,boolean,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_tcp_operation(_user uuid, _order uuid, _key uuid, _action text, _payload jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE o tcp_orders; op tcp_operations; n bigint; blocked timestamptz;
BEGIN SELECT * INTO o FROM tcp_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR o.user_id<>_user OR EXISTS(SELECT 1 FROM profiles WHERE id=_user AND banned) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO op FROM tcp_operations WHERE order_id=_order AND request_key=_key; IF FOUND THEN IF op.action<>_action THEN RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH'; END IF; RETURN op.id; END IF;
 IF o.status<>'active' OR o.expires_at<=now() THEN RAISE EXCEPTION 'BOT_UNAVAILABLE'; END IF;
 IF EXISTS(SELECT 1 FROM tcp_operations WHERE order_id=_order AND status IN('pending','calling','uncertain')) THEN RAISE EXCEPTION 'OPERATION_BUSY'; END IF;
 IF _action NOT IN('reset','reset_new','restart','add_guild','add_friend') THEN RAISE EXCEPTION 'INVALID_ACTION'; END IF;
 IF _action IN('reset','reset_new') THEN
  blocked:=greatest(o.last_reset_at+interval '40 minutes',o.last_restart_at+interval '20 minutes');
  IF blocked>now() THEN RAISE EXCEPTION 'RESET_COOLDOWN'; END IF;
  IF o.resets_used>=o.resets_limit THEN RAISE EXCEPTION 'RESET_LIMIT'; END IF;
  IF char_length(coalesce(_payload->>'name','')) NOT BETWEEN 1 AND 9 THEN RAISE EXCEPTION 'INVALID_NAME'; END IF;
 END IF;
 IF _action='restart' AND o.last_restart_at+interval '30 minutes'>now() THEN RAISE EXCEPTION 'RESTART_COOLDOWN'; END IF;
 IF _action='add_guild' AND coalesce(_payload->>'guildid','') !~ '^\d{5,15}$' THEN RAISE EXCEPTION 'INVALID_GUILD'; END IF;
 IF _action='add_friend' AND coalesce(_payload->>'uid','') !~ '^\d{5,15}$' THEN RAISE EXCEPTION 'INVALID_UID'; END IF;
 IF _action='reset_new' THEN
  IF jsonb_array_length(coalesce(_payload->'friend_uids','[]'))<1 OR jsonb_array_length(_payload->'friend_uids')>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_payload->'friend_uids') f WHERE f !~ '^\d{5,15}$') OR (coalesce((_payload->>'guild_join')::boolean,false) AND coalesce(_payload->>'guildid','') !~ '^\d{5,15}$') THEN RAISE EXCEPTION 'INVALID_DETAILS'; END IF;
  INSERT INTO tcp_counters(user_id,seq) VALUES(_user,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
  _payload:=_payload||jsonb_build_object('new_token',o.support_pin||'-('||n||')','timer',greatest(1,ceil(extract(epoch FROM(o.expires_at-now()))/86400))::integer||'d'); END IF;
 IF _action='reset' THEN _payload:=_payload||jsonb_build_object('timer',greatest(1,ceil(extract(epoch FROM(o.expires_at-now()))/86400))::integer||'d'); END IF;
 INSERT INTO tcp_operations(order_id,request_key,action,payload) VALUES(_order,_key,_action,_payload);
 RETURN (SELECT id FROM tcp_operations WHERE order_id=_order AND request_key=_key);
END $function$;