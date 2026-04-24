-- Add image columns to generations
ALTER TABLE public.generations
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS storage_path TEXT;

CREATE INDEX IF NOT EXISTS idx_generations_created_at ON public.generations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generations_user_id ON public.generations(user_id);

-- Public storage bucket for generated designs
INSERT INTO storage.buckets (id, name, public)
VALUES ('generations', 'generations', true)
ON CONFLICT (id) DO NOTHING;

-- Anyone can read images (bucket is public)
CREATE POLICY "Public read generations"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'generations');

-- Admins can manage all files
CREATE POLICY "Admins manage generations storage"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'generations' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'generations' AND public.has_role(auth.uid(), 'admin'));
