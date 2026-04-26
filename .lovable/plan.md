# Model picker, transparency handling & duration tracking

## 1. Model picker on Shop page

Add a compact model selector next to (or just below) the Style selector inside the prompt card on `src/pages/Shop.tsx`.

Models exposed (already in `app_config.model_costs`):

| ID | Label | Cost | Background | ETA category |
|----|-------|------|------------|--------------|
| `gpt-image-1` | GPT Image 1 | 5 cr | Native transparent | Slow / premium |
| `gpt-image-2` | GPT Image 2 | 1 cr | Generated on white → background remover | Default |
| `nano-banana` | Nano Banana | 1 cr | Background remover | Fast / cheap |
| `nano-banana-pro` | Nano Banana Pro | 8 cr | Background remover | Slow / highest quality |

UI:
- Small horizontal pill row (same visual language as the Style chips), each chip showing the label and its cost (e.g. `GPT IMAGE 1 · 5cr`).
- Chosen model is highlighted; selection is sent to the edge function as `model`.
- Persisted in component state (default = `gpt-image-2` from `app_config.default_model`).
- Selected model is also passed to the ETA function so the wait-time toast reflects the chosen model.

## 2. Transparency rules in `generate-design` edge function

Update `supportsTransparentBackground()`:
- `gpt-image-1` → native transparent (unchanged).
- All other models (`gpt-image-2`, `nano-banana`, `nano-banana-pro`) → generate on white, then remove background via FAL (current fallback path, generalised).

Add Lovable AI Gateway support for the Nano Banana models:
- `nano-banana` → `google/gemini-2.5-flash-image`
- `nano-banana-pro` → `google/gemini-3-pro-image-preview`

Implementation:
- Branch on model family: OpenAI Images API for `gpt-image-*`, Lovable AI Gateway (`https://ai.gateway.lovable.dev/v1/chat/completions`, `modalities: ["image","text"]`) for `nano-banana*`, using `LOVABLE_API_KEY`.
- For Nano Banana edits with reference images, send a multimodal `user` message with text + `image_url` parts.
- Both paths produce raw image bytes, then go through the same FAL background-removal step.
- Handle rate-limit / payment errors (429 / 402) from the gateway with friendly messages.

## 3. Store + serve original (with-background) image

Goal: keep both the cleaned cut-out and the original background version, and let users toggle/download the original.

Schema migration on `public.generations`:
- Add `original_image_url text` and `original_storage_path text`.
- Update `admin_list_generations` RPC to also return these new columns plus `duration_ms` and `reference_count` (currently missing).

Edge function:
- When background removal runs, upload the pre-removal bytes to storage as well (`<folder>/<uuid>-original.png`) and store both URLs/paths in `generations`.
- Response payload gains `originalImageUrl`.

Frontend (`Shop.tsx` / `DesignCanvas.tsx`):
- Track `originalsMap[finalUrl] = originalUrl` (already wired into `DesignCanvas` via the `originalImage` prop).
- Add a small toggle button on the design canvas (eye icon): "View with background" / "View cleaned". When toggled to original, the download button downloads the original PNG. Only shown when an original exists (i.e. not for `gpt-image-1`).

Admin dashboard zoom dialog: also expose a "View original" toggle for any generation that has `original_image_url`.

## 4. Time tracking expansion

`get-generation-eta` edge function:
- Accept `model` from the request body (already partially supported) and respect it.
- Update `DEFAULTS_S` with sensible seed values for new models:
  - `gpt-image-1`: 35s, `gpt-image-2`: 12s, `nano-banana`: 8s, `nano-banana-pro`: 25s.
- Keep the same primary→fallback→default cascade, scoped per model + reference count.

`Shop.tsx`:
- ETA fetch effect re-runs when `model` OR `referenceImages.length` changes; pass `model` in the body.

## 5. Admin "Generations" tab — basic time stats

`AdminGenerations.tsx`:
- Extend the `Gen` interface and RPC mapping with `duration_ms`, `reference_count`, `original_image_url`, `original_storage_path`.
- Add three more cards to the existing stats strip:
  - **Avg time** — mean `duration_ms` over successful generations (formatted as `12.4s`).
  - **Fastest** — min duration.
  - **Slowest** — max duration.
- Add a per-model breakdown table beneath the stats: model · count · avg time · avg cost.
- In each grid card and in the zoom dialog, show duration (e.g. `9.2s · 2 refs`).
- In the zoom dialog, when `original_image_url` exists, add a toggle "Show original (with background)" and a separate Download button for it.

## Technical notes

- Files touched:
  - `src/pages/Shop.tsx` (model picker, model state, pass to ETA + generate)
  - `supabase/functions/generate-design/index.ts` (Nano Banana branch, store original)
  - `supabase/functions/get-generation-eta/index.ts` (defaults + model param)
  - `src/components/shop/DesignCanvas.tsx` (with-background toggle button)
  - `src/components/admin/AdminGenerations.tsx` (stats + toggle + new fields)
  - New migration: add `original_image_url`, `original_storage_path` columns; recreate `admin_list_generations` to include the new + missing fields.
- `LOVABLE_API_KEY` is already provisioned by Lovable Cloud, no user action needed.
- Existing FAL background-removal path is reused as-is; just always invoked for non-`gpt-image-1` models.
- Backwards compatible: old rows without an `original_image_url` simply hide the toggle.
