

## Rebrand to Jinn — Full Plan

A complete rebrand from "Handball Seven" to "Jinn", massive cleanup, and a new AI-powered design generator on the 3D shop.

---

### 1. Strip Handball Seven branding and unused surfaces

**Delete these files entirely:**
- All admin: `src/components/admin/*`, `src/pages/admin/*`, `src/components/admin/RequireAdmin.tsx`
- Admin hooks: `useDesignCollections.ts`, `useShopConfig.ts`, `useStoreCatalog.ts`, `useCollections.ts`, `useOrders.ts`, `useProducts.ts`, `useSiteContent.ts`, `useSiteLogo.ts`, `useStoreSettings.ts`
- Pages to remove: `About.tsx`, `Collections.tsx`, `Auth.tsx`, `Account.tsx`, `CheckoutSuccess.tsx`, `CheckoutCanceled.tsx`, `Shipping.tsx`, `Faq.tsx`, `Privacy.tsx`, `Terms.tsx`, `SupportPage.tsx`, `ProductDetail.tsx`
- Home components: `Hero.tsx`, `Hero3DCarousel.tsx`, `FeaturedCollections.tsx`, `BestSellers.tsx`, `BrandStory.tsx`, `HandballCulture.tsx`, `SevenManifesto.tsx`, `LifestyleBanner.tsx`, `Newsletter.tsx`, `HomeProductsShowcase.tsx`, `ProductShowcase.tsx`, `Product3DCard.tsx`, `ProductCard.tsx`, `ScrollCharReveal.tsx`, `ScrollReveal.tsx`
- Auth: `useAuth.tsx`
- i18n: `lib/i18n.tsx` (English-only, no provider)
- Assets folder: all old `.webp/.png` Handball imagery, `design-collections/`, `logo.png`, `logo-loop.webm`, fonts Inter/Oswald
- Edge functions: `translate` (delete), keep `create-checkout` and `send-order-email` as-is or trim — **decision: delete both** since checkout pages are gone
- Migration cleanup: nothing destructive; existing tables stay but become unused

### 2. Bring in Genie/Jinn brand from Ethereal Showcase

- Copy `src/assets/genie-logo.svg` → `src/assets/jinn-logo.svg`
- Copy `public/models/{bottle,cap,hoodie,tshirt}.glb` (will sit alongside existing models — keep existing 3D models as user requested)
- Replace `src/index.css` with the Genie design system (obsidian/violet/ember palette, Space Grotesk + Outfit fonts, smoke animations, `glass-card`, `text-gradient-violet`, etc.)
- Replace `tailwind.config.ts` with Genie config (genie color tokens, shimmer/float/glow keyframes, gradient backgrounds)
- Copy `src/components/3d/MysticalBackground.tsx` (smoke/cloud effect via `@react-three/drei` Cloud)
- Copy and adapt `src/components/home/{HeroSection,FeaturedProducts,AboutSection,NewsletterSection}.tsx` and `src/components/layout/{Header,Footer}.tsx` from Ethereal Showcase
- Rewrite `src/pages/Index.tsx` to use the Ethereal layout

### 3. Simplified routing & layout

`src/App.tsx` becomes:
```text
QueryClient → TooltipProvider → CartProvider → BrowserRouter
  /          → Index (Jinn home)
  /shop      → Shop (3D + AI generator)
  /contact   → Contact
  *          → NotFound
```
No `AuthProvider`, no `I18nProvider`, no admin routes.

**Navbar**: rebuilt from Ethereal `Header.tsx` — links: Home, Shop, Contact + cart icon. No language switcher, no auth, no admin link.

**Footer**: rebuilt from Ethereal `Footer.tsx` — Jinn branding, no Handball socials, simple copyright.

### 4. Shop page — keep 3D, replace design picker with AI generator

Keep `ShopScene.tsx` and `ProductViewer.tsx` (the 3D engine, holographic transitions, decal projection logic). Strip everything related to:
- `useDesignCollections`, `useShopConfig`, `useStoreCatalog`, `useCollections`, `useDbProducts` — replaced with local `src/data/products.ts` constants
- `expandedCollection`, `DESIGN_COLLECTIONS`, `effectiveCollections`, `cycleDesignsFront/Back`, design picker grid, collection tabs
- URL-based design deep-linking, `findDesignUrlByFilename`, `FILENAME_TO_URL`

