import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Wand2, ShoppingBag, Sparkles } from "lucide-react";
import donkeyDesign from "@/assets/donkey-guitar.png";

// Phases (each ~33% of scroll):
// 0.00–0.33  Step 1: prompt input UI appears, "Donkey plays guitar" types, generate clicked
// 0.33–0.66  Step 2: cap performs aerial moves, camera zooms to print area, glitch reveals design
// 0.66–1.00  Step 3: cap settles, add-to-cart UI appears and is clicked

const PROMPT_TEXT = "Donkey plays guitar";

const ScrollCtx = React.createContext<{ p: number }>({ p: 0 });

const CapModel = ({ designTexture }: { designTexture: THREE.Texture | null }) => {
  const { scene } = useGLTF("/models/cap_webshop.glb");
  const groupRef = useRef<THREE.Group>(null);
  const ctx = React.useContext(ScrollCtx);
  const printMeshes = useRef<THREE.Mesh[]>([]);

  const cloned = useMemo(() => {
    const clone = scene.clone();
    const prints: THREE.Mesh[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const isPrint = m.name.toLowerCase().includes("print");
        const processMat = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const matName = std.name.toLowerCase();
          if (isPrint) {
            std.color.set("#ffffff");
            std.transparent = true;
            std.opacity = 0;
            std.roughness = 0.7;
            std.metalness = 0;
            std.depthWrite = false;
          } else if (matName.includes("blackring")) {
            std.color.set("#000000");
            std.roughness = 0.5;
            std.metalness = 0;
          } else {
            std.color.set("#231f20");
            std.map = null;
            std.roughness = 0.85;
            std.metalness = 0.05;
          }
          std.needsUpdate = true;
          return std;
        };
        if (Array.isArray(m.material)) m.material = m.material.map(processMat);
        else if (m.material) m.material = processMat(m.material);
        if (isPrint) prints.push(m);
      }
    });
    return clone;
  }, [scene]);

  useEffect(() => {
    printMeshes.current = [];
    cloned.traverse((c) => {
      if ((c as THREE.Mesh).isMesh && c.name.toLowerCase().includes("print")) {
        printMeshes.current.push(c as THREE.Mesh);
      }
    });
  }, [cloned]);

  // Apply / update design texture on print meshes
  useEffect(() => {
    printMeshes.current.forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        const std = mat as THREE.MeshStandardMaterial;
        std.map = designTexture;
        if (designTexture) {
          designTexture.colorSpace = THREE.SRGBColorSpace;
          designTexture.needsUpdate = true;
        }
        std.needsUpdate = true;
      });
    });
  }, [designTexture]);

  useFrame((state) => {
    if (!groupRef.current) return;
    const p = Math.max(0, Math.min(1, ctx.p));
    const t = state.clock.elapsedTime;

    // Phase math
    const phase1 = Math.min(1, p / 0.33); // 0..1 across step 1
    const phase2 = Math.max(0, Math.min(1, (p - 0.33) / 0.33));
    const phase3 = Math.max(0, Math.min(1, (p - 0.66) / 0.34));

    // Position: center the cap; in phase2 do "crazy moves"
    const baseY = 0;
    let y = baseY;
    let x = 0;
    let z = 0;

    // Step 1: gentle hover
    y += Math.sin(t * 1.2) * 0.08 * (1 - phase2);

    // Step 2: aerial choreography
    if (phase2 > 0 && phase3 < 1) {
      const wave = phase2 * (1 - phase3);
      x += Math.sin(t * 3) * 0.6 * wave;
      y += Math.cos(t * 2.5) * 0.4 * wave + Math.sin(phase2 * Math.PI) * 0.5;
      z += Math.sin(t * 2) * 0.3 * wave;
    }

    groupRef.current.position.set(x, y, z);

    // Rotation: continuous spin in step 1, wild flips in step 2, settle in step 3
    const baseRotY = t * 0.4 * (1 - phase2);
    const wildY = phase2 * (1 - phase3) * (t * 4 + Math.sin(t * 5) * 2);
    const wildX = phase2 * (1 - phase3) * Math.sin(t * 3) * 0.8;
    const wildZ = phase2 * (1 - phase3) * Math.cos(t * 4) * 0.6;
    const settleY = phase3 * (Math.PI * 2); // settle to facing forward

    groupRef.current.rotation.y = baseRotY + wildY + settleY * (phase3);
    groupRef.current.rotation.x = wildX * (1 - phase3);
    groupRef.current.rotation.z = wildZ * (1 - phase3);

    // Scale up subtly when entering and growing in step 2 zoom
    const zoomScale = 1 + phase2 * 0.5 * (1 - phase3 * 0.5);
    groupRef.current.scale.setScalar(zoomScale);

    // Reveal print: glitch in around mid-phase2
    const printReveal = Math.max(0, Math.min(1, (phase2 - 0.4) / 0.4));
    // glitch flicker
    const glitch = printReveal < 1 ? (Math.sin(t * 40) > 0.3 ? 1 : 0.2) : 1;
    const printOpacity = printReveal * glitch;
    printMeshes.current.forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        const std = mat as THREE.MeshStandardMaterial;
        std.opacity = printOpacity;
      });
    });
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
    </group>
  );
};

