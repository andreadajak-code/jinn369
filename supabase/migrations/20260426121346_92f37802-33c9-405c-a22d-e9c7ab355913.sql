ALTER TABLE public.generations
  ADD COLUMN IF NOT EXISTS duration_ms integer,
  ADD COLUMN IF NOT EXISTS reference_count smallint NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_generations_eta_lookup
  ON public.generations (model, reference_count, success, created_at DESC)
  WHERE success = true AND duration_ms IS NOT NULL;