**New AI design generator panel** (replaces design picker UI):
```text
┌─ AI Design Generator ─────────────────┐
│ [textarea: "Describe your design..."] │
│ [Generate] [Clear]                    │
│ ┌─ Preview canvas (512×512) ────────┐ │
│ │  generated PNG (transparent bg)   │ │
│ └───────────────────────────────────┘ │
│ Last 4 generations (thumbnails)       │
└───────────────────────────────────────┘
```

**Flow:**
1. User types prompt → clicks Generate
2. Frontend calls new edge function `generate-design` with `{ prompt }`
3. Edge function calls Lovable AI Gateway with model `google/gemini-3.1-flash-image-preview` (Nano Banana 2), system prompt instructing transparent-background apparel-print artwork
4. Returns base64 data URL
5. Image is drawn into an in-memory `<canvas>`; the canvas's `toDataURL()` is fed into `ShopScene`/`ProductViewer` as `decalUrl` exactly where the design URL was previously consumed
6. The 3D mesh's print area picks it up via the existing texture/decal pipeline — no 3D engine changes needed
7. Recent thumbnails stored in `useState` (session-only)

**Color rules per product** (hardcoded in `src/data/products.ts`):
- `bottle`: 2 colors — Black `#111111`, White `#F0F0F0`
- `cap`: 0 color options — UI hides color picker, model uses its baked texture (pass `colorOverride` undefined → ProductModel skips body tinting via a new `disableColorTint` prop)
- `tshirt` & `hoodie`: 9 colors — Black, White, Smoke Grey, Violet `#7c3aed`, Ember `#ff6a00`, Deep Purple `#4c1d95`, Mist `#cbd5e1`, Obsidian `#1a1a2e`, Cream `#f5f0e6`

Remove the collection picker entirely.

### 5. Add smoke effect to 3D previews

In `ShopScene.tsx` showcase mode and inside `ProductViewer.tsx`:
- Add a `<MysticalBackground />` absolutely-positioned layer behind each Canvas (separate transparent canvas with `Cloud`s from `@react-three/drei`)
- Tint the existing `GradientBackground` shader to obsidian → violet → ember stops to match Jinn palette

### 6. Edge function: `supabase/functions/generate-design/index.ts`

```text
POST /generate-design  { prompt: string }
→ Lovable AI Gateway, model google/gemini-3.1-flash-image-preview
  modalities: ["image","text"]
  system: "Generate apparel print artwork on transparent background, centered, high contrast, no text unless requested"
→ extract choices[0].message.images[0].image_url.url
→ return { imageUrl: dataUrl }
Handle 429 / 402 → toast in client
```
`supabase/config.toml`: add `[functions.generate-design] verify_jwt = false`.

### 7. Cart / data layer

Keep `src/lib/cart.tsx` (it's local-storage based, no auth dep). Update product references to use the rewritten `src/data/products.ts`. Cart items now optionally store the generated design data URL so users can see what they customized.

### 8. Files touched summary

| Action | Count |
|---|---|
| Delete | ~50 files (admin, pages, home components, hooks, assets) |
| Copy from Ethereal | ~8 files (logo, models, 3D bg, home sections, layout) |
| Rewrite | `App.tsx`, `Index.tsx`, `Shop.tsx`, `Contact.tsx`, `index.css`, `tailwind.config.ts`, `data/products.ts`, `Navbar` (replaced by Header), `Footer` |
| New | `supabase/functions/generate-design/index.ts`, `components/shop/AIDesignGenerator.tsx` |
| Keep mostly intact | `ShopScene.tsx`, `ProductViewer.tsx`, `cart.tsx`, `CartDrawer.tsx`, all `components/ui/*` |

### Open question before I build

The AI image generation will hit Lovable AI credits each click. I'll add basic UX guards (disable button while generating, show loading state, surface 429/402 errors as toasts). No user-facing rate limit unless you ask.

