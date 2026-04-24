import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment, Html } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Sparkles, Wand2, ShoppingBag, Check } from "lucide-react";

/* ---------- product defs (mirrors HomeProductsShowcase resting positions) ---------- */
interface ProductDef {
  id: "bottle" | "tshirt" | "hoodie" | "cap";
  url: string;
  scale: number;
  yOffset: number;
  xPos: number;
  color: string;
  // mobile resting transform (matches HomeProductsShowcase)
  mobileXPos: number;
  mobileYOffset: number;
  mobileScale: number;
  // direction to drift away
  driftX: number;
  driftY: number;
}

const PRODUCTS: ProductDef[] = [
  { id: "bottle", url: "/models/bottle-webshop.glb", scale: 10.0, yOffset: 0.2, xPos: -4.2, color: "#ffffff", mobileXPos: -1.3, mobileYOffset: -2.2, mobileScale: 7.5, driftX: -10, driftY: 4 },
  { id: "tshirt", url: "/models/tshirt_webshop.glb", scale: 4.5, yOffset: -1.0, xPos: -1.6, color: "#ec4899", mobileXPos: -1.3, mobileYOffset: 0.8, mobileScale: 3.2, driftX: -8, driftY: -6 },
  { id: "hoodie", url: "/models/hoodie-webshop.glb", scale: 4.2, yOffset: -1.0, xPos: 1.6, color: "#22d3ee", mobileXPos: 1.1, mobileYOffset: -1.8, mobileScale: 3.0, driftX: 8, driftY: -6 },
  { id: "cap", url: "/models/cap_webshop.glb", scale: 1.0, yOffset: 0.8, xPos: 4.2, color: "#231f20", mobileXPos: 1.6, mobileYOffset: 2.0, mobileScale: 0.8, driftX: 0, driftY: 0 },
];

/* ---------- scroll context ---------- */
const ScrollContext = React.createContext<{ progress: number }>({ progress: 0 });

/* ---------- helpers ---------- */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, mn: number, mx: number) => Math.max(mn, Math.min(mx, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- Non-cap product: drifts away as progress moves 0→0.25 ---------- */
const DriftingProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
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
    // drift completes by p=0.22
    const t = smoothstep(0, 0.22, p);
    const baseX = isMobile ? product.mobileXPos : product.xPos;
    const baseY = isMobile ? product.mobileYOffset : product.yOffset;
    const baseScale = isMobile ? product.mobileScale : product.scale;

    groupRef.current.position.x = baseX + product.driftX * t;
    groupRef.current.position.y = baseY + product.driftY * t;
    const s = baseScale * (1 - 0.3 * t);
    groupRef.current.scale.setScalar(s);

    const opacity = 1 - t;
    groupRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.opacity = opacity;
          std.transparent = true;
        });
      }
    });
    groupRef.current.visible = opacity > 0.01;
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
    </group>
  );
};

