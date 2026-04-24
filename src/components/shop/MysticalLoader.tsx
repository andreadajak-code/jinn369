import { useEffect, useState } from "react";

/**
 * Builds a mystical animated SVG (returned as a data URI) that can be projected
 * onto the 3D model while a design is being generated. The SVG is regenerated
 * on a fast interval so the wisps of blue smoke, sparks and runes shift and
 * swirl — giving the impression that magic is unfolding on the garment.
 */
function buildMysticalSvg(seed: number): string {
  const W = 1024;
  const H = 1024;
  const cx = W / 2;
  const cy = H / 2;
  // Pseudo-random helper seeded by `seed` so the animation evolves between frames
  const rand = (i: number) => {
    const x = Math.sin(seed * 0.137 + i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };

  // Swirling smoke blobs
  const blobs = Array.from({ length: 7 }, (_, i) => {
    const a = (seed * 0.02 + i * (Math.PI * 2) / 7) % (Math.PI * 2);
    const r = 140 + rand(i) * 160;
    const x = cx + Math.cos(a) * (60 + rand(i + 10) * 80);
    const y = cy + Math.sin(a * 1.3) * (60 + rand(i + 20) * 80);
    const opacity = 0.25 + rand(i + 30) * 0.35;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#smoke)" opacity="${opacity.toFixed(2)}" />`;
  }).join("");

  // Bright sparks / embers
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const a = rand(i + 100) * Math.PI * 2;
    const dist = 60 + rand(i + 110) * 280;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const r = 2 + rand(i + 120) * 6;
    const op = 0.5 + rand(i + 130) * 0.5;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#bfe9ff" opacity="${op.toFixed(2)}" />`;
  }).join("");

  // Rotating runic ring
  const runeRot = (seed * 1.4) % 360;
  const runes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const rr = 300;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const glyph = ["✦", "✧", "✶", "❋", "✺", "◈"][i % 6];
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="38" fill="#9fd6ff" opacity="0.85" font-family="serif">${glyph}</text>`;
  }).join("");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <radialGradient id="smoke" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#7ec8ff" stop-opacity="0.95" />
      <stop offset="55%" stop-color="#3b82f6" stop-opacity="0.55" />
      <stop offset="100%" stop-color="#0a1f4a" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="core" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
      <stop offset="40%" stop-color="#9fd6ff" stop-opacity="0.7" />
      <stop offset="100%" stop-color="#3b82f6" stop-opacity="0" />
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="14" /></filter>
  </defs>

  <!-- transparent background so the garment color shows through -->
  <rect width="${W}" height="${H}" fill="transparent" />

  <g filter="url(#blur)">
    ${blobs}
  </g>

  <g transform="rotate(${runeRot.toFixed(1)} ${cx} ${cy})">
    <circle cx="${cx}" cy="${cy}" r="300" fill="none" stroke="#7ec8ff" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="6 14" />
    <circle cx="${cx}" cy="${cy}" r="240" fill="none" stroke="#bfe9ff" stroke-opacity="0.3" stroke-width="1" stroke-dasharray="2 10" />
    ${runes}
  </g>

  <g transform="rotate(${(-runeRot * 0.6).toFixed(1)} ${cx} ${cy})">
    <circle cx="${cx}" cy="${cy}" r="170" fill="none" stroke="#9fd6ff" stroke-opacity="0.55" stroke-width="2" />
  </g>

  <circle cx="${cx}" cy="${cy}" r="180" fill="url(#core)" />

  ${sparks}
</svg>`;

  // Use encodeURIComponent so the data URI is portable across browsers / three.js textures
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Hook: returns a mystical animated design URL while `active` is true,
 * otherwise returns null. The URL changes ~10x/sec to animate.
 */
export function useMysticalDesign(active: boolean): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    active ? buildMysticalSvg(0) : null,
  );

  useEffect(() => {
    if (!active) {
      setUrl(null);
      return;
    }
    let frame = 0;
    setUrl(buildMysticalSvg(frame));
    const id = window.setInterval(() => {
      frame += 1;
      setUrl(buildMysticalSvg(frame));
    }, 100);
    return () => window.clearInterval(id);
  }, [active]);

  return url;
}

/**
 * On-screen overlay shown over the prompt card / canvas area while generation
 * is running — adds a layer of swirling blue smoke and sparkles for extra wow.
 */
export function MysticalOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden rounded-2xl">
      {/* Swirling smoke layers */}
      <div
        className="absolute inset-0 opacity-80 mix-blend-screen animate-[mystical-swirl_6s_linear_infinite]"
        style={{
          background:
            "radial-gradient(circle at 30% 40%, rgba(126,200,255,0.55), transparent 55%), radial-gradient(circle at 70% 60%, rgba(59,130,246,0.5), transparent 60%), radial-gradient(circle at 50% 50%, rgba(191,233,255,0.35), transparent 70%)",
          filter: "blur(14px)",
        }}
      />
      <div
        className="absolute inset-0 opacity-60 mix-blend-screen animate-[mystical-swirl-rev_9s_linear_infinite]"
        style={{
          background:
            "radial-gradient(circle at 60% 30%, rgba(159,214,255,0.6), transparent 50%), radial-gradient(circle at 25% 70%, rgba(59,130,246,0.55), transparent 55%)",
          filter: "blur(20px)",
        }}
      />

      {/* Sparkles */}
      <div className="absolute inset-0">
        {Array.from({ length: 18 }).map((_, i) => (
          <span
            key={i}
            className="absolute block rounded-full bg-[#bfe9ff] shadow-[0_0_12px_#7ec8ff] animate-[mystical-twinkle_2.4s_ease-in-out_infinite]"
            style={{
              left: `${(i * 53) % 100}%`,
              top: `${(i * 37) % 100}%`,
              width: `${4 + (i % 4) * 2}px`,
              height: `${4 + (i % 4) * 2}px`,
              animationDelay: `${(i * 0.17) % 2.4}s`,
            }}
          />
        ))}
      </div>

      {/* Soft caption */}
      <div className="absolute inset-x-0 bottom-3 flex items-center justify-center">
        <div className="px-3 py-1 rounded-full bg-background/60 backdrop-blur border border-[#7ec8ff]/40 text-[10px] uppercase tracking-[0.3em] text-[#bfe9ff] font-display animate-pulse">
          Conjuring…
        </div>
      </div>
    </div>
  );
}
