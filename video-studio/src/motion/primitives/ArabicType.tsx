import type React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { arrive, EASE_ARRIVE, EASE_LEAVE, SPRING_PREMIUM, springProgress } from '../physics.ts';
import { FONT_DISPLAY, type StudioPalette } from '../theme.ts';

export type ArabicRevealVariant =
  | 'blur-word'
  | 'weight-morph'
  | 'mask-rise'
  | 'ink-highlight'
  | 'slot-roll';

interface ArabicTypeProps {
  text?: string;
  lines?: string[];
  variant?: ArabicRevealVariant;
  highlightWord?: string;
  slotWords?: string[];
  startFrame?: number;
  staggerFrames?: number;
  fontSize: number;
  palette: StudioPalette;
  align?: 'center' | 'start' | 'end';
  maxWidth?: number | string;
  lineHeight?: number;
  exitStartFrame?: number;
  style?: React.CSSProperties;
}

/**
 * Arabic kinetic typography engineered to NEVER break joined Arabic ligatures.
 * Always splits by whole words or lines — never by individual glyphs.
 */
export const ArabicType: React.FC<ArabicTypeProps> = ({
  text,
  lines,
  variant = 'blur-word',
  highlightWord,
  slotWords,
  startFrame = 0,
  staggerFrames = 4,
  fontSize,
  palette,
  align = 'center',
  maxWidth = '100%',
  lineHeight = 1.14,
  exitStartFrame,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const exitProgress =
    exitStartFrame !== undefined
      ? interpolate(frame, [exitStartFrame, exitStartFrame + Math.round(fps * 0.22)], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: EASE_LEAVE,
        })
      : 0;

  const exitOpacity = 1 - exitProgress;
  const exitBlur = exitProgress * 10;

  if (variant === 'slot-roll' && slotWords && slotWords.length > 0) {
    const stepFrames = Math.max(8, Math.round(fps * 0.42));
    const localFrame = Math.max(0, frame - startFrame);
    const activeIdx = Math.min(slotWords.length - 1, Math.floor(localFrame / stepFrames));
    const slotT = springProgress(localFrame % stepFrames, fps, 0, SPRING_PREMIUM);
    const itemHeight = Math.round(fontSize * 1.58);

    return (
      <div
        dir="rtl"
        style={{
          display: 'inline-flex',
          alignItems: 'flex-start',
          justifyContent: align === 'center' ? 'center' : align === 'end' ? 'flex-end' : 'flex-start',
          height: itemHeight,
          overflow: 'hidden',
          position: 'relative',
          fontFamily: FONT_DISPLAY,
          fontSize,
          fontWeight: 800,
          lineHeight: 1.25,
          color: palette.primary,
          opacity: exitOpacity,
          filter: exitBlur > 0.1 ? `blur(${exitBlur}px)` : undefined,
          ...style,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            translate: `0px ${-(activeIdx - (1 - slotT)) * itemHeight}px`,
          }}
        >
          {slotWords.map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              style={{
                height: itemHeight,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              {word}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const resolvedLines = lines && lines.length > 0 ? lines : (text ?? '').split('\n');

  let globalWordIdx = 0;

  return (
    <div
      dir="rtl"
      style={{
        fontFamily: FONT_DISPLAY,
        fontSize,
        fontWeight: 760,
        lineHeight,
        color: palette.foreground,
        textAlign: align,
        maxWidth,
        wordSpacing: '0.06em',
        opacity: exitOpacity,
        filter: exitBlur > 0.1 ? `blur(${exitBlur}px)` : undefined,
        ...style,
      }}
    >
      {resolvedLines.map((line, lineIdx) => {
        if (variant === 'mask-rise') {
          const lineStart = startFrame + lineIdx * Math.max(5, staggerFrames + 2);
          const p = arrive(frame, lineStart, Math.round(fps * 0.42), EASE_ARRIVE);
          const isHighlightedLine = highlightWord && line.includes(highlightWord);
          return (
            <div
              key={`${line}-${lineIdx}`}
              style={{
                // Short line heights must still leave room for Arabic dots and diacritics.
                overflow: 'clip',
                overflowClipMargin: '0.18em',
                paddingBlock: '0.08em',
              }}
            >
              <div
                style={{
                  translate: `0px ${(1 - p) * 108}%`,
                  opacity: interpolate(p, [0, 0.25, 1], [0, 1, 1]),
                  color: isHighlightedLine ? palette.primary : undefined,
                }}
              >
                {line}
              </div>
            </div>
          );
        }

        const isFullLineHighlight =
          variant === 'ink-highlight' &&
          Boolean(highlightWord && line.trim() === highlightWord.trim());
        if (isFullLineHighlight) {
          const lineStart = startFrame + globalWordIdx * staggerFrames;
          globalWordIdx += line.trim().split(/\s+/).filter(Boolean).length;
          const wordP = springProgress(frame, fps, lineStart, SPRING_PREMIUM);
          const pillP = arrive(frame, lineStart + Math.round(fps * 0.1), Math.round(fps * 0.34), EASE_ARRIVE);
          return (
            <div
              key={`${line}-${lineIdx}`}
              style={{
                display: 'flex',
                justifyContent:
                  align === 'center' ? 'center' : align === 'end' ? 'flex-end' : 'flex-start',
                marginBlockStart: '0.08em',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  position: 'relative',
                  paddingInline: '0.28em',
                  paddingBlock: '0.04em',
                  opacity: interpolate(wordP, [0, 0.3, 1], [0, 1, 1]),
                  scale: String(0.92 + 0.08 * wordP),
                  color: palette.background,
                  zIndex: 1,
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '0.18em',
                    backgroundColor: palette.primary,
                    transformOrigin: 'right center',
                    scale: `${pillP} 1`,
                    zIndex: -1,
                  }}
                />
                {line.trim()}
              </span>
            </div>
          );
        }

        const words = line.trim().split(/\s+/).filter(Boolean);
        const highlightTokens = highlightWord ? highlightWord.trim().split(/\s+/) : [];
        return (
          <div
            key={`${line}-${lineIdx}`}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent:
                align === 'center' ? 'center' : align === 'end' ? 'flex-end' : 'flex-start',
              columnGap: '0.26em',
              rowGap: '0.06em',
              marginBlockEnd: lineIdx < resolvedLines.length - 1 ? '0.1em' : 0,
            }}
          >
            {words.map((word) => {
              const idx = globalWordIdx++;
              const wordStart = startFrame + idx * staggerFrames;
              const isHighlight = Boolean(
                highlightWord &&
                  (word.includes(highlightWord) || highlightTokens.includes(word)),
              );

              if (variant === 'weight-morph') {
                const p = arrive(frame, wordStart, Math.round(fps * 0.36), EASE_ARRIVE);
                const weight = Math.round(320 + p * 480);
                const blur = (1 - p) * 5;
                return (
                  <span
                    key={`${word}-${idx}`}
                    style={{
                      display: 'inline-block',
                      opacity: interpolate(p, [0, 0.35, 1], [0, 0.9, 1]),
                      fontVariationSettings: `"wght" ${weight}`,
                      fontWeight: weight,
                      filter: blur > 0.15 ? `blur(${blur}px)` : undefined,
                      color: isHighlight ? palette.primary : undefined,
                    }}
                  >
                    {word}
                  </span>
                );
              }

              if (variant === 'ink-highlight' && isHighlight) {
                const wordP = springProgress(frame, fps, wordStart, SPRING_PREMIUM);
                const pillP = arrive(frame, wordStart + Math.round(fps * 0.12), Math.round(fps * 0.32), EASE_ARRIVE);
                return (
                  <span
                    key={`${word}-${idx}`}
                    style={{
                      display: 'inline-block',
                      position: 'relative',
                      paddingInline: '0.24em',
                      paddingBlock: '0.02em',
                      opacity: interpolate(wordP, [0, 0.3, 1], [0, 1, 1]),
                      scale: String(0.92 + 0.08 * wordP),
                      color: palette.background,
                      zIndex: 1,
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        inset: 0,
                        borderRadius: '0.18em',
                        backgroundColor: palette.primary,
                        transformOrigin: 'right center',
                        scale: `${pillP} 1`,
                        zIndex: -1,
                      }}
                    />
                    {word}
                  </span>
                );
              }

              // Default: crisp Prompt-Motion `blur-word` reveal
              const p = arrive(frame, wordStart, Math.round(fps * 0.26), EASE_ARRIVE);
              const blur = (1 - p) * 10;
              return (
                <span
                  key={`${word}-${idx}`}
                  style={{
                    display: 'inline-block',
                    opacity: p,
                    translate: `0px ${(1 - p) * 10}px`,
                    filter: blur > 0.15 ? `blur(${blur}px)` : undefined,
                    color: isHighlight ? palette.primary : undefined,
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
