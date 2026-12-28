import type React from 'react';
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Audio, Video } from '@remotion/media';
import { CameraMotionBlur } from '@remotion/motion-blur';
import { Atmosphere, type ArtDirection } from '../primitives/Atmosphere.tsx';
import { ArabicType, type ArabicRevealVariant } from '../primitives/ArabicType.tsx';
import { MadarLogo } from '../primitives/MadarLogo.tsx';
import { MotionSfxForeground, MotionSfxLocal } from '../primitives/MotionSfx.tsx';
import { ProductStage } from '../genres/ProductStage.tsx';
import { DataViz } from '../genres/DataViz.tsx';
import { AtlasMap } from '../genres/AtlasMap.tsx';
import { VectorStage, LottieAsset, type VectorStageProps } from '../genres/VectorStage.tsx';
import { illustrationLayers } from '../vector.ts';
import { CaptionOverlay } from '../genres/CaptionOverlay.tsx';
import { AppleDeviceFrame } from '../devices/AppleDeviceFrame.tsx';
import { GLBDeviceStage } from '../devices/GLBDeviceStage.tsx';
import { MadarBrandOpener } from './MadarBrandOpener.tsx';
import { arrive, EASE_ARRIVE, msToFrames } from '../physics.ts';
import { FONT_BODY, FONT_MONO, resolvePalette, useMadarFonts, type StudioPalette, type ThemeName } from '../theme.ts';
import type { Cue, Interaction, Scene } from '../../schema.ts';
import type { AudioWindow } from '../../sfx.ts';

export type ResolvedMediaInfo = {
  src: string;
  kind: 'image' | 'video' | 'audio' | 'lottie';
  aspectRatio?: number;
  attribution?: string;
  events?: Interaction[];
};

export type AudioTrackInput = {
  id: string;
  src: string;
  remote?: boolean;
  sourceUrl?: string;
  startMs: number;
  endMs: number;
  trimMs: number;
  volume: number;
};

export type StoryboardCompositionProps = {
  title: string;
  story: string;
  language: 'ar' | 'en';
  theme: ThemeName;
  fps: number;
  width: number;
  height: number;
  durationMs: number;
  safeArea: [number, number, number, number];
  motionBlur?: boolean;
  scenes: Scene[];
  captions: Cue[];
  media: Record<string, ResolvedMediaInfo>;
  audioTracks: AudioTrackInput[];
  foregroundAudio?: AudioWindow[];
  localSfx?: boolean;
};

export type ProjectScenes = Record<string, React.ComponentType<Record<string, unknown>>>;

const CUSTOM_REGISTRY: ProjectScenes = {
  MadarIntro: (props) => <MadarBrandOpener {...props} mode="intro" />,
  MadarOutro: (props) => <MadarBrandOpener {...props} mode="outro" />,
};

function defaultRevealForScene(scene: Scene, story: string): ArabicRevealVariant {
  if (scene.revealVariant) return scene.revealVariant;
  if (scene.slotWords?.length) return 'slot-roll';
  if (scene.treatment === 'headline') return 'ink-highlight';
  if (scene.kind === 'hook' && story === 'marketing') return 'mask-rise';
  if (scene.kind === 'outro' || scene.kind === 'logo-reveal') return 'weight-morph';
  return 'blur-word';
}

