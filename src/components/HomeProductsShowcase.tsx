import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Sparkles, Wand2, ShoppingBag, Check } from "lucide-react";
import donkeyDesign from "@/assets/donkey-guitar-design.png";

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

const INTRO_END = 0.07;
const DRIFT_END = 0.14;
const STEP1_START = DRIFT_END;
const STEP2_START = 0.34;
const STEP3_START = 0.56;
const STEP3_CLICK = 0.68;
const STEP3_DONE = 0.74;

const ScrollContext = React.createContext<{ progress: number }>({ progress: 0 });

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, mn: number, mx: number) => Math.max(mn, Math.min(mx, v));
const phaseProgress = (start: number, end: number, value: number) => clamp((value - start) / (end - start), 0, 1);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const IntroAndDriftProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const ctx = React.useContext(ScrollContext);

  const cloned = useMemo(() => {
    const clone = scene.clone();
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m.name.toLowerCase().includes("print")) {
          m.visible = false;
          return;
        }
        const proc = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const n = std.name.toLowerCase();
          if (n.includes("blackring")) {
            std.color.set("#000000");
            std.roughness = 0.5;
            std.metalness = 0;
          } else {
            std.color.set(product.color);
            std.map = null;
            std.roughness = 0.85;
            std.metalness = 0.05;
          }
          std.transparent = true;
          std.depthWrite = true;
          std.needsUpdate = true;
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

    const introP = phaseProgress(0, INTRO_END, p);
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

    const driftT = smoothstep(INTRO_END, DRIFT_END, p);

    const x = introX + product.driftX * driftT;
    const y = introY + product.driftY * driftT;
    const s = introScale * (1 - 0.3 * driftT);

    groupRef.current.position.set(x, y, 0);
    groupRef.current.rotation.y = spinY;
    groupRef.current.scale.setScalar(s);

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
          printMeshRef.current = m;
          const stdMat = new THREE.MeshStandardMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            roughness: 0.6,
            metalness: 0,
          });
          m.material = stdMat;
          return;
        }
        const proc = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const n = std.name.toLowerCase();
          if (n.includes("blackring")) {
            std.color.set("#000000");
            std.roughness = 0.5;
            std.metalness = 0;
          } else {
            std.color.set("#231f20");
            std.map = null;
            std.roughness = 0.85;
            std.metalness = 0.05;
          }
          std.transparent = true;
          std.depthWrite = true;
          std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(proc);
        else if (m.material) m.material = proc(m.material);
      }
    });
    return clone;
  }, [scene]);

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

    const introP = phaseProgress(0, INTRO_END, p);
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

    const moveT = smoothstep(INTRO_END, STEP1_START, p);
    const centerY = isMobile ? 0.2 : 0.4;
    let x = lerp(introX, 0, moveT);
    let y = lerp(introY, centerY, moveT);
    let s = lerp(introScale, heroScale, moveT);
    let rotX = 0;
    let rotY = lerp(introRotY, Math.PI * 2, moveT);
    let rotZ = 0;

    if (p >= STEP1_START && p < STEP2_START) {
      const t = state.clock.getElapsedTime();
      y += Math.sin(t * 1.5) * 0.08;
      rotY += Math.sin(t * 0.6) * 0.15;
    }

    if (p >= STEP2_START && p < STEP3_START) {
      const local = phaseProgress(STEP2_START, STEP3_START, p);
      const crazy = 1 - smoothstep(0.52, 1, local);
      const t = state.clock.getElapsedTime();
      rotY += crazy * (Math.sin(t * 6) * 1.2 + local * Math.PI * 4);
      rotX += crazy * Math.sin(t * 7) * 0.6;
      rotZ += crazy * Math.cos(t * 5) * 0.4;
      const settle = smoothstep(0.62, 1, local);
      rotX = lerp(rotX, -0.25, settle);
      rotY = lerp(rotY, 0, settle);
      rotZ = lerp(rotZ, 0, settle);
      s = lerp(s, heroScale * 1.15, settle);
    }

    if (p >= STEP3_START) {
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

    groupRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        if (m === printMeshRef.current) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const std = mat as THREE.MeshStandardMaterial;
          std.opacity = introOpacity;
          std.transparent = introOpacity < 0.99;
          std.needsUpdate = true;
        });
      }
    });

    if (printMeshRef.current && printTexture) {
      const step2Local = phaseProgress(STEP2_START, STEP3_START, p);
      const printOpacity = smoothstep(0.58, 0.94, step2Local);
      const mat = printMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = printOpacity;
      mat.needsUpdate = true;
    }

    if (printAnchorRef.current && p >= STEP2_START && p < STEP3_START) {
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

const STEP_PROMPT = "Donkey plays guitar";

const Step1Card = ({ progress }: { progress: number }) => {
  const visible = progress >= STEP1_START && progress < STEP2_START;
  const local = phaseProgress(STEP1_START, STEP2_START, progress);
  const typedChars = Math.floor(STEP_PROMPT.length * smoothstep(0.08, 0.74, local));
  const typed = STEP_PROMPT.slice(0, typedChars);
  const buttonPressed = local >= 0.84 && local < 0.98;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.35 }}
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
            transition={{ duration: 0.18 }}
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
  const visible = progress >= STEP3_START;
  const buttonPressed = progress >= STEP3_CLICK && progress < STEP3_DONE;
  const added = progress >= STEP3_DONE;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.35 }}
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
            transition={{ duration: 0.18 }}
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
  const active = progress >= STEP2_START && progress < STEP3_START;
  const local = phaseProgress(STEP2_START, STEP3_START, progress);

  if (!frame || !frame.visible || !active) return null;

  const glitchStrength = 1 - smoothstep(0.7, 1, local);
  const designOpacity = smoothstep(0.18, 0.82, local);
  const jitter = Math.sin(local * 90) * 6 * glitchStrength;

  return (
    <div
      style={{
        position: "absolute",
        left: frame.screen.x,
        top: frame.screen.y,
        width: frame.size,
        height: frame.size,
        transform: "translate(-50%, -50%)",
        pointerEvents: "none",
        zIndex: 25,
      }}
      className="select-none"
    >
      <img
        src={donkeyDesign}
        alt=""
        className="absolute inset-0 w-full h-full object-contain"
        style={{
          opacity: designOpacity,
          transform: `translate(${jitter * 0.15}px, ${-jitter * 0.15}px)`,
          filter: `contrast(${1 + glitchStrength * 0.4}) saturate(${1 + glitchStrength * 0.5})`,
        }}
      />
      {glitchStrength > 0.01 && (
        <>
          <img
            src={donkeyDesign}
            alt=""
            className="absolute inset-0 w-full h-full object-contain mix-blend-screen"
            style={{
              opacity: glitchStrength * 0.65,
              transform: `translate(${jitter}px, ${jitter * 0.4}px)`,
              filter: "hue-rotate(240deg) saturate(1.8)",
              clipPath: "polygon(0 8%, 100% 8%, 100% 38%, 0 38%)",
            }}
          />
          <img
            src={donkeyDesign}
            alt=""
            className="absolute inset-0 w-full h-full object-contain mix-blend-screen"
            style={{
              opacity: glitchStrength * 0.65,
              transform: `translate(${-jitter}px, ${-jitter * 0.4}px)`,
              filter: "hue-rotate(20deg) saturate(1.8)",
              clipPath: "polygon(0 58%, 100% 58%, 100% 88%, 0 88%)",
            }}
          />
          <div
            className="absolute inset-0 mix-blend-overlay"
            style={{
              backgroundImage: "repeating-linear-gradient(0deg, hsl(var(--foreground) / 0.18) 0 1px, transparent 1px 3px)",
              opacity: glitchStrength * 0.7,
            }}
          />
        </>
      )}
    </div>
  );
};

