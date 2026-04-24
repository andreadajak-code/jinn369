import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Sparkles, Wand2, ShoppingBag, Check } from "lucide-react";
import donkeyDesign from "@/assets/donkey-guitar-design.png";

/* ============================================================
   ONE pinned section that drives:
   PHASE 1 (intro 0 → 0.20): all 4 products fly in & spin into resting positions (the original collection animation)
   PHASE 2 (0.20 → 0.35):    bottle/tee/hoodie drift away & fade; cap glides to center & scales up
   PHASE 3 (0.35 → 0.55):    Step 1 — prompt input + "Donkey plays guitar" typed, generate clicked
   PHASE 4 (0.55 → 0.75):    Step 2 — cap goes crazy then settles, donkey design appears on print panel with glitch
   PHASE 5 (0.75 → 1.00):    Step 3 — add-to-cart UI appears and is clicked
============================================================ */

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
  driftX: number;
  driftY: number;
}

const PRODUCTS: ProductDef[] = [
  { id: "bottle", url: "/models/bottle-webshop.glb", scale: 10.0, yOffset: 0.2, xPos: -4.2, fromLeft: true, color: "#ffffff", mobileXPos: -1.3, mobileYOffset: -2.2, mobileScale: 7.5, driftX: -10, driftY: 4 },
  { id: "tshirt", url: "/models/tshirt_webshop.glb", scale: 4.5, yOffset: -1.0, xPos: -1.6, fromLeft: true, color: "#ec4899", mobileXPos: -1.3, mobileYOffset: 0.8, mobileScale: 3.2, driftX: -8, driftY: -6 },
  { id: "hoodie", url: "/models/hoodie-webshop.glb", scale: 4.2, yOffset: -1.0, xPos: 1.6, fromLeft: false, color: "#22d3ee", mobileXPos: 1.1, mobileYOffset: -1.8, mobileScale: 3.0, driftX: 8, driftY: -6 },
  { id: "cap", url: "/models/cap_webshop.glb", scale: 1.0, yOffset: 0.8, xPos: 4.2, fromLeft: false, color: "#231f20", mobileXPos: 1.6, mobileYOffset: 2.0, mobileScale: 0.8, driftX: 0, driftY: 0 },
];

const SPIN_REVOLUTIONS = 3;

/* progress windows — total section height controls feel; tuned for ~350vh */
const INTRO_END = 0.12;   // collection animation completes (quick)
const DRIFT_END = 0.22;   // others gone, cap centered
const STEP1_END = 0.48;   // big window so typing reads well
const STEP2_END = 0.74;   // crazy moves + glitch reveal

const ScrollContext = React.createContext<{ progress: number }>({ progress: 0 });

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, mn: number, mx: number) => Math.max(mn, Math.min(mx, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- Non-cap product: intro spin-in, then drift away ---------- */
const IntroAndDriftProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const ctx = React.useContext(ScrollContext);

  const cloned = useMemo(() => {
    const clone = scene.clone();
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.name.toLowerCase().includes("print")) { m.visible = false; return; }
        const proc = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const n = std.name.toLowerCase();
          if (n.includes("blackring")) { std.color.set("#000000"); std.roughness = 0.5; std.metalness = 0; }
          else { std.color.set(product.color); std.map = null; std.roughness = 0.85; std.metalness = 0.05; }
          std.transparent = true; std.depthWrite = true; std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(proc);
        else if (m.material) m.material = proc(m.material);
      }
    });
    return clone;
  }, [scene, product.color]);

  useFrame(() => {
    if (!groupRef.current) return;
    const p = clamp(ctx.progress, 0, 1);

    const restX = isMobile ? product.mobileXPos : product.xPos;
    const restY = isMobile ? product.mobileYOffset : product.yOffset;
    const restScale = isMobile ? product.mobileScale : product.scale;

    // PHASE 1: intro
    const introP = clamp(p / INTRO_END, 0, 1);
    const eased = 1 - Math.pow(1 - introP, 3);
    const totalSpin = SPIN_REVOLUTIONS * Math.PI * 2;
    const direction = product.fromLeft ? 1 : -1;
    const spinY = direction * totalSpin * (1 - eased);

    const slideDistance = isMobile ? 5 : 8;
    const slideOffset = product.fromLeft ? -slideDistance : slideDistance;
    const xStart = restX + slideOffset;
    const introX = xStart + (restX - xStart) * eased;
    const bounce = Math.sin(eased * Math.PI) * 0.3;
    const introY = restY + bounce * (1 - eased);
    const introScale = restScale * (0.3 + 0.7 * eased);

    // PHASE 2: drift away (after INTRO_END → DRIFT_END)
    const driftT = smoothstep(INTRO_END, DRIFT_END, p);

    const x = introX + product.driftX * driftT;
    const y = introY + product.driftY * driftT;
    const s = introScale * (1 - 0.3 * driftT);

    groupRef.current.position.set(x, y, 0);
    groupRef.current.rotation.y = spinY;
    groupRef.current.scale.setScalar(s);

    // opacity: fade in during intro, fade out during drift
    const introOpacity = Math.min(1, eased * 2);
    const opacity = Math.max(0, introOpacity * (1 - driftT));
    groupRef.current.visible = opacity > 0.01;
    groupRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.opacity = opacity;
          std.transparent = true;
          std.needsUpdate = true;
        });
      }
    });
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
    </group>
  );
};

