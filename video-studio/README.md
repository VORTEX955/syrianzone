# Syrian Zone Video Studio (Remotion 4)

Produce local, deterministic, cinema-grade Arabic & multilingual motion graphics of all types using **Remotion 4**, **React 19**, **Three.js / React Three Fiber**, **GSAP 3**, **Lottie**, **Playwright browser capture**, **local Whisper.cpp**, and **FFmpeg 2-pass audio mastering**.

Follow [Video production files and retention](PRODUCTION_FILES.md) for job folders, Git checks, and video archive decisions.

> **Open-Source License Note:** Syrian Zone is an open-source civic public-benefit project covered under Remotion's Free License. Downstream commercial organizations with 4+ employees using Remotion must review Remotion's `LICENSE.md` independently.

## Quick Start

Use Node.js 22.19+, Chrome/Chromium, FFmpeg, and FFprobe (configure custom local paths or `SZ_CONCURRENCY` in ignored `video-studio/.env.local`).

```bash
cd video-studio
npm install
npm run studio -- doctor
npm run studio:ui          # Open interactive Remotion Studio
npm run typecheck
npm run test
```

### Machine Requirements

| Profile | CPU | RAM | GPU / Graphics | Free Disk |
| --- | --- | --- | --- | --- |
| **Minimum** (2D, typography, screen captures) | 4 cores | 8 GB | WebGL-capable GPU | ~3 GB (`node_modules` alone is ~1.6 GB) |
| **Recommended** (3D `StudioPhone3D` / `StudioMacBook3D` at 1080p 60fps) | 8+ cores | 16 GB+ | Hardware GPU supporting WebGL / ANGLE (Apple Silicon, NVIDIA, AMD, or modern Intel Iris) | 4+ GB (dependencies, `.cache/`, and temporary `.work/` renders) |

Remotion renders frames across parallel Chromium tabs (`concurrency`: `4` on final, `2` on draft/sample). On 8 GB machines—especially for 3D WebGL scenes—set `SZ_CONCURRENCY=1` or `2` in `video-studio/.env.local`; on higher-core workstations you can raise it (safely capped at your CPU thread count, max `12`, with invalid or negative values ignored).

## Built-In Brand & Storyboard Compositions

Open `npm run studio:ui` (or render official brand openers/closers via `npm run studio -- showcase <ID> [outputPath]`):

- **`Brand/MadarIntro`, `Brand/MadarIntroDark`, `Brand/MadarIntroTransparent`, `Brand/MadarOutro`, `Brand/MadarOutroTransparent`** (1920×1080, 60fps, 3.5s): Official approved Al-Madar logo opening & exact-reverse closing built strictly from the 4 exact official SVG paths, with luxury slower timing, synchronized layered SFX, and transparent alpha export (`.webm` VP9 `yuva420p` / `.mov` ProRes 4444).
- **`StoryboardComposition`**: Universal dynamic composition driven by any project's `brief.json` + `storyboard.json` + `assets.json` (plus optional project-local React scenes from `projects/<slug>/motion/scenes.tsx`).

## Motion Capabilities (All Genres)

| Genre | Built-In Primitives & Runtimes |
| --- | --- |
| **Arabic Kinetic Typography** | `ArabicType` (`blur-word`, `weight-morph` via Beiruti Variable Font, `mask-rise`, `ink-highlight`, `slot-roll`) — splits by words/lines only so Arabic ligatures never break |
| **Official Brand Reveal** | `MadarLogoMotion` / `MadarBrandOpener` (exact 4-path official SVG, luxury pacing, exact reverse outro, layered SFX, transparent `.webm`/`.mov` alpha export) |
| **Apple 3D UI & Product Motion** | `SafariWindow` (`zoomMode="camera"` Screen-Studio zoom, `poses3D`, `floatingOverlay` 3D pop-outs), `AppleCursor` (optical zoom compensation, 3D elevation, glides in/out of bounds), `AppleDeviceFrame` (`iphone-pro` & `macbook-pro` with extruded 3D titanium/aluminum layers, `poses3D`, `floatingOverlay`), `ProductStage` |
| **Licensed 3D Apple Hardware (Zero Blender)** | `StudioPhone3D` (`models/iphone-15-pro.glb`, CC-BY-4.0) & `StudioMacBook3D` (`models/macbook-16-clean.glb`, CC-BY-4.0) via `@remotion/three` + local offline Draco decoder + Poly Haven 2K CC0 studio HDRIs (`public/hdri/`), supporting real Playwright Retina captures (`screenSrc`) and zero-flicker live theme/screen switching (`screenSources` + `activeScreenIndex`), plus `GLBDeviceStage` for any custom `.glb` asset |
| **2D Vector & Lottie** | `VectorStage` (spring easing, glow, blur, frost/foil/ink/neon finishes, `@remotion/paths`) + `LottieAsset` (`@remotion/lottie`) + `gsap` |
| **Data & Maps** | `DataViz` (spring bars, rolling Western numerals, missing-value state) + `AtlasMap` (multi-stop camera rig, glowing route traces, RTL pins) |
| **Transitions & Blur** | `@remotion/transitions` + custom `whipPan`, `zoomThrough`, `irisReveal`, `blurSwap` + opt-in `<CameraMotionBlur>` |
| **Audio & Mastering** | Cached CC0 Wyzowl sound effects (`.cache/sfx/` to avoid repeated downloads), FFmpeg `sidechaincompress` music ducking under voice, and 2-pass EBU R128 `loudnorm` (`-14 LUFS`, `-1.5 dBTP`) |

