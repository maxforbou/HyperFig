# HyperFig

HyperFig makes precise figures in the hyperbolic plane and exports them as SVG or TikZ for LaTeX papers and talks.
It is a single offline HTML file: no installation, no server, no network access.

**Try it online:** [HyperFig](https://maxforbou.github.io/HyperFig/hyperfig.html) ·
[HyperTrig](https://maxforbou.github.io/HyperFig/hypertrig.html) ·
[Documentation](https://maxforbou.github.io/HyperFig/docs.html)

**Use it offline:** download the repository and open `hyperfig.html` in a browser, or host the files on any static web page.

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
- **Shapes:** geodesic polygons with filled areas, regular {P,Q} tessellations, (p,q,r) triangle tilings
  (layers by vertex coronas, two-colour checkerboard, triangles / r-polygons / both), and **Group action**. Tessellations, triangle tilings, Triangle surface / reflection domains and the polar grid have a Place at centre button, live ghost preview and one-step undo in all four models; point-based variants are unchanged.
  New constructions offer four sources: Known surface, Glue my own polygon, Reflection {P,Q}, and Reflection (p,q,r).
  Saved isometry generators remain under Advanced, and all previously saved domain presets remain readable. The right-panel
  Group tab contains domain layers and labels, tiling alignment, clipping, wrapping, axis words, orbits, and systoles.
  Custom gluing guides side a then side b, colours pairs, marks unpaired sides, flips orientations by clicking arrows,
  reports validity, and undoes the last pair. Ordinary Selection editing provides styling and labels for the resulting objects.
  **Triangle surfaces:** all distinct quotients of ordinary hyperbolic triangle groups of genus 2 to 7, from Marston Conder’s
  [Quotients of triangle groups acting on surfaces of genus 2 to 101](https://www.math.auckland.ac.nz/~conder/TriangleGroupQuotients101.txt),
  with duplicate actions removed offline. Create linked tilings, wrapped geodesics, and group orbits;
  the known Bolza, Klein, Picard, Bring and Macbeath examples also have one/all systoles. These axes are computed from finite
  side-pairing products within $d(c,g(c))\leq L+2\rho$, deduplicated by geometric equivalence, and checked numerically. They are
  ordinary editable, restylable, labellable objects, with no automatic length labels. Side/vertex axes that cannot be wrapped
  unambiguously are drawn as an exact finite lift of the verified translation period.
- **Generalized triangles:** triangles, quadrilaterals, pentagons and right-angled hexagons given by three of their six
  quantities α, β, γ, a, b, c (angles or distances between ultraparallel sides), including ideal vertices and crossed
  figures, with the identities used. The panel's enlarged diagram comes directly from the engine for all ten patterns and their crossed variants. It labels α, β, γ and a, b, c, with angle arcs, ideal cusps and dashed common perpendiculars, and two-way field/feature highlighting.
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

The [Trigonometry cheat sheet](cheatsheet/generalized-triangles.pdf) (two pages, PDF) collects the laws for every generalized triangle, plain, crossed and with an extra right angle, with figures drawn in HyperFig, and useful identities.

## Files

| File                             | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hyperfig.html`                  | HyperFig, the whole app in one file.                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/hyperfig/`                  | HyperFig source manifest, HTML/CSS/KaTeX template, and ordered classic-script fragments. Rebuild the generated app with `node scripts/build-hyperfig.mjs`; check it with `--check`.                                                                                                                                                                                                                                                |
| `hypertrig.html`                 | HyperTrig, the standalone generalized-triangle app.                                                                                                                                                                                                                                                                                                                                                                                |
| `cheatsheet/`                    | The trigonometry cheat sheet: `generalized-triangles.tex` and its PDF; `figures/` holds the HyperFig TikZ exports it includes (compile each figure, then the sheet, with `pdflatex`).                                                                                                                                                                                                                                              |
| `docs.html`                      | Documentation: every tool, the models, exports and keyboard shortcuts (also under Help ▸ Documentation).                                                                                                                                                                                                                                                                                                                           |
| `scripts/`                       | Build helpers, run with Node: `build-hyperfig.mjs`, `generate-docs.mjs` (docs from the generated app's own tool list), `generate-icons.mjs` (applies the owner-drawn `icons.json` to source-owned spans and rebuilds; drawings come from `icons.py`), and `sync-*.mjs` (rebuild from canonical shared engines, also updating the standalone HyperTrig copies where applicable). Every source/sync/icon command supports `--check`. |
| `test.mjs`, `hypertrig.test.mjs` | Tests: `node test.mjs` and `node hypertrig.test.mjs`.                                                                                                                                                                                                                                                                                                                                                                              |

To publish HyperFig on a web page, `hyperfig.html`, `docs.html` and `hypertrig.html` are enough.
The repository root intentionally has no `index.html`, so GitHub Pages does not open an app by itself. Share links explicitly contain `hyperfig.html`. Old share links to `index.html` may break; the two old redirect files have been removed.

The explanatory GTRI diagrams are generated by `src/shared/gtri-diagram.js` and copied into both pages with `node scripts/sync-diagram.mjs`. They are independent of the toolbar icons. Each constructed figure and hover example uses the GTRI engine.

## Design and verification

HyperFig was designed and directed by Maxime Fortier Bourque. The code was written by AI agents: mainly by agents on Open Math OS, with revisions, icons and reviews by Claude Code (Anthropic) and a few fixes by ChatGPT (OpenAI). All mathematical content was checked against independent computations and the literature cited below. Its interface and icons were inspired by [Ipe](https://ipe.otfried.org), [Cinderella](https://cinderella.de) and [GeoGebra](https://www.geogebra.org).
The process, including how GitHub, Open Math OS and Claude Code were set up and the lessons learned, is described in [WORKFLOW.md](WORKFLOW.md), for anyone who wants to build research software the same way.
For future development, see [CONTRIBUTING.md](CONTRIBUTING.md): each round gets its own branch and pull request, and every user-visible change goes in [CHANGELOG.md](CHANGELOG.md).

## Data and references

**Triangle tilings.** The layers of the triangle tilings come from the finite-state generator of

- Maxime Fortier Bourque, Émile Gruda-Mediavilla, Bram Petri and Mathieu Pineault, _Three counterexamples to a conjecture of Colin de Verdière on multiplicity_, [arXiv:2312.03504](https://arxiv.org/abs/2312.03504).
- Yanick Thurn, Manuel Schrauth and Johanna Erdmenger, _Hyperbolic tiling neighborhoods in O(1) time_, [arXiv:2508.04765](https://arxiv.org/abs/2508.04765). The remaining small-order tilings adapt its local valence-budget idea to direct $2r$-gon vertex coronas.

**Trigonometry.** HyperTrig's formulas for triangles and generalized triangles follow Thurston. Buser's general cosine and sine laws cover every generalized triangle, crossed ones included, and Fenchel writes out each case.

- William P. Thurston, _Three-Dimensional Geometry and Topology_, Volume 1, Princeton University Press, 1997, Section 2.4.
- Peter Buser, _Geometry and Spectra of Compact Riemann Surfaces_, Birkhäuser, 1992, Theorem 2.6.20.
- Werner Fenchel, _Elementary Geometry in Hyperbolic Space_, de Gruyter Studies in Mathematics 11, de Gruyter, 1989, Chapter VI, Sections 2 and 3 (every plain and self-intersecting case written out).

**Surface presets.** The presentations of the triangle surfaces are taken from Conder's list of triangle-group quotients; his survey describes it.

- Marston Conder, [_Quotients of triangle groups acting on surfaces of genus 2 to 101_](https://www.math.auckland.ac.nz/~conder/TriangleGroupQuotients101.txt).
- Marston Conder, [_Large group actions on surfaces_](https://www.math.auckland.ac.nz/~conder/publist), in _Riemann and Klein Surfaces, Automorphisms, Symmetries and Moduli Spaces_, Contemporary Mathematics 629 (2014), 77–97.

**Systoles.** The systole search uses the bound of Hodgson and Weeks: from a Dirichlet domain of radius ρ about c, only the elements g with d(c, gc) ≤ L + 2ρ can give closed geodesics of length at most L.

- Craig D. Hodgson and Jeffrey R. Weeks, _Symmetries, isometries and length spectra of closed hyperbolic three-manifolds_, Experimental Mathematics 3 (1994), no. 4, 261–274.

**Checking the list.** The preset list was compared with the LMFDB database of group actions (see below).

- Jennifer Paulhus, [_A database of group actions on Riemann surfaces_](https://doi.org/10.1007/978-3-031-17859-7_35), Springer Proceedings in Mathematics & Statistics 409, 693–708.
- The LMFDB, [higher-genus families](https://www.lmfdb.org/HigherGenus/C/Aut/) and their [source and citation information](https://www.lmfdb.org/HigherGenus/C/Aut/Source).

`python3 scripts/check-lmfdb.py ACTIONS.json LMFDB.csv --gap /path/to/gap --output .scratch/lmfdb-report.json` compares the genuine triangle-group kernels rather than just group identifiers. The LMFDB CSV export needs `gen_vectors`; downloads and generated GAP inputs belong in `.scratch` and are not versioned. Further scope and interpretation caveats are in the References section of the documentation.

## Other software for hyperbolic geometry

HyperFig is for precise figures in papers and talks. These programs explore hyperbolic geometry in other ways.

- [Cinderella](https://cinderella.de): interactive geometry software with built-in hyperbolic geometry (Windows, macOS, Linux; on the web through CindyJS).
- [Basic hyperbolic tools](https://www.geogebra.org/m/ta6nsfcd) for GeoGebra: lines, segments, circles and distances in the Poincaré disk, from [Malin Christersson's pages on non-Euclidean geometry](https://www.malinc.se/noneuclidean/en/), which explain the disk and half-plane models.
- [KaleidoTile](https://www.geometrygames.org/KaleidoTile/) by Jeff Weeks: tilings of the sphere, the Euclidean plane and the hyperbolic plane. His [Geometry Games](https://www.geometrygames.org) also include Hyperbolic Games.
- [Tegula](https://github.com/husonlab/tegula): explores periodic 2D tilings from Delaney–Dress symbols, with databases of spherical, Euclidean and hyperbolic tilings.
- [MagicTile](https://roice3.org/magictile) by Roice Nelson: permutation puzzles on hyperbolic tilings; his site also visualizes [hyperbolic honeycombs](https://hyperbolichoneycombs.org).
- [HyperRogue](https://roguetemple.com/z/hyper/): a game played on the hyperbolic plane, and an engine for many non-Euclidean geometries.
- [hypertiling](https://git.physik.uni-wuerzburg.de/hypertiling/hypertiling): a Python library that generates and plots hyperbolic tilings (archived).
- [SnapPy](https://snappy.computop.org): hyperbolic structures on 3-manifolds.

## Licence

MIT, © 2026 Maxime Fortier Bourque; see [LICENSE](LICENSE).
HyperFig and HyperTrig both bundle [KaTeX](https://katex.org) 0.16.25 (MIT, © Khan Academy and other contributors) for typesetting labels; the shared copy is `src/shared/katex-0.16.25.html`.
