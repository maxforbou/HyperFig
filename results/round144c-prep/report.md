# Round 144c-prep5 tutorial report

Commit: fe0a45b821b539abc1fe0ee101851f0c8b433a75
CI run: https://github.com/maxforbou/HyperFig/actions/runs/51609571329 (success)
Voice used for the full video: voice-A (en_US-lessac-medium)
Total length: 273.736 seconds (4:33)
tutorial.mp4: 15950638 bytes
tutorial.webm: 17425431 bytes
Format: 1600×900 recorded, 1920×1080, 30 fps, H.264/AAC and WebM/Opus.
Subtitles: 49 independent narration cues; longest 4.040 s; at most two lines of 42 characters.
HyperTrig visible for 12.200 s.

## Scenes and measured holds

Unchanged stretches are measured from one frame per second with the cursor parked; a frame is visually unchanged only when mean absolute RGB change is below 0.02/255 and fewer than 0.1% of pixels differ. Narrated holds over 4 s and any hold over 6 s fail the audit.

| Scene | Start | End | Longest unchanged (s) | Longest narrated (s) | Shown |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 0.000 s | 17.675 s | 2.000 | 2.000 | Exact tiling, Export choices, and offline documentation. |
| 2 | 17.675 s | 57.625 s | 3.000 | 3.000 | Points, segments, linked measurements, a vertex drag, and an exact coordinate expression. |
| 3 | 57.625 s | 81.102 s | 0.000 | 0.000 | The same triangle in Disk, Half-plane, Band, and Klein. |
| 4 | 81.102 s | 109.266 s | 2.000 | 2.000 | Construction gallery, three linked 2π/7 polygon copies, and Alt-drag. |
| 5 | 109.266 s | 182.364 s | 2.000 | 2.000 | III, IIU, UUU with a mode toggle, crossed redraw, and HyperTrig values and identities. |
| 6 | 182.364 s | 203.447 s | 2.000 | 2.000 | Normal-style radius tilings and a {5,4} corona tiling. |
| 7 | 203.447 s | 248.510 s | 3.000 | 3.000 | Lettered Bolza pairings, twelve visible systoles, library choices, and a custom glued pair. |
| 8 | 248.510 s | 266.538 s | 1.000 | 1.000 | TikZ dialog, compiled PDF beside SVG, and both cheat-sheet pages. |
| 9 | 266.538 s | 273.562 s | 1.000 | 1.000 | Bolza systoles and the closing links. |

## Cue alignment

Each visual readiness time is converted from wall time to the recorded video timeline. Every introduced shot must begin within 0.3 s of its narration cue.

| Scene | Cue | Introduced shot | Visual ready (s) | Narration starts (s) | Delta (s) |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | s1c1 | opening tiling | 0.000 | 0.250 | 0.250 |
| 1 | s1c2 | opening export choices | 5.829 | 6.079 | 0.250 |
| 1 | s1c3 | one file | 11.752 | 12.002 | 0.250 |
| 1 | s1c4 | offline help | 13.867 | 14.117 | 0.250 |
| 2 | s2c1 | three points | 23.830 | 24.080 | 0.250 |
| 2 | s2c2 | three segments | 34.672 | 34.922 | 0.250 |
| 2 | s2c3 | polygon measurements | 37.758 | 38.008 | 0.250 |
| 2 | s2c4 | vertex drag | 41.684 | 41.934 | 0.250 |
| 2 | s2c5 | measurements follow | 43.897 | 44.147 | 0.250 |
| 2 | s2c6 | exact coordinate field | 48.284 | 48.534 | 0.250 |
| 2 | s2c7 | exact coordinate value | 53.748 | 53.998 | 0.250 |
| 3 | s3c1 | disk model | 61.447 | 61.697 | 0.250 |
| 3 | s3c2 | half-plane model | 68.303 | 68.553 | 0.250 |
| 3 | s3c3 | band model | 73.459 | 73.709 | 0.250 |
| 3 | s3c4 | Klein model | 78.149 | 78.399 | 0.250 |
| 4 | s4c1 | construction gallery | 81.966 | 82.216 | 0.250 |
| 4 | s4c2 | construction gallery | 85.745 | 85.995 | 0.250 |
| 4 | s4c3 | construction tools | 92.318 | 92.568 | 0.250 |
| 4 | s4c4 | select polygon and isometry | 95.384 | 95.634 | 0.250 |
| 4 | s4c5 | three rotation copies | 99.696 | 99.946 | 0.250 |
| 4 | s4c6 | Alt-drag plane | 104.854 | 105.104 | 0.250 |
| 5 | s5c1 | III quantities | 111.585 | 111.835 | 0.250 |
| 5 | s5c2 | III angles | 117.895 | 118.145 | 0.250 |
| 5 | s5c3 | IIU quadrilateral | 122.983 | 123.233 | 0.250 |
| 5 | s5c4 | IIU right angles | 127.306 | 127.556 | 0.250 |
| 5 | s5c5 | IIU perpendicular | 132.868 | 133.118 | 0.250 |
| 5 | s5c6 | UUU hexagon and toggle | 140.457 | 140.707 | 0.250 |
| 5 | s5c7 | tick Crossed | 150.817 | 151.067 | 0.250 |
| 5 | s5c8 | HyperTrig III input | 164.120 | 164.370 | 0.250 |
| 5 | s5c9 | HyperTrig III values | 173.277 | 173.527 | 0.250 |
| 5 | s5c10 | HyperTrig identities | 177.652 | 177.902 | 0.250 |
| 6 | s6c1 | normal tiling style | 183.281 | 183.531 | 0.250 |
| 6 | s6c2 | radius control | 191.030 | 191.280 | 0.250 |
| 6 | s6c3 | radius 2.5 | 195.559 | 195.809 | 0.250 |
| 6 | s6c4 | corona control and 5 4 tiling | 200.591 | 200.841 | 0.250 |
| 7 | s7c1 | Bolza coloured pairings | 208.420 | 208.670 | 0.250 |
| 7 | s7c2 | Bolza letters | 212.702 | 212.952 | 0.250 |
| 7 | s7c3 | Bolza letters | 217.226 | 217.476 | 0.250 |
| 7 | s7c4 | twelve systoles | 224.704 | 224.954 | 0.250 |
| 7 | s7c5 | surface library | 229.131 | 229.381 | 0.250 |
| 7 | s7c6 | library genus range | 232.849 | 233.099 | 0.250 |
| 7 | s7c7 | library genus range | 238.755 | 239.005 | 0.250 |
| 7 | s7c8 | custom octagon glued pair | 245.120 | 245.370 | 0.250 |
| 8 | s8c1 | TikZ dialog | 249.087 | 249.337 | 0.250 |
| 8 | s8c2 | TikZ PDF and SVG choice | 256.019 | 256.269 | 0.250 |
| 8 | s8c3 | cheat sheet page one | 260.326 | 260.576 | 0.250 |
| 8 | s8c4 | cheat sheet page two | 263.090 | 263.340 | 0.250 |
| 9 | s9c1 | closing Bolza systoles | 268.835 | 269.085 | 0.250 |
| 9 | s9c2 | closing links | 271.844 | 272.094 | 0.250 |

