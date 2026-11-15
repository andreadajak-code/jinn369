import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Wand2, ImagePlus, Pencil, Sparkles, Palette, ChevronDown, Send, RefreshCcw, Expand,
  Check, Eraser, Undo2, MousePointer2,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { HeroModel, HERO_PRODUCTS, type ShowcaseItem, type ProductId } from '@/components/3d/Hero3DCarousel';
import { SpinningProduct, ScrollContext, SHOWCASE_PRODUCTS } from '@/components/HomeProductsShowcase';
import { useMysticalDesign } from '@/components/shop/MysticalLoader';
import { PRODUCT_LIST, PRODUCTS } from '@/data/products';

/* ================================================================== */
/*  Storyboard — mirrors the real shop flow, one continuous loop       */
/*                                                                    */
/*  0.0  Choose  — tap T-shirt, it flies in (white, like the shop)     */
/*  3.5  Color   — real swatch pill, White → Black                     */
/*  6.5  Describe— empty prompt, typed char by char, then Send         */
/* 13.0  Conjure — prompt card blurs, same loader as the shop          */
/* 16.5  Reveal  — the design lands on the product                     */
/* 19.5  Styles  — style dropdown, real designs made in each style     */
/* 25.5  Sketch  — sketch pad, doodle, attached as Ref 1, re-conjure   */
/* 31.5  Product — same design moves to the hoodie                     */
/* 35.0  Finale  — all four products, then they fold back into Choose  */
/* ================================================================== */

const LOOP = 40;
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
const SKETCH_COLORS = ['#111111', '#8e8e93', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff'];
const SHIRT_COLORS = PRODUCTS.tshirt.colors;
const FALLBACK_PROMPT = 'A celestial wolf howling at the moon';

/* ------------------------------------------------------------------ */
/*  Discrete frame state (React re-renders only when this changes)     */
/* ------------------------------------------------------------------ */

type Panel = 'picker' | 'colors' | 'prompt' | 'sketch' | 'none';
type Caption = 'choose' | 'color' | 'describe' | 'conjure' | 'reveal' | 'styles' | 'sketch' | 'product' | 'finale1' | 'finale2' | 'none';

interface Frame {
  panel: Panel;
  caption: Caption;
  tap: string | null;
  picked: ProductId | null;
  product: ProductId;
  color: string;
  design: 'none' | 'loader' | 'main' | 'style0' | 'style1' | 'style2' | 'sketch';
  generating: boolean;
  menuOpen: boolean;
  activeStyle: number; // -1 = main style
  refAttached: boolean;
  phase: 'single' | 'converge' | 'empty';
}

const frameAt = (t: number): Frame => {
  const f: Frame = {
    panel: 'picker', caption: 'choose', tap: null, picked: null, product: 'tshirt',
    color: '#ffffff', design: 'none', generating: false, menuOpen: false, activeStyle: -1,
    refAttached: false, phase: 'single',
  };
  if (t < 3.5) {
    if (within(t, 1.0, 1.8)) f.tap = 'tshirt';
    if (t >= 1.4) f.picked = 'tshirt';
    f.phase = t < 1.6 ? 'empty' : 'single';
    return f;
  }
  f.picked = 'tshirt';
  if (t < 6.5) {
    f.panel = 'colors'; f.caption = 'color';
    if (within(t, 4.4, 5.2)) f.tap = '#231f20';
    f.color = t >= 4.8 ? '#231f20' : '#ffffff';
    return f;
  }
  f.color = '#231f20';
  f.panel = 'prompt';
  if (t < 13) { f.caption = 'describe'; if (within(t, 12.0, 12.8)) f.tap = 'send'; return f; }
  if (t < 16.5) { f.caption = 'conjure'; f.generating = true; f.design = 'loader'; return f; }
  f.design = 'main';
  if (t < 19.5) { f.caption = 'reveal'; return f; }
  if (t < 25.5) {
    f.caption = 'styles';
    f.menuOpen = within(t, 20.0, 25.0);
    if (within(t, 19.6, 20.1)) f.tap = 'style';
    for (let i = 0; i < 3; i++) {
      const at = 20.8 + 1.4 * i;
      if (within(t, at - 0.3, at + 0.4)) f.tap = `style-${i}`;
      if (t >= at) { f.activeStyle = i; f.design = (`style${i}`) as Frame['design']; }
    }
    return f;
  }
  if (t < 31.5) {
    f.caption = 'sketch';
    f.activeStyle = 2;
    f.design = 'style2';
    if (within(t, 25.6, 26.2)) f.tap = 'pencil';
    if (within(t, 26.2, 29.2)) f.panel = 'sketch';
    if (within(t, 28.6, 29.2)) f.tap = 'check';
    if (t >= 29.2) f.refAttached = true;
    if (within(t, 29.4, 29.9)) f.tap = 'send';
    if (within(t, 29.9, 30.9)) { f.generating = true; f.design = 'loader'; }
    if (t >= 30.9) f.design = 'sketch';
    return f;
  }
  f.design = 'sketch';
  f.refAttached = true;
  f.activeStyle = 2;
  if (t < 35) {
    f.caption = 'product'; f.panel = 'picker';
    if (within(t, 31.9, 32.6)) f.tap = 'hoodie';
    f.picked = t >= 32.2 ? 'hoodie' : 'tshirt';
    f.product = t >= 33 ? 'hoodie' : 'tshirt';
    return f;
  }
  // finale
  f.product = 'hoodie';
  f.panel = t >= 39.3 ? 'picker' : 'none';
  f.picked = null;
  f.phase = t < 35.5 ? 'single' : t < 39.9 ? 'converge' : 'empty';
  f.caption = t < 37.3 ? 'finale1' : t < 39.2 ? 'finale2' : 'choose';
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
    camera.position.z += (zRef.current - camera.position.z) * Math.min(1, d * 3);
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
    // centre the product in the free band
    const bandCenter = visH / 2 - topPad - usableH / 2;
    ref.current.position.y = bandCenter - (h * fit) / 2;
    ref.current.scale.setScalar(Math.max(0.05, fit));
  });
  return <group ref={ref}>{children}</group>;
};

