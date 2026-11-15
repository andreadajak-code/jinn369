import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Wand2, ImagePlus, Sparkles, Palette, ChevronDown, Send, RefreshCcw, Expand,
  MousePointer2, Upload, Camera, Pencil, X,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { HeroModel, HERO_PRODUCTS, type ShowcaseItem, type ProductId } from '@/components/3d/Hero3DCarousel';
import { SpinningProduct, ScrollContext, SHOWCASE_PRODUCTS } from '@/components/HomeProductsShowcase';
import { MysticalCanvas } from '@/components/shop/MysticalCanvas';
import { refCropStyle } from '@/lib/refCrop';
import { PRODUCT_LIST, PRODUCTS } from '@/data/products';

/* ================================================================== */
/*  Storyboard — mirrors the real shop flow, one continuous loop       */
/*                                                                    */
/*  0.0  Choose    — tap T-shirt, it flies in (white, like the shop)   */
/*  4.0  Color     — real swatch pill, White → Black with fire sweep   */
/*  8.0  Describe  — empty prompt, typed quickly, then Send            */
/* 11.1  Conjure   — prompt card blurs, same loader as the shop        */
/* 12.7  Reveal    — the design lands on the product                   */
/* 13.7  Styles    — style dropdown, real designs made in each style   */
/* 20.7  Reference — add image → Upload → Ref 1 → new wish → conjure   */
/* 28.7  Product   — same design moves to the hoodie                   */
/* 32.7  Finale    — all four products, then they fold back to Choose  */
/* ================================================================== */

const LOOP = 39.7;
const TAU = Math.PI * 2;
const EASE = [0.22, 1, 0.36, 1] as const;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const within = (t: number, a: number, b: number) => t >= a && t < b;

const STYLE_LABELS: Record<string, string> = {
  inkpunk: 'Inkpunk', synthwave: 'Synthwave', retro: 'Retro / Vintage', psychedelic: 'Psychedelic',
  cartoon: 'Cartoon', popart: 'Pop Art', quietluxury: 'Quiet Luxury', darkfeminine: 'Dark Feminine',
  modernnatural: 'Modern Natural', retrofuturist: 'Retro-Futurist', twilightrave: 'Twilight Rave',
  aidreamscape: 'AI Dreamscape', custom: 'Custom',
};
const STYLE_HINTS: Record<string, string> = {
  inkpunk: 'Bold ink + neon accents', synthwave: '80s neon retro-futurism', darkfeminine: 'Gothic glamour',
  retrofuturist: 'Y2K streetwear', retro: 'Halftone screen-print', psychedelic: 'Trippy 60s poster',
  cartoon: 'Bold outlines, flat fills', popart: 'Halftone, primary colors', quietluxury: 'Minimal editorial',
  modernnatural: 'Eco-botanical', twilightrave: 'Neon forest party', aidreamscape: 'Iridescent surrealism',
};
const SHIRT_COLORS = PRODUCTS.tshirt.colors;
const FALLBACK_PROMPT = 'A celestial wolf howling at the moon';
const FALLBACK_REF_PROMPT = 'Make him the captain at the helm';

// Timeline marks (seconds)
const TYPE1: [number, number] = [8.8, 10.2];
const TYPE2: [number, number] = [24.5, 25.5];
const STYLE_AT = (i: number) => 15.5 + 1.6 * i;

/* ------------------------------------------------------------------ */
/*  Discrete frame state (React re-renders only when this changes)     */
/* ------------------------------------------------------------------ */

type Panel = 'picker' | 'colors' | 'prompt' | 'none';
type Caption = 'choose' | 'color' | 'describe' | 'conjure' | 'reveal' | 'styles' | 'reference' | 'product' | 'finale1' | 'finale2';

interface Frame {
  panel: Panel;
  caption: Caption;
  tap: string | null;
  picked: ProductId | null;
  product: ProductId;
  color: string;
  design: 'none' | 'loader' | 'main' | 'style0' | 'style1' | 'style2' | 'ref';
  generating: boolean;
  menuOpen: boolean;
  imageMenuOpen: boolean;
  activeStyle: number; // -1 = main style
  refAttached: boolean;
  refShowcase: boolean;
  phase: 'single' | 'converge' | 'empty';
}

