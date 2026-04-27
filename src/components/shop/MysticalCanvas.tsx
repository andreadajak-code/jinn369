import { useEffect, useRef, useState } from "react";

/**
 * Hidden offscreen canvas that draws the animated mystical sigil and emits
 * dataURL frames via `onFrame`. Designed to feed the same projection path as
 * the real DesignCanvas so the loader appears *fixed inside the print area*
 * on the 3D model (not drifting across UVs).
 *
 * Behaviour update:
 * - The previous outer DASHED ring (which span around the sigil) has been
 *   replaced with a STATIC outer ring + a progress arc that fills toward
 *   95% over the estimated wait time, then snaps to 100% on completion.
 * - When `active` flips to false (generation finished or aborted), we run a
 *   short outro: fill to 100%, fade the whole sigil out, then stop emitting.
 * - The progress ring sits slightly outside the inner square frame so it
 *   never overlaps the existing geometry.
 */
interface Props {
  active: boolean;
  size?: number;
  /** Estimated time to generate in seconds. Used to drive the progress arc. */
  etaSeconds?: number | null;
  onFrame: (dataUrl: string | null) => void;
}

const TWO_PI = Math.PI * 2;
const OUTRO_MS = 600;

function drawSigil(
  ctx: CanvasRenderingContext2D,
  size: number,
  t: number,
  intro: number,
  progress: number,
  alpha: number,
) {
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  const eased = 1 - Math.pow(1 - intro, 3);
  ctx.save();
  ctx.translate(cx, cy);
  // Overall sigil scale (0.75 = 25% smaller than before)
  const baseScale = 0.75;
  const introScale = (0.6 + 0.4 * eased) * baseScale;
  ctx.scale(introScale, introScale);
  ctx.globalAlpha = eased * alpha;

  // Soft haze
  const hazePulse = 1 + Math.sin(t * 1.6) * 0.08;
  const hazeR = size * 0.42 * hazePulse;
  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, hazeR);
  haze.addColorStop(0, "rgba(255, 138, 26, 0.35)");
  haze.addColorStop(1, "rgba(255, 85, 0, 0)");
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(0, 0, hazeR, 0, TWO_PI);
  ctx.fill();

  // Progress ring — sits OUTSIDE the inner geometry so it never overlaps the
  // square frames (which extend to ~0.36 * size). Static (no rotation).
  const ringR = size * 0.44;
  // Track
  ctx.strokeStyle = "rgba(255, 122, 26, 0.25)";
  ctx.lineWidth = size * 0.008;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, TWO_PI);
  ctx.stroke();
  // Progress arc (starts at 12 o'clock, sweeps clockwise)
  const p = Math.max(0, Math.min(1, progress));
  if (p > 0.001) {
    ctx.strokeStyle = "rgba(255, 179, 71, 0.95)";
    ctx.lineWidth = size * 0.01;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + TWO_PI * p);
    ctx.stroke();
    ctx.lineCap = "butt";
    // Subtle leading ember at the arc head
    const headA = -Math.PI / 2 + TWO_PI * p;
    const hx = Math.cos(headA) * ringR;
    const hy = Math.sin(headA) * ringR;
    const headR = size * 0.012;
    const headGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, headR);
    headGrad.addColorStop(0, "rgba(255, 246, 200, 1)");
    headGrad.addColorStop(1, "rgba(255, 179, 71, 0)");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(hx, hy, headR, 0, TWO_PI);
    ctx.fill();
  }

  const baseR = size * 0.38;

  // Inner thin guide ring (kept; no rotation needed)
  ctx.strokeStyle = "rgba(255, 179, 71, 0.5)";
  ctx.lineWidth = size * 0.0025;
  ctx.beginPath();
  ctx.arc(0, 0, baseR * 0.95, 0, TWO_PI);
  ctx.stroke();

  // Square frames (counter-rotating)
  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate(i === 0 ? t * 0.22 + Math.PI / 4 : -t * 0.16);
    ctx.strokeStyle = i === 0 ? "rgba(255, 138, 26, 0.9)" : "rgba(255, 179, 71, 0.5)";
    ctx.lineWidth = i === 0 ? size * 0.0055 : size * 0.0025;
    const s = size * 0.36;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }

  // Rune circles ring (rotating)
  ctx.save();
  ctx.rotate(t * 0.34);
  const runeRadius = size * 0.30;
  const runeSize = size * 0.045;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TWO_PI;
    const x = Math.cos(a) * runeRadius;
    const y = Math.sin(a) * runeRadius;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(255, 179, 71, 0.95)";
    ctx.lineWidth = size * 0.002;
    ctx.beginPath();
    ctx.arc(0, 0, runeSize, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, runeSize * 0.7, 0, TWO_PI);
    ctx.strokeStyle = "rgba(255, 210, 122, 0.8)";
    ctx.stroke();
    // Triangle inside
    ctx.beginPath();
    ctx.moveTo(0, -runeSize * 0.8);
    ctx.lineTo(runeSize * 0.7, runeSize * 0.4);
    ctx.lineTo(-runeSize * 0.7, runeSize * 0.4);
    ctx.closePath();
    ctx.strokeStyle = "rgba(255, 230, 168, 0.85)";
    ctx.stroke();
    ctx.fillStyle = "#fff2c8";
    ctx.beginPath();
    ctx.arc(0, 0, runeSize * 0.13, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Core (counter-rotating star)
  ctx.save();
  ctx.rotate(-t * 0.5);
  const coreR = size * 0.10;
  ctx.strokeStyle = "rgba(255, 206, 110, 0.85)";
  ctx.lineWidth = size * 0.003;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, TWO_PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, coreR * 0.72, 0, TWO_PI);
  ctx.stroke();
  // Star of David
  const drawTri = (flip: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -coreR * flip);
    ctx.lineTo(coreR * 0.866 * flip, coreR * 0.5 * flip);
    ctx.lineTo(-coreR * 0.866 * flip, coreR * 0.5 * flip);
    ctx.closePath();
    ctx.stroke();
  };
  ctx.strokeStyle = "rgba(255, 217, 138, 0.9)";
  drawTri(1);
  drawTri(-1);
  ctx.restore();

  // Pulsing ember center
  const emberPulse = 0.85 + Math.sin(t * 2.6) * 0.15;
  const emberR = size * 0.06 * emberPulse;
  const ember = ctx.createRadialGradient(0, 0, 0, 0, 0, emberR);
  ember.addColorStop(0, "rgba(255, 246, 200, 1)");
  ember.addColorStop(0.4, "rgba(255, 179, 71, 0.9)");
  ember.addColorStop(1, "rgba(255, 85, 0, 0)");
  ctx.fillStyle = ember;
  ctx.beginPath();
  ctx.arc(0, 0, emberR, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = "#fff6c8";
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.012 * (0.9 + Math.sin(t * 4) * 0.2), 0, TWO_PI);
  ctx.fill();

  ctx.restore();
}

