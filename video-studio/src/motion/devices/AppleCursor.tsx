import type React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { clamp01, EASE_CAMERA, lerp } from '../physics.ts';
import { withinCursorTarget, type CursorTarget } from '../../interaction.ts';

export interface CursorWaypoint {
  /** Frame when cursor reaches this coordinate */
  frame: number;
  /** Normalized X coordinate (0..1 relative to stage — can be <0 or >1 to enter/exit cleanly from outside!) */
  x: number;
  /** Normalized Y coordinate (0..1 relative to stage — can be <0 or >1 to enter/exit cleanly from outside!) */
  y: number;
  /** Trigger a tactile click depression & subtle ripple at this frame */
  click?: boolean;
  /** Switch to authentic macOS pointing hand cursor over clickable buttons/links */
  hand?: boolean;
  /** Optional 3D elevation in pixels (positive lifts cursor above floating 3D cards) */
  z?: number;
}

interface AppleCursorProps {
  waypoints: CursorWaypoint[];
  hoverTargets?: CursorTarget[];
  size?: number;
  accentColor?: string;
  /** Current camera zoom factor — keeps cursor optically crisp & natural (never bloated during zoom) */
  cameraZoom?: number;
}

/**
 * Authentic macOS pointer & pointing-hand cursor with:
 * - Optical zoom compensation (never looks stretched or oversized during Screen-Studio zooms)
 * - Smooth Screen-Studio gliding between waypoints (supports entering/exiting outside window bounds)
 * - Tactile click press + subtle ripple
 * - Full 3D elevation (`translateZ`) to interact with floating/pop-out 3D UI layers
 */
export const AppleCursor: React.FC<AppleCursorProps> = ({
  waypoints,
  hoverTargets,
  size = 30,
  accentColor = '#3442A3',
  cameraZoom = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (waypoints.length === 0 || frame < waypoints[0].frame) return null;

  let idx = 0;
  for (let i = 0; i < waypoints.length; i++) {
    if (waypoints[i].frame <= frame) idx = i;
  }

  const curr = waypoints[idx];
  const next = waypoints[idx + 1] ?? curr;
  const rawT =
    curr === next ? 0 : clamp01((frame - curr.frame) / Math.max(1, next.frame - curr.frame));
  const easedT = EASE_CAMERA(rawT);

  const x = lerp(curr.x, next.x, easedT);
  const y = lerp(curr.y, next.y, easedT);
  const z = lerp(curr.z ?? 18, next.z ?? 18, easedT);

  const isHand = hoverTargets ? withinCursorTarget(x, y, hoverTargets) : curr.hand ?? false;

  // Subtle lean ONLY for arrow cursor while actively gliding (never distorts stationary hand)
  const dx = next.x - curr.x;
  const moveSpeed = Math.hypot(dx, next.y - curr.y);
  const leanDeg = !isHand && moveSpeed > 0.04 ? Math.max(-7, Math.min(7, dx * 16 * Math.sin(rawT * Math.PI))) : 0;

  // Smooth entry fade over first 8 frames
  const entryOpacity = interpolate(frame, [waypoints[0].frame, waypoints[0].frame + 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Tactile click depression & ripple
  const clickDur = Math.max(8, Math.round(fps * 0.24));
  const lastClick = [...waypoints]
    .reverse()
    .find((w) => w.click && frame >= w.frame && frame - w.frame <= clickDur);
  const clickProgress = lastClick ? (frame - lastClick.frame) / clickDur : 1;
  const clickScale = lastClick
    ? interpolate(clickProgress, [0, 0.26, 0.72, 1], [1, 0.85, 1.02, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 1;

  // Optical zoom compensation so the cursor never looks bloated when Screen Studio camera zooms in
  const opticalScale = 1 / Math.pow(Math.max(1, cameraZoom), 0.72);
  const finalScale = clickScale * opticalScale;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${(x * 100).toFixed(3)}%`,
        top: `${(y * 100).toFixed(3)}%`,
        transform: `translateZ(${z.toFixed(1)}px)`,
        opacity: entryOpacity,
        pointerEvents: 'none',
        zIndex: 80,
      }}
    >
      {/* Tactile click ripple */}
      {lastClick && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: size * 1.45,
            height: size * 1.45,
            borderRadius: '50%',
            border: `2px solid ${accentColor}`,
            backgroundColor: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
            opacity: interpolate(clickProgress, [0, 0.2, 1], [0.85, 0.6, 0]),
            transform: `translate(-50%, -50%) scale(${(0.32 + clickProgress * 1.3 * opticalScale).toFixed(3)})`,
          }}
        />
      )}

      {/* Authentic macOS Arrow or Pointing-Hand SVG (true slender proportions, zero vertical squash) */}
      <div
        style={{
          width: isHand ? size * 0.94 : size,
          height: isHand ? size * (32 / 28) * 0.94 : size,
          transformOrigin: isHand ? '40% 7%' : '11% 8%',
          transform: `translate(${isHand ? '-40%' : '-11%'}, ${isHand ? '-7%' : '-8%'}) rotate(${leanDeg.toFixed(2)}deg) scale(${finalScale.toFixed(4)})`,
          filter: 'drop-shadow(0px 2.5px 5px rgba(0, 0, 0, 0.28))',
        }}
      >
        {isHand ? (
          <svg viewBox="0 0 28 32" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
            {/* Iconic macOS slender pointing hand silhouette */}
            <path
              d="M11.2 2.2c-1.05 0-1.9.85-1.9 1.9v11.6l-2.3-2.2c-.82-.78-2.12-.72-2.86.14-.68.8-.64 1.98.1 2.74l5.3 6.95c1.18 1.55 2.9 2.67 4.95 2.67h4.2c3.05 0 5.45-2.45 5.45-5.55v-6.35c0-1-.8-1.8-1.8-1.8-.62 0-1.16.32-1.48.8v-.75c0-1.02-.82-1.85-1.84-1.85-.66 0-1.24.35-1.56.88v-.93c0-1.02-.82-1.85-1.84-1.85-.68 0-1.27.37-1.58.92V4.1c0-1.05-.85-1.9-1.94-1.9z"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.45"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* Crisp macOS inner finger-separation creases */}
            <path
              d="M13.15 11.4v5.1M16.82 11.9v4.8M20.48 13.1v4.0"
              fill="none"
              stroke="#000000"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 32 32" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
            <path
              d="M3.5 2.5v22.2l5.8-5.7 4.4 10.4 3.2-1.4-4.4-10.4 7.3-.2L3.5 2.5z"
              fill="#000000"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
};
