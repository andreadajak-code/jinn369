ALTER TABLE public.generations
  ADD COLUMN IF NOT EXISTS reference_image_urls text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS reference_storage_paths text[] DEFAULT '{}'::text[];

DROP FUNCTION IF EXISTS public.get_hero_showcase();
DROP FUNCTION IF EXISTS public.admin_list_generations(integer, integer);

CREATE OR REPLACE FUNCTION public.get_hero_showcase()
 RETURNS TABLE(slot smallint, generation_id uuid, prompt text, style text, model text, image_url text, original_image_url text, reference_image_urls text[], reference_count smallint, created_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT h.slot, h.generation_id, g.prompt, g.style, g.model,
         g.image_url, g.original_image_url,
         COALESCE(g.reference_image_urls, '{}'::text[]),
         g.reference_count, g.created_at
  FROM public.hero_showcase h
  JOIN public.generations g ON g.id = h.generation_id
  WHERE g.success = true AND g.image_url IS NOT NULL
  ORDER BY h.slot ASC
$$;

CREATE OR REPLACE FUNCTION public.admin_list_generations(_limit integer DEFAULT 100, _offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, user_id uuid, user_email text, guest_hash text, model text, style text, prompt text, image_url text, storage_path text, original_image_url text, original_storage_path text, reference_image_urls text[], credits_cost integer, success boolean, error text, duration_ms integer, reference_count smallint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT
    g.id, g.created_at, g.user_id, u.email::text, g.guest_hash,
    g.model, g.style, g.prompt, g.image_url, g.storage_path,
    g.original_image_url, g.original_storage_path,
    COALESCE(g.reference_image_urls, '{}'::text[]),
    g.credits_cost, g.success, g.error,
    g.duration_ms, g.reference_count
  FROM public.generations g
  LEFT JOIN auth.users u ON u.id = g.user_id
  WHERE public.has_role(auth.uid(), 'admin')
  ORDER BY g.created_at DESC
  LIMIT _limit OFFSET _offset
$$;