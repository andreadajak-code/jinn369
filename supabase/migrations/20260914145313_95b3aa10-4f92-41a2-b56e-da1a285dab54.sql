-- Restrict internal config table to admins only
DROP POLICY IF EXISTS "Anyone reads app config" ON public.app_config;
REVOKE SELECT ON public.app_config FROM anon;
CREATE POLICY "Admins read app config"
ON public.app_config FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Lock down SECURITY DEFINER functions that must never be callable from clients
REVOKE ALL ON FUNCTION public.consume_credits(uuid, integer, text, jsonb) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.grant_credits(uuid, integer, text, jsonb) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user_credits() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_list_users() FROM anon, authenticated;

-- Admin-only RPCs: signed-in admins call these from the dashboard; guests never should
REVOKE ALL ON FUNCTION public.admin_adjust_credits(uuid, integer, text) FROM anon;
REVOKE ALL ON FUNCTION public.admin_set_role(uuid, app_role, text) FROM anon;
REVOKE ALL ON FUNCTION public.admin_list_users_full() FROM anon;
REVOKE ALL ON FUNCTION public.admin_list_generations(integer, integer) FROM anon;

-- has_role is only needed inside RLS policies evaluated for signed-in users
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;