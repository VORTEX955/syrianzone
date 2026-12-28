import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ThreeCanvas } from '@remotion/three';
import { useFrame, useThree } from '@react-three/fiber';
import { cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { EASE_SMOOTH, SPRING_PREMIUM, springProgress } from '../physics.ts';
import { composeDeviceCapture, type ScreenSafeArea } from './screenRenderers.ts';

export type StudioLightingPreset = 'light-studio' | 'dark-studio' | 'editorial-warm' | 'dramatic-rim';
export type PhoneFinish3D = 'black-titanium' | 'natural-titanium' | 'desert-titanium' | 'white-titanium';
export type MacBookFinish3D = 'space-black' | 'silver';

export interface HardwarePose3D {
  frame: number;
  x?: number;
  y?: number;
  z?: number;
  rotateX?: number; // degrees
  rotateY?: number; // degrees
  rotateZ?: number; // degrees
  scale?: number;
  /** MacBook (rigged model): display lid open angle in degrees (default 106) */
  lidAngle?: number;
}

export interface FloatingCard3DConfig {
  startFrame: number;
  x?: number;
  y?: number;
  z?: number;
  width?: number;
  height?: number;
  /** Optional real Retina image path inside public/ for the floating card */
  cardSrc?: string;
  /** Optional Canvas2D renderer if cardSrc is not provided */
  renderCanvas?: (ctx: CanvasRenderingContext2D, w: number, h: number, frame: number, fps: number) => void;
}

export interface StudioPhone3DProps {
  finish?: PhoneFinish3D;
  lighting?: StudioLightingPreset;
  /** High-poly CC-BY-4.0 GLB inside public/ (defaults to models/iphone-15-pro.glb) */
  modelSrc?: string;
  /** Real Retina image capture inside public/ (e.g. "screens/sz-mobile-dark.png") */
  screenSrc?: string;
  /** Optional array of preloaded Retina images for instant zero-flicker live screen switching */
  screenSources?: string[];
  /** Add device chrome above raw page captures. Supply one style per source when their top colors differ. */
  screenSafeArea?: ScreenSafeArea | ScreenSafeArea[];
  /** Active index inside `screenSources` (default 0) */
  activeScreenIndex?: number;
  /** Optional previous index inside `screenSources` for smooth radial screen transition */
  previousScreenIndex?: number;
  /** Smooth transition progress (0 = previous screen, 1 = active screen; default 1) */
  screenTransitionProgress?: number;
  /** UV origin `[0..1, 0..1]` for radial screen wipe (default `[0.5, 0.5]`) */
  screenTransitionOrigin?: [number, number];
  /** Optional live 60fps Canvas2D renderer if dynamic animated UI is needed */
  renderScreenCanvas?: (ctx: CanvasRenderingContext2D, w: number, h: number, frame: number, fps: number) => void;
  poses?: HardwarePose3D[];
  floatingCard?: FloatingCard3DConfig;
  /** Physical studio HDRI reflection strength on the glass screen (default 1.0) */
  glassReflection?: number;
  /** Horizontal rotation of the Poly Haven Studio HDRI in degrees to sculpt the softbox catchlight */
  hdriRotationDeg?: number;
  /** Enable Ground-Truth Ambient Occlusion (GTAO) + 4x MSAA Post-Processing (default true) */
  postFX?: boolean;
  fov?: number;
  cameraZ?: number;
  width?: number;
  height?: number;
  contactShadow?: boolean;
  animateEntrance?: boolean;
  startFrame?: number;
}

export interface StudioMacBook3DProps {
  finish?: MacBookFinish3D;
  lighting?: StudioLightingPreset;
  /** Un-quantized CC-BY-4.0 GLB inside public/ (defaults to models/macbook-16-clean.glb) */
  modelSrc?: string;
  screenSrc?: string;
  /** Optional array of preloaded Retina images for instant zero-flicker live screen switching */
  screenSources?: string[];
  /** Reserve the notch/menu-bar region above raw page captures using their page background. */
  screenSafeArea?: ScreenSafeArea | ScreenSafeArea[];
  /** Active index inside `screenSources` (default 0) */
  activeScreenIndex?: number;
  /** Optional previous index inside `screenSources` for smooth radial screen transition */
  previousScreenIndex?: number;
  /** Smooth transition progress (0 = previous screen, 1 = active screen; default 1) */
  screenTransitionProgress?: number;
  /** UV origin `[0..1, 0..1]` for radial screen wipe (default `[0.5, 0.5]`) */
  screenTransitionOrigin?: [number, number];
  renderScreenCanvas?: (ctx: CanvasRenderingContext2D, w: number, h: number, frame: number, fps: number) => void;
  poses?: HardwarePose3D[];
  glassReflection?: number;
  hdriRotationDeg?: number;
  postFX?: boolean;
  fov?: number;
  cameraZ?: number;
  width?: number;
  height?: number;
  contactShadow?: boolean;
  animateEntrance?: boolean;
  startFrame?: number;
}

function deg2rad(d: number): number {
  return (d * Math.PI) / 180;
}

function interpolateHardwarePose(frame: number, poses?: HardwarePose3D[]) {
  const base = { x: 0, y: 0, z: 0, rotateX: 0, rotateY: 0, rotateZ: 0, scale: 1, lidAngle: 106 };
  if (!poses || poses.length === 0) return base;
  const sorted = [...poses].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return { ...base, ...sorted[0] };
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) return { ...base, ...last };

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = { ...base, ...sorted[i] };
    const b = { ...base, ...sorted[i + 1] };
    if (frame >= a.frame && frame <= b.frame) {
      const span = Math.max(1, b.frame - a.frame);
      const t = EASE_SMOOTH((frame - a.frame) / span);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        rotateX: a.rotateX + (b.rotateX - a.rotateX) * t,
        rotateY: a.rotateY + (b.rotateY - a.rotateY) * t,
        rotateZ: a.rotateZ + (b.rotateZ - a.rotateZ) * t,
        scale: a.scale + (b.scale - a.scale) * t,
        lidAngle: a.lidAngle + (b.lidAngle - a.lidAngle) * t,
      };
    }
  }
  return base;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.95, hh * 0.95);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

