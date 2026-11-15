CREATE TABLE public.home_animation_slots (
  role text NOT NULL PRIMARY KEY CHECK (role IN ('main','style0','style1','style2','ref')),
  generation_id uuid NOT NULL REFERENCES public.generations(id) ON DELETE CASCADE,
  ref_crop jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.home_animation_slots TO authenticated;
GRANT ALL ON public.home_animation_slots TO service_role;

ALTER TABLE public.home_animation_slots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage home animation slots"
  ON public.home_animation_slots FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.get_home_animation()
RETURNS TABLE(
  role text,
  generation_id uuid,
  prompt text,
  style text,
  model text,
  image_url text,
  original_image_url text,
  reference_image_urls text[],
  reference_count smallint,
  created_at timestamptz,
  ref_crop jsonb
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT h.role, h.generation_id, g.prompt, g.style, g.model,
         g.image_url, g.original_image_url,
         COALESCE(g.reference_image_urls, '{}'::text[]),
         g.reference_count, g.created_at, h.ref_crop
  FROM public.home_animation_slots h
  JOIN public.generations g ON g.id = h.generation_id
  WHERE g.success = true AND g.image_url IS NOT NULL
$function$;

REVOKE EXECUTE ON FUNCTION public.get_home_animation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_home_animation() TO anon, authenticated, service_role;