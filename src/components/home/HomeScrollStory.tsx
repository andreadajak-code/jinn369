import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Image as ImageIcon, Wand2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { refCropStyle } from '@/lib/refCrop';
import {
  HeroModel,
  HERO_PRODUCTS,
  type ProductDef,
  type ShowcaseItem,
  type ProductId,
} from '@/components/3d/Hero3DCarousel';
import {
  SpinningProduct,
  ScrollContext,
  SHOWCASE_PRODUCTS,
} from '@/components/HomeProductsShowcase';

/* ------------------------------------------------------------------ */
/*  Story script                                                       */
/* ------------------------------------------------------------------ */

type Mode = 'text' | 'reference';

interface Beat {
  product: ProductId;
  mode: Mode;
  headline: string;
  color: string;
}

const BEATS: Beat[] = [
  { product: 'tshirt', mode: 'text',      headline: 'Type a wish.',          color: '#7c3aed' },
  { product: 'cap',    mode: 'reference', headline: 'Or drop a reference.',  color: '#231f20' },
  { product: 'hoodie', mode: 'text',      headline: 'Any style, any vibe.',  color: '#1a1a2e' },
  { product: 'bottle', mode: 'reference', headline: 'Mix words and images.', color: '#ffffff' },
];

/* ------------------------------------------------------------------ */
/*  Timeline (progress 0..1 of one loop)                               */
/* ------------------------------------------------------------------ */

const BEAT_SPAN = 0.16;
const CONVERGE_START = BEAT_SPAN * BEATS.length; // 0.64
const CONVERGE_END = CONVERGE_START + 0.22;      // 0.86 — formation flies in
const FINAL_END = 0.92;                          // hold the converged shot
const OUTRO_END = 0.985;                         // formation collapses away
// 0.985 -> 1.0: an empty breath, so the restart never reads as a bounce-back

const LOOP_DURATION = 30; // seconds per loop
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ */
/*  Easing                                                             */
/* ------------------------------------------------------------------ */

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t: number) => t * t * t;
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/* ------------------------------------------------------------------ */
/*  Camera rig — lerps z between product (10) and converge (12)        */
/* ------------------------------------------------------------------ */

const CameraRig = ({ targetZRef }: { targetZRef: React.MutableRefObject<number> }) => {
  const { camera } = useThree();
  useFrame((_, delta) => {
    const target = targetZRef.current;
    camera.position.z += (target - camera.position.z) * Math.min(1, delta * 4);
    camera.updateProjectionMatrix();
  });
  return null;
};

/* ------------------------------------------------------------------ */
/*  Inner R3F scene                                                    */
/* ------------------------------------------------------------------ */

type Phase = 'product' | 'converge' | 'empty';

interface SceneState {
  phase: Phase;
  beatIdx: number;
  convergeProgress: number;
}

interface TransitionOffset {
  x: number;
  y: number;
  spin: number;
  scale: number;
}

const TransitionGroup = ({
  offsetRef,
  children,
}: {
  offsetRef: React.MutableRefObject<TransitionOffset>;
  children: React.ReactNode;
}) => {
  const ref = useRef<any>(null);
  useFrame(() => {
    if (!ref.current) return;
    const o = offsetRef.current;
    ref.current.position.x = o.x;
    ref.current.position.y = o.y;
    ref.current.rotation.y = o.spin;
    ref.current.scale.setScalar(Math.max(0.0001, o.scale));
  });
  return <group ref={ref}>{children}</group>;
};

// Per-beat enter/exit directions as unit vectors. Spin sign alternates for variety.
const BEAT_TRAJECTORIES: {
  enter: { x: number; y: number; spin: number };
  exit: { x: number; y: number; spin: number };
}[] = [
  { enter: { x: 1, y: 0, spin: -1 }, exit: { x: -1, y: 0, spin: 1 } },  // tshirt: right → left
  { enter: { x: 0, y: 1, spin: 1 }, exit: { x: 0, y: -1, spin: -1 } },  // cap:    top   → bottom
  { enter: { x: -1, y: 0, spin: 1 }, exit: { x: 1, y: 0, spin: -1 } },  // hoodie: left  → right
  { enter: { x: 0, y: -1, spin: -1 }, exit: { x: 0, y: 1, spin: 1 } },  // bottle: bottom→ top
];

