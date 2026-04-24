import React, { Suspense, useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, useTexture, Environment } from '@react-three/drei';
import * as THREE from 'three';

const NO_COLOR_CYCLE = new Set(['cap']);

const PRODUCTS = [
  { id: 'tshirt' as const, url: '/models/tshirt_webshop.glb', scale: 5.5, yOffset: -1.2 },
  { id: 'hoodie' as const, url: '/models/hoodie-webshop.glb', scale: 5.0, yOffset: -1.2 },
  { id: 'cap' as const, url: '/models/cap_webshop.glb', scale: 1.2, yOffset: 0.5 },
  { id: 'bottle' as const, url: '/models/bottle-webshop.glb', scale: 12.0, yOffset: -0.2 },
];

const CYCLE_INTERVAL = 4500;
const GLITCH_OUT_MS = 350;
const GLITCH_IN_MS = 350;
const GAP_MS = 80;
const TRANSPARENT_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const APPAREL_COLORS = ['#231f20', '#d1d5db', '#7c3aed', '#ff6a00', '#4c1d95', '#cbd5e1', '#1a1a2e', '#f5f0e6', '#ffffff'];

const HeroModel = ({ product, color, transitionProgress, rotationRef, isPrimary }: {
  product: typeof PRODUCTS[number];
  color: string;
  transitionProgress: number;
  rotationRef: React.MutableRefObject<number>;
  isPrimary?: boolean;
}) => {
  const { scene } = useGLTF(product.url);
  const groupRef = useRef<THREE.Group>(null);
  const bodyMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const glitchUniformsRef = useRef<{ uGlitch: { value: number }; uTime: { value: number }; uOpacity: { value: number } }[]>([]);
  const timeRef = useRef(0);

  const clonedScene = useMemo(() => {
    const clone = scene.clone();
    bodyMatsRef.current = [];
    glitchUniformsRef.current = [];

    clone.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const m = child as THREE.Mesh;
      const name = m.name.toLowerCase();
      const isPrint = name.includes('print');

      if (isPrint) {
        m.visible = false;
        return;
      }

      const processMat = (mat: THREE.Material) => {
        const std = (mat as THREE.MeshStandardMaterial).clone();
        const matName = std.name.toLowerCase();
        if (matName.includes('blackring')) {
          std.color.set('#000000');
          std.roughness = 0.5;
          std.metalness = 0;
        } else if (NO_COLOR_CYCLE.has(product.id)) {
          std.color.set(color);
          std.roughness = 0.85;
          std.metalness = 0.05;
        } else {
          std.color.set(color);
          std.map = null;
          std.roughness = 0.85;
          std.metalness = 0.05;
        }
        std.opacity = 1;
        std.transparent = false;
        std.depthWrite = true;

        const uniforms = { uGlitch: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 } };
        glitchUniformsRef.current.push(uniforms);

        std.onBeforeCompile = (shader) => {
          shader.uniforms.uGlitch = uniforms.uGlitch;
          shader.uniforms.uTime = uniforms.uTime;
          shader.uniforms.uOpacity = uniforms.uOpacity;

          shader.vertexShader = shader.vertexShader.replace(
            '#include <common>',
            `#include <common>
            uniform float uGlitch;
            uniform float uTime;
            float heroRand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }`
          );
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            if (uGlitch > 0.01) {
              float sliceY = floor(transformed.z * 12.0 + uTime * 15.0);
              float sr = heroRand(vec2(sliceY, uTime * 2.0));
              if (sr > 0.85) {
                transformed.x += (sr - 0.85) * 0.8 * uGlitch * sin(uTime * 30.0);
              }
              transformed.y += sin(transformed.z * 20.0 + uTime * 10.0) * 0.005 * uGlitch;
            }`
          );

          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <common>',
            `#include <common>
            uniform float uGlitch;
            uniform float uTime;
            uniform float uOpacity;`
          );
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
            if (uGlitch > 0.01) {
              float shift = uGlitch * 0.05;
              gl_FragColor.r += shift;
              gl_FragColor.b -= shift;
              float scanline = sin(gl_FragCoord.y * 1.5 + uTime * 8.0) * 0.5 + 0.5;
              scanline = pow(scanline, 12.0) * uGlitch * 0.12;
              gl_FragColor.rgb += vec3(scanline);
            }
            gl_FragColor.a *= uOpacity;`
          );
        };

        std.needsUpdate = true;
        bodyMatsRef.current.push(std);
        return std;
      };

      if (Array.isArray(m.material)) m.material = m.material.map(processMat);
      else if (m.material) m.material = processMat(m.material);
    });
    return clone;
  }, [scene, product.id]);

  useEffect(() => {
    bodyMatsRef.current.forEach(mat => {
      if (!mat.name.toLowerCase().includes('blackring')) {
        mat.color.set(color);
        mat.needsUpdate = true;
      }
    });
  }, [color]);

  useFrame((_, delta) => {
    timeRef.current += delta;
    if (isPrimary) rotationRef.current += delta * 0.4;
    if (groupRef.current) groupRef.current.rotation.y = rotationRef.current;

    const opacity = 1 - transitionProgress;
    const isFading = opacity < 0.99;
    glitchUniformsRef.current.forEach(u => {
      u.uGlitch.value = transitionProgress;
      u.uTime.value = timeRef.current;
      u.uOpacity.value = opacity;
    });

    bodyMatsRef.current.forEach((mat) => {
      const nextTransparent = isFading;
      if (mat.transparent !== nextTransparent) {
        mat.transparent = nextTransparent;
        mat.needsUpdate = true;
      }
    });
  });

  return (
    <group ref={groupRef} scale={product.scale} position={[0, product.yOffset, 0]}>
      <primitive object={clonedScene} />
    </group>
  );
};

