import React, { useRef, useMemo, Suspense, useState, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment, Html } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Wand2, ShoppingBag, Sparkles, Shirt, Check } from "lucide-react";
import donkeyGuitar from "@/assets/donkey-guitar.png";
import ScrollReveal from "./ScrollReveal";

const CAP_URL = "/models/cap_webshop.glb";
const TYPED_PROMPT = "Donkey plays guitar";

const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

interface ScrollState {
  p: number;
  s1: number;
  s2: number;
  s3: number;
  isMobile: boolean;
}
const ScrollCtx = React.createContext<ScrollState>({ p: 0, s1: 0, s2: 0, s3: 0, isMobile: false });

/* ============================================================
   CAP — choreography + glitch print
============================================================ */
const CapStage = () => {
  const { scene } = useGLTF(CAP_URL);
  const groupRef = useRef<THREE.Group>(null);
  const printMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const ctx = React.useContext(ScrollCtx);

  const donkeyTex = useMemo(() => {
    const t = new THREE.TextureLoader().load(donkeyGuitar);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  const cloned = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      const isPrint = m.name.toLowerCase().includes("print");
      const processMat = (mat: THREE.Material) => {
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
                vec2 uvG = uv;
                vec2 uvB = uv - vec2(shift, 0.0);
                float r = texture2D(uMap, uvR).r;
                float g = texture2D(uMap, uvG).g;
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
        const std = (mat as THREE.MeshStandardMaterial).clone();
        const matName = std.name.toLowerCase();
        if (matName.includes("blackring")) {
          std.color.set("#000000");
          std.roughness = 0.5;
        } else {
          std.color.set("#231f20");
          std.map = null;
          std.roughness = 0.85;
          std.metalness = 0.05;
        }
        std.transparent = false;
        std.depthWrite = true;
        std.needsUpdate = true;
        m.material = std;
      };
      if (Array.isArray(m.material)) m.material = m.material.map(processMat) as any;
      else if (m.material) processMat(m.material);
    });
    return clone;
  }, [scene, donkeyTex]);

  // Cap arrives in this section starting from its end-of-Collection state.
  // HomeProductsShowcase end pose for cap (desktop): xPos=4.2, yOffset=0.8, scale=1.0
  // mobile: 1.6, 2.0, 0.8
  useFrame((state) => {
    if (!groupRef.current) return;
    const { p, s1, s2, isMobile } = ctx;

    const startX = isMobile ? 1.6 : 4.2;
    const startY = isMobile ? 2.0 : 0.8;
    const startScale = isMobile ? 0.8 : 1.0;

    const centerX = 0;
    const centerY = isMobile ? 0 : -0.2;
    const centerScale = isMobile ? 1.4 : 2.0;

    // Step 1: glide cap to center
    const ease1 = easeInOutCubic(s1);
    const x = startX + (centerX - startX) * ease1;
    const y = startY + (centerY - startY) * ease1;
    const scl = startScale + (centerScale - startScale) * ease1;
    groupRef.current.position.x = x;
    groupRef.current.position.y = y;
    groupRef.current.scale.setScalar(scl);

    // Step 2: cap choreography — barrel roll + tilt + hover
    const t2 = s2;
    const spin = easeInOutCubic(clamp(t2 * 1.4)) * Math.PI * 2;
    const tilt = Math.sin(t2 * Math.PI) * 0.45;
    const hover = Math.sin(state.clock.elapsedTime * 1.2) * 0.05 * t2;
    groupRef.current.rotation.y = spin;
    groupRef.current.rotation.x = tilt * 0.4;
    groupRef.current.rotation.z = tilt * 0.15;
    groupRef.current.position.y = y + hover;

    // Idle subtle float when fully placed (after step 1, before step 2 starts heavy)
    if (s1 >= 0.99 && s2 < 0.05) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.15;
    }

    // Glitch print uniforms
    if (printMatRef.current) {
      // Reveal during step 2 second half, persist into step 3
      const reveal = clamp((s2 - 0.35) / 0.65) * (s2 > 0 ? 1 : 0);
      const persist = ctx.s3 > 0 ? 1 : reveal;
      printMatRef.current.uniforms.uProgress.value = Math.max(reveal, persist);
      printMatRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <group ref={groupRef}>
      <primitive object={cloned} />
    </group>
  );
};

/* ============================================================
   Camera dolly
============================================================ */
const CameraRig = () => {
  const { camera } = useThree();
  const ctx = React.useContext(ScrollCtx);
  useFrame(() => {
    const baseZ = ctx.isMobile ? 9 : 7;
    const dollyIn = ctx.s2 * 1.5;
    const pullBack = ctx.s3 * 2.5;
    camera.position.z = baseZ - dollyIn + pullBack;
    camera.updateProjectionMatrix();
  });
  return null;
};

