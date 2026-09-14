import React, { useRef, useState, useEffect, Suspense, useMemo, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';

import { useGLTF, useTexture, Text, Environment, Float, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

// 3D gradient background rendered as a full-screen quad behind the scene
const GradientBackground = () => {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uColorTop: { value: new THREE.Color('#4a4a4a') },
        uColorMid: { value: new THREE.Color('#3a3a3a') },
        uColorBottom: { value: new THREE.Color('#2e2e2e') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColorTop;
        uniform vec3 uColorMid;
        uniform vec3 uColorBottom;
        varying vec2 vUv;
        void main() {
          vec3 color = mix(uColorBottom, uColorMid, smoothstep(0.0, 0.5, vUv.y));
          color = mix(color, uColorTop, smoothstep(0.5, 1.0, vUv.y));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
  }, []);

  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={-1000}>
      <planeGeometry args={[2, 2]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
};

// Model loading order: smallest to largest file size
const MODEL_LOAD_ORDER: { id: 'cap' | 'bottle' | 'tshirt' | 'hoodie'; url: string }[] = [
    { id: 'cap', url: '/models/cap_webshop.glb' },
    { id: 'bottle', url: '/models/bottle-webshop.glb' },
    { id: 'tshirt', url: '/models/tshirt_webshop.glb' },
    { id: 'hoodie', url: '/models/hoodie-webshop.glb' },
];

const CameraHandler = ({ isFullscreen }: { isFullscreen: boolean }) => {
    const { camera } = useThree();

    useEffect(() => {
        if (!isFullscreen) {
            camera.position.set(0, 0, 12);
            camera.lookAt(0, 0, 0);
            camera.updateProjectionMatrix();
        }
    }, [isFullscreen, camera]);
    return null;
};

// Colors aligned with Shop.tsx and logo filenames for auto-cycling
const AUTO_CYCLE_COLORS = [
    '#231f20', '#d1d5db', '#00ab98', '#00aeef', '#387bbf', '#8358a4', '#ffffff', '#e78fab', '#a1d7c0'
];

interface ProductModelProps {
    modelUrl: string;
    position: [number, number, number];
    scale: number;
    onClick: () => void;
    label: string;
    price?: number;
    enableDesignCycle?: boolean;
    enableColorCycle?: boolean;
    initialColor?: string;
    rotationOffset?: number;
    isActive: boolean;
    isCustomizing: boolean;
    color?: string;
    designs?: { front: string; back: string };
    activeZone?: 'front' | 'back';
    mode?: 'showcase' | 'customizing';
    isFullscreen?: boolean;
    cycleDesignsFront?: string[];
    cycleDesignsBack?: string[];
    textYOffset?: number;
    colorToLogoMap?: Record<string, string>;
    hasUserInteracted?: boolean;
    designColorMap?: Record<string, string[]>;
    urlToFilename?: Record<string, string>;
    cycleDuration?: number;
    cycleOffset?: number;
    swipeDirection?: 'up' | 'down';
    swipeAxis?: 'x' | 'y' | 'z';
    allowedCycleColors?: string[];
    productId?: string;
    activeColorsRef?: React.MutableRefObject<Record<string, string>>;
    onDesignsUpdate?: (designs: { front: string; back: string }) => void;
    designReplacements?: Record<string, string>;
    designVariantMap?: Record<string, { url: string; lightUrl?: string; darkColors?: string[]; lightColors?: string[] }>;
    designSourceKey?: string | null;
}

const ProductModel = ({
    modelUrl, position, scale, onClick, label, price,
    isActive, isCustomizing,
    enableDesignCycle = false, enableColorCycle = false,
    initialColor = "#1a1a1a", rotationOffset = 0,
    color, designs, activeZone,
    mode = 'customizing', isFullscreen = false,
    cycleDesignsFront, cycleDesignsBack,
    textYOffset = 1.2,
    isLoaded = true, onLoadComplete,
    colorToLogoMap, hasUserInteracted = false,
    designColorMap, urlToFilename,
    cycleDuration = 6000, cycleOffset = 0,
    swipeDirection = 'down', swipeAxis = 'y',
    allowedCycleColors, productId,
    activeColorsRef, onDesignsUpdate,
    designReplacements, designVariantMap,
    designSourceKey,
}: ProductModelProps & { isLoaded?: boolean; onLoadComplete?: () => void }) => {
    const groupRef = useRef<THREE.Group>(null);
    const [hovered, setHovered] = useState(false);
    const { scene } = useGLTF(modelUrl);

    const entranceProgress = useRef(0);
    const [hasAnimatedIn, setHasAnimatedIn] = useState(false);

    useEffect(() => {
        if (scene && onLoadComplete) onLoadComplete();
    }, [scene, onLoadComplete]);

    const [currentDesignIndex, setCurrentDesignIndex] = useState(() =>
        enableDesignCycle ? Math.floor(Math.random() * (cycleDesignsFront?.length || 0)) : 0
    );
    const designIndexRef = useRef(currentDesignIndex);
    useEffect(() => { designIndexRef.current = currentDesignIndex; }, [currentDesignIndex]);

    const [currentBackDesignIndex, setCurrentBackDesignIndex] = useState(() =>
        enableDesignCycle ? Math.floor(Math.random() * (cycleDesignsBack?.length || 0)) : 0
    );
    const backDesignIndexRef = useRef(currentBackDesignIndex);
    useEffect(() => { backDesignIndexRef.current = currentBackDesignIndex; }, [currentBackDesignIndex]);

    const isCycling = useMemo(() => {
        if (!enableDesignCycle && !enableColorCycle) return false;
        if (mode === 'showcase') return true;
        if (mode === 'customizing' && !hasUserInteracted) return true;
        return false;
    }, [enableDesignCycle, enableColorCycle, mode, hasUserInteracted]);

    const currentPosition = useRef(new THREE.Vector3(...position));
    const currentScale = useRef(0);
    const currentOpacity = useRef(mode === 'showcase' ? 1 : (isActive ? 1 : 0.05));

    const stateRef = useRef({
        isActive, isCustomizing,
        frontUrl: null as string | null,
        backUrl: null as string | null,
        label, activeZone, mode,
        designTransitionProgress: 0,
        hasUserInteracted, isCycling: false,
        isMysticalDesign: false,
    });
    const bodyMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
    const frontMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
    const backMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);

    const targetColorRef = useRef(new THREE.Color(
        enableColorCycle
            ? (allowedCycleColors || AUTO_CYCLE_COLORS)[Math.floor(Math.random() * (allowedCycleColors || AUTO_CYCLE_COLORS).length)]
            : initialColor
    ));

    const previousColorRef = useRef(new THREE.Color(
        enableColorCycle
            ? (allowedCycleColors || AUTO_CYCLE_COLORS)[Math.floor(Math.random() * (allowedCycleColors || AUTO_CYCLE_COLORS).length)]
            : initialColor
    ));
    const colorTransitionProgress = useRef(1);
    const isColorTransitioning = useRef(false);
    const holoShaderMaterialsRef = useRef<THREE.ShaderMaterial[]>([]);
    const modelBoundsRef = useRef({ minY: -1, maxY: 1, height: 2 });
    const colorTransitionTimeRef = useRef(0);

    const designTransitionProgress = useRef(1);
    const isDesignTransitioning = useRef(false);
    const designTransitionTimeRef = useRef(0);
    const isGlitchingFront = useRef(false);
    const isGlitchingBack = useRef(false);

    // Blue circular "conjuring" reveal used when a freshly generated design first appears
    const magicRevealProgress = useRef(1);
    const isMagicRevealing = useRef(false);
    const isMagicFront = useRef(false);
    const isMagicBack = useRef(false);


    // Mystical loader is now rendered into the projected design canvas itself
    // (see MysticalCanvas), so no per-frame texture transforms are needed here.


    const clonedScene = useMemo(() => scene.clone(), [scene, enableDesignCycle, enableColorCycle, label, swipeDirection, swipeAxis, initialColor]);

    useEffect(() => {
        bodyMaterialsRef.current = [];
        frontMaterialsRef.current = [];
        backMaterialsRef.current = [];
        holoShaderMaterialsRef.current = [];

        let stableMinY = Infinity;
        let stableMaxY = -Infinity;

        clonedScene.updateMatrixWorld(true);

        clonedScene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const m = child as THREE.Mesh;
                if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();

                if (m.geometry.boundingBox) {
                    const bbox = m.geometry.boundingBox!;
                    const dx = bbox.max.x - bbox.min.x;
                    const dy = bbox.max.y - bbox.min.y;
                    const dz = bbox.max.z - bbox.min.z;
                    let min, max;
                    if (dy >= dx && dy >= dz) { min = bbox.min.y; max = bbox.max.y; }
                    else if (dx >= dy && dx >= dz) { min = bbox.min.x; max = bbox.max.x; }
                    else { min = bbox.min.z; max = bbox.max.z; }
                    stableMinY = Math.min(stableMinY, min);
                    stableMaxY = Math.max(stableMaxY, max);
                }
            }
        });

        if (stableMinY === Infinity) { stableMinY = -1; stableMaxY = 1; }
        const worldHeight = stableMaxY - stableMinY;

        clonedScene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                const m = child as THREE.Mesh;
                const name = m.name.toLowerCase();
                const isPrintArea = name.includes("print") || m.userData.is_print_area;

                if (!isPrintArea) {
                    m.renderOrder = 0;
                    const processBodyMaterial = (material: THREE.Material) => {
                        const mat = material as THREE.MeshStandardMaterial;
                        const matName = mat.name.toLowerCase();

                        if (matName.includes('blackring')) {
                            const ringMat = mat.clone();
                            ringMat.color.set('#000000');
                            ringMat.roughness = 0.5;
                            ringMat.metalness = 0;
                            ringMat.transparent = true;
                            ringMat.opacity = 1;
                            bodyMaterialsRef.current.push(ringMat);
                            return ringMat;
                        }

                        if (matName.includes('blackring')) return mat;

                        const newMat = mat.clone();
                        const startColor = enableColorCycle ? targetColorRef.current : new THREE.Color(initialColor);
                        newMat.color.copy(startColor);

                        if (enableColorCycle) {
                            newMat.map = null;
                            newMat.roughness = 0.85;
                            newMat.metalness = 0.05;
                            (newMat as any).sheen = 0.3;
                            (newMat as any).sheenRoughness = 0.5;
                            (newMat as any).sheenColor = new THREE.Color(0xffffff);
                            (newMat as any).clearcoat = 0.0;
                            (newMat as any).clearcoatRoughness = 0.0;

                            newMat.userData.uniforms = {
                                uRevealProgress: { value: 1.0 },
                                uOldColor: { value: new THREE.Color(targetColorRef.current) },
                                uNewColor: { value: new THREE.Color(targetColorRef.current) },
                                uTime: { value: 0 },
                                uModelHeight: { value: worldHeight * 1.05 },
                                uModelMinY: { value: stableMinY - (worldHeight * 0.025) }
                            };

                            newMat.onBeforeCompile = (shader) => {
                                shader.uniforms.uRevealProgress = newMat.userData.uniforms.uRevealProgress;
                                shader.uniforms.uOldColor = newMat.userData.uniforms.uOldColor;
                                shader.uniforms.uNewColor = newMat.userData.uniforms.uNewColor;
                                shader.uniforms.uTime = newMat.userData.uniforms.uTime;
                                shader.uniforms.uModelHeight = newMat.userData.uniforms.uModelHeight;
                                shader.uniforms.uModelMinY = newMat.userData.uniforms.uModelMinY;

                                shader.vertexShader = shader.vertexShader.replace(
                                    '#include <common>',
                                    `#include <common>
                                    varying vec3 vWorldPos;`
                                );
                                shader.vertexShader = shader.vertexShader.replace(
                                    '#include <begin_vertex>',
                                    `#include <begin_vertex>
                                    vec4 worldP = modelMatrix * vec4(position, 1.0);
                                    vWorldPos = worldP.xyz;`
                                );

                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <common>',
                                    `#include <common>
                                    uniform float uRevealProgress;
                                    uniform vec3 uOldColor;
                                    uniform vec3 uNewColor;
                                    uniform float uTime;
                                    uniform float uModelHeight;
                                    uniform float uModelMinY;
                                    varying vec3 vWorldPos;
                                    
                                    float hash_fire(vec2 p) {
                                        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                                    }
                                    float noise_fire(vec2 p) {
                                        vec2 i = floor(p);
                                        vec2 f = fract(p);
                                        f = f * f * (3.0 - 2.0 * f);
                                        float a = hash_fire(i);
                                        float b = hash_fire(i + vec2(1.0, 0.0));
                                        float c = hash_fire(i + vec2(0.0, 1.0));
                                        float d = hash_fire(i + vec2(1.0, 1.0));
                                        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
                                    }
                                    float fbm_fire(vec2 p) {
                                        float v = 0.0;
                                        float amp = 0.5;
                                        for (int i = 0; i < 4; i++) {
                                            v += amp * noise_fire(p);
                                            p *= 2.02;
                                            amp *= 0.5;
                                        }
                                        return v;
                                    }`
                                );

                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <color_fragment>',
                                    `#include <color_fragment>
                                    float normalizedY = (vWorldPos.y - uModelMinY) / uModelHeight;
                                    normalizedY = clamp(normalizedY, -0.35, 1.35);
                                    ${swipeDirection === 'down' ? 'normalizedY = 1.0 - normalizedY;' : ''}
                                    float edgeWidth = 0.12;
                                    // flame-shaped boundary: fbm licks distort the sweep line
                                    vec2 flameUv = vec2(vWorldPos.x * 6.0 + vWorldPos.z * 6.0, normalizedY * 5.0 - uTime * 1.6);
                                    float flame = fbm_fire(flameUv);
                                    float flameLick = (flame - 0.5) * edgeWidth * 1.1;
                                    float wavyY = normalizedY + flameLick;
                                    // travel the full band (incl. soft edge + flame licks) at a constant rate,
                                    // so the front does not appear to accelerate as it leaves the model
                                    float sweepMargin = edgeWidth * 1.6;
                                    float cutoff = mix(-sweepMargin, 1.0 + sweepMargin, uRevealProgress);
                                    float blend = smoothstep(cutoff - edgeWidth, cutoff + edgeWidth * 0.2, wavyY);
                                    vec3 transitionColor = mix(uNewColor, uOldColor, blend);
                                    diffuseColor.rgb = transitionColor;
                                    float edgeDist = abs(wavyY - cutoff);
                                    if (edgeDist < edgeWidth * 1.6 && uRevealProgress > 0.01 && uRevealProgress < 0.99) {
                                        float edgeIntensity = 1.0 - (edgeDist / (edgeWidth * 1.6));
                                        edgeIntensity = pow(edgeIntensity, 1.6);
                                        // smokeless fire palette: ember red -> ember orange -> gold -> white core
                                        float heat = clamp(edgeIntensity * (0.65 + flame * 0.7), 0.0, 1.0);
                                        vec3 ember = vec3(0.45, 0.03, 0.0);
                                        vec3 blaze = vec3(0.95, 0.28, 0.03);
                                        vec3 gold  = vec3(1.0, 0.72, 0.18);
                                        vec3 core  = vec3(1.0, 0.96, 0.82);
                                        vec3 fireCol = mix(ember, blaze, smoothstep(0.0, 0.45, heat));
                                        fireCol = mix(fireCol, gold, smoothstep(0.45, 0.78, heat));
                                        fireCol = mix(fireCol, core, smoothstep(0.86, 1.0, heat));
                                        // flicker + rising ember sparks
                                        float flicker = 0.75 + 0.25 * fbm_fire(flameUv * 2.3 + vec2(uTime * 3.0, -uTime * 4.0));
                                        float sparks = pow(fbm_fire(flameUv * 5.5 + vec2(0.0, -uTime * 6.0)), 6.0);
                                        diffuseColor.rgb += fireCol * edgeIntensity * flicker * 1.35;
                                        diffuseColor.rgb += core * sparks * edgeIntensity * 1.2;
                                        // scorched darkening just ahead of the flame front
                                        float char = smoothstep(edgeWidth * 1.6, edgeWidth * 0.55, edgeDist) * step(cutoff, wavyY);
                                        diffuseColor.rgb *= mix(1.0, 0.45, char * 0.55);
                                    }`
                                );

                                newMat.userData.shader = shader;
                            };

                            bodyMaterialsRef.current.push(newMat);
                            holoShaderMaterialsRef.current.push(newMat as any);
                            return newMat;
                        } else {
                            const isBottlePart = productId === 'bottle';
                            const isBlackRing = mat.name === 'BlackRing';

                            if (isBottlePart && isBlackRing) {
                                newMat.transparent = true;
                                newMat.opacity = 0.3;
                                newMat.depthWrite = false;
                            } else {
                                newMat.transparent = false;
                            }
                            newMat.needsUpdate = true;
                            bodyMaterialsRef.current.push(newMat);
                            return newMat;
                        }
                    };

                    if (Array.isArray(m.material)) {
                        m.material = m.material.map(mat => processBodyMaterial(mat));
                    } else if (m.material) {
                        m.material = processBodyMaterial(m.material);
                    }
                } else {
                    m.renderOrder = 1;
                    const isBack = name.includes("back") || m.userData.print_location === 'back';

                    const setupPrintMat = () => {
                        m.visible = true;
                        const mat = m.material as THREE.MeshStandardMaterial;
                        if (mat) {
                            const newMat = mat.clone();
                            newMat.color.set('#ffffff');
                            newMat.transparent = true;
                            newMat.opacity = 1;
                            newMat.toneMapped = false;
                            newMat.roughness = 1;
                            newMat.metalness = 0;
                            newMat.polygonOffset = true;
                            newMat.polygonOffsetFactor = -1;
                            newMat.polygonOffsetUnits = -1;

                            newMat.userData.uniforms = {
                                uRevealProgress: { value: 1.0 },
                                uTime: { value: 0 },
                                uGlitchIntensity: { value: 0 },
                                uMagicProgress: { value: 1.0 }
                            };

                            newMat.onBeforeCompile = (shader) => {
                                shader.uniforms.uRevealProgress = newMat.userData.uniforms.uRevealProgress;
                                shader.uniforms.uTime = newMat.userData.uniforms.uTime;
                                shader.uniforms.uGlitchIntensity = newMat.userData.uniforms.uGlitchIntensity;
                                shader.uniforms.uMagicProgress = newMat.userData.uniforms.uMagicProgress;


                                shader.vertexShader = shader.vertexShader.replace(
                                    '#include <common>',
                                    `#include <common>
                                    varying vec2 vGlitchUv;`
                                );
                                shader.vertexShader = shader.vertexShader.replace(
                                    '#include <uv_vertex>',
                                    `#include <uv_vertex>
                                    vGlitchUv = uv;`
                                );

                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <common>',
                                    `#include <common>
                                    uniform float uRevealProgress;
                                    uniform float uTime;
                                    uniform float uGlitchIntensity;
                                    uniform float uMagicProgress;
                                    varying vec2 vGlitchUv;
                                    float glitchHash(float n) { return fract(sin(n) * 43758.5453123); }
                                    float glitchHash2D(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`
                                );

                                shader.fragmentShader = shader.fragmentShader.replace(
                                    '#include <color_fragment>',
                                    `#include <color_fragment>
                                    if (uGlitchIntensity > 0.01) {
                                        float flickerSpeed = 35.0;
                                        float flicker = glitchHash(floor(uTime * flickerSpeed));
                                        float lineNoise = glitchHash(floor(vGlitchUv.y * 35.0 + uTime * 20.0));
                                        float glitchLine = step(0.88, lineNoise) * uGlitchIntensity;
                                        float noise = glitchHash2D(vGlitchUv * 80.0 + uTime * 6.0);
                                        float digitalNoise = step(0.75, noise) * uGlitchIntensity;
                                        vec2 blockUV = floor(vGlitchUv * 6.0);
                                        float blockNoise = glitchHash2D(blockUV + floor(uTime * 10.0));
                                        float blockGlitch = step(0.85, blockNoise) * uGlitchIntensity;
                                        float fadeAlpha = abs(uRevealProgress * 2.0 - 1.0);
                                        fadeAlpha = pow(fadeAlpha, 0.8);
                                        float flickerAlpha = mix(fadeAlpha, flicker * fadeAlpha, uGlitchIntensity * 0.6);
                                        vec3 holoColor = vec3(
                                            0.4 + 0.6 * sin(uTime * 6.0),
                                            0.4 + 0.6 * sin(uTime * 6.0 + 2.094),
                                            0.4 + 0.6 * sin(uTime * 6.0 + 4.189)
                                        );
                                        float totalGlitch = glitchLine + digitalNoise + blockGlitch;
                                        diffuseColor.rgb += holoColor * totalGlitch * 0.8;
                                        diffuseColor.rgb = mix(diffuseColor.rgb, holoColor, blockGlitch * 0.4);
                                        float shift = sin(uTime * 40.0) * uGlitchIntensity * 0.12;
                                        diffuseColor.r += shift;
                                        diffuseColor.b -= shift;
                                        diffuseColor.a *= flickerAlpha;
                                        float scanline = sin(vGlitchUv.y * 120.0 + uTime * 12.0) * 0.5 + 0.5;
                                        scanline = pow(scanline, 2.0);
                                        diffuseColor.rgb += vec3(0.15, 0.4, 0.8) * scanline * uGlitchIntensity * 0.3;
                                        if (uGlitchIntensity > 0.92) {
                                            diffuseColor.rgb += vec3(1.0) * (uGlitchIntensity - 0.92) * 2.0;
                                        }
                                    }
                                    if (uMagicProgress < 0.999) {
                                        #ifdef USE_MAP
                                            vec2 mUv = vMapUv;
                                        #else
                                            vec2 mUv = vGlitchUv;
                                        #endif
                                        vec2 dCenter = mUv - vec2(0.5);
                                        float radius = length(dCenter) / 0.7071;
                                        float edge = 0.18;
                                        float cutoff = mix(-edge, 1.0 + edge, uMagicProgress);
                                        float ang = atan(dCenter.y, dCenter.x);
                                        float wob = sin(ang * 7.0 + uTime * 5.0) * 0.014 + sin(ang * 15.0 - uTime * 3.0) * 0.008;
                                        float front = cutoff + wob;
                                        float reveal = smoothstep(front, front - edge, radius);
                                        float ring = smoothstep(edge, 0.0, abs(radius - front)) * reveal;
                                        vec3 blueGlow = mix(vec3(0.06, 0.36, 0.98), vec3(0.62, 0.92, 1.0), ring);
                                        float spark = step(0.85, glitchHash2D(mUv * 90.0 + floor(uTime * 20.0))) * ring;
                                        diffuseColor.rgb += blueGlow * ring * 1.7 + vec3(0.85, 0.96, 1.0) * spark * 0.9;
                                        diffuseColor.a *= reveal;
                                    }`
                                );

                                newMat.userData.shader = shader;
                            };

                            m.material = newMat;
                            return newMat;
                        }
                        return null;
                    };

                    const newMat = setupPrintMat();
                    if (newMat) {
                        if (isBack) backMaterialsRef.current.push(newMat);
                        else frontMaterialsRef.current.push(newMat);
                    }
                }
            }
        });

        if ((productId === 'hoodie' || productId === 'bottle' || productId === 'tshirt') && stableMinY !== Infinity) {
            modelBoundsRef.current = { minY: stableMinY, maxY: stableMaxY, height: worldHeight };
            holoShaderMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms?.uModelHeight && mat.userData?.uniforms?.uModelMinY) {
                    mat.userData.uniforms.uModelHeight.value = modelBoundsRef.current.height;
                    mat.userData.uniforms.uModelMinY.value = modelBoundsRef.current.minY;
                }
            });
        }
    }, [clonedScene, initialColor, enableDesignCycle, label, swipeDirection, swipeAxis]);

    useEffect(() => {
        if (color && (hasUserInteracted || !enableColorCycle)) {
            const newColor = new THREE.Color(color);
            if (enableColorCycle && holoShaderMaterialsRef.current.length > 0) {
                const currentColor = targetColorRef.current;
                if (!currentColor.equals(newColor)) {
                    previousColorRef.current.copy(currentColor);
                    targetColorRef.current.copy(newColor);
                    colorTransitionProgress.current = 0;
                    isColorTransitioning.current = true;
                    colorTransitionTimeRef.current = 0;
                    holoShaderMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uOldColor.value.copy(previousColorRef.current);
                            mat.userData.uniforms.uNewColor.value.copy(newColor);
                            mat.userData.uniforms.uRevealProgress.value = 0;
                        }
                    });
                }
            } else {
                targetColorRef.current.copy(newColor);
                if (isCustomizing) {
                    bodyMaterialsRef.current.forEach(mat => mat.color.copy(newColor));
                }
            }
        }
    }, [color, isCustomizing, label, hasUserInteracted, enableColorCycle]);

    const frontCycleList = cycleDesignsFront || [];
    const baseFrontCycleUrl = isCycling ? frontCycleList[currentDesignIndex % frontCycleList.length] : null;

    const getEffectiveUrl = (url: string | null) => {
        if (!url || !designReplacements) return url;
        const replacement = designReplacements[url];
        if (replacement) {
            const hex = '#' + targetColorRef.current.getHexString();
            const altColors = ['#e78fab', '#a1d7c0', '#00aeef'];
            if (altColors.includes(hex)) return replacement;
        }
        return url;
    };

    const frontCycleUrl = getEffectiveUrl(baseFrontCycleUrl);
    const backCycleList = cycleDesignsBack || null;
    const baseBackCycleUrl = isCycling && backCycleList ? backCycleList[currentBackDesignIndex % backCycleList.length] : null;
    const backCycleUrl = getEffectiveUrl(baseBackCycleUrl);

    const [colorMatchedFrontDesign, setColorMatchedFrontDesign] = useState<string | null>(null);

    const isHoodieOrTshirt = productId === 'hoodie' || productId === 'tshirt' || (label && (label.toLowerCase().includes('hoodie') || label.toLowerCase().includes('tee')));

    const findLogoForColor = useCallback((hexColor: string, logoMap: Record<string, string> | undefined): string | null => {
        if (!logoMap) return null;
        if (logoMap[hexColor]) return logoMap[hexColor];
        const lower = hexColor.toLowerCase();
        for (const [key, value] of Object.entries(logoMap)) {
            if (key.toLowerCase() === lower) return value;
        }
        return null;
    }, []);

    useEffect(() => {
        if (isHoodieOrTshirt && colorToLogoMap && Object.keys(colorToLogoMap).length > 0) {
            const currentColorHex = '#' + targetColorRef.current.getHexString();
            const logo = findLogoForColor(currentColorHex, colorToLogoMap);
            if (logo) setColorMatchedFrontDesign(logo);
            else {
                const firstLogo = Object.values(colorToLogoMap)[0];
                if (firstLogo) setColorMatchedFrontDesign(firstLogo);
            }
        }
    }, [colorToLogoMap, isHoodieOrTshirt, findLogoForColor]);

    useEffect(() => {
        if (isHoodieOrTshirt && colorToLogoMap) {
            const colorToUse = isCustomizing && hasUserInteracted && color
                ? color
                : '#' + targetColorRef.current.getHexString();
            const logo = findLogoForColor(colorToUse, colorToLogoMap);
            if (logo && logo !== colorMatchedFrontDesign) setColorMatchedFrontDesign(logo);
        }
    }, [isCustomizing, hasUserInteracted, label, color, colorToLogoMap, colorMatchedFrontDesign, isHoodieOrTshirt, findLogoForColor]);

    const shouldHideDesigns = isCustomizing && !isActive;

    const strictColorSyncFront = !shouldHideDesigns && (isHoodieOrTshirt && colorToLogoMap) ?
        colorToLogoMap[isCustomizing && hasUserInteracted && color ? color : ('#' + targetColorRef.current.getHexString())] : null;

    const manualFront = (isCustomizing && hasUserInteracted && designs?.front) ? designs.front : null;

    const frontUrl = shouldHideDesigns ? null :
        (isHoodieOrTshirt
            ? (strictColorSyncFront || colorMatchedFrontDesign || manualFront || designs?.front || null)
            : (manualFront || frontCycleUrl));

    const backUrl = shouldHideDesigns ? null :
        ((isCustomizing && hasUserInteracted && designs?.back) ? designs.back : backCycleUrl);

    const resolveVariantUrl = (url: string | null): string | null => {
        if (!url || !designVariantMap) return url;
        const asset = designVariantMap[url];
        if (!asset) return url;
        const currentHex = (isCustomizing && hasUserInteracted && color)
            ? color.toLowerCase()
            : ('#' + targetColorRef.current.getHexString()).toLowerCase();
        if (asset.lightColors?.length && asset.lightUrl) {
            if (asset.lightColors.some(c => c.toLowerCase() === currentHex)) return asset.lightUrl;
        }
        return asset.url || url;
    };

    const TRANSPARENT_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const safeFrontUrl = resolveVariantUrl(frontUrl) || TRANSPARENT_PIXEL;
    const safeBackUrl = resolveVariantUrl(backUrl) || TRANSPARENT_PIXEL;
    const isMysticalDesign = designSourceKey === "__mystical__";

    const prevFrontUrlRef = useRef<string | null>(null);
    const prevBackUrlRef = useRef<string | null>(null);
    const prevDesignSourceKeyRef = useRef<string | null | undefined>(designSourceKey);
    const hasInitializedUrls = useRef(false);

    // True when the underlying design source has not changed (e.g. user is just
    // moving/scaling/rotating the design on the print canvas, which produces a
    // new composited data-URL each frame). In that case we must NOT re-trigger
    // the glitch transition — only swap the texture in place.
    const isLiveTransformUpdate = (): boolean => {
        if (designSourceKey === undefined) return false;
        return prevDesignSourceKeyRef.current === designSourceKey;
    };

    const isColorOnlyChange = (prevUrl: string | null, newUrl: string): boolean => {
        if (!prevUrl || prevUrl === newUrl) return false;
        const getBaseDesign = (url: string): string | null => {
            const match = url.match(/\/([^/]+)-(?:[0-9a-fA-F]{6}|\d+|grey-white)(?:-[a-zA-Z0-9]+)?\.png$/);
            if (match) return match[1];
            return null;
        };
        const prevBase = getBaseDesign(prevUrl);
        const newBase = getBaseDesign(newUrl);
        if (prevBase && newBase && prevBase === newBase) return true;
        return false;
    };

    useEffect(() => {
        if (!hasInitializedUrls.current) {
            hasInitializedUrls.current = true;
            prevFrontUrlRef.current = safeFrontUrl;
            prevBackUrlRef.current = safeBackUrl;
        }
    }, [safeFrontUrl, safeBackUrl]);

    const [initialSafeFront] = useState(safeFrontUrl);
    const [initialSafeBack] = useState(safeBackUrl);
    const initialFrontTex = useTexture(initialSafeFront) as THREE.Texture;
    const initialBackTex = useTexture(initialSafeBack) as THREE.Texture;

    const [frontTextureBase, setFrontTextureBase] = useState<THREE.Texture>(initialFrontTex);
    const [backTextureBase, setBackTextureBase] = useState<THREE.Texture>(initialBackTex);

    const pendingFrontTexRef = useRef<THREE.Texture | null>(null);
    const pendingBackTexRef = useRef<THREE.Texture | null>(null);
    const hasPendingFrontUpdate = useRef(false);
    const hasPendingBackUpdate = useRef(false);

    // A freshly conjured design arrives right after the mystical loader state
    const isFreshGeneration = (): boolean =>
        prevDesignSourceKeyRef.current === "__mystical__" &&
        designSourceKey !== "__mystical__" &&
        !!designSourceKey;

    const startMagicReveal = (which: 'front' | 'back') => {
        magicRevealProgress.current = 0;
        isMagicRevealing.current = true;
        if (which === 'front') isMagicFront.current = true;
        else isMagicBack.current = true;
        const mats = which === 'front' ? frontMaterialsRef.current : backMaterialsRef.current;
        mats.forEach(mat => {
            if (mat.userData?.uniforms) {
                mat.userData.uniforms.uGlitchIntensity.value = 0;
                mat.userData.uniforms.uRevealProgress.value = 1;
                mat.userData.uniforms.uMagicProgress.value = 0;
            }
        });
    };

    useEffect(() => {
        if (safeFrontUrl === initialSafeFront) {
            setFrontTextureBase(initialFrontTex);
            return;
        }
        const skipGlitch = isLiveTransformUpdate() || isColorOnlyChange(prevFrontUrlRef.current, safeFrontUrl);
        const magic = isFreshGeneration();
        new THREE.TextureLoader().load(safeFrontUrl, (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            pendingFrontTexRef.current = tex;
            hasPendingFrontUpdate.current = true;
            if (frontMaterialsRef.current.length > 0 && magic) {
                setFrontTextureBase(tex);
                hasPendingFrontUpdate.current = false;
                startMagicReveal('front');
            } else if (frontMaterialsRef.current.length > 0 && !skipGlitch) {
                designTransitionProgress.current = 0;
                isDesignTransitioning.current = true;
                isGlitchingFront.current = true;
                frontMaterialsRef.current.forEach(mat => {
                    if (mat.userData?.uniforms) mat.userData.uniforms.uGlitchIntensity.value = 0;
                });
            } else {
                setFrontTextureBase(tex);
                hasPendingFrontUpdate.current = false;
            }
            prevFrontUrlRef.current = safeFrontUrl;
        });
    }, [safeFrontUrl, initialSafeFront, initialFrontTex]);

    useEffect(() => {
        if (safeBackUrl === initialSafeBack) {
            setBackTextureBase(initialBackTex);
            return;
        }
        const skipGlitch = isLiveTransformUpdate() || isColorOnlyChange(prevBackUrlRef.current, safeBackUrl);
        const magic = isFreshGeneration();
        new THREE.TextureLoader().load(safeBackUrl, (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            pendingBackTexRef.current = tex;
            hasPendingBackUpdate.current = true;
            if (backMaterialsRef.current.length > 0 && magic) {
                setBackTextureBase(tex);
                hasPendingBackUpdate.current = false;
                startMagicReveal('back');
            } else if (backMaterialsRef.current.length > 0 && !skipGlitch) {
                designTransitionProgress.current = 0;
                isDesignTransitioning.current = true;
                isGlitchingBack.current = true;
                backMaterialsRef.current.forEach(mat => {
                    if (mat.userData?.uniforms) mat.userData.uniforms.uGlitchIntensity.value = 0;
                });
            } else {
                setBackTextureBase(tex);
                hasPendingBackUpdate.current = false;
            }
            prevBackUrlRef.current = safeBackUrl;
        });
    }, [safeBackUrl, initialSafeBack, initialBackTex]);


    // Track the design source key so live-transform updates can be detected
    useEffect(() => {
        prevDesignSourceKeyRef.current = designSourceKey;
    }, [designSourceKey]);


    const frontTexture = useMemo(() => {
        const t = frontTextureBase.clone();
        t.needsUpdate = true;
        return t;
    }, [frontTextureBase]);

    const backTexture = useMemo(() => {
        const t = backTextureBase.clone();
        t.needsUpdate = true;
        return t;
    }, [backTextureBase]);

    useEffect(() => {
        frontTexture.colorSpace = THREE.SRGBColorSpace;
        frontTexture.center.set(0.5, 0.5);

        if (productId === 'hoodie') {
            frontTexture.flipY = false;
            frontTexture.wrapS = THREE.RepeatWrapping;
            frontTexture.wrapT = THREE.RepeatWrapping;
            frontTexture.repeat.set(24.4, 24.4);
            frontTexture.offset.set(0.21, -0.37);
        } else if (productId === 'cap') {
            frontTexture.flipY = false;
            frontTexture.wrapS = THREE.ClampToEdgeWrapping;
            frontTexture.wrapT = THREE.ClampToEdgeWrapping;
            frontTexture.repeat.set(7.28, 7.28);
            frontTexture.offset.set(0, 0.78);
        } else if (productId === 'tshirt') {
            frontTexture.flipY = true;
            frontTexture.wrapS = THREE.RepeatWrapping;
            frontTexture.wrapT = THREE.RepeatWrapping;
            frontTexture.repeat.set(3.4, -3.4);
            frontTexture.offset.set(-1.05, 3.00);
        } else if (productId === 'bottle') {
            frontTexture.flipY = false;
            frontTexture.wrapS = THREE.ClampToEdgeWrapping;
            frontTexture.wrapT = THREE.ClampToEdgeWrapping;
            frontTexture.center.set(0.5, 0.5);
            frontTexture.repeat.set(6.25, 6.25);
            frontTexture.offset.set(-0.3, 0.18);
        } else {
            frontTexture.flipY = true;
            frontTexture.wrapS = THREE.RepeatWrapping;
            frontTexture.wrapT = THREE.RepeatWrapping;
            frontTexture.repeat.set(-1, 1);
            frontTexture.offset.set(0, 0);
        }
        frontTexture.needsUpdate = true;

        backTexture.flipY = false;
        backTexture.colorSpace = THREE.SRGBColorSpace;
        backTexture.wrapS = THREE.ClampToEdgeWrapping;
        backTexture.wrapT = THREE.ClampToEdgeWrapping;
        backTexture.center.set(0.5, 0.5);

        if (productId === 'hoodie') {
            backTexture.repeat.set(-7.26, 7.26);
            backTexture.offset.set(-0.28, 1.90);
        } else if (productId === 'tshirt') {
            backTexture.repeat.set(5.31, 5.31);
            backTexture.offset.set(-0.25, 0.15);
        } else {
            backTexture.repeat.set(-1, 1);
            backTexture.offset.set(0, 0);
        }
        backTexture.needsUpdate = true;

        if (frontMaterialsRef.current.length > 0) {
            const hideDesigns = isCustomizing && !isActive;
            frontMaterialsRef.current.forEach(mat => {
                mat.map = frontTexture;
                mat.transparent = true;
                mat.depthWrite = false;
                mat.polygonOffset = true;
                mat.polygonOffsetFactor = -1;
                mat.needsUpdate = true;
                mat.visible = !hideDesigns && !!frontUrl;
            });
        }

        if (backMaterialsRef.current.length > 0) {
            const hideDesigns = isCustomizing && !isActive;
            backMaterialsRef.current.forEach(mat => {
                mat.map = backTexture;
                mat.transparent = true;
                mat.depthWrite = false;
                mat.polygonOffset = true;
                mat.polygonOffsetFactor = -1;
                mat.needsUpdate = true;
                mat.visible = !hideDesigns && !!backUrl;
            });
        }
    }, [frontTexture, backTexture, enableDesignCycle, isCustomizing, isActive, frontUrl, backUrl, label, productId]);

    useEffect(() => {
        if (!isCycling) return;

        const runCycle = () => {
            const len = cycleDesignsFront?.length || 1;
            let nextIndex = Math.floor(Math.random() * len);
            const currentIndex = designIndexRef.current;
            if (len > 1 && nextIndex === currentIndex % len) nextIndex = (nextIndex + 1) % len;
            setCurrentDesignIndex(nextIndex);

            if (enableColorCycle) {
                let allowedColors = [...(allowedCycleColors || AUTO_CYCLE_COLORS)];
                if (colorToLogoMap) {
                    const keys = Object.keys(colorToLogoMap);
                    if (keys.length > 0) allowedColors = allowedColors.filter(c => keys.includes(c));
                }
                if (allowedColors.length === 0) allowedColors = [...(allowedCycleColors || AUTO_CYCLE_COLORS)];

                if (activeColorsRef && productId) {
                    const currentlyUsedColors = Object.values(activeColorsRef.current);
                    const availableUnique = allowedColors.filter(c => !currentlyUsedColors.includes(c));
                    if (availableUnique.length > 0) allowedColors = availableUnique;
                }

                const currentColorHex = '#' + targetColorRef.current.getHexString();
                const differentColors = allowedColors.filter(c => c.toLowerCase() !== currentColorHex.toLowerCase());
                const colorPool = differentColors.length > 0 ? differentColors : allowedColors;
                let newColor = colorPool[Math.floor(Math.random() * colorPool.length)];

                if (cycleDesignsBack && cycleDesignsBack.length > 0) {
                    let compatibleBackDesigns: number[] = [];
                    const newColorLower = newColor.toLowerCase();
                    for (let i = 0; i < cycleDesignsBack.length; i++) {
                        const url = cycleDesignsBack[i];
                        const filename = urlToFilename?.[url] || url.split('/').pop()?.split('?')[0] || '';
                        const mapped = designColorMap?.[filename];
                        if (mapped) {
                            if (mapped.length === 0) continue;
                            if (mapped.some(mc => mc.toLowerCase() === newColorLower)) compatibleBackDesigns.push(i);
                            continue;
                        }
                        const asset = designVariantMap?.[url];
                        if (asset) {
                            const allDesignColors = [...(asset.darkColors || []), ...(asset.lightColors || [])];
                            if (allDesignColors.length > 0) {
                                if (allDesignColors.some(c => c.toLowerCase() === newColorLower)) compatibleBackDesigns.push(i);
                                continue;
                            }
                        }
                        compatibleBackDesigns.push(i);
                    }
                    if (compatibleBackDesigns.length === 0) {
                        compatibleBackDesigns = Array.from({ length: cycleDesignsBack.length }, (_, i) => i);
                    }
                    let nextBackIndex = compatibleBackDesigns[Math.floor(Math.random() * compatibleBackDesigns.length)];
                    const currentBackIdx = backDesignIndexRef.current;
                    if (compatibleBackDesigns.length > 1 && nextBackIndex === currentBackIdx) {
                        const others = compatibleBackDesigns.filter(i => i !== currentBackIdx);
                        nextBackIndex = others[Math.floor(Math.random() * others.length)];
                    }
                    setCurrentBackDesignIndex(nextBackIndex);
                }

                if (activeColorsRef && productId) activeColorsRef.current[productId] = newColor;

                previousColorRef.current.copy(targetColorRef.current);
                targetColorRef.current.set(newColor);
                colorTransitionProgress.current = 0;
                isColorTransitioning.current = true;
                colorTransitionTimeRef.current = 0;

                holoShaderMaterialsRef.current.forEach(mat => {
                    if (mat.userData?.uniforms) {
                        mat.userData.uniforms.uOldColor.value.copy(previousColorRef.current);
                        mat.userData.uniforms.uNewColor.value.set(newColor);
                        mat.userData.uniforms.uRevealProgress.value = 0;
                    }
                });

                if (colorToLogoMap) {
                    const logo = colorToLogoMap[newColor];
                    if (logo) setColorMatchedFrontDesign(logo);
                    else setColorMatchedFrontDesign(null);
                }
            } else {
                const backLen = cycleDesignsBack?.length || 1;
                let nextBackIndex = Math.floor(Math.random() * backLen);
                const currentBackIdx = backDesignIndexRef.current;
                if (backLen > 1 && nextBackIndex === currentBackIdx % backLen) nextBackIndex = (nextBackIndex + 1) % backLen;
                setCurrentBackDesignIndex(nextBackIndex);
            }

            designTransitionProgress.current = 0;
            isDesignTransitioning.current = true;
            designTransitionTimeRef.current = 0;
            isGlitchingFront.current = true;
            isGlitchingBack.current = true;

            frontMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) mat.userData.uniforms.uGlitchIntensity.value = 0;
            });
            backMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) mat.userData.uniforms.uGlitchIntensity.value = 0;
            });
        };

        const now = Date.now();
        const elapsed = now % cycleDuration;
        const timeUntilNextCycle = cycleDuration - elapsed;

        let intervalId: NodeJS.Timeout;
        const timeoutId = setTimeout(() => {
            runCycle();
            intervalId = setInterval(runCycle, cycleDuration);
        }, timeUntilNextCycle);

        return () => {
            clearTimeout(timeoutId);
            if (intervalId) clearInterval(intervalId);
        };
    }, [isCycling, cycleDuration, enableColorCycle, cycleDesignsFront, cycleDesignsBack, colorToLogoMap, designColorMap, urlToFilename]);

    const lastNotifiedDesigns = useRef({ front: '', back: '' });

    useEffect(() => {
        if (isActive && !hasUserInteracted && onDesignsUpdate) {
            const currentFront = (strictColorSyncFront || colorMatchedFrontDesign || frontCycleUrl || designs?.front || '');
            const currentBack = (backCycleUrl || designs?.back || '');
            if (lastNotifiedDesigns.current.front !== currentFront || lastNotifiedDesigns.current.back !== currentBack) {
                lastNotifiedDesigns.current = { front: currentFront, back: currentBack };
                onDesignsUpdate({ front: currentFront, back: currentBack });
            }
        }
    }, [isActive, hasUserInteracted, frontCycleUrl, backCycleUrl, strictColorSyncFront, colorMatchedFrontDesign, designs?.front, designs?.back, onDesignsUpdate]);

    stateRef.current = {
        isActive, isCustomizing, frontUrl, backUrl, label, activeZone, mode,
        designTransitionProgress: designTransitionProgress.current,
        hasUserInteracted, isCycling, isMysticalDesign
    };

    useFrame((state, delta) => {
        if (!groupRef.current) return;

        const { isActive, isCustomizing, frontUrl, backUrl, label, activeZone, mode } = stateRef.current;

        // Mystical loader is now drawn directly into the projected design canvas
        // (see MysticalCanvas), so no per-frame texture transforms are needed —
        // it inherits the print-area UV mapping like a normal design.


        const shouldHide = isCustomizing && !isActive;
        const effectiveFrontUrl = shouldHide ? null : frontUrl;
        const effectiveBackUrl = shouldHide ? null : backUrl;

        if (shouldHide) {
            frontMaterialsRef.current.forEach(mat => { mat.visible = false; });
            backMaterialsRef.current.forEach(mat => { mat.visible = false; });
        }

        const clampedDelta = Math.min(delta, 0.1);

        if (!hasAnimatedIn && isLoaded) {
            entranceProgress.current += clampedDelta * 3.5;
            if (entranceProgress.current >= 1) {
                entranceProgress.current = 1;
                setHasAnimatedIn(true);
            }
        }

        const elasticEase = (t: number) => {
            if (t === 0 || t === 1) return t;
            const p = 0.3;
            return Math.pow(2, -10 * t) * Math.sin((t - p / 4) * (2 * Math.PI) / p) + 1;
        };
        const entranceMultiplier = isLoaded ? elasticEase(entranceProgress.current) : 0;

        const targetPosition = new THREE.Vector3(...position);
        currentPosition.current.lerp(targetPosition, clampedDelta * 3.0);
        groupRef.current.position.copy(currentPosition.current);

        const targetScale = scale * entranceMultiplier;
        currentScale.current = THREE.MathUtils.lerp(currentScale.current, targetScale, clampedDelta * 4.0);
        groupRef.current.scale.set(currentScale.current, currentScale.current, currentScale.current);

        let targetRotation = rotationOffset;

        if (isFullscreen) {
            // Preserve current rotation when entering fullscreen — do not snap to front.
        } else if (mode === 'showcase') {
            if (hovered) {
                const targetY = 0;
                let diff = (targetY - groupRef.current.rotation.y) % (Math.PI * 2);
                if (diff < -Math.PI) diff += Math.PI * 2;
                if (diff > Math.PI) diff -= Math.PI * 2;
                groupRef.current.rotation.y += diff * clampedDelta * 4;
            } else {
                groupRef.current.rotation.y += 0.5 * clampedDelta;
            }
        } else if (isActive) {
            if (activeZone === 'back') targetRotation = Math.PI;
            else targetRotation = 0;
            let diff = (targetRotation - groupRef.current.rotation.y) % (Math.PI * 2);
            if (diff < -Math.PI) diff += Math.PI * 2;
            if (diff > Math.PI) diff -= Math.PI * 2;
            groupRef.current.rotation.y += diff * clampedDelta * 4;
        } else {
            let diff = (rotationOffset - groupRef.current.rotation.y) % (Math.PI * 2);
            if (diff < -Math.PI) diff += Math.PI * 2;
            if (diff > Math.PI) diff -= Math.PI * 2;
            groupRef.current.rotation.y += diff * clampedDelta * 4;
        }

        if (isActive || enableColorCycle || mode === 'showcase') {
            bodyMaterialsRef.current.forEach(mat => {
                const speed = isCustomizing ? 10 : 5;
                mat.color.lerp(targetColorRef.current, speed * clampedDelta);
            });
        }

        if (holoShaderMaterialsRef.current.length > 0 && clonedScene) {
            clonedScene.updateMatrixWorld(true);
            const bbox = new THREE.Box3().setFromObject(clonedScene);
            const worldH = bbox.max.y - bbox.min.y;
            const worldMin = bbox.min.y;
            holoShaderMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) {
                    if (mat.userData.uniforms.uModelHeight) mat.userData.uniforms.uModelHeight.value = worldH;
                    if (mat.userData.uniforms.uModelMinY) mat.userData.uniforms.uModelMinY.value = worldMin;
                }
            });
        }

        if (enableColorCycle && holoShaderMaterialsRef.current.length > 0) {
            colorTransitionTimeRef.current += clampedDelta;
            holoShaderMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) mat.userData.uniforms.uTime.value = colorTransitionTimeRef.current;
            });
            if (isColorTransitioning.current && colorTransitionProgress.current < 1) {
                colorTransitionProgress.current += clampedDelta * 0.96;
                const easedProgress = Math.min(colorTransitionProgress.current, 1);
                holoShaderMaterialsRef.current.forEach(mat => {
                    if (mat.userData?.uniforms) mat.userData.uniforms.uRevealProgress.value = easedProgress;
                });
                if (colorTransitionProgress.current >= 1) {
                    colorTransitionProgress.current = 1;
                    isColorTransitioning.current = false;
                    holoShaderMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uOldColor.value.copy(targetColorRef.current);
                            mat.userData.uniforms.uRevealProgress.value = 1;
                        }
                    });
                }
            }
        }

        if (frontMaterialsRef.current.length > 0 || backMaterialsRef.current.length > 0) {
            designTransitionTimeRef.current += clampedDelta;
            frontMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) mat.userData.uniforms.uTime.value = designTransitionTimeRef.current;
            });
            backMaterialsRef.current.forEach(mat => {
                if (mat.userData?.uniforms) mat.userData.uniforms.uTime.value = designTransitionTimeRef.current;
            });

            if (isDesignTransitioning.current && designTransitionProgress.current < 1) {
                const prevProgress = designTransitionProgress.current;
                designTransitionProgress.current += clampedDelta * 1.5;
                const currentProgress = designTransitionProgress.current;

                if (prevProgress < 0.5 && currentProgress >= 0.5) {
                    if (isGlitchingFront.current && hasPendingFrontUpdate.current && pendingFrontTexRef.current) {
                        setFrontTextureBase(pendingFrontTexRef.current);
                        hasPendingFrontUpdate.current = false;
                    }
                    if (isGlitchingBack.current && hasPendingBackUpdate.current && pendingBackTexRef.current) {
                        setBackTextureBase(pendingBackTexRef.current);
                        hasPendingBackUpdate.current = false;
                    }
                }

                const progress = Math.min(designTransitionProgress.current, 1);
                const glitchIntensity = Math.sin(progress * Math.PI);

                if (isGlitchingFront.current) {
                    frontMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uGlitchIntensity.value = glitchIntensity;
                            mat.userData.uniforms.uRevealProgress.value = progress;
                        }
                    });
                }

                if (isGlitchingBack.current) {
                    backMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uGlitchIntensity.value = glitchIntensity;
                            mat.userData.uniforms.uRevealProgress.value = progress;
                        }
                    });
                }

                if (designTransitionProgress.current >= 1) {
                    designTransitionProgress.current = 1;
                    isDesignTransitioning.current = false;
                    frontMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uGlitchIntensity.value = 0;
                            mat.userData.uniforms.uRevealProgress.value = 1;
                        }
                    });
                    backMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms) {
                            mat.userData.uniforms.uGlitchIntensity.value = 0;
                            mat.userData.uniforms.uRevealProgress.value = 1;
                        }
                    });
                }
            }

            // Blue circular reveal for freshly conjured designs
            if (isMagicRevealing.current && magicRevealProgress.current < 1) {
                magicRevealProgress.current = Math.min(1, magicRevealProgress.current + clampedDelta * 0.85);
                const p = magicRevealProgress.current;
                const eased = 1 - Math.pow(1 - p, 2.2);
                if (isMagicFront.current) {
                    frontMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms?.uMagicProgress) mat.userData.uniforms.uMagicProgress.value = eased;
                    });
                }
                if (isMagicBack.current) {
                    backMaterialsRef.current.forEach(mat => {
                        if (mat.userData?.uniforms?.uMagicProgress) mat.userData.uniforms.uMagicProgress.value = eased;
                    });
                }
                if (p >= 1) {
                    isMagicRevealing.current = false;
                    isMagicFront.current = false;
                    isMagicBack.current = false;
                    [...frontMaterialsRef.current, ...backMaterialsRef.current].forEach(mat => {
                        if (mat.userData?.uniforms?.uMagicProgress) mat.userData.uniforms.uMagicProgress.value = 1;
                    });
                }
            }
        }


        const targetEmissive = (hovered || isActive) && !isCustomizing ? new THREE.Color(0x222222) : new THREE.Color(0x000000);
        const targetOp = mode === 'showcase' || isActive ? 1 : 0.05;
        currentOpacity.current = THREE.MathUtils.lerp(currentOpacity.current, targetOp, clampedDelta * 2.5);

        bodyMaterialsRef.current.forEach(mat => {
            mat.emissive.lerp(targetEmissive, 5 * clampedDelta);
            mat.opacity = currentOpacity.current;
            if (mat.opacity >= 0.99) {
                mat.transparent = false;
                mat.depthWrite = true;
                if (mat.map || mat.alphaMap) mat.alphaTest = 0.5;
                else mat.alphaTest = 0;
            } else {
                mat.transparent = true;
                mat.depthWrite = true;
                mat.alphaTest = 0;
            }
        });

        if (frontMaterialsRef.current.length > 0) {
            const shouldCycle = stateRef.current.isCycling;
            if (shouldCycle) {
                frontMaterialsRef.current.forEach(mat => { mat.opacity = 1; mat.visible = !shouldHide; });
                backMaterialsRef.current.forEach(mat => { mat.opacity = 1; mat.visible = !shouldHide; });
            } else {
                frontMaterialsRef.current.forEach(mat => { mat.opacity = 1; mat.visible = !!effectiveFrontUrl; });
                backMaterialsRef.current.forEach(mat => { mat.opacity = 1; mat.visible = !!effectiveBackUrl; });
            }
        }
    });

    return (
        <group
            ref={groupRef}
            onClick={onClick}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; setHovered(true); }}
            onPointerOut={() => { document.body.style.cursor = 'auto'; setHovered(false); }}
        >
            <Float
                speed={isActive || mode === 'showcase' ? 1 : 0.5}
                rotationIntensity={isActive || mode === 'showcase' ? 0.2 : 0.1}
                floatIntensity={(isActive || mode === 'showcase' ? 2.0 : 1.0) / (scale || 1)}
            >
                <primitive object={clonedScene} />
            </Float>

            {mode === 'showcase' && hovered && (
                <Suspense fallback={null}>
                    <group position={[0, textYOffset / (scale || 1) + 0.2, 2.0 / (scale || 1)]}>
                        <Text
                            fontSize={0.25 / (scale || 1)}
                            color="#5cc6f5"
                            anchorX="center"
                            anchorY="bottom"
                            textAlign="center"
                            maxWidth={2}
                            lineHeight={1.1}
                        >
                            {label}
                        </Text>
                        {price && (
                            <Text
                                fontSize={0.2 / (scale || 1)}
                                color="#f57f3a"
                                anchorX="center"
                                anchorY="top"
                                position={[0, -0.05 / (scale || 1), 0]}
                            >
                                {price.toFixed(2)}€
                            </Text>
                        )}
                    </group>
                </Suspense>
            )}
        </group>
    );
};

