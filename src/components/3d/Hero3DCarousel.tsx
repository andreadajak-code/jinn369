import React, { Suspense, useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, Environment, Html } from '@react-three/drei';
import * as THREE from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { Sparkles, Image as ImageIcon } from 'lucide-react';

const NO_COLOR_CYCLE = new Set(['cap']);

type ProductId = 'tshirt' | 'hoodie' | 'cap' | 'bottle';

interface ProductDef {
  id: ProductId;
  url: string;
  scale: number;
  yOffset: number;
}

const PRODUCTS: ProductDef[] = [
  { id: 'tshirt', url: '/models/tshirt_webshop.glb', scale: 5.6, yOffset: -0.8 },
  { id: 'hoodie', url: '/models/hoodie-webshop.glb', scale: 4.28, yOffset: -0.8 },
  { id: 'cap', url: '/models/cap_webshop.glb', scale: 1.33, yOffset: 0.4 },
  { id: 'bottle', url: '/models/bottle-webshop.glb', scale: 12.6, yOffset: -0.4 },
];

// Carousel order: 2 per product
// Mixed order — never two of the same product back-to-back, 2 each across 8 slots
const CAROUSEL_PRODUCTS: ProductId[] = ['tshirt', 'cap', 'hoodie', 'bottle', 'tshirt', 'cap', 'hoodie', 'bottle'];

const CYCLE_INTERVAL = 5000;
const GLITCH_OUT_MS = 350;
const GLITCH_IN_MS = 350;
const GAP_MS = 80;

const APPAREL_COLORS = ['#231f20', '#d1d5db', '#7c3aed', '#ff6a00', '#4c1d95', '#cbd5e1', '#1a1a2e', '#f5f0e6', '#ffffff'];

interface ShowcaseItem {
  slot: number;
  generation_id: string;
  prompt: string | null;
  style: string | null;
  model: string;
  image_url: string;
  original_image_url: string | null;
  reference_image_urls: string[] | null;
  reference_count: number;
}

// Apply per-product UV transforms — front and back use different settings (mirrors ShopScene)
const applyPrintUVs = (tex: THREE.Texture, productId: ProductId, isBack: boolean) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.center.set(0.5, 0.5);

  if (isBack) {
    tex.flipY = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (productId === 'hoodie') {
      tex.repeat.set(-7.26, 7.26);
      tex.offset.set(-0.28, 1.90);
    } else if (productId === 'tshirt') {
      tex.repeat.set(5.31, 5.31);
      tex.offset.set(-0.25, 0.15);
    } else {
      tex.repeat.set(-1, 1);
      tex.offset.set(0, 0);
    }
    tex.needsUpdate = true;
    return;
  }

  if (productId === 'hoodie') {
    tex.flipY = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(24.4, 24.4);
    tex.offset.set(0.21, -0.37);
  } else if (productId === 'cap') {
    tex.flipY = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(7.28, 7.28);
    tex.offset.set(0, 0.78);
  } else if (productId === 'tshirt') {
    tex.flipY = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.4, -3.4);
    tex.offset.set(-1.05, 3.00);
  } else if (productId === 'bottle') {
    tex.flipY = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(6.25, 6.25);
    tex.offset.set(-0.3, 0.18);
  }
  tex.needsUpdate = true;
};

