import { useMemo } from "react";

/**
 * Lightweight mystical loader.
 *
 * Previously this regenerated a complex SVG (blur filters + dozens of blobs/sparks)
 * 10x per second and re-uploaded it as a texture to the 3D scene — which lagged on
 * older devices. We now build the SVG ONCE and use SVG's native <animateTransform>
 * / <animate> tags so the GPU/SVG engine handles motion with virtually no JS cost.
 *
 * Palette: jinn-ember (orange) instead of the old blue.
 */
function buildMysticalSvg(): string {
  const W = 1024;
  const H = 1024;
  const cx = W / 2;
  const cy = H / 2;

  // Static rune positions on a ring (rotated as a group via <animateTransform>)
  const runes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const rr = 300;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const glyph = ["✦", "✧", "✶", "❋", "✺", "◈"][i % 6];
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="38" fill="#ffb472" opacity="0.9" font-family="serif">${glyph}</text>`;
  }).join("");

  // A handful of static embers that just twinkle in place
  const embers = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const dist = 210 + (i % 3) * 30;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const r = 4 + (i % 3);
    const dur = 1.6 + (i % 4) * 0.3;
    const begin = (i * 0.15).toFixed(2);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#ffd9a8">
      <animate attributeName="opacity" values="0.2;1;0.2" dur="${dur}s" begin="${begin}s" repeatCount="indefinite" />
    </circle>`;
  }).join("");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="core" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
      <stop offset="35%" stop-color="#ffd9a8" stop-opacity="0.8" />
      <stop offset="75%" stop-color="#f59533" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#f59533" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffb472" stop-opacity="0.5" />
      <stop offset="100%" stop-color="#ffb472" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="transparent" />

  <!-- Soft outer halo, gently pulsing -->
  <circle cx="${cx}" cy="${cy}" r="360" fill="url(#halo)">
    <animate attributeName="opacity" values="0.55;0.9;0.55" dur="3.2s" repeatCount="indefinite" />
  </circle>

  <!-- Outer rune ring, slowly rotating clockwise -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="22s" repeatCount="indefinite" />
    <circle cx="${cx}" cy="${cy}" r="300" fill="none" stroke="#ffb472" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="6 14" />
    <circle cx="${cx}" cy="${cy}" r="240" fill="none" stroke="#ffd9a8" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="2 10" />
    ${runes}
  </g>

  <!-- Inner ring counter-rotating -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="360 ${cx} ${cy}" to="0 ${cx} ${cy}" dur="14s" repeatCount="indefinite" />
    <circle cx="${cx}" cy="${cy}" r="170" fill="none" stroke="#ffd9a8" stroke-opacity="0.65" stroke-width="2" stroke-dasharray="20 12" />
  </g>

  <!-- Glowing ember core, breathing -->
  <circle cx="${cx}" cy="${cy}" r="180" fill="url(#core)">
    <animate attributeName="r" values="160;195;160" dur="2.6s" repeatCount="indefinite" />
    <animate attributeName="opacity" values="0.85;1;0.85" dur="2.6s" repeatCount="indefinite" />
  </circle>

  ${embers}
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Hook: returns a single static (but internally animated) mystical SVG URL while
 * `active` is true, otherwise null. The URL is stable — no re-renders, no texture
 * re-uploads — animation runs entirely inside the SVG.
 */
export function useMysticalDesign(active: boolean): string | null {
  const url = useMemo(() => buildMysticalSvg(), []);
  return active ? url : null;
}

/**
 * On-screen overlay shown over the prompt card / canvas area while generation
 * is running.
 */
export function MysticalOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex items-center justify-center">
      <div className="px-3 py-1 rounded-full bg-background/60 backdrop-blur border border-jinn-ember/40 text-[10px] uppercase tracking-[0.3em] text-foreground/80 font-display">
        Conjuring…
      </div>
    </div>
  );
}