/* ============================================================
   Scene
============================================================ */
const WishesScene = () => {
  return (
    <>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 8, 5]} angle={0.35} penumbra={1} intensity={0.8} />
      <spotLight position={[-5, 5, 5]} angle={0.35} penumbra={1} intensity={0.5} />
      <Environment preset="city" />
      <CameraRig />
      <Suspense fallback={null}>
        <CapStage />
      </Suspense>
    </>
  );
};

/* ============================================================
   Step caption (HTML overlay, not in 3D)
============================================================ */
const STEPS = [
  { num: "01", label: "Imagine", desc: "Whisper your wish. Any design, any vibe.", icon: Wand2 },
  { num: "02", label: "Manifest", desc: "Jinn conjures it onto the garment in real time.", icon: Sparkles },
  { num: "03", label: "Wear it", desc: "Add to cart. The wish is yours.", icon: Shirt },
];

const StepCaptions = ({ s1, s2, s3 }: { s1: number; s2: number; s3: number }) => {
  const active = s3 > 0.05 ? 2 : s2 > 0.05 ? 1 : 0;
  const step = STEPS[active];
  return (
    <div className="absolute top-24 md:top-28 left-0 right-0 z-20 pointer-events-none px-6">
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
   Floating prompt UI (Step 1)
============================================================ */
const PromptCard = ({ s1 }: { s1: number }) => {
  // visible during s1
  const visible = s1 > 0.15 && s1 < 1.05;
  const typed = TYPED_PROMPT.slice(0, Math.floor(clamp((s1 - 0.25) / 0.5) * TYPED_PROMPT.length));
  const generatePulse = s1 > 0.85;
  const pressed = s1 > 0.93;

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

/* ============================================================
   Add to cart UI (Step 3)
============================================================ */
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
   Reduced-motion fallback
============================================================ */
const StaticFallback = () => (
  <section className="py-24 relative z-10">
    <div className="container mx-auto px-4">
      <ScrollReveal direction="up" className="text-center mb-16">
        <h2 className="text-4xl md:text-5xl font-display mb-4">Three wishes, infinite designs</h2>
        <p className="text-muted-foreground max-w-2xl mx-auto">From thought to garment in seconds.</p>
      </ScrollReveal>
      <div className="grid md:grid-cols-3 gap-6">
        {STEPS.map((s, i) => (
          <ScrollReveal key={s.num} direction="up" delay={i * 0.05} className="glass-card p-8 rounded-lg">
            <s.icon className="w-8 h-8 text-primary mb-4" />
            <div className="text-4xl font-display text-gradient-violet mb-2">{s.num}</div>
            <h3 className="text-xl font-display mb-2">{s.label}</h3>
            <p className="text-muted-foreground text-sm">{s.desc}</p>
          </ScrollReveal>
        ))}
      </div>
      <ScrollReveal direction="scale" className="text-center mt-12">
        <Link to="/shop" className="btn-primary inline-flex items-center gap-2">
          Enter the Shop <Wand2 className="w-4 h-4" />
        </Link>
      </ScrollReveal>
    </div>
  </section>
);

/* ============================================================
   Main component
============================================================ */
const HomeWishesSequence = () => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(m.matches);
    const onChange = () => setReducedMotion(m.matches);
    m.addEventListener("change", onChange);

    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => {
      m.removeEventListener("change", onChange);
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  const { scrollYProgress } = useScroll({
    target: wrapRef,
    offset: ["start end", "end start"],
  });
  useMotionValueEvent(scrollYProgress, "change", (v) => setProgress(v));

  if (reducedMotion) return <StaticFallback />;

  // Remap raw 0→1 scroll into the active animation window (0.15 → 0.85)
  // so the cap arrives in view, plays the 3 steps, then exits cleanly.
  const active = clamp((progress - 0.15) / 0.7);
  const s1 = clamp(active * 3);
  const s2 = clamp(active * 3 - 1);
  const s3 = clamp(active * 3 - 2);

  return (
    <section ref={wrapRef} className="relative w-full" style={{ height: "200vh" }}>
      <div className="h-screen w-full overflow-hidden">
        <ScrollCtx.Provider value={{ p: active, s1, s2, s3, isMobile }}>
          <Canvas
            camera={{ position: [0, 0, 7], fov: 35 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true }}
            style={{ background: "transparent" }}
          >
            <Suspense fallback={null}>
              <WishesScene />
            </Suspense>
          </Canvas>

          <StepCaptions s1={s1} s2={s2} s3={s3} />
          <PromptCard s1={s1} />
          <CartCard s3={s3} />

          {/* Progress dots */}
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
        </ScrollCtx.Provider>
      </div>
    </section>
  );
};

export default HomeWishesSequence;

useGLTF.preload(CAP_URL);
