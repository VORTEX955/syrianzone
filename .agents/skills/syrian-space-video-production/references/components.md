# Components, Apple UI 3D Library & Recipes (Remotion 4)

The Studio runs on **Remotion 4** (`video-studio/src/motion/`), with two authoring modes:
1. **Bespoke React/TSX Compositions** (`src/motion/compositions/*.tsx`) for zero-ceiling custom motion graphics (mixable into storyboards via `"kind": "composition", "component": "<Name>"`).
2. **Declarative Storyboards** (`storyboard.json` + `StoryboardComposition`) for structured multi-scene cuts.

## Official Brand Motion (Reusable in Every Video)

- **`MadarLogoMotion` & `MadarBrandOpener`** (`src/motion/brand/MadarLogoMotion.tsx`, `src/motion/compositions/MadarBrandOpener.tsx`):
  - Registered as **`Brand/MadarIntro`**, **`Brand/MadarIntroDark`**, **`Brand/MadarIntroTransparent`**, **`Brand/MadarOutro`**, and **`Brand/MadarOutroTransparent`** (210 frames / 3.5s @ 60fps).
  - Animates ONLY the 4 exact geometric paths extracted from official `logo-*-v2.svg` (inner crescent, 3 outer arcs, 3 amber nodes, and the Arabic wordmark). Zero 3D clutter, 100% pixel-faithful at rest.
  - **Luxury Pacing & Exact Reverse Outro**: The emblem assembles deliberately, pauses briefly so the viewer appreciates the mark, then glides smoothly while the wordmark eases into its lockup without jumping. `mode="outro"` plays the **exact reverse** of the intro after a crisp hold (`outroHoldSec`).
  - **Layered SFX Included (`withSfx`)**: Synchronized `<Audio>` cues (`drift`, ascending 3-node `pop`/`pop-v1`/`pop-v2`, `whoosh`, `glass` settle; reversed on outro).
  - **Transparent Alpha Export (`transparent: true`)**: Renders with zero background (`transparent: true`) to `.webm` (VP9 `yuva420p`) or `.mov` (ProRes 4444 `yuva444p10le`) + synced SFX via `npm run studio -- showcase MadarIntroTransparent out.webm` or `npm run studio -- signature <project> --transparent`.

## Authentic Apple 3D UI & Hardware Library (Screen Studio + Spatial Pop-Outs)

Every Apple hardware/window primitive shares **`DevicePose3D`** (`src/motion/devices/types.ts`: `{ frame, rotateX, rotateY, rotateZ, x, y, z, scale }`) and **`floatingOverlay`** so agents can choreograph modern 3D motion where the device responds to the story and UI elements physically lift out of the screen.

- **`SafariWindow`** (`src/motion/devices/SafariWindow.tsx`):
  - Pixel-accurate macOS Safari chrome (traffic lights `#FF5F56/#FFBD2E/#27C93F`, translucent 52px toolbar, lock + URL capsule, share/tabs icons, extruded 3D window depth slab, dynamic tilt-reactive shadow).
  - **Screen-Studio Camera Auto-Zoom (`zoomMode="camera"`, default)**: Smoothly scales and pans the entire window around the active focus target with zero viewport edge clipping or aspect distortion. Use `cameraStops` (`{ frame, zoom, focusX, focusY }`).
  - **Dynamic 3D Perspective (`poses3D`)**: Tilt, orbit, float, or flatten the Safari window per scene beat (`rotateX`, `rotateY`, `rotateZ`, `x`, `y`, `z`, `scale`).
  - **3D Pop-Out Elements (`floatingOverlay`)**: Pass any React nodes (elevated notification cards, extracted widgets, callout pills, zoomed details) — they render at `translateZ(64px)` with `overflow: visible`, physically popping out of the Safari frame in 3D space!
  - **3D-Aware `AppleCursor` (`cursorWaypoints`)**: Exact authentic macOS black arrow with white outline + pointing hand SVG, velocity-tilted only when gliding as an arrow, tactile click depression (`scale 1→0.84→1`) + ripple, **optical zoom compensation** (`1 / Math.pow(cameraZoom, 0.72)`) so the cursor stays crisp and never bloats during zoom, and **free entry/exit** — coordinates outside `[0..1]` (e.g. `y: 1.08` or `x: -0.06`) let the cursor glide smoothly into and out of the window in 3D space. Use `AppleCursor` purposefully whenever demonstrating desktop/web UI interactions (menus, buttons, walkthroughs) so state changes have visible cause-and-effect instead of "ghost clicks", and intentionally leave it out of pure kinetic typography, rhythmic hero-device montages, or mobile-only shots.
