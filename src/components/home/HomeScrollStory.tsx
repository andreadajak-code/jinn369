import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Sparkles, Image as ImageIcon, Wand2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  HeroModel,
  HERO_PRODUCTS,
  APPAREL_COLORS,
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
  { product: 'tshirt', mode: 'text',      headline: 'Type a wish.',           color: '#7c3aed' },
  { product: 'cap',    mode: 'reference', headline: 'Or drop a reference.',   color: '#231f20' },
  { product: 'hoodie', mode: 'text',      headline: 'Any style, any vibe.',   color: '#1a1a2e' },
  { product: 'bottle', mode: 'reference', headline: 'Mix words and images.',  color: '#ffffff' },
];

// scrollYProgress slice for each phase
// 4 product beats (0.16 each = 0.64) → converge (0.24) → settle/CTA (0.12)
const BEAT_SPAN = 0.16;
const CONVERGE_START = BEAT_SPAN * BEATS.length;       // 0.64
const CONVERGE_END   = CONVERGE_START + 0.24;          // 0.88
// settle: 0.88 → 1.0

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

interface SceneState {
  phase: 'product' | 'converge';
  beatIdx: number;
  stable: boolean;
  convergeProgress: number;
}

export interface TransitionOffset {
  x: number;
  y: number;
  spin: number;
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
    ref.current.position.x = offsetRef.current.x;
    ref.current.position.y = offsetRef.current.y;
    ref.current.rotation.y = offsetRef.current.spin;
  });
  return <group ref={ref}>{children}</group>;
};

// Per-beat enter/exit directions as unit vectors. Spin sign alternates for variety.
// dir.x in {-1,0,1}, dir.y in {-1,0,1}; magnitudes applied via OFF_X / OFF_Y.
const BEAT_TRAJECTORIES: { enter: { x: number; y: number; spin: number }; exit: { x: number; y: number; spin: number } }[] = [
  { enter: { x:  1, y:  0, spin: -1 }, exit: { x: -1, y:  0, spin:  1 } }, // tshirt: right → left
  { enter: { x:  0, y:  1, spin:  1 }, exit: { x:  0, y: -1, spin: -1 } }, // cap:    top   → bottom
  { enter: { x: -1, y:  0, spin:  1 }, exit: { x:  1, y:  0, spin: -1 } }, // hoodie: left  → right
  { enter: { x:  0, y: -1, spin: -1 }, exit: { x:  0, y:  1, spin:  1 } }, // bottle: bottom→ top
];

const StoryScene = ({
  state,
  design,
  rotationRef,
  cameraZRef,
  offsetRef,
}: {
  state: SceneState;
  design: ShowcaseItem | null;
  rotationRef: React.MutableRefObject<number> & { xTilt?: number };
  cameraZRef: React.MutableRefObject<number>;
  offsetRef: React.MutableRefObject<TransitionOffset>;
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
          <group position={[0, -1.8, 0]}>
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
          </group>
        </TransitionGroup>
      )}

      {state.phase === 'converge' && (
        <ScrollContext.Provider value={{ progress: state.convergeProgress }}>
          <ConvergeGroup />
        </ScrollContext.Provider>
      )}
    </>
  );
};

const ConvergeGroup = () => {
  const { viewport } = useThree();
  const isMobile = viewport.width < 8;
  return (
    <group position={[0, isMobile ? 0 : -0.5, 0]}>
      <Suspense fallback={null}>
        {SHOWCASE_PRODUCTS.map((p) => (
          <SpinningProduct key={p.id} product={p} isMobile={isMobile} />
        ))}
      </Suspense>
    </group>
  );
};

/* ------------------------------------------------------------------ */
/*  Caption / prompt overlay                                           */
/* ------------------------------------------------------------------ */

