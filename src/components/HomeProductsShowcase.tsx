import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Wand2, Sparkles, Shirt, Check } from "lucide-react";
import donkeyGuitar from "@/assets/donkey-guitar.png";

interface ProductDef {
  id: "bottle" | "tshirt" | "hoodie" | "cap";
  url: string;
  scale: number;
  yOffset: number;
  xPos: number;
  fromLeft: boolean;
  color: string;
  mobileXPos: number;
  mobileYOffset: number;
  mobileScale: number;
}

const PRODUCTS: ProductDef[] = [
  { id: "bottle", url: "/models/bottle-webshop.glb", scale: 10.0, yOffset: 0.2, xPos: -4.2, fromLeft: true, color: "#ffffff", mobileXPos: -1.3, mobileYOffset: -2.2, mobileScale: 7.5 },
  { id: "tshirt", url: "/models/tshirt_webshop.glb", scale: 4.5, yOffset: -1.0, xPos: -1.6, fromLeft: true, color: "#ec4899", mobileXPos: -1.3, mobileYOffset: 0.8, mobileScale: 3.2 },
  { id: "hoodie", url: "/models/hoodie-webshop.glb", scale: 4.2, yOffset: -1.0, xPos: 1.6, fromLeft: false, color: "#22d3ee", mobileXPos: 1.1, mobileYOffset: -1.8, mobileScale: 3.0 },
  { id: "cap", url: "/models/cap_webshop.glb", scale: 1.0, yOffset: 0.8, xPos: 4.2, fromLeft: false, color: "#231f20", mobileXPos: 1.6, mobileYOffset: 2.0, mobileScale: 0.8 },
];

const SPIN_REVOLUTIONS = 3;
const TYPED_PROMPT = "Donkey plays guitar";

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

interface SceneState {
  assemble: number; // 0 → 1 collection assembly
  s1: number; // step 1 sub-progress
  s2: number; // step 2 sub-progress
  s3: number; // step 3 sub-progress
  isMobile: boolean;
}

const ScrollContext = React.createContext<SceneState>({
  assemble: 0,
  s1: 0,
  s2: 0,
  s3: 0,
  isMobile: false,
});

/* ============================================================
   Non-cap products: assemble in, then fade & recede during steps
============================================================ */
const SpinningProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const ctx = React.useContext(ScrollContext);

  const clonedScene = useMemo(() => {
    const clone = scene.clone();
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const isPrint = m.name.toLowerCase().includes("print");
        if (isPrint) {
          m.visible = false;
          return;
        }
        const processMat = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const matName = std.name.toLowerCase();
          if (matName.includes("blackring")) {
            std.color.set("#000000");
            std.roughness = 0.5;
            std.metalness = 0;
          } else {
            std.color.set(product.color);
            std.map = null;
            std.roughness = 0.85;
            std.metalness = 0.05;
          }
          std.transparent = false;
          std.depthWrite = true;
          std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(processMat);
        else if (m.material) m.material = processMat(m.material);
      }
    });
    return clone;
  }, [scene, product.color]);

  useFrame(() => {
    if (!groupRef.current) return;
    const p = clamp(ctx.assemble);
    const eased = easeOutCubic(p);

    const targetX = isMobile ? product.mobileXPos : product.xPos;
    const targetY = isMobile ? product.mobileYOffset : product.yOffset;
    const targetScale = isMobile ? product.mobileScale : product.scale;

    const totalSpin = SPIN_REVOLUTIONS * Math.PI * 2;
    const direction = product.fromLeft ? 1 : -1;
    groupRef.current.rotation.y = direction * totalSpin * (1 - eased);

    const slideDistance = isMobile ? 5 : 8;
    const slideOffset = product.fromLeft ? -slideDistance : slideDistance;
    const xStart = targetX + slideOffset;

    // Recede away during step transitions (cap takes center)
    const recede = clamp(ctx.s1) * (isMobile ? 4 : 6);
    const recedeDir = product.fromLeft ? -1 : 1;

    groupRef.current.position.x = xStart + (targetX - xStart) * eased + recede * recedeDir;

    const bounce = Math.sin(eased * Math.PI) * 0.3;
    groupRef.current.position.y = targetY + bounce * (1 - eased);

    const s = targetScale * (0.3 + 0.7 * eased) * (1 - clamp(ctx.s1) * 0.4);
    groupRef.current.scale.setScalar(s);

    // Fade — assembly in + step 1 fade out
    const inOpacity = Math.min(1, eased * 2);
    const outOpacity = 1 - clamp(ctx.s1);
    const opacity = Math.min(inOpacity, outOpacity);
    const isFading = opacity < 0.99;
    groupRef.current.visible = opacity > 0.01;
    groupRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          if (std.transparent !== isFading) {
            std.transparent = isFading;
            std.needsUpdate = true;
          }
          std.opacity = isFading ? opacity : 1;
        });
      }
    });
  });

  return (
    <group ref={groupRef} position={[product.xPos, product.yOffset, 0]} scale={product.scale}>
      <primitive object={clonedScene} />
    </group>
  );
};

