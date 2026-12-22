# HyperFig

HyperFig makes precise figures in the hyperbolic plane and exports them as SVG or TikZ for LaTeX papers and talks.
It is a single offline HTML file: no installation, no server, no network access.

**Try it online:** [HyperFig](https://maxforbou.github.io/HyperFig/hyperfig.html) ·
[HyperTrig](https://maxforbou.github.io/HyperFig/hypertrig.html) ·
[Documentation](https://maxforbou.github.io/HyperFig/docs.html)

**Use it offline:** download the repository and open `hyperfig.html` in a browser, or host the files on any static web page.

<p align="center">
  <a href="https://maxforbou.github.io/HyperFig/hyperfig.html"><img src="images/tiling-237.svg" width="32%" alt="The (2,3,7) triangle tiling of the Poincaré disk, with alternate triangles shaded"></a>
  <a href="https://maxforbou.github.io/HyperFig/hyperfig.html"><img src="images/hexagon.svg" width="32%" alt="A right-angled hexagon in the Poincaré disk, with its side lengths and the lengths of its common perpendiculars labelled"></a>
  <a href="https://maxforbou.github.io/HyperFig/hyperfig.html"><img src="images/klein-quartic-systoles.svg" width="32%" alt="A fundamental domain of the Klein quartic with all its systoles drawn"></a>
</p>
<p align="center">
  <img src="images/models-disk.svg" width="23%" alt="A piece of the {5,4} tiling in the Poincaré disk">
  <img src="images/models-klein.svg" width="23%" alt="The same tiling in the Klein disk">
  <img src="images/models-uhp.svg" width="23%" alt="The same tiling in the upper half-plane">
  <img src="images/models-band.svg" width="23%" alt="The same tiling in the band model">
</p>
<p align="center"><em>A (2,3,7) tiling, a right-angled hexagon, the systoles of the Klein quartic, and one tiling in the four models.<br>
Each picture is an SVG exported by HyperFig; the scene files are in <code>images/</code>.</em></p>

## What it draws

- **Four models**, switchable at any time: Poincaré disk, Klein disk, upper half-plane and the band.
- **Points and lines:** points (also ideal points), points at a given distance, midpoints, geodesics, segments, rays,
  perpendicular and angle bisectors, dropped perpendiculars, and common perpendiculars of ultraparallel geodesics.
- **Curves:** hyperbolic circles, hypercycles, horocycles, and arcs of any of them.
- **Shapes:** geodesic polygons, regular {P,Q} tilings and (p,q,r) triangle tilings, cut off by a hyperbolic radius or
  a number of coronas.
- **Surfaces and group actions:** fundamental domains of closed surfaces, from a known surface or from a polygon you glue
  yourself, with their tilings, orbits and closed geodesics. The known surfaces include every quotient of a triangle group
  of genus 2 to 7 in Marston Conder's list; for Bolza, Klein, Picard, Bring and Macbeath, HyperFig also draws one or all
  systoles.
- **Generalized triangles:** triangles, quadrilaterals, pentagons and right-angled hexagons given by three of their six
  angles or lengths, including ideal vertices and crossed figures, with the identities used and labels placed
  automatically.
- **Coordinate grids:** polar, around a geodesic, and horocyclic.
- **Isometries:** reflections, rotations, translations, glide reflections, parabolics, compositions and matrices;
  apply them to make linked copies.
- **Ready-made figures** (a stick figure, a flag, the letter F, an arrow) for showing what an isometry does.
- **Measurements:** lengths, distances, angles and areas, shown on the figure.
- **Publication marks:** arrowheads, equal-length ticks and angle marks.

Values can be typed as exact expressions (`acosh(2)`, `log 3`, `pi/3`, `60deg`), and constructions stay linked:
moving a point updates everything built from it. Alt+drag moves the whole plane by a hyperbolic translation.

## Export

- **TikZ:** a standalone document or a `tikzpicture` with a small `hyperfig.sty`, at natural size or a given width,
  optionally cropped without the disk boundary. Points, labels and marks keep their size on paper; labels that do not
  fit beside their side move outside the disk with a short leader.
- **SVG**, **print / PDF**, and the scene itself as **JSON** (File ▸ Save / Open).

## HyperTrig

`hypertrig.html` is a standalone page for generalized triangles: pick a pattern, give three angles or lengths, as numbers
or as letters, and it solves and draws the figure, or gives closed-form formulas for the other three.
It shares its solver with HyperFig and can open the current figure there.

The [trigonometry cheat sheet](cheatsheet/generalized-triangles.pdf) (two pages, PDF) collects the laws for every
generalized triangle, plain, crossed and with an extra right angle, with figures drawn in HyperFig.

## Citing HyperFig

If you use HyperFig or HyperTrig in your work, please cite it; GitHub's **Cite this repository** button gives the
reference from [CITATION.cff](CITATION.cff).

## Files

| File                             | Purpose                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `hyperfig.html`                  | HyperFig, the whole app in one file.                                                         |
| `hypertrig.html`                 | HyperTrig, the standalone generalized-triangle app.                                          |
| `docs.html`                      | Documentation: every tool, the models, exports and keyboard shortcuts (also Help ▸ Documentation). |
| `cheatsheet/`                    | The trigonometry cheat sheet, its LaTeX source and the HyperFig figures it includes.         |
| `images/`                        | The pictures above and their scene files.                                                    |
| `src/`, `scripts/`               | Source fragments and build helpers; see [CONTRIBUTING.md](CONTRIBUTING.md).                  |
| `test.mjs`, `hypertrig.test.mjs` | Tests: `node test.mjs` and `node hypertrig.test.mjs`.                                        |

To publish HyperFig on a web page, `hyperfig.html`, `docs.html` and `hypertrig.html` are enough.

## Design and verification

HyperFig was designed and directed by Maxime Fortier Bourque. The code was written by AI agents: mainly by agents on
Open Math OS, with revisions, icons and reviews by Claude Code (Anthropic) and a few fixes by ChatGPT (OpenAI). All
mathematical content was checked against independent computations and the literature cited below. Its interface and
icons were inspired by [Ipe](https://ipe.otfried.org), [Cinderella](https://cinderella.de) and
[GeoGebra](https://www.geogebra.org).
[WORKFLOW.md](WORKFLOW.md) describes how it was built, for anyone who wants to make research software the same way;
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to work on it, and [CHANGELOG.md](CHANGELOG.md) lists the changes.

## References

**Triangle tilings.** The layers of the triangle tilings come from the finite-state generator of

- Maxime Fortier Bourque, Émile Gruda-Mediavilla, Bram Petri and Mathieu Pineault, _Three counterexamples to a conjecture
  of Colin de Verdière on multiplicity_, [arXiv:2312.03504](https://arxiv.org/abs/2312.03504).

**Trigonometry.** The formulas for generalized triangles follow Buser, Fenchel and Thurston.

- Peter Buser, _Geometry and Spectra of Compact Riemann Surfaces_, Birkhäuser, 1992, Theorem 2.6.20.
- Werner Fenchel, _Elementary Geometry in Hyperbolic Space_, de Gruyter Studies in Mathematics 11, de Gruyter, 1989,
  Chapter VI, Sections 2 and 3.
- William P. Thurston, _Three-Dimensional Geometry and Topology_, Volume 1, Princeton University Press, 1997, Section 2.4.

**Surfaces.** The triangle surfaces come from Conder's list of triangle-group quotients, which his survey describes.

- Marston Conder, [_Quotients of triangle groups acting on surfaces of genus 2 to 101_](https://www.math.auckland.ac.nz/~conder/TriangleGroupQuotients101.txt).
- Marston Conder, [_Large group actions on surfaces_](https://www.math.auckland.ac.nz/~conder/publist), in _Riemann and
  Klein Surfaces, Automorphisms, Symmetries and Moduli Spaces_, Contemporary Mathematics 629 (2014), 77–97.

**Systoles.** The systole search uses a bound of Hodgson and Weeks.

- Craig D. Hodgson and Jeffrey R. Weeks, _Symmetries, isometries and length spectra of closed hyperbolic
  three-manifolds_, Experimental Mathematics 3 (1994), no. 4, 261–274.

**Checking the list.** The list of surfaces was compared with the LMFDB database of group actions.

- Jennifer Paulhus, [_A database of group actions on Riemann surfaces_](https://doi.org/10.1007/978-3-031-17859-7_35), in
  _Birational Geometry, Kähler–Einstein Metrics and Degenerations_, Springer Proceedings in Mathematics & Statistics 409
  (2023), 693–708.
- The LMFDB, [higher-genus families](https://www.lmfdb.org/HigherGenus/C/Aut/) and their
  [source and citation information](https://www.lmfdb.org/HigherGenus/C/Aut/Source).

The details (the systole bound, how the comparison with the LMFDB is run) are in the References section of the
documentation.

## Other software for hyperbolic geometry

HyperFig is for precise figures in papers and talks. These programs explore hyperbolic geometry in other ways.

- [Cinderella](https://cinderella.de): interactive geometry software with built-in hyperbolic geometry.
- [Basic hyperbolic tools](https://www.geogebra.org/m/ta6nsfcd) for GeoGebra, from
  [Malin Christersson's pages on non-Euclidean geometry](https://www.malinc.se/noneuclidean/en/).
- [KaleidoTile](https://www.geometrygames.org/KaleidoTile/) by Jeff Weeks: tilings of the sphere, the Euclidean plane and
  the hyperbolic plane; his [Geometry Games](https://www.geometrygames.org) also include Hyperbolic Games.
- [Tegula](https://github.com/husonlab/tegula): periodic 2D tilings from Delaney–Dress symbols.
- [MagicTile](https://roice3.org/magictile) by Roice Nelson: puzzles on hyperbolic tilings; see also
  [hyperbolic honeycombs](https://hyperbolichoneycombs.org).
- [HyperRogue](https://roguetemple.com/z/hyper/): a game played on the hyperbolic plane.
- [hypertiling](https://git.physik.uni-wuerzburg.de/hypertiling/hypertiling): a Python library for hyperbolic tilings
  (archived).
- [SnapPy](https://snappy.computop.org): hyperbolic structures on 3-manifolds.

## Licence

MIT, © 2026 Maxime Fortier Bourque; see [LICENSE](LICENSE).
HyperFig and HyperTrig bundle [KaTeX](https://katex.org) 0.16.25 (MIT, © Khan Academy and other contributors) for
typesetting labels.
