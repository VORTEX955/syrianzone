import type React from 'react';
import type { CursorTarget } from '../../interaction.ts';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { clamp01, EASE_CAMERA, lerp, SPRING_PREMIUM, springProgress } from '../physics.ts';
import { AppleCursor, type CursorWaypoint } from './AppleCursor.tsx';
import { interpolatePose3D, type DevicePose3D } from './types.ts';

export interface SafariCameraStop {
  frame: number;
  /** Normalized focal point (0..1) relative to the whole Safari window */
  x: number;
  y: number;
  /** Zoom level (1 = full window, 1.25..1.85 = smooth Screen Studio camera zoom) */
  zoom: number;
}

interface SafariWindowProps {
  url?: string;
  appearance?: 'light' | 'dark';
  width: number;
  height: number;
  /**
   * 'camera' (default, Screen Studio style) smoothly zooms & pans the ENTIRE Safari window together
   *   with zero internal clipping or distortion.
   * 'viewport' zooms only the webpage inside the toolbar frame.
   */
  zoomMode?: 'camera' | 'viewport';
  /** Smooth Screen-Studio camera zoom stops */
  cameraStops?: SafariCameraStop[];
  /** Keyframed 3D spatial poses (tilt, orbit, float, depth) for modern product launch motion */
  poses3D?: DevicePose3D[];
  /** Authentic macOS cursor waypoints (can enter/exit smoothly from outside the window bounds!) */
  cursorWaypoints?: CursorWaypoint[];
  cursorHoverTargets?: CursorTarget[];
  /** Foreground 3D elements (`translateZ`) that pop OUT of or hover over the Safari window */
  floatingOverlay?: React.ReactNode;
  animateEntrance?: boolean;
  startFrame?: number;
  accentColor?: string;
  children: React.ReactNode;
}

/**
 * Pixel-accurate, 3D-capable macOS Safari window for tutorials & SaaS launches:
 * - Authentic macOS unified toolbar, traffic lights, URL capsule, and Cocoa shadow
 * - True Screen-Studio whole-camera auto-zoom (zero stretched/clipped UI or bloated mouse)
 * - Full 3D pose animation (`poses3D`) + `floatingOverlay` pop-out elements + 3D `AppleCursor`
 */
