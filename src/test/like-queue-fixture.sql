CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE public.like_apis(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),url text DEFAULT 'https://example.invalid',created_at timestamptz DEFAULT now(),active boolean DEFAULT true,daily_limit integer DEFAULT 30,used_today integer DEFAULT 0,used_total integer DEFAULT 0,delivered_today integer DEFAULT 0,quota_mode text DEFAULT 'daily',cooldown_until timestamptz,consecutive_fails integer DEFAULT 0,success_count integer DEFAULT 0,fail_count integer DEFAULT 0,last_error text,last_used_at timestamptz);
CREATE TABLE public.like_api_state(id integer PRIMARY KEY,active_index integer DEFAULT 0,next_slot_at timestamptz,last_batch_day date);
INSERT INTO public.like_api_state(id) VALUES(1);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,balance numeric DEFAULT 0,total_spend numeric DEFAULT 0);
CREATE TABLE public.orders(id bigint PRIMARY KEY,user_id uuid,likes integer,price numeric,status text DEFAULT 'processing',delivered_likes integer,refunded_amount numeric DEFAULT 0,api_response jsonb,note text,updated_at timestamptz);
CREATE TABLE public.auto_like_subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),player_uid text DEFAULT '123456',likes_left integer DEFAULT 1000,status text DEFAULT 'active',last_run_date date,created_at timestamptz DEFAULT now());
CREATE TABLE public.settings(key text PRIMARY KEY,value jsonb);
CREATE FUNCTION public.quota_day() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'Asia/Dhaka'-interval '4 hours')::date $$;
CREATE FUNCTION public.reserve_api_slot() RETURNS float LANGUAGE sql AS $$ SELECT 7::float $$;
CREATE FUNCTION public.settle_likes_order(bigint,integer,text,jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.settle_order_telegram(bigint,integer,text,jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.apply_auto_like_run(uuid,integer,integer,text,text) RETURNS integer LANGUAGE plpgsql AS $$ DECLARE l integer; BEGIN UPDATE public.auto_like_subscriptions SET likes_left=likes_left-$3 WHERE id=$1 RETURNING likes_left INTO l; RETURN l; END $$;
CREATE FUNCTION public.record_like_api_result(_id uuid,_delivered integer,_ok boolean,_note text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
 IF coalesce(_delivered,0)>0 THEN UPDATE public.like_apis SET used_today=used_today+1,used_total=used_total+1,delivered_today=delivered_today+_delivered,consecutive_fails=0,cooldown_until=NULL WHERE id=_id;
 ELSIF NOT _ok THEN UPDATE public.like_apis SET consecutive_fails=CASE WHEN consecutive_fails+1>=5 THEN 0 ELSE consecutive_fails+1 END,cooldown_until=CASE WHEN consecutive_fails+1>=5 THEN now()+interval '30 minutes' ELSE cooldown_until END WHERE id=_id; END IF; END $$;
