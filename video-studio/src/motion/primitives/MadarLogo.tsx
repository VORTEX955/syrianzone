import type React from 'react';
import { MadarLogoMotion } from '../brand/MadarLogoMotion.tsx';
import type { StudioPalette } from '../theme.ts';

interface MadarLogoProps {
  palette: StudioPalette;
  width?: number;
  startFrame?: number;
  mode?: 'intro' | 'outro' | 'static';
  outroHoldFrames?: number;
}

/**
 * Wrapper around the official MadarLogoMotion that automatically picks
 * the exact official dark or light logo palette to match the scene canvas.
 */
export const MadarLogo: React.FC<MadarLogoProps> = ({
  palette,
  width = 440,
  startFrame = 0,
  mode = 'intro',
  outroHoldFrames,
}) => {
  return (
    <MadarLogoMotion
      appearance={palette.isDark ? 'dark' : 'light'}
      mode={mode}
      width={width}
      startFrame={startFrame}
      outroHoldFrames={outroHoldFrames}
    />
  );
};
