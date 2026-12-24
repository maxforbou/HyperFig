# HyperFig tutorial recording

`script.json` contains the narration and the selectors checked by the recording dry run.
The files in `scenes/` are ordinary HyperFig scenes used as reproducible starting points.
The recorder uses real Playwright mouse and keyboard input for the demonstrated actions.

## Requirements

Use the repository's Node and Playwright installation. The recorder also requires
`ffmpeg`, `ffprobe`, `pdflatex`, and `pdftocairo` on `PATH`. Narration requires a local
Piper installation at `.scratch/tutorial-venv/bin/python` and the two voice models named
in `script.json` under `.scratch/piper-voices/`. No narration service or network request
is used while recording.

## Commands

```sh
node scripts/record-tutorial.mjs --dry-run
node scripts/record-tutorial.mjs --voice voice-A --length-scale 1.0
```

The full command writes MP4, WebM, subtitles, narration samples, review frames, and a
scene report under `results/round144/`. Cached scene recordings are reused when present.
After changing only the assembly settings, reuse the existing scene videos and narration:

```sh
node scripts/record-tutorial.mjs --assemble-only
```

Use `--scene N` to record one scene again, or `--voice voice-B` to produce a separate
full narration track and video. `--report-only` rebuilds the report without encoding.

The tutorial overlays belong to the recorder only; it does not modify either application.

## Round 144b picture-matched recording

`cues.json` splits the unchanged storyboard into short narration cues. The Round 144b
recorder verifies each visual action in Chromium, then aligns narration and subtitles to
the recorded shot-readiness times. It writes its deliverables to `results/round144b/`.

```sh
node scripts/record-tutorial-b.mjs --dry-run
node scripts/record-tutorial-b.mjs --audio-only
node scripts/record-tutorial-b.mjs --record-only --scene 5
node scripts/record-tutorial-b.mjs --assemble-only
```

The contact-sheet step requires Python with Pillow and NumPy. It writes one frame per
second, two-second/twelve-frame contact sheets with timestamps, per-frame narration and
visual assertions, and measured unchanged stretches. A production run fails if any cue
lacks a visual assertion or any contact-sheet frame is marked no. Applications are not
modified.

## Round 144c-prep normal-speed draft

The Round 144c recorder uses voice A at Piper's normal `--length-scale 1.0`, a 24 px
black arrow cursor with a white outline, real deselection, fitted model changes, and a
freshly generated Bolza ending. Its deliverables are in `results/round144c-prep/`.
Chromium's initial blank page is trimmed scene by scene. The contact-sheet audit parks
the cursor while idle and fails narrated unchanged stretches over four seconds, any
unchanged stretch over six seconds, a video over five minutes, or an MP4 over 50 MiB.

```sh
node scripts/record-tutorial-c.mjs --dry-run
node scripts/record-tutorial-c.mjs --audio-only
node scripts/record-tutorial-c.mjs --record-only
node scripts/record-tutorial-c.mjs --assemble-only
```

`scripts/tutorial-video-check.py` numerically checks the first loaded-app frame and the
last full-size frame. `scripts/tutorial-contact-sheets-c.py` writes the two-second
contact sheets, sentence/picture lists, and per-scene measured holds. The MP4, SRT,
JPG/Markdown sheets, JSON checks, and report are the review evidence; WebM and the
one-second PNG frames are local intermediates.