/* ---------- The Cap: intro spin-in → moves to center → crazy moves → settles, with print decal ---------- */
const HeroCap = ({
  isMobile,
  printTexture,
  onPrintFrame,
}: {
  isMobile: boolean;
  printTexture: THREE.Texture | null;
  onPrintFrame: (info: { visible: boolean; screen: { x: number; y: number }; size: number } | null) => void;
}) => {
  const { scene } = useGLTF("/models/cap_webshop.glb");
  const groupRef = useRef<THREE.Group>(null);
  const printAnchorRef = useRef<THREE.Object3D>(null);
  const printMeshRef = useRef<THREE.Mesh | null>(null);
  const ctx = React.useContext(ScrollContext);
  const { camera, size } = useThree();

  const cloned = useMemo(() => {
    const clone = scene.clone();
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const isPrint = m.name.toLowerCase().includes("print");
        if (isPrint) {
          // Keep the print mesh in place but make it transparent until we reveal the design
          printMeshRef.current = m;
          const stdMat = new THREE.MeshStandardMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            roughness: 0.6,
            metalness: 0.0,
          });
          m.material = stdMat;
          return;
        }
        const proc = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const n = std.name.toLowerCase();
          if (n.includes("blackring")) { std.color.set("#000000"); std.roughness = 0.5; std.metalness = 0; }
          else { std.color.set("#231f20"); std.map = null; std.roughness = 0.85; std.metalness = 0.05; }
          std.transparent = true; std.depthWrite = true; std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(proc);
        else if (m.material) m.material = proc(m.material);
      }
    });
    return clone;
  }, [scene]);

  // Apply texture once loaded
  useEffect(() => {
    if (!printMeshRef.current || !printTexture) return;
    const mat = printMeshRef.current.material as THREE.MeshStandardMaterial;
    mat.map = printTexture;
    mat.needsUpdate = true;
  }, [printTexture]);

  const restX = isMobile ? PRODUCTS[3].mobileXPos : PRODUCTS[3].xPos;
  const restY = isMobile ? PRODUCTS[3].mobileYOffset : PRODUCTS[3].yOffset;
  const restScale = isMobile ? PRODUCTS[3].mobileScale : PRODUCTS[3].scale;
  const heroScale = isMobile ? 2.6 : 3.6;

  useFrame((state) => {
    if (!groupRef.current) return;
    const p = clamp(ctx.progress, 0, 1);

    // PHASE 1: intro spin-in (same as IntroAndDriftProduct)
    const introP = clamp(p / INTRO_END, 0, 1);
    const eased = 1 - Math.pow(1 - introP, 3);
    const totalSpin = SPIN_REVOLUTIONS * Math.PI * 2;
    const direction = PRODUCTS[3].fromLeft ? 1 : -1;
    const slideDistance = isMobile ? 5 : 8;
    const slideOffset = PRODUCTS[3].fromLeft ? -slideDistance : slideDistance;
    const xStart = restX + slideOffset;
    const introX = xStart + (restX - xStart) * eased;
    const bounce = Math.sin(eased * Math.PI) * 0.3;
    const introY = restY + bounce * (1 - eased);
    const introScale = restScale * (0.3 + 0.7 * eased);
    const introRotY = direction * totalSpin * (1 - eased);
    const introOpacity = Math.min(1, eased * 2);

    // PHASE 2: glide to center & scale up
    const moveT = smoothstep(INTRO_END, DRIFT_END, p);
    const centerY = isMobile ? 0.2 : 0.4;
    let x = lerp(introX, 0, moveT);
    let y = lerp(introY, centerY, moveT);
    let s = lerp(introScale, heroScale, moveT);
    let rotX = 0;
    let rotY = lerp(introRotY, Math.PI * 2, moveT);
    let rotZ = 0;

    // PHASE 3: idle float during step 1 (DRIFT_END → STEP1_END)
    if (p > DRIFT_END && p <= STEP1_END) {
      const t = state.clock.getElapsedTime();
      y += Math.sin(t * 1.5) * 0.08;
      rotY += Math.sin(t * 0.6) * 0.15;
    }

    // PHASE 4: crazy moves then settle facing camera (STEP1_END → STEP2_END)
    if (p > STEP1_END && p <= STEP2_END) {
      const local = (p - STEP1_END) / (STEP2_END - STEP1_END);
      const crazy = 1 - smoothstep(0.5, 1, local);
      const t = state.clock.getElapsedTime();
      rotY += crazy * (Math.sin(t * 6) * 1.2 + local * Math.PI * 4);
      rotX += crazy * Math.sin(t * 7) * 0.6;
      rotZ += crazy * Math.cos(t * 5) * 0.4;
      const settle = smoothstep(0.6, 1, local);
      rotX = lerp(rotX, -0.25, settle);
      rotY = lerp(rotY, 0, settle);
      rotZ = lerp(rotZ, 0, settle);
      s = lerp(s, heroScale * 1.15, settle);
    }

    // PHASE 5: hold (STEP2_END → 1)
    if (p > STEP2_END) {
      const t = state.clock.getElapsedTime();
      y += Math.sin(t * 1.2) * 0.05;
      rotX = -0.25;
      rotY = 0;
      rotZ = 0;
      s = heroScale * 1.15;
    }

    groupRef.current.position.set(x, y, 0);
    groupRef.current.scale.setScalar(s);
    groupRef.current.rotation.set(rotX, rotY, rotZ);

    // opacity fade in during intro
    groupRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m === printMeshRef.current) return; // handled separately
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.opacity = introOpacity;
          std.transparent = introOpacity < 0.99;
          std.needsUpdate = true;
        });
      }
    });

    // Print decal opacity: 0 until step 2 settle, then 1
    if (printMeshRef.current && printTexture) {
      const stepLocal = (p - STEP1_END) / (STEP2_END - STEP1_END);
      const printOpacity = clamp(smoothstep(0.55, 0.95, stepLocal), 0, 1);
      const mat = printMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = printOpacity;
      mat.needsUpdate = true;
    }

    // Project the print anchor to screen coords for the HTML glitch overlay
    if (printAnchorRef.current && p > STEP1_END && p < STEP2_END + 0.05) {
      const world = new THREE.Vector3();
      printAnchorRef.current.getWorldPosition(world);
      const projected = world.clone().project(camera);
      const sx = (projected.x * 0.5 + 0.5) * size.width;
      const sy = (-projected.y * 0.5 + 0.5) * size.height;
      const overlaySize = clamp(s * (isMobile ? 38 : 46), 80, 360);
      onPrintFrame({ visible: true, screen: { x: sx, y: sy }, size: overlaySize });
    } else {
      onPrintFrame(null);
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
      <object3D ref={printAnchorRef} position={[0, 0.15, 0.55]} />
    </group>
  );
};