export function MysticalCanvas({ active, size = 1024, etaSeconds, onFrame }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const lastEmitRef = useRef<number>(0);
  // Track outro independently of `active` so we can keep emitting frames for
  // a brief moment after generation completes (fill to 100% + fade out).
  const [phase, setPhase] = useState<"idle" | "running" | "outro">("idle");
  const outroStartRef = useRef<number>(0);
  const lastProgressRef = useRef<number>(0);

  // Drive phase from `active` prop.
  useEffect(() => {
    if (active) {
      setPhase("running");
    } else {
      setPhase((prev) => (prev === "running" ? "outro" : "idle"));
    }
  }, [active]);

  useEffect(() => {
    if (phase === "idle") {
      onFrame(null);
      return;
    }

    if (!canvasRef.current) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      canvasRef.current = c;
    }
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (phase === "running") {
      startRef.current = performance.now();
      lastEmitRef.current = 0;
      lastProgressRef.current = 0;
    } else if (phase === "outro") {
      outroStartRef.current = performance.now();
      lastEmitRef.current = 0;
    }

    const eta = Math.max(1, (etaSeconds ?? 30) + 5);

    const tick = (now: number) => {
      const elapsed = (now - startRef.current) / 1000;
      const intro = Math.min(1, elapsed / 0.7);

      let progress: number;
      let alpha = 1;

      if (phase === "running") {
        // Ease toward 95% over the ETA, never crossing it until completion.
        progress = Math.min(0.95, elapsed / eta * 0.95);
        lastProgressRef.current = progress;
      } else {
        // Outro: snap from current progress up to 1.0, then fade out.
        const outroT = Math.min(1, (now - outroStartRef.current) / OUTRO_MS);
        const fillT = Math.min(1, outroT * 2); // fill in first half
        const fadeT = Math.max(0, (outroT - 0.4) / 0.6); // fade in last 60%
        const start = lastProgressRef.current;
        progress = start + (1 - start) * fillT;
        alpha = 1 - fadeT;
        if (outroT >= 1) {
          // Done — clear texture and stop ticking.
          onFrame(null);
          setPhase("idle");
          return;
        }
      }

      drawSigil(ctx, size, elapsed, intro, progress, alpha);

      // Throttle dataURL extraction (expensive) to ~12fps
      if (now - lastEmitRef.current > 80) {
        lastEmitRef.current = now;
        try {
          onFrame(canvas.toDataURL("image/png"));
        } catch {
          /* ignore */
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, size, etaSeconds]);

  return null;
}
