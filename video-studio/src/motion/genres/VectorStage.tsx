import type React from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cancelRender, continueRender, delayRender, Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Lottie, type LottieAnimationData } from '@remotion/lottie';
import { ensureMadarFonts, FONT_DISPLAY, type StudioPalette } from '../theme.ts';
import type { VectorLayer } from '../../schema.ts';
import { carryVectorPose, vectorPose } from '../vector.ts';

const ICONS: Record<string, string> = {
  pin: 'M0 57 C-8 44 -40 10 -40 -14 A40 40 0 1 1 40 -14 C40 10 8 44 0 57 Z M-13 -14 A13 13 0 1 0 13 -14 A13 13 0 1 0 -13 -14',
  message: 'M-56 -38 H56 V38 H-56 Z M-54 -35 L0 7 L54 -35',
  search: 'M-51 -12 A39 39 0 1 0 27 -12 A39 39 0 1 0 -51 -12 M16 16 L54 54',
  check: 'M-42 0 L-12 30 L45 -32',
  orbit: 'M-50 0 A50 50 0 1 0 50 0 A50 50 0 1 0 -50 0 Z',
  document: 'M-38 -52 H15 L38 -29 V52 H-38 Z M15 -52 V-29 H38 M-18 -6 H18 M-18 15 H10',
  arrow: 'M52 0 H-52 M-18 -34 L-52 0 L-18 34',
  spark: 'M0 -52 C6 -16 16 -6 52 0 C16 6 6 16 0 52 C-6 16 -16 6 -52 0 C-16 -6 -6 -16 0 -52 Z',
};

function resolveColor(token: string, palette: StudioPalette): string {
  switch (token) {
    case 'background':
      return palette.background;
    case 'primary':
      return palette.primary;
    case 'card':
      return palette.card;
    case 'accent':
      return palette.accent;
    case 'muted-foreground':
      return palette.muted;
    default:
      return palette.foreground;
  }
}

export interface VectorStageProps {
  artwork: VectorLayer[];
  palette: StudioPalette;
  sceneKey: string;
  images?: Record<string, string>;
  previous?: { artwork: VectorLayer[]; atMs: number };
}

/**
 * Upgraded 2D Vector & Illustration stage supporting spring easing,
 * SVG glow/frost/foil/ink finishes, stroke drawing, and blur keyframes.
 */
