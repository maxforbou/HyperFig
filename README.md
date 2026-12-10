# HyperFig

HyperFig makes precise figures in the hyperbolic plane and exports them as TikZ for LaTeX papers and talks, or as SVG.
It is a single offline HTML file: no installation, no server, no network access.

**Open it:** download the repository and open `index.html` in a browser, or host the files on any static web page.

## What it draws

- **Four models**, switchable at any time: Poincaré disk, Klein (projective) disk, upper half-plane, and the exponential band.
- **Points and lines:** points (also ideal points), points at a given distance, hyperbolic midpoints,
  geodesics, finite segments, rays to the ideal boundary, perpendicular bisectors, angle bisectors,
  dropped perpendiculars, common perpendiculars of ultraparallel geodesics.
- **Curves:** hyperbolic circles, hypercycles, horocycles, and arcs of any curve between two of its points.
- **View navigation:** Alt+drag applies a hyperbolic translation to the whole construction, Alt+Shift+drag
  rotates it about the disk centre, and Centre here / Centre on selection recentres with a short animation.
- **Publication marks:** fixed-size arrowheads on every curve, equal-length ticks on segments, arcs and
  polygon sides, and multiple arc or tick marks on angles; available in Selection, Style and named styles.
- **Shapes:** geodesic polygons with filled areas, regular {p,q} tessellations, (P,Q,R) triangle tilings
  (layers by vertex coronas, two-colour checkerboard, triangles / R-polygons / both), and **Group & domain**.
  New constructions offer five workflows: Selected polygon, Triangle surface, Polygon preset,
  Reflection {p,q}, and Reflection (P,Q,R). Wiman types I and II for genus 2–7 are named entries in Triangle
  surface, matched to their regular-polygon groups by length spectra through L = 7. The smaller Polygon preset
  offers only the standard commutator 4g-gon for genus 2–6 (which has no triangle-list match) and Wiman I and II
  at genus 8. Construction and layers use at most two rows. Saved standard 4g-gons, Wiman, Bolza, Klein, Picard
  and Bring scenes retain their domains and appear explicitly as current legacy presets.
  Custom isometric side pairings, saved-isometry generators, outward side labels and clipping of other objects
  remain available. Wiman tilings are aligned and checked for group invariance; the Dirichlet-script tests verify
  vertices, pairings, vertex cycles, areas and systoles for the legacy presets.
  **Triangle surfaces:** all distinct quotients of ordinary hyperbolic triangle groups of genus 2 to 7, from Marston Conder’s
  [Quotients of triangle groups acting on surfaces of genus 2 to 101](https://www.math.auckland.ac.nz/~conder/TriangleGroupQuotients101.txt),
  with duplicate actions removed offline by comparing length spectra. Choose the genus, surface and p, q or r centre;
  entries are sorted by their Tg,n identifier, followed by signature, aliases and name. The systole is recomputed
  and checked. A presentation picker also draws each alias’s own Dirichlet domain and triangle tiling. Its layers
  use the finite-state triangle-group automaton: exact words are accepted precisely when the Todd–Coxeter quotient
  action is trivial, so they lie in the surface-group kernel. Empty raw coronas are skipped, accepted words reuse
  the verified automaton vertices, and signature and relators are retained in scene JSON.
  Trim to selected point replaces a geodesic or arc by the desired segment, deleting its independent original or
  hiding it as a carrier when dependents remain, with one-step undo. Continue geodesics through pairings into
  linked closed-geodesic pieces, draw axes of generator words,
  and create linked group orbits with depth and clipping options. Piece lengths are checked against the
  translation length from the pairing product, and vertex hits are reported rather than wrapped.
- **Generalized triangles:** triangles, quadrilaterals, pentagons and right-angled hexagons given by three of their six
  quantities α, β, γ, a, b, c (angles or distances between ultraparallel sides), including ideal vertices and crossed
  figures, with the identities used.
- **Coordinate grids:** polar (circles and radii), around a geodesic (hypercycles and perpendiculars), horocyclic.
- **Isometries:** reflections, rotations, translations, glide reflections, parabolics, compositions, matrices;
  apply any of them to a selection to make linked copies (or several iterates).
- **Measurements:** lengths, distances, angles and areas, shown on the figure; angles in radians, degrees or
  multiples of π; labels can be dragged and follow their figure.

Values can be typed as exact expressions (`acosh(2)`, `log 3`, `pi/3`, `60deg`), and constructions stay linked:
moving a point updates everything built from it.

## Export

- **TikZ:** a standalone document or a `tikzpicture` with a small `hyperfig.sty`; natural size or a given width;
  optionally without the disk boundary, cropped to the objects with a margin. Point sizes, labels and angle marks
  keep their size on paper.
- **SVG**, **print / PDF**, and the scene itself as **JSON** (File ▸ Save / Open).

## HyperTrig

`hypertrig.html` is a standalone page for generalized triangles alone (pattern picker, solver, identities, export).
It shares its solver with HyperFig and can open the current figure in HyperFig.

## Files

| File | Purpose |
|---|---|
| `index.html` | HyperFig, the whole app in one file (`app.html` redirects old links). |
| `hypertrig.html` | HyperTrig (`gtriangles.html` redirects old links). |
| `docs.html` | Documentation: every tool, the models, exports and keyboard shortcuts (also under Help ▸ Documentation). |
| `scripts/` | Build helpers, run with Node: `generate-docs.mjs` (docs from the app's own tool list), `generate-icons.mjs` (writes the toolbar and model icons from `icons.json` into `index.html`; the icons are drawn from exact hyperbolic geometry by `icons.py`, run with Python), `sync-gtri.mjs` (copies the generalized-triangle solver `gtri-engine.js` into both pages), `sync-domain.mjs` (copies the pure group/domain engine into `index.html`; use `--check` to verify synchronization). |
| `test.mjs`, `hypertrig.test.mjs` | Tests: `node test.mjs` and `node hypertrig.test.mjs`. |

To publish HyperFig on a web page, `index.html`, `docs.html` and `hypertrig.html` are enough
(plus `app.html` and `gtriangles.html` if old links should keep working).

## Licence

MIT, © 2026 Maxime Fortier Bourque; see [LICENSE](LICENSE).
HyperFig bundles [KaTeX](https://katex.org) (MIT, © Khan Academy and other contributors) for typesetting labels.
