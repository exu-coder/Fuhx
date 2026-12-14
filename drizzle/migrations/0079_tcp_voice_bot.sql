ALTER TABLE public.tcp_orders ADD COLUMN IF NOT EXISTS bot_type text NOT NULL DEFAULT 'normal' CHECK (bot_type IN ('normal','voice'));
CREATE OR REPLACE FUNCTION public.tcp_order_bot_type() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.bot_type='normal' AND EXISTS(SELECT 1 FROM payment_intents WHERE id=NEW.request_key AND kind='tcp' AND snapshot->>'bot_type'='voice') THEN NEW.bot_type:='voice'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tcp_order_bot_type() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS tcp_orders_bot_type ON public.tcp_orders;
CREATE TRIGGER tcp_orders_bot_type BEFORE INSERT ON public.tcp_orders FOR EACH ROW EXECUTE FUNCTION public.tcp_order_bot_type();
CREATE OR REPLACE FUNCTION public.prepare_tcp_order_v2(_user uuid,_key uuid,_days integer,_name text,_guild text,_join boolean,_friends text[],_voice boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE p profiles; c tcp_config; o tcp_orders; n bigint; reseller boolean; cost integer; bt text:=CASE WHEN _voice THEN 'voice' ELSE 'normal' END;
BEGIN
 SELECT * INTO p FROM profiles WHERE id=_user FOR UPDATE;
 IF p.id IS NULL OR p.banned THEN RAISE EXCEPTION 'ACCOUNT_UNAVAILABLE'; END IF;
 SELECT * INTO o FROM tcp_orders WHERE user_id=_user AND request_key=_key;
 IF FOUND THEN IF o.days<>_days OR o.name<>_name OR o.guildid<>_guild OR o.guild_join<>_join OR o.friend_uids<>_friends OR o.bot_type<>bt THEN RAISE EXCEPTION 'IDEMPOTENCY_MISMATCH'; END IF; RETURN to_jsonb(o); END IF;
 INSERT INTO tcp_config(id) VALUES(1) ON CONFLICT DO NOTHING; SELECT * INTO c FROM tcp_config WHERE id=1;
 IF c.panel_url='' THEN RAISE EXCEPTION 'TCP_NOT_CONFIGURED'; END IF;
 IF EXISTS(SELECT 1 FROM settings WHERE key='maintenance' AND (value->>'on')::boolean=true) THEN RAISE EXCEPTION 'MAINTENANCE'; END IF;
 IF (_voice AND _days<>30) OR (NOT _voice AND NOT(_days=ANY(c.durations))) OR char_length(_name)<1 OR char_length(_name)>9 OR cardinality(_friends)<1 OR cardinality(_friends)>100 OR EXISTS(SELECT 1 FROM unnest(_friends) f WHERE f !~ '^\d{5,15}$') OR (_join AND _guild !~ '^\d{5,15}$') THEN RAISE EXCEPTION 'INVALID_DETAILS'; END IF;
 SELECT EXISTS(SELECT 1 FROM tcp_resellers WHERE user_id=_user) INTO reseller;
 cost:=CASE WHEN _voice THEN 600 ELSE public.tcp_fixed_price(_days,CASE WHEN reseller THEN c.reseller_base ELSE c.normal_base END) END;
 IF cost<1 OR NOT(c.reset_limits ? _days::text) THEN RAISE EXCEPTION 'INVALID_SETTINGS'; END IF;
 IF p.telegram_id IS NULL AND p.balance<cost THEN RAISE EXCEPTION 'INSUFFICIENT'; END IF;
 INSERT INTO tcp_counters(user_id,seq) VALUES(_user,1) ON CONFLICT(user_id) DO UPDATE SET seq=tcp_counters.seq+1 RETURNING seq INTO n;
 INSERT INTO tcp_orders(user_id,request_key,support_pin,token,name,days,timer,guildid,guild_join,friend_uids,price,audience,status,telegram_id,expires_at,resets_limit,notice,photo,bot_type) VALUES(_user,_key,p.support_pin,p.support_pin||'-('||n||')',_name,_days,_days||'d',_guild,_join,_friends,cost,CASE WHEN reseller THEN 'reseller' ELSE 'normal' END,CASE WHEN p.telegram_id IS NULL THEN 'pending' ELSE 'awaiting_charge' END,p.telegram_id,now()+make_interval(days=>_days),(c.reset_limits->>_days::text)::integer,c.notice,c.photo,bt) RETURNING * INTO o;
 IF p.telegram_id IS NULL THEN UPDATE profiles SET balance=balance-cost,total_spend=total_spend+cost WHERE id=_user; INSERT INTO tcp_operations(order_id,request_key,action) VALUES(o.id,_key,'purchase'); END IF;
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.prepare_tcp_order_v2(uuid,uuid,integer,text,text,boolean,text[],boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_tcp_order_v2(uuid,uuid,integer,text,text,boolean,text[],boolean) TO service_role;