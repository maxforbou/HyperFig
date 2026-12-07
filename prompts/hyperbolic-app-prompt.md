# Build a single-file web app for drawing precise figures in 2D hyperbolic geometry

You are building a drawing application for 2D hyperbolic geometry (H^2), in the spirit of a mix of **GeoGebra** (live, draggable dynamic geometry) and **ipe** (modal precision drawing tools, snapping, layers, stylesheets, clean vector export for LaTeX papers). The app is for making accurate pictures for research, teaching, and inclusion in math papers.

## Context: related tools, and how this app must differ

Do NOT re-skin an existing tool or copy the macro-based approach; the goal is the intersection below, which nothing currently provides:

- **GeoGebra** has no native hyperbolic mode. Existing support is custom macro *tool packages* (e.g. `PoincareModel.ggb`, or the "Basic hyperbolic tools" activity on geogebra.org, malinc.se/noneuclidean) built from Euclidean primitives with `If`/`IsDefined` patches to survive dragging. Values are plain decimals, and GeoGebra's TikZ export would emit the Euclidean auxiliary objects, not semantic hyperbolic objects. This app must have a real hyperbolic object model (sections 2-6), not macros over Euclidean ones.
- **NonEuclid** (free Java app, Univ. of New Mexico) does ruler-and-compass constructions in the Poincaré disk and upper half-plane, but it is a legacy applet with image-only export, no horocycles/hypercycles, no formula input.
- **Cinderella** (Kortenkamp/Richter-Gebert, free since 2019) has a genuine native Poincaré-disk mode with true hyperbolic distance/angle measures and automatic proving — the closest competitor on native geometry. But it is a heavyweight desktop app without the ipe-style drawing workflow (modal tools, snapping, layers, stylesheets), and TikZ output exists only via the KeTCindy plugin plus hand-written CindyScript. This app must be lighter and web-native.
- **luahyperbolic** (CTAN package, LuaLaTeX) draws geodesics, circles, horocycles, hypercycles into TikZ with Lua-side computation — the closest competitor on TikZ. But it is not interactive: every figure is coded. This app must be interactive AND export first-class TikZ.
- Assorted small JS demos (e.g. the `hyperbolic-canvas` npm library, whose own README says it "prioritizes visualization over precise mathematical calculation") are visualization-only.

Required differentiators of THIS app: one self-contained offline HTML file; live GeoGebra-style dragging over a real dependency graph; ipe-style modal tools, snapping, layers, stylesheets; exact formula input with symbolic values kept symbolic (`ln(2)` stays `ln 2`) and exported as LaTeX formulas; first-class TikZ (with macro preamble) / SVG / PDF / JSON export; horocycles, hypercycles, common perpendicular with geodesic-to-geodesic distance, and {p,q} tessellations.

## 1. Deliverable and stack

- Deliver **one self-contained `.html` file**: HTML + CSS + vanilla JavaScript, all inline. No frameworks, no build step, no network requests, no CDN dependencies. It must run offline by double-clicking the file.
- Render with **SVG** (crisp vector graphics at any zoom, easy export).
- Internal state is a plain JavaScript object model. Save/load the scene as **JSON**.
- Everything lives in that one file so it can be shared by link or email.
- **Platform decision (browser-first, wrapper-ready)**: the deliverable is the single HTML file above — do NOT build a standalone desktop app. However, route ALL file I/O (save/load JSON, export TikZ/SVG, optional "compile TikZ" hook) through a small `io` abstraction at the top of the script: in a browser it uses downloads and `<input type=file>`; if the same file is later wrapped in a thin desktop shell (Tauri/WebView), the wrapper injects native dialogs behind the same interface. Do not use anything that breaks under `file://`: no ES-module imports from separate files, no `fetch()` of local files, no `localStorage`-only persistence (in-memory scene state with explicit save/load; localStorage only as an optional autosave cache).

## 2. Mathematical model: Poincaré disk and upper half-plane (2D only — no 3D)

Primary view: **Poincaré disk**, the unit disk centered in the view. Metric: `ds^2 = 4|dz|^2 / (1-|z|^2)^2`.

