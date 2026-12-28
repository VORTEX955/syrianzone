import type React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { SPRING_PREMIUM, springProgress } from '../physics.ts';
import { FONT_BODY, FONT_DISPLAY, type StudioPalette } from '../theme.ts';

export interface DataPoint {
  label: string;
  value: number | null;
}

interface DataVizProps {
  data: DataPoint[];
  scaleMax: number;
  unit?: string;
  source?: string;
  palette: StudioPalette;
  language?: 'ar' | 'en';
  startFrame?: number;
}

const numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/**
 * Vox / editorial-grade spring-animated data comparison card with
 * rolling Western numerals, missing-value hatching, and explicit attribution.
 */
export const DataViz: React.FC<DataVizProps> = ({
  data,
  scaleMax,
  unit,
  source,
  palette,
  language = 'ar',
  startFrame = 4,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const isRtl = language === 'ar';

  const cardEnter = springProgress(frame, fps, 0, SPRING_PREMIUM);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      style={{
        width: '100%',
        padding: `${Math.round(30 * u)}px ${Math.round(34 * u)}px`,
        borderRadius: Math.round(24 * u),
        backgroundColor: palette.card,
        border: `1px solid ${palette.cardBorder}`,
        boxShadow: palette.isDark
          ? `0 ${Math.round(24 * u)}px ${Math.round(64 * u)}px rgba(0,0,0,0.45)`
          : `0 ${Math.round(20 * u)}px ${Math.round(52 * u)}px rgba(18,28,65,0.1)`,
        backdropFilter: 'blur(18px)',
        opacity: Math.min(1, cardEnter * 1.8),
        transform: `translateY(${(1 - cardEnter) * 28 * u}px) scale(${0.96 + 0.04 * cardEnter})`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(22 * u) }}>
        {data.map((row, i) => {
          const rowSpring = springProgress(frame, fps, startFrame + i * 5, SPRING_PREMIUM);
          const ratio = row.value === null ? 1 : Math.min(1, Math.max(0, row.value / scaleMax));
          const animatedValue = row.value === null ? null : row.value * rowSpring;
          const isMax =
            row.value !== null &&
            row.value === Math.max(...data.map((d) => d.value ?? -Infinity));

          return (
            <div
              key={`${row.label}-${i}`}
              style={{
                display: 'grid',
                gridTemplateColumns: `${Math.round(285 * u)}px 1fr ${Math.round(105 * u)}px`,
                alignItems: 'center',
                gap: Math.round(18 * u),
                opacity: Math.min(1, rowSpring * 2.2),
              }}
            >
              <span
                style={{
                  fontFamily: FONT_BODY,
                  fontSize: Math.round(24 * u),
                  fontWeight: isMax ? 700 : 500,
                  color: palette.foreground,
                  lineHeight: 1.3,
                }}
              >
                {row.label}
              </span>

              <div
                style={{
                  position: 'relative',
                  height: Math.round(22 * u),
                  borderRadius: Math.round(999 * u),
                  backgroundColor: palette.primarySoft,
                  overflow: 'hidden',
                }}
              >
                {row.value === null ? (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      backgroundImage: `repeating-linear-gradient(45deg, transparent 0 ${Math.round(8 * u)}px, ${palette.primarySoft} ${Math.round(8 * u)}px ${Math.round(14 * u)}px)`,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: `${ratio * 100}%`,
                      height: '100%',
                      borderRadius: Math.round(999 * u),
                      background: isMax
                        ? `linear-gradient(${isRtl ? '270deg' : '90deg'}, ${palette.primary}, ${palette.accent})`
                        : palette.primary,
                      transformOrigin: isRtl ? 'right center' : 'left center',
                      transform: `scaleX(${rowSpring})`,
                      boxShadow: isMax ? `0 0 ${Math.round(18 * u)}px ${palette.glow}` : undefined,
                    }}
                  />
                )}
              </div>

              <span
                dir="ltr"
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: Math.round(28 * u),
                  fontWeight: 800,
                  textAlign: isRtl ? 'left' : 'right',
                  color: row.value === null ? palette.muted : isMax ? palette.accent : palette.foreground,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {animatedValue === null
                  ? language === 'ar'
                    ? 'غير متاح'
                    : 'N/A'
                  : numberFmt.format(animatedValue)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Explicit scale & source metadata */}
      <div
        style={{
          marginTop: Math.round(26 * u),
          paddingTop: Math.round(16 * u),
          borderTop: `1px solid ${palette.cardBorder}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: Math.round(16 * u),
          fontFamily: FONT_BODY,
          fontSize: Math.round(20 * u),
          color: palette.muted,
        }}
      >
        <span>
          <bdi dir="ltr">0–{numberFmt.format(scaleMax)}</bdi>
          {unit ? ` · ${unit}` : ''}
        </span>
        {source && <span>{source}</span>}
      </div>
    </div>
  );
};
