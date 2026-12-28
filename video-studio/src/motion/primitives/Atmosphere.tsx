import type React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { organicDrift } from '../physics.ts';
import type { StudioPalette } from '../theme.ts';

export type ArtDirection = 'studio' | 'atlas' | 'paper' | 'glass' | 'obsidian' | 'aurora';

interface AtmosphereProps {
  palette: StudioPalette;
  artDirection?: ArtDirection;
  showOrbits?: boolean;
  showGrid?: boolean;
  grainOpacity?: number;
  seed?: string;
}

/**
 * Cinema-grade multi-layered stage background:
 * drifting volumetric-feel light fields + optional geometric grid/orbits + vignette + film grain.
 */
export const Atmosphere: React.FC<AtmosphereProps> = ({
  palette,
  artDirection = 'studio',
  showOrbits = false,
  showGrid = false,
  grainOpacity = 0.045,
  seed = 'stage',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;

  const orb1 = organicDrift(frame, fps, `${seed}-orb1`, 48 * u, 0.14);
  const orb2 = organicDrift(frame, fps, `${seed}-orb2`, 56 * u, 0.11);
  const orbitDeg = (frame / fps) * 4.2;

  const isLight = !palette.isDark || artDirection === 'paper';
  const gridColor = isLight ? 'rgba(30, 41, 82, 0.065)' : 'rgba(203, 213, 255, 0.055)';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.background,
        overflow: 'hidden',
      }}
    >
      {/* Base directional gradient */}
      <AbsoluteFill
        style={{
          background:
            artDirection === 'aurora'
              ? `radial-gradient(ellipse 85% 70% at 18% 20%, ${palette.glow}, transparent 60%), radial-gradient(ellipse 75% 65% at 84% 82%, ${palette.primarySoft}, transparent 62%), linear-gradient(155deg, ${palette.background} 0%, ${palette.backgroundAlt} 100%)`
              : artDirection === 'glass'
                ? `radial-gradient(ellipse 70% 60% at 88% 22%, ${palette.glow}, transparent 58%), radial-gradient(ellipse 65% 55% at 14% 86%, ${palette.primarySoft}, transparent 55%), ${palette.background}`
                : artDirection === 'atlas'
                  ? `radial-gradient(ellipse 80% 70% at 32% 48%, ${palette.primarySoft}, transparent 64%), ${palette.background}`
                  : artDirection === 'paper'
                    ? `radial-gradient(ellipse 90% 80% at 50% 42%, ${palette.primarySoft}, transparent 70%), ${palette.background}`
                    : `radial-gradient(ellipse 75% 65% at 24% 86%, ${palette.primarySoft}, transparent 62%), radial-gradient(ellipse 60% 50% at 82% 16%, ${palette.glow}, transparent 64%), ${palette.background}`,
        }}
      />

      {/* Drifting soft ambient light orbs */}
      <div
        style={{
          position: 'absolute',
          width: width * 0.62,
          height: width * 0.62,
          borderRadius: '50%',
          left: -width * 0.14,
          top: -height * 0.12,
          background: `radial-gradient(circle, ${palette.glow} 0%, transparent 68%)`,
          filter: `blur(${Math.round(52 * u)}px)`,
          opacity: isLight ? 0.55 : 0.72,
          translate: `${orb1.x}px ${orb1.y}px`,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: width * 0.54,
          height: width * 0.54,
          borderRadius: '50%',
          right: -width * 0.12,
          bottom: -height * 0.14,
          background: `radial-gradient(circle, ${palette.accent} 0%, transparent 70%)`,
          filter: `blur(${Math.round(74 * u)}px)`,
          opacity: isLight ? 0.16 : 0.22,
          translate: `${orb2.x}px ${orb2.y}px`,
          pointerEvents: 'none',
        }}
      />

      {/* Precision subtle grid for editorial / data / UI shots */}
      {(showGrid || artDirection === 'atlas' || artDirection === 'obsidian') && (
        <AbsoluteFill
          style={{
            backgroundImage: `linear-gradient(${gridColor} 1px, transparent 1px), linear-gradient(90deg, ${gridColor} 1px, transparent 1px)`,
            backgroundSize: `${Math.round(64 * u)}px ${Math.round(64 * u)}px`,
            maskImage: 'radial-gradient(ellipse 80% 75% at 50% 50%, black 20%, transparent 88%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 75% at 50% 50%, black 20%, transparent 88%)',
          }}
        />
      )}

      {/* Subtle Al-Madar orbital rings when requested */}
      {showOrbits && (
        <svg
          viewBox="-600 -600 1200 1200"
          style={{
            position: 'absolute',
            width: Math.max(width, height) * 1.15,
            height: Math.max(width, height) * 1.15,
            left: '50%',
            top: '50%',
            translate: '-50% -50%',
            opacity: isLight ? 0.16 : 0.24,
            pointerEvents: 'none',
          }}
        >
          {[220, 340, 470].map((r, i) => (
            <g key={r} transform={`rotate(${(i % 2 === 0 ? 1 : -1) * (orbitDeg + i * 42)})`}>
              <circle
                r={r}
                fill="none"
                stroke={palette.primary}
                strokeWidth={1.6}
                strokeDasharray={i === 1 ? '10 14' : undefined}
                opacity={0.7 - i * 0.14}
              />
              <circle cx={r} cy={0} r={5.5 - i * 0.8} fill={palette.primary} opacity={0.85} />
            </g>
          ))}
        </svg>
      )}

      {/* Soft cinematic vignette */}
      <AbsoluteFill
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 90% 85% at 50% 50%, transparent 62%, rgba(20, 24, 48, 0.08) 100%)'
            : 'radial-gradient(ellipse 86% 82% at 50% 50%, transparent 52%, rgba(3, 5, 14, 0.56) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Deterministic subtle film grain */}
      {grainOpacity > 0 && (
        <svg
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: grainOpacity,
            mixBlendMode: isLight ? 'multiply' : 'overlay',
            pointerEvents: 'none',
          }}
        >
          <filter id={`grain-${seed}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.78"
              numOctaves={2}
              seed={Math.floor(frame / 2) % 24}
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#grain-${seed})`} />
        </svg>
      )}
    </AbsoluteFill>
  );
};