- **Hyperbolic distance**: `d(z,w) = arcosh(1 + 2|z-w|^2 / ((1-|z|^2)(1-|w|^2)))`; equivalently `d(0,w) = 2*artanh(|w|)`.
- **Geodesics**: arcs of Euclidean circles orthogonal to the unit circle, including diameters. A Euclidean circle with center `c` and radius `r` is a geodesic iff `|c|^2 = r^2 + 1`.
- **Hyperbolic circles** (points at fixed hyperbolic distance `r` from center `c`): Euclidean circles with Euclidean center `c*(1-rho^2)/(1-|c|^2*rho^2)` and Euclidean radius `rho*(1-|c|^2)/(1-|c|^2*rho^2)`, where `rho = tanh(r/2)`.
- **Angles**: the disk model is conformal, so hyperbolic angles equal Euclidean angles between tangents.
- **Area (Gauss–Bonnet)**: hyperbolic area of an n-gon = `(n-2)*pi - (sum of interior angles)`. An ideal triangle (3 boundary vertices) has area exactly `pi`.
- **Ideal boundary**: the unit circle is drawn; ideal (boundary) points can be created and used as endpoints of geodesics.

Secondary view (toggle): **upper half-plane**. Metric `ds^2 = (dx^2+dy^2)/y^2`; geodesics are vertical rays and semicircles centered on the real axis; `d(z,w) = arcosh(1 + |z-w|^2/(2*Im(z)*Im(w)))`.

**Isometries** (orientation-preserving disk automorphisms `z -> e^{i*theta} * (z-a)/(1-conj(a)*z)`): rotation about a point, translation along a geodesic, reflection across a geodesic (orientation-reversing).

## 3. Exact quantities and formula input

Quantities can be entered as **math formulas**, not just decimals. Example: a circle radius of `ln(2)`.

- Implement a small **symbolic expression layer**: a recursive-descent parser producing expression trees. Grammar: `+ - * / ^`, parentheses, integer/decimal/rational literals (`3/4`), constants `pi`, `e`, and functions `sqrt, abs, exp, ln, log (1 or 2 args), sinh, cosh, tanh, asinh, acosh, atanh`.
- Store quantities as expression trees with constant folding and **exact rational arithmetic via BigInt** where the value is rational; keep symbolic nodes for things like `pi` or `ln(2)` (do not collapse them to decimals).
- **Display**: pretty-print the formula back (readouts, labels) — e.g. show `ln 2`, not `0.693...`.
- **Numeric evaluation** (for rendering only): evaluate the tree in double precision with `Math.*`. Higher-than-double precision is NOT required.
- **TikZ export**: emit formulas in LaTeX form (`ln` -> `\ln`, `pi` -> `\pi`, `a^b` -> `a^{b}`, `a/b` -> `\frac{a}{b}` where sensible) so exported figures show exact values.
- Formulas are accepted anywhere a quantity is: circle radius; the distance-constraint tool ("point at distance `d` from A along a geodesic"); exact angles; hypercycle distance; horocycle Busemann level; point coordinates (x and y in the current model).

## 4. Curve types: hypercycles and horocycles

- **Hypercycle (equidistant curve)**: points at fixed hyperbolic distance `d` from a base geodesic `g`. Construction: apply a disk automorphism `phi` sending `g` to the real-axis diameter; the two hypercycle branches are the arcs of the Euclidean circle through `-1` and `+1` with center `(0, h)`, where `y0 = tanh(d/2)` and `h = (y0^2 - 1)/(2*y0)`; map back by `phi^{-1}` and clip to the disk. (Equivalently: the Euclidean circle through the two ideal endpoints of `g` that is NOT orthogonal to the boundary.) Constructible from `g` + exact distance `d` (formula allowed), or from `g` + a point `p` (then `d = dist(p, g)`, see section 5).
- **Horocycle**: a Euclidean circle inside the disk, tangent to the unit circle at an ideal point `xi`. Given `xi` and a point `p` on it: center `c = (1-R)*xi` with `R = |p-xi|^2 / (2*(1 - Re(p*conj(xi))))`. Equivalently, horocycles are level sets of the Busemann function `b_xi(z) = ln((1-|z|^2)/|z-xi|^2)`, so an exact formula for a level also defines a horocycle. In the half-plane view, horocycles are horizontal lines or circles tangent to the real axis.

## 5. Common perpendicular, distance between geodesics, point-to-geodesic distance

