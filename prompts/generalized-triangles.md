# Feature: generalized triangles

A **generalized triangle** is the figure cut out by three geodesics g₁, g₂, g₃ of H². The user picks an
intersection pattern, gives any admissible data (angles or distances, exact formulas allowed), and the app
shows the trigonometric identities that apply, computes the remaining quantities, and draws the figure.

## 0. Delivery: standalone first, integration later

Build this as a **standalone app**, not inside `app.html` (other work on `app.html` runs in parallel):

- `gtriangles.html`: one self-contained offline file (same rules as HyperDraw: inline HTML/CSS/JS, SVG, no
  network, works from `file://`), same visual style as HyperDraw, light/dark theme.
- Inside it, all math in one pure, DOM-free block between `// ==== GTRI ENGINE (pure) ====` and
  `// ==== END GTRI ENGINE ====`: Gram model, figure construction (points, geodesics, feet in disk
  coordinates), solver, identities (as data: plain text, LaTeX, and a numeric check function). It must be
  copyable verbatim into `app.html` later, so it must not depend on anything outside the block except
  `Math`; give it a small documented API (e.g. `GTRI.patterns`, `GTRI.solve(pattern, crossed, given)`,
  `GTRI.figure(solution)`, `GTRI.identities(pattern, crossed)`).
- For exact formula input, either copy HyperDraw's expression parser into the page (outside the engine
  block) or accept plain numbers plus the same function syntax; say which in the report.
- Tests in `gtri.test.mjs` (Node), which extracts the engine block from `gtriangles.html`; section 5 applies
  to it. Do not modify `app.html` or `test.mjs`.
- The standalone page draws the figure in its own Poincaré-disk view (with an option for the half-plane if
  cheap), with the quantities labelled, plus **Export SVG** and **Export TikZ** of the figure.
- Section 4's last two bullets (moving the figure as a whole, scene objects in HyperDraw) are for the later
  integration task. In the standalone page, provide rotate/translate of the drawn figure if simple.

## 1. Patterns

Each pair {gᵢ, gⱼ} is of one of three kinds:

- **V** (intersecting): they meet at a vertex with interior angle θ ∈ (0, π).
- **I** (asymptotic): they share an ideal endpoint, an ideal vertex with angle 0.
- **U** (ultraparallel): they are joined by their orthogeodesic (common perpendicular) of length d > 0; the
  figure gets two right angles at its feet.

Up to relabelling there are 10 kinds, plus crossed variants:

| U pairs | Patterns | Figure |
|---|---|---|
| 0 | VVV, VVI, VII, III | triangle with 0–3 ideal vertices |
| 1 | VVU, VIU, IIU | quadrilateral with two right angles at the ends of one side, **plain or crossed** (the orthogeodesic crosses the third geodesic) |
| 2 | VUU, IUU | pentagon with four right angles (determine whether crossed variants exist; if they do, include them and say so in your report) |
| 3 | UUU | right-angled hexagon, **plain or crossed** (crossed = nested: one geodesic separates the other two, and the orthogeodesics cross) |

## 2. Quantities

Every pattern has six quantities, named on a schematic of the figure:

- three **vertex quantities**, one per pair: the angle θ (V), 0 (I, not an input), or the orthogeodesic length
  d (U);
- three **side lengths**, one per geodesic gᵢ: the length of the segment of gᵢ between its two vertices/feet
  (infinite when it ends at an ideal vertex, not an input).

Degrees of freedom: 3 − (number of ideal vertices). The user enters exactly that many finite quantities, in
any combination (e.g. for the hexagon: three alternate sides, or two sides and the opposite one, …).
Quantities accept the formula syntax of section 3 of the main spec (`ln(2)`, `pi/3`, `acosh(2)`, …).

## 3. Computation

Use one uniform model for computing and checking, and the classical identities for display.