const SceneTransitionShell: React.FC<{
  transition: Scene['transition'];
  children: React.ReactNode;
}> = ({ transition, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = Math.max(6, Math.round(fps * 0.34));
  const p = arrive(frame, 0, dur, EASE_ARRIVE);

  if (transition === 'cut') return <AbsoluteFill>{children}</AbsoluteFill>;

  if (transition === 'iris') {
    return <AbsoluteFill style={{ clipPath: `circle(${p * 145}% at 50% 50%)` }}>{children}</AbsoluteFill>;
  }
  if (transition === 'shutter') {
    return <AbsoluteFill style={{ clipPath: `inset(${50 * (1 - p)}% 0)` }}>{children}</AbsoluteFill>;
  }
  if (transition === 'diagonal') {
    const x = p * 120;
    return (
      <AbsoluteFill style={{ clipPath: `polygon(0 0, ${x}% 0, ${x - 20}% 100%, 0 100%)` }}>
        {children}
      </AbsoluteFill>
    );
  }
  if (transition === 'push' || transition === 'whip') {
    const blur = (1 - p) * (transition === 'whip' ? 14 : 5);
    return (
      <AbsoluteFill
        style={{
          transform: `translateX(${(1 - p) * 24}%)`,
          opacity: Math.min(1, p * 2.2),
          filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  }
  if (transition === 'zoom-through' || transition === 'scale') {
    const scale = 0.94 + 0.06 * p;
    const blur = transition === 'zoom-through' ? (1 - p) * 12 : 0;
    return (
      <AbsoluteFill
        style={{
          opacity: p,
          transform: `scale(${scale})`,
          filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  }
  if (transition === 'blur-swap') {
    const blur = (1 - p) * 14;
    return (
      <AbsoluteFill
        style={{
          opacity: p,
          filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
    );
  }
  if (transition === 'slide') {
    return (
      <AbsoluteFill style={{ opacity: p, transform: `translateY(${(1 - p) * 4}%)` }}>
        {children}
      </AbsoluteFill>
    );
  }

  return <AbsoluteFill style={{ opacity: p }}>{children}</AbsoluteFill>;
};

const SceneRenderer: React.FC<{
  scene: Scene;
  palette: StudioPalette;
  safeArea: [number, number, number, number];
  language: 'ar' | 'en';
  story: string;
  media: Record<string, ResolvedMediaInfo>;
  projectScenes?: ProjectScenes;
  previousArtwork?: VectorStageProps['previous'];
}> = ({ scene, palette, safeArea, language, story, media, projectScenes, previousArtwork }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const isPortraitOrSquare = height >= width;

  if (scene.kind === 'composition' && scene.component) {
    const name = scene.component;
    const CustomComp = Object.hasOwn(CUSTOM_REGISTRY, name) ? CUSTOM_REGISTRY[name] :
      projectScenes && Object.hasOwn(projectScenes, name) ? projectScenes[name] : undefined;
    if (!CustomComp) throw new Error(`Unknown scene '${name}'. Export it from the video's motion/scenes.tsx.`);
    return <CustomComp {...(scene.props ?? {})} {...(scene.cues ? { cues: scene.cues } : {})} />;
  }

  const assetInfo = scene.asset ? media[scene.asset] : undefined;
  const plateInfo = scene.plate ? media[scene.plate] : undefined;
  const artDir: ArtDirection =
    scene.artDirection ??
    (scene.kind === 'map'
      ? 'atlas'
      : scene.kind === 'illustration'
        ? 'paper'
        : 'studio');

  const noteP = arrive(frame, Math.round(fps * 0.28), Math.round(fps * 0.4), EASE_ARRIVE);
  const detailsList = [scene.legend, scene.unit, scene.source, assetInfo?.attribution].filter(Boolean);
  const revealVariant = defaultRevealForScene(scene, story);
  const highlightWord = scene.highlightWord ?? (scene.treatment === 'headline' ? scene.lines?.at(-1) : undefined);

  const safeStyle: React.CSSProperties = {
    position: 'absolute',
    top: `${safeArea[0]}%`,
    right: `${safeArea[1]}%`,
    bottom: `${safeArea[2]}%`,
    left: `${safeArea[3]}%`,
    display: 'flex',
    flexDirection: isPortraitOrSquare ? 'column' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Math.round((isPortraitOrSquare ? 34 : 48) * u),
    direction: language === 'ar' ? 'rtl' : 'ltr',
  };

  const innerW = Math.round(width * (1 - (safeArea[1] + safeArea[3]) / 100));
  const innerH = Math.round(height * (1 - (safeArea[0] + safeArea[2]) / 100));

  const renderInner = () => {
    // 1. Original 2D Vector Illustration stage
    if (scene.kind === 'illustration' && scene.artwork) {
      return (
        <AbsoluteFill style={{ backgroundColor: palette.background }}>
          <div style={safeStyle}>
            <VectorStage
              artwork={illustrationLayers(scene)} palette={palette} sceneKey={scene.id} previous={previousArtwork}
              images={Object.fromEntries(scene.artwork.flatMap(({ image }) => image ? [[image.asset, staticFile(media[image.asset].src)]] : []))}
            />
          </div>
        </AbsoluteFill>
      );
    }

    // 2. Native Lottie runtime stage
    if (scene.kind === 'lottie' && assetInfo) {
      return (
        <AbsoluteFill style={{ backgroundColor: palette.background }}>
          <div style={safeStyle}>
            <LottieAsset src={assetInfo.src} style={{ width: '80%', height: '80%' }} />
          </div>
        </AbsoluteFill>
      );
    }

    // 3. Apple Hardware Frame or Real GLB 3D Asset (never primitive cubes)
    if (scene.kind === 'device3d') {
      const glbPath = typeof scene.props?.modelSrc === 'string' ? scene.props.modelSrc : undefined;
      const isPhone = scene.deviceModel === 'phone' || isPortraitOrSquare;
      return (
        <AbsoluteFill style={{ backgroundColor: palette.background }}>
          <div style={safeStyle}>
            <div
              style={{
                flex: isPortraitOrSquare ? '0 0 auto' : '0 0 38%',
                display: 'flex',
                flexDirection: 'column',
                gap: Math.round(18 * u),
                alignItems: isPortraitOrSquare ? 'center' : 'flex-start',
              }}
            >
              <ArabicType
                text={scene.title}
                lines={scene.lines}
                variant={revealVariant}
                highlightWord={highlightWord}
                fontSize={Math.round((isPortraitOrSquare ? 64 : 74) * u)}
                align={isPortraitOrSquare ? 'center' : 'start'}
                palette={palette}
              />
              {scene.note && (
                <p
                  style={{
                    margin: 0,
                    fontFamily: FONT_BODY,
                    fontSize: Math.round(28 * u),
                    lineHeight: 1.5,
                    color: palette.muted,
                    textAlign: isPortraitOrSquare ? 'center' : 'start',
                    opacity: noteP,
                  }}
                >
                  {scene.note}
                </p>
              )}
            </div>
            <div style={{ flex: isPortraitOrSquare ? '0 0 auto' : '1 1 58%', display: 'flex', justifyContent: 'center' }}>
              {glbPath ? (
                <GLBDeviceStage
                  modelSrc={glbPath}
                  width={Math.round(innerW * (isPortraitOrSquare ? 0.9 : 0.56))}
                  height={Math.round(innerH * (isPortraitOrSquare ? 0.55 : 0.85))}
                />
              ) : (
                <AppleDeviceFrame
                  device={isPhone ? 'iphone-pro' : 'macbook-pro'}
                  finish={isPhone ? 'titanium' : 'space-black'}
                  width={Math.round(isPhone ? Math.min(innerW * 0.58, innerH * 0.34) : innerW * 0.56)}
                >
                  {assetInfo ? (
                    assetInfo.kind === 'video' ? (
                      <Video
                        src={staticFile(assetInfo.src)}
                        trimBefore={Math.round((scene.mediaInMs / 1000) * fps)}
                        muted
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <Img
                        src={staticFile(assetInfo.src)}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )
                  ) : null}
                </AppleDeviceFrame>
              )}
            </div>
          </div>
        </AbsoluteFill>
      );
    }

    // 4. Official Approved Al-Madar Logo Reveal & Outro — clean, zero clutter
    if (scene.kind === 'logo-reveal' || scene.kind === 'outro') {
      const urlP = arrive(frame, Math.round(fps * 0.65), Math.round(fps * 0.36), EASE_ARRIVE);
      const isOutro = scene.kind === 'outro';
      return (
        <AbsoluteFill style={{ backgroundColor: palette.isDark ? '#0B0D18' : '#F6F7FA' }}>
          <div style={{ ...safeStyle, flexDirection: 'column', gap: Math.round(28 * u) }}>
            <MadarLogo
              palette={palette}
              width={Math.round(460 * u)}
              startFrame={2}
              mode={isOutro ? 'outro' : 'intro'}
            />
            {scene.title && scene.title !== 'المساحة السورية' && (
              <ArabicType
                text={scene.title}
                lines={scene.lines}
                variant="blur-word"
                startFrame={Math.round(fps * 0.45)}
                fontSize={Math.round((isOutro ? 54 : 66) * u)}
                palette={palette}
              />
            )}
            {scene.note && (
              <p
                style={{
                  margin: 0,
                  fontFamily: FONT_BODY,
                  fontSize: Math.round(28 * u),
                  color: palette.muted,
                  textAlign: 'center',
                  maxWidth: '76%',
                  opacity: noteP,
                }}
              >
                {scene.note}
              </p>
            )}
            {isOutro && (
              <div
                dir="ltr"
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: Math.round(28 * u),
                  fontWeight: 600,
                  letterSpacing: '0.14em',
                  color: palette.primary,
                  opacity: urlP,
                  transform: `translateY(${((1 - urlP) * 10 * u).toFixed(1)}px)`,
                }}
              >
                {scene.outroUrl ?? 'syrian.zone'}
              </div>
            )}
          </div>
        </AbsoluteFill>
      );
    }

    // 5. Hook / Concept / Screen / Device / Map / Chart / Source
    const isTextOnly = !assetInfo && !plateInfo && !scene.data;
    const headingSize =
      scene.treatment === 'headline'
        ? Math.round(118 * u)
        : isTextOnly
          ? Math.round((story === 'marketing' ? 98 : 84) * u)
          : Math.round(60 * u);

    const stageW = Math.round(
      isPortraitOrSquare ? innerW : innerW * (scene.kind === 'screen' ? 0.68 : 0.58),
    );
    const stageH = Math.round(isPortraitOrSquare ? innerH * 0.62 : innerH * 0.86);

    return (
      <AbsoluteFill>
        <Atmosphere
          palette={palette}
          artDirection={artDir}
          showOrbits={false}
          showGrid={scene.kind === 'chart' || scene.kind === 'map'}
          grainOpacity={0.025}
          seed={scene.id}
        />
        <div style={safeStyle}>
          <div
            style={{
              flex: isTextOnly
                ? '0 1 84%'
                : isPortraitOrSquare
                  ? '0 0 auto'
                  : scene.kind === 'screen'
                    ? '0 0 28%'
                    : '0 0 38%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: isTextOnly || isPortraitOrSquare ? 'center' : 'flex-start',
              gap: Math.round(18 * u),
              minWidth: 0,
            }}
          >
            <ArabicType
              text={scene.title}
              lines={scene.lines}
              slotWords={scene.slotWords}
              variant={revealVariant}
              highlightWord={highlightWord}
              fontSize={headingSize}
              align={isTextOnly || isPortraitOrSquare ? 'center' : 'start'}
              palette={palette}
            />

            {scene.note && (
              <p
                style={{
                  margin: 0,
                  fontFamily: FONT_BODY,
                  fontSize: Math.round((isTextOnly ? 32 : 27) * u),
                  lineHeight: 1.5,
                  color: scene.artDirection === 'atlas' ? palette.primary : palette.muted,
                  textAlign: isTextOnly || isPortraitOrSquare ? 'center' : 'start',
                  opacity: noteP,
                  transform: `translateY(${((1 - noteP) * 12 * u).toFixed(1)}px)`,
                }}
              >
                {scene.note}
              </p>
            )}

            {detailsList.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: Math.round(4 * u),
                  fontFamily: FONT_BODY,
                  fontSize: Math.round(21 * u),
                  color: palette.muted,
                  textAlign: isTextOnly || isPortraitOrSquare ? 'center' : 'start',
                  opacity: noteP,
                }}
              >
                {detailsList.map((item, idx) => (
                  <span key={idx}>{item}</span>
                ))}
              </div>
            )}
          </div>

          {plateInfo && (
            <div style={{ flex: isPortraitOrSquare ? '0 1 auto' : '0 0 56%', display: 'flex', justifyContent: 'center' }}>
              {plateInfo.kind === 'video' ? (
                <Video
                  src={staticFile(plateInfo.src)}
                  muted
                  style={{ maxWidth: '100%', maxHeight: Math.round(height * 0.68), objectFit: 'contain' }}
                />
              ) : (
                <Img
                  src={staticFile(plateInfo.src)}
                  style={{ maxWidth: '100%', maxHeight: Math.round(height * 0.68), objectFit: 'contain' }}
                />
              )}
            </div>
          )}

          {scene.kind === 'map' && assetInfo && (
            <div style={{ flex: isPortraitOrSquare ? '0 1 auto' : '1 1 58%', width: '100%', minWidth: 0 }}>
              <AtlasMap
                mediaSrc={assetInfo.src}
                mediaKind={assetInfo.kind === 'video' ? 'video' : 'image'}
                mediaInMs={scene.mediaInMs}
                aspectRatio={assetInfo.aspectRatio ?? 16 / 10}
                tour={scene.tour}
                trace={scene.trace}
                legendItems={scene.legendItems}
                palette={palette}
              />
            </div>
          )}

          {(scene.kind === 'device' || scene.kind === 'screen') && assetInfo && (
            <div
              style={{
                flex: isPortraitOrSquare ? '0 1 auto' : scene.kind === 'screen' ? '1 1 70%' : '1 1 58%',
                width: '100%',
                minWidth: 0,
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <ProductStage
                mediaSrc={assetInfo.src}
                mediaKind={assetInfo.kind === 'video' ? 'video' : 'image'}
                mediaInMs={scene.mediaInMs}
                aspectRatio={assetInfo.aspectRatio ?? 16 / 10}
                frameStyle={
                  (assetInfo.aspectRatio ?? 1.5) < 0.72
                    ? 'phone'
                    : scene.kind === 'device'
                      ? 'laptop'
                      : 'safari'
                }
                treatment={scene.treatment === 'spotlight' ? 'spotlight' : undefined}
                focus={scene.focus}
                events={assetInfo.events}
                palette={palette}
                containerWidth={stageW}
                containerHeight={stageH}
              />
            </div>
          )}

          {scene.kind === 'chart' && scene.data && scene.scaleMax && (
            <div style={{ flex: isPortraitOrSquare ? '0 1 auto' : '1 1 56%', width: '100%', minWidth: 0 }}>
              <DataViz
                data={scene.data}
                scaleMax={scene.scaleMax}
                unit={scene.unit}
                source={scene.source}
                palette={palette}
                language={language}
              />
            </div>
          )}
        </div>
      </AbsoluteFill>
    );
  };

  const wrapped = <SceneTransitionShell transition={scene.transition}>{renderInner()}</SceneTransitionShell>;

  if (scene.motionBlur) {
    return (
      <CameraMotionBlur shutterAngle={180} samples={6}>
        {wrapped}
      </CameraMotionBlur>
    );
  }
  return wrapped;
};

export const StoryboardComposition: React.FC<StoryboardCompositionProps & { projectScenes?: ProjectScenes }> = ({
  story,
  language,
  theme,
  fps,
  safeArea,
  motionBlur,
  scenes,
  captions,
  media,
  audioTracks,
  foregroundAudio = [],
  localSfx = false,
  projectScenes,
}) => {
  useMadarFonts();
  const palette = resolvePalette(theme);

  const timeline = (
    <AbsoluteFill style={{ backgroundColor: palette.background }}>
      {scenes.map((scene, index) => {
        const from = msToFrames(scene.startMs, fps);
        const durationInFrames = Math.max(1, msToFrames(scene.endMs, fps) - from);
        const preceding = scenes[index - 1];
        const previousArtwork = preceding?.artwork && scene.artwork?.some(layer => layer.carryMs) ? {
          artwork: illustrationLayers(preceding),
          atMs: Math.max(0, from - msToFrames(preceding.startMs, fps) - 1) * 1000 / fps,
        } : undefined;
        const offsetMs = from * 1000 / fps;
        const sceneForeground = foregroundAudio.map(({ startMs, endMs }) => ({
          startMs: startMs - offsetMs,
          endMs: endMs - offsetMs,
        }));
        return (
          <Sequence
            key={scene.id}
            name={scene.id}
            from={from}
            durationInFrames={durationInFrames}
            premountFor={fps}
          >
            <MotionSfxLocal.Provider value={localSfx}>
              <MotionSfxForeground.Provider value={sceneForeground}>
                <SceneRenderer
                  scene={scene}
                  palette={palette}
                  safeArea={safeArea}
                  language={language}
                  story={story}
                  media={media}
                  previousArtwork={previousArtwork}
                  projectScenes={projectScenes}
                />
              </MotionSfxForeground.Provider>
            </MotionSfxLocal.Provider>
          </Sequence>
        );
      })}

      {captions.length > 0 && (
        <CaptionOverlay
          captions={captions}
          safeArea={safeArea}
          palette={palette}
          language={language}
        />
      )}

      {audioTracks.map((track) => {
        const from = msToFrames(track.startMs, fps);
        const durationInFrames = Math.max(1, msToFrames(track.endMs - track.startMs, fps));
        const trimBefore = msToFrames(track.trimMs, fps);
        return (
          <Sequence
            key={track.id}
            name={track.id}
            from={from}
            durationInFrames={durationInFrames}
            premountFor={fps}
          >
            <Audio src={track.remote ? track.src : staticFile(track.src)} trimBefore={trimBefore} volume={track.volume} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );

  if (motionBlur) {
    return (
      <CameraMotionBlur shutterAngle={180} samples={6}>
        {timeline}
      </CameraMotionBlur>
    );
  }
  return timeline;
};
