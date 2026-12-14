ALTER TABLE public.like_apis ADD COLUMN IF NOT EXISTS quota_mode text NOT NULL DEFAULT 'daily', ADD COLUMN IF NOT EXISTS used_total integer NOT NULL DEFAULT 0;
CREATE OR REPLACE FUNCTION public.claim_like_api() RETURNS public.like_apis LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare a public.like_apis; begin
 select * into a from public.like_apis where active and (daily_limit is null or (quota_mode='fixed' and used_total<daily_limit) or (quota_mode='daily' and used_today<daily_limit)) order by preferred desc, used_today, created_at limit 1 for update skip locked;
 if found then update public.like_apis set used_today=used_today+1, used_total=used_total+1 where id=a.id; end if; return a; end $$;