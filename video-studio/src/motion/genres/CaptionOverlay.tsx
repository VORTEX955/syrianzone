import type React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { SPRING_SNAPPY, springProgress } from '../physics.ts';
import { FONT_BODY, type StudioPalette } from '../theme.ts';
import type { Cue } from '../../schema.ts';

interface CaptionOverlayProps {
  captions: Cue[];
  safeArea: [number, number, number, number];
  palette: StudioPalette;
  language?: 'ar' | 'en';
}

/**
 * Arabic & multilingual timed caption overlay respecting platform safe areas.
 * Highlights spoken words smoothly as whole words (never splitting Arabic ligatures).
 */
export const CaptionOverlay: React.FC<CaptionOverlayProps> = ({
  captions,
  safeArea,
  palette,
  language = 'ar',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const nowMs = (frame / fps) * 1000;

  const active = captions.find((cue) => nowMs >= cue.startMs && nowMs < cue.endMs);
  if (!active) return null;

  const enterFrame = Math.round((active.startMs / 1000) * fps);
  const pop = springProgress(frame, fps, enterFrame, SPRING_SNAPPY);
  const isPortrait = height > width;
  const fontSize = Math.round((isPortrait ? 40 : 32) * u);

  return (
    <div
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      style={{
        position: 'absolute',
        bottom: `${safeArea[2]}%`,
        left: `${safeArea[3]}%`,
        right: `${safeArea[1]}%`,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 40,
      }}
    >
      <div
        style={{
          maxWidth: '92%',
          padding: `${Math.round(10 * u)}px ${Math.round(24 * u)}px`,
          borderRadius: Math.round(16 * u),
          backgroundColor: 'rgba(8, 12, 26, 0.88)',
          border: `1px solid ${palette.cardBorder}`,
          boxShadow: `0 ${Math.round(12 * u)}px ${Math.round(32 * u)}px rgba(0, 0, 0, 0.45)`,
          backdropFilter: 'blur(12px)',
          fontFamily: FONT_BODY,
          fontSize,
          fontWeight: 600,
          lineHeight: 1.4,
          color: '#f8fafc',
          textAlign: 'center',
          opacity: Math.min(1, pop * 2),
          transform: `translateY(${(1 - pop) * 10 * u}px) scale(${0.96 + 0.04 * pop})`,
        }}
      >
        {active.words && active.words.length > 0 ? (
          <span
            style={{
              display: 'inline-flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              columnGap: '0.24em',
            }}
          >
            {active.words.map((word, idx) => {
              const spoken = nowMs >= word.startMs && nowMs < word.endMs;
              return (
                <span
                  key={`${word.text}-${idx}`}
                  style={{
                    display: 'inline-block',
                    paddingInline: spoken ? '0.18em' : 0,
                    borderRadius: Math.round(8 * u),
                    backgroundColor: spoken ? palette.primary : 'transparent',
                    color: spoken ? '#ffffff' : '#e2e8f0',
                    fontWeight: spoken ? 700 : 600,
                    transform: spoken ? 'scale(1.06)' : 'scale(1)',
                  }}
                >
                  {word.text}
                </span>
              );
            })}
          </span>
        ) : (
          active.text
        )}
      </div>
    </div>
  );
};