const HeroModel = ({
  product,
  color,
  designUrl,
  transitionProgress,
  rotationRef,
  isPrimary,
}: {
  product: ProductDef;
  color: string;
  designUrl: string | null;
  transitionProgress: number;
  rotationRef: React.MutableRefObject<number>;
  isPrimary?: boolean;
}) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const bodyMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const printMatsRef = useRef<{ mat: THREE.MeshStandardMaterial; isBack: boolean }[]>([]);
  const glitchUniformsRef = useRef<{ uGlitch: { value: number }; uTime: { value: number }; uOpacity: { value: number } }[]>([]);
  const timeRef = useRef(0);

  const clonedScene = useMemo(() => {
    const clone = scene.clone();
    bodyMatsRef.current = [];
    printMatsRef.current = [];
    glitchUniformsRef.current = [];

    clone.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const m = child as THREE.Mesh;
      const name = m.name.toLowerCase();
      const isPrint = name.includes('print');

      if (isPrint) {
        // Print mesh — front and back both receive the design for hoodie & tshirt
        const isBack = name.includes('back');
        const showBack = isBack && (product.id === 'hoodie' || product.id === 'tshirt');
        if (isBack && !showBack) {
          m.visible = false;
          return;
        }
        m.visible = true;
        m.renderOrder = 1;
        const processPrint = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          std.color.set('#ffffff');
          std.transparent = true;
          std.opacity = 0;
          std.toneMapped = false;
          std.roughness = 1;
          std.metalness = 0;
          std.depthWrite = false;
          std.polygonOffset = true;
          std.polygonOffsetFactor = -1;
          std.polygonOffsetUnits = -1;
          std.map = null;
          std.needsUpdate = true;
          printMatsRef.current.push({ mat: std, isBack });
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(processPrint);
        else if (m.material) m.material = processPrint(m.material);
        return;
      }

      const processMat = (mat: THREE.Material) => {
        const std = (mat as THREE.MeshStandardMaterial).clone();
        const matName = std.name.toLowerCase();
        if (matName.includes('blackring')) {
          std.color.set('#000000');
          std.roughness = 0.5;
          std.metalness = 0;
        } else if (NO_COLOR_CYCLE.has(product.id)) {
          // Preserve baked texture and original color (matches shop behavior)
          std.roughness = 0.85;
          std.metalness = 0.05;
        } else {
          std.color.set(color);
          std.map = null;
          std.roughness = 0.85;
          std.metalness = 0.05;
        }
        std.opacity = 1;
        std.transparent = false;
        std.depthWrite = true;

        const uniforms = { uGlitch: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 } };
        glitchUniformsRef.current.push(uniforms);

        std.onBeforeCompile = (shader) => {
          shader.uniforms.uGlitch = uniforms.uGlitch;
          shader.uniforms.uTime = uniforms.uTime;
          shader.uniforms.uOpacity = uniforms.uOpacity;

          shader.vertexShader = shader.vertexShader.replace(
            '#include <common>',
            `#include <common>
            uniform float uGlitch;
            uniform float uTime;
            float heroRand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }`
          );
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            if (uGlitch > 0.01) {
              float sliceY = floor(transformed.z * 12.0 + uTime * 15.0);
              float sr = heroRand(vec2(sliceY, uTime * 2.0));
              if (sr > 0.85) {
                transformed.x += (sr - 0.85) * 0.8 * uGlitch * sin(uTime * 30.0);
              }
              transformed.y += sin(transformed.z * 20.0 + uTime * 10.0) * 0.005 * uGlitch;
            }`
          );

          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <common>',
            `#include <common>
            uniform float uGlitch;
            uniform float uTime;
            uniform float uOpacity;`
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
            if (uGlitch > 0.01) {
              float shift = uGlitch * 0.05;
              gl_FragColor.r += shift;
              gl_FragColor.b -= shift;
              float scanline = sin(gl_FragCoord.y * 1.5 + uTime * 8.0) * 0.5 + 0.5;
              scanline = pow(scanline, 12.0) * uGlitch * 0.12;
              gl_FragColor.rgb += vec3(scanline);
            }
            gl_FragColor.a *= uOpacity;`
          );
        };

        std.needsUpdate = true;
        bodyMatsRef.current.push(std);
        return std;
      };

      if (Array.isArray(m.material)) m.material = m.material.map(processMat);
      else if (m.material) m.material = processMat(m.material);
    });
    return clone;
  }, [scene, product.id]);

  // Update body color
  useEffect(() => {
    bodyMatsRef.current.forEach(mat => {
      if (!mat.name.toLowerCase().includes('blackring')) {
        mat.color.set(color);
        mat.needsUpdate = true;
      }
    });
  }, [color]);

  // Load design texture on print mesh — separate front and back textures with their own UVs
  useEffect(() => {
    if (!designUrl) {
      printMatsRef.current.forEach(({ mat }) => {
        mat.map = null;
        mat.opacity = 0;
        mat.needsUpdate = true;
      });
      return;
    }
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    let cancelled = false;
    loader.load(designUrl, (baseTex) => {
      if (cancelled) return;
      printMatsRef.current.forEach(({ mat, isBack }) => {
        const tex = baseTex.clone();
        tex.image = baseTex.image;
        applyPrintUVs(tex, product.id, isBack);
        mat.map = tex;
        mat.opacity = 1;
        mat.needsUpdate = true;
      });
    });
    return () => { cancelled = true; };
  }, [designUrl, product.id]);

  // Base Y rotation so the print-area faces the camera
  const baseYRotation = useMemo(() => {
    // hoodie & tshirt: print is on the BACK mesh visible to camera; rotate 180°
    if (product.id === 'hoodie' || product.id === 'tshirt') return Math.PI;
    return 0;
  }, [product.id]);

  useFrame((_, delta) => {
    timeRef.current += delta;

    // Smoothly ease group rotation toward base + mouse tilt (driven via rotationRef from scene)
    if (groupRef.current) {
      const targetY = baseYRotation + rotationRef.current;
      const targetX = (rotationRef as any).xTilt ?? 0;
      groupRef.current.rotation.y += (targetY - groupRef.current.rotation.y) * Math.min(1, delta * 6);
      groupRef.current.rotation.x += (targetX - groupRef.current.rotation.x) * Math.min(1, delta * 6);
    }

    const opacity = 1 - transitionProgress;
    const isFading = opacity < 0.99;
    glitchUniformsRef.current.forEach(u => {
      u.uGlitch.value = transitionProgress;
      u.uTime.value = timeRef.current;
      u.uOpacity.value = opacity;
    });

    bodyMatsRef.current.forEach((mat) => {
      const nextTransparent = isFading;
      if (mat.transparent !== nextTransparent) {
        mat.transparent = nextTransparent;
        mat.needsUpdate = true;
      }
    });

    // Print mesh fades with body
    printMatsRef.current.forEach(({ mat }) => {
      if (mat.map) mat.opacity = opacity;
    });
  });

  return (
    <group ref={groupRef} scale={product.scale} position={[0, product.yOffset, 0]}>
      <primitive object={clonedScene} />
    </group>
  );
};

