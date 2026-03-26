INSERT INTO public.user_roles (user_id, role)
VALUES ('f7b377de-d8fa-4352-a02c-9579520b8ebc', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;