// Real model extents (X width, Y height measured from the base) — same numbers
// used by the finale, so both stages fit the frame the same way.
const PRODUCT_SIZES: Record<ProductId, [number, number]> = {
  bottle: [0.077, 0.281],
  tshirt: [0.603, 0.727],
  hoodie: [0.640, 1.037],
  cap: [1.756, 1.708],
};

// Places and scales the beat product so it never hides behind the caption block
// and never spills past the frame — on any screen.
const FitFrame = ({ product, children }: { product: ProductDef; children: React.ReactNode }) => {
  const { camera, size } = useThree();
  const ref = useRef<any>(null);
  const [sx, sy] = PRODUCT_SIZES[product.id];

  useFrame(() => {
    if (!ref.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * Math.tan(((cam.fov ?? 35) * Math.PI) / 360) * Math.max(0.1, cam.position.z);
    const visW = visH * (size.width / Math.max(1, size.height));

    const captionZone = visH * 0.32;  // headline + wish card + CTA live here
    const topPad = visH * 0.06;
    const usableH = Math.max(0.4, visH - captionZone - topPad);

    const h = sy * product.scale;
    const w = sx * product.scale;
    const fit = Math.min(1, usableH / Math.max(0.001, h), (0.9 * visW) / Math.max(0.001, w));

    const baseY = -visH / 2 + captionZone * 0.92;
    ref.current.position.y = Math.min(baseY, visH / 2 - h * fit - topPad * 0.5);
    ref.current.scale.setScalar(Math.max(0.05, fit));
  });

  return <group ref={ref}>{children}</group>;
};

const StoryScene = ({
  state,
  design,
  rotationRef,
  cameraZRef,
  offsetRef,
  convergeScaleRef,
}: {
  state: SceneState;
  design: ShowcaseItem | null;
  rotationRef: React.MutableRefObject<number> & { xTilt?: number };
  cameraZRef: React.MutableRefObject<number>;
  offsetRef: React.MutableRefObject<TransitionOffset>;
  convergeScaleRef: React.MutableRefObject<number>;
}) => {
  const beat = BEATS[Math.min(state.beatIdx, BEATS.length - 1)];
  const product = HERO_PRODUCTS.find((p) => p.id === beat.product)!;

  return (
    <>
      <CameraRig targetZRef={cameraZRef} />
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.7} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.4} />
      <Environment preset="city" />

      {state.phase === 'product' && (
        <TransitionGroup offsetRef={offsetRef}>
          <FitFrame product={product}>
            <Suspense fallback={null}>
              <HeroModel
                key={`${beat.product}-${state.beatIdx}`}
                product={product}
                color={beat.color}
                designUrl={design?.image_url ?? null}
                transitionProgress={0}
                rotationRef={rotationRef}
              />
            </Suspense>
          </FitFrame>
        </TransitionGroup>
      )}

      {state.phase === 'converge' && (
        <ScrollContext.Provider value={{ progress: state.convergeProgress }}>
          <ConvergeGroup scaleRef={convergeScaleRef} />
        </ScrollContext.Provider>
      )}
    </>
  );
};

