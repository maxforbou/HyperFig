# Round 144c-prep6 tutorial report

Commit: bfb253128e5dc0cc1bd271b025ad81e4c52029b7
CI run: https://github.com/maxforbou/HyperFig/actions/runs/51643175057 (success)
Voice used for the full video: voice-A (en_US-lessac-medium)
Total length: 197.761 seconds (3:17)
tutorial.mp4: 14499592 bytes
tutorial.webm: 15250930 bytes
Format: 1600×900 recorded, 1920×1080, 30 fps, H.264/AAC and WebM/Opus.
Subtitles: 49 independent narration cues; longest 4.040 s; at most two lines of 42 characters.
HyperTrig visible for 14.523 s.

## Scenes and measured holds

Unchanged stretches are measured from one frame per second with the cursor parked; a frame is visually unchanged only when mean absolute RGB change is below 0.02/255 and fewer than 0.1% of pixels differ. Narrated holds over 4 s and any hold over 6 s fail the audit.

| Scene | Start | End | Longest unchanged (s) | Longest narrated (s) | Shown |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 0.000 s | 16.159 s | 2.000 | 2.000 | Exact tiling, Export choices, and offline documentation. |
| 2 | 16.159 s | 43.658 s | 2.000 | 1.000 | Points, segments, linked measurements, a vertex drag, and an exact coordinate expression. |
| 3 | 43.658 s | 59.935 s | 1.000 | 1.000 | The same triangle in Disk, Half-plane, Band, and Klein. |
| 4 | 59.935 s | 79.226 s | 1.000 | 0.000 | Construction gallery, three linked 2π/7 polygon copies, and Alt-drag. |
| 5 | 79.226 s | 133.189 s | 3.000 | 2.000 | III, IIU, UUU with a mode toggle, crossed redraw, and HyperTrig values and identities. |
| 6 | 133.189 s | 150.316 s | 2.000 | 0.000 | Normal-style radius tilings and a {5,4} corona tiling. |
| 7 | 150.316 s | 176.893 s | 2.000 | 2.000 | Lettered Bolza pairings, twelve visible systoles, library choices, and a custom glued pair. |
| 8 | 176.893 s | 192.031 s | 1.000 | 1.000 | TikZ dialog, compiled PDF beside SVG, and both cheat-sheet pages. |
| 9 | 192.031 s | 197.583 s | 1.000 | 1.000 | Bolza systoles and the closing links. |

## Cue alignment

Each visual readiness time is converted from wall time to the recorded video timeline. Every introduced shot must begin within 0.3 s of its narration cue.

Narration timing is fixed to 4c81091: maximum start deviation 0.000 s, maximum end deviation 0.000 s. The longest silence is 7.245 s after cue 28, matching the reference's 7.245 s after cue 28.

