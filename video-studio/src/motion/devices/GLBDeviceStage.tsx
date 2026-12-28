import type React from 'react';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ThreeCanvas } from '@remotion/three';
import { continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { EASE_ARRIVE, SPRING_PREMIUM, springProgress } from '../physics.ts';

interface GLBDeviceStageProps {
  /** Path to a real high-poly licensed .glb model inside public/ (e.g. "models/macbook-pro.glb") */
  modelSrc: string;
  width?: number;
  height?: number;
  scale?: number;
  orbitDegrees?: number;
  cameraZ?: number;
}

/**
 * Real high-poly GLB 3D model stage for Remotion (`@remotion/three`).
 * Use ONLY with real, high-detail licensed .glb assets (never primitive cube approximations).
 */
export const GLBDeviceStage: React.FC<GLBDeviceStageProps> = ({
  modelSrc,
  width: customW,
  height: customH,
  scale = 1,
  orbitDegrees = 26,
  cameraZ = 5.2,
}) => {
  const frame = useCurrentFrame();
  const { fps, width: compW, height: compH, durationInFrames } = useVideoConfig();
  const w = customW ?? compW;
  const h = customH ?? compH;
  const [sceneObj, setSceneObj] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const handle = delayRender(`Loading GLB model ${modelSrc}`);
    const loader = new GLTFLoader();
    const url = modelSrc.startsWith('http') ? modelSrc : staticFile(modelSrc);
    let mounted = true;
    loader.load(
      url,
      (gltf) => {
        if (mounted) setSceneObj(gltf.scene);
        continueRender(handle);
      },
      undefined,
      () => {
        continueRender(handle);
      },
    );
    return () => {
      mounted = false;
    };
  }, [modelSrc]);

  const enter = springProgress(frame, fps, 0, SPRING_PREMIUM);
  const sweep = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_ARRIVE,
  });

  const rotY = -0.35 + ((orbitDegrees * Math.PI) / 180) * sweep;
  const rotX = interpolate(enter, [0, 1], [0.22, 0.08]);

  return (
    <ThreeCanvas
      width={w}
      height={h}
      camera={{ position: [0, 0.3, cameraZ], fov: 35 }}
      style={{ width: w, height: h }}
    >
      <ambientLight intensity={0.55} color="#ffffff" />
      <hemisphereLight args={['#f8fafc', '#1e293b', 1.1]} />
      <directionalLight position={[5, 7, 6]} intensity={2.4} color="#ffffff" />
      <directionalLight position={[-5, 3, -4]} intensity={1.4} color="#dbeafe" />
      {sceneObj && (
        <primitive
          object={sceneObj}
          scale={[scale * enter, scale * enter, scale * enter]}
          rotation={[rotX, rotY, 0]}
        />
      )}
    </ThreeCanvas>
  );
};
