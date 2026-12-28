# Visual guidelines

Start with the Al-Madar palette and source logo. Use the Nili or Nili Night studio theme, Beiruti titles and IBM Plex Sans Arabic text. Keep Arabic shaping, Western numerals, joined words and mixed-direction technical terms readable. Test on the actual output size with captions and the platform overlay in view.

**Viewer-Facing On-Screen Copy (Zero Dev-Talk / Meta Leakage):**
- Write every headline, subtitle, pill, and caption strictly for the **audience watching the video**, never for the developer/user who prompted you.
- Never justify your implementation choices inside the video's copy (forbidden examples: «قائمة المظهر الحقيقية في المنصة», «النسخة الأصلية من الكومبوننت», «عرض تجريبي», «تصميم ثلاثي الأبعاد حقيقي», or anything explaining how the video was built). Explain technical/implementation choices in chat only — keep on-screen copy 100% natural, concise, and benefit-focused.

**Platform-First UI Authenticity vs. Custom Explanatory Elements:**
- **Reuse real platform designs verbatim:** Whenever a shot shows a feature or control that already exists in the Syrian Zone web app (`resources/js/Components/`, `resources/js/Pages/`, `resources/data/`), read the actual TSX/JSON source and mirror its exact component geometry, colors, borders, iconography, and grouping (for example, `AppearanceMenu.tsx`'s horizontal half-split theme swatches with crisp primary border and Madar/Heritage pill buttons). Real platform components look far more refined and cohesive than invented approximations.
- **Craft custom explanatory elements with precision:** Keep generating bespoke motion elements, callouts, metaphors, diagrams, and spatial pop-outs when explaining ideas that do not exist in the UI — and hold them to high graphic precision: clean flat/editorial geometry, consistent stroke weights, generous breathing room, deliberate pacing, and zero generic glossy bubbles or decorative AI-slop.

**Judgment-Driven UI Pointer & Interaction Choreography (`AppleCursor`):**
- Think like a motion director — **neither spam cursors on every shot nor forget them when a real UI interaction needs cause-and-effect**:
  - **Use `AppleCursor`** (smooth glide, pointer→hand hover, tactile click dip + ripple + synced SFX) when demonstrating how a user operates a desktop/web UI component on screen (e.g., clicking options inside a menu/popover like `AppearanceMenu`, clicking tabs/filters/buttons in `SafariWindow`, or driving a product walkthrough). Avoid "ghost clicks" where a desktop button toggles itself with a click sound while no pointer interacts with it.
  - **Omit `AppleCursor`** on editorial typography hooks, rapid rhythmic showcase montages (e.g., hero 3D device color carousels), brand/logo motion, data/map camera tours, and mobile-first shots (where a desktop mouse cursor does not belong; use a subtle touch pulse only when a specific tap gesture matters).

**Eye-Tracking Choreography, Spatial Origins & Pacing (`تتبع العين`):**
- **Guide the eye deliberately — never scatter attention randomly:** Let the viewer read the primary headline or focal anchor first, then trigger motion at one unmistakable point and let its consequence radiate smoothly outward (e.g., toggle moves → screen smoothly fills with the new theme → backdrop color flows outward from that screen or active button). High-energy multi-element marketing cuts are allowed when intentionally designed for spectacle, but they must still have deliberate focal choreography and rhythm — never accidental visual chaos.
- **Exact spatial origin for ripples & waves:** Any circular/radial color expansion (`clipPath: circle(...)` or shader wipe) MUST originate from the **exact physical screen coordinates of the trigger** (the active swatch button, toggle switch, or device screen center) — never an arbitrary floating offset. Keep text readable on every single transition frame by pairing each text palette with its own clipped layer so dark text never flashes over a dark backdrop mid-wipe.
- **Smooth, unhurried transitions & delicate active indicators:** Give color/theme shifts smooth, silky easing (`0.65s–0.95s` ease-out) and breathing room (~`1.2s–1.4s` per state) instead of abrupt 1-frame snaps. Keep active selection rings tight and refined (`2px` offset, `2.5px` stroke) so focus rings frame a swatch cleanly without overpowering it.
- **Narrative continuity (zero redundant repetition):** Never restart the same list or re-explain the same options in a second disconnected scene just to show another device. Instead, hand off seamlessly mid-sequence (e.g., continue the exact same theme strip as the iPhone transitions into the MacBook Pro for the remaining themes) so every second moves the story forward.

Use the provided logo reveal and CTA treatment as design candidates. Get the project owner's review before calling a new signature animation brand-approved. Hold the lockup intact. Use the full reveal for appropriate title moments and the short treatment or outro on fast feeds.

Tutorials emphasize legible interface states and readable action holds. Marketing emphasizes benefits, short phrases and evidence. Science preserves map legends, sources, units and consistent scales. Pacing may vary within a cut when the audience needs more reading time.

Use an original device frame or a separately cleared model. Apple photos, marks and third-party mockups require a use-specific rights review. Keep the interface straight and sufficiently large on any shot that asks the viewer to read it.
