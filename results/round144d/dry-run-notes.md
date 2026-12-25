# Round 144d amendment 1 dry-run notes

The amended draft was run from an empty disk with real mouse and keyboard input. No scene file was loaded and no application file was changed.

## Result

Stopped at amended step 3.3. Steps 1, 2.1–2.3, the new Point at distance step 2.4, the new polygon step 2.5, 3.1 and 3.2 worked.

For step 2.4, the foot initially competed with the perpendicular in the hit test. Clicking the intended geodesic away from the foot selected the correct line. Accepting the native “Positive direction along the geodesic?” confirmation placed the new point to the right of the foot at exact distance 1. The polygon closed with that point, A and the intersection foot, and all three interior angles included π/2.

The blocking step is still **3.3**, now measuring the distance from the foot to the exact-distance point. After those two clicks, the app does not finish the distance measurement. Its exact prompt is:

> Click a third point for the angle at the second, or press Enter for the distance

No Enter or third click was performed, because the storyboard says to stop rather than improvise.

Steps 3.3–7.3 remain unperformed. No video, SRT, contact sheets, `paper.tex` or final `triangle.tex` was produced.

A separate source-code inspection (not a completed dry-run step) shows that the picture-only TikZ download remains hard-coded as `hyperfig-figure.tex` in `src/hyperfig/app/42-export-files.js`, while the storyboard says `triangle.tex`. This did not cause the early stop; amended step 3.3 caused it.
