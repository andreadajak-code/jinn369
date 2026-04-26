ALTER TABLE public.generations
  ADD COLUMN IF NOT EXISTS original_image_url text,
  ADD COLUMN IF NOT EXISTS original_storage_path text;

DROP FUNCTION IF EXISTS public.admin_list_generations(integer, integer);

CREATE OR REPLACE FUNCTION public.admin_list_generations(_limit integer DEFAULT 100, _offset integer DEFAULT 0)
 RETURNS TABLE(
   id uuid,
   created_at timestamp with time zone,
   user_id uuid,
   user_email text,
   guest_hash text,
   model text,
   style text,
   prompt text,
   image_url text,
   storage_path text,
   original_image_url text,
   original_storage_path text,
   credits_cost integer,
   success boolean,
   error text,
   duration_ms integer,
   reference_count smallint
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    g.id, g.created_at, g.user_id, u.email::text, g.guest_hash,
    g.model, g.style, g.prompt, g.image_url, g.storage_path,
    g.original_image_url, g.original_storage_path,
    g.credits_cost, g.success, g.error,
    g.duration_ms, g.reference_count
  FROM public.generations g
  LEFT JOIN auth.users u ON u.id = g.user_id
  WHERE public.has_role(auth.uid(), 'admin')
  ORDER BY g.created_at DESC
  LIMIT _limit OFFSET _offset
$function$;