const PromptCard = ({
  headline,
  prompt,
  refUrl,
  showRef,
  typedChars,
}: {
  headline: string;
  prompt: string;
  refUrl: string | null;
  showRef: boolean;
  typedChars: number;
}) => {
  const typed = prompt.slice(0, typedChars);
  return (
    <div className="pointer-events-none flex flex-col items-center gap-3 max-w-[92vw] sm:max-w-xl mx-auto">
      <motion.div
        key={headline}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.5 }}
        className="text-center"
      >
        <h2 className="text-2xl sm:text-4xl md:text-5xl font-display tracking-tight">
          {headline}
        </h2>
      </motion.div>

      <div className="flex items-stretch gap-3 w-full justify-center">
        <AnimatePresence>
          {showRef && refUrl && (
            <motion.div
              key={refUrl}
              initial={{ opacity: 0, scale: 0.7, rotate: -8 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.8, rotate: 6 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0"
            >
              <div className="w-[5.2rem] h-[5.2rem] sm:w-[6.5rem] sm:h-[6.5rem] rounded-xl overflow-hidden border border-border/40 bg-card/60 backdrop-blur-md shadow-[0_0_24px_hsl(var(--primary)/0.3)]">
                <img src={refUrl} alt="Reference" className="w-full h-full object-cover" loading="lazy" />
              </div>
              <div className="flex items-center justify-center gap-1 mt-1 text-[9px] uppercase tracking-wider text-muted-foreground">
                <ImageIcon className="w-2.5 h-2.5" /> ref
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="glass-card rounded-2xl px-4 py-3 backdrop-blur-xl border border-border/40 shadow-[0_8px_32px_hsl(var(--background)/0.6)] flex-1 min-w-0 max-w-md">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="shrink-0 text-[10px] uppercase tracking-[0.18em] font-display text-accent">
              Wish:
            </span>
            <p className="text-[0.9rem] sm:text-[1.05rem] text-foreground/90 line-clamp-2 italic min-w-0">
              "{typed}
              <span className="opacity-60 animate-pulse">|</span>"
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Main scroll story                                                  */
/* ------------------------------------------------------------------ */

const HomeScrollStory = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ['start start', 'end end'] });

  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  const [sceneState, setSceneState] = useState<SceneState>({
    phase: 'product',
    beatIdx: 0,
    stable: true,
    convergeProgress: 0,
  });
  const [typedChars, setTypedChars] = useState(0);
  const [showFinal, setShowFinal] = useState(false);

  const cameraZRef = useRef(10);
  const rotationRef = useRef(0) as React.MutableRefObject<number> & { xTilt?: number };
  const offsetRef = useRef<TransitionOffset>({ x: 0, y: 0, spin: 0 });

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
    return () => { cancelled = true; };
  }, []);

  // Pick designs for each beat
  const beatDesigns = useMemo(() => {
    const textOnly = designs.filter((d) => (d.reference_count ?? 0) === 0);
    const withRef  = designs.filter((d) => (d.reference_count ?? 0) > 0 && (d.reference_image_urls?.[0] || d.original_image_url));
    const pick = (pool: ShowcaseItem[], i: number, fallback: ShowcaseItem[]) =>
      pool[i] ?? pool[0] ?? fallback[i] ?? fallback[0] ?? null;
    return BEATS.map((b, i) => {
      const localIdx = Math.floor(i / 2); // 0,0,1,1
      return b.mode === 'text'
        ? pick(textOnly, localIdx, designs)
        : pick(withRef, localIdx, designs);
    });
  }, [designs]);

  // Drive scene state from scroll
  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    if (p < CONVERGE_START) {
      const beatIdx = Math.min(BEATS.length - 1, Math.floor(p / BEAT_SPAN));
      const local = (p - beatIdx * BEAT_SPAN) / BEAT_SPAN; // 0..1 inside this beat

      // Slide/spin envelope:
      //   0.0 .. 0.22  → enter along beat.enter direction (spin in from -spinDir*2π)
      //   0.22 .. 0.78 → stable
      //   0.78 .. 1.0  → exit along beat.exit direction (spin out to +spinDir*2π)
      const ENTER_END = 0.22;
      const EXIT_START = 0.78;
      const OFF_X = 14;
      const OFF_Y = 10;
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
      const easeIn  = (t: number) => t * t * t;
      const traj = BEAT_TRAJECTORIES[beatIdx];

      let x = 0;
      let y = 0;
      let spin = 0;
      let stable = false;

      // First beat enters once on initial scroll; if user is at very top, show it parked.
      if (beatIdx === 0 && local < ENTER_END && p < 0.005) {
        x = 0; y = 0; spin = 0; stable = true;
      } else if (local < ENTER_END) {
        const t = local / ENTER_END;
        const e = easeOut(t);
        x = OFF_X * traj.enter.x * (1 - e);
        y = OFF_Y * traj.enter.y * (1 - e);
        spin = traj.enter.spin * Math.PI * 2 * (1 - e);
      } else if (local > EXIT_START) {
        const t = (local - EXIT_START) / (1 - EXIT_START);
        const e = easeIn(t);
        x = OFF_X * traj.exit.x * e;
        y = OFF_Y * traj.exit.y * e;
        spin = traj.exit.spin * Math.PI * 2 * e;
      } else {
        stable = true;
      }

      offsetRef.current.x = x;
      offsetRef.current.y = y;
      offsetRef.current.spin = spin;

      // typewriter inside stable window
      const promptText = beatDesigns[beatIdx]?.prompt ?? '';
      const typeWindow = Math.max(0, Math.min(1, (local - ENTER_END) / 0.4));
      setTypedChars(Math.floor(typeWindow * promptText.length));

      cameraZRef.current = 10;
      setSceneState((prev) =>
        prev.phase === 'product' && prev.beatIdx === beatIdx && prev.stable === stable
          ? prev
          : { phase: 'product', beatIdx, stable, convergeProgress: 0 }
      );
      setShowFinal(false);
    } else if (p < CONVERGE_END) {
      const cp = (p - CONVERGE_START) / (CONVERGE_END - CONVERGE_START);
      cameraZRef.current = 12;
      offsetRef.current.x = 0;
      offsetRef.current.y = 0;
      offsetRef.current.spin = 0;
      setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, stable: true, convergeProgress: cp });
      setShowFinal(false);
    } else {
      cameraZRef.current = 12;
      offsetRef.current.x = 0;
      offsetRef.current.y = 0;
      offsetRef.current.spin = 0;
      setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, stable: true, convergeProgress: 1 });
      setShowFinal(true);
    }
  });

  const currentDesign = sceneState.phase === 'product' ? beatDesigns[sceneState.beatIdx] : null;
  const currentBeat = BEATS[sceneState.beatIdx];
  const refUrl = currentDesign?.reference_image_urls?.[0] || currentDesign?.original_image_url || null;
  const isStable = sceneState.stable;

  return (
    <section ref={containerRef} className="relative" style={{ height: '600vh' }}>
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* 3D Canvas */}
        <div className="absolute inset-0">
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
              />
            </Suspense>
          </Canvas>
        </div>


        {/* Caption overlay (product beats) */}
        {sceneState.phase === 'product' && (
          <div className="absolute inset-x-0 bottom-10 sm:bottom-16 z-10 px-4">
            <AnimatePresence mode="wait">
              {isStable && (
                <motion.div
                  key={sceneState.beatIdx}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.5 }}
                >
                  <PromptCard
                    headline={currentBeat.headline}
                    prompt={currentDesign?.prompt ?? 'A wish made manifest'}
                    refUrl={refUrl}
                    showRef={currentBeat.mode === 'reference'}
                    typedChars={typedChars}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Converge headline */}
        {sceneState.phase === 'converge' && !showFinal && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-10 pointer-events-none flex justify-center px-4">
            <motion.h2
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{
                opacity: Math.max(0, 1 - sceneState.convergeProgress * 1.5),
                scale: 0.9 + sceneState.convergeProgress * 0.2,
              }}
              className="text-3xl sm:text-5xl md:text-6xl font-display text-center tracking-tight"
            >
              Your wish, on anything.
            </motion.h2>
          </div>
        )}

        {/* Final CTA */}
        <AnimatePresence>
          {showFinal && (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
              className="absolute inset-x-0 bottom-12 sm:bottom-16 z-10 flex flex-col items-center gap-4 px-4"
            >
              <h2 className="text-3xl sm:text-5xl font-display tracking-tight text-center">
                Three wishes. Infinite designs.
              </h2>
              <Link
                to="/shop"
                className="btn-primary inline-flex items-center justify-center gap-2"
              >
                <Wand2 className="w-4 h-4" /> Start Creating
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll hint (only at very top) */}
        <ScrollHint scrollYProgress={scrollYProgress} />
      </div>
    </section>
  );
};

const ScrollHint = ({ scrollYProgress }: { scrollYProgress: any }) => {
  const [visible, setVisible] = useState(true);
  useMotionValueEvent(scrollYProgress, 'change', (p: number) => setVisible(p < 0.02));
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute top-24 sm:top-28 inset-x-0 z-10 flex flex-col items-center gap-2 pointer-events-none"
        >
          <Sparkles className="w-5 h-5 text-primary animate-pulse" />
          <span className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Scroll</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default HomeScrollStory;
