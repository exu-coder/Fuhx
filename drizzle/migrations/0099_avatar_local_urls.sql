-- Pre-Cloudflare avatar URLs pointed at Lovable's /__l5e/ proxy, which 404s on Cloudflare.
-- Rewrite them to the local /profile-icons/ files (same pi_*.jpg filename, verified present).
-- Idempotent: after the rewrite no row matches '/__l5e/%' anymore.
UPDATE public.profiles
SET avatar_url = '/profile-icons/' || substring(avatar_url from '/([^/]+)$')
WHERE avatar_url LIKE '/__l5e/%'
  AND substring(avatar_url from '/([^/]+)$') LIKE 'pi\_%.jpg';
