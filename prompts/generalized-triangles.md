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

- **Uniform model (required): Thurston's method**, *The Geometry and Topology of Three-Manifolds*, §2.6
  (free: https://library.slmath.org/books/gt3m/PDF/2.pdf). Work in E^{2,1}, X·Y = X₁Y₁ + X₂Y₂ − X₃Y₃, with
  c(X, Y) = X·Y / (‖X‖‖Y‖). The dictionary (Thurston 2.6.2–2.6.6):
  - two points of H²: c = cosh d (2.6.2);
  - two intersecting lines X^⊥, Y^⊥ (X, Y unit spacelike): c = cos∠(X, Y) = −cos∠(X^⊥, Y^⊥) (2.6.3);
  - two ultraparallel lines: c = ±cosh d, **positive iff the normal orientations agree along the common
    perpendicular** (2.6.4) — this sign is what distinguishes plain from crossed figures;
  - asymptotic lines: c² = 1, the span is degenerate (2.6.5);
  - point X and line Y^⊥: c = sinh d / i, d the oriented distance (2.6.6).
  
  Thurston treats a generalized triangle as a triangle in the projective (Klein) model whose vertices may be
  inside the disk (length i), on it (ideal) or outside it (length 1, hyperideal: its polar line is the
  orthogeodesic). The edges are the dual basis. With C the matrix of inner products of the vertex vectors,
  the dual basis has inner products C⁻¹, and the general formula (2.6.7) is
  c′₁₂ = ε (c₁₃c₂₃ − c₁₂) / √((1 − c₁₃²)(1 − c₂₃²)), with an explicit sign ε; 2.6.8–2.6.18 specialize it
  (triangle cosine laws, right triangle, Pythagoras, all-right pentagon sinh A sinh B = cosh D, all-right
  hexagon cosine and sine laws).
- **Construction recipe (where the previous attempt got stuck).** Do not build the vectors by fixing n₁, then
  n₂, then solving for n₃: that fails whenever the first pair is asymptotic (singular 2×2 block). Instead:
  1. Work with the three **unit spacelike edge normals** nᵢ (always of length 1, also for ideal vertices).
     Their Gram matrix G has 1 on the diagonal and off-diagonal entries −cos θ (V), −1 (I), ±cosh d (U),
     the signs fixed by 2.6.4 for plain/crossed. Realizability ⇔ det G < 0 (signature (2,1)).
  2. Realize G by an eigendecomposition G = QΛQᵀ (one negative eigenvalue): nᵢ = (√|λₖ| Qᵢₖ)ₖ, with the
     negative eigenvalue's coordinate as the time coordinate. Any other realization differs by an isometry.
  3. Vertices are the dual basis (rows of G⁻¹, up to scale): timelike for V (normalize, take the future
     sheet), lightlike for I, spacelike for U (its polar line is the orthogeodesic). Equivalently the
     Lorentz cross product nⱼ ⊠ nₖ.
  4. Orthogeodesic feet: for a U pair with dual vector m, the foot on gᵢ is nᵢ ⊠ m.
  5. Side lengths from the dictionary (cosh d = −⟨p, q⟩ for unit timelike p, q on the future sheet);
     disk coordinates by (x, y, t) ↦ (x, y)/(1 + t).
- **Other sources:** Guo–Luo, *Rigidity of polyhedral surfaces II*, Geom. Topol. 13 (2009), §1.2 and §3
  (https://arxiv.org/abs/0711.0766): the same ten types (vertex types ε ∈ {1, 0, −1}), unified cosine and sine
  laws (Lemma 3.1, eqs. 3.3–3.6) using ρ_ε(θ) = sin(√ε θ)/√ε and τ_s(l) = ½eˡ − ½s e⁻ˡ, and existence
  conditions for given data (Lemma 3.6). Note: they decorate ideal vertices with horocycles (finite signed
  lengths) and use convex figures only. Also Ratcliffe, *Foundations of Hyperbolic Manifolds*, ch. 3
  (Lorentzian geometry and hyperbolic trigonometry), and Hubbard, *Teichmüller Theory* vol. 1, ch. 2 (how the
  owner proves these identities).
- **Displayed identities:** for the chosen pattern, show the identities actually used. These are the
  hyperbolic laws of cosines (both forms) and of sines, and their versions for each pattern, e.g.
  - triangle (Thurston 2.6.8, 2.6.9, 2.6.16): cosh c = cosh a cosh b − sinh a sinh b cos γ;
    cos γ = −cos α cos β + sin α sin β cosh c; sinh a / sin α = sinh b / sin β = sinh c / sin γ;
  - triangles with ideal vertices: the limits (Thurston 2.6.11, 2.6.12);
  - right-angled hexagon, alternate sides a, b, c and opposite sides a′, b′, c′ (Thurston 2.6.10, 2.6.18):
    cosh c′ = (cosh a cosh b + cosh c) / (sinh a sinh b); sinh a / sinh a′ = sinh b / sinh b′ = sinh c / sinh c′;
  - crossed right-angled hexagon: the same from 2.6.7 with the sign of 2.6.4 flipped; derive the exact form
    and state the sign convention for signed lengths;
  - quadrilaterals with two right angles and pentagons with four right angles: from 2.6.7 (Thurston 2.6.17 for
    the pentagon), cross-checked against Guo–Luo (3.3)–(3.6) and Buser, *Geometry and Spectra of Compact
    Riemann Surfaces*, ch. 2.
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