const ConvergeGroup = ({ scaleRef }: { scaleRef: React.MutableRefObject<number> }) => {
  const { viewport, camera, size } = useThree();
  const isMobile = viewport.width < 8;
  const baseY = isMobile ? 0 : -0.5;
  const ref = useRef<any>(null);

  // Bounding box of the whole formation, from the real model extents.
  const { bboxW, cx, minY, maxY } = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of SHOWCASE_PRODUCTS) {
      const s = isMobile ? p.mobileScale : p.scale;
      const x = isMobile ? p.mobileXPos : p.xPos;
      const y = isMobile ? p.mobileYOffset : p.yOffset;
      minX = Math.min(minX, x - (p.size[0] * s) / 2);
      maxX = Math.max(maxX, x + (p.size[0] * s) / 2);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + p.size[1] * s);
    }
    return { bboxW: maxX - minX, cx: (minX + maxX) / 2, minY, maxY };
  }, [isMobile]);

  // Auto-fit: shrink the formation until every product sits fully inside the frame.
  useFrame(() => {
    if (!ref.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * Math.tan(((cam.fov ?? 35) * Math.PI) / 360) * Math.max(0.1, cam.position.z);
    const visW = visH * (size.width / Math.max(1, size.height));
    const half = (visH / 2) * 0.92;

    const widthFit = (0.88 * visW) / Math.max(0.001, bboxW);
    const topFit = maxY > 0 ? (half - baseY) / maxY : Infinity;
    const bottomFit = minY < 0 ? (half + baseY) / -minY : Infinity;
    const fit = Math.max(0.05, Math.min(1, widthFit, topFit, bottomFit));

    ref.current.scale.setScalar(Math.max(0.0001, fit * Math.max(0, scaleRef.current)));
  });

  return (
    <group ref={ref} position={[0, baseY, 0]}>
      <group position={[-cx, 0, 0]}>
        <Suspense fallback={null}>
          {SHOWCASE_PRODUCTS.map((p) => (
            <SpinningProduct key={p.id} product={p} isMobile={isMobile} />
          ))}
        </Suspense>
      </group>
    </group>
  );
};

/* ------------------------------------------------------------------ */
/*  Caption / prompt overlay                                           */
/* ------------------------------------------------------------------ */

