ALTER TABLE public.hero_showcase ADD COLUMN IF NOT EXISTS ref_crop jsonb;

DROP FUNCTION IF EXISTS public.get_hero_showcase();

CREATE OR REPLACE FUNCTION public.get_hero_showcase()
 RETURNS TABLE(slot smallint, generation_id uuid, prompt text, style text, model text, image_url text, original_image_url text, reference_image_urls text[], reference_count smallint, created_at timestamp with time zone, ref_crop jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT h.slot, h.generation_id, g.prompt, g.style, g.model,
         g.image_url, g.original_image_url,
         COALESCE(g.reference_image_urls, '{}'::text[]),
         g.reference_count, g.created_at, h.ref_crop
  FROM public.hero_showcase h
  JOIN public.generations g ON g.id = h.generation_id
  WHERE g.success = true AND g.image_url IS NOT NULL
  ORDER BY h.slot ASC
$function$;

REVOKE EXECUTE ON FUNCTION public.get_hero_showcase() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_hero_showcase() TO anon, authenticated, service_role;