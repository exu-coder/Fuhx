create type public.app_role as enum ('admin','user');
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null, role app_role not null, unique(user_id,role));
grant select on public.user_roles to authenticated; grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create or replace function public.has_role(_user_id uuid,_role app_role) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
create policy "own roles" on public.user_roles for select to authenticated using (user_id=auth.uid());

create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text, support_pin text unique not null default lpad((floor(random()*1000000))::int::text,6,'0'), balance numeric(12,2) not null default 0, total_spend numeric(12,2) not null default 0, created_at timestamptz not null default now());
grant select, update on public.profiles to authenticated; grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for select to authenticated using (id=auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "admin update profile" on public.profiles for update to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.profiles(id,display_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)));
 insert into public.user_roles(user_id,role) values (new.id,'user');
 if (select count(*) from public.user_roles where role='admin')=0 then insert into public.user_roles(user_id,role) values (new.id,'admin'); end if;
 return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.packages (id uuid primary key default gen_random_uuid(), name text not null, kind text not null default 'single', likes int not null, days int not null default 1, price numeric(10,2) not null, active boolean not null default true, sort int not null default 0);
grant select on public.packages to anon, authenticated; grant insert, update, delete on public.packages to authenticated; grant all on public.packages to service_role;
alter table public.packages enable row level security;
create policy "public read" on public.packages for select to anon, authenticated using (active or public.has_role(auth.uid(),'admin'));
create policy "admin write" on public.packages for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
insert into public.packages(name,kind,likes,days,price,sort) values
('220 Likes','single',220,1,20,1),('440 Likes','single',440,1,38,2),('660 Likes','single',660,1,55,3),
('7 Day Auto-Like','membership',220,7,120,10),('15 Day Auto-Like','membership',220,15,240,11),('30 Day Auto-Like','membership',220,30,450,12);

create table public.settings (key text primary key, value jsonb not null);
grant select on public.settings to anon, authenticated; grant insert, update on public.settings to authenticated; grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "read settings" on public.settings for select to anon, authenticated using (true);
create policy "admin settings" on public.settings for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
insert into public.settings values ('custom_price_per_220','9'::jsonb),('auto_like_time','"04:20"'::jsonb);

create table public.orders (id bigint generated always as identity primary key, user_id uuid not null, package_name text not null, likes int not null, price numeric(10,2) not null, player_uid text not null, nickname text, status text not null default 'pending', note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
grant select on public.orders to authenticated; grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "own orders" on public.orders for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.deposits (id bigint generated always as identity primary key, user_id uuid not null, amount numeric(10,2) not null, method text not null, trx_id text, status text not null default 'pending', created_at timestamptz not null default now());
grant select, insert on public.deposits to authenticated; grant all on public.deposits to service_role;
alter table public.deposits enable row level security;
create policy "own deposits" on public.deposits for select to authenticated using (user_id=auth.uid() or public.has_role(auth.uid(),'admin'));

create table public.like_apis (id uuid primary key default gen_random_uuid(), name text not null, url text not null, daily_limit int default 30, used_today int not null default 0, active boolean not null default true, created_at timestamptz not null default now());
grant select, insert, update, delete on public.like_apis to authenticated; grant all on public.like_apis to service_role;
alter table public.like_apis enable row level security;
create policy "admin apis" on public.like_apis for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

-- atomic payment-first order
create or replace function public.place_order(_user uuid,_name text,_likes int,_price numeric,_uid text,_nick text) returns bigint language plpgsql security definer set search_path=public as $$
declare oid bigint; begin
 update public.profiles set balance=balance-_price where id=_user and balance>=_price;
 if not found then raise exception 'INSUFFICIENT_BALANCE'; end if;
 insert into public.orders(user_id,package_name,likes,price,player_uid,nickname,status) values(_user,_name,_likes,_price,_uid,_nick,'processing') returning id into oid;
 return oid; end $$;
create or replace function public.finish_order(_id bigint,_ok boolean,_note text) returns void language plpgsql security definer set search_path=public as $$
declare o public.orders; begin
 select * into o from public.orders where id=_id and status='processing' for update;
 if not found then return; end if;
 if _ok then update public.orders set status='completed',note=_note,updated_at=now() where id=_id;
   update public.profiles set total_spend=total_spend+o.price where id=o.user_id;
 else update public.orders set status='refunded',note=_note,updated_at=now() where id=_id;
   update public.profiles set balance=balance+o.price where id=o.user_id; end if; end $$;
create or replace function public.claim_like_api() returns public.like_apis language plpgsql security definer set search_path=public as $$
declare a public.like_apis; begin
 select * into a from public.like_apis where active and (daily_limit is null or used_today<daily_limit) order by used_today limit 1 for update skip locked;
 if found then update public.like_apis set used_today=used_today+1 where id=a.id; end if; return a; end $$;
create or replace function public.approve_deposit(_id bigint) returns void language plpgsql security definer set search_path=public as $$
declare d public.deposits; begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'FORBIDDEN'; end if;
 select * into d from public.deposits where id=_id and status='pending' for update;
 if not found then return; end if;
 update public.deposits set status='approved' where id=_id;
 update public.profiles set balance=balance+d.amount where id=d.user_id; end $$;
revoke execute on function public.place_order, public.finish_order, public.claim_like_api from public, anon, authenticated;
grant execute on function public.place_order, public.finish_order, public.claim_like_api to service_role;
revoke execute on function public.approve_deposit from public, anon; grant execute on function public.approve_deposit to authenticated;

create or replace function public.recent_orders() returns table(nick text, uid text, package_name text, price numeric, created_at timestamptz) language sql stable security definer set search_path=public as $$
 select case when length(coalesce(nickname,''))>3 then left(nickname,2)||'**'||right(nickname,1) else '***' end,
  left(player_uid,4)||'****'||right(player_uid,2), package_name, price, created_at from public.orders where status='completed' order by created_at desc limit 20 $$;
grant execute on function public.recent_orders to anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('reset-like-apis','0 22 * * *',$$update public.like_apis set used_today=0$$);