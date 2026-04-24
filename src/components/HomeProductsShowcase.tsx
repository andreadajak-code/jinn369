import React, { useRef, useMemo, Suspense, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "lucide-react";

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

const ScrollContext = React.createContext<{ progress: number }>({ progress: 0 });

const SpinningProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const scrollCtx = React.useContext(ScrollContext);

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
    const p = Math.max(0, Math.min(1, scrollCtx.progress));
    const eased = 1 - Math.pow(1 - p, 3);

    const targetX = isMobile ? product.mobileXPos : product.xPos;
    const targetY = isMobile ? product.mobileYOffset : product.yOffset;
    const targetScale = isMobile ? product.mobileScale : product.scale;

    const totalSpin = SPIN_REVOLUTIONS * Math.PI * 2;
    const direction = product.fromLeft ? 1 : -1;
    groupRef.current.rotation.y = direction * totalSpin * (1 - eased);

    const slideDistance = isMobile ? 5 : 8;
    const slideOffset = product.fromLeft ? -slideDistance : slideDistance;
    const xStart = targetX + slideOffset;
    groupRef.current.position.x = xStart + (targetX - xStart) * eased;

    const bounce = Math.sin(eased * Math.PI) * 0.3;
    groupRef.current.position.y = targetY + bounce * (1 - eased);

    const s = targetScale * (0.3 + 0.7 * eased);
    groupRef.current.scale.setScalar(s);

    const opacity = Math.min(1, eased * 2);
    const isFading = opacity < 0.99;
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

const HomeScene = ({ scrollProgress }: { scrollProgress: number }) => {
  const { viewport, camera } = useThree();
  const isMobile = viewport.width < 8;
  const isTablet = !isMobile && viewport.width < 14;
  React.useEffect(() => {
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
          {PRODUCTS.map((p) => (
            <SpinningProduct key={p.id} product={p} isMobile={isMobile} />
          ))}
        </Suspense>
      </group>
    </ScrollContext.Provider>
  );
};

const HomeProductsShowcase = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "center center"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setScrollProgress(latest);
  });

  return (
    <section ref={sectionRef} className="relative overflow-hidden">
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

      <div className="relative w-full h-[60vh] sm:h-[70vh] md:h-[80vh]">
        <Canvas camera={{ position: [0, 0, 12], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: "transparent" }} className="md:!hidden lg:!block">
          <Suspense fallback={null}>
            <HomeScene scrollProgress={scrollProgress} />
          </Suspense>
        </Canvas>
        <Canvas camera={{ position: [0, 0, 16], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: "transparent" }} className="hidden md:block lg:!hidden">
          <Suspense fallback={null}>
            <HomeScene scrollProgress={scrollProgress} />
          </Suspense>
        </Canvas>

        <div className="absolute bottom-8 left-0 right-0 z-20 flex justify-center pointer-events-none">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="pointer-events-auto"
          >
            <Button asChild variant="jinn" size="lg">
              <Link to="/shop">
                <ShoppingBag className="w-5 h-5" />
                Shop the Collection
              </Link>
            </Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HomeProductsShowcase;

PRODUCTS.forEach((p) => useGLTF.preload(p.url));
