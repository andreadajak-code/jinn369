CREATE POLICY "Admins read models" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'models' AND public.has_role(auth.uid(),'admin'));