const ConvergeGroup = ({ scaleRef }: { scaleRef: React.MutableRefObject<number> }) => {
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
    ref.current.scale.setScalar(Math.max(0.0001, fit * scaleRef.current));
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
  frame, designUrl, convergeP, rotationRef, zRef, offsetRef, convergeScaleRef, reserveRef,
}: {
  frame: Frame; designUrl: string | null; convergeP: number;
  rotationRef: React.MutableRefObject<number>; zRef: React.MutableRefObject<number>;
  offsetRef: React.MutableRefObject<Offset>; convergeScaleRef: React.MutableRefObject<number>;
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
              <HeroModel key={product.id} product={product} color={frame.color} designUrl={designUrl} transitionProgress={0} rotationRef={rotationRef} />
            </Suspense>
          </FitFrame>
        </OffsetGroup>
      )}
      {frame.phase === 'converge' && (
        <ScrollContext.Provider value={{ progress: convergeP }}>
          <ConvergeGroup scaleRef={convergeScaleRef} />
        </ScrollContext.Provider>
      )}
    </>
  );
};

/* ------------------------------------------------------------------ */
/*  UI replicas — same classes as the shop customizer                  */
/* ------------------------------------------------------------------ */

const roundBtn = 'w-9 h-9 aspect-square rounded-full bg-background/60 backdrop-blur-md text-foreground border border-accent/20 flex items-center justify-center shrink-0 transition-all duration-300';
const pillBtn = 'h-9 px-3 rounded-full bg-background/60 backdrop-blur-md text-foreground border border-accent/20 flex items-center gap-1.5 text-[11px] uppercase tracking-wider shrink-0 transition-all duration-300';