const frameAt = (t: number): Frame => {
  const f: Frame = {
    panel: 'picker', caption: 'choose', tap: null, picked: null, product: 'tshirt',
    color: '#ffffff', design: 'none', generating: false, menuOpen: false, imageMenuOpen: false,
    activeStyle: -1, refAttached: false, refShowcase: false, phase: 'single',
  };
  if (t < 4) {
    if (within(t, 1.2, 2.0)) f.tap = 'tshirt';
    if (t >= 1.6) f.picked = 'tshirt';
    f.phase = t < 1.8 ? 'empty' : 'single';
    return f;
  }
  f.picked = 'tshirt';
  if (t < 8) {
    f.panel = 'colors'; f.caption = 'color';
    if (within(t, 5.2, 6.0)) f.tap = '#231f20';
    f.color = t >= 5.6 ? '#231f20' : '#ffffff';
    return f;
  }
  f.color = '#231f20';
  f.panel = 'prompt';
  if (t < 11.1) { f.caption = 'describe'; if (within(t, 10.25, 11.1)) f.tap = 'send'; return f; }
  if (t < 12.7) { f.caption = 'conjure'; f.generating = true; f.design = 'loader'; return f; }
  f.design = 'main';
  if (t < 13.7) { f.caption = 'reveal'; return f; }
  if (t < 20.7) {
    f.caption = 'styles';
    f.menuOpen = within(t, 14.5, 20.1);
    if (within(t, 14.0, 14.6)) f.tap = 'style';
    for (let i = 0; i < 3; i++) {
      const at = STYLE_AT(i);
      if (within(t, at - 0.35, at + 0.4)) f.tap = `style-${i}`;
      if (t >= at) { f.activeStyle = i; f.design = (`style${i}`) as Frame['design']; }
    }
    return f;
  }
  f.activeStyle = 2;
  if (t < 28.7) {
    f.caption = 'reference';
    f.design = 'style2';
    if (within(t, 21.1, 21.7)) f.tap = 'image';
    f.imageMenuOpen = within(t, 21.6, 23.1);
    if (within(t, 22.4, 23.1)) f.tap = 'upload';
    f.refShowcase = within(t, 23.1, 24.9);
    if (t >= 23.5) f.refAttached = true;
    if (within(t, 25.55, 26.3)) f.tap = 'send';
    if (within(t, 26.3, 27.9)) { f.generating = true; f.design = 'loader'; }
    if (t >= 27.9) f.design = 'ref';
    return f;
  }
  f.design = 'ref';
  f.refAttached = true;
  if (t < 32.7) {
    f.caption = 'product'; f.panel = 'picker';
    if (within(t, 29.3, 30.1)) f.tap = 'hoodie';
    f.picked = t >= 29.7 ? 'hoodie' : 'tshirt';
    f.product = t >= 30.7 ? 'hoodie' : 'tshirt';
    return f;
  }
  f.product = 'hoodie';
  f.panel = t >= 39.0 ? 'picker' : 'none';
  f.picked = null;
  f.phase = t < 33.2 ? 'single' : t < 39.6 ? 'converge' : 'empty';
  f.caption = t < 36.1 ? 'finale1' : t < 38.9 ? 'finale2' : 'choose';
  return f;
};

const frameKey = (f: Frame) => JSON.stringify(f);

/* ------------------------------------------------------------------ */
/*  3D                                                                 */
/* ------------------------------------------------------------------ */

interface Offset { x: number; y: number; spin: number; scale: number }

const PRODUCT_SIZES: Record<ProductId, [number, number]> = {
  bottle: [0.077, 0.281], tshirt: [0.603, 0.727], hoodie: [0.64, 1.037], cap: [1.756, 1.708],
};

const CameraRig = ({ zRef }: { zRef: React.MutableRefObject<number> }) => {
  const { camera } = useThree();
  useFrame((_, d) => {
    camera.position.z += (zRef.current - camera.position.z) * Math.min(1, d * 2.4);
    camera.updateProjectionMatrix();
  });
  return null;
};

const OffsetGroup = ({ offsetRef, children }: { offsetRef: React.MutableRefObject<Offset>; children: React.ReactNode }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    const o = offsetRef.current;
    ref.current.position.set(o.x, o.y, 0);
    ref.current.rotation.y = o.spin;
    ref.current.scale.setScalar(Math.max(0.0001, o.scale));
  });
  return <group ref={ref}>{children}</group>;
};

// Keeps the product in the space above the UI stack, on every screen.
const FitFrame = ({ id, scale, reserveRef, children }: { id: ProductId; scale: number; reserveRef: React.MutableRefObject<number>; children: React.ReactNode }) => {
  const { camera, size } = useThree();
  const ref = useRef<THREE.Group>(null);
  const [sx, sy] = PRODUCT_SIZES[id];
  useFrame(() => {
    if (!ref.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.z;
    const visW = visH * (size.width / Math.max(1, size.height));
    const bottomZone = visH * reserveRef.current;
    const topPad = visH * 0.1;
    const usableH = Math.max(0.4, visH - bottomZone - topPad);
    const h = sy * scale, w = sx * scale;
    const fit = Math.min(1, (usableH * 0.92) / h, (0.86 * visW) / w);
    const bandCenter = visH / 2 - topPad - usableH / 2;
    ref.current.position.y = bandCenter - (h * fit) / 2;
    ref.current.scale.setScalar(Math.max(0.05, fit));
  });
  return <group ref={ref}>{children}</group>;
};

const ConvergeGroup = ({ scaleRef, exitRef }: { scaleRef: React.MutableRefObject<number>; exitRef: React.MutableRefObject<number> }) => {
  const { viewport, camera, size } = useThree();
  const isMobile = viewport.width < 8;
  const baseY = isMobile ? 0.25 : -0.2;
  const ref = useRef<THREE.Group>(null);
  const box = useMemo(() => {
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
    return { w: maxX - minX, cx: (minX + maxX) / 2, minY, maxY };
  }, [isMobile]);
  useFrame(() => {
    if (!ref.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const visH = 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.z;
    const visW = visH * (size.width / Math.max(1, size.height));
    const half = (visH / 2) * 0.86;
    const fit = Math.max(0.05, Math.min(1,
      (0.86 * visW) / box.w,
      box.maxY > 0 ? (half - baseY) / box.maxY : 1,
      box.minY < 0 ? (half * 0.8 + baseY) / -box.minY : 1));
    // exit: the whole group sweeps off-screen in 3D instead of shrinking in place
    const ex = exitRef.current;
    ref.current.scale.setScalar(Math.max(0.0001, fit * scaleRef.current * (1 - 0.25 * ex)));
    ref.current.position.x = -visW * 1.2 * ex;
    ref.current.position.y = baseY - visH * 0.25 * ex;
    ref.current.rotation.z = -0.35 * ex;
    ref.current.rotation.y = 0.6 * ex;
  });
  return (
    <group ref={ref} position={[0, baseY, 0]}>
      <group position={[-box.cx, 0, 0]}>
        <Suspense fallback={null}>
          {SHOWCASE_PRODUCTS.map((p) => <SpinningProduct key={p.id} product={p} isMobile={isMobile} />)}
        </Suspense>
      </group>
    </group>
  );
};

const Scene = ({
  frame, designUrl, convergeP, rotationRef, zRef, offsetRef, convergeScaleRef, convergeExitRef, reserveRef,
}: {
  frame: Frame; designUrl: string | null; convergeP: number;
  rotationRef: React.MutableRefObject<number>; zRef: React.MutableRefObject<number>;
  offsetRef: React.MutableRefObject<Offset>; convergeScaleRef: React.MutableRefObject<number>;
  convergeExitRef: React.MutableRefObject<number>;
  reserveRef: React.MutableRefObject<number>;
}) => {
  const product = HERO_PRODUCTS.find((p) => p.id === frame.product)!;
  return (
    <>
      <CameraRig zRef={zRef} />
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.7} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.4} />
      <Environment preset="city" />
      {frame.phase === 'single' && (
        <OffsetGroup offsetRef={offsetRef}>
          <FitFrame id={product.id} scale={product.scale} reserveRef={reserveRef}>
            <Suspense fallback={null}>
              <HeroModel key={product.id} product={product} color={frame.color} designUrl={designUrl} transitionProgress={0} rotationRef={rotationRef} fireColor />
            </Suspense>
          </FitFrame>
        </OffsetGroup>
      )}
      {frame.phase === 'converge' && (
        <ScrollContext.Provider value={{ progress: convergeP }}>
          <ConvergeGroup scaleRef={convergeScaleRef} exitRef={convergeExitRef} />
        </ScrollContext.Provider>
      )}
    </>
  );
};