/* ---------- Scene ---------- */
const Scene = ({
  scrollProgress,
  printTexture,
  onPrintFrame,
}: {
  scrollProgress: number;
  printTexture: THREE.Texture | null;
  onPrintFrame: (info: { visible: boolean; screen: { x: number; y: number }; size: number } | null) => void;
}) => {
  const { viewport, camera } = useThree();
  const isMobile = viewport.width < 8;
  const isTablet = !isMobile && viewport.width < 14;
  useEffect(() => {
    camera.position.z = isTablet ? 16 : 12;
    camera.updateProjectionMatrix();
  }, [camera, isTablet]);
  return (
    <ScrollContext.Provider value={{ progress: scrollProgress }}>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.7} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.4} />
      <Environment preset="city" />
      <group position={[0, isMobile ? 0 : -0.5, 0]}>
        <Suspense fallback={null}>
          {PRODUCTS.filter((p) => p.id !== "cap").map((p) => (
            <IntroAndDriftProduct key={p.id} product={p} isMobile={isMobile} />
          ))}
          <HeroCap isMobile={isMobile} printTexture={printTexture} onPrintFrame={onPrintFrame} />
        </Suspense>
      </group>
    </ScrollContext.Provider>
  );
};

/* ---------- UI overlays ---------- */
const StepBadge = React.forwardRef<HTMLDivElement, { n: number; title: string; desc: string }>(
  ({ n, title, desc }, ref) => (
    <div ref={ref} className="flex items-start gap-4">
      <div className="flex-shrink-0 w-12 h-12 rounded-full bg-gradient-to-br from-jinn-violet to-jinn-violet-glow flex items-center justify-center text-primary-foreground font-display text-xl shadow-glow-violet">
        {n}
      </div>
      <div>
        <h3 className="text-2xl md:text-3xl font-display mb-1">{title}</h3>
        <p className="text-muted-foreground text-sm md:text-base max-w-xs">{desc}</p>
      </div>
    </div>
  ),
);
StepBadge.displayName = "StepBadge";

