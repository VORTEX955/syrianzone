import type React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { studioSounds } from '../../sfx.ts';
import { MadarLogoMotion } from '../brand/MadarLogoMotion.tsx';
import { MotionSfx } from '../primitives/MotionSfx.tsx';
import { arrive, EASE_ARRIVE, SPRING_PREMIUM, springProgress } from '../physics.ts';
import { FONT_MONO, useMadarFonts } from '../theme.ts';

export type MadarBrandOpenerProps = {
  /** 'light' = clean gallery off-white (#F6F7FA); 'dark' = pure obsidian (#0B0D18) */
  appearance?: 'light' | 'dark';
  /** 'intro' = luxurious reveal; 'outro' = exact mirror-reverse closing */
  mode?: 'intro' | 'outro';
  /** Render with a true transparent alpha background (for ProRes 4444 / WebM VP9 overlays) */
  transparent?: boolean;
  /** Play layered studio SFX cues synced to emblem nodes, silk glide, and settle */
  withSfx?: boolean;
  /** Optional subtle URL on outro */
  url?: string;
  /** Hold duration before reverse outro begins (in seconds) */
  outroHoldSec?: number;
  /**
   * When embedding `mode='outro'` as the final beat inside a multi-scene video,
   * set `smoothEnter={true}` so the lockup arrives with a crisp spring settle instead of popping in static.
   */
  smoothEnter?: boolean;
};

/**
 * Official Approved Al-Madar Brand Intro & Outro.
 * - Supports solid light/dark OR true transparent alpha channel (`transparent: true`).
 * - Synced studio Foley SFX for every mechanical/orbital beat.
 * - Outro is the exact clean mirror-reverse of the Intro.
 */
export const MadarBrandOpener: React.FC<MadarBrandOpenerProps> = ({
  appearance = 'light',
  mode = 'intro',
  transparent = false,
  withSfx = true,
  url = 'syrian.zone',
  outroHoldSec = 1.0,
  smoothEnter = false,
}) => {
  useMadarFonts();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const isDark = appearance === 'dark';

  const bg = transparent ? 'transparent' : isDark ? '#0B0D18' : '#F6F7FA';
  const urlColor = isDark ? 'rgba(147, 160, 255, 0.88)' : 'rgba(52, 66, 163, 0.88)';
  const startF = Math.round(fps * 0.12);
  const holdFrames = Math.round(fps * outroHoldSec);

  // Optional smooth kinetic settle when outro enters after a previous video scene
  const enterP =
    mode === 'outro' && smoothEnter ? springProgress(frame, fps, 0, SPRING_PREMIUM) : 1;
  const enterScale = interpolate(enterP, [0, 1], [0.9, 1]);
  const enterY = interpolate(enterP, [0, 1], [22 * u, 0]);
  const enterOpacity = interpolate(enterP, [0, 0.35, 1], [0, 1, 1]);

  // Subtle URL fades out smoothly right as the reverse outro begins
  const urlFadeOut =
    mode === 'outro'
      ? 1 - arrive(frame, startF + holdFrames, Math.round(fps * 0.42), EASE_ARRIVE)
      : 0;
  const urlOpacity = urlFadeOut * enterOpacity;

  const s = (f60: number) => Math.round((f60 * fps) / 60);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: Math.round(28 * u),
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: Math.round(28 * u),
          opacity: enterOpacity,
          transform: `translateY(${enterY.toFixed(1)}px) scale(${enterScale.toFixed(4)})`,
        }}
      >
        <MadarLogoMotion
          appearance={appearance}
          mode={mode}
          width={Math.round(460 * u)}
          startFrame={startF}
          outroHoldFrames={holdFrames}
        />

        {mode === 'outro' && url && (
          <div
            dir="ltr"
            style={{
              fontFamily: FONT_MONO,
              fontSize: Math.round(24 * u),
              fontWeight: 600,
              letterSpacing: '0.16em',
              color: urlColor,
              opacity: urlOpacity,
              transform: `translateY(${((1 - urlFadeOut) * -8 * u).toFixed(1)}px)`,
            }}
          >
            {url}
          </div>
        )}
      </div>

      {/* Layered Studio SFX — calibrated to exact overlapping orbital & curtain-reveal frames */}
      {withSfx && mode === 'intro' && (
        <>
          <MotionSfx sound={studioSounds.drift[0]} at={startF + s(8)} volume={0.34} />
          <MotionSfx sound={studioSounds.pop[0]} at={startF + s(19)} volume={0.28} />
          <MotionSfx sound={studioSounds.whoosh[0]} at={startF + s(30)} volume={0.38} />
          <MotionSfx sound={studioSounds.pop[1]} at={startF + s(34)} volume={0.3} />
          <MotionSfx sound={studioSounds.pop[2]} at={startF + s(49)} volume={0.34} />
          <MotionSfx sound={studioSounds.glass[0]} at={startF + s(96)} volume={0.32} />
        </>
      )}

      {withSfx && mode === 'outro' && (
        <>
          <MotionSfx sound={studioSounds.whoosh[1]} at={startF + holdFrames + s(10)} volume={0.38} />
          <MotionSfx sound={studioSounds.felt[0]} at={startF + holdFrames + s(58)} volume={0.32} />
          <MotionSfx sound={studioSounds.latch[0]} at={startF + holdFrames + s(82)} volume={0.3} />
        </>
      )}
    </AbsoluteFill>
  );
};