/* ------------------------------------------------------------------ */
/*  Motion language — UI flies through 3D space like the products      */
/* ------------------------------------------------------------------ */

// Panels: swing up out of depth, leave by tipping back into it.
const panelV: Variants = {
  hidden: { opacity: 0, rotateX: 38, y: 34, z: -160, scale: 0.92, filter: 'blur(8px)' },
  show: {
    opacity: 1, rotateX: 0, y: 0, z: 0, scale: 1, filter: 'blur(0px)',
    transition: { duration: 0.9, ease: EASE, staggerChildren: 0.06, delayChildren: 0.12 },
  },
  exit: {
    opacity: 0, rotateX: -28, y: -26, z: -140, scale: 0.94, filter: 'blur(6px)',
    transition: { duration: 0.6, ease: [0.55, 0, 0.75, 0.2], staggerChildren: 0.035, staggerDirection: -1 },
  },
};
// Children inside panels: each control lands on its own beat.
const itemV: Variants = {
  hidden: { opacity: 0, y: 18, rotateX: 50, z: -60, scale: 0.85 },
  show: { opacity: 1, y: 0, rotateX: 0, z: 0, scale: 1, transition: { duration: 0.7, ease: EASE } },
  exit: { opacity: 0, y: -12, rotateX: -40, z: -60, scale: 0.9, transition: { duration: 0.4, ease: [0.55, 0, 0.75, 0.2] } },
};
// Floating menus: unfold from their trigger.
const menuV: Variants = {
  hidden: { opacity: 0, rotateX: -55, y: 16, scale: 0.9, filter: 'blur(6px)' },
  show: { opacity: 1, rotateX: 0, y: 0, scale: 1, filter: 'blur(0px)', transition: { duration: 0.6, ease: EASE, staggerChildren: 0.05 } },
  exit: { opacity: 0, rotateX: -40, y: 10, scale: 0.94, filter: 'blur(4px)', transition: { duration: 0.4, ease: [0.55, 0, 0.75, 0.2] } },
};
const menuItemV: Variants = {
  hidden: { opacity: 0, x: -10, rotateY: 25 },
  show: { opacity: 1, x: 0, rotateY: 0, transition: { duration: 0.45, ease: EASE } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

const holdV: Variants = { hidden: { opacity: 1 }, show: { opacity: 1 }, exit: { opacity: 1, transition: { duration: 0.7 } } };

/** Headline whose letters rise out of depth and tip away again. */
const KineticText = ({ text, className = '', as = 'h2' }: { text: string; className?: string; as?: 'h2' | 'p' }) => {
  const Tag = as === 'h2' ? motion.h2 : motion.p;
  const words = text.split(' ');
  let n = 0;
  return (
    <Tag className={className} style={{ perspective: 700 }} initial="hidden" animate="show" exit="exit"
      variants={{ show: { transition: { staggerChildren: 0.022 } }, exit: { transition: { staggerChildren: 0.012 } } }}>
      {words.map((w, wi) => (
        <span key={wi} className="inline-block whitespace-nowrap" style={{ transformStyle: 'preserve-3d' }}>
          {Array.from(w).map((ch) => {
            n++;
            return (
              <motion.span key={n} className="inline-block" style={{ transformOrigin: '50% 100%' }}
                variants={{
                  hidden: { opacity: 0, y: '0.55em', rotateX: -85, filter: 'blur(6px)' },
                  show: { opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)', transition: { duration: 0.75, ease: EASE } },
                  exit: { opacity: 0, y: '-0.4em', rotateX: 70, filter: 'blur(4px)', transition: { duration: 0.4, ease: [0.55, 0, 0.75, 0.2] } },
                }}>
                {ch}
              </motion.span>
            );
          })}
          {wi < words.length - 1 && <span className="inline-block">&nbsp;</span>}
        </span>
      ))}
    </Tag>
  );
};

/* ------------------------------------------------------------------ */
/*  UI replicas — same classes as the shop customizer                  */
/* ------------------------------------------------------------------ */

const roundBtn = 'w-9 h-9 aspect-square rounded-full bg-background/60 backdrop-blur-md text-foreground border border-accent/20 flex items-center justify-center shrink-0 transition-all duration-500';
const pillBtn = 'h-9 px-3 rounded-full bg-background/60 backdrop-blur-md text-foreground border border-accent/20 flex items-center gap-1.5 text-[11px] uppercase tracking-wider shrink-0 transition-all duration-500';
// Same pill, but allowed to shrink so a long style name truncates with an
// ellipsis instead of pushing the send button out of the card.
const pillBtnFit = 'h-9 px-3 rounded-full bg-background/60 backdrop-blur-md text-foreground border border-accent/20 flex items-center gap-1.5 text-[11px] uppercase tracking-wider min-w-0 transition-all duration-500';

/** Wraps a control; when `on`, a cursor glides onto it and presses. */
const Tap = ({ on, children, className = '' }: { on: boolean; children: React.ReactNode; className?: string }) => (
  <span className={`relative inline-flex min-w-0 ${className}`}>
    <motion.span className="inline-flex w-full min-w-0" animate={{ scale: on ? [1, 1, 0.9, 1] : 1 }} transition={{ duration: 0.8, times: [0, 0.45, 0.6, 1] }}>
      {children}
    </motion.span>
    <AnimatePresence>
      {on && (
        <>
          <motion.span key="ripple" className="pointer-events-none absolute inset-0 rounded-full border-2 border-accent"
            initial={{ opacity: 0, scale: 1 }} animate={{ opacity: [0, 0, 0.9, 0], scale: [1, 1, 1, 1.7] }}
            transition={{ duration: 0.9, times: [0, 0.5, 0.6, 1] }} />
          <motion.span key="cursor" className="pointer-events-none absolute left-1/2 top-1/2 z-50 text-foreground drop-shadow-[0_2px_6px_hsl(var(--background))]"
            initial={{ opacity: 0, x: 38, y: 34, rotate: 12 }} animate={{ opacity: 1, x: 2, y: 2, rotate: 0 }}
            exit={{ opacity: 0, x: 12, y: 16, transition: { duration: 0.35 } }} transition={{ duration: 0.5, ease: EASE }}>
            <MousePointer2 className="h-5 w-5 fill-foreground stroke-background" strokeWidth={1.5} />
          </motion.span>
        </>
      )}
    </AnimatePresence>
  </span>
);

const Item = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <motion.span variants={itemV} className={`inline-flex ${className}`} style={{ transformOrigin: '50% 100%' }}>{children}</motion.span>
);

const ProductPicker = ({ frame }: { frame: Frame }) => (
  <div className="flex w-full max-w-md items-stretch justify-center gap-1.5 sm:gap-2">
    {PRODUCT_LIST.map((p) => {
      const active = frame.picked === p.id;
      return (
        <Item key={p.id} className="min-w-0 flex-1">
          <Tap on={frame.tap === p.id} className="w-full">
            <span className={`flex w-full flex-col items-center rounded-2xl border px-1 py-2 backdrop-blur-md transition-all duration-700 sm:py-2.5 ${active ? 'border-primary/70 bg-primary/15 shadow-[0_0_24px_hsl(var(--primary)/0.35)]' : 'border-accent/20 bg-background/40'}`}>
              <span className="font-display text-[11px] uppercase tracking-[0.14em] sm:text-xs">{p.name}</span>
              <span className="mt-0.5 text-[10px] text-muted-foreground">€{p.price.toFixed(0)}</span>
            </span>
          </Tap>
        </Item>
      );
    })}
  </div>
);

const ColorBar = ({ frame }: { frame: Frame }) => (
  <div className="flex items-center gap-2">
    <Item>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-background/40 backdrop-blur-md"><RefreshCcw className="h-5 w-5" /></span>
    </Item>
    <Item>
      <span className="flex gap-2 rounded-full border border-accent/20 bg-background/30 p-3 shadow-2xl backdrop-blur-md">
        {SHIRT_COLORS.map((c, i) => (
          <motion.span key={c.hex} initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + i * 0.06, duration: 0.5, ease: EASE }}>
            <Tap on={frame.tap === c.hex}>
              <span className={`block h-6 w-6 rounded-full border transition-all duration-500 sm:h-8 sm:w-8 ${frame.color === c.hex ? 'scale-110 border-foreground/50 ring-2 ring-primary shadow-glow-violet' : 'border-foreground/20 opacity-80'}`}
                style={{ backgroundColor: c.hex }} />
            </Tap>
          </motion.span>
        ))}
      </span>
    </Item>
    <Item>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-background/40 backdrop-blur-md"><Expand className="h-5 w-5" /></span>
    </Item>
  </div>
);

