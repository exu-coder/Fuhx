CREATE TABLE IF NOT EXISTS public.glory_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 request_key text NOT NULL UNIQUE,
 credits integer NOT NULL CHECK (credits BETWEEN 1 AND 100),
 price numeric NOT NULL CHECK (price > 0),
 paid numeric NOT NULL DEFAULT 0,
 telegram_id text,
 status text NOT NULL DEFAULT 'charging' CHECK (status IN ('charging','processing','delivered','partial','refunded','charge_failed')),
 delivered_credits integer NOT NULL DEFAULT 0,
 code text,
 refunded numeric NOT NULL DEFAULT 0,
 note text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS glory_orders_user_idx ON public.glory_orders(user_id, created_at DESC);
GRANT ALL ON public.glory_orders TO service_role;
ALTER TABLE public.glory_orders ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.glory_wallet_charge(_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare o public.glory_orders; bal numeric; ban boolean; cr boolean; begin
 select * into o from public.glory_orders where id=_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if o.status <> 'charging' then return o.status; end if;
 select balance, banned into bal, ban from public.profiles where id=o.user_id for update;
 if not found or ban then update public.glory_orders set status='charge_failed', note='account unavailable', updated_at=now() where id=_id; return 'charge_failed'; end if;
 select exists(select 1 from public.credit_accounts where user_id=o.user_id and enabled) into cr;
 if bal < o.price and not cr then update public.glory_orders set status='charge_failed', note='insufficient balance', updated_at=now() where id=_id; return 'charge_failed'; end if;
 update public.profiles set balance=balance-o.price where id=o.user_id;
 update public.glory_orders set status='processing', paid=o.price, updated_at=now() where id=_id;
 return 'processing'; end $function$;

CREATE OR REPLACE FUNCTION public.glory_settle(_id uuid, _delivered integer, _code text, _refund numeric, _note text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare o public.glory_orders; r numeric; st text; begin
 select * into o from public.glory_orders where id=_id and status='processing' for update;
 if not found then return null; end if;
 r := least(greatest(coalesce(_refund,0),0), o.paid);
 st := case when _delivered >= o.credits then 'delivered' when _delivered > 0 then 'partial' else 'refunded' end;
 update public.glory_orders set status=st, delivered_credits=greatest(_delivered,0), code=nullif(_code,''), refunded=r, note=left(coalesce(_note,''),300), updated_at=now() where id=_id;
 if r > 0 and o.telegram_id is null then update public.profiles set balance=balance+r where id=o.user_id; end if;
 return jsonb_build_object('status',st,'refund',r,'telegram_id',o.telegram_id); end $function$;

REVOKE ALL ON FUNCTION public.glory_wallet_charge(uuid), public.glory_settle(uuid,integer,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.glory_wallet_charge(uuid), public.glory_settle(uuid,integer,text,numeric,text) TO service_role;