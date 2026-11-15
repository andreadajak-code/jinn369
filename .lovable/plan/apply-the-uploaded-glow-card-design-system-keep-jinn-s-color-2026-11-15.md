# Apply the uploaded "glow card" design system (keep Jinn's colors)

## What you'll see
- Every card across the site (shop customizer panels, pricing packs, account, auth, contact, admin dashboard) gets the template's look: a thin 2px frame on a solid dark surface, with a soft glow that follows the mouse around the border.
- Clickable cards (pricing packs, style/model options, product picks, homepage admin slots) also get the template's subtle 3D tilt toward the cursor, with the title and text lifting forward on hover, plus a light shimmer sweep.
- Selected cards (e.g. chosen pricing pack, chosen product or color option) get the template's rotating light beam around the frame.
- Small round "numbered badge" style from the template used for step/number indicators where they exist.
- Colors stay exactly as now: the glow and beam use Jinn's sky-blue primary and ember-orange accent instead of the template's green/teal. Fonts stay Space Grotesk / Outfit.

## Not changing
- Color scheme, fonts, layout, content, the 3D scenes and homepage animation.
- On phones/touch screens there's no mouse, so the glow shows on tap/press and the 3D tilt is turned off (keeps scrolling smooth). Reduced-motion users get no tilt or rotating beam.

## Technical details
- `src/index.css`: add tokens `--glow-a: var(--primary)`, `--glow-b: var(--accent)`, `--card-surface`, `--card-frame`; classes `.glow-card` (frame + `.glow` radial-gradient at `var(--mouse-x/--mouse-y)` using those tokens), `.glow-card-inner`, `.shimmer`, `.transform-style-3d`, `.glow-card.is-selected::before` with `rotation_before` keyframes, `.day-number`. Restyle existing `.glass-card` to the frame+glow structure so all ~19 files pick it up without markup churn where possible.
- New `src/components/ui/glow-card.tsx`: `GlowCard` (mouse tracking via one pointermove listener + rAF, optional `tilt`, `selected`, `shimmer` props) and a `useGlowTracking` hook for elements that just need the glow.
- Update `src/components/ui/card.tsx` (shadcn Card) to render the glow structure so admin cards inherit it.
- Swap interactive cards in `Pricing.tsx`, `Shop.tsx` option tiles, `AdminFrontend.tsx` slots to `GlowCard` with `tilt`/`selected`.
- Verify with Playwright screenshots at desktop and phone sizes, hover states included.