export const VectorStage: React.FC<VectorStageProps> = ({ artwork, palette, sceneKey, images, previous }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsedMs = (frame / fps) * 1000;
  const svg = useRef<SVGSVGElement>(null);

  // Measure actual shaped text after fonts load, including interpolated poses.
  useLayoutEffect(() => {
    const root = svg.current;
    if (!root || !root.querySelector('[data-guard="overlay"]')) return;
    const handle = delayRender('Checking overlay clearance');
    let active = true;
    ensureMadarFonts().then(() => {
      if (!active) return;
      const visible = (kind: string) => [...root.querySelectorAll('[data-guard="' + kind + '"]')]
        .filter(el => Number(el.getAttribute('opacity')) > 0)
        .map(el => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0 && box.height > 0);
      const copy = visible('copy');
      for (const { box: overlay } of visible('overlay')) {
        for (const { el, box } of copy) {
          if (overlay.left < box.right && box.left < overlay.right && overlay.top < box.bottom && box.top < overlay.bottom)
            throw new Error(`Overlay covers "${el.textContent}" in ${sceneKey} at frame ${frame}`);
        }
      }
      active = false;
      continueRender(handle);
    }).catch(error => { if (active) cancelRender(error); });
    return () => {
      if (active) continueRender(handle);
      active = false;
    };
  }, [frame, artwork, sceneKey]);

  return (
    <svg ref={svg}
      viewBox="0 0 1000 1000"
      width="100%"
      height="100%"
      style={{ overflow: 'visible', maxWidth: '100%', maxHeight: '100%' }}
    >
      <defs>
        <linearGradient id={`${sceneKey}-frost`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.primary} stopOpacity="0.34" />
          <stop offset="100%" stopColor={palette.card} stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={`${sceneKey}-foil`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor={palette.foreground} />
          <stop offset="100%" stopColor={palette.primary} />
        </linearGradient>
        <linearGradient id={`${sceneKey}-ink`} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor={palette.accent} stopOpacity="0.75" />
          <stop offset="100%" stopColor={palette.backgroundAlt} />
        </linearGradient>
        <linearGradient id={`${sceneKey}-neon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.accent} />
          <stop offset="100%" stopColor={palette.primary} />
        </linearGradient>
        <filter id={`${sceneKey}-glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {artwork.map((layer, index) => {
        const sampled = vectorPose(layer, elapsedMs, fps);
        if (!sampled) return null;
        const source = layer.carryMs && elapsedMs < layer.carryMs
          ? previous?.artwork.find(candidate => candidate.id === layer.id) : undefined;
        const start = source && previous ? vectorPose(source, previous.atMs, fps) : undefined;
        const { x, y, scale, rotate, opacity, draw, blur, path, reveal } = start && layer.carryMs
          ? carryVectorPose(start, sampled, elapsedMs, layer.carryMs) : sampled;

        const color = resolveColor(layer.color, palette);
        const mask = layer.mask;
        const horizontal = mask?.from === 'left' || mask?.from === 'right';
        const clipId = `${sceneKey}-reveal-${index}`;
        const image = layer.image;
        const filterAttr = layer.glow
          ? `url(#${sceneKey}-glow)`
          : blur > 0.1
            ? `blur(${blur.toFixed(1)}px)`
            : undefined;

        return (
          <g
            key={layer.id ?? index}
            data-guard={layer.guard ?? ''}
            transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
            opacity={opacity}
            style={filterAttr ? { filter: filterAttr } : undefined}
          >
            {mask && (
              <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                <rect
                  x={mask.x + (mask.from === 'right' ? mask.width * (1 - reveal) : 0)}
                  y={mask.y + (mask.from === 'bottom' ? mask.height * (1 - reveal) : 0)}
                  width={mask.width * (horizontal ? reveal : 1)}
                  height={mask.height * (horizontal ? 1 : reveal)}
                />
              </clipPath>
            )}
            <g clipPath={mask ? `url(#${clipId})` : undefined}>
              {image ? (
                <foreignObject x={-image.width / 2} y={-image.height / 2} width={image.width} height={image.height}>
                  <Img src={images?.[image.asset] ?? ''} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </foreignObject>
              ) : layer.label ? (
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily={FONT_DISPLAY}
                  fontWeight={750}
                  fontSize={layer.fontSize}
                  fill={color}
                  direction="rtl"
                >
                  {layer.label}
                </text>
              ) : (
                <path
                  d={layer.icon ? ICONS[layer.icon] : path}
                  fill={layer.finish ? `url(#${sceneKey}-${layer.finish})` : layer.fill ? color : 'none'}
                  fillRule="evenodd"
                  stroke={color}
                  strokeWidth={layer.weight}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1 - draw}
                />
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
};

interface LottieAssetProps {
  src: string;
  loop?: boolean;
  playbackRate?: number;
  style?: React.CSSProperties;
}

/**
 * Deterministic Lottie runtime component synced to Remotion's frame clock.
 */
export const LottieAsset: React.FC<LottieAssetProps> = ({
  src,
  loop = false,
  playbackRate = 1,
  style,
}) => {
  const [data, setData] = useState<LottieAnimationData | null>(null);

  useEffect(() => {
    const handle = delayRender(`Loading Lottie ${src}`);
    const url = src.startsWith('http') ? src : staticFile(src);
    fetch(url)
      .then((res) => res.json())
      .then((jsonData) => {
        setData(jsonData as LottieAnimationData);
        continueRender(handle);
      })
      .catch(() => {
        continueRender(handle);
      });
  }, [src]);

  if (!data) return null;
  return <Lottie animationData={data} loop={loop} playbackRate={playbackRate} style={style} />;
};