const Ring = ({ ringRef }: { ringRef: React.MutableRefObject<SVGCircleElement | null> }) => (
  <svg viewBox="0 0 40 40" className="h-9 w-9 -rotate-90">
    <circle cx="20" cy="20" r="17" fill="none" className="stroke-foreground/10" strokeWidth="2.5" />
    <circle ref={ringRef} cx="20" cy="20" r="17" fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="106.8" strokeDashoffset="106.8" />
  </svg>
);

const PromptCard = ({
  frame, styleLabel, styleOptions, mainStyle, typedRef, ringRef, thumbUrl, refUrl, refCrop,
}: {
  frame: Frame; styleLabel: string; styleOptions: string[]; mainStyle: string;
  typedRef: React.MutableRefObject<HTMLSpanElement | null>;
  ringRef: React.MutableRefObject<SVGCircleElement | null>;
  thumbUrl: string | null; refUrl: string | null; refCrop?: unknown;
}) => (
  <div className="relative w-full max-w-xl" style={{ transformStyle: 'preserve-3d' }}>
    {/* Style dropdown — opens upward so it never covers the CTA */}
    <AnimatePresence>
      {frame.menuOpen && (
        <motion.div key="styles" variants={menuV} initial="hidden" animate="show" exit="exit"
          style={{ transformOrigin: '70% 100%', transformPerspective: 800 }}
          className="absolute bottom-[calc(100%-2.6rem)] right-2 z-40 w-56 rounded-xl border border-accent/20 bg-background/95 p-1.5 shadow-2xl backdrop-blur sm:left-[11.5rem] sm:right-auto">
          {[mainStyle, ...styleOptions].map((s, j) => {
            const i = j - 1;
            return (
              <motion.div key={s + j} variants={menuItemV}>
                <Tap on={frame.tap === `style-${i}`} className="w-full">
                  <span className={`flex w-full flex-col rounded-md px-3 py-1.5 text-left transition-colors duration-500 ${frame.activeStyle === i ? 'bg-accent/15' : ''}`}>
                    <span className="text-sm leading-tight">{STYLE_LABELS[s] ?? s}</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{STYLE_HINTS[s] ?? ''}</span>
                  </span>
                </Tap>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>

    {/* Add-image popover — the shop's real two options */}
    <AnimatePresence>
      {frame.imageMenuOpen && (
        <motion.div key="img" variants={menuV} initial="hidden" animate="show" exit="exit"
          style={{ transformOrigin: '10% 100%', transformPerspective: 800 }}
          className="absolute bottom-[calc(100%-2.6rem)] left-1 z-40 w-44 rounded-md border border-accent/20 bg-background/95 p-2 shadow-2xl backdrop-blur">
          <motion.div variants={menuItemV}>
            <Tap on={frame.tap === 'upload'} className="w-full">
              <span className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors duration-300 ${frame.tap === 'upload' ? 'bg-accent/10' : ''}`}><Upload className="h-4 w-4" /> Upload image</span>
            </Tap>
          </motion.div>
          <motion.div variants={menuItemV}>
            <span className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm"><Camera className="h-4 w-4" /> Take picture</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* The uploaded photo floats up out of the card, then tucks into the Ref chip */}
    <AnimatePresence>
      {frame.refShowcase && refUrl && (
        <motion.div key="refshow"
          initial={{ opacity: 0, y: 40, z: -200, rotateX: 40, rotateY: -18, scale: 0.6 }}
          animate={{ opacity: 1, y: 0, z: 0, rotateX: 6, rotateY: -8, scale: 1, transition: { duration: 0.9, ease: EASE } }}
          exit={{ opacity: 0, x: '-38%', y: 90, rotateX: 0, rotateY: 0, scale: 0.15, transition: { duration: 0.7, ease: [0.65, 0, 0.35, 1] } }}
          style={{ transformPerspective: 900 }}
          className="pointer-events-none absolute bottom-[calc(100%+0.75rem)] left-1/2 z-40 -ml-[3.75rem] sm:-ml-[4.5rem]">
          <div className="rounded-[1.1rem] bg-gradient-to-br from-primary/75 via-accent/45 to-transparent p-[1.5px] shadow-[0_20px_60px_hsl(var(--background)/0.8),0_0_40px_hsl(var(--primary)/0.35)]">
            <div className="relative h-[7.5rem] w-[7.5rem] overflow-hidden rounded-[1rem] bg-card sm:h-36 sm:w-36">
              <img src={refUrl} alt="Reference" className="h-full w-full object-cover" style={refCropStyle(refCrop)} />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-foreground/5 to-foreground/20" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

    <div className="glow-card relative w-full overflow-hidden rounded-2xl border border-accent/20 bg-background/40 p-3 shadow-2xl backdrop-blur-xl">
      <AnimatePresence>
        {frame.generating && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }} transition={{ duration: 0.5, ease: EASE }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-1.5">
            <Ring ringRef={ringRef} />
            <span className="rounded-full border border-jinn-ember/40 bg-background/60 px-3 py-1 font-display text-[10px] uppercase tracking-[0.3em] text-foreground/80 backdrop-blur">Conjuring…</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`transition-[filter,opacity] duration-700 ${frame.generating ? 'opacity-70 blur-md' : ''}`}>
        <motion.div className="flex items-center gap-2 overflow-hidden px-1"
          animate={{ height: frame.refAttached || thumbUrl ? 36 : 0, marginBottom: frame.refAttached || thumbUrl ? 8 : 0 }}
          transition={{ duration: 0.6, ease: EASE }}>
          <AnimatePresence>
            {frame.refAttached && refUrl && (
              <motion.span key="ref" initial={{ opacity: 0, scale: 0.4, x: 30 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.55, ease: EASE }}
                className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-background/40 py-0.5 pl-1 pr-2">
                <img src={refUrl} alt="" className="h-5 w-5 rounded-full object-cover" />
                <span className="text-[10px] uppercase tracking-wider text-foreground/80">Ref 1</span>
                <X className="h-3 w-3 text-muted-foreground" />
              </motion.span>
            )}
          </AnimatePresence>
          <AnimatePresence mode="popLayout">
            {thumbUrl && (
              <motion.img key={thumbUrl} src={thumbUrl} alt=""
                initial={{ opacity: 0, scale: 0.6, rotateY: -70, filter: 'blur(6px)' }}
                animate={{ opacity: 1, scale: 1, rotateY: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.7, rotateY: 70 }}
                transition={{ duration: 0.7, ease: EASE }}
                style={{ transformPerspective: 500 }}
                className="ml-auto h-9 w-9 rounded-lg border border-accent/30 bg-background/60 object-contain" />
            )}
          </AnimatePresence>
        </motion.div>

        <Item className="w-full">
          <span className="relative block min-h-[64px] w-full rounded-md border border-border/40 bg-background/40 py-2 pl-3 pr-12 text-left text-sm">
            <span className="text-foreground">
              <span ref={typedRef} />
              <span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[0.18em] animate-pulse bg-accent" />
            </span>
            <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-accent/20 bg-background/70"><Wand2 className="h-4 w-4" /></span>
          </span>
        </Item>

        <div className="mt-2 flex items-center gap-2">
          <Item><Tap on={frame.tap === 'image'}><span className={`${roundBtn} ${frame.imageMenuOpen ? 'border-accent/60 bg-accent/15' : ''}`}><ImagePlus className="h-4 w-4" /></span></Tap></Item>
          <Item><span className={roundBtn}><Pencil className="h-4 w-4" /></span></Item>
          <Item>
            <span className={`${pillBtn} px-2 sm:px-3`}>
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">GPT Image 2.6</span>
            </span>
          </Item>
          <Item className="min-w-0">
            <Tap on={frame.tap === 'style'}>
              <span className={`${pillBtnFit} ${frame.menuOpen ? 'border-accent/60' : ''}`}>
                <Palette className="h-3.5 w-3.5 text-accent" />
                <AnimatePresence mode="popLayout">
                  <motion.span key={styleLabel} initial={{ opacity: 0, y: 8, rotateX: -80 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -8, rotateX: 80 }} transition={{ duration: 0.45, ease: EASE }} className="min-w-0 max-w-[110px] truncate">
                    {styleLabel}
                  </motion.span>
                </AnimatePresence>
                <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform duration-500 ${frame.menuOpen ? 'rotate-180' : ''}`} />
              </span>
            </Tap>
          </Item>
          <Item className="ml-auto">
            <Tap on={frame.tap === 'send'}>
              <span className="flex h-9 w-9 items-center justify-center rounded-full text-primary-foreground shadow-[0_0_14px_hsl(var(--primary)/0.5)]" style={{ background: 'var(--gradient-violet)' }}>
                <Send className="h-4 w-4" />
              </span>
            </Tap>
          </Item>
        </div>
      </div>
    </div>
  </div>
);

const CAPTIONS: Record<Caption, [string, string] | null> = {
  choose: ['01', 'Choose your canvas.'],
  color: ['02', 'Pick its color.'],
  describe: ['03', 'Describe your wish.'],
  conjure: ['04', 'Jinn conjures it.'],
  reveal: ['04', 'Your design, on the product.'],
  styles: ['05', 'Try another style.'],
  reference: ['06', 'Add a reference image.'],
  product: ['07', 'Put it on anything.'],
  finale1: null, finale2: null,
};

/* ------------------------------------------------------------------ */
/*  Main                                                               */
/* ------------------------------------------------------------------ */

/** A design row from get_home_animation(): the showcase shape, keyed by scene role. */
type AnimPick = Omit<ShowcaseItem, 'slot'> & { role?: string };

const HomeScrollStory = () => {
  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  // Dashboard picks: which design plays each scene (main / style0-2 / ref).
  const [picks, setPicks] = useState<Record<string, AnimPick>>({});
  const [frame, setFrame] = useState<Frame>(() => frameAt(0));
  const [convergeP, setConvergeP] = useState(0);
  // Same live, frame-by-frame conjure animation the shop uses (a static SVG would freeze on a 3D texture).
  const [loaderUrl, setLoaderUrl] = useState<string | null>(null);

  const rotationRef = useRef(0);
  const zRef = useRef(10);
  const offsetRef = useRef<Offset>({ x: 0, y: 0, spin: 0, scale: 0.0001 });
  const convergeScaleRef = useRef(1);
  const convergeExitRef = useRef(0);
  const reserveRef = useRef(0.45);
  const typedRef = useRef<HTMLSpanElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      rotationRef.current = nx * 0.2;
      (rotationRef as any).xTilt = ny * 0.12;
      pointerRef.current = { x: nx, y: ny };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc('get_hero_showcase').then(({ data, error }) => {
      if (!cancelled && !error && data) setDesigns(data as ShowcaseItem[]);
    });
    // The dashboard chooses the designs for each scene; the showcase is the fallback pool.
    supabase.rpc('get_home_animation').then(({ data, error }) => {
      if (cancelled || error || !data) return;
      const m: Record<string, AnimPick> = {};
      for (const row of data as AnimPick[]) if (row.role) m[row.role] = row;
      setPicks(m);
    });
    return () => { cancelled = true; };
  }, []);

  // Designs for each scene: the dashboard picks win, anything unassigned
  // falls back to a sensible pick from the hero showcase.
  const cast = useMemo(() => {
    const refUrlOf = (d: AnimPick) => d.reference_image_urls?.[0] || d.original_image_url || null;
    const textOnly = designs.filter((d) => (d.reference_count ?? 0) === 0);
    const main = picks.main
      ?? textOnly.find((d) => d.style === 'inkpunk') ?? textOnly[0] ?? designs[0] ?? null;
    const ref = picks.ref
      ?? designs.find((d) => (d.reference_count ?? 0) > 0 && refUrlOf(d)) ?? null;

    const styled: AnimPick[] = [];
    for (const r of ['style0', 'style1', 'style2'] as const) {
      const d = picks[r];
      if (d && !styled.some((s) => s.generation_id === d.generation_id)) styled.push(d);
    }
    const taken = new Set<string>(
      [main?.generation_id, ref?.generation_id, ...styled.map((d) => d.generation_id)].filter(Boolean) as string[],
    );
    const seen = new Set<string>([main?.style ?? 'inkpunk', ...styled.map((d) => d.style ?? '')]);
    const pool = designs.filter((d) => !taken.has(d.generation_id));
    for (const d of pool) {
      if (styled.length >= 3) break;
      if (d.style && !seen.has(d.style)) { seen.add(d.style); styled.push(d); }
    }
    for (const d of pool) {
      if (styled.length >= 3) break;
      if (!styled.includes(d)) styled.push(d);
    }
    return { main, styled, ref, refUrl: ref ? refUrlOf(ref) : null };
  }, [designs, picks]);
  const castRef = useRef(cast);
  castRef.current = cast;

  // Single timeline. Continuous values go straight to refs/DOM; React state only on real changes.
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let start = performance.now();
    let last = 0;
    let lastKey = '';
    let lastCP = -1;
    let hidden = document.hidden;
    const sm = { rx: 0, ry: 0 };
    const onVis = () => {
      if (document.hidden) { hidden = true; return; }
      hidden = false;
      start = performance.now() - last * 1000; // resume where we left off — no drift, no jump
    };
    document.addEventListener('visibilitychange', onVis);

    const typed = (text: string, t: number, [a, b]: [number, number]) => {
      if (t >= b) return text;
      const k = seg(t, a, b);
      return text.slice(0, Math.floor(k * text.length));
    };

    const apply = (t: number) => {
      const f = frameAt(t);
      const narrow = window.innerWidth < 640;
      reserveRef.current = narrow ? 0.5 : 0.36;
      const OFF = narrow ? 8 : 12;
      const spinK = reduced ? 0 : 1;

      // ---- single product motion
      const o = offsetRef.current;
      o.x = 0; o.y = 0; o.spin = 0; o.scale = 1;
      if (t < 1.8) o.scale = 0.0001;
      else if (t < 3.5) {
        const e = easeOut(seg(t, 1.8, 3.5));
        o.x = OFF * (1 - e); o.spin = -TAU * (1 - e) * spinK; o.scale = 0.8 + 0.2 * e;
      } else if (within(t, 29.9, 30.7)) {
        const e = easeIn(seg(t, 29.9, 30.7));
        o.x = -OFF * e; o.spin = TAU * 0.75 * e * spinK; o.scale = 1 - 0.15 * e;
      } else if (within(t, 30.7, 32.3)) {
        const e = easeOut(seg(t, 30.7, 32.3));
        o.x = OFF * (1 - e); o.spin = -TAU * (1 - e) * spinK; o.scale = 0.8 + 0.2 * e;
      } else if (t >= 32.7) {
        // fly off-screen in 3D like the other product exits
        // exact reverse of its entrance: spin back out to the side it came from
        const e = 1 - easeOut(1 - seg(t, 32.7, 33.2));
        o.x = OFF * e; o.spin = -TAU * e * spinK; o.scale = 1 - 0.2 * e;
      } else {
        o.y = Math.sin(t * 0.8) * 0.06;
        o.spin = Math.sin(t * 0.5) * 0.07 * spinK;
        const lands = [12.7, 27.9, ...[0, 1, 2].map(STYLE_AT)];
        for (const a of lands) {
          const k = seg(t, a, a + 0.8);
          if (k > 0 && k < 1) o.scale = 1 + 0.045 * Math.sin(k * Math.PI);
        }
      }

      // ---- finale
      zRef.current = f.phase === 'converge' ? 12 : 10;
      convergeScaleRef.current = 1;
      convergeExitRef.current = 0;
      const cp = Math.round(easeInOut(t < 36.8 ? seg(t, 33.2, 35.9) : 1 - seg(t, 36.8, 39.5)) * 100) / 100;
      if (cp !== lastCP && f.phase === 'converge') { lastCP = cp; setConvergeP(cp); }

      // ---- prompt typing (DOM, no re-render) — quick, like a confident typist
      const c = castRef.current;
      const p1 = c.main?.prompt?.trim() || FALLBACK_PROMPT;
      const p2 = c.ref?.prompt?.trim() || FALLBACK_REF_PROMPT;
      let text = '';
      if (within(t, 8, 24.1)) text = typed(p1, t, TYPE1);
      else if (within(t, 24.1, 32.7)) text = typed(p2, t, TYPE2);
      if (typedRef.current && typedRef.current.textContent !== text) typedRef.current.textContent = text;

      // ---- progress ring: eases to 95%, then completes
      if (ringRef.current) {
        let p = 0;
        if (within(t, 11.1, 12.7)) p = easeOut(seg(t, 11.1, 12.6));
        else if (within(t, 26.3, 27.9)) p = easeOut(seg(t, 26.3, 27.8));
        ringRef.current.style.strokeDashoffset = String(106.8 * (1 - p));
      }

      // ---- UI stage floats in 3D: a slow drift plus the pointer, eased
      if (stageRef.current) {
        const tx = reduced ? 0 : Math.sin(t * 0.45) * 2.2 - pointerRef.current.y * 4;
        const ty = reduced ? 0 : Math.sin(t * 0.32 + 1) * 3 + pointerRef.current.x * 6;
        sm.rx += (tx - sm.rx) * 0.06;
        sm.ry += (ty - sm.ry) * 0.06;
        stageRef.current.style.transform = `perspective(1100px) rotateX(${sm.rx.toFixed(2)}deg) rotateY(${sm.ry.toFixed(2)}deg)`;
      }

      const key = frameKey(f);
      if (key !== lastKey) { lastKey = key; setFrame(f); }
    };

    const tick = (now: number) => {
      if (!hidden) {
        const raw = ((now - start) / 1000) % LOOP;
        last = Number.isFinite(raw) && raw >= 0 ? raw : 0;
        try { apply(last); } catch (err) { console.error('home animation frame failed', err); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const designFor = (d: Frame['design']): string | null => {
    switch (d) {
      case 'loader': return loaderUrl;
      case 'main': return cast.main?.image_url ?? null;
      case 'style0': return cast.styled[0]?.image_url ?? cast.main?.image_url ?? null;
      case 'style1': return cast.styled[1]?.image_url ?? cast.main?.image_url ?? null;
      case 'style2': return cast.styled[2]?.image_url ?? cast.main?.image_url ?? null;
      case 'ref': return cast.ref?.image_url ?? cast.main?.image_url ?? null;
      default: return null;
    }
  };
  const designUrl = designFor(frame.design);
  const thumbUrl = frame.design === 'loader' || frame.design === 'none' ? null : designUrl;
  const mainStyle = cast.main?.style ?? 'inkpunk';
  const styleOptions = [0, 1, 2].map((i) => cast.styled[i]?.style ?? ['synthwave', 'darkfeminine', 'retrofuturist'][i]);
  const styleLabel = frame.activeStyle >= 0 ? STYLE_LABELS[styleOptions[frame.activeStyle]] ?? 'Inkpunk' : STYLE_LABELS[mainStyle] ?? 'Inkpunk';
  const cap = CAPTIONS[frame.caption];
  const panelProps = { variants: panelV, initial: 'hidden', animate: 'show', exit: 'exit', style: { transformOrigin: '50% 100%', transformStyle: 'preserve-3d' as const } };

  return (
    <section className="relative h-[100svh] w-full overflow-hidden">
      <MysticalCanvas active={frame.generating} etaSeconds={2} onFrame={setLoaderUrl} />
      <div className="pointer-events-none absolute inset-0">
        <Canvas camera={{ position: [0, 0, 10], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: 'transparent' }}>
          <Suspense fallback={null}>
            <Scene frame={frame} designUrl={designUrl} convergeP={convergeP} rotationRef={rotationRef} zRef={zRef}
              offsetRef={offsetRef} convergeScaleRef={convergeScaleRef} convergeExitRef={convergeExitRef} reserveRef={reserveRef} />
          </Suspense>
        </Canvas>
      </div>

      <div className="absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-3 px-4 sm:bottom-8 sm:gap-4">
        <div ref={stageRef} className="flex w-full flex-col items-center gap-3 will-change-transform sm:gap-4" style={{ transformStyle: 'preserve-3d' }}>
          {/* Caption — kinetic letters */}
          <div className="relative h-[2.6rem] w-full sm:h-[3.4rem]">
            <AnimatePresence>
              {cap && (
                <motion.div key={cap[1]} className="absolute inset-x-0 bottom-0 flex items-baseline justify-center gap-2.5 text-center"
                  initial="hidden" animate="show" exit="exit" variants={holdV}>
                  <motion.span key={cap[0]} className="font-display text-[10px] tracking-[0.3em] text-accent sm:text-xs"
                    initial={{ opacity: 0, y: 10, rotateX: -90 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -8, rotateX: 90 }}
                    transition={{ duration: 0.6, ease: EASE }} style={{ transformPerspective: 400 }}>
                    {cap[0]}
                  </motion.span>
                  <KineticText text={cap[1]} className="font-display text-[clamp(1.25rem,4.6vw,2.2rem)] font-medium leading-tight tracking-tight" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Live UI — fixed-height stage so nothing ever shifts the CTA */}
          <div className="relative h-[10.5rem] w-full sm:h-[11.5rem]" style={{ transformStyle: 'preserve-3d' }}>
            <AnimatePresence>
              {frame.panel === 'picker' && (
                <motion.div key="picker" className="absolute inset-x-0 bottom-0 flex justify-center" {...panelProps}>
                  <ProductPicker frame={frame} />
                </motion.div>
              )}
              {frame.panel === 'colors' && (
                <motion.div key="colors" className="absolute inset-x-0 bottom-0 flex justify-center" {...panelProps}>
                  <ColorBar frame={frame} />
                </motion.div>
              )}
              {frame.panel === 'prompt' && (
                <motion.div key="prompt" className="absolute inset-x-0 bottom-0 flex justify-center" {...panelProps}>
                  <PromptCard frame={frame} styleLabel={styleLabel} styleOptions={styleOptions} mainStyle={mainStyle}
                    typedRef={typedRef} ringRef={ringRef} thumbUrl={thumbUrl} refUrl={cast.refUrl} refCrop={cast.ref?.ref_crop} />
                </motion.div>
              )}
              {frame.panel === 'none' && (frame.caption === 'finale1' || frame.caption === 'finale2') && (
                <motion.div key={frame.caption} className="absolute inset-x-0 bottom-0 pb-2 text-center"
                  initial="hidden" animate="show" exit="exit" variants={holdV}>
                  {frame.caption === 'finale1' ? (
                    <KineticText text="Your wish, our command." className="font-display text-[clamp(1.6rem,6.4vw,3.4rem)] font-medium tracking-tight drop-shadow-[0_0_26px_hsl(var(--primary)/0.4)]" />
                  ) : (
                    <KineticText as="p" text="Select a product and manifest your creativity." className="font-display text-[clamp(1.25rem,5vw,2.6rem)] font-medium tracking-tight text-foreground/90 drop-shadow-[0_0_22px_hsl(var(--primary)/0.3)]" />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <Link to="/shop" className="btn-primary inline-flex items-center justify-center gap-2 relative z-30">
          <Wand2 className="w-4 h-4" /> Start Creating
        </Link>
      </div>
    </section>
  );
};

export default HomeScrollStory;