- **`StudioPhone3D` & `StudioMacBook3D`** (`src/motion/devices/StudioHardware3D.tsx`, **PREFERRED for high-craft 3D iPhone 15 Pro & Space Black MacBook Pro shots!**):
  - Loads licensed CC-BY-4.0 high-poly Apple CAD `.glb` models from `public/models/` (`iphone-15-pro.glb` with offline local Draco decoder in `public/draco/`, and un-quantized `macbook-16-clean.glb`; full attributions in `public/models/CREDITS.md`) lit by real **CC0 Poly Haven 2K Photography Studio HDRIs** (`public/hdri/studio_small_09_2k.hdr` & `studio_small_08_2k.hdr`) with native WebGL MSAA (`postFX={false}` default to preserve true screen color fidelity and crisp titanium edges).
  - **Real Retina UI Captures & Zero-Flicker Live Switching**: Bind real 3x mobile / 2x desktop Playwright screenshots from `localhost:8000` via `screenSrc`, or pass `screenSources: string[]` + `activeScreenIndex: number` to pre-load all textures inside `delayRender()` and switch live screens/themes instantaneously mid-shot without flicker. Always capture with transparent iOS/macOS status bars; `StudioPhone3D` applies a feathered soft diagonal glass sheen automatically with zero edge clipping.
  - **True 3D Pop-Out Cards (`floatingCard`)**: Floating beveled 3D cards in the same Three.js scene that lift out of the screen and cast a soft contact shadow directly onto the glass below.
- **`AppleDeviceFrame`** (`src/motion/devices/AppleDeviceFrame.tsx`): Lightweight CSS-3D hardware wrapper when embedding raw interactive HTML DOM children directly inside a phone/laptop frame (use `StudioPhone3D` / `StudioMacBook3D` whenever photographic realism & studio glass reflections are the priority).
- **`GLBDeviceStage`** (`src/motion/devices/GLBDeviceStage.tsx`):
  - Loads real high-poly licensed `.glb` 3D models from `public/models/` via `@remotion/three` + `GLTFLoader` — never hand-build primitive cube devices.

For raw page captures in `StudioPhone3D` and `StudioMacBook3D`, pass `screenSafeArea` with the actual page-top color. Use an array of styles when `screenSources` changes that color. The phone draws its time and status indicators over a subtle gradient. The MacBook uses a flat safe band above the site below the camera area. Leave room in both the device Canvas and the final composition for the body at the entrance, settled pose, and widest tilt.

## Multi-Genre Primitives

- **`ArabicType`** (`src/motion/primitives/ArabicType.tsx`): Arabic-safe kinetic typography (splits only by whole words/lines, never breaking ligatures): `blur-word`, `weight-morph` (Beiruti Variable Font), `mask-rise`, `ink-highlight`, `slot-roll`.
- **`ProductStage`** (`src/motion/genres/ProductStage.tsx`): Frames desktop captures in `SafariWindow` (or `macbook-pro`) and mobile captures in `iphone-pro`, automatically converting Playwright `events.json` into smooth `AppleCursor` tracks.
- **`DataViz`** (`src/motion/genres/DataViz.tsx`): Spring-animated comparison bars with rolling Western numerals (`123`), missing-value hatching, explicit scale, and source citation.
- **`AtlasMap`** (`src/motion/genres/AtlasMap.tsx`): Multi-stop camera rig (`tour`), glowing animated vector routes (`@remotion/paths`), RTL callout pins, and color-coded legend.
- **`VectorStage` & `LottieAsset`** (`src/motion/genres/VectorStage.tsx`): Custom SVG layers (`spring`, `blur`, `glow`) + deterministic `@remotion/lottie`.
- **`CaptionOverlay`** (`src/motion/genres/CaptionOverlay.tsx`): Safe-area-aware Arabic word-level timed captions.
- **Transitions & Blur** (`src/motion/transitions/presentations.tsx`): `whipPan`, `zoomThrough`, `irisReveal`, `blurSwap`, plus opt-in `<CameraMotionBlur>`.