function createRoundedPlaneGeometry(w: number, h: number, r: number, curveSegments = 32): THREE.ShapeGeometry {
  const shape = createRoundedRectShape(w, h, r);
  const geo = new THREE.ShapeGeometry(shape, curveSegments);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) + w / 2) / w;
    uvs[i * 2 + 1] = (pos.getY(i) + h / 2) / h;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

/** Subtle linear diagonal glass reflection feathered smoothly to 0 at all edges so it never shows a hard cut line */
function createSubtleGlassSheenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 1024);

  // Soft diagonal studio window sheen (gentle, never harsh or clipped)
  const g = ctx.createLinearGradient(0, 0, 380, 620);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.17)');
  g.addColorStop(0.28, 'rgba(242, 246, 255, 0.085)');
  g.addColorStop(0.58, 'rgba(238, 242, 255, 0.02)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 1024);

  // Smooth all-sides inset vignette mask so the sheen dissolves smoothly before reaching ANY bezel edge (left, right, top, bottom)
  ctx.globalCompositeOperation = 'destination-in';
  const maskX = ctx.createLinearGradient(0, 0, 512, 0);
  maskX.addColorStop(0, 'rgba(255,255,255,0)');
  maskX.addColorStop(0.08, 'rgba(255,255,255,1)');
  maskX.addColorStop(0.92, 'rgba(255,255,255,1)');
  maskX.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = maskX;
  ctx.fillRect(0, 0, 512, 1024);

  const maskY = ctx.createLinearGradient(0, 0, 0, 1024);
  maskY.addColorStop(0, 'rgba(255,255,255,0)');
  maskY.addColorStop(0.06, 'rgba(255,255,255,1)');
  maskY.addColorStop(0.94, 'rgba(255,255,255,1)');
  maskY.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = maskY;
  ctx.fillRect(0, 0, 512, 1024);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 240);
  g.addColorStop(0, 'rgba(12, 16, 26, 0.34)');
  g.addColorStop(0.45, 'rgba(12, 16, 26, 0.14)');
  g.addColorStop(0.78, 'rgba(12, 16, 26, 0.03)');
  g.addColorStop(1, 'rgba(12, 16, 26, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Cache compiled PMREM studio environments per WebGLRenderer + HDR file so theme/lighting changes never stutter or blank out
const HDRI_PMREM_CACHE = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.WebGLRenderTarget>>();

/**
 * Real Poly Haven 2K Photography Studio HDRI Environment (`hdri/studio_small_09_2k.hdr` / `studio_small_08_2k.hdr`).
 * Replaces procedural box lights with true 360-degree photographic studio softbox IBL + ACESFilmic tone mapping.
 */
const StudioHDRIRig: React.FC<{ preset: StudioLightingPreset; rotationDeg: number }> = ({
  preset,
  rotationDeg,
}) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = preset === 'dark-studio' ? 0.98 : 1.05;

    const hdrFile =
      preset === 'dark-studio' || preset === 'dramatic-rim'
        ? 'hdri/studio_small_08_2k.hdr'
        : 'hdri/studio_small_09_2k.hdr';

    let rendererCache = HDRI_PMREM_CACHE.get(gl);
    if (!rendererCache) {
      rendererCache = new Map();
      HDRI_PMREM_CACHE.set(gl, rendererCache);
    }

    const applyEnv = (envRT: THREE.WebGLRenderTarget) => {
      scene.environment = envRT.texture;
      scene.environmentIntensity =
        preset === 'dark-studio' ? 0.85 : preset === 'dramatic-rim' ? 0.78 : 1.05;
      scene.environmentRotation = new THREE.Euler(0, deg2rad(rotationDeg), 0);
    };

    const cached = rendererCache.get(hdrFile);
    if (cached) {
      applyEnv(cached);
      return;
    }

    const handle = delayRender(`Loading Poly Haven 2K Studio HDRI: ${hdrFile}`);
    const loader = new RGBELoader();
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    let mounted = true;

    loader.load(
      staticFile(hdrFile),
      (hdrTexture) => {
        if (!mounted) {
          hdrTexture.dispose();
          pmrem.dispose();
          continueRender(handle);
          return;
        }
        hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
        const envRT = pmrem.fromEquirectangular(hdrTexture);
        rendererCache!.set(hdrFile, envRT);
        applyEnv(envRT);
        hdrTexture.dispose();
        pmrem.dispose();
        continueRender(handle);
      },
      undefined,
      () => {
        pmrem.dispose();
        continueRender(handle);
      },
    );

    return () => {
      mounted = false;
    };
  }, [gl, scene, preset, rotationDeg]);

  // Subtle physical key & rim directional accents complementing the Poly Haven HDRI
  return (
    <>
      <directionalLight position={[-4.5, 6.2, 6.5]} intensity={preset === 'dark-studio' ? 0.65 : 0.85} color="#ffffff" />
      <directionalLight position={[5.5, 3.2, 4.0]} intensity={0.45} color="#f2f6ff" />
    </>
  );
};

/**
 * Deterministic 4x MSAA + Ground-Truth Ambient Occlusion (GTAO) Post-Processing Pass.
 * Adds real physical micro-shadows inside keycap crevices, around buttons, and along bezels.
 */
