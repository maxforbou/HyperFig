# Round 144d dry-run notes

The dry run used real mouse and keyboard input in Chromium on the current app, starting from an empty disk. No scene file was loaded and no application file was changed.

## Result

Stopped at step 3.3. Steps 1 through 3.2 worked as written, including the geodesic, Point A, the dropped perpendicular, the closed polygon with intersection and on-line snapping, all three interior angles (including π/2), and area/perimeter/angle sum.

The blocking step is **3.3, “With Measure still chosen, click two points for a distance: A, then the foot.”** After those two clicks, the app does not finish the distance measurement. Its exact prompt is:

> Click a third point for the angle at the second, or press Enter for the distance

No Enter or third click was performed, because the storyboard says to stop rather than improvise.

Steps 3.3–7.3 remain unperformed. In particular, the hidden-foot label, distance deletion, Objects-eye toggles, JSON save and LaTeX document were not exercised.

A separate source-code inspection (not a completed dry-run step) shows that the picture-only TikZ download is currently hard-coded as `hyperfig-figure.tex` in `src/hyperfig/app/42-export-files.js`, so the storyboard's requested `triangle.tex` name would need an amended instruction or an app change. This did not cause the early stop; step 3.3 caused it.

No video, SRT, contact sheets, `paper.tex` or final `triangle.tex` was produced.
