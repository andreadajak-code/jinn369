CREATE OR REPLACE FUNCTION public.admin_list_generations(_limit int DEFAULT 100, _offset int DEFAULT 0)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  user_id uuid,
  user_email text,
  guest_hash text,
  model text,
  style text,
  prompt text,
  image_url text,
  storage_path text,
  credits_cost int,
  success boolean,
  error text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    g.id, g.created_at, g.user_id, u.email::text, g.guest_hash,
    g.model, g.style, g.prompt, g.image_url, g.storage_path,
    g.credits_cost, g.success, g.error
  FROM public.generations g
  LEFT JOIN auth.users u ON u.id = g.user_id
  WHERE public.has_role(auth.uid(), 'admin')
  ORDER BY g.created_at DESC
  LIMIT _limit OFFSET _offset
$$;
