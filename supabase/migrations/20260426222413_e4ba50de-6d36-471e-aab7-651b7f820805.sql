CREATE TABLE public.hero_showcase (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slot smallint NOT NULL UNIQUE CHECK (slot >= 0 AND slot <= 7),
  generation_id uuid NOT NULL REFERENCES public.generations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.hero_showcase ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view hero showcase"
  ON public.hero_showcase FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage hero showcase"
  ON public.hero_showcase FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Public RPC: returns showcase rows joined to generation info, accessible to all
CREATE OR REPLACE FUNCTION public.get_hero_showcase()
RETURNS TABLE(
  slot smallint,
  generation_id uuid,
  prompt text,
  style text,
  model text,
  image_url text,
  original_image_url text,
  reference_count smallint,
  created_at timestamptz
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT h.slot, h.generation_id, g.prompt, g.style, g.model,
         g.image_url, g.original_image_url, g.reference_count, g.created_at
  FROM public.hero_showcase h
  JOIN public.generations g ON g.id = h.generation_id
  WHERE g.success = true AND g.image_url IS NOT NULL
  ORDER BY h.slot ASC
$$;

GRANT EXECUTE ON FUNCTION public.get_hero_showcase() TO anon, authenticated;