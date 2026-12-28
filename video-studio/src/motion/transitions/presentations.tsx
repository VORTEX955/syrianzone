import type React from 'react';
import { AbsoluteFill, interpolate } from 'remotion';
import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions';
import { EASE_ARRIVE, EASE_LEAVE } from '../physics.ts';

type WhipProps = { direction: 'left' | 'right' | 'up' | 'down' };
type ZoomThroughProps = { scaleFrom?: number; blurPx?: number };
type IrisProps = { x?: number; y?: number };
type BlurSwapProps = { maxBlur?: number };

const WhipComponent: React.FC<TransitionPresentationComponentProps<WhipProps>> = ({
  children,
  presentationDirection,
  presentationProgress,
  passedProps: { direction },
}) => {
  const isEntering = presentationDirection === 'entering';
  const axis = direction === 'left' || direction === 'right' ? 'X' : 'Y';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;

  const progress = isEntering
    ? EASE_ARRIVE(presentationProgress)
    : EASE_LEAVE(presentationProgress);

  const offset = isEntering ? (1 - progress) * -sign * 105 : progress * sign * 105;
  const speedBlur = Math.sin(presentationProgress * Math.PI) * 18;

  return (
    <AbsoluteFill
      style={{
        transform: `translate${axis}(${offset}%)`,
        filter: speedBlur > 0.3 ? `blur(${speedBlur.toFixed(1)}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const whipPan = (props: WhipProps = { direction: 'left' }): TransitionPresentation<WhipProps> => ({
  component: WhipComponent,
  props,
});

const ZoomThroughComponent: React.FC<TransitionPresentationComponentProps<ZoomThroughProps>> = ({
  children,
  presentationDirection,
  presentationProgress,
  passedProps: { scaleFrom = 1.24, blurPx = 14 },
}) => {
  const isEntering = presentationDirection === 'entering';
  const scale = isEntering
    ? interpolate(EASE_ARRIVE(presentationProgress), [0, 1], [0.88, 1])
    : interpolate(EASE_LEAVE(presentationProgress), [0, 1], [1, scaleFrom]);
  const opacity = isEntering
    ? interpolate(presentationProgress, [0, 0.45, 1], [0, 1, 1])
    : interpolate(presentationProgress, [0, 0.65, 1], [1, 0.3, 0]);
  const blur = isEntering
    ? interpolate(EASE_ARRIVE(presentationProgress), [0, 1], [blurPx, 0])
    : interpolate(EASE_LEAVE(presentationProgress), [0, 1], [0, blurPx]);

  return (
    <AbsoluteFill
      style={{
        transform: `scale(${scale})`,
        opacity,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const zoomThrough = (props: ZoomThroughProps = {}): TransitionPresentation<ZoomThroughProps> => ({
  component: ZoomThroughComponent,
  props,
});

const IrisComponent: React.FC<TransitionPresentationComponentProps<IrisProps>> = ({
  children,
  presentationDirection,
  presentationProgress,
  passedProps: { x = 50, y = 50 },
}) => {
  const isEntering = presentationDirection === 'entering';
  if (!isEntering) {
    return <AbsoluteFill>{children}</AbsoluteFill>;
  }
  const radius = EASE_ARRIVE(presentationProgress) * 145;
  return (
    <AbsoluteFill
      style={{
        clipPath: `circle(${radius}% at ${x}% ${y}%)`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const irisReveal = (props: IrisProps = {}): TransitionPresentation<IrisProps> => ({
  component: IrisComponent,
  props,
});

const BlurSwapComponent: React.FC<TransitionPresentationComponentProps<BlurSwapProps>> = ({
  children,
  presentationDirection,
  presentationProgress,
  passedProps: { maxBlur = 16 },
}) => {
  const isEntering = presentationDirection === 'entering';
  const p = isEntering ? EASE_ARRIVE(presentationProgress) : EASE_LEAVE(presentationProgress);
  const blur = isEntering ? (1 - p) * maxBlur : p * maxBlur;
  const opacity = isEntering ? p : 1 - p;

  return (
    <AbsoluteFill
      style={{
        opacity,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const blurSwap = (props: BlurSwapProps = {}): TransitionPresentation<BlurSwapProps> => ({
  component: BlurSwapComponent,
  props,
});