interface CycleState { productIndex: number; color: string; }

const HeroCarouselScene = () => {
  const pickForProduct = useCallback((idx: number): CycleState => ({
    productIndex: idx,
    color: APPAREL_COLORS[Math.floor(Math.random() * APPAREL_COLORS.length)],
  }), []);

  const [current, setCurrent] = useState<CycleState>(() => pickForProduct(0));
  const [transition, setTransition] = useState(0);
  const transitionRef = useRef(0);
  const phaseRef = useRef<'idle' | 'glitch-out' | 'gap' | 'glitch-in'>('idle');
  const nextProductIdx = useRef(1);
  const sharedRotation = useRef(0);
  const pendingNext = useRef<CycleState | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      const idx = nextProductIdx.current;
      nextProductIdx.current = (idx + 1) % PRODUCTS.length;
      pendingNext.current = pickForProduct(idx);
      phaseRef.current = 'glitch-out';
      transitionRef.current = 0;
    }, CYCLE_INTERVAL);
    return () => clearInterval(interval);
  }, [pickForProduct]);

  useFrame((_, delta) => {
    if (phaseRef.current === 'glitch-out') {
      transitionRef.current = Math.min(1, transitionRef.current + delta / (GLITCH_OUT_MS / 1000));
      setTransition(transitionRef.current);
      if (transitionRef.current >= 1) { phaseRef.current = 'gap'; transitionRef.current = 0; }
    } else if (phaseRef.current === 'gap') {
      transitionRef.current += delta * 1000;
      if (transitionRef.current >= GAP_MS) {
        if (pendingNext.current) { setCurrent(pendingNext.current); pendingNext.current = null; }
        phaseRef.current = 'glitch-in';
        transitionRef.current = 0;
        setTransition(1);
      }
    } else if (phaseRef.current === 'glitch-in') {
      transitionRef.current = Math.min(1, transitionRef.current + delta / (GLITCH_IN_MS / 1000));
      setTransition(1 - transitionRef.current);
      if (transitionRef.current >= 1) { phaseRef.current = 'idle'; transitionRef.current = 0; setTransition(0); }
    }
  });

  return (
    <>
      <ambientLight intensity={0.9} />
      <spotLight position={[5, 5, 5]} angle={0.3} penumbra={1} intensity={0.6} />
      <Environment preset="city" />
      <group position={[0, -1.8, 0]}>
        <Suspense fallback={null}>
          <HeroModel
            product={PRODUCTS[current.productIndex]}
            color={current.color}
            transitionProgress={transition}
            rotationRef={sharedRotation}
            isPrimary={true}
          />
        </Suspense>
      </group>
    </>
  );
};

const Hero3DCarousel = () => (
  <div className="w-full h-full">
    <Canvas
      camera={{ position: [0, 0, 10], fov: 35 }}
      dpr={[1, 1.5]}
      gl={{ alpha: true }}
      style={{ background: 'transparent' }}
    >
      <Suspense fallback={null}>
        <HeroCarouselScene />
      </Suspense>
    </Canvas>
  </div>
);

PRODUCTS.forEach((p) => useGLTF.preload(p.url));

export default Hero3DCarousel;