| Scene | Cue | Introduced shot | Visual ready (s) | Narration starts (s) | Delta (s) | Start deviation (s) | End deviation (s) |
| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | s1c1 | opening tiling | 0.519 | 0.750 | 0.231 | 0.000 | 0.000 |
| 1 | s1c2 | opening export choices | 5.878 | 5.895 | 0.017 | 0.000 | 0.000 |
| 1 | s1c3 | one file | 10.831 | 10.680 | -0.151 | 0.000 | 0.000 |
| 1 | s1c4 | offline help | 11.726 | 12.601 | 0.875 | 0.000 | 0.000 |
| 2 | s2c1 | three points | 22.341 | 21.433 | -0.908 | 0.000 | 0.000 |
| 2 | s2c2 | three segments | 30.250 | 29.587 | -0.663 | 0.000 | 0.000 |
| 2 | s2c3 | polygon measurements | 32.002 | 32.020 | 0.018 | 0.000 | 0.000 |
| 2 | s2c4 | vertex drag | 34.181 | 33.721 | -0.460 | 0.000 | 0.000 |
| 2 | s2c5 | measurements follow | 34.743 | 35.004 | 0.261 | 0.000 | 0.000 |
| 2 | s2c6 | exact coordinate field | 37.574 | 37.633 | 0.059 | 0.000 | 0.000 |
| 2 | s2c7 | exact coordinate value | 40.432 | 40.031 | -0.401 | 0.000 | 0.000 |
| 3 | s3c1 | disk model | 46.987 | 46.897 | -0.090 | 0.000 | 0.000 |
| 3 | s3c2 | half-plane model | 50.119 | 50.015 | -0.104 | 0.000 | 0.000 |
| 3 | s3c3 | band model | 52.322 | 52.217 | -0.105 | 0.000 | 0.000 |
| 3 | s3c4 | Klein model | 54.900 | 54.830 | -0.070 | 0.000 | 0.000 |
| 4 | s4c1 | construction gallery | 60.234 | 60.685 | 0.451 | 0.000 | 0.000 |
| 4 | s4c2 | construction gallery | 63.740 | 64.048 | 0.308 | 0.000 | 0.000 |
| 4 | s4c3 | construction tools | 67.982 | 68.666 | 0.684 | 0.000 | 0.000 |
| 4 | s4c4 | select polygon and isometry | 70.330 | 70.095 | -0.235 | 0.000 | 0.000 |
| 4 | s4c5 | three rotation copies | 72.429 | 72.481 | 0.052 | 0.000 | 0.000 |
| 4 | s4c6 | Alt-drag plane | 75.807 | 75.064 | -0.743 | 0.000 | 0.000 |
| 5 | s5c1 | III quantities | 81.415 | 81.195 | -0.220 | 0.000 | 0.000 |
| 5 | s5c2 | III angles | 86.823 | 86.261 | -0.562 | 0.000 | 0.000 |
| 5 | s5c3 | IIU quadrilateral | 89.338 | 89.335 | -0.003 | 0.000 | 0.000 |
| 5 | s5c4 | IIU right angles | 92.635 | 92.981 | 0.346 | 0.000 | 0.000 |
| 5 | s5c5 | IIU perpendicular | 97.699 | 97.747 | 0.048 | 0.000 | 0.000 |
| 5 | s5c6 | UUU hexagon and toggle | 103.959 | 104.096 | 0.137 | 0.000 | 0.000 |
| 5 | s5c7 | tick Crossed | 109.320 | 109.302 | -0.018 | 0.000 | 0.000 |
| 5 | s5c8 | HyperTrig III input | 118.669 | 118.660 | -0.009 | 0.000 | 0.000 |
| 5 | s5c9 | HyperTrig III values | 123.400 | 123.186 | -0.214 | 0.000 | 0.000 |
| 5 | s5c10 | HyperTrig identities | 124.944 | 125.734 | 0.790 | 0.000 | 0.000 |
| 6 | s6c1 | normal tiling style | 133.543 | 133.939 | 0.396 | 0.000 | 0.000 |
| 6 | s6c2 | radius control | 141.667 | 142.253 | 0.586 | 0.000 | 0.000 |
| 6 | s6c3 | radius 2.5 | 145.007 | 144.767 | -0.240 | 0.000 | 0.000 |
| 6 | s6c4 | corona control and 5 4 tiling | 147.932 | 147.710 | -0.222 | 0.000 | 0.000 |
| 7 | s7c1 | Bolza coloured pairings | 154.331 | 154.490 | 0.159 | 0.000 | 0.000 |
| 7 | s7c2 | Bolza letters | 157.379 | 157.700 | 0.321 | 0.000 | 0.000 |
| 7 | s7c3 | Bolza letters | 160.480 | 160.562 | 0.082 | 0.000 | 0.000 |
| 7 | s7c4 | twelve systoles | 163.111 | 163.072 | -0.039 | 0.000 | 0.000 |
| 7 | s7c5 | surface library | 165.760 | 165.818 | 0.058 | 0.000 | 0.000 |
| 7 | s7c6 | library genus range | 168.435 | 169.156 | 0.721 | 0.000 | 0.000 |
| 7 | s7c7 | library genus range | 172.279 | 171.994 | -0.285 | 0.000 | 0.000 |
| 7 | s7c8 | custom octagon glued pair | 173.781 | 173.753 | -0.028 | 0.000 | 0.000 |
| 8 | s8c1 | TikZ dialog | 177.398 | 177.643 | 0.245 | 0.000 | 0.000 |
| 8 | s8c2 | TikZ PDF and SVG choice | 182.594 | 182.714 | 0.120 | 0.000 | 0.000 |
| 8 | s8c3 | cheat sheet page one | 186.226 | 186.447 | 0.221 | 0.000 | 0.000 |
| 8 | s8c4 | cheat sheet page two | 188.610 | 188.833 | 0.223 | 0.000 | 0.000 |
| 9 | s9c1 | closing Bolza systoles | 194.087 | 193.845 | -0.242 | 0.000 | 0.000 |
| 9 | s9c2 | closing links | 195.606 | 196.115 | 0.509 | 0.000 | 0.000 |