## Systoles, labels, and application findings

On main 5c1f8ea, the Bolza work uses Group → Working domain rather than selecting the octagon. Scene 7 shows the lettered pairings and then twelve visible systoles, all with source length 3.057141838961995 within 1e-8. Scene 9 loads bolza-systoles.json, freshly generated by the same UI route in the non-recording preparation page, so the closing opens directly on the finished systoles with no selection or regeneration on camera.

The two stray 1 labels on the custom octagon were the numeric identifiers of its one glued side pair, drawn once on each paired side. Group → Labels → Letters replaces them with a/a⁻¹; the remaining six sides are unpaired. No application source was changed.

App limitation (reproduce on 5c1f8ea): open tutorial/scenes/bolza.json, choose Group → Labels → Letters, then Escape. The eight paired sides have the correct a/a⁻¹ through d/d⁻¹ labels, but all use the domain's ordinary style. The pair-specific coloured glue guide in drawCustomGlueGuide applies only to preset=custom and only while its polygon/domain is selected. Thus the draft shows the deselected Bolza pairings by letters, not pair-specific colours. Adding coloured pair guides to preset domains would require an app change and is left for a later app round.

## Prep5 corrections

Prepared scenes remove blank canvases and preview-only narration. Every cue ends with selected objects, pending steps and hover/snap highlights cleared. DOM-control clicks use a safe menu-bar lane, with no global CSS that hides the app hover feedback. A one-second recorder sampler asserts selected.size === 0 and counts every canvas hover-highlight element outside allowed object actions. The custom polygon caption changes at the start of its cue. Cue readiness is converted to the recorded video timeline, and every shot/narration delta is capped at 0.3 s.

Round 148 (5c1f8ea) is merged. The export scene checks concrete, non-variable standalone-SVG boundary strokes. Its SVG is clipped to the disk boundary with the same proportional margin as the compiled PDF, then both images are normalized to 900×900 pixels before being shown in identical 722×730 boxes. The closing caption switches before the free-and-open-source narration.

## Contact sheets

12 sheets, twelve frames per sheet, one frame every two seconds. Each companion list records the narration and visual assertion for every frame. Frames marked no: 0.

No application source or behaviour was changed.

## Local verification

- HyperFig: 382 checks passed, 1 failed in the full run; the pre-existing Group-tab interaction failure passed individually (1/0).
- HyperTrig: 119 passed, 0 failed.
- Media validation: 1920×1080 at 30 fps; 49 subtitle cues; 12 contact sheets and 137 frame rows; 0 rows marked no; endpoint check passed.
- Hover audit: zero unexpected selected samples and zero hover elements outside allowed object actions, counted regardless of CSS display. No hover-suppression CSS is installed.
- Cue alignment: every introduced shot has delta 0.250 s; maximum allowed 0.300 s. See `cue-alignment.json` and the full table above.
- Scene 8 holds the PDF/SVG comparison through cue 45 and introduces the cheat sheet with cue 46.