/** Wraps a control; when `on`, a cursor glides onto it and presses. */
const Tap = ({ on, children, className = '' }: { on: boolean; children: React.ReactNode; className?: string }) => (
  <span className={`relative inline-flex ${className}`}>
    <motion.span className="inline-flex w-full" animate={{ scale: on ? [1, 1, 0.9, 1] : 1 }} transition={{ duration: 0.7, times: [0, 0.45, 0.6, 1] }}>
      {children}
    </motion.span>
    <AnimatePresence>
      {on && (
        <>
          <motion.span
            key="ripple"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-accent"
            initial={{ opacity: 0, scale: 1 }}
            animate={{ opacity: [0, 0, 0.9, 0], scale: [1, 1, 1, 1.7] }}
            transition={{ duration: 0.8, times: [0, 0.5, 0.6, 1] }}
          />
          <motion.span
            key="cursor"
            className="pointer-events-none absolute left-1/2 top-1/2 z-50 text-foreground drop-shadow-[0_2px_6px_hsl(var(--background))]"
            initial={{ opacity: 0, x: 34, y: 30 }}
            animate={{ opacity: 1, x: 2, y: 2 }}
            exit={{ opacity: 0, x: 10, y: 14, transition: { duration: 0.3 } }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <MousePointer2 className="h-5 w-5 fill-foreground stroke-background" strokeWidth={1.5} />
          </motion.span>
        </>
      )}
    </AnimatePresence>
  </span>
);

const ProductPicker = ({ frame }: { frame: Frame }) => (
  <div className="flex w-full max-w-md items-stretch justify-center gap-1.5 sm:gap-2">
    {PRODUCT_LIST.map((p) => {
      const active = frame.picked === p.id;
      return (
        <Tap key={p.id} on={frame.tap === p.id} className="min-w-0 flex-1">
          <span className={`flex w-full flex-col items-center rounded-2xl border px-1 py-2 backdrop-blur-md transition-all duration-500 sm:py-2.5 ${active ? 'border-primary/70 bg-primary/15 shadow-[0_0_24px_hsl(var(--primary)/0.35)]' : 'border-accent/20 bg-background/40'}`}>
            <span className="font-display text-[11px] uppercase tracking-[0.14em] sm:text-xs">{p.name}</span>
            <span className="mt-0.5 text-[10px] text-muted-foreground">€{p.price.toFixed(0)}</span>
          </span>
        </Tap>
      );
    })}
  </div>
);

const ColorBar = ({ frame }: { frame: Frame }) => (
  <div className="flex items-center gap-2">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-background/40 backdrop-blur-md">
      <RefreshCcw className="h-5 w-5" />
    </span>
    <div className="flex gap-2 rounded-full border border-accent/20 bg-background/30 p-3 shadow-2xl backdrop-blur-md">
      {SHIRT_COLORS.map((c) => (
        <Tap key={c.hex} on={frame.tap === c.hex}>
          <span
            className={`block h-6 w-6 rounded-full border transition-all duration-500 sm:h-8 sm:w-8 ${frame.color === c.hex ? 'scale-110 border-foreground/50 ring-2 ring-primary shadow-glow-violet' : 'border-foreground/20 opacity-80'}`}
            style={{ backgroundColor: c.hex }}
          />
        </Tap>
      ))}
    </div>
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent/20 bg-background/40 backdrop-blur-md">
      <Expand className="h-5 w-5" />
    </span>
  </div>
);

const Ring = ({ ringRef }: { ringRef: React.MutableRefObject<SVGCircleElement | null> }) => (
  <svg viewBox="0 0 40 40" className="h-9 w-9 -rotate-90">
    <circle cx="20" cy="20" r="17" fill="none" className="stroke-foreground/10" strokeWidth="2.5" />
    <circle ref={ringRef} cx="20" cy="20" r="17" fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="106.8" strokeDashoffset="106.8" />
  </svg>
);

const SketchThumb = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 100 100" className={className}>
    <rect width="100" height="100" fill="#ffffff" />
    <path d="M18 70 Q30 30 50 26 Q72 24 80 60" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" />
    <path d="M30 78 L70 78" fill="none" stroke="#007aff" strokeWidth="5" strokeLinecap="round" />
    <circle cx="50" cy="48" r="9" fill="none" stroke="#ff9500" strokeWidth="5" />
  </svg>
);