interface CycleState {
  productId: ProductId;
  color: string;
  design: ShowcaseItem | null;
  index: number;
}

const HeroCarouselScene = ({
  designs,
  onCycleChange,
}: {
  designs: ShowcaseItem[];
  onCycleChange: (item: ShowcaseItem | null) => void;
}) => {
  const buildState = useCallback((idx: number): CycleState => {
    const productId = CAROUSEL_PRODUCTS[idx % CAROUSEL_PRODUCTS.length];
    const design = designs[idx % Math.max(designs.length, 1)] ?? null;
    return {
      productId,
      design,
      color: APPAREL_COLORS[Math.floor(Math.random() * APPAREL_COLORS.length)],
      index: idx,
    };
  }, [designs]);

  const [current, setCurrent] = useState<CycleState>(() => buildState(0));
  const [transition, setTransition] = useState(0);
  const transitionRef = useRef(0);
  const phaseRef = useRef<'idle' | 'glitch-out' | 'gap' | 'glitch-in'>('idle');
  const nextIdx = useRef(1);
  const sharedRotation = useRef(0) as React.MutableRefObject<number> & { xTilt?: number };
  const pendingNext = useRef<CycleState | null>(null);

  // Pointer / touch tilt — works for mouse, touch, and pen via Pointer Events.
  // On touch devices we also gently auto-sway when the user isn't touching, so the model still tilts.
  useEffect(() => {
    let lastInteractionAt = 0;
    let rafId = 0;

    const setFromClient = (clientX: number, clientY: number) => {
      const nx = (clientX / window.innerWidth) * 2 - 1;
      const ny = (clientY / window.innerHeight) * 2 - 1;
      sharedRotation.current = nx * 0.25;
      (sharedRotation as any).xTilt = ny * 0.15;
      lastInteractionAt = performance.now();
    };

    const handlePointer = (e: PointerEvent) => setFromClient(e.clientX, e.clientY);
    const handleTouch = (e: TouchEvent) => {
      const t = e.touches[0] ?? e.changedTouches[0];
      if (t) setFromClient(t.clientX, t.clientY);
    };

    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('touchstart', handleTouch, { passive: true });
    window.addEventListener('touchmove', handleTouch, { passive: true });

    // Idle auto-sway for touch-only devices (no hover capability)
    const isTouchOnly = typeof window !== 'undefined'
      && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

    if (isTouchOnly) {
      const start = performance.now();
      const tick = () => {
        const now = performance.now();
        // Only sway if user hasn't interacted in the last 800ms
        if (now - lastInteractionAt > 800) {
          const t = (now - start) / 1000;
          sharedRotation.current = Math.sin(t * 0.8) * 0.18;
          (sharedRotation as any).xTilt = Math.sin(t * 0.6 + 1.2) * 0.08;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('touchstart', handleTouch);
      window.removeEventListener('touchmove', handleTouch);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Notify parent on initial mount
  useEffect(() => { onCycleChange(current.design); }, []); // eslint-disable-line

  // When designs arrive after mount, hydrate the current slot if it's empty
  useEffect(() => {
    if (designs.length === 0) return;
    if (current.design) return;
    const hydrated = buildState(current.index);
    setCurrent(hydrated);
    onCycleChange(hydrated.design);
    // eslint-disable-next-line
  }, [designs.length]);

  useEffect(() => {
    const interval = setInterval(() => {
      const idx = nextIdx.current;
      nextIdx.current = idx + 1;
      pendingNext.current = buildState(idx);
      phaseRef.current = 'glitch-out';
      transitionRef.current = 0;
    }, CYCLE_INTERVAL);
    return () => clearInterval(interval);
  }, [buildState]);

  useFrame((_, delta) => {
    if (phaseRef.current === 'glitch-out') {
      transitionRef.current = Math.min(1, transitionRef.current + delta / (GLITCH_OUT_MS / 1000));
      setTransition(transitionRef.current);
      if (transitionRef.current >= 1) { phaseRef.current = 'gap'; transitionRef.current = 0; }
    } else if (phaseRef.current === 'gap') {
      transitionRef.current += delta * 1000;
      if (transitionRef.current >= GAP_MS) {
        if (pendingNext.current) {
          setCurrent(pendingNext.current);
          onCycleChange(pendingNext.current.design);
          pendingNext.current = null;
        }
        phaseRef.current = 'glitch-in';
        transitionRef.current = 0;
        setTransition(1);
      }
    } else if (phaseRef.current === 'glitch-in') {
      transitionRef.current = Math.min(1, transitionRef.current + delta / (GLITCH_IN_MS / 1000));
      setTransition(1 - transitionRef.current);
      if (transitionRef.current >= 1) { phaseRef.current = 'idle'; transitionRef.current = 0; setTransition(0); }
    }
  });

  const product = PRODUCTS.find(p => p.id === current.productId)!;

  return (
    <>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 5, 5]} angle={0.3} penumbra={1} intensity={0.6} />
      <Environment preset="city" />
      <group position={[0, -1.8, 0]}>
        <Suspense fallback={null}>
          <HeroModel
            product={product}
            color={current.color}
            designUrl={current.design?.image_url ?? null}
            transitionProgress={transition}
            rotationRef={sharedRotation}
            isPrimary
          />
        </Suspense>
      </group>
      <InScenePromptCard item={current.design} transitionProgress={transition} />
    </>
  );
};

const InScenePromptCard = ({
  item,
  transitionProgress,
}: {
  item: ShowcaseItem | null;
  transitionProgress: number;
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const tRef = useRef(Math.random() * 10);

  useFrame((_, delta) => {
    tRef.current += delta;
    if (groupRef.current) {
      // Slight bob + wobble
      groupRef.current.position.y = -3.4 + Math.sin(tRef.current * 1.2) * 0.08;
      groupRef.current.rotation.z = Math.sin(tRef.current * 0.7) * 0.025;
      groupRef.current.rotation.x = Math.sin(tRef.current * 0.9 + 1.2) * 0.04;
    }
  });

  if (!item) return null;
  const opacity = 1 - transitionProgress;
  const glitchShift = (Math.random() - 0.5) * transitionProgress * 8;

  return (
    <group ref={groupRef} position={[0, -3.4, 0]}>
      <Html
        center
        distanceFactor={6}
        transform
        sprite
        style={{
          opacity,
          transform: `translateX(${glitchShift}px)`,
          filter: transitionProgress > 0.05 ? `blur(${transitionProgress * 4}px)` : 'none',
          pointerEvents: 'none',
        }}
      >
        <DesignInfoCard item={item} />
      </Html>
    </group>
  );
};


const DesignInfoCard = ({ item }: { item: ShowcaseItem | null }) => {
  if (!item) return null;
  const refUrl = (item.reference_image_urls && item.reference_image_urls[0]) || item.original_image_url;
  const hasReference = item.reference_count > 0 && !!refUrl;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={item.generation_id}
        initial={{ opacity: 0, y: 16, filter: 'blur(8px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none flex items-stretch gap-3 max-w-[92vw] sm:max-w-md"
      >
        {hasReference && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="shrink-0"
          >
            <div className="w-[5.2rem] h-[5.2rem] sm:w-[6.5rem] sm:h-[6.5rem] rounded-xl overflow-hidden border border-border/40 bg-card/60 backdrop-blur-md shadow-[0_0_20px_hsl(var(--primary)/0.25)]">
              <img
                src={refUrl!}
                alt="Reference"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
            <div className="flex items-center justify-center gap-1 mt-1 text-[9px] uppercase tracking-wider text-muted-foreground">
              <ImageIcon className="w-2.5 h-2.5" /> ref
            </div>
          </motion.div>
        )}

        <div className="glass-card rounded-2xl px-4 py-3 backdrop-blur-xl border border-border/40 shadow-[0_8px_32px_hsl(var(--background)/0.6)] flex-1 min-w-0">
          {item.style && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex items-center gap-1.5 mb-1.5"
            >
              <Sparkles className="w-3 h-3 text-primary" />
              <span className="text-[10px] uppercase tracking-[0.18em] font-display text-primary">
                {item.style}
              </span>
            </motion.div>
          )}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="flex items-baseline gap-2 min-w-0"
          >
            <span className="shrink-0 text-[10px] uppercase tracking-[0.18em] font-display text-accent">
              Wish:
            </span>
            <p className="text-[0.9rem] sm:text-[1.05rem] text-foreground/90 line-clamp-2 italic min-w-0">
              "{item.prompt || 'A wish made manifest'}"
            </p>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

const Hero3DCarousel = () => {
  const [designs, setDesigns] = useState<ShowcaseItem[]>([]);
  const [activeItem, setActiveItem] = useState<ShowcaseItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc('get_hero_showcase');
      if (cancelled || error || !data) return;
      setDesigns(data as ShowcaseItem[]);
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="w-full h-full relative">
      {/* Canvas overflows container vertically so the model isn't cropped, while wrapper stays put */}
      <div
        className="absolute left-0 right-0 pointer-events-none"
        style={{ top: '-25vh', bottom: '-10vh' }}
      >
        <Canvas
          camera={{ position: [0, 0, 10], fov: 35 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true }}
          style={{ background: 'transparent', pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <HeroCarouselScene designs={designs} onCycleChange={setActiveItem} />
          </Suspense>
        </Canvas>
      </div>

      {/* Floating info overlay */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-3 sm:bottom-6 z-10 w-full flex justify-center px-4">
        <DesignInfoCard item={activeItem} />
      </div>
    </div>
  );
};

PRODUCTS.forEach((p) => useGLTF.preload(p.url));

export default Hero3DCarousel;
