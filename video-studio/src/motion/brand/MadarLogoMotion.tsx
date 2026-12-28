import type React from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import {
  MADAR_EMBLEM_CENTER,
  MADAR_INNER_ARC_PATH,
  MADAR_LOGO_COLORS,
  MADAR_NODES,
  MADAR_OUTER_ARCS,
  MADAR_VIEWBOX,
  MADAR_WORDMARK_PATH,
} from './madarPaths.ts';
import { clamp01, SPRING_GENTLE, SPRING_SNAPPY, springProgress } from '../physics.ts';

export interface MadarLogoMotionProps {
  /** 'dark' = white wordmark for dark canvas; 'light' = deep indigo wordmark for light canvas */
  appearance?: 'dark' | 'light';
  /**
   * 'intro'  = luxurious assembly -> appreciation beat -> dynamic curtain-masked wordmark reveal -> hold
   * 'outro'  = exact clean mirror-reverse: holds full official lockup -> wordmark tucks cleanly behind mask -> emblem folds & exits
   * 'static' = exact rest lockup
   */
  mode?: 'intro' | 'outro' | 'static';
  /** Width in pixels (aspect ratio is locked to official 500 : 181) */
  width?: number;
  /** Local start frame offset */
  startFrame?: number;
  /** For mode='outro': frames to hold the full lockup before running the reverse closing animation */
  outroHoldFrames?: number;
}

const NODE_CENTERS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 485.85, y: 90.62 }, // Right amber node
  { x: 409.28, y: 167.18 }, // Bottom amber node
  { x: 409.28, y: 14.05 }, // Top amber node
];

// Official SVG geometry boundaries inside viewBox 0 0 499.90 181.23:
// Wordmark spans x = [0 .. 283.4]; Emblem spans x = [324.7 .. 494.0] (resting gap = 41.3 units)
const EMBLEM_REST_LEFT_X = 324.7;
const MASK_SAFETY_GAP = 16; // minimum clean air gap between wordmark and emblem left edge at ALL frames
const MASK_FEATHER_WIDTH = 22; // soft silky feather on the reveal curtain edge

const EASE_SILK_INOUT = Easing.bezier(0.42, 0, 0.18, 1);

/**
 * Compute exact visual state for any virtual intro timeline frame `vf` (0..114 @ 60fps).
 * Running `vf` forward plays the Intro; running `vf` backward plays the EXACT mirror-reverse Outro.
 *
 * Overlapping luxury choreography:
 * - Emblem orbital spin, outer arcs, and amber nodes continue gracefully into place WHILE
 *   the emblem glides right and unveils the wordmark behind the dynamic feathered curtain mask.
 * - In reverse (Outro), the wordmark and emblem dissolve TOGETHER in one unified flowing gesture
 *   (~0.25s staggered overlap) rather than waiting for the wordmark to disappear before the icon moves.
 */
