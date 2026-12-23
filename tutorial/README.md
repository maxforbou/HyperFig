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
node scripts/record-tutorial.mjs --voice voice-A --length-scale 2.1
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
