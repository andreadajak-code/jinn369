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
  // Doctor-Strange-style spell sigil. Plays a one-shot intro (scale + fade in),
  // then loops the rotating runes / pulsing core indefinitely until the texture
  // is unmounted (which acts as the "out" — the loader simply disappears when
  // generation completes).
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-310 -310 620 620" width="1024" height="1024">
  <defs>
    <radialGradient id="emberCore" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff6c8" stop-opacity="1"/>
      <stop offset="40%" stop-color="#ffb347" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#ff5500" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="haze" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ff8a1a" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#ff5500" stop-opacity="0"/>
    </radialGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="2.2" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>

    <g id="runeCircle">
      <circle r="22" fill="none" stroke="#ffb347" stroke-width="1.2" opacity="0.95"/>
      <circle r="16" fill="none" stroke="#ffd27a" stroke-width="0.6" opacity="0.8"/>
      <polygon points="0,-18 15.6,9 -15.6,9" fill="none" stroke="#ffe6a8" stroke-width="0.7" opacity="0.85"/>
      <polygon points="0,18 -15.6,-9 15.6,-9" fill="none" stroke="#ffe6a8" stroke-width="0.7" opacity="0.85"/>
      <circle r="3" fill="#fff2c8"/>
    </g>

    <g id="core">
      <circle r="46" fill="none" stroke="#ffce6e" stroke-width="0.8" opacity="0.85"/>
      <circle r="34" fill="none" stroke="#ffce6e" stroke-width="0.6" opacity="0.7"/>
      <polygon points="0,-46 39.8,23 -39.8,23" fill="none" stroke="#ffd98a" stroke-width="0.8"/>
      <polygon points="0,46 -39.8,-23 39.8,-23" fill="none" stroke="#ffd98a" stroke-width="0.8"/>
      <polygon points="0,-34 29.4,17 -29.4,17" fill="none" stroke="#ffe6a8" stroke-width="0.6"/>
      <polygon points="0,34 -29.4,-17 29.4,-17" fill="none" stroke="#ffe6a8" stroke-width="0.6"/>
      <line x1="-46" y1="0" x2="46" y2="0" stroke="#ffd98a" stroke-width="0.5"/>
      <line x1="0" y1="-46" x2="0" y2="46" stroke="#ffd98a" stroke-width="0.5"/>
    </g>

    <g id="squareFrame">
      <rect x="-180" y="-180" width="360" height="360" fill="none" stroke="#ff8a1a" stroke-width="1.4" opacity="0.9"/>
      <rect x="-172" y="-172" width="344" height="344" fill="none" stroke="#ffb347" stroke-width="0.5" opacity="0.6"/>
      <g stroke="#ffd27a" stroke-width="0.6" opacity="0.8">
        <line x1="-180" y1="-160" x2="-160" y2="-180"/>
        <line x1="180" y1="-160" x2="160" y2="-180"/>
        <line x1="-180" y1="160" x2="-160" y2="180"/>
        <line x1="180" y1="160" x2="160" y2="180"/>
      </g>
    </g>

    <g id="outerRing">
      <circle r="200" fill="none" stroke="#ff7a1a" stroke-width="1" opacity="0.85" stroke-dasharray="6 8"/>
      <circle r="190" fill="none" stroke="#ffb347" stroke-width="0.6" opacity="0.7"/>
      <circle r="178" fill="none" stroke="#ffd27a" stroke-width="0.4" opacity="0.5" stroke-dasharray="2 4"/>
    </g>

    <g id="spark">
      <circle r="1.4" fill="#ffe6a8"/>
    </g>
  </defs>

  <!-- Master group: rendered fully visible from t=0 because this SVG is rasterized
       to a static texture for the 3D scene (SMIL doesn't tick once decoded). The
       intro/loop animation is provided by the DOM overlay (MysticalOverlay). -->
  <g id="all" opacity="1" transform="scale(1)">

    <circle r="220" fill="url(#haze)">
      <animate attributeName="r" values="180;230;210;230;180" dur="4s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.7;1;0.85;1;0.7" dur="4s" repeatCount="indefinite"/>
    </circle>

    <g filter="url(#glow)">
      <use href="#squareFrame">
        <animateTransform attributeName="transform" type="rotate" from="45" to="-315" dur="20s" repeatCount="indefinite"/>
      </use>
      <use href="#squareFrame" opacity="0.5">
        <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="28s" repeatCount="indefinite"/>
      </use>
    </g>

    <g filter="url(#glow)">
      <use href="#outerRing">
        <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="22s" repeatCount="indefinite"/>
      </use>
    </g>

    <g filter="url(#glow)">
      <g>
        <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="18s" repeatCount="indefinite"/>
        <use href="#runeCircle" x="0" y="-150"/>
        <use href="#runeCircle" x="106" y="-106"/>
        <use href="#runeCircle" x="150" y="0"/>
        <use href="#runeCircle" x="106" y="106"/>
        <use href="#runeCircle" x="0" y="150"/>
        <use href="#runeCircle" x="-106" y="106"/>
        <use href="#runeCircle" x="-150" y="0"/>
        <use href="#runeCircle" x="-106" y="-106"/>
      </g>
    </g>

    <g filter="url(#glow)">
      <use href="#core">
        <animateTransform attributeName="transform" type="rotate" from="360" to="0" dur="12s" repeatCount="indefinite"/>
      </use>
      <use href="#core" opacity="0.55">
        <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="16s" repeatCount="indefinite"/>
      </use>
    </g>

    <circle r="28" fill="url(#emberCore)" filter="url(#softGlow)">
      <animate attributeName="r" values="22;34;26;32;22" dur="2.4s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.85;1;0.9;1;0.85" dur="2.4s" repeatCount="indefinite"/>
    </circle>
    <circle r="6" fill="#fff6c8">
      <animate attributeName="r" values="4;7;5;7;4" dur="1.6s" repeatCount="indefinite"/>
    </circle>

    <g filter="url(#glow)">
      <g>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; 180,-60; 220,-80" dur="2.8s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="2.8s" repeatCount="indefinite"/>
        </use>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; -150,90; -210,140" dur="3.2s" begin="0.4s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="3.2s" begin="0.4s" repeatCount="indefinite"/>
        </use>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; 60,-200; 90,-240" dur="3s" begin="0.9s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="3s" begin="0.9s" repeatCount="indefinite"/>
        </use>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; -80,180; -110,230" dur="2.6s" begin="1.3s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="2.6s" begin="1.3s" repeatCount="indefinite"/>
        </use>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; 200,40; 250,55" dur="3.4s" begin="1.7s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="3.4s" begin="1.7s" repeatCount="indefinite"/>
        </use>
        <use href="#spark">
          <animateTransform attributeName="transform" type="translate" values="0,0; -200,-50; -250,-70" dur="3.1s" begin="2.1s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0;1;0" dur="3.1s" begin="2.1s" repeatCount="indefinite"/>
        </use>
      </g>
    </g>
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
 * is running. The 3D garment shows the static rasterized sigil texture; this
 * DOM overlay provides the actual living animation (intro scale-in, looping
 * rotation + pulse) and animates out when generation completes.
 */
export function MysticalOverlay({ active }: { active: boolean }) {
  return (
    <>
      {active && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden">
          <div
            className="relative flex items-center justify-center"
            style={{
              animation: "mysticalIntro 0.7s cubic-bezier(0.22, 1, 0.36, 1) both",
            }}
          >
            <div
              className="absolute h-64 w-64 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, hsl(22 95% 55% / 0.35) 0%, hsl(22 95% 55% / 0) 70%)",
                animation: "mysticalPulse 2.4s ease-in-out infinite",
              }}
            />
            <div
              className="h-56 w-56"
              style={{
                backgroundImage: `url("${buildMysticalSvg()}")`,
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                animation: "mysticalSpin 18s linear infinite",
              }}
            />
          </div>
          <div className="absolute bottom-4 px-3 py-1 rounded-full bg-background/60 backdrop-blur border border-jinn-ember/40 text-[10px] uppercase tracking-[0.3em] text-foreground/80 font-display">
            Conjuring…
          </div>
        </div>
      )}
      <style>{`
        @keyframes mysticalIntro {
          0% { opacity: 0; transform: scale(0.4) rotate(-30deg); }
          70% { opacity: 1; transform: scale(1.08) rotate(5deg); }
          100% { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes mysticalSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes mysticalPulse {
          0%, 100% { transform: scale(0.9); opacity: 0.6; }
          50% { transform: scale(1.1); opacity: 1; }
        }
      `}</style>
    </>
  );
}
