import { Suspense, useMemo, useState, useEffect } from "react";
import { Canvas, createPortal } from "@react-three/fiber";
import { OrbitControls, Stage, useGLTF, Decal, useTexture } from "@react-three/drei";
import * as THREE from "three";
import MysticalBackground from "./MysticalBackground";

interface ProductViewerProps {
  modelUrl: string;
  decalUrl: string | null;
  decalScale?: number;
  decalPosition?: [number, number, number];
  textureSettings?: {
    repeat?: [number, number];
    center?: [number, number];
    offset?: [number, number];
    flipX?: boolean;
  };
  colorOverride?: string;
  disableColorTint?: boolean;
}

// 1x1 transparent PNG
const TRANSPARENT_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const ModelWithDecal = ({
  modelUrl,
  decalUrl,
  decalScale = 0.2,
  decalPosition = [0, 0.2, 0.15],
  color,
  disableColorTint,
  textureSettings,
}: ProductViewerProps & { color: string }) => {
  const { scene } = useGLTF(modelUrl);
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  const texture = useTexture(decalUrl || TRANSPARENT_PNG);

  useEffect(() => {
    const repeat = textureSettings?.repeat || [1, 1];
    const center = textureSettings?.center || [0.5, 0.5];
    const flipX = textureSettings?.flipX !== undefined ? textureSettings.flipX : false;

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.center.set(center[0], center[1]);
    texture.flipY = true;
    texture.colorSpace = THREE.SRGBColorSpace;

    if (flipX) texture.repeat.set(-Math.abs(repeat[0]), repeat[1]);
    else texture.repeat.set(Math.abs(repeat[0]), repeat[1]);

    if (textureSettings?.offset) texture.offset.set(textureSettings.offset[0], textureSettings.offset[1]);

    texture.needsUpdate = true;
  }, [texture, textureSettings]);

  const [targetMesh, setTargetMesh] = useState<THREE.Mesh | null>(null);
  const [useDirectMapping, setUseDirectMapping] = useState(false);

  useEffect(() => {
    let bestForDecal: THREE.Mesh | null = null;
    let maxVolume = 0;
    let foundProxy = false;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      const name = m.name.toLowerCase();
      const isPrintArea = name.includes("print_area_front") || (m.userData.is_print_area === true && m.userData.print_location === "front");

      if (!m.material) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;

      if (isPrintArea) {
        m.material = mat.clone();
        const localTexture = texture.clone();
        localTexture.needsUpdate = true;
        const repeat = textureSettings?.repeat || [1, 1];
        const center = textureSettings?.center || [0.5, 0.5];
        const flipX = textureSettings?.flipX !== undefined ? textureSettings.flipX : true;
        localTexture.wrapS = THREE.RepeatWrapping;
        localTexture.wrapT = THREE.RepeatWrapping;
        localTexture.center.set(center[0], center[1]);
        localTexture.flipY = true;
        localTexture.colorSpace = THREE.SRGBColorSpace;
        if (flipX) localTexture.repeat.set(-Math.abs(repeat[0]), repeat[1]);
        else localTexture.repeat.set(Math.abs(repeat[0]), repeat[1]);
        if (textureSettings?.offset) localTexture.offset.set(textureSettings.offset[0], textureSettings.offset[1]);
        const sm = m.material as THREE.MeshStandardMaterial;
        sm.color.set("#ffffff");
        sm.toneMapped = false;
        sm.map = localTexture;
        sm.transparent = true;
        sm.needsUpdate = true;
        foundProxy = true;
      } else {
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          m.material = mat.clone();
          const fabricMat = m.material as THREE.MeshStandardMaterial;
          if (!disableColorTint) {
            fabricMat.color.set(color);
          }
          fabricMat.roughness = 0.85;
          fabricMat.metalness = 0.05;
          (fabricMat as any).sheen = 0.3;
          (fabricMat as any).sheenRoughness = 0.5;
          (fabricMat as any).sheenColor = new THREE.Color(0xffffff);
        }

        if (!foundProxy) {
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const box = m.geometry.boundingBox;
          if (box) {
            const size = new THREE.Vector3();
            box.getSize(size);
            const volume = size.x * size.y * size.z;
            if (volume > maxVolume) {
              maxVolume = volume;
              bestForDecal = m;
            }
          }
        }
      }
    });

    if (foundProxy) {
      setUseDirectMapping(true);
      setTargetMesh(null);
    } else {
      setUseDirectMapping(false);
      setTargetMesh(bestForDecal);
    }
  }, [clonedScene, color, texture, disableColorTint, textureSettings]);

  return (
    <>
      <primitive object={clonedScene} />
      {!useDirectMapping && targetMesh && decalUrl &&
        createPortal(
          <Decal debug={false} position={decalPosition} rotation={[0, 0, 0]} scale={decalScale} map={texture} />,
          targetMesh,
        )}
    </>
  );
};

export default function ProductViewer({
  modelUrl,
  decalUrl,
  decalScale,
  decalPosition,
  textureSettings,
  colorOverride,
  disableColorTint,
}: ProductViewerProps) {
  const activeColor = colorOverride || "#F0F0F0";

  return (
    <div className="w-full h-full min-h-[400px] rounded-2xl overflow-hidden relative bg-gradient-to-br from-jinn-obsidian via-jinn-smoke to-background">
      {/* Smoke background behind canvas */}
      <MysticalBackground />

      <Canvas shadows dpr={[1, 2]} camera={{ fov: 45 }} className="relative z-10">
        <Suspense fallback={null}>
          <Stage environment="city" intensity={0.6}>
            <ModelWithDecal
              modelUrl={modelUrl}
              decalUrl={decalUrl}
              decalScale={decalScale}
              decalPosition={decalPosition}
              textureSettings={textureSettings}
              color={activeColor}
              disableColorTint={disableColorTint}
            />
          </Stage>
          <OrbitControls makeDefault enableZoom={false} />
        </Suspense>
      </Canvas>
    </div>
  );
}

useGLTF.preload("/models/hoodie.glb");
useGLTF.preload("/models/tshirt.glb");
useGLTF.preload("/models/cap.glb");
useGLTF.preload("/models/bottle.glb");
