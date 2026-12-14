UPDATE public.packages SET likes=220, name=CASE WHEN name='200 Likes' THEN '220 Likes' ELSE name END WHERE likes=200 AND kind IN ('single','membership');
UPDATE public.packages SET likes=440, name='440 Likes' WHERE likes=400 AND kind='single' AND name='400 Likes';
UPDATE public.packages SET likes=660, name='660 Likes' WHERE likes=600 AND kind='single' AND name='600 Likes';