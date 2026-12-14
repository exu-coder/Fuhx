CREATE TABLE public.credit_accounts (
  user_id uuid PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.credit_accounts TO service_role;
ALTER TABLE public.credit_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.credit_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  kind text NOT NULL,
  amount numeric NOT NULL,
  balance_after numeric,
  note text NOT NULL DEFAULT '',
  admin_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_ledger_user_idx ON public.credit_ledger(user_id, created_at DESC);
GRANT ALL ON public.credit_ledger TO service_role;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.place_order(_user uuid, _name text, _likes integer, _price numeric, _uid text, _nick text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare oid bigint; bal numeric; ban boolean; cr boolean; begin
 if _price is null or _price <= 0 then raise exception 'INVALID_PRICE'; end if;
 select balance, banned into bal, ban from public.profiles where id=_user for update;
 if not found or ban then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
 select exists(select 1 from public.credit_accounts where user_id=_user and enabled) into cr;
 if bal < _price and not cr then raise exception 'INSUFFICIENT_BALANCE'; end if;
 update public.profiles set balance=balance-_price where id=_user;
 insert into public.orders(user_id,package_name,likes,price,player_uid,nickname,status) values(_user,_name,_likes,_price,_uid,_nick,'processing') returning id into oid;
 return oid; end $$;
REVOKE ALL ON FUNCTION public.place_order(uuid,text,integer,numeric,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order(uuid,text,integer,numeric,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_adjust_balance(_user uuid, _amount numeric, _reason text, _admin uuid, _ip text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b numeric; cr boolean;
BEGIN
 SELECT exists(SELECT 1 FROM public.credit_accounts WHERE user_id=_user AND enabled) INTO cr;
 UPDATE public.profiles SET balance=balance+_amount WHERE id=_user AND (_amount>0 OR cr OR balance+_amount>=0) RETURNING balance INTO b;
 IF b IS NULL THEN RAISE EXCEPTION 'BALANCE_INVALID'; END IF;
 INSERT INTO public.admin_audit_log(admin_id,action,target,details,ip) VALUES(_admin,'balance_adjust',_user::text,jsonb_build_object('amount',_amount,'reason',_reason,'balance',b),_ip);
 RETURN b;
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_balance(uuid,numeric,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_balance(uuid,numeric,text,uuid,text) TO service_role;