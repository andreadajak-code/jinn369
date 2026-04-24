

## Three Wishes — Cinematic 3D Scroll Sequence

Replace the static "Three wishes, infinite designs" feature grid with a cinematic 3D scroll story that picks up exactly where **The Collection** ends. The four products stay on stage; the cap glides forward to center while the others drift back, and three scroll-driven steps animate over the cap.

### The Story (scroll-driven, pinned section)

```text
[ end of THE COLLECTION ]   →   bottle, tee, hoodie, cap fully assembled
            ↓
─────── pinned section starts ───────
Step 1  ·  IMAGINE         cap slides to center, others recede & fade
                           floating prompt UI fades in beside cap
                           "Donkey plays guitar" types itself
                           Generate button pulses → click flash
            ↓
Step 2  ·  MANIFEST        cap performs spin + tilt choreography
                           camera dollies to the print panel
                           digital glitch transition reveals donkey
                           artwork mapped onto the cap front
            ↓
Step 3  ·  WEAR IT         camera pulls back, cap settles
                           "Add to Cart" button materializes
                           click → success burst, CTA → /shop
─────── pin releases ───────
```

Each step has a **big number (01 / 02 / 03)** and a **short caption** that slide in from the side as that step becomes active. Only one step is visible at a time; transitions cross-fade as scroll progress crosses thresholds.

### Visual & Interaction Details

- **Continuity**: new section sits flush under `HomeProductsShowcase`, no header break, identical lighting/environment, same camera FOV. The cap inherits its end-state transform from The Collection so there's zero visual jump.
- **Cap choreography (Step 2)**: a short scripted timeline — barrel roll, tilt-back, hover — driven by scroll progress (not time), so scrubbing back and forth replays it.
- **Glitch transition**: RGB channel split + scanline displacement on the cap's print mesh for ~300ms of scroll, then the donkey image (uploaded `roko-git-3.png`) settles as the print texture.
- **Floating UI in 3D space**: prompt card and Add-to-Cart button rendered as HTML overlays (drei `<Html>`) anchored to world positions next to the cap, so they feel part of the scene but render crisp text.
- **Typing effect**: "Donkey plays guitar" types char-by-char as scroll progresses through Step 1's sub-range.
- **Click feedback**: Generate and Add-to-Cart buttons get a synthetic "press" flash when their scroll threshold passes; Add-to-Cart also links to `/shop`.
- **Mobile**: same sequence, tighter camera, UI cards stack below the cap instead of beside it, captions move to top.
- **Accessibility / reduced motion**: if `prefers-reduced-motion`, fall back to a static 3-card layout (the existing one) so nothing pins or animates aggressively.

### Files

- **New** `src/components/HomeWishesSequence.tsx` — pinned scroll section, R3F canvas, cap choreography, glitch shader, `<Html>` overlays, step captions, reduced-motion fallback.
- **New** `src/assets/donkey-guitar.png` — the uploaded donkey image, copied in as the Step 2 print texture.
- **Edit** `src/pages/Index.tsx` — remove the existing "Three wishes, infinite designs" `<section>` and render `<HomeWishesSequence />` directly after `<HomeProductsShowcase />`.
- **Edit** `src/components/HomeProductsShowcase.tsx` — export the cap's final transform constants (or expose a shared `PRODUCTS` config) so the new section starts the cap from the exact same position/scale, guaranteeing visual continuity.

### Technical Notes

- Reuse `framer-motion` `useScroll` + `useMotionValueEvent` (same pattern as `HomeProductsShowcase`) with `offset: ["start start", "end end"]` on a tall pinned wrapper (`h-[300vh]`) containing a `sticky top-0 h-screen` canvas + overlay layer.
- Sub-progress per step: `s1 = clamp(p*3, 0, 1)`, `s2 = clamp(p*3-1, 0, 1)`, `s3 = clamp(p*3-2, 0, 1)`.
- Glitch: custom `ShaderMaterial` on the cap's print mesh, fed `uProgress` from `s2`; before threshold the mesh is hidden, after threshold it shows the donkey texture via `THREE.TextureLoader`.
- `<Html>` from `@react-three/drei` (already installed) for the prompt card and CTA button — styled with existing Tailwind tokens (`glass-card`, `btn-primary`, `text-gradient-violet`) for visual consistency.
- No new dependencies. No backend changes. The Add-to-Cart button is presentational — it links to `/shop`, it does not actually add a cart item.

