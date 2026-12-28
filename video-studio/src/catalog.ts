export const stories = {
  documentary: { label: 'Documentary or interview', rhythm: 'Follow a verified personal arc and natural pauses.', scenes: ['hook','concept','source'], sound: 'natural', questions: ['Who speaks and what can be shown?'] },
  event: { label: 'Event opener or recap', rhythm: 'Build to the reveal and hold for the live cue.', scenes: ['hook','concept','outro'], sound: 'expressive', questions: ['What is the stage cue or highlight?'] },
  announcement: { label: 'Public information or news', rhythm: 'State the change, affected group and date.', scenes: ['hook','source','outro'], sound: 'quiet', questions: ['What is the verified effective date?'] },
  loop: { label: 'Ambient or signage loop', rhythm: 'Design an entry at any frame and match the seam.', scenes: ['concept','screen'], sound: 'quiet', questions: ['Viewing distance, dwell time and loop seam?'] },
  custom: { label: 'Custom editorial format', rhythm: 'Define bespoke beats in the concept.', scenes: ['concept'], sound: 'custom', questions: ['Which conventions should this follow?'] },
  tutorial: { label: 'Feature tutorial', rhythm: 'Hold through the real action and its visible result.', scenes: ['hook', 'device', 'screen', 'outro'], sound: 'interface', questions: ['What exact steps and outcome should viewers reproduce?'] },
  showcase: { label: 'Feature or release showcase', rhythm: 'Put the change itself in motion and show the verified result. Use a product shot where it proves the change.', scenes: ['illustration', 'composition', 'screen', 'outro'], sound: 'interface', questions: ['What feature or release should viewers discover?'] },
  marketing: { label: 'Marketing motion', rhythm: 'Open on a subject-specific action or visual metaphor. Let its movement build to a payoff and one next action.', scenes: ['illustration', 'composition', 'map', 'chart', 'outro'], sound: 'expressive', questions: ['Who is this for? What should the viewer do or feel after watching?'] },
  community: { label: 'Community story', rhythm: 'Let the person or community need lead. Hold on meaningful details.', scenes: ['hook', 'concept', 'screen', 'outro'], sound: 'quiet', questions: ['Whose story is it, and do we have permission to use their material?'] },
  science: { label: 'Science and data story', rhythm: 'Explain the question, method, evidence and limits at reading speed.', scenes: ['hook', 'map', 'chart', 'source', 'outro'], sound: 'quiet', questions: ['What are the evidence, units, date range and limitations?'] },
  explainer: { label: 'Concept explainer', rhythm: 'Introduce a concrete example, explain its parts, then apply it.', scenes: ['hook', 'concept', 'chart', 'outro'], sound: 'quiet', questions: ['What prior knowledge should we assume, and which example explains the idea?'] },
} as const;

export const sizes = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080],
} as const;

export type Format = keyof typeof sizes;
type Placement = { format: Format; edit: string; safe: [number, number, number, number]; source?: string };

// Safe areas are studio starting points in top/right/bottom/left percentages.
// Check the current placement overlay, especially paid formats and Arabic RTL placements.
export const placements = {
  'conference': { format: 'landscape', edit: 'Confirm screen geometry, live cue and viewing distance.', safe: [8,8,8,8] },
  'led-wall': { format: 'landscape', edit: 'Obtain the pixel map and avoid panel seams.', safe: [6,6,6,6] },
  'kiosk': { format: 'portrait', edit: 'Loop silently and allow entry at any moment.', safe: [7,7,7,7] },
  'presentation': { format: 'landscape', edit: 'Coordinate the hold with the speaker.', safe: [8,8,8,8] },
  'course': { format: 'landscape', edit: 'Use chapters, pauses and an example task.', safe: [8,8,12,8] },
  'broadcast': { format: 'landscape', edit: 'Request broadcaster delivery requirements before promising a master.', safe: [10,10,10,10] },
  'app-onboarding': { format: 'portrait', edit: 'Show one gesture and the resulting state.', safe: [12,8,14,8] },
  'messaging': { format: 'portrait', edit: 'Check compression and muted playback.', safe: [10,8,14,8] },
  'instagram-feed': { format: 'square', edit: 'Confirm feed crop and thumbnail.', safe: [8,8,12,8] },
  'stories': { format: 'portrait', edit: 'Reserve space for native link and reply overlays.', safe: [15,10,20,10] },
  'custom': { format: 'landscape', edit: 'Record the venue, pixel canvas and playback constraints.', safe: [8,8,8,8] },
  'site-help': { format: 'landscape', edit: 'Show a complete task at reading speed. Deliver separate captions.', safe: [8, 7, 10, 7] },
  'youtube-long': { format: 'landscape', edit: 'Deliver a full explanation, clear steps, and separate captions.', safe: [8, 7, 11, 7], source: 'https://support.google.com/youtube/answer/6375112' },
  'youtube-shorts': { format: 'portrait', edit: 'Write a standalone opening and keep one result per cut.', safe: [11, 16, 23, 10], source: 'https://support.google.com/youtube/answer/15424877' },
  'instagram-reels': { format: 'portrait', edit: 'Lead with the outcome. Keep decision-critical text clear of UI overlays.', safe: [14, 14, 35, 10], source: 'https://business-auth.facebook.com/business/learn/video/reels-best-practices' },
  'facebook-reels': { format: 'portrait', edit: 'Make the benefit clear in the opening. Preserve a readable caption zone.', safe: [14, 14, 35, 10], source: 'https://business-auth.facebook.com/business/learn/video/reels-best-practices' },
  'tiktok': { format: 'portrait', edit: 'Open on one visual idea. Check the official RTL overlay for Arabic ads.', safe: [12, 12, 29, 16], source: 'https://ads.tiktok.com/resources/help/article/tiktok-auction-in-feed-ads?lang=ar' },
  'linkedin-feed': { format: 'square', edit: 'Lead with the professional outcome. Make captions work without audio.', safe: [9, 8, 14, 8], source: 'https://business.linkedin.com/advertise/ads/sponsored-content/video-ads/specs' },
  'x-feed': { format: 'landscape', edit: 'Lead with the change and show the proof quickly.', safe: [8, 8, 12, 8], source: 'https://business.x.com/en/advertising/creative-best-practices' },
} as const satisfies Record<string, Placement>;

export const sharedResources = {
  'logo-reveal': 'Official Al-Madar lockup with a short mask reveal and moving nodes',
  'outro': 'Official lockup and a single editable action or address',
  'device': 'Original laptop frame and an optional reveal of a separate 3D plate',
  'screen': 'Readable full frame recording with a synchronized cursor and keyboard events',
  'map': 'Map capture or a prepared map asset with source and legend',
  'chart': 'Bar comparison with explicit source and unit; missing bars have their own state',
  'source': 'Methods and source card',
  'concept': 'Explanatory labels, artwork and a reusable geometric background',
  'illustration': 'Original SVG paths, icons and Arabic labels with independent stroke and pose animation',
  'tour': 'Timed map camera stops, labels and optional traces in normalized source coordinates',
  'transitions': 'Cut, fade, scale, slide, diagonal, iris, shutter or push',
  'signature': 'Optional Remotion orbital logo study. Confirm licensing and creative approval before delivery.',
  'sfx': 'Original non-musical click, key, confirmation and transition cues',
} as const;