/* ---------- The hero Cap with crazy moves and print reveal ---------- */
const HeroCap = ({
  isMobile,
  onPrintFrame,
}: {
  isMobile: boolean;
  onPrintFrame: (info: { visible: boolean; screen: { x: number; y: number }; size: number } | null) => void;
}) => {
  const { scene } = useGLTF("/models/cap_webshop.glb");
  const groupRef = useRef<THREE.Group>(null);
  const printAnchorRef = useRef<THREE.Object3D>(null);
  const ctx = React.useContext(ScrollContext);
  const { camera, size } = useThree();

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
          else { std.color.set("#231f20"); std.map = null; std.roughness = 0.85; std.metalness = 0.05; }
          std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(proc);
        else if (m.material) m.material = proc(m.material);
      }
    });
    return clone;
  }, [scene]);

  // resting position from the showcase
  const startX = isMobile ? PRODUCTS[3].mobileXPos : PRODUCTS[3].xPos;
  const startY = isMobile ? PRODUCTS[3].mobileYOffset : PRODUCTS[3].yOffset;
  const startScale = isMobile ? PRODUCTS[3].mobileScale : PRODUCTS[3].scale;

  // scaled-up center-stage scale
  const heroScale = isMobile ? 2.6 : 3.6;

  useFrame((state) => {
    if (!groupRef.current) return;
    const p = clamp(ctx.progress, 0, 1);

    // PHASE A (0 → 0.22): cap moves to center + scales up
    const moveT = smoothstep(0, 0.22, p);
    let x = lerp(startX, 0, moveT);
    let y = lerp(startY, isMobile ? 0.2 : 0.4, moveT);
    let s = lerp(startScale, heroScale, moveT);

    // base rotation (gentle while idle in hero)
    let rotX = 0;
    let rotY = lerp(0, Math.PI * 2, moveT);
    let rotZ = 0;

    // PHASE B (0.22 → 0.40): step 1, cap idle floating
    if (p > 0.22 && p <= 0.42) {
      const t = state.clock.getElapsedTime();
      y += Math.sin(t * 1.5) * 0.08;
      rotY += Math.sin(t * 0.6) * 0.15;
    }

    // PHASE C (0.42 → 0.62): CRAZY MOVES then settle facing camera with print toward camera
    if (p > 0.42 && p <= 0.62) {
      const local = (p - 0.42) / 0.20; // 0..1
      // crazy: spin on multiple axes early, then settle
      const crazy = 1 - smoothstep(0.5, 1, local);
      const t = state.clock.getElapsedTime();
      rotY += crazy * (Math.sin(t * 6) * 1.2 + local * Math.PI * 4);
      rotX += crazy * Math.sin(t * 7) * 0.6;
      rotZ += crazy * Math.cos(t * 5) * 0.4;
      // settle: tilt cap so the print (front panel) faces the camera nicely
      const settle = smoothstep(0.6, 1, local);
      rotX = lerp(rotX, -0.25, settle);
      rotY = lerp(rotY, 0, settle);
      rotZ = lerp(rotZ, 0, settle);
      // small zoom-in on cap
      s = lerp(s, heroScale * 1.15, settle);
    }

    // PHASE D (0.62 → 1): hold, slight idle float
    if (p > 0.62) {
      const t = state.clock.getElapsedTime();
      y += Math.sin(t * 1.2) * 0.05;
      rotX = lerp(rotX, -0.25, 1);
    }

    groupRef.current.position.set(x, y, 0);
    groupRef.current.scale.setScalar(s);
    groupRef.current.rotation.set(rotX, rotY, rotZ);

    // Project the print anchor to screen coords for the HTML print overlay
    if (printAnchorRef.current && p > 0.5) {
      const world = new THREE.Vector3();
      printAnchorRef.current.getWorldPosition(world);
      const projected = world.clone().project(camera);
      const sx = (projected.x * 0.5 + 0.5) * size.width;
      const sy = (-projected.y * 0.5 + 0.5) * size.height;
      // size of overlay scales with cap scale
      const overlaySize = clamp(s * (isMobile ? 38 : 46), 80, 360);
      onPrintFrame({ visible: true, screen: { x: sx, y: sy }, size: overlaySize });
    } else {
      onPrintFrame(null);
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
      {/* Anchor placed at the front panel of the cap (model-local coords) */}
      <object3D ref={printAnchorRef} position={[0, 0.15, 0.55]} />
    </group>
  );
};

/* ---------- Scene wrapper ---------- */
const StepsScene = ({
  scrollProgress,
  onPrintFrame,
}: {
  scrollProgress: number;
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
            <DriftingProduct key={p.id} product={p} isMobile={isMobile} />
          ))}
          <HeroCap isMobile={isMobile} onPrintFrame={onPrintFrame} />
        </Suspense>
      </group>
    </ScrollContext.Provider>
  );
};

/* ---------- HTML overlay step cards ---------- */
const StepBadge = ({ n, title, desc }: { n: number; title: string; desc: string }) => (
  <div className="flex items-start gap-4">
    <div className="flex-shrink-0 w-12 h-12 rounded-full bg-gradient-to-br from-jinn-violet to-jinn-violet-glow flex items-center justify-center text-primary-foreground font-display text-xl shadow-glow-violet">
      {n}
    </div>
    <div>
      <h3 className="text-2xl md:text-3xl font-display mb-1">{title}</h3>
      <p className="text-muted-foreground text-sm md:text-base max-w-xs">{desc}</p>
    </div>
  </div>
);

/* typewriter hook */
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
  const visible = progress > 0.22 && progress < 0.45;
  const typingActive = progress > 0.25 && progress < 0.45;
  const typed = useTypewriter("Donkey plays guitar", typingActive);
  const buttonPressed = progress > 0.38 && progress < 0.45;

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
  const visible = progress > 0.7;
  const buttonPressed = progress > 0.86;
  const added = progress > 0.92;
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

