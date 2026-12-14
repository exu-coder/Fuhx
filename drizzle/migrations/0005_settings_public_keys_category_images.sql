DROP POLICY IF EXISTS "read settings" ON public.settings;
CREATE POLICY "read public settings" ON public.settings FOR SELECT TO anon, authenticated USING (key IN ('custom_price_per_220'));
CREATE POLICY "public category images read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'category-images');
CREATE POLICY "admin category images insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'category-images' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin category images update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'category-images' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin category images delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'category-images' AND public.has_role(auth.uid(),'admin'));