const PromptCard = ({
  headline,
  refUrl,
  refCrop,
  showRef,
  showCard,
  typedRef,
}: {
  headline: string;
  refUrl: string | null;
  refCrop?: unknown;
  showRef: boolean;
  showCard: boolean;
  typedRef: React.MutableRefObject<HTMLSpanElement | null>;
}) => {
  return (
    <div className="pointer-events-none flex w-full max-w-[34rem] flex-col items-center gap-3 sm:gap-4">
      {/* Headline */}
      <motion.div
        key={headline}
        initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="text-center"
      >
        <h2 className="font-display text-[clamp(1.35rem,5.2vw,2.6rem)] font-medium leading-tight tracking-tight drop-shadow-[0_0_22px_hsl(var(--primary)/0.35)]">
          {headline}
        </h2>
      </motion.div>

      {/* Reference + wish */}
      <div className="flex w-full items-stretch justify-center gap-2.5 sm:gap-4">
        <AnimatePresence>
          {showRef && refUrl && (
            <motion.div
              key={refUrl}
              initial={{ opacity: 0, scale: 0.72, rotate: -7, y: 10 }}
              animate={{ opacity: 1, scale: 1, rotate: -2, y: 0 }}
              exit={{ opacity: 0, scale: 0.82, rotate: 5, y: 6 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0 self-center"
            >
              <div className="relative rounded-[1.05rem] bg-gradient-to-br from-primary/75 via-accent/45 to-transparent p-[1.5px] shadow-[0_0_34px_hsl(var(--primary)/0.38)]">
                <div className="relative h-[clamp(3.3rem,11vw,6rem)] w-[clamp(3.3rem,11vw,6rem)] overflow-hidden rounded-[0.95rem] bg-card/85 backdrop-blur-md">
                  <img
                    src={refUrl}
                    alt="Reference"
                    className="h-full w-full object-cover"
                    style={refCropStyle(refCrop)}
                    loading="lazy"
                  />
                  {/* glass sheen */}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/12 to-white/25" />
                  <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10" />
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1 text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                <ImageIcon className="h-2.5 w-2.5" /> ref
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Wish card — fades in as the typing starts, so it never shows empty */}
        <motion.div
          className="min-w-0 max-w-[30rem] flex-1 self-center"
          animate={{ opacity: showCard ? 1 : 0, y: showCard ? 0 : 10 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="rounded-2xl bg-gradient-to-r from-primary/45 via-accent/25 to-transparent p-px">
            <div className="rounded-[calc(1rem-1px)] border border-border/25 bg-card/70 px-3.5 py-3 shadow-[0_14px_44px_hsl(var(--background)/0.72)] backdrop-blur-xl sm:px-5 sm:py-4">
              <p className="line-clamp-2 text-[clamp(0.85rem,3.1vw,1.12rem)] italic leading-snug text-foreground/90">
                <span className="mr-2 inline-flex -translate-y-px items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 align-middle font-display text-[9px] uppercase not-italic tracking-[0.2em] text-primary/90 sm:text-[10px]">
                  <span className="h-1 w-1 rounded-full bg-accent shadow-[0_0_7px_hsl(var(--accent)/0.95)]" />
                  Wish
                </span>
                &ldquo;
                <span ref={typedRef} />
                <span className="ml-px inline-block h-[1em] w-[2px] translate-y-[0.14em] animate-pulse bg-accent align-middle" />
                &rdquo;
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

const BeatDots = ({ active }: { active: number }) => (
  <div className="flex items-center justify-center gap-1.5">
    {BEATS.map((_, i) => (
      <motion.span
        key={i}
        animate={{
          width: i === active ? 22 : 6,
          opacity: i === active ? 1 : 0.35,
        }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={
          i === active
            ? 'h-1.5 rounded-full bg-accent shadow-[0_0_10px_hsl(var(--accent)/0.8)]'
            : 'h-1.5 rounded-full bg-primary/60'
        }
      />
    ))}
  </div>
);

/* ------------------------------------------------------------------ */
/*  Main autoplay story                                                */
/* ------------------------------------------------------------------ */

const HomeScrollStory = () => {
  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  const [sceneState, setSceneState] = useState<SceneState>({
    phase: 'product',
    beatIdx: 0,
    convergeProgress: 0,
  });
  const [caption, setCaption] = useState<'beat' | 'converge' | 'final' | 'none'>('beat');
  const [typedStarted, setTypedStarted] = useState(false);
  const typedStartedRef = useRef(false);

  const cameraZRef = useRef(10);
  const rotationRef = useRef(0) as React.MutableRefObject<number> & { xTilt?: number };
  const offsetRef = useRef<TransitionOffset>({ x: 0, y: 0, spin: 0, scale: 1 });
  const convergeScaleRef = useRef(1);
  const typedRef = useRef<HTMLSpanElement | null>(null);

  // pointer tilt
  useEffect(() => {
    const handler = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      rotationRef.current = nx * 0.2;
      (rotationRef as any).xTilt = ny * 0.12;
    };
    window.addEventListener('pointermove', handler, { passive: true });
    return () => window.removeEventListener('pointermove', handler);
  }, []);

  // fetch designs
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc('get_hero_showcase');
      if (cancelled || error || !data) return;
      setDesigns(data as ShowcaseItem[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Pick designs for each beat
  const beatDesigns = useMemo(() => {
    const textOnly = designs.filter((d) => (d.reference_count ?? 0) === 0);
    const withRef = designs.filter(
      (d) => (d.reference_count ?? 0) > 0 && (d.reference_image_urls?.[0] || d.original_image_url)
    );
    const pick = (pool: ShowcaseItem[], i: number, fallback: ShowcaseItem[]) =>
      pool[i] ?? pool[0] ?? fallback[i] ?? fallback[0] ?? null;
    return BEATS.map((b, i) => {
      const localIdx = Math.floor(i / 2); // 0,0,1,1
      return b.mode === 'text'
        ? pick(textOnly, localIdx, designs)
        : pick(withRef, localIdx, designs);
    });
  }, [designs]);

  const beatDesignsRef = useRef(beatDesigns);
  beatDesignsRef.current = beatDesigns;

  // Autoplay loop driving the timeline.
  // Everything continuous lives in refs; React state only changes on real transitions.
  useEffect(() => {
    // Always autoplay — phones with "Reduce motion" on previously froze here.
    let raf = 0;
    let start = performance.now();
    let visible = true;
    const progressRef = { current: 0 };

    // last written values, so we only re-render when something actually changes
    let lastPhase: Phase = 'product';
    let lastBeat = -1;
    let lastCaption: typeof caption = 'beat';
    let lastConvergeProgress = -1;

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start = performance.now() - progressRef.current * LOOP_DURATION * 1000;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const ENTER_END = 0.26;
    const EXIT_START = 0.74;

    const apply = (p: number) => {
      const narrow = window.innerWidth < 640;
      const OFF_X = narrow ? 9 : 14;
      const OFF_Y = narrow ? 8 : 10;

      /* ---------------- beats ---------------- */
      if (p < CONVERGE_START) {
        const beatIdx = Math.max(0, Math.min(BEATS.length - 1, Math.floor(p / BEAT_SPAN)));
        const local = (p - beatIdx * BEAT_SPAN) / BEAT_SPAN;
        const traj = BEAT_TRAJECTORIES[beatIdx];
        const isLast = beatIdx === BEATS.length - 1;

        let x = 0;
        let y = 0;
        let spin = 0;
        let scale = 1;

        if (local < ENTER_END) {
          const t = local / ENTER_END;
          const e = easeOutCubic(t);
          x = OFF_X * traj.enter.x * (1 - e);
          y = OFF_Y * traj.enter.y * (1 - e);
          spin = traj.enter.spin * TAU * (1 - e);
          scale = 0.78 + 0.22 * easeOutBack(t);
        } else if (local > EXIT_START) {
          const t = (local - EXIT_START) / (1 - EXIT_START);
          const e = easeInCubic(t);
          if (isLast) {
            // The final beat never slides off an edge — it collapses into the
            // formation that follows, so it can't pop back into view.
            x = 0;
            y = -0.45 * e;
            spin = traj.exit.spin * 0.55 * e;
            scale = 1 - 0.97 * e;
          } else {
            x = OFF_X * traj.exit.x * e;
            y = OFF_Y * traj.exit.y * e;
            spin = traj.exit.spin * TAU * e;
            scale = 1 - 0.14 * e;
          }
        } else {
          // settled: a slow breathing drift so the product never sits dead still
          const ht = (local - ENTER_END) / (EXIT_START - ENTER_END);
          spin = Math.sin(ht * Math.PI * 2) * 0.085;
          y = Math.sin(ht * Math.PI) * 0.14;
          scale = 1;
        }

        offsetRef.current.x = x;
        offsetRef.current.y = y;
        offsetRef.current.spin = spin;
        offsetRef.current.scale = scale;
        convergeScaleRef.current = 1;
        cameraZRef.current = 10;

        // typing, written straight to the DOM — no re-render per character
        const promptText = beatDesignsRef.current[beatIdx]?.prompt || 'A wish made manifest';
        const typeWindow = clamp01((local - ENTER_END) / 0.36);
        const n = Math.floor(typeWindow * promptText.length);
        if (typedRef.current) typedRef.current.textContent = promptText.slice(0, n);

        // reveal the wish card only once there is something in it
        const started = n > 0;
        if (started !== typedStartedRef.current) {
          typedStartedRef.current = started;
          setTypedStarted(started);
        }

        if (lastPhase !== 'product' || lastBeat !== beatIdx) {
          lastPhase = 'product';
          lastBeat = beatIdx;
          setSceneState({ phase: 'product', beatIdx, convergeProgress: 0 });
        }
        if (lastCaption !== 'beat') {
          lastCaption = 'beat';
          setCaption('beat');
        }
        return;
      }

      /* ---------------- convergence ---------------- */
      if (p < CONVERGE_END) {
        const cp = (p - CONVERGE_START) / (CONVERGE_END - CONVERGE_START);
        cameraZRef.current = 12;
        offsetRef.current = { x: 0, y: 0, spin: 0, scale: 0.0001 };
        convergeScaleRef.current = 1;
        if (typedRef.current) typedRef.current.textContent = '';

        if (lastPhase !== 'converge') {
          lastPhase = 'converge';
          lastBeat = BEATS.length - 1;
        }
        const rounded = Math.round(cp * 100) / 100;
        if (lastConvergeProgress !== rounded) {
          lastConvergeProgress = rounded;
          setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, convergeProgress: rounded });
        }
        if (lastCaption !== 'converge') {
          lastCaption = 'converge';
          setCaption('converge');
        }
        return;
      }

      /* ---------------- converged hold ---------------- */
      if (p < FINAL_END) {
        cameraZRef.current = 12;
        offsetRef.current = { x: 0, y: 0, spin: 0, scale: 0.0001 };
        convergeScaleRef.current = 1;
        if (lastConvergeProgress !== 1) {
          lastConvergeProgress = 1;
          setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, convergeProgress: 1 });
        }
        if (lastCaption !== 'final') {
          lastCaption = 'final';
          setCaption('final');
        }
        return;
      }

      /* ---------------- outro: the formation collapses ---------------- */
      if (p < OUTRO_END) {
        const t = (p - FINAL_END) / (OUTRO_END - FINAL_END);
        const e = easeInCubic(t);
        cameraZRef.current = 12;
        offsetRef.current = { x: 0, y: 0, spin: 0, scale: 0.0001 };
        convergeScaleRef.current = 1 - 0.995 * e;
        if (lastCaption !== 'none') {
          lastCaption = 'none';
          setCaption('none');
        }
        return;
      }

      /* ---------------- empty breath before the loop restarts ---------------- */
      offsetRef.current = { x: 0, y: 0, spin: 0, scale: 0.0001 };
      convergeScaleRef.current = 0.0001;
      cameraZRef.current = 10;
      if (lastPhase !== 'empty') {
        lastPhase = 'empty';
        setSceneState({ phase: 'empty', beatIdx: BEATS.length - 1, convergeProgress: 0 });
      }
      if (lastCaption !== 'none') {
        lastCaption = 'none';
        setCaption('none');
      }
    };

    const tick = (now: number) => {
      if (visible) {
        const raw = ((now - start) / 1000) % LOOP_DURATION;
        const elapsed = Number.isFinite(raw) ? (raw + LOOP_DURATION) % LOOP_DURATION : 0;
        const p = elapsed / LOOP_DURATION;
        progressRef.current = p;
        try { apply(p); } catch (err) { console.error('home animation frame failed', err); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const currentDesign = sceneState.phase === 'product' ? beatDesigns[sceneState.beatIdx] : null;
  const currentBeat = BEATS[sceneState.beatIdx];
  const refUrl = currentDesign?.reference_image_urls?.[0] || currentDesign?.original_image_url || null;

  return (
    <section className="relative h-[100svh] w-full overflow-hidden">
      {/* 3D Canvas */}
      <div className="absolute inset-0 pointer-events-none">
        <Canvas
          camera={{ position: [0, 0, 10], fov: 35 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true }}
          style={{ background: 'transparent' }}
        >
          <Suspense fallback={null}>
            <StoryScene
              state={sceneState}
              design={currentDesign}
              rotationRef={rotationRef}
              cameraZRef={cameraZRef}
              offsetRef={offsetRef}
              convergeScaleRef={convergeScaleRef}
            />
          </Suspense>
        </Canvas>
      </div>

      {/* readability vignette under the caption stack */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-background/95 via-background/55 to-transparent" />

      {/* Caption stack + permanent CTA */}
      <div className="absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-3 px-4 sm:bottom-8 sm:gap-4">
        <div className="flex min-h-[9.5rem] w-full items-end justify-center sm:min-h-[11.5rem]">
          <AnimatePresence mode="wait">
            {caption === 'beat' && (
              <motion.div
                key={`beat-${sceneState.beatIdx}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-full flex-col items-center gap-3"
              >
                <PromptCard
                  headline={currentBeat.headline}
                  refUrl={refUrl}
                  refCrop={(currentDesign as any)?.ref_crop}
                  showRef={currentBeat.mode === 'reference'}
                  showCard={typedStarted}
                  typedRef={typedRef}
                />
                <BeatDots active={sceneState.beatIdx} />
              </motion.div>
            )}

            {caption === 'converge' && (
              <motion.div
                key="converge"
                initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, filter: 'blur(4px)' }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="text-center"
              >
                <h2 className="font-display text-[clamp(1.6rem,6.4vw,3.4rem)] font-medium tracking-tight drop-shadow-[0_0_26px_hsl(var(--primary)/0.4)]">
                  Your wish, our command.
                </h2>
              </motion.div>
            )}

            {caption === 'final' && (
              <motion.div
                key="final"
                initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, filter: 'blur(4px)' }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="text-center"
              >
                <p className="font-display text-[clamp(1.25rem,5vw,2.6rem)] font-medium tracking-tight text-foreground/90 drop-shadow-[0_0_22px_hsl(var(--primary)/0.3)]">
                  Select a product and manifest your creativity.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Link
          to="/shop"
          className="btn-primary inline-flex items-center justify-center gap-2 relative z-30"
        >
          <Wand2 className="w-4 h-4" /> Start Creating
        </Link>
      </div>
    </section>
  );
};

export default HomeScrollStory;
