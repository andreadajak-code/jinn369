## Goal

Replace the current home page (hero + feature cards + bottom 3D showcase) with **one continuous pinned scroll-driven animation** that:
1. Shows each of the 4 products (T-shirt, Cap, Hoodie, Bottle) in turn with a real design applied.
2. Alternates between two storytelling modes: **"text prompt → design"** and **"text prompt + reference image → design"**.
3. Ends with all 4 products flying in from different directions into the current final-showcase composition.
4. After the pin releases, the page continues directly to the footer (mid feature-cards section is removed).

## Scene script (8 beats, ~1 viewport of scroll each)

| # | Product | Mode              | Caption (left/overlay)                                    | Visual                                                                 |
|---|---------|-------------------|-----------------------------------------------------------|------------------------------------------------------------------------|
| 1 | T-shirt | Text prompt       | "Type a wish." → typed prompt animates in                 | T-shirt rotates in from right, design fades onto print area            |
| 2 | Cap     | Text + reference  | "Or drop a reference image."  prompt + thumb appear       | Cap swaps in (glitch transition), thumb pill animates in beside prompt |
| 3 | Hoodie  | Text prompt       | "Any style, any vibe."                                    | Hoodie swaps in, new prompt types                                       |
| 4 | Bottle  | Text + reference  | "Mix words and images."                                   | Bottle swaps in, prompt + ref thumb                                     |
| 5 | —       | Converge          | "Your wish, on anything."                                 | Single centered product fades, 4 products fly in from 4 directions     |
| 6 | —       | Settle + CTA      | "Start Creating" button reveals                           | Final 4-product composition (matches current `HomeProductsShowcase`)   |

Beats 1–4 each pull 1 real generation from the existing `homepage-showcase-images` Edge Function pool — picking the right mode (text-only vs reference) by checking `reference_count`. Beats are deterministic per page load (no random shuffle) so the story reads cleanly.

## Technical approach

**New component: `src/components/home/HomeScrollStory.tsx`**
- Wraps a tall scroll container (`h-[700vh]`) with an inner `sticky top-0 h-screen` stage.
- Uses `framer-motion`'s `useScroll({ target: containerRef })` + `useTransform` to drive:
  - Which beat is active (derived from `scrollYProgress`).
  - Per-beat caption opacity/y, prompt typewriter progress, reference-thumb scale.
  - The single R3F `<Canvas>` stage's product swap + final converge.
- Captions/prompt UI rendered as DOM overlay (left column on desktop, bottom on mobile) above the Canvas.

**3D stage**
- Reuse existing `HeroModel` (from `Hero3DCarousel`) for the per-beat single-product display — drive its `transitionProgress` from scroll instead of the current 5s interval timer.
- Reuse existing `SpinningProduct` + `HomeScene` logic (from `HomeProductsShowcase`) for the converge beat — drive its scroll progress from the same `useScroll` source, mapped to beats 5–6 only.
- Both share a single `<Canvas>` so there's no double-WebGL cost. Switch between "single hero product" mode and "4-product converge" mode by conditional rendering based on the active beat.

**Data fetching**
- One call on mount to the existing showcase Edge Function, request ≥ 4 designs ensuring a mix of `reference_count > 0` and `= 0`. Pick the first text-only design for beats 1 & 3, first reference-using design for beats 2 & 4.

**Index.tsx rewrite**
- Remove: the 3 feature cards section, the standalone `HomeProductsShowcase` import, the standalone hero `<section>` with `Hero3DCarousel`.
- Keep: `Header`, `Footer`.
- Add: `<HomeScrollStory />` as the single main section.

**Files left untouched**
- `Hero3DCarousel.tsx` stays (still used? — yes, only by Index. After this change it becomes orphaned; **delete it**).
- `HomeProductsShowcase.tsx` — its `SpinningProduct` logic gets copied into the new component (or extracted to a small shared module). **Delete after migration.**

## Files

- **Create**: `src/components/home/HomeScrollStory.tsx` (main scrollytelling component)
- **Create**: `src/components/home/sharedProducts3D.ts` (extract `SpinningProduct` + `HeroModel` shared bits)
- **Edit**: `src/pages/Index.tsx` (strip to Header + HomeScrollStory + Footer)
- **Delete**: `src/components/3d/Hero3DCarousel.tsx`, `src/components/HomeProductsShowcase.tsx`

## Out of scope (confirm before I expand)

- No new Edge Function — uses existing `homepage-showcase-images` endpoint.
- Mobile: same beat structure, just compressed (captions move below the stage, product scales smaller). No separate mobile-only choreography.
- The button at the very end is the same "Start Creating" `Link to="/shop"` — no new CTAs.

Confirm and I'll build it.