const HomeProductsShowcase = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [printFrame, setPrintFrame] = useState<{ visible: boolean; screen: { x: number; y: number }; size: number } | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => setProgress(v));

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

  const showStepBadge = progress >= STEP1_START;
  const stepIndex = progress < STEP2_START ? 1 : progress < STEP3_START ? 2 : 3;

  return (
    <section ref={sectionRef} className="relative" style={{ height: "300vh" }}>
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <div className="absolute top-0 left-0 right-0 z-20 pt-20 md:pt-24 px-5 md:px-12 text-center pointer-events-none">
          <AnimatePresence mode="wait">
            {progress < STEP1_START ? (
              <motion.h2
                key="collection"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.35 }}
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
                transition={{ duration: 0.35 }}
              >
                <h2 className="text-2xl sm:text-3xl md:text-5xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em]">
                  Three wishes, infinite designs
                </h2>
                <p className="text-muted-foreground text-sm md:text-base mt-2">From thought to garment in seconds.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="absolute inset-0">
          <Canvas camera={{ position: [0, 0, 12], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: "transparent" }}>
            <Suspense fallback={null}>
              <Scene scrollProgress={progress} printTexture={printTexture} onPrintFrame={setPrintFrame} />
            </Suspense>
          </Canvas>
        </div>

        <PrintGlitchOverlay frame={printFrame} progress={progress} />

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
                  transition={{ duration: 0.35 }}
                >
                  {stepIndex === 1 && <StepBadge n={1} title="Imagine" desc="Type any idea — abstract, literal, surreal." />}
                  {stepIndex === 2 && <StepBadge n={2} title="Manifest" desc="Jinn conjures your wish onto the product." />}
                  {stepIndex === 3 && <StepBadge n={3} title="Wear it" desc="Add it to the cart and make it yours." />}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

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
