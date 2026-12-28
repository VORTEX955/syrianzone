import type React from 'react';
import { Composition, Folder } from 'remotion';
import { MadarBrandOpener } from './compositions/MadarBrandOpener.tsx';
import {
  StoryboardComposition,
  type ProjectScenes,
  type StoryboardCompositionProps,
} from './compositions/StoryboardComposition.tsx';

const defaultStoryboardProps: StoryboardCompositionProps = {
  title: 'المساحة السورية',
  story: 'tutorial',
  language: 'ar',
  theme: 'nili',
  fps: 60,
  width: 1920,
  height: 1080,
  durationMs: 3500,
  safeArea: [8, 7, 10, 7],
  motionBlur: false,
  scenes: [
    {
      id: 'preview-intro',
      kind: 'logo-reveal',
      title: 'المساحة السورية',
      startMs: 0,
      endMs: 3500,
      mediaInMs: 0,
      transition: 'cut',
      accents: [],
    },
  ],
  captions: [],
  media: {},
  audioTracks: [],
};

const StudioCompositions: React.FC<{ Storyboard: React.FC<StoryboardCompositionProps> }> = ({ Storyboard }) => {
  return (
    <>
      <Composition
        id="StoryboardComposition"
        component={Storyboard}
        durationInFrames={210}
        fps={60}
        width={1920}
        height={1080}
        defaultProps={defaultStoryboardProps}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(1, Math.round((props.durationMs / 1000) * props.fps)),
          fps: props.fps,
          width: props.width,
          height: props.height,
        })}
      />

      {/* Official Reusable Brand Openers & Exact-Reverse Closers (Solid + Transparent Alpha + SFX) */}
      <Folder name="Brand">
        <Composition
          id="MadarIntro"
          component={MadarBrandOpener}
          durationInFrames={210}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{
            appearance: 'light' as const,
            mode: 'intro' as const,
            transparent: false,
            withSfx: true,
          }}
        />
        <Composition
          id="MadarIntroDark"
          component={MadarBrandOpener}
          durationInFrames={210}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{
            appearance: 'dark' as const,
            mode: 'intro' as const,
            transparent: false,
            withSfx: true,
          }}
        />
        <Composition
          id="MadarIntroTransparent"
          component={MadarBrandOpener}
          durationInFrames={210}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{
            appearance: 'dark' as const,
            mode: 'intro' as const,
            transparent: true,
            withSfx: true,
          }}
        />
        <Composition
          id="MadarOutro"
          component={MadarBrandOpener}
          durationInFrames={210}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{
            appearance: 'light' as const,
            mode: 'outro' as const,
            transparent: false,
            withSfx: true,
            url: 'syrian.zone',
            outroHoldSec: 0.75,
          }}
        />
        <Composition
          id="MadarOutroTransparent"
          component={MadarBrandOpener}
          durationInFrames={210}
          fps={60}
          width={1920}
          height={1080}
          defaultProps={{
            appearance: 'dark' as const,
            mode: 'outro' as const,
            transparent: true,
            withSfx: true,
            url: 'syrian.zone',
            outroHoldSec: 0.75,
          }}
        />
      </Folder>
    </>
  );
};

export const RemotionRoot: React.FC = () => <StudioCompositions Storyboard={StoryboardComposition} />;

export function withProjectScenes(projectScenes: ProjectScenes): React.FC {
  const ProjectStoryboard: React.FC<StoryboardCompositionProps> = (props) =>
    <StoryboardComposition {...props} projectScenes={projectScenes} />;
  return () => <StudioCompositions Storyboard={ProjectStoryboard} />;
}
