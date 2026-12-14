CREATE OR REPLACE FUNCTION public.tcp_fixed_price(_days integer,_base integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE _days WHEN 15 THEN 200 WHEN 30 THEN 300 ELSE round(_base::numeric*_days/30)::integer END $$;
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
 cost:=public.tcp_fixed_price(_days,CASE WHEN reseller THEN c.reseller_base ELSE c.normal_base END);
 IF cost<1 OR NOT(c.reset_limits ? _days::text) THEN RAISE EXCEPTION 'INVALID_SETTINGS'; END IF;
 IF p.telegram_id IS NULL AND p.balance<cost THEN RAISE EXCEPTION 'INSUFFICIENT'; END IF;
 INSERT INTO tcp_counters(user_id,seq) VALUES(_user,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
 INSERT INTO tcp_orders(user_id,request_key,support_pin,token,name,days,timer,guildid,guild_join,friend_uids,price,audience,status,telegram_id,expires_at,resets_limit,notice,photo) VALUES(_user,_key,p.support_pin,p.support_pin||'-('||n||')',_name,_days,_days||'d',_guild,_join,_friends,cost,CASE WHEN reseller THEN 'reseller' ELSE 'normal' END,CASE WHEN p.telegram_id IS NULL THEN 'pending' ELSE 'awaiting_charge' END,p.telegram_id,now()+make_interval(days=>_days),(c.reset_limits->>_days::text)::integer,c.notice,c.photo) RETURNING * INTO o;
 IF p.telegram_id IS NULL THEN UPDATE profiles SET balance=balance-cost,total_spend=total_spend+cost WHERE id=_user; INSERT INTO tcp_operations(order_id,request_key,action) VALUES(o.id,_key,'purchase'); END IF;
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.prepare_tcp_order(uuid,uuid,integer,text,text,boolean,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_tcp_order(uuid,uuid,integer,text,text,boolean,text[]), public.tcp_fixed_price(integer,integer) TO service_role;