const useTypewriter = (text: string, active: boolean, speed = 55) => {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!active) { setOut(""); return; }
    let i = 0;
    setOut("");
    const id = setInterval(() => {
      i++;
      setOut(text.slice(0, i));
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [active, text, speed]);
  return out;
};

const Step1Card = ({ progress }: { progress: number }) => {
  const visible = progress > DRIFT_END && progress < STEP1_END + 0.02;
  const typingActive = progress > DRIFT_END + 0.02 && progress < STEP1_END;
  const typed = useTypewriter("Donkey plays guitar", typingActive);
  const buttonPressed = progress > STEP1_END - 0.04 && progress < STEP1_END + 0.02;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.5 }}
          className="glass-card p-5 md:p-6 rounded-2xl border border-border/50 backdrop-blur-md w-[88vw] max-w-md pointer-events-none"
        >
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground mb-3">
            <Wand2 className="w-3.5 h-3.5" /> Imagine
          </div>
          <div className="bg-background/60 border border-border rounded-xl px-4 py-3 mb-3 font-mono text-sm md:text-base min-h-[2.75rem] flex items-center">
            <span>{typed}</span>
            <span className="ml-0.5 inline-block w-[2px] h-5 bg-foreground animate-pulse" />
          </div>
          <motion.button
            type="button"
            animate={{
              scale: buttonPressed ? 0.94 : 1,
              boxShadow: buttonPressed ? "0 0 30px hsl(var(--jinn-violet) / 0.7)" : "0 0 0 hsl(var(--jinn-violet) / 0)",
            }}
            transition={{ duration: 0.25 }}
            className="w-full bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground font-display rounded-full py-3 text-sm md:text-base flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" /> Generate
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const Step3Card = ({ progress }: { progress: number }) => {
  const visible = progress > STEP2_END;
  const buttonPressed = progress > 0.9;
  const added = progress > 0.95;
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.5 }}
          className="glass-card p-5 md:p-6 rounded-2xl border border-border/50 backdrop-blur-md w-[88vw] max-w-md pointer-events-none"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Ember Cap</div>
              <div className="font-display text-xl">$34.00</div>
            </div>
            <div className="text-xs px-2 py-1 rounded-full bg-secondary/60 border border-border">One Size</div>
          </div>
          <motion.button
            type="button"
            animate={{
              scale: buttonPressed ? 0.94 : 1,
              boxShadow: buttonPressed ? "0 0 30px hsl(var(--jinn-ember) / 0.7)" : "0 0 0 hsl(var(--jinn-ember) / 0)",
            }}
            transition={{ duration: 0.25 }}
            className="w-full bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground font-display rounded-full py-3 text-sm md:text-base flex items-center justify-center gap-2"
          >
            {added ? (<><Check className="w-4 h-4" /> Added to cart</>) : (<><ShoppingBag className="w-4 h-4" /> Add to cart</>)}
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const PrintGlitchOverlay = ({
  frame,
  progress,
}: {
  frame: { visible: boolean; screen: { x: number; y: number }; size: number } | null;
  progress: number;
}) => {
  const active = progress > STEP1_END + 0.05 && progress < STEP2_END + 0.02;
  const localT = clamp((progress - (STEP1_END + 0.05)) / (STEP2_END - STEP1_END - 0.05), 0, 1);
  const glitching = localT < 0.85;

  if (!frame || !frame.visible || !active) return null;

  const baseStyle: React.CSSProperties = {
    position: "absolute",
    left: frame.screen.x,
    top: frame.screen.y,
    width: frame.size,
    height: frame.size,
    transform: "translate(-50%, -50%)",
    pointerEvents: "none",
    zIndex: 25,
  };

  const jitter = glitching ? Math.sin(localT * 80) * 6 : 0;

  return (
    <div style={baseStyle} className="select-none">
      {glitching && (
        <>
          <div
            className="absolute inset-0 mix-blend-screen"
            style={{
              background: "linear-gradient(90deg, hsl(var(--jinn-violet)) 0%, transparent 60%)",
              transform: `translate(${jitter}px, ${jitter * 0.5}px) skewX(${jitter * 0.5}deg)`,
              opacity: 0.6 * (1 - localT),
              clipPath: "polygon(0 10%, 100% 10%, 100% 35%, 0 35%)",
            }}
          />
          <div
            className="absolute inset-0 mix-blend-screen"
            style={{
              background: "linear-gradient(90deg, hsl(var(--jinn-ember)) 0%, transparent 70%)",
              transform: `translate(${-jitter}px, ${-jitter * 0.5}px) skewX(${-jitter * 0.5}deg)`,
              opacity: 0.6 * (1 - localT),
              clipPath: "polygon(0 55%, 100% 55%, 100% 80%, 0 80%)",
            }}
          />
          <div
            className="absolute inset-0 mix-blend-overlay"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg, hsl(var(--foreground) / 0.18) 0 1px, transparent 1px 3px)",
              opacity: 0.6 * (1 - localT),
            }}
          />
        </>
      )}
    </div>
  );
};

