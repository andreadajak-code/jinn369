import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";

const MODEL_MAP: Record<string, { url: string; scale: number; yOffset: number }> = {
  tshirt: { url: "/models/tshirt_webshop.glb", scale: 4.6, yOffset: -1.0 },
  hoodie: { url: "/models/hoodie-webshop.glb", scale: 4.2, yOffset: -1.0 },
  cap: { url: "/models/cap_webshop.glb", scale: 1.0, yOffset: 0.4 },
  bottle: { url: "/models/bottle-webshop.glb", scale: 10.0, yOffset: -0.2 },
};

const resolveModel = (slug: string, name: string) => {
  const key = `${slug} ${name}`.toLowerCase();
  if (key.includes("hoodie")) return MODEL_MAP.hoodie;
  if (key.includes("tshirt") || key.includes("t-shirt") || key.includes("tee")) return MODEL_MAP.tshirt;
  if (key.includes("cap") || key.includes("hat")) return MODEL_MAP.cap;
  if (key.includes("bottle") || key.includes("flask")) return MODEL_MAP.bottle;
  return null;
};

const Model = ({ url, scale, yOffset, color }: { url: string; scale: number; yOffset: number; color: string }) => {
  const { scene } = useGLTF(url);
  const groupRef = useRef<THREE.Group>(null);

  const cloned = useMemo(() => {
    const clone = scene.clone();
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.name.toLowerCase().includes("print")) { m.visible = false; return; }
      const apply = (mat: THREE.Material) => {
        const std = (mat as THREE.MeshStandardMaterial).clone();
        if (!std.name.toLowerCase().includes("blackring")) {
          std.color.set(color);
          // the cap keeps its texture so the mesh back stays see-through (matches shop)
          if (!url.includes("cap_")) std.map = null;
        }
        std.alphaTest = std.map || std.alphaMap ? 0.5 : 0;
        std.roughness = 0.85;
        std.metalness = 0.05;
        return std;
      };
      m.material = Array.isArray(m.material) ? m.material.map(apply) : apply(m.material);
    });
    return clone;
  }, [scene, color, url]);

  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.6;
  });

  return (
    <group ref={groupRef} position={[0, yOffset, 0]} scale={scale}>
      <primitive object={cloned} />
    </group>
  );
};

const Fallback = () => (
  <mesh>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial color="#444" />
  </mesh>
);

interface Props {
  slug: string;
  name: string;
  color?: string;
  model?: { url: string; scale: number; yOffset: number } | null;
}

const ProductPreview3D = ({ slug, name, color = "#231f20", model: override }: Props) => {
  const model = override ?? resolveModel(slug, name);

  if (!model) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">
        No 3D model
      </div>
    );
  }

  return (
    <Canvas
      camera={{ position: [0, 0, 5.5], fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      dpr={[1, 1.5]}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} />
      <Suspense fallback={<Fallback />}>
        <Model url={model.url} scale={model.scale} yOffset={model.yOffset} color={color} />
        <Environment preset="studio" />
      </Suspense>
    </Canvas>
  );
};

// Preload all known models
Object.values(MODEL_MAP).forEach((m) => useGLTF.preload(m.url));

export default ProductPreview3D;