function evaluateIntroState(vf: number, fps: number) {
  const s = fps / 60;
  const t = vf / s; // normalized to 60fps frames

  // 1. Continuous orbital emblem rotation & scale flowing smoothly through t = 0..86
  // (so in Outro, the icon starts rotating/folding just ~0.3s after the wordmark starts retracting!)
  const innerP = springProgress(Math.max(0, t), 60, 0, SPRING_GENTLE);
  const spinP = interpolate(t, [0, 86], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SILK_INOUT,
  });
  const scaleP = interpolate(t, [0, 74], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SILK_INOUT,
  });
  const emblemSpin = interpolate(spinP, [0, 1], [-54, 0]);
  const emblemScale = interpolate(scaleP, [0, 1], [0.76, 1]);
  const innerOpacity = clamp01(innerP * 1.6);

  // 3 outer orbital arcs fan in across t = 6..78 (actively moving while wordmark glides!)
  const outerArcs = MADAR_OUTER_ARCS.map((_, i) => {
    const p = springProgress(Math.max(0, t), 60, 6 + i * 11, SPRING_GENTLE);
    return {
      opacity: clamp01(p * 1.75),
      scale: interpolate(p, [0, 1], [0.82, 1]),
    };
  });

  // 3 amber nodes bloom into orbit across t = 18..82: Top (idx 2) -> Right (idx 0) -> Bottom (idx 1)
  const nodes = MADAR_NODES.map((_, i) => {
    const delay = i === 2 ? 18 : i === 0 ? 33 : 48;
    const p = springProgress(Math.max(0, t), 60, delay, SPRING_SNAPPY);
    return {
      opacity: clamp01(p * 2.1),
      scale: interpolate(p, [0, 1], [0.01, 1]),
    };
  });

  // 2. Overlapping silky emblem glide & curtain-masked wordmark unveil (frames 28..106 = 1.3s)
  // Starts while outer arcs & amber nodes are still sweeping into orbit — one seamless luxury gesture!
  const glideP = interpolate(t, [28, 106], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_SILK_INOUT,
  });

  const emblemShiftX = interpolate(glideP, [0, 1], [-159.3, 0]);

  // Live left edge of the emblem in SVG space; curtain mask stays >= 16 SVG units to its left.
  // Mathematically impossible for the wordmark to overlap the emblem on any frame of Intro or Outro!
  const emblemLiveLeftX = EMBLEM_REST_LEFT_X + emblemShiftX;
  const maskCutoffX = Math.max(0, emblemLiveLeftX - MASK_SAFETY_GAP);

  const wordShiftX = interpolate(glideP, [0, 1], [168, 0]);
  const wordOpacity = interpolate(glideP, [0.02, 0.28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Soft overall fade only at the very start/end (frames 0..10)
  const masterOpacity = interpolate(t, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return {
    masterOpacity,
    innerOpacity,
    emblemSpin,
    emblemScale,
    emblemShiftX,
    outerArcs,
    nodes,
    wordShiftX,
    wordOpacity,
    maskCutoffX,
  };
}

/**
 * Official Syrian Zone (Al-Madar) Logo Motion.
 * - Pure official 4-path SVG geometry (100% pixel-faithful at rest).
 * - Dynamic feathered SVG <mask> tracks the emblem's left edge so the wordmark emerges cleanly
 *   from behind the emblem with ZERO overlap on every single frame of both Intro and Outro.
 * - Outro is the EXACT clean reverse of the Intro.
 */
export const MadarLogoMotion: React.FC<MadarLogoMotionProps> = ({
  appearance = 'dark',
  mode = 'intro',
  width = 460,
  startFrame = 0,
  outroHoldFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const colors = MADAR_LOGO_COLORS[appearance];

  if (mode === 'static') {
    return (
      <svg viewBox={MADAR_VIEWBOX} width={width} style={{ height: 'auto', display: 'block', overflow: 'visible' }}>
        <path d={MADAR_WORDMARK_PATH} fill={colors.wordmark} />
        {MADAR_OUTER_ARCS.map((d, i) => (
          <path key={i} d={d} fill={colors.outerArcs} />
        ))}
        <path d={MADAR_INNER_ARC_PATH} fill={colors.innerArc} />
        {MADAR_NODES.map((d, i) => (
          <path key={i} d={d} fill={colors.nodes} />
        ))}
      </svg>
    );
  }

  const animLength = Math.round((114 * fps) / 60);
  const localFrame = Math.max(0, frame - startFrame);

  // Intro plays virtual frame 0 -> animLength (and holds); Outro holds at animLength then plays animLength -> 0
  let virtualFrame = localFrame;
  if (mode === 'outro') {
    const hold = outroHoldFrames ?? Math.round(fps * 1.0);
    if (localFrame <= hold) {
      virtualFrame = animLength;
    } else {
      virtualFrame = Math.max(0, animLength - (localFrame - hold));
    }
  }

  const st = evaluateIntroState(virtualFrame, fps);
  const maskId = `madar-curtain-mask-${appearance}-${mode}-${Math.round(width)}`;
  const gradId = `madar-curtain-grad-${appearance}-${mode}-${Math.round(width)}`;
  const solidEnd = Math.max(0, st.maskCutoffX - MASK_FEATHER_WIDTH);

  return (
    <svg
      viewBox={MADAR_VIEWBOX}
      width={width}
      style={{
        height: 'auto',
        display: 'block',
        overflow: 'visible',
        opacity: st.masterOpacity,
      }}
    >
      <defs>
        {/* Dynamic feathered reveal curtain locked to the emblem's left edge */}
        <linearGradient
          id={gradId}
          gradientUnits="userSpaceOnUse"
          x1={solidEnd}
          y1={0}
          x2={st.maskCutoffX}
          y2={0}
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </linearGradient>

        <mask id={maskId} maskUnits="userSpaceOnUse" x="-20" y="-20" width="540" height="225">
          {/* Everything to the left of solidEnd is 100% visible */}
          {solidEnd > 0 && <rect x="-20" y="-20" width={solidEnd + 20} height="225" fill="#FFFFFF" />}
          {/* Silky feathered edge just left of the moving emblem — zero harsh cut, zero overlap */}
          <rect
            x={solidEnd}
            y="-20"
            width={Math.max(0, st.maskCutoffX - solidEnd)}
            height="225"
            fill={`url(#${gradId})`}
          />
        </mask>
      </defs>

      {/* Official Arabic Wordmark — strictly masked behind emblem's left boundary */}
      <g mask={`url(#${maskId})`}>
        <g transform={`translate(${st.wordShiftX.toFixed(2)}, 0)`} opacity={st.wordOpacity}>
          <path d={MADAR_WORDMARK_PATH} fill={colors.wordmark} />
        </g>
      </g>

      {/* Official Al-Madar Emblem — exact official geometry */}
      <g transform={`translate(${st.emblemShiftX.toFixed(2)}, 0)`}>
        <g
          transform={`translate(${MADAR_EMBLEM_CENTER.x}, ${MADAR_EMBLEM_CENTER.y}) rotate(${st.emblemSpin.toFixed(2)}) scale(${st.emblemScale.toFixed(4)}) translate(${-MADAR_EMBLEM_CENTER.x}, ${-MADAR_EMBLEM_CENTER.y})`}
        >
          <path d={MADAR_INNER_ARC_PATH} fill={colors.innerArc} opacity={st.innerOpacity} />

          {MADAR_OUTER_ARCS.map((d, i) => {
            const arc = st.outerArcs[i];
            return (
              <g
                key={i}
                opacity={arc.opacity}
                transform={`translate(${MADAR_EMBLEM_CENTER.x}, ${MADAR_EMBLEM_CENTER.y}) scale(${arc.scale.toFixed(4)}) translate(${-MADAR_EMBLEM_CENTER.x}, ${-MADAR_EMBLEM_CENTER.y})`}
              >
                <path d={d} fill={colors.outerArcs} />
              </g>
            );
          })}

          {MADAR_NODES.map((d, i) => {
            const node = st.nodes[i];
            const c = NODE_CENTERS[i];
            return (
              <g
                key={i}
                opacity={node.opacity}
                transform={`translate(${c.x}, ${c.y}) scale(${node.scale.toFixed(4)}) translate(${-c.x}, ${-c.y})`}
              >
                <path d={d} fill={colors.nodes} />
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  );
};