const StudioPostFX: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const { gl, scene, camera, size } = useThree();

  const composer = useMemo(() => {
    if (!enabled) return null;
    const rt = new THREE.WebGLRenderTarget(size.width, size.height, {
      samples: 4,
      type: THREE.HalfFloatType,
    });
    const comp = new EffectComposer(gl, rt);
    comp.setSize(size.width, size.height);

    const renderPass = new RenderPass(scene, camera);
    comp.addPass(renderPass);

    const gtaoPass = new GTAOPass(scene, camera, size.width, size.height);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.updateGtaoMaterial({
      radius: 0.16,
      distanceExponent: 1.8,
      thickness: 0.85,
      scale: 1.0,
      samples: 16,
      distanceFallOff: 1.0,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      radiusExponent: 1,
      rings: 2,
      samples: 12,
    });
    comp.addPass(gtaoPass);

    const outputPass = new OutputPass();
    comp.addPass(outputPass);
    return comp;
  }, [enabled, gl, scene, camera, size.width, size.height]);

  useEffect(() => {
    return () => {
      composer?.dispose();
    };
  }, [composer]);

  useFrame(() => {
    if (composer) {
      composer.render();
    }
  }, 1);

  return null;
};

/** Offline-safe GLB Loader supporting both local Draco WASM and Meshopt compression */
function useLoadedGLB(modelSrc: string): THREE.Group | null {
  const [group, setGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const handle = delayRender(`Loading real 3D hardware GLB: ${modelSrc}`);
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(staticFile('draco/'));
    loader.setDRACOLoader(draco);
    loader.setMeshoptDecoder(MeshoptDecoder);

    const url = modelSrc.startsWith('http') ? modelSrc : staticFile(modelSrc);
    let mounted = true;
    loader.load(
      url,
      (gltf) => {
        if (mounted) {
          setGroup(gltf.scene);
        }
        continueRender(handle);
      },
      undefined,
      () => {
        continueRender(handle);
      },
    );

    return () => {
      mounted = false;
      draco.dispose();
    };
  }, [modelSrc]);

  return group;
}

