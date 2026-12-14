CREATE TABLE public.tcp_config (id integer PRIMARY KEY DEFAULT 1, normal_base integer NOT NULL DEFAULT 400, reseller_base integer NOT NULL DEFAULT 200, durations integer[] NOT NULL DEFAULT ARRAY[7,15,30], reset_limits jsonb NOT NULL DEFAULT '{"7":5,"15":10,"30":20}', panel_url text NOT NULL DEFAULT '', notice text NOT NULL DEFAULT '', photo text NOT NULL DEFAULT '');
GRANT ALL ON public.tcp_config TO service_role;
ALTER TABLE public.tcp_config ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.tcp_resellers (user_id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.tcp_resellers TO service_role;
ALTER TABLE public.tcp_resellers ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.tcp_counters (user_id uuid PRIMARY KEY, seq bigint NOT NULL DEFAULT 0);
GRANT ALL ON public.tcp_counters TO service_role;
ALTER TABLE public.tcp_counters ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.tcp_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, request_key uuid NOT NULL, support_pin text NOT NULL, token text UNIQUE NOT NULL, name text NOT NULL, days integer NOT NULL, timer text NOT NULL, guildid text NOT NULL DEFAULT '', guild_join boolean NOT NULL DEFAULT false, friend_uids text[] NOT NULL, price numeric(12,2) NOT NULL, audience text NOT NULL, status text NOT NULL DEFAULT 'pending', telegram_id text, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, resets_used integer NOT NULL DEFAULT 0, resets_limit integer NOT NULL, last_reset_at timestamptz, last_restart_at timestamptz, provisioning text NOT NULL DEFAULT 'unknown', api_response jsonb, notice text NOT NULL DEFAULT '', photo text NOT NULL DEFAULT '', UNIQUE(user_id,request_key));
GRANT SELECT ON public.tcp_orders TO authenticated;
GRANT ALL ON public.tcp_orders TO service_role;
ALTER TABLE public.tcp_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tcp_orders_owner ON public.tcp_orders FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE TABLE public.tcp_operations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.tcp_orders(id), request_key uuid NOT NULL, action text NOT NULL, payload jsonb NOT NULL DEFAULT '{}', status text NOT NULL DEFAULT 'pending', outcome text, created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, UNIQUE(order_id,request_key));
GRANT ALL ON public.tcp_operations TO service_role;
ALTER TABLE public.tcp_operations ENABLE ROW LEVEL SECURITY;
CREATE INDEX tcp_ops_pending ON public.tcp_operations(status,created_at);
CREATE OR REPLACE FUNCTION public.prepare_tcp_order(_user uuid,_key uuid,_days integer,_name text,_guild text,_join boolean,_friends text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles; c tcp_config; o tcp_orders; n bigint; reseller boolean; cost integer;
BEGIN
 SELECT * INTO p FROM profiles WHERE id=_user FOR UPDATE;
 IF p.id IS NULL OR p.banned THEN RAISE EXCEPTION 'ACCOUNT_UNAVAILABLE'; END IF;
 SELECT * INTO o FROM tcp_orders WHERE user_id=_user AND request_key=_key;
 IF FOUND THEN IF o.days<>_days OR o.name<>_name OR o.guildid<>_guild OR o.guild_join<>_join OR o.friend_uids<>_friends THEN RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH'; END IF; RETURN to_jsonb(o); END IF;
 INSERT INTO tcp_config(id) VALUES(1) ON CONFLICT DO NOTHING; SELECT * INTO c FROM tcp_config WHERE id=1;
 IF c.panel_url='' THEN RAISE EXCEPTION 'TCP_NOT_CONFIGURED'; END IF;
 IF EXISTS(SELECT 1 FROM settings WHERE key='maintenance' AND (value->>'on')::boolean=true) THEN RAISE EXCEPTION 'MAINTENANCE'; END IF;
 IF NOT(_days=ANY(c.durations)) OR char_length(_name)<1 OR char_length(_name)>9 OR cardinality(_friends)<1 OR cardinality(_friends)>100 OR EXISTS(SELECT 1 FROM unnest(_friends) f WHERE f !~ '^\d{5,15}$') OR (_join AND _guild !~ '^\d{5,15}$') THEN RAISE EXCEPTION 'INVALID_DETAILS'; END IF;
 SELECT EXISTS(SELECT 1 FROM tcp_resellers WHERE user_id=_user) INTO reseller;
 cost:=round((CASE WHEN reseller THEN c.reseller_base ELSE c.normal_base END)::numeric*_days/30);
 IF cost<1 OR NOT(c.reset_limits ? _days::text) THEN RAISE EXCEPTION 'INVALID_SETTINGS'; END IF;
 IF p.telegram_id IS NULL AND p.balance<cost THEN RAISE EXCEPTION 'INSUFFICIENT'; END IF;
 INSERT INTO tcp_counters(user_id,seq) VALUES(_user,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
 INSERT INTO tcp_orders(user_id,request_key,support_pin,token,name,days,timer,guildid,guild_join,friend_uids,price,audience,status,telegram_id,expires_at,resets_limit,notice,photo) VALUES(_user,_key,p.support_pin,p.support_pin||'-('||n||')',_name,_days,_days||'d',_guild,_join,_friends,cost,CASE WHEN reseller THEN 'reseller' ELSE 'normal' END,CASE WHEN p.telegram_id IS NULL THEN 'pending' ELSE 'awaiting_charge' END,p.telegram_id,now()+make_interval(days=>_days),(c.reset_limits->>_days::text)::integer,c.notice,c.photo) RETURNING * INTO o;
 IF p.telegram_id IS NULL THEN UPDATE profiles SET balance=balance-cost,total_spend=total_spend+cost WHERE id=_user; INSERT INTO tcp_operations(order_id,request_key,action) VALUES(o.id,_key,'purchase'); END IF;
 RETURN to_jsonb(o);
END $$;
CREATE OR REPLACE FUNCTION public.confirm_tcp_charge(_id uuid,_paid boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o tcp_orders;
BEGIN SELECT * INTO o FROM tcp_orders WHERE id=_id FOR UPDATE; IF o.id IS NULL THEN RAISE EXCEPTION 'MISSING_ORDER'; END IF;
 IF o.status='awaiting_charge' THEN IF _paid THEN UPDATE tcp_orders SET status='pending' WHERE id=_id; UPDATE profiles SET total_spend=total_spend+o.price WHERE id=o.user_id; INSERT INTO tcp_operations(order_id,request_key,action) VALUES(o.id,o.request_key,'purchase') ON CONFLICT DO NOTHING; ELSE UPDATE tcp_orders SET status='charge_failed' WHERE id=_id; END IF; END IF;
 SELECT * INTO o FROM tcp_orders WHERE id=_id; RETURN to_jsonb(o); END $$;
CREATE OR REPLACE FUNCTION public.reserve_tcp_operation(_user uuid,_order uuid,_key uuid,_action text,_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
 IF _action='restart' AND o.last_restart_at+interval '20 minutes'>now() THEN RAISE EXCEPTION 'RESTART_COOLDOWN'; END IF;
 IF _action='add_guild' AND coalesce(_payload->>'guildid','') !~ '^\d{5,15}$' THEN RAISE EXCEPTION 'INVALID_GUILD'; END IF;
 IF _action='add_friend' AND coalesce(_payload->>'uid','') !~ '^\d{5,15}$' THEN RAISE EXCEPTION 'INVALID_UID'; END IF;
 IF _action='reset_new' THEN
 IF jsonb_array_length(coalesce(_payload->'friend_uids','[]'))<1 OR jsonb_array_length(_payload->'friend_uids')>100 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_payload->'friend_uids') f WHERE f !~ '^\d{5,15}$') OR (coalesce((_payload->>'guild_join')::boolean,false) AND coalesce(_payload->>'guildid','') !~ '^\d{5,15}$') THEN RAISE EXCEPTION 'INVALID_DETAILS'; END IF;
 INSERT INTO tcp_counters(user_id,seq) VALUES(_user,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
 _payload:=_payload||jsonb_build_object('new_token',o.support_pin||'-('||n||')','timer',ceil(extract(epoch FROM(o.expires_at-now()))/86400)::integer||'d'); END IF;
 INSERT INTO tcp_operations(order_id,request_key,action,payload) VALUES(_order,_key,_action,_payload);
 RETURN (SELECT id FROM tcp_operations WHERE order_id=_order AND request_key=_key);
END $$;
CREATE OR REPLACE FUNCTION public.begin_tcp_operation(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE op tcp_operations; o tcp_orders;
BEGIN SELECT * INTO op FROM tcp_operations WHERE id=_id; IF op.id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO o FROM tcp_orders WHERE id=op.order_id FOR UPDATE;
 SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.status<>'pending' OR EXISTS(SELECT 1 FROM tcp_operations WHERE order_id=o.id AND id<>_id AND status IN('calling','uncertain')) THEN RETURN NULL; END IF;
 UPDATE tcp_operations SET status='calling' WHERE id=_id; RETURN jsonb_build_object('operation',to_jsonb(op),'order',to_jsonb(o)); END $$;
CREATE OR REPLACE FUNCTION public.finish_tcp_operation(_id uuid,_outcome text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE op tcp_operations; o tcp_orders;
BEGIN SELECT * INTO op FROM tcp_operations WHERE id=_id; IF op.id IS NULL THEN RAISE EXCEPTION 'MISSING_OPERATION'; END IF;
 SELECT * INTO o FROM tcp_orders WHERE id=op.order_id FOR UPDATE; SELECT * INTO op FROM tcp_operations WHERE id=_id FOR UPDATE;
 IF op.status<>'calling' THEN RETURN; END IF;
 IF _outcome NOT IN('ok','rejected','unknown') THEN RAISE EXCEPTION 'INVALID_OUTCOME'; END IF;
 IF op.action='purchase' THEN UPDATE tcp_orders SET status='active',provisioning=_outcome,api_response=jsonb_build_object('outcome',_outcome) WHERE id=o.id;
 ELSIF _outcome='ok' THEN
 IF op.action IN('reset','reset_new') THEN UPDATE tcp_orders SET name=op.payload->>'name',resets_used=resets_used+1,last_reset_at=now() WHERE id=o.id; END IF;
 IF op.action='reset_new' THEN UPDATE tcp_orders SET token=op.payload->>'new_token',guildid=op.payload->>'guildid',guild_join=(op.payload->>'guild_join')::boolean,friend_uids=ARRAY(SELECT jsonb_array_elements_text(op.payload->'friend_uids')) WHERE id=o.id; END IF;
 IF op.action='restart' THEN UPDATE tcp_orders SET last_restart_at=now() WHERE id=o.id; END IF;
 END IF;
 IF op.action='add_guild' AND _outcome IN('ok','unknown') THEN UPDATE tcp_orders SET guildid=op.payload->>'guildid',guild_join=true WHERE id=o.id; END IF;
 IF op.action='add_friend' AND _outcome IN('ok','unknown') THEN UPDATE tcp_orders SET friend_uids=ARRAY(SELECT DISTINCT unnest(friend_uids||ARRAY[op.payload->>'uid'])) WHERE id=o.id; END IF;
 UPDATE tcp_operations SET status=CASE WHEN _outcome='unknown' AND op.action IN('reset','reset_new','restart') THEN 'uncertain' ELSE 'done' END,outcome=_outcome,finished_at=now() WHERE id=_id;
END $$;
REVOKE ALL ON FUNCTION public.prepare_tcp_order(uuid,uuid,integer,text,text,boolean,text[]), public.confirm_tcp_charge(uuid,boolean), public.reserve_tcp_operation(uuid,uuid,uuid,text,jsonb), public.begin_tcp_operation(uuid), public.finish_tcp_operation(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_tcp_order(uuid,uuid,integer,text,text,boolean,text[]), public.confirm_tcp_charge(uuid,boolean), public.reserve_tcp_operation(uuid,uuid,uuid,text,jsonb), public.begin_tcp_operation(uuid), public.finish_tcp_operation(uuid,text) TO service_role;