- **Point-to-geodesic distance** (also gives the foot of the perpendicular): apply an automorphism sending the geodesic to the real-axis diameter; if the image of the point is `z'`, then `d = 2*artanh(|Im z'|)` and the foot is the preimage of `Re(z')`.
- **Common perpendicular** of two geodesics `g1, g2`: exists iff they are ultraparallel (disjoint inside the disk and no shared ideal endpoint). Compute by mapping `g1` to the real-axis diameter via `phi`; the image of `g2` is a circle `C` orthogonal to the boundary with center `c' = (cx, cy)`, disjoint from the real axis (which forces `|cx| < 1`). The common perpendicular in canonical position has center `(s, 0)` with `s = 1/cx` and radius `R = sqrt(s^2 - 1)`; if `cx = 0` it is the perpendicular diameter instead. Map back by `phi^{-1}`. The feet are its intersections with `g1` and `g2`. Handle the degenerate cases where one or both given geodesics are themselves diameters.
- **Distance between two geodesics**: `0` if they intersect inside the disk or share an ideal endpoint (then there is no common perpendicular — the tool must report this case explicitly). Otherwise it is the hyperbolic length of the common-perpendicular segment between the feet, equivalently `d = |ln( crossratio )|` of the four ideal endpoints: for endpoints `a,b` of `g1` and `c,d` of `g2` in cyclic order around the boundary, `d = |ln( ((a-c)(b-d)) / ((a-d)(b-c)) )|`. Attach as a measured value; keep it as a formula in the endpoints when those are exact.

## 6. Object model

Every object has: id, label, visibility, layer, style, and parents (dependencies). Objects are defined via parents (e.g. a geodesic through points A and B) and update live when parents move (GeoGebra-style dependency graph).

Object types:
- **Point** (interior or ideal/boundary; coordinates may be formulas)
- **Geodesic** (through two points; also perpendicular bisector, angle bisector)
- **Circle** (hyperbolic circle: center + radius [radius may be a formula], or through three points)
- **Arc** (portion of a geodesic, circle, hypercycle, or horocycle between two points)
- **Polygon** (ordered vertices, optional fill)
- **Hypercycle** (base geodesic + distance formula, or base geodesic + point)
- **Horocycle** (ideal point + point, or ideal point + Busemann-level formula)
- **Common perpendicular** (two geodesics; includes the feet and the distance value)
- **Measured values** attached to objects: length of a segment/arc, angle between two curves at a point, polygon area/perimeter, point-to-geodesic distance, distance between two geodesics
- **Images of objects under an isometry** (reflect / rotate / translate), draggable so the transformation is manipulated interactively
- **{p,q} tessellation**: generated from a regular hyperbolic p-gon with interior angle `2*pi/q`, via the reflection group, up to a user-set depth, clipped to the disk
- **Fundamental domain**: a user-drawn polygon used as the seed of a reflection group

## 7. Tools and interaction

Modal tool palette (ipe-style): Select/Move, Point, Geodesic, Perpendicular bisector, Angle bisector, Drop perpendicular, Point at distance (place a point at exact hyperbolic distance `d` from a point along a geodesic; `d` may be a formula), Circle (center + drag for radius, or through 3 points), Arc, Polygon, Hypercycle, Horocycle, Common perpendicular, Reflect, Rotate, Translate, Measure (length / angle / area / point-to-geodesic / geodesic-to-geodesic), Label, Delete.

- **Select tool**: drag points to move them; all dependent objects update live. Drag isometry handles to manipulate transformations.
- **Snapping** (toggleable, ipe-style): to grid, to intersections of existing objects, to existing points/objects, and angle-snapping to multiples of a user-set increment. Clicking near the intersection of two objects creates the point there automatically.
- **Undo/redo** with full history. Hide/show objects. Labels in LaTeX-ish math (`$A_1$`, `$\alpha$`), rendered offline with minimal Unicode sub/superscript rendering (no MathJax — the app must run offline).
- **Layers** (ipe-like): objects belong to a layer; layers can be hidden/locked.
- **Stylesheets**: named styles (e.g. `construction` = thin gray dashed, `main` = thick black); editing a style updates all its users at once.
- **Status bar**: cursor position in hyperbolic coordinates plus contextual readouts (e.g. hyperbolic radius while dragging a circle, formula-aware).
- **View**: pan and zoom (zoom around cursor), zoom-to-fit. Grid options: none / Euclidean square grid / hyperbolic grid (concentric hyperbolic circles and radial geodesics at fixed hyperbolic spacing).

## 8. Rendering and look