const StepsScene = ({ progress, designTexture }: { progress: number; designTexture: THREE.Texture | null }) => {
  const { camera, viewport } = useThree();
  const isMobile = viewport.width < 8;

  useFrame(() => {
    const p = Math.max(0, Math.min(1, progress));
    const phase2 = Math.max(0, Math.min(1, (p - 0.33) / 0.33));
    const phase3 = Math.max(0, Math.min(1, (p - 0.66) / 0.34));

    // Camera zooms in during phase 2 to focus on print area, then pulls back in phase 3
    const baseZ = isMobile ? 9 : 7;
    const zoomZ = isMobile ? 5 : 3.5;
    const targetZ = baseZ + (zoomZ - baseZ) * phase2 * (1 - phase3) + (baseZ - (zoomZ * (1 - phase3))) * 0;
    // simpler: lerp base->zoom by phase2, then zoom->base by phase3
    const z1 = baseZ + (zoomZ - baseZ) * phase2;
    const z2 = z1 + (baseZ - z1) * phase3;
    camera.position.z = z2;

    // Slight tilt up to focus on cap front during zoom
    const targetY = phase2 * (1 - phase3) * 0.4;
    camera.position.y = targetY;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  });

  return (
    <ScrollCtx.Provider value={{ p: progress }}>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.8} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.5} />
      <Environment preset="city" />
      <Suspense fallback={null}>
        <CapModel designTexture={designTexture} />
      </Suspense>
    </ScrollCtx.Provider>
  );
};

// Hook to load donkey image as a Three texture once
const useDesignTexture = () => {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    loader.load(donkeyDesign, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      setTex(t);
    });
  }, []);
  return tex;
};

