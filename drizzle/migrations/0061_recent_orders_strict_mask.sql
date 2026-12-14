DROP FUNCTION IF EXISTS public.recent_orders();
CREATE FUNCTION public.recent_orders()
 RETURNS TABLE(nick text, uid text, package_name text, price numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 select case when length(n) > 3 then left(n,3) || '****' else left(n,1) || '****' end,
  left(o.player_uid,4)||'****'||right(o.player_uid,2), o.package_name, o.price
 from public.orders o
 left join public.profiles p on p.id = o.user_id
 cross join lateral (select trim(coalesce(nullif(trim(p.display_name),''), 'User')) as n) x
 where o.status='completed'
   and not exists (select 1 from public.tcp_resellers r where r.user_id = o.user_id)
 order by o.created_at desc limit 10 $function$;
GRANT EXECUTE ON FUNCTION public.recent_orders() TO anon, authenticated, service_role;