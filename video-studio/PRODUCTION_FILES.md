# Video production files and retention

Treat each video as a temporary production job. The Git repository contains the reusable Studio, its documentation, and approved shared assets. A request to make a video uses the existing tools and a local job folder. Change the Studio or website source only when the task explicitly calls for tooling work or a specific production blocker requires a fix. Keep one-off scenes, recipes, scripts, and storyboards with the job, even when they are written as code or text.

## One working folder per video

Create `video-studio/projects/<slug>/` with `studio init <slug>` after intake. This is an ignored workspace for active production. Keep everything created for the video under that folder.

| Path under the job folder | Contents |
| --- | --- |
| `brief.json`, `script.md`, `storyboard*.json`, `assets.json`, `capture.*.json` | The job's brief, story, script, scene plan, asset manifest, and capture instructions |
| `motion/scenes.tsx`, `motion/` | The job's optional scene registry and job-specific React/TSX modules |
| `originals/`, `capture/` | Working copies of external assets and captures made for the job, including photos, screenshots, clips, voice, music, and illustrations |
| `transcripts/`, `reviews/`, `review-delegation.json` | Captions, timing, review records, and any explicit request to delegate the remaining reviews |
| `.work/` | Temporary compositions, staged Remotion media, frame checks, and other reproducible working files |
| `exports/<placement>/{sample,draft,final}/` | Review videos and the files requested for delivery |

Bring in only the external assets the cut needs. Reference working copies through the job's asset manifest. Preserve the source library and hand back the requested deliverables. If Remotion needs a public directory for a cut, stage the media under that job's `.work/public/`.

## Keep production files out of Git

- Keep clips, screenshots, scripts, storyboards, recordings, and exports for individual videos inside the ignored job folder. A production file belongs there even when its extension is `.ts`, `.json`, or `.md`.
- Keep repository paths such as the website's `public/`, `resources/`, and the Studio's `public/` and `src/` for site or reusable Studio assets. Keep one-off production copies out of those paths.
- Before handing over a video, run `git status --short --untracked-files=all` and check the job and any generated paths. Use `git check-ignore -v -- <path>` to confirm the ignore rule and `git ls-files -- <path>` to check the index. An ignore rule does not remove an existing index entry. If a video file is already staged or tracked, preserve its working copy and remove only the unintended index entry. Leave unrelated changes and Git history alone. Never force-add video production files.

## Close the job and check for old video copies

After verifying the deliverables, remove reproducible scratch files created for the current job once the active render and review no longer need them. Keep the material needed for pending revisions and preserve the user's source files.

If you encounter old or repeated **video files** during production or closeout, identify the candidates and report their paths and sizes. Distinguish identical copies from distinct edits before recommending deletion. Recommend removing clearly obsolete duplicates, or ask whether to archive any cut the user wants to retain. Use a destination outside the Git checkout for an archive and verify the archived copy before removing the working copy. Get the user's authorization before deleting or relocating existing videos. This retention review applies only to video files. Leave existing scripts, captures, recordings, datasets, and other project material outside that cleanup decision.

Use `projects/` for active jobs. Deliver completed videos to the requested destination and put approved archives outside the checkout so old cuts do not accumulate in the working tree.
