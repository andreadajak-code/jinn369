import { memo } from "react";
import { Canvas } from "@react-three/fiber";
import { Cloud, Clouds } from "@react-three/drei";
import * as THREE from "three";

const MysticalEnergy = () => (
  <group position={[0, -1, 0]}>
    <Clouds material={THREE.MeshBasicMaterial}>
      <Cloud position={[-4, 0, -1]} opacity={0.18} speed={0.4} bounds={[6, 1.2, 1]} segments={18} color="#a855f7" />
      <Cloud position={[4, 0.2, -2]} opacity={0.15} speed={0.35} bounds={[7, 1.4, 1]} segments={18} color="#c084fc" />
      <Cloud position={[0, -0.3, -1.5]} opacity={0.12} speed={0.3} bounds={[8, 1, 1]} segments={15} color="#60a5fa" />
      <Cloud position={[-2, 0.5, -3]} opacity={0.1} speed={0.25} bounds={[5, 1.2, 1]} segments={12} color="#93c5fd" />
      <Cloud position={[2, 0, -2.5]} opacity={0.08} speed={0.2} bounds={[9, 1.8, 1]} segments={20} color="#ffffff" />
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


