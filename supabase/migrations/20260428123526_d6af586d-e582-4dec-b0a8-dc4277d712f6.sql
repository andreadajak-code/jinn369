ALTER TABLE public.guest_usage ADD COLUMN IF NOT EXISTS bg_removals_used integer NOT NULL DEFAULT 0;

INSERT INTO public.app_config (key, value, description)
VALUES ('guest_free_bg_removals', to_jsonb(3), 'Number of free background removals a guest gets before signup')
ON CONFLICT (key) DO NOTHING;