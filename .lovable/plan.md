## Goal

Move the touch design canvas so it appears **above** the AI prompt input (between the color/expand toolbar and the prompt card), instead of inside the prompt card below the style chips.

## Change

**File:** `src/pages/Shop.tsx`

1. Remove the `DesignCanvas` block currently rendered inside the prompt card (lines ~452–472, the `{(design || designHistory.length > 0) && (...)}` block right after the style row).
2. Re-insert that same block as its own sibling **before** the AI prompt card (`<div className="relative w-full bg-background/40 backdrop-blur-xl ...">` at line ~314), still inside the same `max-w-3xl` flex column so the parent's `gap-3` provides spacing.
3. Wrap it in its own glass card so it visually matches the prompt card:
   ```
   <div className="w-full bg-background/40 backdrop-blur-xl border border-accent/20 rounded-2xl shadow-2xl p-3">
     <DesignCanvas ... />
   </div>
   ```
   (drop the `mt-3 pt-3 border-t` wrapper since it's no longer attached to the prompt card).

No prop changes, no new dependencies, no behavior changes — purely a re-ordering in the JSX tree.

## Result

When a design exists, the order in the floating panel becomes:
1. Color/zone/expand toolbar
2. **Design canvas card** (new position)
3. Prompt input card (with style chips)
4. Size / quantity / add-to-cart
