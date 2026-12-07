FIRST in this round (own commit) — standard LaTeX colours (owner decision; verified 24bb148 purple theme with teal selection, thanks):
- New default drawing colours: main lines black; construction gray; hypercycles/horocycles (accent) blue; measurements red!70!black; default fills use the object's colour as before. Applies to new figures and to the default style definitions; saved figures keep their stored colours (only scenes without explicit colours pick up the new defaults — say how you handle legacy files whose styles hold the old defaults: keep them as saved).
- Default swatch palette: black, red, blue, green!60!black, orange, violet, gray, white (in this order), shown with their xcolor names as tooltips. Keep the other preset palettes if they exist.
- Colour editing: next to the native colour picker add a text field accepting a hex code (#1F77B4 / 1f77b4) or an xcolor expression from the base set and mixes (black, red, blue, green!60!black, red!70!black, gray!50 …), and a row of the 8 most recently used colours (per browser, localStorage).
- TikZ export: write colours by xcolor name when the colour equals a base colour or a simple mix (store the expression the user chose; otherwise match exactly), e.g. draw=blue, fill=green!60!black, instead of {rgb,255:…}. SVG keeps hex. The sty/preamble needs no extra packages beyond xcolor's defaults.
- Docs: the palette, the hex/xcolor field, and named colours in TikZ.
Tests: defaults for a new scene; palette order; hex and xcolor input parsing (including invalid input message); recent colours; TikZ contains "draw=blue" for a default hypercycle and "red!70!black" for a measurement; legacy scene unchanged.

THEN:

Round 50 — new features (owner decision; do after round 49).

A. Parameters with sliders.
- Named parameters (e.g. t, L, θ) in a "Parameters" section of the side panel: name, value, min, max, step, unit (length / angle / number), and a slider; value editable as an exact expression.
- Any numeric field in the app (point coordinates, distances, angles, isometry parameters, tiling/grid spacings, generalized-triangle data, arc radius …) can reference parameters in its expression (e.g. "acosh(2)+t", "2*θ"). Dependent objects update live while dragging the slider (keep it smooth: recompute only what depends on the parameter).
- Play button per parameter (animate between min and max, loop / bounce, speed), and "Export frames…": N frames as a ZIP of SVGs (and PNGs if feasible offline) or a sequence of TikZ files plus a \foreach/animate-package wrapper for beamer. Say what you implemented.
- Saved in the scene JSON, undo/redo for edits (not for every slider tick — one undo step per drag).
B. Smaller items.
1. Band model as a fourth view (horizontal strip, |Im z| < π/2, geodesic through the strip's axis horizontal); model switch, shortcut M cycling, all objects drawn correctly (geodesics, circles, hypercycles, horocycles, tilings, grids), export SVG/TikZ (curves as sampled paths where no closed form, clipped to the strip).
2. PNG export (Export menu: scale 1×/2×/4×, transparent or white background), and "Copy TikZ" / "Copy SVG" to the clipboard (Export menu and the TikZ dialog).
3. Share as link: "Copy link to this figure" encodes the scene (compressed, e.g. deflate + base64url in the URL hash); opening the link loads the scene (ask before replacing a non-empty scene). Warn if the link is very long.
4. Exact display option for value labels: per measurement (inspector) and as a default in Settings — "decimal / exact when possible" (e.g. acosh 2, log 3, π/3, 9/10), in canvas, SVG and TikZ (TeX: \operatorname{arccosh} 2, \log 3, \frac{\pi}{3}); decimals still used when no exact form is known.
Docs for all. Tests: parameter references and live update, save/load, frames export count; band model geodesic check (image of a disk geodesic is a curve with the right endpoints at ±∞ or on the boundary lines); PNG size; link round trip; exact labels. Run both suites, regenerate docs, commit by topic and push, report.