Storyboard `sfx` and `accents[].sound` accept the existing cue names or a specific Wyzowl catalog ID such as `wyzowl:swipe-fast-soft`. The cue aligns its sync point to the event time. Sound files and the 2K Poly Haven studio HDRIs are cached automatically under ignored `.cache/` by `npm run studio -- doctor` (and on first render) so repeat previews and renders stay fast and reliable without network stalls or rate limits. `sample` and `draft` render at half resolution and 30fps for fast iteration, while `final` exports at full resolution and full brief fps (60fps by default). `studio review` overlays the placement's `safeArea` guide onto extracted review frames and contact sheets without altering the video.

## Hybrid Authoring: Storyboard OR Bespoke React Compositions

1. **Declarative Storyboards**: Use `storyboard.json` for fast structured production (`hook`, `logo-reveal`, `device`, `device3d`, `screen`, `concept`, `map`, `chart`, `source`, `outro`, `illustration`, `lottie`).
2. **Project-local compositions**: Put bespoke scenes and their local imports in `projects/<slug>/motion/`. Export a default registry from `motion/scenes.tsx`, for example `export default { MyCustomScene }`. Use `"kind": "composition", "component": "MyCustomScene"` in the storyboard. `studio preview`, `sample`, `draft` and `render` bundle that registry with the shared Studio and use the same reviews. Import reusable modules such as `MadarLogoMotion` from `../../../src/motion/` relative to `motion/scenes.tsx`. Use the shared composition library for Studio-wide tooling.

## CLI Commands

```bash
npm run studio -- catalog
npm run studio -- init my-video
npm run studio -- intake my-video
npm run studio -- status my-video instagram-reels
npm run studio -- capture my-video brand
node src/cli.ts capture my-video brand --refresh
npm run studio -- audio my-video originals/voice.wav ar originals/script.txt
npm run studio -- script my-video eleven-v4
npm run studio -- music my-video instagram-reels
npm run studio -- rhythm my-video instagram-reels
npm run studio -- sync my-video transcripts/<ID>/captions.json instagram-reels
npm run studio -- validate my-video instagram-reels
npm run studio -- critique my-video instagram-reels
npm run studio -- preview my-video instagram-reels
npm run studio -- accept my-video instagram-reels concept "user: approved visual direction"
npm run studio -- accept my-video instagram-reels music "user: approved the selected music excerpt"
# Only after the user explicitly delegates the remaining reviews:
npm run studio -- delegate my-video "Review the remaining stages and deliver"
npm run studio -- sample my-video instagram-reels
npm run studio -- draft my-video instagram-reels
npm run studio -- render my-video instagram-reels
npm run studio -- signature my-video [--transparent]
npm run studio -- verify my-video instagram-reels final
npm run studio -- showcase MadarIntroTransparent projects/_showcases/MadarIntroTransparent.webm
```

## Motion direction

For marketing and showcases, `intake` separates missing brief information from decisions the producer makes. Find the change the audience should see, research techniques for that specific action, then design the movement around the subject. Follow the [motion direction guide](../.agents/skills/syrian-space-video-production/references/direction.md).

For the official close, use a scene with `kind: "outro"` and the desired `outroUrl`.

