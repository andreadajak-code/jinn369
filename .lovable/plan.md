# Add generation time tracking & ETA notification

## Goal
Track how long each image generation takes, then show users a friendly notification:
> "Your wish usually takes about ~24s to generate"

Estimates are tailored by **model** and **number of reference images** (these are the two biggest factors in latency).

---

## 1. Database — add timing columns

New migration on `public.generations`:
- `duration_ms integer` — wall-clock time of the OpenAI call
- `reference_count smallint default 0` — how many reference images were sent

Add an index on `(model, reference_count, success)` to keep the average query fast.

## 2. Edge function (`supabase/functions/generate-design/index.ts`)

- Wrap the OpenAI fetch in `performance.now()` start/stop.
- Insert `duration_ms` and `reference_count = refDataUrls.length` into both the success and failure `generations` inserts.
- Return `durationMs` in the success JSON response (useful for the client to refine local cache).

## 3. New edge function `get-generation-eta`

Lightweight public endpoint (no auth needed, no credit cost). 

**Input:** `{ model: string, referenceCount: number }`

**Logic:**
```sql
SELECT AVG(duration_ms) AS avg_ms, COUNT(*) AS n
FROM generations
WHERE success = true
  AND duration_ms IS NOT NULL
  AND model = $1
  AND reference_count = $2
  AND created_at > now() - interval '30 days'
```

- If `n >= 5` → return `{ etaSeconds: round(avg_ms/1000), confident: true }`
- Otherwise → fall back to bucket without `reference_count` filter; if still <5, return a hardcoded default per model:
  - `gpt-image-1`: 35s, `gpt-image-2`: 12s
  - +5s per reference image

## 4. Frontend (`src/pages/Shop.tsx`)

- When the user changes **model**, **reference image count**, debounced — call `get-generation-eta` and cache the result in component state (`etaSeconds`).
- Also call it once on mount with the default model.
- The moment the user clicks Generate (right after `setGenerating(true)`), fire a sonner toast:
  ```
  toast(`Your wish usually takes about ~${etaSeconds}s to generate`, { duration: 6000 })
  ```
- Format: `<10s` → "a few seconds"; `<60s` → "~Ns"; `>=60s` → "~Nm Xs".

## Technical notes

- ETA query runs against `generations` with service role inside the edge function — RLS not a concern.
- A 30-day rolling window keeps the average responsive to recent infra changes.
- Reference-count bucket grouping (0, 1, 2, 3, 4+) keeps statistics meaningful with low data volume.
- No change needed to the credits/auth flow.

## Files touched
- New migration: add `duration_ms`, `reference_count` columns + index
- `supabase/functions/generate-design/index.ts` — time the call, persist timing
- `supabase/functions/get-generation-eta/index.ts` — new function
- `src/pages/Shop.tsx` — fetch ETA, show toast on submit
