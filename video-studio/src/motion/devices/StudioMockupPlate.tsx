import type React from 'react';
import { interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import { EASE_SMOOTH } from '../physics.ts';

export interface CornerPoint {
  /** X coordinate normalized to plate width (0..1) or pixels when plateWidth is supplied */
  x: number;
  /** Y coordinate normalized to plate height (0..1) or pixels when plateHeight is supplied */
  y: number;
}

export interface ScreenQuad {
  /** Top-Left screen corner */
  tl: CornerPoint;
  /** Top-Right screen corner */
  tr: CornerPoint;
  /** Bottom-Right screen corner */
  br: CornerPoint;
  /** Bottom-Left screen corner */
  bl: CornerPoint;
}

export interface KeyframedScreenQuad extends ScreenQuad {
  frame: number;
}

export interface MockupPlateSpec {
  /** Image or Video path inside video-studio/public/ (e.g. "mockups/iphone-16-pro-studio.png") */
  plateSrc: string;
  /** 'image' for studio photo plates, 'video' for pre-rendered 3D/camera-tracked mockup clips */
  plateKind?: 'image' | 'video';
  /** Native resolution of the plate asset (used to normalize pixel corner coordinates) */
  plateWidth: number;
  plateHeight: number;
  /** Source UI content dimensions mapped into the 4 corners (e.g. 393x852 for iPhone, 1512x982 for MacBook) */
  screenWidth: number;
  screenHeight: number;
  /** Rounded corner radius of the screen in source screenWidth pixels (e.g. 52 for iPhone, 14 for MacBook) */
  screenRadius?: number;
  /** Optional subtle inner bleed in pixels to eliminate hairline anti-alias gaps */
  bleedPx?: number;
  /** Static 4-corner quad (in plate pixels) OR keyframed per-frame quads for moving video plates */
  corners: ScreenQuad | KeyframedScreenQuad[];
  /**
   * Optional authentic Dynamic Island or MacBook Notch overlay rendered cleanly above the warped screen
   * and below the photographic glass reflection.
   */
  cutout?: 'dynamic-island' | 'macbook-notch' | 'none';
  /** Strength of photographic glass reflection extracted from the turned-off black screen (0..1.5, default 0.9) */
  reflectionStrength?: number;
  /** Brightness threshold filter to crush near-black plate pixels before `screen` blending (default 1.0) */
  reflectionContrast?: number;
}

export interface StudioMockupPlateProps {
  spec: MockupPlateSpec;
  /** Live React UI, Retina screenshot, or <Video> placed inside the warped perspective screen */
  children: React.ReactNode;
  /** Optional smooth studio camera push-in / pan over the plate */
  camera?: {
    fromScale?: number;
    toScale?: number;
    fromX?: number;
    toX?: number;
    fromY?: number;
    toY?: number;
    /** Optional pivot origin as CSS transformOrigin (default "50% 50%") */
    origin?: string;
  };
  /**
   * Optional UI cards / badges / callouts that float ABOVE the studio glass layer (e.g. pop-out cards).
   */
  floatingOverlay?: React.ReactNode;
  /** Debug mode draws crisp corner markers to verify 4-corner calibration */
  debugCorners?: boolean;
}

/** Gauss-Jordan 8x8 linear solver for exact projective 2D homography */
function solve8x8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    const tmp = M[col];
    M[col] = M[pivot];
    M[pivot] = tmp;

    const div = M[col][col] || 1e-12;
    for (let c = col; c <= n; c++) M[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

/** Compute exact CSS `matrix3d(...)` mapping (0,0)-(w,h) to arbitrary 4 destination corners */
export function computeHomographyMatrix3d(w: number, h: number, quad: ScreenQuad): string {
  const src: CornerPoint[] = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  const dst: CornerPoint[] = [quad.tl, quad.tr, quad.br, quad.bl];

  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -sx * dx, -sy * dx]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -sx * dy, -sy * dy]);
    b.push(dy);
  }

  const x = solve8x8(A, b);
  // Column-major 4x4 matrix3d layout
  const m = [
    x[0], x[3], 0, x[6],
    x[1], x[4], 0, x[7],
    0, 0, 1, 0,
    x[2], x[5], 0, 1,
  ];
  return `matrix3d(${m.map((v) => Number(v.toFixed(8))).join(',')})`;
}

