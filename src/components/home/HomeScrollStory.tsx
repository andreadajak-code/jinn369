import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Image as ImageIcon, Wand2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  HeroModel,
  HERO_PRODUCTS,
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

// timeline slice for each phase (progress 0..1 of the loop)
const BEAT_SPAN = 0.16;
const CONVERGE_START = BEAT_SPAN * BEATS.length;       // 0.64
const CONVERGE_END   = CONVERGE_START + 0.24;          // 0.88
const FINAL_END      = 0.94;                            // hold the converged shot
// 0.94 → 1.0: outro — products retreat back off-screen so the loop restarts seamlessly


const LOOP_DURATION = 30; // seconds for a full loop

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
    <div className="pointer-events-none flex flex-col items-center gap-2 sm:gap-3 max-w-[92vw] sm:max-w-xl mx-auto">
      <motion.div
        key={headline}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.5 }}
        className="text-center"
      >
        <h2 className="text-xl sm:text-3xl md:text-4xl font-display tracking-tight">
          {headline}
        </h2>
      </motion.div>

      <div className="flex items-stretch gap-2 sm:gap-3 w-full justify-center">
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
              <div className="w-[4.4rem] h-[4.4rem] sm:w-[6.5rem] sm:h-[6.5rem] rounded-xl overflow-hidden border border-border/40 bg-card/60 backdrop-blur-md shadow-[0_0_24px_hsl(var(--primary)/0.3)]">
                <img src={refUrl} alt="Reference" className="w-full h-full object-cover" loading="lazy" />
              </div>
              <div className="flex items-center justify-center gap-1 mt-1 text-[9px] uppercase tracking-wider text-muted-foreground">
                <ImageIcon className="w-2.5 h-2.5" /> ref
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="glass-card rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 backdrop-blur-xl border border-border/40 shadow-[0_8px_32px_hsl(var(--background)/0.6)] flex-1 min-w-0 max-w-md">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="shrink-0 text-[10px] uppercase tracking-[0.18em] font-display text-accent">
              Wish:
            </span>
            <p className="text-[0.85rem] sm:text-[1.05rem] text-foreground/90 line-clamp-2 italic min-w-0">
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
/*  Main autoplay story                                               */
/* ------------------------------------------------------------------ */

const HomeScrollStory = () => {
  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  const [sceneState, setSceneState] = useState<SceneState>({
    phase: 'product',
    beatIdx: 0,
    stable: true,
    convergeProgress: 0,
  });
  const [typedChars, setTypedChars] = useState(0);
  const [caption, setCaption] = useState<'beat' | 'converge' | 'final' | 'none'>('beat');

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

  const beatDesignsRef = useRef(beatDesigns);
  beatDesignsRef.current = beatDesigns;

  // Autoplay loop driving the timeline
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, stable: true, convergeProgress: 1 });
      setCaption('final');
      cameraZRef.current = 12;
      return;
    }

    let raf = 0;
    let start = performance.now();
    let visible = true;
    const progressRef = { current: 0 };

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start = performance.now() - progressRef.current * LOOP_DURATION * 1000;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const apply = (p: number) => {
      const narrow = window.innerWidth < 640;
      const OFF_X = narrow ? 9 : 14;
      const OFF_Y = narrow ? 8 : 10;

      if (p < CONVERGE_START) {
        const beatIdx = Math.min(BEATS.length - 1, Math.floor(p / BEAT_SPAN));
        const local = (p - beatIdx * BEAT_SPAN) / BEAT_SPAN;

        const ENTER_END = 0.22;
        const EXIT_START = 0.78;
        const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
        const easeIn = (t: number) => t * t * t;
        const traj = BEAT_TRAJECTORIES[beatIdx];

        let x = 0;
        let y = 0;
        let spin = 0;
        let stable = false;

        if (local < ENTER_END) {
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

        const promptText = beatDesignsRef.current[beatIdx]?.prompt ?? '';
        const typeWindow = Math.max(0, Math.min(1, (local - ENTER_END) / 0.4));
        setTypedChars(Math.floor(typeWindow * promptText.length));

        cameraZRef.current = 10;
        setSceneState((prev) =>
          prev.phase === 'product' && prev.beatIdx === beatIdx && prev.stable === stable
            ? prev
            : { phase: 'product', beatIdx, stable, convergeProgress: 0 }
        );
        setCaption('beat');
      } else if (p < CONVERGE_END) {
        const cp = (p - CONVERGE_START) / (CONVERGE_END - CONVERGE_START);
        cameraZRef.current = 12;
        offsetRef.current = { x: 0, y: 0, spin: 0 };
        setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, stable: true, convergeProgress: cp });
        setCaption('converge');
      } else if (p < FINAL_END) {
        cameraZRef.current = 12;
        offsetRef.current = { x: 0, y: 0, spin: 0 };
        setSceneState({ phase: 'converge', beatIdx: BEATS.length - 1, stable: true, convergeProgress: 1 });
        setCaption('final');
      } else {
        // Outro: reverse the convergence so the products glide back off-screen,
        // leaving an empty stage that matches the start of the next loop.
        const t = (p - FINAL_END) / (1 - FINAL_END);
        const e = t * t; // ease-in
        cameraZRef.current = 12 - 2 * e;
        offsetRef.current = { x: 0, y: 0, spin: 0 };
        setSceneState({
          phase: 'converge',
          beatIdx: BEATS.length - 1,
          stable: true,
          convergeProgress: Math.max(0, 1 - e),
        });
        setCaption('none');
      }

    };

    const tick = (now: number) => {
      if (visible) {
        const elapsed = ((now - start) / 1000) % LOOP_DURATION;
        const p = elapsed / LOOP_DURATION;
        progressRef.current = p;
        apply(p);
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
  const isStable = sceneState.stable;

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
            />
          </Suspense>
        </Canvas>
      </div>

      {/* Caption stack + permanent CTA */}
      <div className="absolute inset-x-0 bottom-6 sm:bottom-10 z-20 px-4 flex flex-col items-center gap-4 sm:gap-6">
        <div className="min-h-[8.5rem] sm:min-h-[11rem] flex items-end justify-center w-full">
          <AnimatePresence mode="wait">
            {caption === 'beat' && isStable && (
              <motion.div
                key={`beat-${sceneState.beatIdx}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.5 }}
                className="w-full"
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

            {caption === 'converge' && (
              <motion.div
                key="converge"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="text-center"
              >
                <h2 className="text-2xl sm:text-4xl md:text-5xl font-display tracking-tight">
                  Your wish, our command.
                </h2>
                <p className="mt-2 text-sm sm:text-lg text-muted-foreground">
                  Select a product and manifest your creativity.
                </p>
              </motion.div>
            )}

            {caption === 'final' && (
              <motion.div
                key="final"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
                className="text-center"
              >
                <h2 className="text-2xl sm:text-4xl md:text-5xl font-display tracking-tight">
                  Your wish, our command.
                </h2>
                <p className="mt-2 text-sm sm:text-lg text-muted-foreground">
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
