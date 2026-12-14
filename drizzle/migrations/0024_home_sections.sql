CREATE TABLE public.home_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.home_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id uuid NOT NULL REFERENCES public.home_sections(id) ON DELETE CASCADE,
  title text NOT NULL,
  subtitle text NOT NULL DEFAULT '',
  badge text NOT NULL DEFAULT '',
  image_url text,
  accent text NOT NULL DEFAULT 'teal',
  link_type text NOT NULL DEFAULT 'tool',
  link_value text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.home_sections, public.home_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.home_sections, public.home_items TO authenticated;
GRANT ALL ON public.home_sections, public.home_items TO service_role;
ALTER TABLE public.home_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.home_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read active sections" ON public.home_sections FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin manage sections" ON public.home_sections FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "public read active items" ON public.home_items FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin manage items" ON public.home_items FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
WITH s AS (INSERT INTO public.home_sections (title, subtitle, sort) VALUES ('Free Items', '100% free Free Fire tools', 0) RETURNING id)
INSERT INTO public.home_items (section_id, title, subtitle, badge, accent, link_type, link_value, sort)
SELECT s.id, v.t, v.st, 'FREE', v.a, 'tool', v.l, v.o FROM s, (VALUES
 ('DUO INFO','Duo partner, score & days','teal','duo-info',0),
 ('GUILD INFO CHECK','Guild name, level & members','violet','guild-info',1),
 ('BIO COPY','Copy any player bio','amber','bio-copy',2)) AS v(t,st,a,l,o);