function resolveQuad(corners: ScreenQuad | KeyframedScreenQuad[], frame: number): ScreenQuad {
  if (!Array.isArray(corners)) return corners;
  if (corners.length === 0) {
    return { tl: { x: 0, y: 0 }, tr: { x: 1, y: 0 }, br: { x: 1, y: 1 }, bl: { x: 0, y: 1 } };
  }
  const sorted = [...corners].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0];
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) return last;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const t = (frame - a.frame) / Math.max(1, b.frame - a.frame);
      const lerpPt = (p1: CornerPoint, p2: CornerPoint): CornerPoint => ({
        x: p1.x + (p2.x - p1.x) * t,
        y: p1.y + (p2.y - p1.y) * t,
      });
      return {
        tl: lerpPt(a.tl, b.tl),
        tr: lerpPt(a.tr, b.tr),
        br: lerpPt(a.br, b.br),
        bl: lerpPt(a.bl, b.bl),
      };
    }
  }
  return last;
}

/**
 * Hollywood/Agency-Style Studio Mockup Compositor for Remotion:
 * 1. Base Layer: Real 4K studio photograph or video clip of an iPhone / MacBook with a turned-off black glass screen.
 * 2. Screen Layer: Exact 4-corner `matrix3d()` homography mapping live 60fps React UI, Retina captures, or <Video> onto the screen.
 * 3. Reflection Layer: Extracts the REAL photographic studio softbox reflection from the original black-screen plate
 *    via `mix-blend-mode: screen` clipped tightly to the screen polygon — zero fake WebGL shaders, 100% real camera optics!
 */