/* ============================================================
   Cap — assembles like the others, then glides to center,
   does choreography, and reveals donkey print via glitch
============================================================ */
const CapStage = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const printMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const ctx = React.useContext(ScrollContext);

  const donkeyTex = useMemo(() => {
    const t = new THREE.TextureLoader().load(donkeyGuitar);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const isPrint = m.name.toLowerCase().includes("print");
      if (isPrint) {
        const shader = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: donkeyTex },
            uProgress: { value: 0 },
            uTime: { value: 0 },
          },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            uniform float uProgress;
            uniform float uTime;
            varying vec2 vUv;
            float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
            void main() {
              if (uProgress <= 0.001) discard;
              vec2 uv = vUv;
              float glitch = smoothstep(0.0, 0.6, uProgress) * (1.0 - smoothstep(0.55, 1.0, uProgress));
              float band = step(0.5, fract(uv.y * 18.0 + uTime * 2.0));
              float shift = (rand(vec2(floor(uv.y*30.0), floor(uTime*8.0))) - 0.5) * 0.08 * glitch;
              vec2 uvR = uv + vec2(shift, 0.0);
              vec2 uvB = uv - vec2(shift, 0.0);
              float r = texture2D(uMap, uvR).r;
              float g = texture2D(uMap, uv).g;
              float b = texture2D(uMap, uvB).b;
              float a = texture2D(uMap, uv).a;
              vec3 col = vec3(r, g, b);
              col += band * glitch * 0.25;
              float alpha = a * smoothstep(0.0, 0.25, uProgress);
              if (alpha < 0.02) discard;
              gl_FragColor = vec4(col, alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
        });
        printMatRef.current = shader;
        m.material = shader;
        m.visible = true;
        return;
      }
      const processMat = (mat: THREE.Material) => {
        const std = (mat as THREE.MeshStandardMaterial).clone();
        const matName = std.name.toLowerCase();
        if (matName.includes("blackring")) {
          std.color.set("#000000");
          std.roughness = 0.5;
        } else {
          std.color.set(product.color);
          std.map = null;
          std.roughness = 0.85;
          std.metalness = 0.05;
        }
        std.transparent = false;
        std.depthWrite = true;
        std.needsUpdate = true;
        return std;
      };
      if (Array.isArray(m.material)) m.material = m.material.map(processMat) as any;
      else if (m.material) m.material = processMat(m.material);
    });
    return clone;
  }, [scene, donkeyTex, product.color]);

  useFrame((state) => {
    if (!groupRef.current) return;
    const { assemble, s1, s2, isMobile: mob } = ctx;

    // Assembly target (matches collection layout end-state)
    const assembleX = mob ? product.mobileXPos : product.xPos;
    const assembleY = mob ? product.mobileYOffset : product.yOffset;
    const assembleScale = mob ? product.mobileScale : product.scale;

    // Center target (Step 1+)
    const centerX = 0;
    const centerY = mob ? 0 : -0.2;
    const centerScale = mob ? 1.6 : 2.2;

    const aEase = easeOutCubic(clamp(assemble));
    const slideDistance = mob ? 5 : 8;
    const slideOffset = product.fromLeft ? -slideDistance : slideDistance;
    const xStart = assembleX + slideOffset;
    const baseX = xStart + (assembleX - xStart) * aEase;
    const baseY = assembleY + Math.sin(aEase * Math.PI) * 0.3 * (1 - aEase);
    const baseScale = assembleScale * (0.3 + 0.7 * aEase);

    // Step 1: glide to center
    const e1 = easeInOutCubic(s1);
    const x = baseX + (centerX - baseX) * e1;
    const y = baseY + (centerY - baseY) * e1;
    const scl = baseScale + (centerScale - baseScale) * e1;
    groupRef.current.position.x = x;
    groupRef.current.position.y = y;

    // Step 2: choreography
    const spin = easeInOutCubic(clamp(s2 * 1.3)) * Math.PI * 2;
    const tilt = Math.sin(s2 * Math.PI) * 0.45;
    const hover = Math.sin(state.clock.elapsedTime * 1.2) * 0.05 * s2;

    // Assembly spin (continues from products' assembly)
    const totalSpin = SPIN_REVOLUTIONS * Math.PI * 2;
    const direction = product.fromLeft ? 1 : -1;
    const assemblySpin = direction * totalSpin * (1 - aEase);

    groupRef.current.rotation.y = assemblySpin + spin;
    groupRef.current.rotation.x = tilt * 0.4;
    groupRef.current.rotation.z = tilt * 0.15;
    groupRef.current.position.y = y + hover;
    groupRef.current.scale.setScalar(scl);

    // Glitch print uniforms — reveal late in step 2, persist through step 3
    if (printMatRef.current) {
      const reveal = clamp((s2 - 0.4) / 0.6);
      const persist = ctx.s3 > 0 ? 1 : reveal;
      printMatRef.current.uniforms.uProgress.value = Math.max(reveal, persist);
      printMatRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }

    // Cap material opacity (assembly fade-in only; never fades out)
    const opacity = Math.min(1, aEase * 2);
    const isFading = opacity < 0.99;
    groupRef.current.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = mesh.name.toLowerCase();
      if (name.includes("print")) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.transparent !== isFading) {
          std.transparent = isFading;
          std.needsUpdate = true;
        }
        std.opacity = isFading ? opacity : 1;
      });
    });
  });

  return (
    <group ref={groupRef} position={[product.xPos, product.yOffset, 0]} scale={product.scale}>
      <primitive object={clonedScene} />
    </group>
  );
};

