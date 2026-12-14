CREATE OR REPLACE FUNCTION public.place_order(_user uuid, _name text, _likes integer, _price numeric, _uid text, _nick text)
 RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare oid bigint; bal numeric; bb numeric; ban boolean; cr boolean; ub numeric:=0; begin
 if _price is null or _price <= 0 then raise exception 'INVALID_PRICE'; end if;
 select balance, bonus_balance, banned into bal, bb, ban from public.profiles where id=_user for update;
 if not found or ban then raise exception 'ACCOUNT_UNAVAILABLE'; end if;
 if _likes > 0 then ub := least(greatest(bb,0), greatest(_price - greatest(bal,0), 0)); end if;
 select exists(select 1 from public.credit_accounts where user_id=_user and enabled) into cr;
 if bal < _price - ub and not cr then raise exception 'INSUFFICIENT_BALANCE'; end if;
 update public.profiles set balance=balance-(_price-ub), bonus_balance=bonus_balance-ub where id=_user;
 insert into public.orders(user_id,package_name,likes,price,player_uid,nickname,status,bonus_paid) values(_user,_name,_likes,_price,_uid,_nick,'processing',ub) returning id into oid;
 return oid; end $function$;

CREATE OR REPLACE FUNCTION public.take_bonus_after_main(_user uuid, _price numeric, _main numeric)
 RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ declare ub numeric; begin
 select least(greatest(bonus_balance,0), greatest(_price - greatest(coalesce(_main,0),0), 0)) into ub from public.profiles where id=_user for update;
 if ub is null or ub <= 0 then return 0; end if;
 update public.profiles set bonus_balance=bonus_balance-ub where id=_user;
 return ub; end $function$;
REVOKE ALL ON FUNCTION public.take_bonus_after_main(uuid,numeric,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_bonus_after_main(uuid,numeric,numeric) TO service_role;