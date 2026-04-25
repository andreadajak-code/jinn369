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

  // 8 glowing orbital nodes around the central polygon (Strange-style sigil)
  const nodeRadius = 300;
  const nodes = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * nodeRadius;
    const y = cy + Math.sin(a) * nodeRadius;
    const dur = 1.8 + (i % 3) * 0.4;
    const begin = (i * 0.18).toFixed(2);
    return `
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <circle r="42" fill="none" stroke="#ffb472" stroke-opacity="0.55" stroke-width="2" />
        <circle r="32" fill="none" stroke="#ffd9a8" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="3 5" />
        <circle r="22" fill="url(#nodeCore)">
          <animate attributeName="opacity" values="0.55;1;0.55" dur="${dur}s" begin="${begin}s" repeatCount="indefinite" />
        </circle>
        <circle r="6" fill="#ffffff" opacity="0.95" />
      </g>`;
  }).join("");

  // Central heptagon (7-sided star polygon)
  const innerR = 110;
  const heptPts = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
    return `${(cx + Math.cos(a) * innerR).toFixed(1)},${(cy + Math.sin(a) * innerR).toFixed(1)}`;
  }).join(" ");
  // 7-pointed star (skip every 2)
  const starPts = Array.from({ length: 7 }, (_, i) => {
    const idx = (i * 3) % 7;
    const a = (idx / 7) * Math.PI * 2 - Math.PI / 2;
    return `${(cx + Math.cos(a) * innerR).toFixed(1)},${(cy + Math.sin(a) * innerR).toFixed(1)}`;
  }).join(" ");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="core" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9" />
      <stop offset="40%" stop-color="#ffd9a8" stop-opacity="0.6" />
      <stop offset="100%" stop-color="#f59533" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ff8a3d" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#ff8a3d" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="nodeCore" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="1" />
      <stop offset="50%" stop-color="#ffd9a8" stop-opacity="0.85" />
      <stop offset="100%" stop-color="#f59533" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="transparent" />

  <!-- Outer halo, gentle pulse -->
  <circle cx="${cx}" cy="${cy}" r="420" fill="url(#halo)">
    <animate attributeName="opacity" values="0.5;0.85;0.5" dur="3.4s" repeatCount="indefinite" />
  </circle>

  <!-- Two concentric squares offset by 45° (the Strange sigil signature), counter-rotating -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="28s" repeatCount="indefinite" />
    <rect x="${cx - 320}" y="${cy - 320}" width="640" height="640"
      fill="none" stroke="#ffb472" stroke-opacity="0.85" stroke-width="3" />
    <rect x="${cx - 280}" y="${cy - 280}" width="560" height="560"
      fill="none" stroke="#ffd9a8" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 8" />
  </g>
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="45 ${cx} ${cy}" to="-315 ${cx} ${cy}" dur="34s" repeatCount="indefinite" />
    <rect x="${cx - 320}" y="${cy - 320}" width="640" height="640"
      fill="none" stroke="#ff8a3d" stroke-opacity="0.75" stroke-width="3" />
  </g>

  <!-- Outer ring connecting the nodes -->
  <circle cx="${cx}" cy="${cy}" r="${nodeRadius}" fill="none"
    stroke="#ffb472" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="2 10" />

  <!-- Orbital glowing nodes (counter-rotating slowly) -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="0 ${cx} ${cy}" to="-360 ${cx} ${cy}" dur="40s" repeatCount="indefinite" />
    ${nodes}
  </g>

  <!-- Inner mystical ring -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="360 ${cx} ${cy}" to="0 ${cx} ${cy}" dur="18s" repeatCount="indefinite" />
    <circle cx="${cx}" cy="${cy}" r="170" fill="none" stroke="#ffd9a8" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="14 8" />
    <circle cx="${cx}" cy="${cy}" r="140" fill="none" stroke="#ffb472" stroke-opacity="0.4" stroke-width="1" />
  </g>

  <!-- Central glowing core -->
  <circle cx="${cx}" cy="${cy}" r="130" fill="url(#core)">
    <animate attributeName="r" values="115;145;115" dur="2.8s" repeatCount="indefinite" />
    <animate attributeName="opacity" values="0.8;1;0.8" dur="2.8s" repeatCount="indefinite" />
  </circle>

  <!-- Central heptagon + 7-pointed star (slowly rotating) -->
  <g>
    <animateTransform attributeName="transform" type="rotate"
      from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="24s" repeatCount="indefinite" />
    <polygon points="${heptPts}" fill="none" stroke="#ffd9a8" stroke-opacity="0.85" stroke-width="2" />
    <polygon points="${starPts}" fill="none" stroke="#ff8a3d" stroke-opacity="0.95" stroke-width="2" />
  </g>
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