const PromptCard = ({
  frame, styleLabel, styleOptions, mainStyle, typedRef, ringRef, thumbUrl,
}: {
  frame: Frame; styleLabel: string; styleOptions: string[]; mainStyle: string;
  typedRef: React.MutableRefObject<HTMLSpanElement | null>;
  ringRef: React.MutableRefObject<SVGCircleElement | null>;
  thumbUrl: string | null;
}) => (
  <div className="relative w-full max-w-xl">
    {/* Style dropdown — opens upward so it never covers the CTA */}
    <AnimatePresence>
      {frame.menuOpen && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.97, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: 6, scale: 0.98, filter: 'blur(3px)' }}
          transition={{ duration: 0.4, ease: EASE }}
          className="absolute bottom-[calc(100%-2.6rem)] right-2 z-40 w-56 origin-bottom-right rounded-xl border border-accent/20 bg-background/95 p-1.5 shadow-2xl backdrop-blur sm:right-auto sm:left-[11.5rem]"
        >
          {[mainStyle, ...styleOptions].map((s, j) => {
            const i = j - 1;
            return (
            <Tap key={s + j} on={frame.tap === `style-${i}`} className="w-full">
              <span className={`flex w-full flex-col rounded-md px-3 py-1.5 text-left transition-colors duration-300 ${frame.activeStyle === i ? 'bg-accent/15' : ''}`}>
                <span className="text-sm leading-tight">{STYLE_LABELS[s] ?? s}</span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{STYLE_HINTS[s] ?? ''}</span>
              </span>
            </Tap>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>

    <div className="glow-card relative w-full overflow-hidden rounded-2xl border border-accent/20 bg-background/40 p-3 shadow-2xl backdrop-blur-xl">
      {/* Conjuring overlay — same copy as the shop */}
      <AnimatePresence>
        {frame.generating && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-1.5"
          >
            <Ring ringRef={ringRef} />
            <span className="rounded-full border border-jinn-ember/40 bg-background/60 px-3 py-1 font-display text-[10px] uppercase tracking-[0.3em] text-foreground/80 backdrop-blur">
              Conjuring…
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`transition-[filter,opacity] duration-500 ${frame.generating ? 'opacity-70 blur-md' : ''}`}>
        {(frame.refAttached || thumbUrl) && (
          <div className="mb-2 flex items-center gap-2 px-1">
            {frame.refAttached && (
              <motion.span initial={{ opacity: 0, scale: 0.6, x: -6 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ duration: 0.45, ease: EASE }}
                className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-background/40 py-0.5 pl-1 pr-2">
                <SketchThumb className="h-5 w-5 rounded-full" />
                <span className="text-[10px] uppercase tracking-wider text-foreground/80">Ref 1</span>
              </motion.span>
            )}
            <AnimatePresence mode="popLayout">
              {thumbUrl && (
                <motion.img
                  key={thumbUrl} src={thumbUrl} alt=""
                  initial={{ opacity: 0, scale: 0.7, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.55, ease: EASE }}
                  className="ml-auto h-9 w-9 rounded-lg border border-accent/30 bg-background/60 object-contain"
                />
              )}
            </AnimatePresence>
          </div>
        )}

        <div className="relative min-h-[64px] w-full rounded-md border border-border/40 bg-background/40 py-2 pl-3 pr-12 text-sm">
          <span className="text-foreground">
            <span ref={typedRef} />
            <span className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[0.18em] animate-pulse bg-accent" />
          </span>
          <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-accent/20 bg-background/70">
            <Wand2 className="h-4 w-4" />
          </span>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <span className={roundBtn}><ImagePlus className="h-4 w-4" /></span>
          <Tap on={frame.tap === 'pencil'}><span className={roundBtn}><Pencil className="h-4 w-4" /></span></Tap>
          <span className={`${pillBtn} px-2 sm:px-3`}>
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span className="hidden sm:inline">GPT Image 2.6</span>
          </span>
          <Tap on={frame.tap === 'style'}>
            <span className={`${pillBtn} ${frame.menuOpen ? 'border-accent/60' : ''}`}>
              <Palette className="h-3.5 w-3.5 text-accent" />
              <AnimatePresence mode="wait">
                <motion.span key={styleLabel} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="max-w-[110px] truncate">
                  {styleLabel}
                </motion.span>
              </AnimatePresence>
              <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform duration-300 ${frame.menuOpen ? 'rotate-180' : ''}`} />
            </span>
          </Tap>
          <Tap on={frame.tap === 'send'} className="ml-auto">
            <span className="flex h-9 w-9 items-center justify-center rounded-full text-primary-foreground shadow-[0_0_14px_hsl(var(--primary)/0.5)]" style={{ background: 'var(--gradient-violet)' }}>
              <Send className="h-4 w-4" />
            </span>
          </Tap>
        </div>
      </div>
    </div>
  </div>
);

const SketchPad = ({ frame, drawRef }: { frame: Frame; drawRef: React.MutableRefObject<SVGGElement | null> }) => (
  <motion.div
    initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.97 }}
    transition={{ duration: 0.5, ease: EASE }}
    className="w-full max-w-sm rounded-2xl border border-accent/20 bg-background/90 p-3 shadow-2xl backdrop-blur-xl"
  >
    <div className="mb-2 flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/20 text-accent"><Pencil className="h-4 w-4" /></span>
      <span className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground"><Eraser className="h-4 w-4" /></span>
      <span className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground"><Undo2 className="h-4 w-4" /></span>
      <span className="ml-1 text-[11px] text-muted-foreground">Draw what you want Jinn to conjure.</span>
    </div>
    <div className="relative mx-auto aspect-[2/1] w-full overflow-hidden rounded-xl bg-[#ffffff]">
      <svg viewBox="0 0 200 100" className="absolute inset-0 h-full w-full">
        <g ref={drawRef}>
          <path pathLength={1} d="M40 80 Q60 20 100 16 Q144 14 160 70" fill="none" stroke="#111" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" strokeDashoffset="1" />
          <path pathLength={1} d="M100 60 m-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0" fill="none" stroke="#ff9500" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" strokeDashoffset="1" />
          <path pathLength={1} d="M56 90 L144 90" fill="none" stroke="#007aff" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" strokeDashoffset="1" />
        </g>
      </svg>
    </div>
    <div className="mt-2 flex items-center gap-1.5">
      {SKETCH_COLORS.map((c) => <span key={c} className="h-5 w-5 rounded-full border border-foreground/20" style={{ backgroundColor: c }} />)}
      <Tap on={frame.tap === 'check'} className="ml-auto">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-primary-foreground" style={{ background: 'var(--gradient-violet)' }}>
          <Check className="h-4 w-4" />
        </span>
      </Tap>
    </div>
  </motion.div>
);

const CAPTIONS: Record<Caption, [string, string] | null> = {
  choose: ['01', 'Choose your canvas.'],
  color: ['02', 'Pick its color.'],
  describe: ['03', 'Describe your wish.'],
  conjure: ['04', 'Jinn conjures it.'],
  reveal: ['04', 'Your design, on the product.'],
  styles: ['05', 'Try another style.'],
  sketch: ['06', 'Or sketch your idea.'],
  product: ['07', 'Put it on anything.'],
  finale1: null, finale2: null, none: null,
};

/* ------------------------------------------------------------------ */
/*  Main                                                               */
/* ------------------------------------------------------------------ */

const HomeScrollStory = () => {
  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  const [frame, setFrame] = useState<Frame>(() => frameAt(0));
  const [convergeP, setConvergeP] = useState(0);
  const loaderUrl = useMysticalDesign(true);

  const rotationRef = useRef(0);
  const zRef = useRef(10);
  const offsetRef = useRef<Offset>({ x: 0, y: 0, spin: 0, scale: 0.0001 });
  const convergeScaleRef = useRef(1);
  const reserveRef = useRef(0.45);
  const typedRef = useRef<HTMLSpanElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const drawRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      rotationRef.current = ((e.clientX / window.innerWidth) * 2 - 1) * 0.2;
      (rotationRef as any).xTilt = ((e.clientY / window.innerHeight) * 2 - 1) * 0.12;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc('get_hero_showcase').then(({ data, error }) => {
      if (!cancelled && !error && data) setDesigns(data as ShowcaseItem[]);
    });
    return () => { cancelled = true; };
  }, []);

  // Real designs from the showcase, picked by what each scene shows.
  const cast = useMemo(() => {
    const textOnly = designs.filter((d) => (d.reference_count ?? 0) === 0);
    const main = textOnly.find((d) => d.style === 'inkpunk') ?? textOnly[0] ?? designs[0] ?? null;
    const others = designs.filter((d) => d !== main && (d.reference_count ?? 0) === 0);
    const seen = new Set<string>([main?.style ?? 'inkpunk']);
    const styled: ShowcaseItem[] = [];
    for (const d of others) {
      if (styled.length >= 3) break;
      if (d.style && !seen.has(d.style)) { seen.add(d.style); styled.push(d); }
    }
    for (const d of others) { if (styled.length >= 3) break; if (!styled.includes(d)) styled.push(d); }
    const sketch = designs.find((d) => (d.reference_count ?? 0) > 0) ?? designs.find((d) => d !== main) ?? main;
    return { main, styled, sketch };
  }, [designs]);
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
    const onVis = () => {
      if (document.hidden) { hidden = true; return; }
      hidden = false;
      start = performance.now() - last * 1000; // resume where we left off — no drift, no jump
    };
    document.addEventListener('visibilitychange', onVis);

    const apply = (t: number) => {
      const f = frameAt(t);
      const narrow = window.innerWidth < 640;
      reserveRef.current = narrow ? 0.5 : 0.42;
      const OFF = narrow ? 8 : 12;
      const spinK = reduced ? 0 : 1;

      // ---- single product motion
      const o = offsetRef.current;
      o.x = 0; o.y = 0; o.spin = 0; o.scale = 1;
      if (t < 1.6) o.scale = 0.0001;
      else if (t < 2.9) {
        const k = seg(t, 1.6, 2.9), e = easeOut(k);
        o.x = OFF * (1 - e); o.spin = -TAU * (1 - e) * spinK; o.scale = 0.8 + 0.2 * e;
      } else if (within(t, 32.3, 33)) {
        const e = easeIn(seg(t, 32.3, 33));
        o.x = -OFF * e; o.spin = TAU * 0.75 * e * spinK; o.scale = 1 - 0.15 * e;
      } else if (within(t, 33, 34.2)) {
        const e = easeOut(seg(t, 33, 34.2));
        o.x = OFF * (1 - e); o.spin = -TAU * (1 - e) * spinK; o.scale = 0.8 + 0.2 * e;
      } else if (t >= 35) {
        const e = easeIn(seg(t, 35, 35.5));
        o.y = -0.4 * e; o.scale = Math.max(0.0001, 1 - e);
      } else {
        // a slow breath so it never sits dead still
        o.y = Math.sin(t * 0.9) * 0.06;
        o.spin = Math.sin(t * 0.55) * 0.07 * spinK;
        // tiny lift as each new design lands
        const land = Math.max(
          1 - seg(t, 16.5, 17.4), 1 - seg(t, 30.9, 31.6),
          ...[0, 1, 2].map((i) => 1 - seg(t, 20.8 + 1.4 * i, 21.4 + 1.4 * i)),
        );
        if (land < 1 && land > 0) o.scale = 1 + 0.04 * Math.sin(land * Math.PI);
      }

      // ---- finale
      zRef.current = f.phase === 'converge' ? 12 : 10;
      convergeScaleRef.current = 1 - 0.9999 * easeIn(seg(t, 39.2, 39.9));
      const cp = Math.round(easeInOut(seg(t, 35.5, 38)) * 100) / 100;
      if (cp !== lastCP && f.phase === 'converge') { lastCP = cp; setConvergeP(cp); }

      // ---- prompt typing (DOM, no re-render)
      const prompt = castRef.current.main?.prompt?.trim() || FALLBACK_PROMPT;
      let text = '';
      if (within(t, 6.5, 35)) {
        const k = seg(t, 7.3, 11.3);
        // human cadence: slightly slower at the start, quicker mid-word
        const n = Math.floor(easeInOut(k) * 0.15 * prompt.length + k * 0.85 * prompt.length);
        text = t < 11.3 ? prompt.slice(0, Math.min(prompt.length, n)) : prompt;
      }
      if (typedRef.current && typedRef.current.textContent !== text) typedRef.current.textContent = text;

      // ---- progress ring: eases to 95%, then completes
      if (ringRef.current) {
        let p = 0;
        if (within(t, 13, 16.5)) p = t < 16 ? 0.95 * easeOut(seg(t, 13.2, 16)) : 0.95 + 0.05 * seg(t, 16, 16.3);
        else if (within(t, 29.9, 30.9)) p = easeOut(seg(t, 29.9, 30.8));
        ringRef.current.style.strokeDashoffset = String(106.8 * (1 - p));
      }

      // ---- sketch strokes
      if (drawRef.current) {
        const paths = drawRef.current.children;
        const windows: [number, number][] = [[26.6, 27.6], [27.6, 28.1], [28.1, 28.5]];
        for (let i = 0; i < paths.length; i++) {
          const [a, b] = windows[i] ?? [0, 0];
          (paths[i] as SVGPathElement).style.strokeDashoffset = String(1 - easeInOut(seg(t, a, b)));
        }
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
      case 'sketch': return cast.sketch?.image_url ?? null;
      default: return null;
    }
  };
  const designUrl = designFor(frame.design);
  const thumbUrl = frame.design === 'loader' || frame.design === 'none' ? null : designUrl;
  const styleOptions = [0, 1, 2].map((i) => cast.styled[i]?.style ?? ['synthwave', 'darkfeminine', 'retrofuturist'][i]);
  // keep the list honest: no style repeated in the menu
  for (let i = 0; i < 3; i++) if (styleOptions.indexOf(styleOptions[i]) !== i || styleOptions[i] === (cast.main?.style ?? 'inkpunk')) styleOptions[i] = ['synthwave', 'darkfeminine', 'retrofuturist', 'popart'].find((x) => !styleOptions.includes(x) && x !== cast.main?.style) ?? styleOptions[i];
  const styleLabel = frame.activeStyle >= 0 ? STYLE_LABELS[styleOptions[frame.activeStyle]] ?? 'Inkpunk' : STYLE_LABELS[cast.main?.style ?? 'inkpunk'] ?? 'Inkpunk';
  const cap = CAPTIONS[frame.caption];

  return (
    <section className="relative h-[100svh] w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <Canvas camera={{ position: [0, 0, 10], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: 'transparent' }}>
          <Suspense fallback={null}>
            <Scene frame={frame} designUrl={designUrl} convergeP={convergeP} rotationRef={rotationRef} zRef={zRef}
              offsetRef={offsetRef} convergeScaleRef={convergeScaleRef} reserveRef={reserveRef} />
          </Suspense>
        </Canvas>
      </div>

      <div className="absolute inset-x-0 bottom-5 z-20 flex flex-col items-center gap-3 px-4 sm:bottom-8 sm:gap-4">
        {/* Caption */}
        <div className="relative h-[2.6rem] w-full sm:h-[3.4rem]">
          <AnimatePresence>
            {cap && (
              <motion.div key={cap[1]}
                initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.5, ease: EASE }}
                className="absolute inset-x-0 bottom-0 flex items-baseline justify-center gap-2.5 text-center">
                <span className="font-display text-[10px] tracking-[0.3em] text-accent sm:text-xs">{cap[0]}</span>
                <h2 className="font-display text-[clamp(1.25rem,4.6vw,2.2rem)] font-medium leading-tight tracking-tight">{cap[1]}</h2>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Live UI — fixed-height stage so nothing ever shifts the CTA */}
        <div className="relative h-[10.5rem] w-full sm:h-[11.5rem]">
          <AnimatePresence>
            {frame.panel === 'picker' && (
              <motion.div key="picker" className="absolute inset-x-0 bottom-0 flex justify-center" initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.5, ease: EASE }}>
                <ProductPicker frame={frame} />
              </motion.div>
            )}
            {frame.panel === 'colors' && (
              <motion.div key="colors" className="absolute inset-x-0 bottom-0 flex justify-center" initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.5, ease: EASE }}>
                <ColorBar frame={frame} />
              </motion.div>
            )}
            {(frame.panel === 'prompt' || frame.panel === 'sketch') && (
              <motion.div key="prompt" className="absolute inset-x-0 bottom-0 flex justify-center" initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: 0.55, ease: EASE }}>
                <div className={`w-full max-w-xl transition-all duration-500 ${frame.panel === 'sketch' ? 'scale-95 opacity-0 blur-sm' : ''}`}>
                  <PromptCard frame={frame} styleLabel={styleLabel} styleOptions={styleOptions} mainStyle={cast.main?.style ?? 'inkpunk'} typedRef={typedRef} ringRef={ringRef} thumbUrl={thumbUrl} />
                </div>
                <AnimatePresence>
                  {frame.panel === 'sketch' && (
                    <div className="absolute inset-x-0 bottom-0 flex justify-center">
                      <SketchPad frame={frame} drawRef={drawRef} />
                    </div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
            {frame.panel === 'none' && (frame.caption === 'finale1' || frame.caption === 'finale2') && (
              <motion.div key={frame.caption} className="absolute inset-x-0 bottom-0 pb-2 text-center"
                initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, filter: 'blur(4px)' }} transition={{ duration: 0.6, ease: EASE }}>
                {frame.caption === 'finale1' ? (
                  <h2 className="font-display text-[clamp(1.6rem,6.4vw,3.4rem)] font-medium tracking-tight drop-shadow-[0_0_26px_hsl(var(--primary)/0.4)]">Your wish, our command.</h2>
                ) : (
                  <p className="font-display text-[clamp(1.25rem,5vw,2.6rem)] font-medium tracking-tight text-foreground/90 drop-shadow-[0_0_22px_hsl(var(--primary)/0.3)]">Select a product and manifest your creativity.</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Link to="/shop" className="btn-primary inline-flex items-center justify-center gap-2 relative z-30">
          <Wand2 className="w-4 h-4" /> Start Creating
        </Link>
      </div>
    </section>
  );
};

export default HomeScrollStory;
