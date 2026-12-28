import type React from 'react';
import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Video } from '@remotion/media';
import { evolvePath } from '@remotion/paths';
import { arrive, clamp01, EASE_ARRIVE, EASE_CAMERA } from '../physics.ts';
import { FONT_MONO, type StudioPalette } from '../theme.ts';
import { SafariWindow } from '../devices/SafariWindow.tsx';
import { AppleDeviceFrame } from '../devices/AppleDeviceFrame.tsx';
import { AppleCursor, type CursorWaypoint } from '../devices/AppleCursor.tsx';
import type { Interaction } from '../../schema.ts';
import { interactionsInWindow } from '../../interaction.ts';

interface ProductStageProps {
  mediaSrc: string;
  mediaKind: 'image' | 'video';
  mediaInMs?: number;
  aspectRatio?: number;
  frameStyle?: 'safari' | 'laptop' | 'phone' | 'floating' | 'frameless';
  url?: string;
  treatment?: 'spotlight';
  focus?: { x: number; y: number; zoom: number; atMs: number };
  events?: Interaction[];
  palette: StudioPalette;
  containerWidth?: number;
  containerHeight?: number;
}

const SPOTLIGHT_PATH = 'M 206 17 C 149 -2 9 9 9 47 C 9 85 221 91 231 41 C 235 13 121 14 115 16';

/**
 * Apple / Screen-Studio product showcase stage.
 * Automatically frames desktop captures in an authentic macOS Safari window (or MacBook Pro)
 * and mobile captures in an authentic iPhone 16 Pro frame, with smooth macOS Apple cursor tracking.
 */
export const ProductStage: React.FC<ProductStageProps> = ({
  mediaSrc,
  mediaKind,
  mediaInMs = 0,
  aspectRatio = 16 / 10,
  frameStyle = 'safari',
  url = 'syrian.zone',
  treatment,
  focus,
  events = [],
  palette,
  containerWidth = 1080,
  containerHeight = 680,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const elapsedMs = (frame / fps) * 1000;
  const remainingMs = ((durationInFrames - frame) / fps) * 1000;

  let zoom = 1;
  let tx = 0;
  let ty = 0;
  let markerProgress = 0;

  if (focus) {
    const focusStartFrame = Math.round((focus.atMs / 1000) * fps);
    const lockIn = arrive(frame, focusStartFrame, Math.round(fps * 0.55), EASE_CAMERA);
    const lockOut = treatment === 'spotlight' ? 1 : clamp01(remainingMs / 360);
    const k = Math.min(lockIn, lockOut);
    zoom = 1 + (focus.zoom - 1) * k;

    const maxPan = 50 * (zoom - 1);
    tx = Math.max(-maxPan, Math.min(maxPan, (0.5 - focus.x) * 100 * zoom)) * k;
    ty = Math.max(-maxPan, Math.min(maxPan, (0.5 - focus.y) * 100 * zoom)) * k;

    if (treatment === 'spotlight') {
      markerProgress = arrive(
        frame,
        focusStartFrame + Math.round(fps * 0.4),
        Math.round(fps * 0.4),
        EASE_ARRIVE,
      );
    }
  }

  // Convert Playwright interaction events into smooth AppleCursor waypoints
  const visibleEvents = interactionsInWindow(events, mediaInMs, durationInFrames * 1000 / fps);
  const cursorWaypoints: CursorWaypoint[] = visibleEvents
    .filter((e) => e.type === 'move' || e.type === 'click' || e.type === 'touch')
    .map((e) => ({
      frame: Math.round((e.atMs / 1000) * fps),
      x: e.x,
      y: e.y,
      click: e.type === 'click' || e.type === 'touch',
      hand: e.hand ?? e.type === 'click',
    }));

  const activeKey = visibleEvents.findLast((e) => e.type === 'key' && e.key && e.atMs <= elapsedMs && elapsedMs - e.atMs < 1100);

  const resolvedSrc = mediaSrc.startsWith('http') || mediaSrc.startsWith('data:') ? mediaSrc : staticFile(mediaSrc);
  const evolvedMarker = markerProgress > 0.01 ? evolvePath(markerProgress, SPOTLIGHT_PATH) : null;

  const viewportContent = (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', direction: 'ltr', containerType: 'size' }}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `max(100cqw, calc(100cqh * ${aspectRatio}))`,
          height: `max(100cqh, calc(100cqw / ${aspectRatio}))`,
          translate: '-50% -50%',
          transformOrigin: '50% 50%',
          transform: `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) scale(${zoom.toFixed(4)})`,
        }}
      >
        {mediaKind === 'video' ? (
          <Video
            src={resolvedSrc}
            trimBefore={Math.round((mediaInMs / 1000) * fps)}
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <Img src={resolvedSrc} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}

        {cursorWaypoints.length > 0 && (
          <AppleCursor waypoints={cursorWaypoints} size={Math.round(32 * u)} accentColor={palette.primary} />
        )}

        {evolvedMarker && focus && (
          <svg
            viewBox="0 0 240 88"
            style={{
              position: 'absolute',
              width: '44%',
              left: `${focus.x * 100}%`,
              top: `${focus.y * 100}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
              zIndex: 15,
            }}
          >
            <path
              d={SPOTLIGHT_PATH}
              fill="none"
              stroke={palette.primary}
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={evolvedMarker.strokeDasharray}
              strokeDashoffset={evolvedMarker.strokeDashoffset}
            />
          </svg>
        )}
      </div>

      {activeKey?.key && (
        <kbd
          dir="ltr"
          style={{
            position: 'absolute',
            right: '4%',
            bottom: '5%',
            padding: `${Math.round(6 * u)}px ${Math.round(14 * u)}px`,
            borderRadius: Math.round(10 * u),
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            color: '#ffffff',
            border: '1px solid rgba(255,255,255,0.18)',
            fontFamily: FONT_MONO,
            fontSize: Math.round(22 * u),
            fontWeight: 600,
            zIndex: 20,
          }}
        >
          {activeKey.key}
        </kbd>
      )}
    </div>
  );

  const isPhone = frameStyle === 'phone' || aspectRatio < 0.72;
  if (isPhone) {
    const phoneW = Math.min(containerWidth, Math.round(containerHeight / 2.08));
    return (
      <AppleDeviceFrame device="iphone-pro" finish="titanium" width={phoneW}>
        {viewportContent}
      </AppleDeviceFrame>
    );
  }

  if (frameStyle === 'laptop') {
    return (
      <AppleDeviceFrame device="macbook-pro" finish="space-black" width={containerWidth}>
        {viewportContent}
      </AppleDeviceFrame>
    );
  }

  // Default desktop app/tutorial framing: Authentic macOS Safari Window
  const winW = containerWidth;
  const winH = Math.min(containerHeight, Math.round(winW / Math.max(1.2, aspectRatio)) + 52);

  return (
    <SafariWindow
      url={url}
      appearance={palette.isDark ? 'dark' : 'light'}
      width={winW}
      height={winH}
      accentColor={palette.primary}
    >
      {viewportContent}
    </SafariWindow>
  );
};
