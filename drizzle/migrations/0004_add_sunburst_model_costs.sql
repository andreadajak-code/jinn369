UPDATE public.app_config
SET value = value || '{"gpt-image-2.5-sunburst": 25, "gpt-image-2.6-sunburst": 25}'::jsonb
WHERE key = 'model_costs';