## Systoles, labels, and application findings

On main 5c1f8ea, the Bolza work uses Group → Working domain rather than selecting the octagon. Scene 7 shows the lettered pairings and then twelve visible systoles, all with source length 3.057141838961995 within 1e-8. Scene 9 loads bolza-systoles.json, freshly generated by the same UI route in the non-recording preparation page, so the closing opens directly on the finished systoles with no selection or regeneration on camera.

The two stray 1 labels on the custom octagon were the numeric identifiers of its one glued side pair, drawn once on each paired side. Group → Labels → Letters replaces them with a/a⁻¹; the remaining six sides are unpaired. No application source was changed.

App limitation (reproduce on 5c1f8ea): open tutorial/scenes/bolza.json, choose Group → Labels → Letters, then Escape. The eight paired sides have the correct a/a⁻¹ through d/d⁻¹ labels, but all use the domain's ordinary style. The pair-specific coloured glue guide in drawCustomGlueGuide applies only to preset=custom and only while its polygon/domain is selected. Thus the draft shows the deselected Bolza pairings by letters, not pair-specific colours. Adding coloured pair guides to preset domains would require an app change and is left for a later app round.

## Prep6 corrections

Narration uses the exact cue start and end times from 4c81091. Actions are fitted to those cues with short travel and no serialization that adds silence. Scene changes must be within 0.3 s of their introducing cue; ordinary actions may lead or trail by 1 s. The PDF/SVG comparison remains through cue 45 and the cheat sheet starts with cue 46. No global hover-suppression CSS is installed, and hover elements are counted regardless of display.

Round 148 (5c1f8ea) is merged. The export scene checks concrete, non-variable standalone-SVG boundary strokes. Its SVG is clipped to the disk boundary with the same proportional margin as the compiled PDF, then both images are normalized to 900×900 pixels before being shown in identical 722×730 boxes. The closing caption switches before the free-and-open-source narration.

## Contact sheets

9 sheets, twelve frames per sheet, one frame every two seconds. Each companion list records the narration and visual assertion for every frame. Frames marked no: 0.

No application source or behaviour was changed.

## Local verification

- HyperFig: 382 checks passed, 1 failed in the full run. The exact test was `Round 105 Group type uses resolved generators and updates custom orientability`; its first isolated rerun also failed, and the next isolated rerun passed (1/0).
- HyperTrig: 119 passed, 0 failed.
- Media validation: 1920×1080 at 30 fps; 49 subtitle cues; 9 contact sheets and 99 frame rows; 0 rows marked no; endpoint check passed.
- Narration: maximum start deviation 0.000 s and maximum end deviation 0.000 s from 4c81091. Total duration is 197.761 s, 0.049 s from the reference total.
- Silence: longest 7.245 s after cue 28, identical to 4c81091.
- Selection/hover: zero unexpected selected samples and zero hover elements outside allowed actions, counted regardless of CSS display.
- Scene changes are within 0.3 s of their introducing cues; ordinary actions are within 1 s.