- SVG re-rendered on state change (batched with requestAnimationFrame). Everything clipped to the disk (disk model) or half-plane.
- Boundary circle drawn. Selected objects show handles. Light and dark background themes.
- Minimal drawing-editor aesthetic, ipe-like: clean background, thin strokes, small handles, crosshair cursor, left toolbar, bottom status bar. No clutter, no onboarding tours, no gamification.

## 9. Measurements (live, while dragging)

- Length of a geodesic segment or arc: hyperbolic distance formula.
- Angle between two curves at an intersection: Euclidean tangent angle (conformal).
- Polygon: hyperbolic area (Gauss–Bonnet), perimeter, sum of interior angles.
- Point to geodesic: distance and foot (section 5).
- Geodesic to geodesic: section 5 (0 with an explicit "no common perpendicular" note when intersecting/asymptotic; otherwise the common-perpendicular length, shown as an exact formula in the endpoints when available).
- Display with a configurable number of decimals; formula-valued quantities display as formulas (section 3).

## 10. Export

- **TikZ (primary export, for papers)**: emit a `.tex` fragment containing (a) a preamble defining macros such as `\hypPoint`, `\hypGeodesic`, `\hypCircle`, `\hypArc`, `\hypPolygon`, `\hypHypercycle`, `\hypHorocycle`, `\hypLabel` that compute the orthogonal-to-boundary arcs from endpoint coordinates, and (b) the figure drawn with those macros. Documented coordinate convention: Poincaré disk = unit disk centered at origin, y-axis up (or half-plane coordinates in half-plane view). Coordinates written with 6 decimals, and a `% comment` with each object's app label/id next to its macro call. Formula-valued quantities are emitted as LaTeX formulas (section 3). Restyling in the paper happens by redefining the macros in the paper's preamble.
- **SVG**: direct export of the current view (option to include/exclude boundary, grid, labels).
- **PDF**: make the app print-friendly so "Print to PDF" produces a clean vector page (client-side PDF generation without libraries is not required).
- **Save/load**: JSON serialization of the full scene (objects, dependency graph, symbolic quantity trees, styles, layers, view settings); import/export of that JSON.

## 11. Non-goals

No 3D hyperbolic space. No Klein model unless it falls out trivially. No hyperbolic triangle solvers beyond the measurements listed. No proof checking or computer-algebra beyond the small expression layer in section 3. No accounts, cloud, sync, or real-time collaboration. Desktop-first; basic touch support is fine but mobile is not a target.

## 12. Acceptance checklist (verify before finishing)

1. Two points determine a geodesic that is an arc orthogonal to the boundary circle; dragging a point updates the arc live.
2. A hyperbolic circle matches the Euclidean center/radius formulas above; its hyperbolic radius readout stays constant while dragging the center.
3. Reflecting a polygon across a geodesic works, and dragging the polygon moves the reflection.
4. A {7,3} tessellation renders correctly, clipped to the disk.
5. Measurements: segment length matches the distance formula; perpendicular geodesics measure 90 degrees; an ideal triangle measures area exactly pi (Gauss–Bonnet sanity check).
6. **Common perpendicular**: for two ultraparallel geodesics, the drawn perpendicular is orthogonal to both (tangent check = 90 degrees) and its segment length equals `|ln crossratio|` of the four ideal endpoints; for intersecting geodesics the tool reports distance 0 / no common perpendicular. Test a case where the common perpendicular is a diameter.
7. **Hypercycle**: at distance `ln(2)` from a base geodesic, sampled points on the curve measure distance `ln 2` (numerically) from the base geodesic.
8. **Horocycle**: through a chosen point, tangent to the boundary circle at the chosen ideal point (Euclidean tangency check).
9. **Formula input**: enter radius `ln(2)` — the readout shows the formula symbolically, the numeric value matches `Math.log(2)`, the scene JSON round-trips the symbolic value, and the TikZ export contains `\ln(2)`.
10. TikZ export compiles in a minimal LaTeX document and matches the app's rendering.
11. Save then reload the JSON reproduces the scene exactly.
12. The single HTML file runs offline with no console errors.

