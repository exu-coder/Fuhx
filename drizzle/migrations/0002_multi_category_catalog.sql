CREATE TABLE public.categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text UNIQUE NOT NULL, description text NOT NULL DEFAULT '', artwork text NOT NULL DEFAULT 'likes', image_url text, active boolean NOT NULL DEFAULT true, sort integer NOT NULL DEFAULT 0, fulfillment text NOT NULL DEFAULT 'manual' CHECK (fulfillment IN ('likes','manual'))
);
GRANT SELECT ON public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public active categories" ON public.categories FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin category management" ON public.categories FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
ALTER TABLE public.packages ADD COLUMN category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE public.packages ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE public.packages ADD COLUMN delivery_code text;
COMMENT ON COLUMN public.packages.delivery_code IS 'DEPRECATED: do not store fulfillment secrets in publicly readable catalog; reserved unused column';
CREATE TABLE public.banners (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, subtitle text NOT NULL DEFAULT '', image_url text, category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL, active boolean NOT NULL DEFAULT true, sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.banners TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.banners TO authenticated;
GRANT ALL ON public.banners TO service_role;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public active banners" ON public.banners FOR SELECT TO anon, authenticated USING (active OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin banner management" ON public.banners FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
ALTER TABLE public.orders ADD COLUMN category_name text;
ALTER TABLE public.orders ADD COLUMN product_id uuid REFERENCES public.packages(id) ON DELETE SET NULL;
CREATE TABLE public.order_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id bigint NOT NULL REFERENCES public.orders(id), user_id uuid NOT NULL, code text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_deliveries TO authenticated;
GRANT ALL ON public.order_deliveries TO service_role;
ALTER TABLE public.order_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own delivered codes" ON public.order_deliveries FOR SELECT TO authenticated USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin deliveries" ON public.order_deliveries FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));