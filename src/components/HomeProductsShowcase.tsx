import React, { useRef, useMemo, Suspense, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";
import { motion, useScroll, useMotionValueEvent } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "lucide-react";

export interface ProductDef {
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
  // real model extents in local units (X width, Y height, Y measured from the base)
  size: [number, number];
}

export const SHOWCASE_PRODUCTS: ProductDef[] = [
  { id: "bottle", url: "/models/bottle-webshop.glb", scale: 10.0, yOffset: 0.2, xPos: -4.2, fromLeft: true, color: "#ffffff", mobileXPos: 0.95, mobileYOffset: -1.15, mobileScale: 5.0, size: [0.077, 0.281] },
  { id: "tshirt", url: "/models/tshirt_webshop.glb", scale: 4.5, yOffset: -1.0, xPos: -1.6, fromLeft: true, color: "#ec4899", mobileXPos: -0.95, mobileYOffset: 1.5, mobileScale: 2.6, size: [0.603, 0.727] },
  { id: "hoodie", url: "/models/hoodie-webshop.glb", scale: 4.2, yOffset: -1.0, xPos: 1.6, fromLeft: false, color: "#22d3ee", mobileXPos: -0.95, mobileYOffset: -1.1, mobileScale: 2.5, size: [0.64, 1.037] },
  { id: "cap", url: "/models/cap_webshop.glb", scale: 1.0, yOffset: 0.8, xPos: 4.2, fromLeft: false, color: "#231f20", mobileXPos: 0.95, mobileYOffset: 1.9, mobileScale: 0.62, size: [1.756, 1.708] },
];
const PRODUCTS = SHOWCASE_PRODUCTS;

const SPIN_REVOLUTIONS = 3;

export const ScrollContext = React.createContext<{ progress: number }>({ progress: 0 });

export const SpinningProduct = ({ product, isMobile }: { product: ProductDef; isMobile: boolean }) => {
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
        const isCap = product.id === "cap";
        const processMat = (mat: THREE.Material) => {
          const std = (mat as THREE.MeshStandardMaterial).clone();
          const matName = std.name.toLowerCase();
          if (matName.includes("blackring")) {
            std.color.set("#000000");
            std.roughness = 0.5;
            std.metalness = 0;
          } else if (isCap) {
            // Preserve baked texture + original color (matches shop)
            std.roughness = 0.85;
            std.metalness = 0.05;
          } else {
            std.color.set(product.color);
            std.map = null;
            std.roughness = 0.85;
            std.metalness = 0.05;
          }
          std.transparent = false;
          std.depthWrite = true;
          std.alphaTest = std.map || std.alphaMap ? 0.5 : 0;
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
    const fromLeft = isMobile ? product.mobileXPos < 0 : product.fromLeft;
    const direction = fromLeft ? 1 : -1;
    groupRef.current.rotation.y = direction * totalSpin * (1 - eased);

    const slideDistance = isMobile ? 5 : 8;
    const slideOffset = fromLeft ? -slideDistance : slideDistance;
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
  const { viewport } = useThree();
  const isMobile = viewport.width < 8;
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
          The Products
        </motion.h2>
      </div>

      <div className="relative w-full h-[60vh] sm:h-[70vh] md:h-[80vh]">
        <Canvas camera={{ position: [0, 0, 12], fov: 35 }} dpr={[1, 1.5]} gl={{ alpha: true }} style={{ background: "transparent" }}>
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
                Shop Now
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
