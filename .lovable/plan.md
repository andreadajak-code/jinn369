
## Goal

Add a print-area canvas under the AI prompt where the generated image can be moved/scaled/rotated with finger gestures (no sliders), projected live onto the 3D model, downloaded, or sent back into the generator as a reference image (uploaded or captured via camera).

---

## 1. New Component: `src/components/shop/DesignCanvas.tsx`

A touch-first composer that represents the back/front print area at its real proportions (~30×40 cm → 3:4 aspect).

**Visual:**
- White rounded card with a dashed "PRINT AREA" border so users see the printable bounds.
- Generated image rendered inside as an absolutely-positioned `<img>` with CSS `transform: translate(x,y) rotate(deg) scale(s)`.
- Empty state: subtle "Your design will appear here" hint.

**Touch gestures (no sliders, all finger-driven):**
- **1 finger drag** → translate (`x`, `y`), clamped so the image cannot leave the print area entirely.
- **2 finger pinch** → scale (0.2× – 3×).
- **2 finger rotate** → rotation in degrees (free, normalized 0–360).
- Implemented with native `pointerdown`/`pointermove`/`pointerup` + a small pointer map (no extra deps). Mouse users get drag + a wheel-to-scale + Alt-wheel to rotate fallback so desktop still works, but no visible sliders.
- Double-tap → reset transform.
- A small floating "Reset" pill (icon only) sits in a corner so the affordance exists.

**State shape:**
```ts
type DesignTransform = { x: number; y: number; scale: number; rotation: number };
```
Lives in `Shop.tsx` so the 3D scene can subscribe to the same values.

---

## 2. Live projection onto the 3D model

Currently `ShopScene` receives `selectedDesign` (a single URL) and stamps it onto the print-area mesh. Two options:

- **Option A (recommended, simple & fast):** Composite the transformed design into a hidden 2D `<canvas ref>` (matching the print-area aspect, e.g. 1024×1366). On every transform change (debounced via `requestAnimationFrame`), redraw the canvas (clear → translate → rotate → scale → drawImage) and pass `canvas.toDataURL("image/png")` down as `selectedDesign`. The existing texture pipeline in `ShopScene` already accepts a URL/data-URL and updates the print-area material, so projection becomes automatic and real-time.
- Option B: Pass the raw transform into the shader and apply it via UV math. More code, no real visual benefit at this resolution.

We'll go with **Option A**. The composite canvas doubles as the source for the **Download** button (`canvas.toBlob` → object URL → `<a download>`).

To avoid React re-render thrash while dragging, the transform is held in a `useRef` and a `useState` "version" tick is bumped via rAF; `ShopScene` only sees a new dataURL ~60fps max.

---

## 3. Toolbar under the canvas

A single row of icon buttons (matching existing glass-pill style):

| Button | Icon | Action |
|---|---|---|
| Reset | `RotateCcw` | Reset transform to centered/1×/0° |
| Download | `Download` | Save composited PNG (`{product}-design.png`) |
| Add image to prompt | `ImagePlus` | Opens a small popover with two choices below |
| Clear | `X` (only when an image exists) | Removes the design |

**"Add image to prompt" popover** — two options, no third path:
1. **Upload image** → hidden `<input type="file" accept="image/*">`.
2. **Take picture** → hidden `<input type="file" accept="image/*" capture="environment">` (works on iOS/Android to open the camera; falls back to file picker on desktop, which is the expected native behavior).

Selected file is read via `FileReader` → base64 data URL, stored as `referenceImage` state in `Shop.tsx`. A small thumbnail chip appears next to the prompt input with an "×" to remove it.

---

## 4. Edge function update — `supabase/functions/generate-design/index.ts`

Extend the request body to accept an optional `referenceImage` (data URL, base64).

**When present**, send Gemini a multi-part `contents` array (the `gemini-3.1-flash-image-preview` model supports image inputs for editing/reference, per the Google docs):

```ts
const parts: any[] = [{ text: fullPrompt }];
if (referenceImage) {
  const m = referenceImage.match(/^data:(.+?);base64,(.+)$/);
  if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
}
body: JSON.stringify({
  contents: [{ role: "user", parts }],
  generationConfig: { responseModalities: ["IMAGE"] },
})
```

Add a 4 MB guard on the incoming reference image and reject larger payloads with a 400 so we don't hit Gemini limits.

---

## 5. `src/pages/Shop.tsx` changes

- Add state: `transform`, `referenceImage`.
- Render `<DesignCanvas>` immediately under the AI prompt card (inside the same floating glass container, but visually separate so it reads as the "print area"). Hidden when the selected product is `cap` or `bottle` initially? → It should appear for **all products** since all support a print area; the aspect ratio will swap to 1:1 for cap/bottle and 3:4 for tee/hoodie.
- Pass the composited dataURL into `<ShopScene selectedDesign={composited} />` instead of the raw `design`.
- Pass `referenceImage` into `supabase.functions.invoke("generate-design", { body: { prompt, style, referenceImage } })`.
- Add a small thumbnail of the attached reference image next to the textarea with a remove button.
- Reset `transform` to identity whenever a new design is generated, and whenever the product changes.

---

## 6. Files touched

- **NEW** `src/components/shop/DesignCanvas.tsx` — the touch canvas component.
- **EDIT** `src/pages/Shop.tsx` — wire state, render canvas, pass composited texture, add reference-image UI.
- **EDIT** `supabase/functions/generate-design/index.ts` — accept `referenceImage`, send to Gemini.

No new dependencies — all gestures are implemented with native Pointer Events to keep the bundle lean.

---

## 7. Out of scope (will not change)

- The 3D model UVs / print-area mesh — already supported via existing `selectedDesign` prop.
- Style selector, color picker, fullscreen toggle, cart logic — untouched.
- Persisting the transform across sessions.
