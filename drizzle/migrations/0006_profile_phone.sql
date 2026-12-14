ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_phone_format CHECK (phone IS NULL OR phone ~ '^01[3-9][0-9]{8}$');
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare ph text := new.raw_user_meta_data->>'phone';
begin
 if ph is null or ph !~ '^01[3-9][0-9]{8}$' then ph := null; end if;
 insert into public.profiles(id,display_name,phone) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), ph);
 insert into public.user_roles(user_id,role) values (new.id,'user');
 if (select count(*) from public.user_roles where role='admin')=0 then insert into public.user_roles(user_id,role) values (new.id,'admin'); end if;
 return new; end $function$;