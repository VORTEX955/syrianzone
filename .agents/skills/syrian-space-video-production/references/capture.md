# Capture

Start from the live route and its feature docs. Verify the accessible names and full interaction in a clean browser before committing the recipe. Select a stable heading, await a visible result after actions, and give map layers time to load. Use Playwright role or test-ID targets. Test page URLs against the intended production or local environment. Enable only authorized test credentials with `SZ_CAPTURE_STORAGE_STATE` and keep the file outside version control.

Use PNGs for static states and a screencast for real motion. Pick a desktop or mobile viewport for the actual placement. Coordinates normalize to the recording viewport. Capture touch as touch and keyboard labels only for demonstrated actions. Review the action and its result around the exact frame in the rendered video. Keep the take and event JSON together when importing a clip. Configure `mapTileHints` using the requests of the map being filmed and verify that data layers, labels, shortcuts and focus states are visible.

Live takes record whether the pointer is over an enabled control during movement. For a staged clip using a still, pass `cursorHoverTargets` to SafariWindow or `hoverTargets` to AppleCursor. Derive those normalized rectangles from the actual enabled controls in the capture. The finger changes while entering the rectangle, including pauses before a click.

For a wizard or interactive map, capture genuine actions and observable states. Record the press and the selected/focused state, then the actual control that advances the flow. Record the real loading treatment before its result when the transition appears in the cut. A named `expect` checkpoint can wait for an `aria-*` or `data-*` state and records the timestamp and observed value in `events.json`. Use `drag` on an existing desktop control and check its resulting value. Use `scroll` with `deltaY` to record a short native scroll through ranked results. Keep the recorded video and its events paired when trimming with `mediaInMs`.

```json
[
  { "type": "expect", "target": { "role": "button", "name": "Example option" }, "state": { "name": "aria-pressed", "value": "false" }, "checkpoint": "before-selection" },
  { "type": "click", "target": { "role": "button", "name": "Example option" } },
  { "type": "expect", "target": { "role": "button", "name": "Example option" }, "state": { "name": "aria-pressed", "value": "true" }, "checkpoint": "after-selection" }
]
```

Use the real platform theme ID in the capture, such as `jasmine` or `damascus-rose`. If the whole flow is too long for an ad, select short windows from a verified take. Use the matched cursor, UI change, and visible payoff as a continuous action. For a scene that demonstrates a workflow, attach the video and event file as the scene asset and list the visible checkpoint IDs in order under `interactionProof`. The Studio checks they exist in the edited source interval.

The capture runner allows read-oriented browser requests. Capture workflows that need an application write require a separate approved test setup. Exclude private records and unapproved third-party assets. Preserve map credits and verify what has loaded, especially in a WebGL scene.