export const SafariWindow: React.FC<SafariWindowProps> = ({
  url = 'syrian.zone',
  appearance = 'light',
  width,
  height,
  zoomMode = 'camera',
  cameraStops,
  poses3D,
  cursorWaypoints,
  cursorHoverTargets,
  floatingOverlay,
  animateEntrance = true,
  startFrame = 0,
  accentColor = '#3442A3',
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isDark = appearance === 'dark';

  const enterP = animateEntrance ? springProgress(frame, fps, startFrame, SPRING_PREMIUM) : 1;
  const pose = interpolatePose3D(frame, poses3D);

  // Smooth Screen Studio camera interpolation
  let camZoom = 1;
  let camX = 0.5;
  let camY = 0.5;
  if (cameraStops && cameraStops.length > 0) {
    let idx = 0;
    for (let i = 0; i < cameraStops.length; i++) {
      if (cameraStops[i].frame <= frame) idx = i;
    }
    const a = cameraStops[idx];
    const b = cameraStops[idx + 1] ?? a;
    const rawT = a === b ? 0 : clamp01((frame - a.frame) / Math.max(1, b.frame - a.frame));
    const k = EASE_CAMERA(rawT);
    camZoom = lerp(a.zoom, b.zoom, k);
    camX = lerp(a.x, b.x, k);
    camY = lerp(a.y, b.y, k);
  }

  // Whole-window camera pan (Screen Studio): moves focal point (camX, camY) gracefully toward center
  const wholeCamTx = zoomMode === 'camera' ? (0.5 - camX) * width * (camZoom - 1) * 0.92 : 0;
  const wholeCamTy = zoomMode === 'camera' ? (0.5 - camY) * height * (camZoom - 1) * 0.92 : 0;

  // Inner viewport zoom only when zoomMode === 'viewport'
  const innerZoom = zoomMode === 'viewport' ? camZoom : 1;
  const maxInnerPan = 50 * (innerZoom - 1);
  const innerTx =
    zoomMode === 'viewport' ? Math.max(-maxInnerPan, Math.min(maxInnerPan, (0.5 - camX) * 100 * innerZoom)) : 0;
  const innerTy =
    zoomMode === 'viewport' ? Math.max(-maxInnerPan, Math.min(maxInnerPan, (0.5 - camY) * 100 * innerZoom)) : 0;

  const liftY = pose.translateY + (1 - enterP) * 38 + wholeCamTy;
  const shiftX = pose.translateX + wholeCamTx;
  const rotX = pose.rotateX + (1 - enterP) * 8;
  const rotY = pose.rotateY;
  const rotZ = pose.rotateZ;
  const finalScale = pose.scale * (0.94 + 0.06 * enterP) * (zoomMode === 'camera' ? camZoom : 1);

  const shadowX = Math.round(-rotY * 1.6);
  const shadowY = Math.round(38 + rotX * 1.1);

  const toolbarHeight = 52;
  const toolbarBg = isDark ? 'rgba(38, 39, 43, 0.98)' : 'rgba(246, 246, 248, 0.98)';
  const toolbarBorder = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.08)';
  const iconColor = isDark ? 'rgba(255, 255, 255, 0.56)' : 'rgba(0, 0, 0, 0.46)';
  const urlBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.045)';
  const urlText = isDark ? 'rgba(255, 255, 255, 0.88)' : 'rgba(0, 0, 0, 0.78)';
  const viewportBg = isDark ? '#121318' : '#FFFFFF';
  const depthSlabColor = isDark ? '#1a1c24' : '#d5d9e2';

  return (
    <div
      dir="ltr"
      style={{
        perspective: 2200,
        perspectiveOrigin: '50% 50%',
        opacity: interpolate(enterP, [0, 0.22, 1], [0, 1, 1]),
      }}
    >
      <div
        style={{
          position: 'relative',
          width,
          height,
          transformStyle: 'preserve-3d',
          transform: `translate3d(${shiftX.toFixed(1)}px, ${liftY.toFixed(1)}px, ${pose.translateZ.toFixed(1)}px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${finalScale.toFixed(4)})`,
        }}
      >
        {/* Subtle 3D glass-slab thickness when window tilts in 3D */}
        {(Math.abs(rotX) > 1.5 || Math.abs(rotY) > 1.5) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 16,
              backgroundColor: depthSlabColor,
              transform: 'translateZ(-8px)',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Main Safari Window Body */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            borderRadius: 16,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: viewportBg,
            border: isDark ? '1px solid rgba(255,255,255,0.14)' : '1px solid rgba(0,0,0,0.11)',
            boxShadow: isDark
              ? `${shadowX}px ${shadowY}px 95px -20px rgba(0,0,0,0.72), 0 12px 30px -8px rgba(0,0,0,0.45), 0 0 0 0.5px rgba(255,255,255,0.08)`
              : `${shadowX}px ${shadowY}px 85px -20px rgba(15, 23, 42, 0.22), 0 12px 28px -8px rgba(15, 23, 42, 0.10), 0 0 0 0.5px rgba(0,0,0,0.06)`,
          }}
        >
          {/* Authentic macOS Safari Unified Toolbar */}
          <div
            style={{
              height: toolbarHeight,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingInline: 18,
              backgroundColor: toolbarBg,
              borderBottom: `1px solid ${toolbarBorder}`,
              position: 'relative',
              fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#FF5F56', border: '0.5px solid #E0443E', display: 'inline-block' }} />
                <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#FFBD2E', border: '0.5px solid #DEA123', display: 'inline-block' }} />
                <span style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: '#27C93F', border: '0.5px solid #1AAB29', display: 'inline-block' }} />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: iconColor }}>
                <svg width="16" height="14" viewBox="0 0 18 14" fill="none">
                  <rect x="1" y="1" width="16" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.4" />
                  <line x1="6.2" y1="1.5" x2="6.2" y2="12.5" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none">
                  <path d="M6.5 1.5L1.5 7l5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" style={{ opacity: 0.4 }}>
                  <path d="M1.5 1.5L6.5 7l-5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>

            <div
              style={{
                position: 'absolute',
                left: '50%',
                transform: 'translateX(-50%)',
                width: Math.min(460, Math.round(width * 0.42)),
                height: 30,
                borderRadius: 8,
                backgroundColor: urlBg,
                border: isDark ? '0.5px solid rgba(255,255,255,0.08)' : '0.5px solid rgba(0,0,0,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                paddingInline: 12,
                gap: 6,
              }}
            >
              <svg width="10" height="12" viewBox="0 0 10 12" fill="none" style={{ color: iconColor, flexShrink: 0 }}>
                <rect x="1.2" y="5.2" width="7.6" height="5.6" rx="1.4" fill="currentColor" />
                <path d="M2.8 5.2V3.5a2.2 2.2 0 114.4 0v1.7" stroke="currentColor" strokeWidth="1.3" />
              </svg>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  color: urlText,
                  letterSpacing: '-0.01em',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {url}
              </span>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" style={{ position: 'absolute', right: 10, color: iconColor }}>
                <path d="M13.2 8a5.2 5.2 0 11-1.3-3.4M12.4 2.2v2.9H9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 15, color: iconColor }}>
              <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
                <path d="M7 1.5v8.5M4 4.5L7 1.5l3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M2 7.5v5.2A1.3 1.3 0 003.3 14h7.4a1.3 1.3 0 001.3-1.3V7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <rect x="2" y="4.5" width="9" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.35" />
                <path d="M5.5 4.5V3.3A1.3 1.3 0 016.8 2h5.9A1.3 1.3 0 0114 3.3v5.9a1.3 1.3 0 01-1.3 1.3h-1.2" stroke="currentColor" strokeWidth="1.35" />
              </svg>
            </div>
          </div>

          {/* Viewport */}
          <div style={{ position: 'relative', flex: 1, overflow: 'hidden', backgroundColor: viewportBg }}>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                transformOrigin: '50% 50%',
                transform: `translate(${innerTx.toFixed(2)}%, ${innerTy.toFixed(2)}%) scale(${innerZoom.toFixed(4)})`,
              }}
            >
              {children}
            </div>
          </div>
        </div>

        {/* 3D Floating Foreground Overlay (cards/badges/tooltips lifting OUT of Safari in 3D) */}
        {floatingOverlay && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: 'translateZ(64px)',
              transformStyle: 'preserve-3d',
              pointerEvents: 'none',
              overflow: 'visible',
              zIndex: 60,
            }}
          >
            {floatingOverlay}
          </div>
        )}

        {/* Authentic macOS Cursor in 3D space above window & overlays (can glide in/out of window!) */}
        {cursorWaypoints && cursorWaypoints.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: toolbarHeight,
              left: 0,
              right: 0,
              bottom: 0,
              transformStyle: 'preserve-3d',
              pointerEvents: 'none',
              overflow: 'visible',
              zIndex: 80,
            }}
          >
            <AppleCursor
              waypoints={cursorWaypoints}
              hoverTargets={cursorHoverTargets}
              size={30}
              accentColor={accentColor}
              cameraZoom={camZoom}
            />
          </div>
        )}
      </div>
    </div>
  );
};
