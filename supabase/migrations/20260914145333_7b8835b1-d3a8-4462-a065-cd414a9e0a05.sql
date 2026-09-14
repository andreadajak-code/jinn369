-- Functions default to EXECUTE for PUBLIC; revoke that and re-grant only where needed.
REVOKE ALL ON FUNCTION public.consume_credits(uuid, integer, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.grant_credits(uuid, integer, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user_credits() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_adjust_credits(uuid, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_role(uuid, app_role, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_users_full() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_generations(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_hero_showcase() FROM PUBLIC;

-- Re-grant the minimum the app needs
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_credits(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_role(uuid, app_role, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_users_full() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_generations(integer, integer) TO authenticated;
-- Public home page showcase is intentionally readable by visitors
GRANT EXECUTE ON FUNCTION public.get_hero_showcase() TO anon, authenticated;
-- Edge functions run as service_role
GRANT EXECUTE ON FUNCTION public.consume_credits(uuid, integer, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.grant_credits(uuid, integer, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_hero_showcase() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_generations(integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_users_full() TO service_role;