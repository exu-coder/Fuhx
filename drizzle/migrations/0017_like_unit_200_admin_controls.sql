ALTER TABLE public.like_apis ADD COLUMN IF NOT EXISTS preferred boolean NOT NULL DEFAULT false;
ALTER TABLE public.auto_like_subscriptions ALTER COLUMN likes_per_day SET DEFAULT 200;

CREATE OR REPLACE FUNCTION public.claim_like_api() RETURNS public.like_apis LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
declare a public.like_apis; begin
 select * into a from public.like_apis where active and (daily_limit is null or used_today<daily_limit) order by preferred desc, used_today, created_at limit 1 for update skip locked;
 if found then update public.like_apis set used_today=used_today+1 where id=a.id; end if; return a; end $$;
REVOKE EXECUTE ON FUNCTION public.claim_like_api() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_like_api() TO service_role;

-- 200-like price list (৳4 per 200)
UPDATE public.packages SET name='200 Likes', likes=200, price=4 WHERE id='bc732fd6-ed6e-4558-ba0b-718092f3f40c';
UPDATE public.packages SET name='400 Likes', likes=400, price=8 WHERE id='36396b0c-1bc9-4203-b66e-672925b2a218';
UPDATE public.packages SET name='600 Likes', likes=600, price=12 WHERE id='acc2d46d-8776-46a9-8e66-818a31655182';
UPDATE public.packages SET name='8 Day Auto-Like', likes=200, days=8, price=32 WHERE id='bf1a80ce-4ffe-4cef-96ae-d0c0435b0a3f';
UPDATE public.packages SET likes=200, price=60 WHERE id='0ac9fd2f-6395-40fa-908c-f2a8b3997b0f';
UPDATE public.packages SET likes=200, price=120 WHERE id='d06ac867-6e9e-4ecd-a0b7-6704267b7b09';
INSERT INTO public.packages(name,kind,likes,days,price,active,sort,category_id)
 SELECT v.n,'membership',200,v.d,v.p,true,v.s,p.category_id FROM public.packages p,
 (VALUES ('60 Day Auto-Like',60,240,13),('90 Day Auto-Like',90,360,14)) AS v(n,d,p,s)
 WHERE p.id='d06ac867-6e9e-4ecd-a0b7-6704267b7b09' AND NOT EXISTS (SELECT 1 FROM public.packages x WHERE x.name=v.n);
UPDATE public.settings SET value='4'::jsonb WHERE key='custom_price_per_220';
INSERT INTO public.settings(key,value) VALUES ('maintenance','{"on":false,"message":""}'::jsonb) ON CONFLICT (key) DO NOTHING;