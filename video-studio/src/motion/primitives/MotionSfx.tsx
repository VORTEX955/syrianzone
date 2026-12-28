import { Audio } from '@remotion/media';
import { createContext, useContext } from 'react';
import { Sequence, staticFile, useVideoConfig } from 'remotion';
import { mixSfxVolume, placeSfx, type AudioWindow, type SfxCue } from '../../sfx.ts';
import { msToFrames } from '../physics.ts';

export const MotionSfxForeground = createContext<readonly AudioWindow[]>([]);
export const MotionSfxLocal = createContext<boolean>(false);

export function MotionSfx({ sound, at, volume }: { sound: SfxCue; at: number; volume: number }) {
  const { fps, durationInFrames } = useVideoConfig();
  const foreground = useContext(MotionSfxForeground);
  const useLocal = useContext(MotionSfxLocal);
  const { startMs, endMs, trimMs } = placeSfx(sound, at * 1000 / fps, durationInFrames * 1000 / fps);
  if (endMs <= startMs) return null;
  return (
    <Sequence
      from={msToFrames(startMs, fps)}
      durationInFrames={Math.max(1, msToFrames(endMs - startMs, fps))}
      premountFor={fps}
    >
      <Audio
        src={useLocal ? staticFile(`sfx/${sound.file}`) : sound.src}
        trimBefore={msToFrames(trimMs, fps)}
        volume={mixSfxVolume(volume, { startMs, endMs }, foreground)}
      />
    </Sequence>
  );
}
