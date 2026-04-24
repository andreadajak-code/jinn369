import { memo } from "react";
import { Canvas } from "@react-three/fiber";
import { Cloud, Clouds } from "@react-three/drei";
import * as THREE from "three";

const MysticalEnergy = () => (
  <group position={[0, -1, 0]}>
    <Clouds material={THREE.MeshBasicMaterial}>
      <Cloud position={[-4, 0, -1]} opacity={0.28} speed={0.4} bounds={[6, 1.2, 1]} segments={18} color="#0a1838" />
      <Cloud position={[4, 0.2, -2]} opacity={0.25} speed={0.35} bounds={[7, 1.4, 1]} segments={18} color="#0e1f4a" />
      <Cloud position={[0, -0.3, -1.5]} opacity={0.22} speed={0.3} bounds={[8, 1, 1]} segments={15} color="#1e3a8a" />
      <Cloud position={[-2, 0.5, -3]} opacity={0.18} speed={0.25} bounds={[5, 1.2, 1]} segments={12} color="#1d4ed8" />
      <Cloud position={[2, 0, -2.5]} opacity={0.15} speed={0.2} bounds={[9, 1.8, 1]} segments={20} color="#0c1e3d" />
    </Clouds>
  </group>
);

function MysticalBackgroundImpl() {
  return (
    <div className="fixed inset-0 pointer-events-none z-0">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 50 }}
        gl={{ antialias: true, alpha: true }}
        style={{ background: "transparent" }}
        dpr={[1, 1.5]}
      >
        <ambientLight intensity={0.5} />
        <MysticalEnergy />
      </Canvas>
    </div>
  );
}

const MysticalBackground = memo(MysticalBackgroundImpl);

export default MysticalBackground;


