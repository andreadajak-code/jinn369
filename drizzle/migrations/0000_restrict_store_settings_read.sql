DROP POLICY IF EXISTS "Anyone can read store settings" ON public.store_settings;
REVOKE SELECT ON public.store_settings FROM anon;