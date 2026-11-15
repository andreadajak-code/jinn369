CREATE TABLE public.model_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text DEFAULT '',
  file_url text NOT NULL,
  storage_path text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  printful_product_id integer,
  printful_data jsonb,
  printful_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.model_assets TO authenticated;
GRANT ALL ON public.model_assets TO service_role;
ALTER TABLE public.model_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage models" ON public.model_assets FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.product_printful_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  model_id uuid REFERENCES public.model_assets(id) ON DELETE SET NULL,
  printful_product_id integer NOT NULL,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  currency text NOT NULL DEFAULT 'EUR',
  placement text NOT NULL DEFAULT 'front',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_printful_map TO authenticated;
GRANT ALL ON public.product_printful_map TO service_role;
ALTER TABLE public.product_printful_map ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage product map" ON public.product_printful_map FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.printful_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  ref_id text,
  success boolean NOT NULL DEFAULT true,
  message text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.printful_sync_log TO authenticated;
GRANT ALL ON public.printful_sync_log TO service_role;
ALTER TABLE public.printful_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read sync log" ON public.printful_sync_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS printful_order_id bigint;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS printful_status text;

INSERT INTO public.model_assets (slug, name, file_url, settings) VALUES
 ('tshirt','T-shirt','/models/tshirt_webshop.glb','{"scale":4.6,"yOffset":-1.0}'),
 ('hoodie','Hoodie','/models/hoodie-webshop.glb','{"scale":4.2,"yOffset":-1.0}'),
 ('cap','Cap','/models/cap_webshop.glb','{"scale":1.0,"yOffset":0.4}'),
 ('bottle','Bottle','/models/bottle-webshop.glb','{"scale":10.0,"yOffset":-0.2}')
ON CONFLICT (slug) DO NOTHING;

CREATE POLICY "Admins upload models" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'models' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update models" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'models' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete models" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'models' AND public.has_role(auth.uid(),'admin'));