/* ============================================================
   Camera dolly
============================================================ */
const CameraRig = ({ isMobile, isTablet }: { isMobile: boolean; isTablet: boolean }) => {
  const { camera } = useThree();
  const ctx = React.useContext(ScrollContext);
  useFrame(() => {
    const baseZ = isTablet ? 16 : 12;
    const dollyIn = ctx.s2 * 2.5;
    const pullBack = ctx.s3 * 3;
    camera.position.z = baseZ - dollyIn + pullBack;
    camera.updateProjectionMatrix();
  });
  return null;
};

const HomeScene = ({ scrollState }: { scrollState: SceneState }) => {
  const { viewport, camera } = useThree();
  const isMobile = viewport.width < 8;
  const isTablet = !isMobile && viewport.width < 14;
  React.useEffect(() => {
    camera.position.z = isTablet ? 16 : 12;
    camera.updateProjectionMatrix();
  }, [camera, isTablet]);

  // Override the context's isMobile with the R3F-derived value
  const ctxValue = useMemo(
    () => ({ ...scrollState, isMobile }),
    [scrollState, isMobile]
  );

  const cap = PRODUCTS.find((p) => p.id === "cap")!;
  const others = PRODUCTS.filter((p) => p.id !== "cap");

  return (
    <ScrollContext.Provider value={ctxValue}>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.7} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.4} />
      <Environment preset="city" />
      <CameraRig isMobile={isMobile} isTablet={isTablet} />
      <group position={[0, isMobile ? 0 : -0.5, 0]}>
        <Suspense fallback={null}>
          {others.map((p) => (
            <SpinningProduct key={p.id} product={p} isMobile={isMobile} />
          ))}
          <CapStage product={cap} isMobile={isMobile} />
        </Suspense>
      </group>
    </ScrollContext.Provider>
  );
};

