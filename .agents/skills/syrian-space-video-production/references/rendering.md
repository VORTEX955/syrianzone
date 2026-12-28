# Rendering, Preview & Verification (Remotion 4)

Run `npm run studio -- doctor` and `npm run studio -- validate PROJECT PLACEMENT` inside `video-studio`.

## Interactive Preview (Remotion Studio)

- `npm run studio:ui` opens Remotion Studio with the Brand and Showcases folders, plus `StoryboardComposition`.
- `npm run studio -- preview PROJECT PLACEMENT` prepares the project's media/SFX bundle and opens it live in Remotion Studio for frame-by-frame scrubbing and interactive prop editing.

## Staged Rendering & Mastering

Use `studio accept PROJECT PLACEMENT STAGE "user: specific feedback"` to record the user's actual approval at each stage. After explicit delegation, record outstanding reviews with `editor:` and describe what the editor inspected and confirmed. `studio status PROJECT PLACEMENT` shows the approvals that apply to the current cut and the next stage.

1. Record acceptance of the story and treatment (`concept`), any narration (`voice`), and the actual selected music section (`music`). Run `studio music PROJECT PLACEMENT` to export the listening copy. Run `studio critique` to check the storyboard, including the marketing checks in landscape, square and portrait placements.
2. Run `studio sample PROJECT PLACEMENT` for the first 5 seconds at half resolution. Set `sampleProof` to one range or a time-ordered list of short ranges. Each has `startMs`, `endMs`, and `reason`, and spans 0.5–5 seconds with material after the opening. Use separate ranges when a real interaction, a device frame, and a later handoff need different checks. Play the opening and proofs in real time, with sound and muted. Check settled Arabic, the actual UI state before and after each action, areas reserved for copy, and the edit's momentum. After delegation, perform this review privately and deliver the requested final cut. Record specific outcomes or timecodes. Sample approval binds every proof file.
3. Run `studio draft PROJECT PLACEMENT` for the full preview. Watch for pacing, repeated content or camera motion, the outro, and intelligibility when music, voice and effects meet. Record the `draft` review.
4. After the draft review, run `studio render PROJECT PLACEMENT` for full-resolution H.264 PNG-sourced delivery (`crf 16`, `yuv420p`). When audio is present, final exports automatically apply smooth FFmpeg `sidechaincompress` music ducking and **2-pass EBU R128 `loudnorm` mastering** (`-14 LUFS`, `-1.5 dBTP`).

Use `studio still PROJECT PLACEMENT TIME_MS [sample|draft|final]` or `npx remotion still` to check exact frames.

## Automated & Visual Verification

Every export writes `verification.json` (codec, dimensions, fps, duration, `blackdetect` warnings, and EBU R128 loudness/peak measurements), `subtitles.srt`/`.vtt`, `credits.json`, and `review/contact-1.png`. Always inspect actual rendered frames against the [review card](../assets/review.md) — automated checks complement, never replace, visual and listening review.

Check `stillRanges` in the verification report for near-static runs. Review runs that touch a cut or moving sequence at playback speed. A settled reading or logo hold can be intentional. The scene review sheet samples both sides of joins and the center of each shot.