interface ShopSceneProps {
    onSelectProduct: (product: 'hoodie' | 'tshirt' | 'cap' | 'bottle') => void;
    selectedProduct: 'hoodie' | 'tshirt' | 'cap' | 'bottle' | null;
    isCustomizing: boolean;
    selectedColor: string;
    designs?: { front: string; back: string };
    selectedDesign?: string;
    activeZone?: 'front' | 'back';
    mode?: 'showcase' | 'customizing';
    isFullscreen?: boolean;
    products?: any;
    colorToLogoMap?: Record<string, string>;
    hasUserInteracted?: boolean;
    logoList?: string[];
    hoodieBackList?: string[];
    vintageList?: string[];
    allDesignsList?: string[];
    designColorMap?: Record<string, string[]>;
    urlToFilename?: Record<string, string>;
    onCycleDesignUpdate?: (designs: { front: string; back: string }) => void;
    designReplacements?: Record<string, string>;
    productAllowedColors?: { tshirt?: string[]; hoodie?: string[]; cap?: string[]; bottle?: string[]; };
    productRestrictedDesigns?: { tshirt?: string[]; hoodie?: string[]; cap?: string[]; bottle?: string[]; };
    designVariantMap?: Record<string, { url: string; lightUrl?: string; darkColors?: string[]; lightColors?: string[] }>;
    /** Stable key identifying the underlying design source. When unchanged but the
     *  composited URL changes (e.g. user moving design on the print canvas), the
     *  glitch transition is skipped so projection updates feel smooth. */
    designSourceKey?: string | null;
}