export const StudioMockupPlate: React.FC<StudioMockupPlateProps> = ({
  spec,
  children,
  camera,
  floatingOverlay,
  debugCorners = false,
}) => {
  const frame = useCurrentFrame();
  const { width: compW, height: compH, durationInFrames } = useVideoConfig();

  const rawQuad = resolveQuad(spec.corners, frame);
  const srcUrl = spec.plateSrc.startsWith('http') || spec.plateSrc.startsWith('data:')
    ? spec.plateSrc
    : staticFile(spec.plateSrc);

  // Map plate pixels to composition pixels using object-fit: cover math so 16:9 / 9:16 both align to the sub-pixel!
  const scaleCover = Math.max(compW / spec.plateWidth, compH / spec.plateHeight);
  const renderedW = spec.plateWidth * scaleCover;
  const renderedH = spec.plateHeight * scaleCover;
  const offsetX = (compW - renderedW) / 2;
  const offsetY = (compH - renderedH) / 2;

  const toComp = (pt: CornerPoint): CornerPoint => ({
    x: offsetX + pt.x * scaleCover,
    y: offsetY + pt.y * scaleCover,
  });

  const quad: ScreenQuad = {
    tl: toComp(rawQuad.tl),
    tr: toComp(rawQuad.tr),
    br: toComp(rawQuad.br),
    bl: toComp(rawQuad.bl),
  };

  const bleed = spec.bleedPx ?? 1;
  const paddedQuad: ScreenQuad =
    bleed === 0
      ? quad
      : (() => {
          const cx = (quad.tl.x + quad.tr.x + quad.br.x + quad.bl.x) / 4;
          const cy = (quad.tl.y + quad.tr.y + quad.br.y + quad.bl.y) / 4;
          const expand = (p: CornerPoint): CornerPoint => {
            const dx = p.x - cx;
            const dy = p.y - cy;
            const len = Math.hypot(dx, dy) || 1;
            return { x: p.x + (dx / len) * bleed, y: p.y + (dy / len) * bleed };
          };
          return {
            tl: expand(quad.tl),
            tr: expand(quad.tr),
            br: expand(quad.br),
            bl: expand(quad.bl),
          };
        })();

  const matrix = computeHomographyMatrix3d(spec.screenWidth, spec.screenHeight, paddedQuad);
  const screenRadius = spec.screenRadius ?? 0;
  const reflectionStrength = spec.reflectionStrength ?? 0.92;
  const reflectionContrast = spec.reflectionContrast ?? 1.05;

  // Smooth optional editorial camera drift/push-in over the studio shot
  const camP = interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SMOOTH,
  });
  const camScale = camera ? (camera.fromScale ?? 1) + ((camera.toScale ?? 1) - (camera.fromScale ?? 1)) * camP : 1;
  const camX = camera ? (camera.fromX ?? 0) + ((camera.toX ?? 0) - (camera.fromX ?? 0)) * camP : 0;
  const camY = camera ? (camera.fromY ?? 0) + ((camera.toY ?? 0) - (camera.fromY ?? 0)) * camP : 0;

  // Polygon clipPath in composition space for the top photographic reflection pass
  const screenPolygon = `polygon(${paddedQuad.tl.x.toFixed(1)}px ${paddedQuad.tl.y.toFixed(1)}px, ${paddedQuad.tr.x.toFixed(1)}px ${paddedQuad.tr.y.toFixed(1)}px, ${paddedQuad.br.x.toFixed(1)}px ${paddedQuad.br.y.toFixed(1)}px, ${paddedQuad.bl.x.toFixed(1)}px ${paddedQuad.bl.y.toFixed(1)}px)`;

  const plateMediaStyle: React.CSSProperties = {
    position: 'absolute',
    left: offsetX,
    top: offsetY,
    width: renderedW,
    height: renderedH,
    display: 'block',
    objectFit: 'fill',
  };

  return (
    <div
      style={{
        position: 'relative',
        width: compW,
        height: compH,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: camera?.origin ?? '50% 50%',
          transform: `translate3d(${camX.toFixed(2)}px, ${camY.toFixed(2)}px, 0) scale(${camScale.toFixed(5)})`,
        }}
      >
        {/* LAYER 1: Real Studio Photograph or Video Clip */}
        {spec.plateKind === 'video' ? (
          <Video src={srcUrl} style={plateMediaStyle} muted />
        ) : (
          <img src={srcUrl} alt="" style={plateMediaStyle} />
        )}

        {/* LAYER 2: Exact 4-Corner Homography Perspective-Warped Live Screen Content */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: spec.screenWidth,
            height: spec.screenHeight,
            transformOrigin: '0 0',
            transform: matrix,
            borderRadius: screenRadius,
            overflow: 'hidden',
            backgroundColor: '#050609',
          }}
        >
          {children}

          {/* Authentic Hardware Cutout (sits cleanly above UI, below real studio glass reflection) */}
          {spec.cutout === 'dynamic-island' && (
            <div
              style={{
                position: 'absolute',
                top: Math.round(spec.screenWidth * 0.028),
                left: '50%',
                transform: 'translateX(-50%)',
                width: Math.round(spec.screenWidth * 0.275),
                height: Math.round(spec.screenWidth * 0.072),
                borderRadius: 999,
                backgroundColor: '#020203',
                zIndex: 40,
                pointerEvents: 'none',
              }}
            />
          )}

          {spec.cutout === 'macbook-notch' && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                transform: 'translateX(-50%)',
                width: Math.round(spec.screenWidth * 0.135),
                height: Math.round(spec.screenHeight * 0.032),
                borderRadius: '0 0 10px 10px',
                backgroundColor: '#020203',
                zIndex: 40,
                pointerEvents: 'none',
              }}
            />
          )}
        </div>

        {/* LAYER 3: Real Photographic Studio Glass Reflection Pass (extracted from turned-off black screen!) */}
        {reflectionStrength > 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              clipPath: screenPolygon,
              mixBlendMode: 'screen',
              opacity: Math.min(1, reflectionStrength),
              filter: `contrast(${reflectionContrast}) brightness(0.94)`,
              pointerEvents: 'none',
            }}
          >
            {spec.plateKind === 'video' ? (
              <Video src={srcUrl} style={plateMediaStyle} muted />
            ) : (
              <img src={srcUrl} alt="" style={plateMediaStyle} />
            )}
          </div>
        )}

        {/* LAYER 4: Optional Floating Pop-Out UI Elements Above the Studio Glass */}
        {floatingOverlay && (
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 50 }}>
            {floatingOverlay}
          </div>
        )}

        {/* Optional Corner Calibration Guides */}
        {debugCorners &&
          ([
            ['TL', quad.tl, '#ff3b30'],
            ['TR', quad.tr, '#34c759'],
            ['BR', quad.br, '#007aff'],
            ['BL', quad.bl, '#ffcc00'],
          ] as const).map(([label, pt, color]) => (
            <div
              key={label}
              style={{
                position: 'absolute',
                left: pt.x - 8,
                top: pt.y - 8,
                width: 16,
                height: 16,
                borderRadius: 999,
                backgroundColor: color,
                border: '2px solid #fff',
                color: '#000',
                fontSize: 9,
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 99,
              }}
            >
              {label}
            </div>
          ))}
      </div>
    </div>
  );
};