const StepLabel = ({ visible, number, title, desc }: { visible: boolean; number: string; title: string; desc: string }) => (
  <AnimatePresence>
    {visible && (
      <motion.div
        initial={{ opacity: 0, x: -40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 40 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="absolute top-24 left-5 md:left-12 lg:left-20 z-30 max-w-xs md:max-w-sm pointer-events-none"
      >
        <div className="text-6xl md:text-8xl font-display text-gradient-violet leading-none mb-3">
          {number}
        </div>
        <div className="text-xl md:text-2xl font-display uppercase tracking-[0.15em] mb-2">
          {title}
        </div>
        <div className="text-sm md:text-base text-muted-foreground">{desc}</div>
      </motion.div>
    )}
  </AnimatePresence>
);

const PromptMockup = ({ progress }: { progress: number }) => {
  // active during phase 1 (0..0.33), fade out as phase 2 starts
  const phase1 = Math.min(1, progress / 0.33);
  const visible = progress < 0.4;

  // Typewriter: 0.1..0.7 of phase1
  const typeStart = 0.1;
  const typeEnd = 0.7;
  const typed = Math.max(0, Math.min(1, (phase1 - typeStart) / (typeEnd - typeStart)));
  const text = PROMPT_TEXT.slice(0, Math.floor(typed * PROMPT_TEXT.length));

  // Generate button click flash near end of phase1
  const clickPulse = phase1 > 0.85 ? 1 : 0;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="absolute bottom-8 md:bottom-12 right-5 md:right-12 lg:right-20 z-30 pointer-events-none"
        >
          <div className="glass-card rounded-2xl p-4 md:p-5 border border-border/50 backdrop-blur-xl bg-card/80 w-[280px] md:w-[340px] shadow-[var(--shadow-mystical)]">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-xs uppercase tracking-widest text-muted-foreground font-display">
                Describe your design
              </span>
            </div>
            <div className="bg-background/60 border border-border/60 rounded-lg px-3 py-2.5 mb-3 min-h-[44px] flex items-center">
              <span className="text-sm md:text-base text-foreground">
                {text}
                <span className="inline-block w-[2px] h-4 bg-primary ml-0.5 animate-pulse align-middle" />
              </span>
            </div>
            <button
              className={`w-full bg-gradient-to-r from-jinn-violet to-jinn-violet-glow text-primary-foreground font-display tracking-wide rounded-full py-2.5 text-sm flex items-center justify-center gap-2 transition-all ${
                clickPulse ? "scale-95 shadow-glow-violet" : ""
              }`}
            >
              <Wand2 className="w-4 h-4" />
              Generate
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const AddToCartMockup = ({ progress }: { progress: number }) => {
  const phase3 = Math.max(0, Math.min(1, (progress - 0.66) / 0.34));
  const visible = progress > 0.62;
  const clickPulse = phase3 > 0.75;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="absolute bottom-8 md:bottom-12 right-5 md:right-12 lg:right-20 z-30 pointer-events-none"
        >
          <div className="glass-card rounded-2xl p-4 md:p-5 border border-border/50 backdrop-blur-xl bg-card/80 w-[280px] md:w-[340px] shadow-[var(--shadow-mystical)]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground font-display">Ember Cap</div>
                <div className="text-xl font-display text-foreground">€34.00</div>
              </div>
              <div className="text-xs text-muted-foreground">One Size</div>
            </div>
            <button
              className={`w-full bg-gradient-to-r from-jinn-ember to-jinn-ember-glow text-primary-foreground font-display tracking-wide rounded-full py-3 text-sm flex items-center justify-center gap-2 transition-all ${
                clickPulse ? "scale-95 shadow-glow-ember" : ""
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Cart
            </button>
            {clickPulse && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-xs text-center text-primary mt-2 font-display tracking-wide"
              >
                ✓ Added
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const GlitchOverlay = ({ progress }: { progress: number }) => {
  const phase2 = Math.max(0, Math.min(1, (progress - 0.33) / 0.33));
  // Active during glitch reveal window
  const glitchActive = phase2 > 0.4 && phase2 < 0.85;
  return (
    <AnimatePresence>
      {glitchActive && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.6, 0.2, 0.5, 0.1, 0.4] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, repeat: Infinity, repeatType: "mirror" }}
          className="absolute inset-0 z-20 pointer-events-none mix-blend-screen"
          style={{
            background:
              "repeating-linear-gradient(0deg, transparent 0 2px, hsl(var(--primary) / 0.08) 2px 3px), repeating-linear-gradient(90deg, transparent 0 4px, hsl(var(--accent) / 0.05) 4px 5px)",
          }}
        />
      )}
    </AnimatePresence>
  );
};

const HomeProcessSteps = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const designTex = useDesignTexture();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => setProgress(v));

  const step =
    progress < 0.33 ? 1 : progress < 0.66 ? 2 : 3;

  const labels = {
    1: { number: "01", title: "Imagine", desc: 'Type your vision. Anything from "donkey plays guitar" to "cosmic jellyfish."' },
    2: { number: "02", title: "Manifest", desc: "Jinn conjures your design and projects it onto the product in real time." },
    3: { number: "03", title: "Wear it", desc: "One click and your one-of-a-kind piece is on its way." },
  } as const;

  return (
    <section ref={sectionRef} className="relative" style={{ height: "300vh" }}>
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* 3D canvas */}
        <div className="absolute inset-0">
          <Canvas
            camera={{ position: [0, 0, 7], fov: 35 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true }}
            style={{ background: "transparent" }}
          >
            <Suspense fallback={null}>
              <StepsScene progress={progress} designTexture={designTex} />
            </Suspense>
          </Canvas>
        </div>

        {/* Glitch scanlines during reveal */}
        <GlitchOverlay progress={progress} />

        {/* Step label (top-left) */}
        <StepLabel
          visible={true}
          number={labels[step].number}
          title={labels[step].title}
          desc={labels[step].desc}
        />

        {/* UI mockups */}
        <PromptMockup progress={progress} />
        <AddToCartMockup progress={progress} />

        {/* Section heading at top, fades after entry */}
        <motion.div
          style={{
            opacity: Math.max(0, 1 - progress * 4),
          }}
          className="absolute top-6 md:top-10 left-1/2 -translate-x-1/2 z-30 pointer-events-none text-center"
        >
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-display uppercase tracking-[0.15em] sm:tracking-[0.2em]">
            Three wishes
          </h2>
        </motion.div>

        {/* Scroll cue */}
        <motion.div
          style={{ opacity: Math.max(0, 1 - progress * 6) }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 text-xs text-muted-foreground uppercase tracking-widest font-display pointer-events-none"
        >
          Scroll to manifest ↓
        </motion.div>
      </div>
    </section>
  );
};

export default HomeProcessSteps;

useGLTF.preload("/models/cap_webshop.glb");
