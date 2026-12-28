import type React from 'react';
import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import { evolvePath } from '@remotion/paths';
import { clamp01, EASE_CAMERA, lerp, SPRING_SNAPPY, springProgress } from '../physics.ts';
import { FONT_BODY, FONT_DISPLAY, type StudioPalette } from '../theme.ts';

export interface MapStop {
  x: number;
  y: number;
  zoom: number;
  atMs: number;
  label?: string;
}

export interface LegendItem {
  label: string;
  color: string;
}

interface AtlasMapProps {
  mediaSrc: string;
  mediaKind: 'image' | 'video';
  mediaInMs?: number;
  aspectRatio?: number;
  tour?: MapStop[];
  trace?: boolean;
  legendItems?: LegendItem[];
  palette: StudioPalette;
}

/**
 * Multi-stop Atlas map camera rig with smooth spring/bezier transitions,
 * animated glowing vector routes (@remotion/paths), and floating RTL callout pins.
 */
export const AtlasMap: React.FC<AtlasMapProps> = ({
  mediaSrc,
  mediaKind,
  mediaInMs = 0,
  aspectRatio = 16 / 10,
  tour,
  trace = false,
  legendItems,
  palette,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const elapsedMs = (frame / fps) * 1000;

  let z = 1;
  let tx = 0;
  let ty = 0;
  let activeStopIndex = 0;
  let segmentT = 0;
  let activeStop: MapStop | undefined;

  if (tour && tour.length > 0) {
    let idx = 0;
    for (let i = 0; i < tour.length; i++) {
      if (tour[i].atMs <= elapsedMs) idx = i;
    }
    activeStopIndex = idx;
    const a = tour[idx];
    const b = tour[idx + 1] ?? a;
    activeStop = a;
    const rawT = a === b ? 0 : clamp01((elapsedMs - a.atMs) / Math.max(1, b.atMs - a.atMs));
    segmentT = EASE_CAMERA(rawT);

    z = lerp(a.zoom, b.zoom, segmentT);
    const fx = lerp(a.x, b.x, segmentT);
    const fy = lerp(a.y, b.y, segmentT);
    const maxOffset = 50 * (z - 1);
    tx = Math.max(-maxOffset, Math.min(maxOffset, (0.5 - fx) * 100 * z));
    ty = Math.max(-maxOffset, Math.min(maxOffset, (0.5 - fy) * 100 * z));
  }

  const resolvedSrc = mediaSrc.startsWith('http') || mediaSrc.startsWith('data:') ? mediaSrc : staticFile(mediaSrc);

  // A repeated stop marks a hold. Keep the pin mounted without replaying its entrance.
  let first = activeStopIndex;
  while (tour && first > 0 && tour[first-1].x === activeStop?.x && tour[first-1].y === activeStop?.y
    && tour[first-1].label === activeStop?.label) first--;
  const pinStartFrame = Math.round(((tour?.[first]?.atMs ?? 0) / 1000) * fps);
  const next = tour?.[activeStopIndex + 1];
  const moving = next && (next.x !== activeStop?.x || next.y !== activeStop?.y);
  const departure = moving ? clamp01(1 - segmentT * 4) : 1;
  const pinSpring = springProgress(frame, fps, pinStartFrame, SPRING_SNAPPY);
  const pinLeft = activeStop ? 50 + tx + (activeStop.x - 0.5) * 100 * z : 50;
  const pinTop = activeStop ? 50 + ty + (activeStop.y - 0.5) * 100 * z : 50;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: Math.round(16 * u) }}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: String(aspectRatio),
          borderRadius: Math.round(22 * u),
          overflow: 'hidden',
          backgroundColor: 'transparent',
          border: `1px solid ${palette.cardBorder}`,
          boxShadow: `0 ${Math.round(24 * u)}px ${Math.round(64 * u)}px rgba(0, 0, 0, 0.42)`,
          direction: 'ltr',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: '50% 50%',
            transform: `translate(${tx}%, ${ty}%) scale(${z})`,
          }}
        >
          {mediaKind === 'video' ? (
            <Video
              src={resolvedSrc}
              trimBefore={Math.round((mediaInMs / 1000) * fps)}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : (
            <Img
              src={resolvedSrc}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          )}

          {/* Animated SVG Route Trace */}
          {trace && tour && tour.length > 1 && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
              }}
            >
              {tour.slice(1).map((to, i) => {
                const from = tour[i];
                const d = `M ${from.x * 1000} ${from.y * 1000} L ${to.x * 1000} ${to.y * 1000}`;
                const segProgress = i < activeStopIndex ? 1 : i > activeStopIndex ? 0 : segmentT;
                if (segProgress <= 0.001 || (from.x === to.x && from.y === to.y)) return null;
                const evolved = evolvePath(segProgress, d);
                return (
                  <g key={i}>
                    <path
                      d={d}
                      fill="none"
                      stroke={palette.primary}
                      strokeWidth={12}
                      strokeLinecap="round"
                      opacity={0.35}
                      strokeDasharray={evolved.strokeDasharray}
                      strokeDashoffset={evolved.strokeDashoffset}
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={5}
                      strokeLinecap="round"
                      strokeDasharray={evolved.strokeDasharray}
                      strokeDashoffset={evolved.strokeDashoffset}
                    />
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Floating callout pin at active stop */}
        {activeStop?.label && (
          <div
            dir="rtl"
            style={{
              position: 'absolute',
              left: `${pinLeft}%`,
              top: `${pinTop}%`,
              transform: `translate(-50%, -100%) scale(${0.7 + 0.3 * pinSpring})`,
              transformOrigin: '50% 100%',
              opacity: Math.min(1, pinSpring * 2) * departure,
              padding: `${Math.round(7 * u)}px ${Math.round(18 * u)}px`,
              borderRadius: Math.round(12 * u),
              backgroundColor: 'rgba(10, 14, 30, 0.92)',
              color: '#ffffff',
              border: `1.5px solid ${palette.primary}`,
              fontFamily: FONT_DISPLAY,
              fontSize: Math.round(28 * u),
              fontWeight: 750,
              whiteSpace: 'nowrap',
              boxShadow: `0 ${Math.round(10 * u)}px ${Math.round(28 * u)}px rgba(0,0,0,0.45)`,
              zIndex: 8,
            }}
          >
            {activeStop.label}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '100%',
                transform: 'translate(-50%, -50%)',
                width: Math.round(11 * u),
                height: Math.round(11 * u),
                borderRadius: '50%',
                backgroundColor: palette.accent,
                boxShadow: `0 0 0 ${Math.round(4 * u)}px rgba(10,14,30,0.85)`,
              }}
            />
          </div>
        )}
      </div>

      {/* Color-coded legend */}
      {legendItems && legendItems.length > 0 && (
        <div
          dir="rtl"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: `${Math.round(10 * u)}px ${Math.round(26 * u)}px`,
            fontFamily: FONT_BODY,
            fontSize: Math.round(22 * u),
            color: palette.foreground,
          }}
        >
          {legendItems.map((item, idx) => (
            <span
              key={`${item.label}-${idx}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(8 * u) }}
            >
              <i
                style={{
                  display: 'inline-block',
                  width: Math.round(13 * u),
                  height: Math.round(13 * u),
                  borderRadius: '50%',
                  backgroundColor: item.color,
                  boxShadow: `0 0 8px ${item.color}66`,
                }}
              />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