export const ShopScene = ({
    onSelectProduct, selectedProduct, isCustomizing, selectedColor,
    designs, selectedDesign, activeZone,
    mode = 'customizing', isFullscreen = false,
    products: productData = {},
    colorToLogoMap, hasUserInteracted = false,
    logoList, hoodieBackList, vintageList, allDesignsList,
    designColorMap, urlToFilename,
    onCycleDesignUpdate, designReplacements,
    productAllowedColors, productRestrictedDesigns,
    designVariantMap,
    designSourceKey,
}: ShopSceneProps) => {

    const capCleanList = useMemo(() => {
        const restricted = productRestrictedDesigns?.cap || [];
        return (allDesignsList || logoList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [allDesignsList, logoList, urlToFilename, productRestrictedDesigns]);

    const bottleCleanList = useMemo(() => {
        const restricted = productRestrictedDesigns?.bottle || [];
        if (restricted.length === 0) return logoList || [];
        return (allDesignsList || logoList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [allDesignsList, logoList, urlToFilename, productRestrictedDesigns]);

    const tshirtCleanFront = useMemo(() => {
        const restricted = productRestrictedDesigns?.tshirt || [];
        return (logoList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [logoList, urlToFilename, productRestrictedDesigns]);

    const tshirtCleanBack = useMemo(() => {
        const restricted = productRestrictedDesigns?.tshirt || [];
        return (allDesignsList || vintageList || hoodieBackList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [allDesignsList, vintageList, hoodieBackList, urlToFilename, productRestrictedDesigns]);

    const hoodieCleanFront = useMemo(() => {
        const restricted = productRestrictedDesigns?.hoodie || [];
        return (logoList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [logoList, urlToFilename, productRestrictedDesigns]);

    const hoodieCleanBack = useMemo(() => {
        const restricted = productRestrictedDesigns?.hoodie || [];
        return (allDesignsList || hoodieBackList || []).filter(d => {
            const fname = urlToFilename?.[d] || d.split('/').pop()?.split('?')[0] || '';
            return !restricted.includes(fname);
        });
    }, [allDesignsList, hoodieBackList, urlToFilename, productRestrictedDesigns]);

    const effectiveDesigns = designs || { front: selectedDesign || "", back: "" };
    const activeId = selectedProduct || 'tshirt';

    const [loadedModels, setLoadedModels] = useState<Set<string>>(new Set());
    const [currentLoadIndex, setCurrentLoadIndex] = useState(0);

    const [isInitialLoading, setIsInitialLoading] = useState(true);
    useEffect(() => {
        const minLoadingTimer = setTimeout(() => setIsInitialLoading(false), 2000);
        return () => clearTimeout(minLoadingTimer);
    }, []);

    const isFullyLoaded = loadedModels.size >= MODEL_LOAD_ORDER.length && !isInitialLoading;

    const handleModelLoaded = useCallback((modelId: string) => {
        setLoadedModels(prev => {
            const newSet = new Set(prev);
            newSet.add(modelId);
            return newSet;
        });
        setCurrentLoadIndex(prev => Math.min(prev + 1, MODEL_LOAD_ORDER.length));
    }, []);

    const shouldRenderModel = useCallback((modelId: string) => {
        const modelIndex = MODEL_LOAD_ORDER.findIndex(m => m.id === modelId);
        return modelIndex <= currentLoadIndex;
    }, [currentLoadIndex]);

    const isModelLoaded = useCallback((modelId: string) => loadedModels.has(modelId), [loadedModels]);

    const products: ('hoodie' | 'tshirt' | 'cap' | 'bottle')[] = ['hoodie', 'tshirt', 'cap', 'bottle'];

    const getProductState = (productId: 'hoodie' | 'tshirt' | 'cap' | 'bottle') => {
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        const activeIndex = products.indexOf(activeId);
        const myIndex = products.indexOf(productId);
        const diff = (myIndex - activeIndex + 4) % 4;

        let scale = 1;
        if (productId === 'hoodie') scale = isMobile ? 4.0 : 5.0;
        if (productId === 'tshirt') scale = isMobile ? 4.8 : 5.5;
        if (productId === 'cap') scale = isMobile ? 1.0 : 1.2;
        if (productId === 'bottle') scale = isMobile ? 9.0 : 12.0;

        let yPos = 0;
        if (productId === 'hoodie') yPos = isMobile ? -1.0 : -1.2;
        if (productId === 'tshirt') yPos = isMobile ? -1.0 : -1.2;
        if (productId === 'cap') yPos = isMobile ? 0.3 : 0.5;
        if (productId === 'bottle') yPos = isMobile ? 0.2 : -0.2;

        let pos: [number, number, number] = [0, 0, 0];

        if (isFullscreen) {
            if (diff === 0) {
                pos = [0, yPos, 0];
                if (productId === 'hoodie') pos = [0, -1, 0];
                if (productId === 'tshirt') pos = [0, -1, 0];
                if (productId === 'cap' && !isMobile) pos = [0, 0.5, 0];
                if (productId === 'bottle') pos = [0, -0.5, 0];
            } else {
                pos = [0, 100, 0];
                scale = 0;
            }
        } else if (mode === 'showcase') {
            if (isMobile) {
                if (productId === 'tshirt') { pos = [-0.8, 1.5, 0]; scale = 3.4; }
                else if (productId === 'hoodie') { pos = [0.8, -1.2, 1]; scale = 3.2; }
                else if (productId === 'bottle') { pos = [-0.8, -1.2, 2]; scale = 7.2; }
                else if (productId === 'cap') { pos = [1.0, 2.6, 0]; scale = 0.65; }
            } else {
                if (productId === 'bottle') { pos = [-4.5, -0.2, 0]; scale = 10.0; }
                else if (productId === 'tshirt') { pos = [-1.5, -1.2, 1]; scale = 4.5; }
                else if (productId === 'hoodie') { pos = [1.5, -1.2, 1]; scale = 4.0; }
                else if (productId === 'cap') { pos = [4.5, 0.5, 0]; scale = 1.0; }
            }
        } else {
            if (diff === 0) {
                pos = [0, yPos, 2];
            } else if (diff === 1) {
                pos = [2.8, 0, -4]; scale *= 0.6;
            } else if (diff === 2) {
                pos = [0, 1, -8]; scale *= 0.4;
            } else if (diff === 3) {
                pos = [-2.8, 0, -4]; scale *= 0.6;
            }

            if (isMobile) {
                if (diff === 1) { pos = [1.5, 0, -5]; scale *= 0.5; }
                else if (diff === 3) { pos = [-1.5, 0, -5]; scale *= 0.5; }
                else if (diff === 2) { pos = [0, 2, -10]; scale *= 0.3; }
            }
        }

        return { pos, scale, isActive: diff === 0 || mode === 'showcase' };
    };

    const activeColorsRef = useRef<Record<string, string>>({});

    return (
        <div className="w-full h-full absolute inset-0">
            <div className={`absolute inset-0 z-50 pointer-events-none transition-opacity duration-500 ${isFullyLoaded ? 'opacity-0' : 'opacity-100'}`}>
                <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-white/60 font-display uppercase tracking-widest text-sm">Loading…</p>
                </div>
            </div>
            <Canvas shadows camera={{ position: [0, 0, 12], fov: 35 }} gl={{ alpha: true }} style={{ background: 'transparent' }}>
                <CameraHandler isFullscreen={isFullscreen} />
                <Suspense fallback={null}>
                    <ambientLight intensity={0.8} />
                    <spotLight position={[10, 10, 10]} angle={0.15} penumbra={1} intensity={1} castShadow />
                    <Environment preset="city" />

                    {isFullscreen && (
                        <OrbitControls
                            makeDefault enableZoom={true}
                            minDistance={5} maxDistance={20}
                            enableDamping dampingFactor={0.05}
                            rotateSpeed={0.5}
                            target={[0, activeId === 'bottle' ? 0 : 0.5, 0]}
                        />
                    )}

                    <group position={[0, -1.35, 0]}>
                        <Suspense fallback={null}>
                            {shouldRenderModel('cap') && (() => {
                                const { pos, scale, isActive } = getProductState('cap');
                                return (
                                    <ProductModel
                                        key="cap" modelUrl="/models/cap_webshop.glb"
                                        position={pos} scale={scale}
                                        label={productData.cap?.name || "Cap"} price={productData.cap?.price || 25}
                                        onClick={() => onSelectProduct('cap')}
                                        enableDesignCycle={true} enableColorCycle={false}
                                        cycleDesignsFront={capCleanList}
                                        isActive={isActive} isCustomizing={isCustomizing}
                                        initialColor="#231f20" rotationOffset={0}
                                        color={isActive && activeId === 'cap' ? selectedColor : undefined}
                                        designs={isActive && activeId === 'cap' ? effectiveDesigns : undefined}
                                        activeZone={activeZone} mode={mode} isFullscreen={isFullscreen}
                                        textYOffset={0.4}
                                        isLoaded={isModelLoaded('cap')}
                                        onLoadComplete={() => handleModelLoaded('cap')}
                                        hasUserInteracted={hasUserInteracted}
                                        designColorMap={designColorMap} urlToFilename={urlToFilename}
                                        cycleDuration={6000} cycleOffset={0}
                                        productId="cap"
                                        activeColorsRef={activeColorsRef}
                                        onDesignsUpdate={onCycleDesignUpdate}
                                        designReplacements={designReplacements}
                                        designVariantMap={designVariantMap}
                                        designSourceKey={designSourceKey}
                                    />
                                );
                            })()}
                        </Suspense>

                        <Suspense fallback={null}>
                            {shouldRenderModel('bottle') && (() => {
                                const { pos, scale, isActive } = getProductState('bottle');
                                return (
                                    <ProductModel
                                        key="bottle" modelUrl="/models/bottle-webshop.glb"
                                        position={pos} scale={scale}
                                        label={productData.bottle?.name || "Bottle"} price={productData.bottle?.price || 20}
                                        onClick={() => onSelectProduct('bottle')}
                                        enableDesignCycle={true} enableColorCycle={true}
                                        cycleDesignsFront={bottleCleanList || (logoList || [])}
                                        isActive={isActive} isCustomizing={isCustomizing}
                                        initialColor="#ffffff" rotationOffset={0}
                                        color={isActive && activeId === 'bottle' ? selectedColor : undefined}
                                        designs={isActive && activeId === 'bottle' ? effectiveDesigns : undefined}
                                        activeZone={activeZone} mode={mode} isFullscreen={isFullscreen}
                                        isLoaded={isModelLoaded('bottle')}
                                        onLoadComplete={() => handleModelLoaded('bottle')}
                                        hasUserInteracted={hasUserInteracted}
                                        designColorMap={designColorMap} urlToFilename={urlToFilename}
                                        cycleDuration={6000} cycleOffset={0}
                                        swipeDirection="down" swipeAxis="y"
                                        allowedCycleColors={productAllowedColors?.bottle || ['#231f20', '#ffffff']}
                                        productId="bottle"
                                        activeColorsRef={activeColorsRef}
                                        onDesignsUpdate={onCycleDesignUpdate}
                                        designReplacements={designReplacements}
                                        designVariantMap={designVariantMap}
                                        designSourceKey={designSourceKey}
                                        textYOffset={-0.5}
                                    />
                                );
                            })()}
                        </Suspense>

                        <Suspense fallback={null}>
                            {shouldRenderModel('tshirt') && (() => {
                                const { pos, scale, isActive } = getProductState('tshirt');
                                return (
                                    <ProductModel
                                        key="tshirt" modelUrl="/models/tshirt_webshop.glb"
                                        position={pos} scale={scale}
                                        label={productData.tshirt?.name || "T-shirt"} price={productData.tshirt?.price || 35}
                                        onClick={() => onSelectProduct('tshirt')}
                                        enableDesignCycle={true} enableColorCycle={true}
                                        cycleDesignsFront={tshirtCleanFront}
                                        cycleDesignsBack={tshirtCleanBack}
                                        isActive={isActive} isCustomizing={isCustomizing}
                                        initialColor="#231f20" rotationOffset={0}
                                        color={isActive && activeId === 'tshirt' ? selectedColor : undefined}
                                        designs={isActive && activeId === 'tshirt' ? effectiveDesigns : undefined}
                                        activeZone={activeZone} mode={mode} isFullscreen={isFullscreen}
                                        isLoaded={isModelLoaded('tshirt')}
                                        onLoadComplete={() => handleModelLoaded('tshirt')}
                                        colorToLogoMap={colorToLogoMap}
                                        hasUserInteracted={hasUserInteracted}
                                        designColorMap={designColorMap} urlToFilename={urlToFilename}
                                        cycleDuration={6000} cycleOffset={0}
                                        swipeDirection="down" swipeAxis="y"
                                        allowedCycleColors={productAllowedColors?.tshirt}
                                        productId="tshirt"
                                        activeColorsRef={activeColorsRef}
                                        onDesignsUpdate={onCycleDesignUpdate}
                                        designReplacements={designReplacements}
                                        designVariantMap={designVariantMap}
                                        designSourceKey={designSourceKey}
                                    />
                                );
                            })()}
                        </Suspense>

                        <Suspense fallback={null}>
                            {shouldRenderModel('hoodie') && (() => {
                                const { pos, scale, isActive } = getProductState('hoodie');
                                return (
                                    <ProductModel
                                        key="hoodie" modelUrl="/models/hoodie-webshop.glb"
                                        position={pos} scale={scale}
                                        label={productData.hoodie?.name || "Hoodie"} price={productData.hoodie?.price || 50}
                                        onClick={() => onSelectProduct('hoodie')}
                                        enableDesignCycle={true} enableColorCycle={true}
                                        cycleDesignsFront={hoodieCleanFront}
                                        cycleDesignsBack={hoodieCleanBack}
                                        isActive={isActive} isCustomizing={isCustomizing}
                                        initialColor="#231f20" rotationOffset={Math.PI / 8}
                                        color={isActive && activeId === 'hoodie' ? selectedColor : undefined}
                                        designs={isActive && activeId === 'hoodie' ? effectiveDesigns : undefined}
                                        activeZone={activeZone} mode={mode} isFullscreen={isFullscreen}
                                        isLoaded={isModelLoaded('hoodie')}
                                        onLoadComplete={() => handleModelLoaded('hoodie')}
                                        colorToLogoMap={colorToLogoMap}
                                        hasUserInteracted={hasUserInteracted}
                                        designColorMap={designColorMap} urlToFilename={urlToFilename}
                                        cycleDuration={6000} cycleOffset={0}
                                        swipeDirection="down" swipeAxis="y"
                                        allowedCycleColors={productAllowedColors?.hoodie}
                                        productId="hoodie"
                                        activeColorsRef={activeColorsRef}
                                        onDesignsUpdate={onCycleDesignUpdate}
                                        designReplacements={designReplacements}
                                        designVariantMap={designVariantMap}
                                        designSourceKey={designSourceKey}
                                    />
                                );
                            })()}
                        </Suspense>
                    </group>
                </Suspense>
            </Canvas>
        </div>
    );
};

useGLTF.preload("/models/cap_webshop.glb");
useGLTF.preload("/models/bottle-webshop.glb");
useGLTF.preload("/models/tshirt_webshop.glb");
useGLTF.preload("/models/hoodie-webshop.glb");