/* glitch print overlay — positioned in screen-space using onPrintFrame */
const PrintOverlay = ({
  frame,
  progress,
}: {
  frame: { visible: boolean; screen: { x: number; y: number }; size: number } | null;
  progress: number;
}) => {
  // step 2 window
  const active = progress > 0.5 && progress < 0.72;
  const localT = clamp((progress - 0.5) / 0.18, 0, 1);
  const glitching = localT < 0.6;
  const settled = localT > 0.6;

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
      {/* glitch slices */}
      {!settled && (
        <>
          <div
            className="absolute inset-0 mix-blend-screen"
            style={{
              background: "linear-gradient(90deg, hsl(var(--jinn-violet)) 0%, transparent 60%)",
              transform: `translate(${jitter}px, ${jitter * 0.5}px) skewX(${jitter * 0.5}deg)`,
              opacity: 0.7,
              clipPath: "polygon(0 10%, 100% 10%, 100% 35%, 0 35%)",
            }}
          />
          <div
            className="absolute inset-0 mix-blend-screen"
            style={{
              background: "linear-gradient(90deg, hsl(var(--jinn-ember)) 0%, transparent 70%)",
              transform: `translate(${-jitter}px, ${-jitter * 0.5}px) skewX(${-jitter * 0.5}deg)`,
              opacity: 0.7,
              clipPath: "polygon(0 55%, 100% 55%, 100% 80%, 0 80%)",
            }}
          />
        </>
      )}
      {/* the design itself: emoji glyph as placeholder for "donkey plays guitar" */}
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{
          opacity: settled ? 1 : 0.85,
          filter: glitching ? `hue-rotate(${jitter * 10}deg) contrast(1.4) saturate(1.6)` : "none",
          transform: glitching ? `translate(${jitter * 0.3}px, ${-jitter * 0.3}px)` : "none",
          textShadow: settled
            ? "0 0 18px hsl(var(--jinn-violet) / 0.7), 0 0 6px hsl(var(--jinn-ember) / 0.6)"
            : `${jitter}px 0 0 hsl(var(--jinn-violet)), ${-jitter}px 0 0 hsl(var(--jinn-ember))`,
          fontSize: frame.size * 0.55,
          lineHeight: 1,
        }}
      >
        🫏🎸
      </div>
      {/* scanlines */}
      {!settled && (
        <div
          className="absolute inset-0 mix-blend-overlay"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, hsl(var(--foreground) / 0.18) 0 1px, transparent 1px 3px)",
            opacity: 0.7,
          }}
        />
      )}
    </div>
  );
};

/* ---------- Section ---------- */
const HomeStepsScrollytelling = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [printFrame, setPrintFrame] = useState<{ visible: boolean; screen: { x: number; y: number }; size: number } | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  useMotionValueEvent(scrollYProgress, "change", (v) => setProgress(v));

  const stepIndex = progress < 0.42 ? 1 : progress < 0.7 ? 2 : 3;

  return (
    <section ref={sectionRef} className="relative" style={{ height: "350vh" }}>
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* heading */}
        <div className="absolute top-0 left-0 right-0 z-20 pt-24 md:pt-28 px-5 md:px-12 text-center pointer-events-none">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-2xl sm:text-3xl md:text-5xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em]"
          >
            Three wishes, infinite designs
          </motion.h2>
          <p className="text-muted-foreground text-sm md:text-base mt-2">From thought to garment in seconds.</p>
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
              <StepsScene scrollProgress={progress} onPrintFrame={setPrintFrame} />
            </Suspense>
          </Canvas>
        </div>

        {/* glitch print overlay (DOM, screen-space anchored) */}
        <PrintOverlay frame={printFrame} progress={progress} />

        {/* Step number + description (top-left) */}
        <div className="absolute top-44 md:top-48 left-5 md:left-12 z-30 pointer-events-none">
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
        </div>

        {/* Step UI cards (bottom-center) */}
        <div className="absolute bottom-10 md:bottom-16 left-0 right-0 z-30 flex justify-center px-4">
          <Step1Card progress={progress} />
          <Step3Card progress={progress} />
        </div>
      </div>
    </section>
  );
};

export default HomeStepsScrollytelling;

PRODUCTS.forEach((p) => useGLTF.preload(p.url));
