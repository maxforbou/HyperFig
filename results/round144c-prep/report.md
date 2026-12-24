# Round 144c-prep tutorial report

Commit: 4501bb99b5e6a4c65223d3d094d10e47c8affbda
CI run: https://github.com/maxforbou/HyperFig/actions/runs/51515799999 (success)
Voice used for the full video: voice-A (en_US-lessac-medium)
Total length: 234.839 seconds (3:54)
tutorial.mp4: 22086356 bytes
tutorial.webm: 22389864 bytes
Format: 1600×900 recorded, 1920×1080, 30 fps, H.264/AAC and WebM/Opus.
Subtitles: 49 independent narration cues; longest 4.052 s; at most two lines of 42 characters.
HyperTrig visible for 8.214 s.

## Scenes and measured holds

Unchanged stretches are measured from one frame per second with the cursor parked; a frame is visually unchanged only when mean absolute RGB change is below 0.02/255 and fewer than 0.1% of pixels differ. Narrated holds over 4 s and any hold over 6 s fail the audit.

| Scene | Start | End | Longest unchanged (s) | Longest narrated (s) | Shown |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 0.000 s | 17.341 s | 1.000 | 1.000 | Exact tiling, Export choices, and offline documentation. |
| 2 | 17.341 s | 51.105 s | 0.000 | 0.000 | Points, segments, linked measurements, a vertex drag, and an exact coordinate expression. |
| 3 | 51.105 s | 66.708 s | 0.000 | 0.000 | The same triangle in Disk, Half-plane, Band, and Klein. |
| 4 | 66.708 s | 91.090 s | 2.000 | 2.000 | Construction gallery, three linked 2π/7 polygon copies, and Alt-drag. |
| 5 | 91.090 s | 143.734 s | 1.000 | 0.000 | III, IIU, UUU with a mode toggle, crossed redraw, and HyperTrig values and identities. |
| 6 | 143.734 s | 177.177 s | 0.000 | 0.000 | Normal-style radius tilings and a {5,4} corona tiling. |
| 7 | 177.177 s | 207.327 s | 0.000 | 0.000 | Lettered Bolza pairings, twelve visible systoles, library choices, and a custom glued pair. |
| 8 | 207.327 s | 222.580 s | 1.000 | 1.000 | TikZ dialog, compiled PDF beside SVG, and both cheat-sheet pages. |
| 9 | 222.580 s | 234.561 s | 2.000 | 2.000 | Bolza systoles and the closing links. |

## Systoles, labels, and application findings

Scenes 7 and 9 both generate the systoles afresh from bolza.json on main 2914349: select the Bolza domain in Objects, open Group, choose Show all systoles, wait for twelve objects, press Escape, choose Select, then Fit. The recorder checks twelve resolved visible pieces and twelve source lengths equal to 3.057141838961995 within 1e-8. The old bolza-systoles.json is not replayed.

The two stray 1 labels on the custom octagon were the numeric identifiers of its one glued side pair, drawn once on each paired side. Group → Labels → Letters replaces them with a/a⁻¹; the remaining six sides are unpaired. No application source was changed.

App limitation (reproduce on 2914349): open tutorial/scenes/bolza.json, choose Group → Labels → Letters, then Escape. The eight paired sides have the correct a/a⁻¹ through d/d⁻¹ labels, but all use the domain's ordinary style. The pair-specific coloured glue guide in drawCustomGlueGuide applies only to preset=custom and only while its polygon/domain is selected. Thus the draft shows the deselected Bolza pairings by letters, not pair-specific colours. Adding coloured pair guides to preset domains would require an app change and is left for Round 147 or a later app round.

## Contact sheets

10 sheets, twelve frames per sheet, one frame every two seconds. Each companion list records the narration and visual assertion for every frame. Frames marked no: 0.

No application source or behaviour was changed.

## Local verification

- App baseline: origin/main 2914349c9edf73d851f03f8176f6cd8ed588b565 (Round 147 merged).
- HyperFig: 382 checks passed, 0 failed.
- HyperTrig: 119 passed, 0 failed.
- Media validation: 1920×1080 at 30 fps; 49 subtitle cues; 10 contact sheets and 118 frame rows; 0 rows marked no; endpoint check passed.
- `validation.json`, `visual-report.json`, and `endpoint-report.json` contain the machine-readable audit results.