/* ---------- Main exported section ---------- */
const HomeProductsShowcase = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [printFrame, setPrintFrame] = useState<{ visible: boolean; screen: { x: number; y: number }; size: number } | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  useMotionValueEvent(scrollYProgress, "change", (v) => setProgress(v));

  // Load donkey design as a texture
  const [printTexture, setPrintTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    loader.load(donkeyDesign, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.needsUpdate = true;
      setPrintTexture(tex);
    });
  }, []);

  // step badge: 1 during step1 window, 2 during step2, 3 during step3
  const showStepBadge = progress > DRIFT_END;
  const stepIndex = progress < STEP1_END + 0.02 ? 1 : progress < STEP2_END + 0.02 ? 2 : 3;

  return (
    <section ref={sectionRef} className="relative" style={{ height: "350vh" }}>
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Heading — swaps from "The Collection" to "Three wishes" */}
        <div className="absolute top-0 left-0 right-0 z-20 pt-20 md:pt-24 px-5 md:px-12 text-center pointer-events-none">
          <AnimatePresence mode="wait">
            {progress < DRIFT_END ? (
              <motion.h2
                key="collection"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.5 }}
                className="text-2xl sm:text-3xl md:text-5xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em]"
              >
                The Collection
              </motion.h2>
            ) : (
              <motion.div
                key="three-wishes"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.5 }}
              >
                <h2 className="text-2xl sm:text-3xl md:text-5xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em]">
                  Three wishes, infinite designs
                </h2>
                <p className="text-muted-foreground text-sm md:text-base mt-2">From thought to garment in seconds.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 3D canvas */}
        <div className="absolute inset-0">
          <Canvas
            camera={{ position: [0, 0, 12], fov: 35 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true }}
            style={{ background: "transparent" }}
          >
            <Suspense fallback={null}>
              <Scene scrollProgress={progress} printTexture={printTexture} onPrintFrame={setPrintFrame} />
            </Suspense>
          </Canvas>
        </div>

        <PrintGlitchOverlay frame={printFrame} progress={progress} />

        {/* Step number + description (top-left) */}
        <AnimatePresence>
          {showStepBadge && (
            <motion.div
              key="badge-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute top-40 md:top-44 left-5 md:left-12 z-30 pointer-events-none"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={stepIndex}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 30 }}
                  transition={{ duration: 0.5 }}
                >
                  {stepIndex === 1 && <StepBadge n={1} title="Imagine" desc="Type any idea — abstract, literal, surreal." />}
                  {stepIndex === 2 && <StepBadge n={2} title="Manifest" desc="Jinn conjures your wish onto the product." />}
                  {stepIndex === 3 && <StepBadge n={3} title="Wear it" desc="Add it to the cart and make it yours." />}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Step UI cards (bottom-center) */}
        <div className="absolute bottom-10 md:bottom-16 left-0 right-0 z-30 flex justify-center px-4">
          <Step1Card progress={progress} />
          <Step3Card progress={progress} />
        </div>
      </div>
    </section>
  );
};

export default HomeProductsShowcase;

PRODUCTS.forEach((p) => useGLTF.preload(p.url));
