CREATE OR REPLACE FUNCTION public.recent_orders()
 RETURNS TABLE(nick text, uid text, package_name text, price numeric, created_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 select case
   when length(n) > 4 then left(n, length(n)-4) || '****'
   when length(n) > 1 then left(n,1) || repeat('*', length(n)-1)
   else 'U***' end,
  left(o.player_uid,4)||'****'||right(o.player_uid,2), o.package_name, o.price, o.created_at
 from public.orders o
 left join public.profiles p on p.id = o.user_id
 cross join lateral (select trim(coalesce(nullif(trim(p.display_name),''), 'User')) as n) x
 where o.status='completed' order by o.created_at desc limit 20 $function$;
GRANT EXECUTE ON FUNCTION public.recent_orders() TO anon, authenticated;