function createRadialScreenMaterial(aspect: number, polygonOffsetFactor = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTexPrev: { value: null },
      uTexCurr: { value: null },
      uHasPrev: { value: 0 },
      uProgress: { value: 1 },
      uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
      uAspect: { value: aspect },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexPrev;
      uniform sampler2D uTexCurr;
      uniform float uHasPrev;
      uniform float uProgress;
      uniform vec2 uOrigin;
      uniform float uAspect;
      varying vec2 vUv;
      void main() {
        vec4 colCurr = texture2D(uTexCurr, vUv);
        if (uHasPrev < 0.5 || uProgress >= 0.999) {
          gl_FragColor = colCurr;
        } else if (uProgress <= 0.001) {
          gl_FragColor = texture2D(uTexPrev, vUv);
        } else {
          vec4 colPrev = texture2D(uTexPrev, vUv);
          vec2 delta = (vUv - uOrigin) * vec2(uAspect, 1.0);
          float dist = length(delta);
          float maxR = length(vec2(max(uOrigin.x, 1.0 - uOrigin.x) * uAspect, max(uOrigin.y, 1.0 - uOrigin.y))) + 0.16;
          float edge = uProgress * maxR;
          float mask = 1.0 - smoothstep(edge - 0.14, edge + 0.02, dist);
          gl_FragColor = mix(colPrev, colCurr, mask);
        }
        #include <colorspace_fragment>
      }
    `,
    toneMapped: false,
    side: THREE.DoubleSide,
    polygonOffset: polygonOffsetFactor !== 0,
    polygonOffsetFactor,
    polygonOffsetUnits: polygonOffsetFactor,
  });
}

/** Preload multiple screen textures once inside delayRender() so theme switching is instant with zero frame lag */
type CaptureLayout = {
  device: 'phone' | 'laptop';
  width: number;
  height: number;
  safeArea: ScreenSafeArea | ScreenSafeArea[];
};

function screenTextureImage(image: HTMLImageElement, layout?: CaptureLayout, index = 0) {
  if (!layout) return image;
  const { device, width, height, safeArea } = layout;
  const style = Array.isArray(safeArea) ? safeArea[index] ?? safeArea[0] : safeArea;
  return style ? composeDeviceCapture(image, device, width, height, style) : image;
}

function usePreloadedScreenTextures(
  screenSources: string[] | undefined,
  activeIndex: number,
  previousIndex: number | undefined,
  flipY = true,
  layout?: CaptureLayout,
): { current: THREE.Texture | null; previous: THREE.Texture | null } {
  const key = screenSources?.join('|') ?? '';
  const layoutKey = JSON.stringify(layout);
  const textures = useMemo(() => {
    if (!screenSources || screenSources.length === 0) return null;
    return screenSources.map(() => {
      const tex = new THREE.Texture();
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 16;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.flipY = flipY;
      return tex;
    });
  }, [key, flipY, layoutKey]);

  useEffect(() => {
    if (!screenSources || screenSources.length === 0 || !textures) return;
    const handle = delayRender(`Preloading ${screenSources.length} Retina screen textures`);
    let remaining = screenSources.length;
    const done = () => {
      remaining -= 1;
      if (remaining <= 0) continueRender(handle);
    };
    screenSources.forEach((src, i) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          textures[i].image = screenTextureImage(img, layout, i);
          textures[i].needsUpdate = true;
          done();
        } catch (error) {
          cancelRender(error as Error);
        }
      };
      img.onerror = () => cancelRender(new Error(`Cannot load device screen capture: ${src}`));
      img.src = src.startsWith('http') || src.startsWith('data:') ? src : staticFile(src);
    });
    return () => {
      textures.forEach((t) => t.dispose());
    };
  }, [key, textures]);

  if (!textures || textures.length === 0) return { current: null, previous: null };
  const clampedCurr = Math.max(0, Math.min(textures.length - 1, Math.floor(activeIndex)));
  const clampedPrev =
    previousIndex !== undefined
      ? Math.max(0, Math.min(textures.length - 1, Math.floor(previousIndex)))
      : clampedCurr;
  return {
    current: textures[clampedCurr],
    previous: clampedPrev !== clampedCurr ? textures[clampedPrev] : null,
  };
}

/** Deterministic 60fps screen texture hook (supports real Retina PNG/JPG OR live Canvas2D) */
function useScreenTexture(
  screenSrc: string | undefined,
  renderScreenCanvas:
    | ((ctx: CanvasRenderingContext2D, w: number, h: number, frame: number, fps: number) => void)
    | undefined,
  canvasW: number,
  canvasH: number,
  frame: number,
  fps: number,
  flipY = true,
  layout?: CaptureLayout,
): THREE.Texture | null {
  const layoutKey = JSON.stringify(layout);
  const loadedTexture = useMemo(() => {
    if (!screenSrc || renderScreenCanvas) return null;
    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.flipY = flipY;
    return tex;
  }, [screenSrc, renderScreenCanvas, flipY, layoutKey]);

  useEffect(() => {
    if (!screenSrc || renderScreenCanvas || !loadedTexture) return;
    const handle = delayRender(`Loading Retina screen texture: ${screenSrc}`);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        loadedTexture.image = screenTextureImage(img, layout);
        loadedTexture.needsUpdate = true;
        continueRender(handle);
      } catch (error) {
        cancelRender(error as Error);
      }
    };
    img.onerror = () => cancelRender(new Error(`Cannot load device screen capture: ${screenSrc}`));
    img.src = screenSrc.startsWith('http') || screenSrc.startsWith('data:') ? screenSrc : staticFile(screenSrc);
    return () => {
      loadedTexture.dispose();
    };
  }, [screenSrc, renderScreenCanvas, loadedTexture]);

  const canvasBundle = useMemo(() => {
    if (!renderScreenCanvas) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.flipY = flipY;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return { canvas, ctx, tex };
  }, [renderScreenCanvas, canvasW, canvasH, flipY]);

  useEffect(() => {
    return () => {
      canvasBundle?.tex.dispose();
    };
  }, [canvasBundle]);

  if (canvasBundle && renderScreenCanvas) {
    renderScreenCanvas(canvasBundle.ctx, canvasW, canvasH, frame, fps);
    canvasBundle.tex.needsUpdate = true;
    return canvasBundle.tex;
  }

  return loadedTexture;
}

// Front-facing Dynamic Island / front-camera node prefixes on the iPhone GLB (never touches rear cameras!)
const FRONT_CAM_PREFIXES = [
  'bQYxFrZsUBjzPUa',
  'DEWLCvslUotcDMB',
  'gYVjzazKcavepUh',
  'qnoeABxnsJtjrbH',
  'TZQcrXICMGrBukX',
  'uNwGMDTaiZLStXS',
  'HpPGLHIknPDbNxH',
  'rrXGohEUjiRAOai',
  'npboiiIqTEggLBX',
  'KNouVJunZYMBCEN',
  'DjdhycfQYjKMDyn',
  'usFLmqcyrnltBUr',
  'EbQGKrWAqhBHiMv',
];
const IPHONE16_SCREEN_NAMES = new Set(['IXhVdygGogdLNhD', 'FTRPXsQynaenYUI', 'xXDHkMplTIDAXLN', 'pIJKfZsazmcpEiU']);
const IPHONE16_FRAME_MATS = new Set([
  'hUlRcbieVuIiOXG', // iphone-15-pro main outer titanium frame!
  'ORtEwwLIfSFnfjy',
  'SNEsafZygRmlhRr',
  'DGqhsECDVpTtHfY',
  'dHegnjktQsRSAlz',
  'PaletteMaterial001',
  'PaletteMaterial002',
  'eShKpuMNVJTRrgg',
  'dxCVrUCvYhjVxqy', // iphone-15-pro side rails & physical buttons!
  'RJoymvEsaIItifI',
  'KSIxMqttXxxmOYl',
  'mcPrzcBUcdqUybC',
  'xdyiJLYTYRfJffH',
  'jpGaQNgTtEGkTfo',
  'oZRkkORNzkufnGD',
  'yhcAXNGcJWCqtIS',
]);

const IPHONE_FINISH_COLORS: Record<PhoneFinish3D, { hex: string; metalness: number; roughness: number }> = {
  'black-titanium': { hex: '#7b808e', metalness: 0.88, roughness: 0.24 },
  'natural-titanium': { hex: '#beb8ad', metalness: 0.88, roughness: 0.24 },
  'desert-titanium': { hex: '#d1b59b', metalness: 0.86, roughness: 0.25 },
  'white-titanium': { hex: '#e5e8ed', metalness: 0.84, roughness: 0.22 },
};

const RealIPhoneGLBStage: React.FC<{
  modelSrc: string;
  finish: PhoneFinish3D;
  screenTexture: THREE.Texture | null;
  prevScreenTexture: THREE.Texture | null;
  screenTransitionProgress: number;
  screenTransitionOrigin: [number, number];
  glassReflection: number;
  pose: ReturnType<typeof interpolateHardwarePose>;
  floatingCard?: FloatingCard3DConfig;
  frame: number;
  fps: number;
  contactShadow: boolean;
}> = ({
  modelSrc,
  finish,
  screenTexture,
  prevScreenTexture,
  screenTransitionProgress,
  screenTransitionOrigin,
  glassReflection,
  pose,
  floatingCard,
  frame,
  fps,
  contactShadow,
}) => {
  const rawModel = useLoadedGLB(modelSrc);
  const shadowTex = useMemo(() => createSoftShadowTexture(), []);
  const sheenTex = useMemo(() => createSubtleGlassSheenTexture(), []);
  sheenTex.offset.set(-pose.rotateY * 0.0025, pose.rotateX * 0.0025);

  const normalized = useMemo(() => {
    if (!rawModel) return null;
    const cloned = rawModel.clone(true);

    const screenMeshes: THREE.Mesh[] = [];
    const fin = IPHONE_FINISH_COLORS[finish];

    // Pure razor-sharp self-lit OLED screen with smooth radial-wipe shader & polygonOffset (zero Z-fighting!)
    const screenMat = createRadialScreenMaterial(393 / 852, -2);

    // Crisp pure-black Dynamic Island: sits strictly above the screen with zero depth fighting
    const seamlessIslandMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#000000'),
      metalness: 0.0,
      roughness: 0.28,
      clearcoat: 0.12,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.1,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    });

    cloned.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const origMat = !Array.isArray(mesh.material) ? (mesh.material as THREE.MeshStandardMaterial) : undefined;
      const matName = origMat?.name ?? '';
      const nodeName = mesh.name || mesh.parent?.name || '';
      const isFrontCamOrIsland =
        FRONT_CAM_PREFIXES.some((p) => nodeName.startsWith(p) || (mesh.parent?.name ?? '').startsWith(p)) ||
        matName === 'ujsvqBWRMnqdwPx' ||
        matName === 'sxNzrmuTqVeaXdg' ||
        matName === 'TBLSREBUyLMVtJa';

      if (IPHONE16_SCREEN_NAMES.has(nodeName) || IPHONE16_SCREEN_NAMES.has(matName)) {
        // Auto-repair degenerate [0,0] UVs if present
        const posAttr = mesh.geometry.attributes.position;
        const uvAttr = mesh.geometry.attributes.uv;
        if (posAttr && (!uvAttr || (() => {
          let uMin = Infinity, uMax = -Infinity;
          for (let i = 0; i < uvAttr.count; i++) {
            const u = uvAttr.getX(i);
            if (u < uMin) uMin = u;
            if (u > uMax) uMax = u;
          }
          return uMax - uMin < 0.01;
        })())) {
          const geo = mesh.geometry.clone();
          geo.computeBoundingBox();
          const bb = geo.boundingBox!;
          const spanX = Math.max(0.0001, bb.max.x - bb.min.x);
          const spanY = Math.max(0.0001, bb.max.y - bb.min.y);
          const uvs = new Float32Array(posAttr.count * 2);
          for (let i = 0; i < posAttr.count; i++) {
            uvs[i * 2] = (posAttr.getX(i) - bb.min.x) / spanX;
            uvs[i * 2 + 1] = (posAttr.getY(i) - bb.min.y) / spanY;
          }
          geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
          mesh.geometry = geo;
        }
        mesh.material = screenMat;
        if (matName === 'FTRPXsQynaenYUI') {
          mesh.position.z += 0.018;
        }
        // Keep iphone-15-pro screen (`xXDHkMplTIDAXLN` / `pIJKfZsazmcpEiU`) at exact CAD-native 1.000 scale
        // so it seats cleanly inside the curved inner glass bezel with ZERO Z-fighting or jagged corner tearing!
        screenMeshes.push(mesh);
      } else if (isFrontCamOrIsland) {
        mesh.material = seamlessIslandMat;
        // Keep Dynamic Island nodes at exact CAD-native 1.000 scale to stay 100% aligned with the screen cutout
      } else if (origMat) {
        const cm = origMat.clone();
        if (IPHONE16_FRAME_MATS.has(matName)) {
          cm.color.set(fin.hex);
          cm.metalness = fin.metalness;
          cm.roughness = fin.roughness;
          cm.envMapIntensity = 1.85;
        } else if (matName === 'ebcuREfAFFuAfpb_001' || matName === 'zFdeDaGNRwzccye') {
          cm.color.set('#050507');
          cm.metalness = 0.04;
          cm.roughness = 0.05;
          cm.envMapIntensity = 1.15;
        } else {
          cm.envMapIntensity = 1.35;
        }
        mesh.material = cm;
      }
    });

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetHeight = 4.2;
    const scaleFactor = size.y > 0 ? targetHeight / size.y : 1;

    let screenW = 1.88;
    let screenH = 4.04;
    let screenFrontZ = (size.z * scaleFactor) / 2;
    if (screenMeshes[0]) {
      cloned.updateMatrixWorld(true);
      const sBox = new THREE.Box3().setFromObject(screenMeshes[0]);
      const sSize = new THREE.Vector3();
      const sCenter = new THREE.Vector3();
      sBox.getSize(sSize);
      sBox.getCenter(sCenter);
      screenW = sSize.x * scaleFactor;
      screenH = sSize.y * scaleFactor;
      screenFrontZ = (sCenter.z - center.z) * scaleFactor;
    }

    const flipFacing = screenFrontZ < 0;
    const frontSurfaceZ = Math.abs(screenFrontZ);

    return {
      cloned,
      screenMat,
      seamlessIslandMat,
      scaleFactor,
      offset: new THREE.Vector3(-center.x * scaleFactor, -center.y * scaleFactor, -center.z * scaleFactor),
      flipFacing,
      screenW,
      screenH,
      frontSurfaceZ,
    };
  }, [rawModel, finish]);

  // Fit glaze strictly inside the razor-thin OLED screen curves (zero bleed onto outer titanium rim!)
  const glazeGeo = useMemo(() => {
    if (!normalized) return null;
    return createRoundedPlaneGeometry(normalized.screenW * 0.992, normalized.screenH * 0.994, 0.285, 48);
  }, [normalized]);

  useEffect(() => {
    return () => {
      normalized?.screenMat.dispose();
      normalized?.seamlessIslandMat.dispose();
      glazeGeo?.dispose();
      sheenTex.dispose();
    };
  }, [normalized, glazeGeo, sheenTex]);

  // Synchronously bind live Retina screen texture before first paint
  if (normalized) {
    normalized.screenMat.uniforms.uTexCurr.value = screenTexture;
    normalized.screenMat.uniforms.uTexPrev.value = prevScreenTexture ?? screenTexture;
    normalized.screenMat.uniforms.uHasPrev.value = prevScreenTexture ? 1 : 0;
    normalized.screenMat.uniforms.uProgress.value = screenTransitionProgress;
    normalized.screenMat.uniforms.uOrigin.value.set(screenTransitionOrigin[0], screenTransitionOrigin[1]);
  }

  // Optional 3D Floating Card (supports real Retina image via cardSrc OR Canvas2D)
  const cardW = floatingCard?.width ?? 2.28;
  const cardH = floatingCard?.height ?? 0.92;
  const cardTex = useScreenTexture(
    floatingCard?.cardSrc,
    floatingCard?.renderCanvas,
    1024,
    Math.round((1024 * cardH) / cardW),
    frame,
    fps,
    true,
  );
  const cardGeo = useMemo(() => {
    if (!floatingCard) return null;
    const shape = createRoundedRectShape(cardW, cardH, 0.14);
    const body = new THREE.ExtrudeGeometry(shape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 8,
      curveSegments: 28,
    });
    body.center();
    const face = createRoundedPlaneGeometry(cardW - 0.01, cardH - 0.01, 0.135, 28);
    return { body, face };
  }, [floatingCard, cardW, cardH]);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
      cardGeo?.body.dispose();
      cardGeo?.face.dispose();
    };
  }, [shadowTex, cardGeo]);

  if (!normalized) return null;

  const cardPop = floatingCard ? springProgress(frame, fps, floatingCard.startFrame, SPRING_PREMIUM) : 0;

  return (
    <group>
      <group
        position={[pose.x, pose.y, pose.z]}
        rotation={[deg2rad(pose.rotateX), deg2rad(pose.rotateY), deg2rad(pose.rotateZ)]}
        scale={[pose.scale, pose.scale, pose.scale]}
      >
        <group rotation={[0, normalized.flipFacing ? Math.PI : 0, 0]}>
          <primitive
            object={normalized.cloned}
            scale={[normalized.scaleFactor, normalized.scaleFactor, normalized.scaleFactor]}
            position={[normalized.offset.x, normalized.offset.y, normalized.offset.z]}
          />
        </group>

        {/* Light-tight dark backing tucked strictly BEHIND the Dynamic Island cutout so zero white pixels ever leak */}
        <mesh position={[0, normalized.screenH * 0.453, normalized.frontSurfaceZ - 0.006]}>
          <planeGeometry args={[normalized.screenW * 0.34, normalized.screenW * 0.11]} />
          <meshBasicMaterial color="#020204" toneMapped={false} />
        </mesh>

        {/* Continuous linear studio softbox sheen flowing naturally across BOTH screen & Dynamic Island inside curved corners */}
        {glazeGeo && glassReflection > 0 && (
          <mesh geometry={glazeGeo} position={[0, 0, normalized.frontSurfaceZ + 0.008]}>
            <meshBasicMaterial
              map={sheenTex}
              transparent
              opacity={0.28 * Math.min(1.2, glassReflection)}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        )}

        {floatingCard && cardGeo && cardPop > 0.01 && (
          <group
            position={[
              (floatingCard.x ?? 0) + (1 - cardPop) * 0.22,
              (floatingCard.y ?? 0.25) - (1 - cardPop) * 0.14,
              normalized.frontSurfaceZ + 0.08 + cardPop * (floatingCard.z ?? 0.36),
            ]}
            scale={[0.82 + 0.18 * cardPop, 0.82 + 0.18 * cardPop, 0.82 + 0.18 * cardPop]}
          >
            <mesh position={[0.04, -0.08, -0.18 * cardPop]}>
              <planeGeometry args={[cardW * 1.18, cardH * 1.38]} />
              <meshBasicMaterial map={shadowTex} transparent opacity={0.55 * cardPop} depthWrite={false} />
            </mesh>
            <mesh geometry={cardGeo.body}>
              <meshPhysicalMaterial
                color="#ffffff"
                metalness={0.04}
                roughness={0.18}
                clearcoat={0.7}
                envMapIntensity={1.1}
                transparent
                opacity={interpolate(cardPop, [0, 0.25, 1], [0, 1, 1])}
              />
            </mesh>
            <mesh geometry={cardGeo.face} position={[0, 0, 0.032]}>
              <meshBasicMaterial
                map={cardTex ?? undefined}
                toneMapped={false}
                transparent
                opacity={interpolate(cardPop, [0, 0.25, 1], [0, 1, 1])}
              />
            </mesh>
          </group>
        )}
      </group>

      {contactShadow && (
        <mesh position={[pose.x + 0.12, pose.y - 2.38 * pose.scale, pose.z - 0.45]} rotation={[-Math.PI / 2.2, 0, 0]}>
          <planeGeometry args={[3.6 * pose.scale, 2.2 * pose.scale]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.54} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

/**
 * Photorealistic Studio 3D iPhone 15 Pro Stage (`@remotion/three`).
 * Powered by CC-BY-4.0 `models/iphone-15-pro.glb`, Poly Haven 2K Studio HDRI,
 * seamless Ceramic Shield Dynamic Island, and real Retina screen mapping.
 */
export const StudioPhone3D: React.FC<StudioPhone3DProps> = ({
  finish = 'black-titanium',
  lighting = 'light-studio',
  modelSrc = 'models/iphone-15-pro.glb',
  screenSrc,
  screenSources,
  screenSafeArea,
  activeScreenIndex = 0,
  previousScreenIndex,
  screenTransitionProgress = 1,
  screenTransitionOrigin = [0.5, 0.5],
  renderScreenCanvas,
  poses,
  floatingCard,
  glassReflection = 1.0,
  hdriRotationDeg = -32,
  postFX = false,
  fov = 26,
  cameraZ = 9.2,
  width: customW,
  height: customH,
  contactShadow = true,
  animateEntrance = true,
  startFrame = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps, width: compW, height: compH } = useVideoConfig();
  const w = customW ?? compW;
  const h = customH ?? compH;

  const enter = animateEntrance ? springProgress(frame, fps, startFrame, SPRING_PREMIUM) : 1;
  const rawPose = interpolateHardwarePose(frame, poses);
  const pose = {
    ...rawPose,
    y: rawPose.y - (1 - enter) * 0.55,
    rotateX: rawPose.rotateX + (1 - enter) * 12,
    rotateY: rawPose.rotateY - (1 - enter) * 14,
    scale: rawPose.scale * (0.91 + 0.09 * enter),
  };

  const layout: CaptureLayout | undefined = screenSafeArea && { device: 'phone', width: 1024, height: 2200, safeArea: screenSafeArea };
  const preloaded = usePreloadedScreenTextures(screenSources, activeScreenIndex, previousScreenIndex, true, layout);
  const singleTex = useScreenTexture(
    screenSources ? undefined : screenSrc,
    screenSources ? undefined : renderScreenCanvas,
    1024,
    2200,
    frame,
    fps,
    true,
    layout,
  );
  const screenTex = preloaded.current ?? singleTex;

  return (
    <ThreeCanvas
      width={w}
      height={h}
      camera={{ position: [0, 0, cameraZ], fov, near: 0.1, far: 100 }}
      style={{ width: w, height: h }}
    >
      <StudioHDRIRig preset={lighting} rotationDeg={hdriRotationDeg} />
      <RealIPhoneGLBStage
        modelSrc={modelSrc}
        finish={finish}
        screenTexture={screenTex}
        prevScreenTexture={preloaded.previous}
        screenTransitionProgress={screenTransitionProgress}
        screenTransitionOrigin={screenTransitionOrigin}
        glassReflection={glassReflection}
        pose={pose}
        floatingCard={floatingCard}
        frame={frame}
        fps={fps}
        contactShadow={contactShadow}
      />
      {postFX && <StudioPostFX enabled={true} />}
    </ThreeCanvas>
  );
};

// =============================================================================
// StudioMacBook3D — Un-Quantized CC-BY-4.0 MacBook Pro M3 16-inch + Poly Haven HDRI
// =============================================================================

const RealMacBookGLBStage: React.FC<{
  modelSrc: string;
  finish: MacBookFinish3D;
  screenTexture: THREE.Texture | null;
  prevScreenTexture: THREE.Texture | null;
  screenTransitionProgress: number;
  screenTransitionOrigin: [number, number];
  glassReflection: number;
  pose: ReturnType<typeof interpolateHardwarePose>;
  contactShadow: boolean;
}> = ({
  modelSrc,
  finish,
  screenTexture,
  prevScreenTexture,
  screenTransitionProgress,
  screenTransitionOrigin,
  glassReflection,
  pose,
  contactShadow,
}) => {
  const rawModel = useLoadedGLB(modelSrc);
  const shadowTex = useMemo(() => createSoftShadowTexture(), []);

  const normalized = useMemo(() => {
    if (!rawModel) return null;
    const cloned = rawModel.clone(true);

    let lidPivot: THREE.Object3D | null = null;
    const screenMeshes: THREE.Mesh[] = [];

    // Crisp self-lit Liquid Retina XDR display with smooth radial-wipe transition shader
    const screenMat = createRadialScreenMaterial(1080 / 702, 0);

    cloned.traverse((child) => {
      if (child.name === 'LidPivot') {
        lidPivot = child;
      }
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const matName = !Array.isArray(mesh.material) ? (mesh.material as THREE.MeshStandardMaterial)?.name : '';

      if (
        mesh.name === 'Screen' ||
        mesh.name === 'Object_123' ||
        mesh.name === 'Object_56' ||
        matName === 'sfCQkHOWyrsLmor'
      ) {
        mesh.material = screenMat;
        screenMeshes.push(mesh);
      } else if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((m) => {
          const cm = m.clone() as THREE.MeshStandardMaterial;
          const name = cm.name ?? '';
          if (name === 'PaletteMaterial002' || name === 'ZCDwChwkbBfITSW' || cm.transparent) {
            // CRITICAL: Keep the transparent cover glass over the MacBook display crystal clear (NEVER turn it into reflective metal!)
            if (name === 'PaletteMaterial002') {
              cm.color.set('#ffffff');
              cm.transparent = true;
              cm.opacity = 0.05;
              cm.roughness = 0.06;
              cm.metalness = 0.0;
              cm.envMapIntensity = 0.35;
              cm.depthWrite = false;
            }
          } else if (name === 'fNHiBfcxHUJCahl') {
            // Sleek authentic dark matte Apple Magic Keyboard keys with crisp printed legends
            cm.color.set('#7a8294');
            cm.roughness = 0.52;
            cm.metalness = 0.1;
            cm.envMapIntensity = 0.7;
          } else if (name === 'JvMFZolVCdpPqjj' || name === 'nDsMUuDKliqGFdU' || name === 'CRQixVLpahJzhJc' || name === 'iyDJFXmHelnMTbD') {
            // Glossy obsidian display bezel, hinge, and camera notch
            cm.color.set('#050608');
            cm.roughness = 0.1;
            cm.metalness = 0.06;
            cm.envMapIntensity = 0.85;
          } else if (finish === 'space-black') {
            // Apply authentic Apple Space Black anodized aluminum across ALL bright chassis/palm-rest/trackpad/lid materials
            const lum = cm.color ? cm.color.r * 0.3 + cm.color.g * 0.59 + cm.color.b * 0.11 : 0;
            if (lum > 0.14) {
              cm.color.set('#2c303a');
              cm.metalness = 0.88;
              cm.roughness = 0.24;
              cm.envMapIntensity = 1.45;
            } else {
              cm.envMapIntensity = 1.1;
            }
          } else {
            // Satin Silver anodized aluminum
            const lum = cm.color ? cm.color.r * 0.3 + cm.color.g * 0.59 + cm.color.b * 0.11 : 0;
            if (lum > 0.18) {
              cm.color.set('#d5dbe3');
              cm.metalness = 0.9;
              cm.roughness = 0.22;
            }
            cm.envMapIntensity = 1.4;
          }
          return cm;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    });

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetWidth = 4.6;
    const scaleFactor = size.x > 0 ? targetWidth / size.x : 1;

    return {
      cloned,
      screenMat,
      lidPivot: lidPivot as THREE.Object3D | null,
      scaleFactor,
      offset: new THREE.Vector3(-center.x * scaleFactor, -center.y * scaleFactor, -center.z * scaleFactor),
    };
  }, [rawModel, finish, glassReflection]);

  useEffect(() => {
    return () => {
      normalized?.screenMat.dispose();
      shadowTex.dispose();
    };
  }, [normalized, shadowTex]);

  if (normalized) {
    normalized.screenMat.uniforms.uTexCurr.value = screenTexture;
    normalized.screenMat.uniforms.uTexPrev.value = prevScreenTexture ?? screenTexture;
    normalized.screenMat.uniforms.uHasPrev.value = prevScreenTexture ? 1 : 0;
    normalized.screenMat.uniforms.uProgress.value = screenTransitionProgress;
    normalized.screenMat.uniforms.uOrigin.value.set(screenTransitionOrigin[0], screenTransitionOrigin[1]);
  }

  if (!normalized) return null;

  if (normalized.lidPivot) {
    const closeDeltaDeg = Math.max(-18, Math.min(106, 106 - pose.lidAngle));
    normalized.lidPivot.rotation.x = deg2rad(closeDeltaDeg);
  }

  return (
    <group>
      <group
        position={[pose.x, pose.y, pose.z]}
        rotation={[deg2rad(pose.rotateX), deg2rad(pose.rotateY), deg2rad(pose.rotateZ)]}
        scale={[pose.scale, pose.scale, pose.scale]}
      >
        <primitive
          object={normalized.cloned}
          scale={[normalized.scaleFactor, normalized.scaleFactor, normalized.scaleFactor]}
          position={[normalized.offset.x, normalized.offset.y, normalized.offset.z]}
        />
      </group>

      {contactShadow && (
        <mesh position={[pose.x, pose.y - 1.35 * pose.scale, pose.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[6.2 * pose.scale, 4.4 * pose.scale]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.56} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};

/**
 * Photorealistic Studio 3D MacBook Pro M3 16-inch Stage (`@remotion/three`).
 * Powered by un-quantized CC-BY-4.0 `models/macbook-16-clean.glb`, Poly Haven 2K Studio HDRI,
 * GTAO Ambient Occlusion + 4x MSAA, and real 2x Retina desktop UI mapping.
 */
export const StudioMacBook3D: React.FC<StudioMacBook3DProps> = ({
  finish = 'space-black',
  lighting = 'light-studio',
  modelSrc = 'models/macbook-16-clean.glb',
  screenSrc,
  screenSources,
  screenSafeArea,
  activeScreenIndex = 0,
  previousScreenIndex,
  screenTransitionProgress = 1,
  screenTransitionOrigin = [0.5, 0.5],
  renderScreenCanvas,
  poses,
  glassReflection = 1.0,
  hdriRotationDeg = 28,
  postFX = false,
  fov = 26,
  cameraZ = 10.6,
  width: customW,
  height: customH,
  contactShadow = true,
  animateEntrance = true,
  startFrame = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps, width: compW, height: compH } = useVideoConfig();
  const w = customW ?? compW;
  const h = customH ?? compH;

  const enter = animateEntrance ? springProgress(frame, fps, startFrame, SPRING_PREMIUM) : 1;
  const rawPose = interpolateHardwarePose(frame, poses);
  const pose = {
    ...rawPose,
    y: rawPose.y - 0.15 - (1 - enter) * 0.42,
    rotateX: rawPose.rotateX + (1 - enter) * 10,
    rotateY: rawPose.rotateY - (1 - enter) * 12,
    scale: rawPose.scale * (0.92 + 0.08 * enter),
  };

  const layout: CaptureLayout | undefined = screenSafeArea && { device: 'laptop', width: 1920, height: 1240, safeArea: screenSafeArea };
  const preloaded = usePreloadedScreenTextures(screenSources, activeScreenIndex, previousScreenIndex, true, layout);
  const singleTex = useScreenTexture(
    screenSources ? undefined : screenSrc,
    screenSources ? undefined : renderScreenCanvas,
    1920,
    1240,
    frame,
    fps,
    true,
    layout,
  );
  const screenTex = preloaded.current ?? singleTex;

  return (
    <ThreeCanvas
      width={w}
      height={h}
      camera={{ position: [0, 0.45, cameraZ], fov, near: 0.1, far: 100 }}
      style={{ width: w, height: h }}
    >
      <StudioHDRIRig preset={lighting} rotationDeg={hdriRotationDeg} />
      <RealMacBookGLBStage
        modelSrc={modelSrc}
        finish={finish}
        screenTexture={screenTex}
        prevScreenTexture={preloaded.previous}
        screenTransitionProgress={screenTransitionProgress}
        screenTransitionOrigin={screenTransitionOrigin}
        glassReflection={glassReflection}
        pose={pose}
        contactShadow={contactShadow}
      />
      {postFX && <StudioPostFX enabled={true} />}
    </ThreeCanvas>
  );
};