/* ============================================================
   Step caption overlay
============================================================ */
const STEPS = [
  { num: "01", label: "Imagine", desc: "Whisper your wish. Any design, any vibe.", icon: Wand2 },
  { num: "02", label: "Manifest", desc: "Jinn conjures it onto the garment in real time.", icon: Sparkles },
  { num: "03", label: "Wear it", desc: "Add to cart. The wish is yours.", icon: Shirt },
];

const StepCaptions = ({ s1, s2, s3 }: { s1: number; s2: number; s3: number }) => {
  if (s1 < 0.05) return null;
  const active = s3 > 0.05 ? 2 : s2 > 0.05 ? 1 : 0;
  const step = STEPS[active];
  return (
    <div className="absolute top-8 md:top-16 left-0 right-0 z-20 pointer-events-none px-6">
      <div className="container mx-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={active}
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 30 }}
            transition={{ duration: 0.5 }}
            className="max-w-md"
          >
            <div className="flex items-baseline gap-4 mb-2">
              <span className="text-6xl md:text-8xl font-display text-gradient-violet leading-none">
                {step.num}
              </span>
              <span className="text-xl md:text-2xl font-display uppercase tracking-[0.2em]">
                {step.label}
              </span>
            </div>
            <p className="text-muted-foreground text-base md:text-lg max-w-sm">{step.desc}</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

