ALTER TABLE public.tcp_config ALTER COLUMN panel_url SET DEFAULT '';
CREATE OR REPLACE FUNCTION public.resolve_tcp_operation(_id uuid,_outcome text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE op tcp_operations;
BEGIN
 PERFORM pg_advisory_xact_lock(739281);
 SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.id IS NULL OR op.status NOT IN('calling','uncertain') THEN RAISE EXCEPTION 'NOT_UNCERTAIN'; END IF;
 IF op.status='calling' AND op.created_at>now()-interval '2 minutes' THEN RAISE EXCEPTION 'CALL_MAY_BE_RUNNING'; END IF;
 IF _outcome NOT IN('ok','rejected','unknown') OR (_outcome='unknown' AND op.action IN('reset','reset_new','restart')) THEN RAISE EXCEPTION 'CONFIRM_CONTROL_OUTCOME'; END IF;
 UPDATE tcp_operations SET status='calling' WHERE id=_id;
 PERFORM finish_tcp_operation(_id,_outcome);
END $$;
REVOKE ALL ON FUNCTION public.resolve_tcp_operation(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_tcp_operation(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.validate_tcp_operation_request() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.action='reset_new' AND (NOT(NEW.payload ? 'guild_join') OR NOT(NEW.payload ? 'guildid') OR NOT(NEW.payload ? 'friend_uids')) THEN RAISE EXCEPTION 'INVALID_DETAILS'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tcp_operation_validate BEFORE INSERT ON public.tcp_operations FOR EACH ROW EXECUTE FUNCTION public.validate_tcp_operation_request();