For custom marketing scenes, include `onScreenCopy` entries with the exact editorial text and its settled, scene-relative `startMs` and `endMs`. Use short phrases and let the action or imagery carry the payoff. A storyboard may specify one `sampleProof` range or an ordered array of ranges. The opening and all exported proofs are bound to the same sample approval. The verification report's `stillRanges` helps locate possible playback holds across joins.

## Layered illustration and event timing

In an `illustration` scene, define the subject and its supporting artwork as separate layers. An object can be an original SVG `path`, an `icon`, an Arabic `label`, or an `image` with an asset ID, width and height. Positions use a 1000 × 1000 artwork canvas. Image dimensions are in the same units and the image is centered at the layer position.

Use `styleFrames` to design the opening and result together. Put each layer's pose under its `id`. You can add intermediate style frames for only the layers whose timing needs to change. A layer can instead use its own `frames` with precise keyframes. Existing illustration scenes use the same renderer.

```json
{
  "id": "route", "kind": "illustration", "title": "مسار الرحلة",
  "startMs": 0, "endMs": 1800, "transition": "cut",
  "cues": { "arrival": 1050 },
  "artwork": [{
    "id": "marker", "path": "M-12 -12 H12 V12 H-12 Z", "fill": true,
    "travel": { "path": "M180 640 Q480 260 800 500", "align": true },
    "mask": { "x": -24, "y": -24, "width": 48, "height": 48, "from": "left" }
  }],
  "styleFrames": [
    { "atMs": 0, "layers": { "marker": { "x": 0, "y": 0, "progress": 0, "reveal": 0 } } },
    { "atMs": { "cue": "arrival", "offsetMs": -700 }, "layers": { "marker": { "x": 0, "y": 0, "progress": 0, "reveal": 1 } } },
    { "atMs": { "cue": "arrival" }, "layers": { "marker": { "x": 0, "y": 0, "progress": 1, "path": "M0 -18 L18 0 L0 18 L-18 0 Z" } } }
  ],
  "accents": [{ "atMs": { "cue": "arrival" }, "sound": "confirm" }]
}
```

A path in a pose changes the original SVG silhouette. The pose's `progress` runs from `0` to `1` along the layer's `travel.path`. Use `carryMs` on a layer in the next illustration to transition from its last on-screen pose to a new composition after a direct cut. Keep the same layer ID in both scenes and define the receiving pose at `0`.

`cues` are scene-relative milliseconds. A cue reference `{ "cue": "arrival", "offsetMs": -100 }` works for illustration poses, style frames, camera focus and sound accents. Local Remotion compositions receive `cues` as a prop. `studio rhythm` reports measured attack candidates in both source and cut time, plus an approximate BPM when the excerpt has a detectable pulse. Set a scene cue from a selected `timelineMs` minus the scene's `startMs`.

## Product interaction and device captures

Use the real browser interaction when showing a wizard, map, slider or search. In capture recipes, `expect` can name a `checkpoint` and verify an actual `aria-*` or `data-*` value. Use desktop `drag` for the live control and `scroll` with `deltaY` for a real result list. The capture writes the exact observed value, visible text and normalized visible bounds of the named target into `events.json`. Set `snapshot: true` on before and after checks to save their viewport images under `checkpoints/` in the take. Scroll the selected element into view first. Record the checkpoint IDs shown in a shot using `interactionProof`, for example `["before-selection", "after-selection"]`. On a `screen` or `device` scene, set `focusCheckpoint` to `{ "id": "after-selection", "zoom": 1.6 }` to derive focus from the recorded bounds and its time after trimming. The Studio validates the checkpoint against the video asset's trimmed source interval. Theme IDs come from the platform catalog.

Use `screenSafeArea` on `StudioPhone3D` and `StudioMacBook3D` when staging raw browser screenshots. Set its `background` to the page's actual top color. The phone adds a lightly shaded status area with the time. The MacBook keeps a flat band clear of the camera. Give the model enough room in its own canvas and check the body at the widest camera angle.

## Music review

Set `diagnosis.music` to `select` or `provided` when the brief calls for music. Set `diagnosis.musicCoverage` to `full` for a continuous bed and use `diagnosis.musicVocals` to record an agreed vocal direction. Register the local file in `assets.json` and place its section in the storyboard with `startMs`, `endMs`, and `trimMs`. The music command writes audition MP3s of the selected sections under the job's `.work/music-auditions/`. Share them and record the user's feedback or the delegated editor's listening decision. Source replacement or a changed excerpt requires another music review. Review the mixed opening with the sample.