**Verification harness (required)**: keep all geometry/math (the formulas of sections 2-5 and the expression layer of section 3) in pure functions inside one clearly marked `// ==== GEOMETRY (pure, Node-testable) ====` block with no DOM access, so it can be loaded by Node. Also emit a `test.mjs` next to the HTML file which extracts/imports that block and exits 0 only if all of its checks pass: distance formula against a known value (`d(0, tanh(1/2)) == 1`); the circle through two points is orthogonal to the unit circle; the hyperbolic-circle Euclidean center/radius formulas; ideal-triangle area == pi (Gauss-Bonnet); common perpendicular orthogonal to both given geodesics with length == `|ln crossratio|` of the four ideal endpoints; sampled hypercycle points at constant distance from the base geodesic; horocycle tangent to the boundary at the chosen ideal point; formula-parser round trip (`ln(2)` parses to a symbolic value, pretty-prints as `ln 2`, evaluates to `Math.log(2)`); JSON scene save/load round trip. In the final report, state which checklist items were automated via `node test.mjs` and which were verified manually and how.

## 13. Additional features (ported from existing tools)

This section extends the object model (section 6), tools (section 7), measurements (section 9), export (section 10), and acceptance checklist (section 12). Feature sources: Cinderella (loci, multi-view), GeoGebra (sliders/animation, command bar, congruence/angle markings), luahyperbolic (markings, rays, {p,q,r} triangle tilings), NonEuclid (triangle/circle measures).

1. **Loci and traces.** A "Locus" tool: pick a dependent point Q and the free point P that drives it; the locus is the curve of positions of Q as P moves along its path, recomputed live and stored as a computed object (sampled polyline). A "Trace" toggle draws the transient trail of a point while dragging. In H^2 these reveal hypercycles, equidistant curves, and orbit curves under translations.
2. **Sliders and animation.** Any free numeric/formula quantity can be bound to a slider (min, max, step, animation speed) with an Animate button; dependent objects update live. Sliders are objects in the scene JSON (and noted in the TikZ export).
3. **Command bar.** A text input for creating objects by command, e.g. `Geodesic(A,B)`, `Circle(C, ln 2)`, `Point(0.3, 0.4)`, `Hypercycle(g, ln 2)`, `Horocycle(xi, P)`, `Tiling(7,3)`, referring to objects by label, with formulas allowed per section 3. Parse errors are reported inline without destroying the scene.
4. **Markings.** Mark segments as congruent (tick marks; matching tick counts/styles) and angles as equal (arc marks); manual marking, plus optional auto-detection of equal lengths/angles within a tolerance. Marks render in the app and export to SVG/TikZ.
5. **Rays and sectors.** A ray is the geodesic arc from a point through another point, extended to the boundary. A sector is the region between two rays from a common point, optionally filled — used for angle shading in figures.
6. **{p,q,r} triangle tilings.** A fundamental triangle with angles `pi/p, pi/q, pi/r` (reflection triangle group), generated to a user-set depth and clipped to the disk. This generalizes the {p,q} tessellation of section 6.
7. **Extended measurements.** Circle: circumference `2*pi*sinh(r)` and area `2*pi*(cosh(r)-1)` (formula-valued per section 3). Triangle: angle sum, and defect = `pi - angle sum` = hyperbolic area. **Angle of parallelism**: for a point P and a geodesic g not through P, Lambda(d) = `2*atan(exp(-d))` with d = dist(P, g) (section 5); draw the limiting-parallel ray from P and mark the angle.
8. **Hyperbolic compass.** A tool that stamps a circle with the radius of an existing circle (or the length of an existing segment) at a chosen center; when the source length is symbolic, the copy stays linked to the same formula.
9. **Example gallery.** A menu of built-in scenes (stored as JSON, loaded like a saved file): ideal triangle (area pi), {7,3} tessellation, Lambert and Saccheri quadrilaterals, horocycle through a point, hypercycle at distance `ln 2`, common perpendicular of two ultraparallel geodesics. These double as smoke tests.
10. **Stretch, optional: linked multi-view.** Two synchronized views of the same scene (e.g. disk + half-plane); edits in one appear in the other. Implement only after everything above passes the acceptance checklist.

**Acceptance additions for this section:** a slider animating a circle radius from 0 to 2 shows the measured radius tracking it; the command `Circle(C, ln 2)` creates a circle whose radius readout is `ln 2`; the locus of a point under translation along a geodesic has (numerically) constant distance from that geodesic, i.e. it is a hypercycle; a {5,4} triangle tiling and a filled sector render correctly; congruent-segment ticks appear in the TikZ export; every example-gallery scene loads with no console errors.

## 14. Round 50: standard colours, parameters, band model and export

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