- **Uniform model (recommended):** represent gᵢ by a unit spacelike normal nᵢ in Minkowski space R^{2,1}. The
  Gram matrix G = (⟨nᵢ, nⱼ⟩) has unit diagonal and off-diagonal entries −cos θ (V), −1 (I), −cosh d (U),
  with signs fixed by the orientation of the normals; crossed figures correspond to the opposite sign
  choices. Vertices and orthogeodesic feet, and hence the side lengths, come from G⁻¹ and the normals (dual
  vectors). Use this to build the figure, and to verify every solution: the six quantities must be
  consistent with one Gram matrix of signature (2,1).
- **Displayed identities:** for the chosen pattern, show the identities actually used. These are the
  hyperbolic laws of cosines (both forms) and of sines, and their versions for each pattern, e.g.
  - triangle: cosh c = cosh a cosh b − sinh a sinh b cos γ; cos γ = −cos α cos β + sin α sin β cosh c;
    sinh a / sin α = sinh b / sin β = sinh c / sin γ;
  - right-angled hexagon (alternate sides a, b, c, opposite sides a′, b′, c′):
    cosh c′ = (cosh a cosh b + cosh c) / (sinh a sinh b); sinh a / sinh a′ = sinh b / sinh b′ = sinh c / sinh c′;
  - crossed right-angled hexagon: the same with signed lengths; with Buser's conventions (§2.5) this reads
    cosh c′ = (cosh c − cosh a cosh b) / (sinh a sinh b) for the appropriate sides; derive the exact form and
    the sign conventions from the Gram model;
  - quadrilaterals with two right angles and pentagons with four right angles: their standard formulas
    (Buser, *Geometry and Spectra of Compact Riemann Surfaces*, ch. 2; Ratcliffe, *Foundations of Hyperbolic
    Manifolds*, §3.5).
  Derive each displayed identity from the Gram model and check it numerically in the tests; do not trust
  remembered formulas.
- **Solving:** closed forms where they exist; otherwise solve numerically and find **all** solutions.
  - Two solutions (e.g. two sides and a non-included angle): list both, the user picks one to draw.
  - No solution (e.g. angle sum ≥ π for VVV, data violating a strict inequality): say which condition
    fails, in words and as a formula.
  - Infinite or degenerate data (side → ∞, angle → 0): reject with a message rather than drawing nonsense.
- Show computed quantities as numbers with the configured decimals, and symbolically when the expression
  layer can keep them exact (e.g. a right-angled hexagon with all three alternate sides equal to acosh(2)).

## 4. Interface

- A **Generalized triangle** tool (Shapes group) opens a panel:
  1. pattern picker with a small schematic for each pattern, and a plain/crossed toggle where it applies;
  2. a labelled schematic of the chosen figure, with an input field on each of the six quantities; the
     panel says how many to fill in and greys out the rest once enough are given;
  3. the identities used, rendered with HTML/Unicode (no external libraries; the app must stay offline),
     each with a "copy LaTeX" button;
  4. the computed quantities and, when there are two solutions, a choice between them;
  5. **Draw**.
- The figure is placed in a standard position (e.g. centred at the origin, one side horizontal) and can then
  be moved as a whole (translate and rotate by dragging a handle), keeping its shape.
- The result is ordinary scene objects: the three geodesics, the vertices (ideal points for I), the
  orthogeodesics with their feet, the sides as segments, and measurements attached to the six quantities. It
  saves to JSON (including the pattern and the given data, so it can be re-opened and edited in the panel)
  and exports to TikZ/SVG like everything else.

## 5. Tests (in `gtri.test.mjs`)

- For every pattern and variant: generate random valid configurations from three geodesics, measure the six
  quantities from the geometry, then for **every** admissible choice of given quantities solve and recover
  the others (within 1e-9 relative), counting solutions correctly in ambiguous cases.
- Every displayed identity holds numerically on random configurations of its pattern.
- The drawn figure measures what was asked (angles, side lengths, orthogeodesic lengths), and the crossed
  variants really cross.
- Impossible data gives the expected message; JSON round trip keeps pattern and data.

In the final report, list for each pattern: the identities displayed, which data choices give closed forms and
which are solved numerically, which can have two solutions, and whether crossed pentagons exist.