/* ============================================================
   Floating UI cards
============================================================ */
const PromptCard = ({ s1, s2 }: { s1: number; s2: number }) => {
  const visible = s1 > 0.2 && s2 < 0.4;
  const typed = TYPED_PROMPT.slice(
    0,
    Math.floor(clamp((s1 - 0.3) / 0.5) * TYPED_PROMPT.length)
  );
  const generatePulse = s1 > 0.85;
  const pressed = s1 > 0.95 || s2 > 0;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.9 }}
          transition={{ duration: 0.4 }}
          className="absolute z-20 right-6 md:right-16 top-1/2 -translate-y-1/2 w-[300px] md:w-[360px] pointer-events-none"
        >
          <div className="glass-card rounded-2xl p-5 border border-border/50 backdrop-blur-xl">
            <div className="flex items-center gap-2 mb-3 text-xs uppercase tracking-widest text-muted-foreground">
              <Wand2 className="w-3.5 h-3.5 text-primary" />
              AI Design Generator
            </div>
            <div className="bg-secondary/40 rounded-lg px-4 py-3 mb-4 min-h-[60px] text-sm md:text-base font-mono text-foreground">
              {typed}
              <span className="inline-block w-[2px] h-4 bg-primary ml-0.5 align-middle animate-pulse" />
            </div>
            <button
              className={`w-full h-11 rounded-full font-display tracking-wide text-sm transition-all ${
                pressed
                  ? "bg-jinn-violet-glow scale-95 shadow-glow-violet"
                  : generatePulse
                  ? "bg-gradient-to-r from-jinn-violet to-jinn-violet-glow shadow-glow-violet animate-pulse"
                  : "bg-gradient-to-r from-jinn-violet to-jinn-violet-glow opacity-90"
              } text-primary-foreground inline-flex items-center justify-center gap-2`}
            >
              <Sparkles className="w-4 h-4" />
              {pressed ? "Conjuring…" : "Generate"}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const CartCard = ({ s3 }: { s3: number }) => {
  const visible = s3 > 0.1;
  const pressed = s3 > 0.7;
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.5 }}
          className="absolute z-20 right-6 md:right-16 top-1/2 -translate-y-1/2 w-[300px] md:w-[340px]"
        >
          <div className="glass-card rounded-2xl p-5 border border-border/50 backdrop-blur-xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="font-display text-lg">Ember Cap</div>
                <div className="text-xs text-muted-foreground uppercase tracking-widest">
                  Donkey Plays Guitar
                </div>
              </div>
              <div className="text-xl font-display text-gradient-violet">€34</div>
            </div>
            <Link to="/shop" className="block">
              <button
                className={`w-full h-12 rounded-full font-display tracking-wide text-sm transition-all inline-flex items-center justify-center gap-2 ${
                  pressed
                    ? "bg-jinn-ember scale-95 shadow-glow-ember text-primary-foreground"
                    : "bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground hover:scale-105 shadow-glow-ember"
                }`}
              >
                {pressed ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                {pressed ? "Added to Cart" : "Add to Cart"}
              </button>
            </Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/* ============================================================
   Main section
============================================================ */
const HomeProductsShowcase = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setScrollProgress(latest);
  });

  // Timeline (single continuous scroll):
  //   0.00 – 0.20   →  assembly (collection)
  //   0.20 – 0.35   →  hold the collection
  //   0.35 – 0.50   →  Step 1 (cap centers, prompt UI types)
  //   0.50 – 0.70   →  Step 2 (choreography + glitch print)
  //   0.70 – 0.90   →  Step 3 (cart UI + click)
  const assemble = clamp(scrollProgress / 0.2);
  const s1 = clamp((scrollProgress - 0.35) / 0.15);
  const s2 = clamp((scrollProgress - 0.5) / 0.2);
  const s3 = clamp((scrollProgress - 0.7) / 0.2);

  const sceneState: SceneState = { assemble, s1, s2, s3, isMobile: false };

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden"
      style={{ minHeight: "300vh" }}
    >
      <div className="px-5 md:px-12 lg:px-20 pt-12 md:pt-24 pb-4">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center text-2xl sm:text-3xl md:text-5xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em] mb-4"
        >
          The Collection
        </motion.h2>
      </div>

      {/* Sticky stage holds the canvas + UI overlays for the full timeline */}
      <div className="sticky top-0 h-screen w-full">
        <Canvas
          camera={{ position: [0, 0, 12], fov: 35 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true }}
          style={{ background: "transparent" }}
        >
          <Suspense fallback={null}>
            <HomeScene scrollState={sceneState} />
          </Suspense>
        </Canvas>

        <StepCaptions s1={s1} s2={s2} s3={s3} />
        <PromptCard s1={s1} s2={s2} />
        <CartCard s3={s3} />

        {/* Initial CTA — only while still in collection-assembly phase */}
        <AnimatePresence>
          {s1 < 0.05 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.4 }}
              className="absolute bottom-8 left-0 right-0 z-20 flex justify-center pointer-events-none"
            >
              <div className="pointer-events-auto">
                <Button asChild variant="jinn" size="lg">
                  <Link to="/shop">
                    <ShoppingBag className="w-5 h-5" />
                    Shop the Collection
                  </Link>
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Step progress dots */}
        {s1 > 0.05 && (
          <div className="absolute left-6 md:left-12 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-3">
            {[s1, s2, s3].map((s, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all duration-300 ${
                  s > 0.5 ? "bg-primary scale-150 shadow-glow-violet" : "bg-foreground/30"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default HomeProductsShowcase;

PRODUCTS.forEach((p) => useGLTF.preload(p.url));
