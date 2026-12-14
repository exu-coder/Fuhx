CREATE OR REPLACE FUNCTION public.begin_tcp_operation(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE op tcp_operations; o tcp_orders;
BEGIN
 PERFORM pg_advisory_xact_lock(739281);
 IF EXISTS(SELECT 1 FROM tcp_operations WHERE status='calling') THEN RETURN NULL; END IF;
 SELECT * INTO op FROM tcp_operations WHERE id=_id;
 IF op.id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO o FROM tcp_orders WHERE id=op.order_id FOR UPDATE;
 SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.status<>'pending' OR EXISTS(SELECT 1 FROM tcp_operations WHERE order_id=o.id AND id<>_id AND status='uncertain') THEN RETURN NULL; END IF;
 IF op.action<>'purchase' AND (o.status<>'active' OR o.expires_at<=now() OR EXISTS(SELECT 1 FROM profiles WHERE id=o.user_id AND banned)) THEN
 UPDATE tcp_operations SET status='done',outcome='rejected',finished_at=now() WHERE id=_id; RETURN NULL;
 END IF;
 UPDATE tcp_operations SET status='calling' WHERE id=_id;
 RETURN jsonb_build_object('operation',to_jsonb(op),'order',to_jsonb(o));
END $$;
REVOKE ALL ON FUNCTION public.begin_tcp_operation(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_tcp_operation(uuid) TO service_role;
ALTER TABLE public.tcp_config ALTER COLUMN panel_url SET DEFAULT 'http://example.com:5535';