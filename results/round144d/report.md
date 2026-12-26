## Round 144d

**Status:** final dry run and recording complete. The commit containing this report is the new `round-144d` recording commit; its hash is reported in chat. Round 154 main `d6fbcc49ee744a9cb11ed7380ff81502217e58dc` is merged locally as `82e20b9`.

### Video

- **Path:** `results/round144d/tutorial.mp4`
- **Length:** **266.500 seconds (4:26.500)**
- **Size:** 10,389,696 bytes
- **Format:** 1920×1080, 30 fps, H.264 video with AAC audio
- **Narration:** `tutorial.srt`, 22 ordered, non-overlapping cues using `en_US-lessac-medium`
- **Pacing:** 1.5-second chapter cards; every measured result hold is at least 3 seconds; shortest is **3.143 seconds**
- **Review:** eight three-second contact sheets in `sheets/`, plus per-step frames in `frames/steps/`
- **Media validation:** full MP4 decode passed; `media-validation.json` records the stream and hold checks

### Dry run and changed steps

All 22 steps passed with real mouse and keyboard input before recording. No native browser dialog occurred in either the dry run or the recording.

- **2.4:** the app shows `This way` and `Other way`. The cursor clicks `This way`; the caption is exactly “Pick a direction along the geodesic; the new point appears there.” B lies on the original geodesic with off-line error `3.4326750528890636e-17`.
- **3.3:** the exact prompt offers Enter for distance; Enter creates a measurement of 1.
- **6.1 and 6.2:** both in-app label editors show live KaTeX previews before Enter applies `$A$` and `$H$`.
- **7.1:** the scene name is `triangle`; Tab leaves the field and Ctrl+S downloads `triangle.json`.
- **7.2:** Output `tikzpicture only`, Size `width`, and `0.6\linewidth` produce `hyperfig-figure.tex`.
- **7.3:** the visible `\ensuremath{A}` is edited to `\ensuremath{A_0}`, not a comment. `paper.tex` uses only `\usepackage{tikz}` and compiles to `paper.pdf`. The PDF visibly contains $A_0$.
- **Paper inspection:** the earlier lower-right angle/distance overlap is gone. No Tidy labels step was added or used.
- **7.4:** Export shows SVG and PNG; Help provides Documentation.

The pre-recording dry-run output is `dry-run-final.log`, `dry-run-final.json` and `dry-run-final-steps.md`. The successful recording and assembly output is `recording.log`; measured chapter starts, ends and holds are in `steps.md` and `dry-run.json`.

### Inspected frames

All eight final recording frames were opened and inspected. Cursor position, captions, editors, previews and settings match the on-screen steps.

| Step | Frame | Verified content |
| --- | --- | --- |
| 2.4 | `frames/02-4-direction-ghost.jpg` | Cursor on `This way`; `Other way`; approved direction caption |
| 3.3 | `frames/03-3-distance-prompt.jpg` | Cursor on B; exact Enter-for-distance prompt |
| 6.1 | `frames/06-1-label-A-preview.jpg` | In-app `$A$` editor and live KaTeX preview |
| 6.2 | `frames/06-2-label-H-preview.jpg` | In-app `$H$` editor and live KaTeX preview |
| 7.1 | `frames/07-1-scene-name.jpg` | `triangle` typed; Tab / Ctrl+S path and caption |
| 7.2 | `frames/07-2-tikz-width.jpg` | Picture-only output, width size and `0.6\linewidth` |
| 7.3 | `frames/07-3-paper.jpg` | TikZ-only paper with $A_0$; no lower-right overlap |
| 7.4 | `frames/07-4-export-menu.jpg` | SVG, PNG and other Export choices with the final figure |

### Checks and scope

`node --check` passes for all three recorder modules. Formatting and `scripts/check-budgets.mjs` pass. Subtitle intervals and the exact 2.4 caption were checked programmatically. No application source was edited for the recorder. The main checkout was not modified. No PR or merge was created.
