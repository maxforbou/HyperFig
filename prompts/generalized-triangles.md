# Feature: generalized triangles

> **Naming (owner decision, 2026-12-05).** Patterns are named by how each pair of geodesics meets:
> **I** = intersect (vertex with an angle), **A** = asymptotic (ideal vertex), **U** = ultraparallel (orthogeodesic).
> Old → new: VVV→III, VVI→IIA, VII→IAA, III→AAA, VVU→IIU, VIU→IAU, IIU→AAU, VUU→IUU, IUU→AUU, UUU→UUU.
> The sections below were written with the old letters (V = vertex, I = ideal, U = ultraparallel); read
> them through this table. The app and engine use the new names; saved files with old names are converted on load.

A **generalized triangle** is the figure cut out by three geodesics g₁, g₂, g₃ of H². The user picks an
intersection pattern, gives any admissible data (angles or distances, exact formulas allowed), and the app
shows the trigonometric identities that apply, computes the remaining quantities, and draws the figure.

## 0. Delivery: standalone first, integration later

Build this as a **standalone app**, not inside `index.html` (other work on `index.html` runs in parallel):

- `hypertrig.html` (HyperTrig): one self-contained offline file (same rules as HyperFig: inline HTML/CSS/JS, SVG, no
  network, works from `file://`), same visual style as HyperFig, light/dark theme.
- Inside it, all math in one pure, DOM-free block between `// ==== GTRI ENGINE (pure) ====` and
  `// ==== END GTRI ENGINE ====`: Gram model, figure construction (points, geodesics, feet in disk
  coordinates), solver, identities (as data: plain text, LaTeX, and a numeric check function). It must be
  copyable verbatim into `index.html` later, so it must not depend on anything outside the block except
  `Math`; give it a small documented API (e.g. `GTRI.patterns`, `GTRI.solve(pattern, crossed, given)`,
  `GTRI.figure(solution)`, `GTRI.identities(pattern, crossed)`).
- For exact formula input, either copy HyperFig's expression parser into the page (outside the engine
  block) or accept plain numbers plus the same function syntax; say which in the report.
- Tests in `hypertrig.test.mjs` (Node), which extracts the engine block from `hypertrig.html`; section 5 applies
  to it. Do not modify `index.html` or `test.mjs`.
- The standalone page draws the figure in its own Poincaré-disk view (with an option for the half-plane if
  cheap), with the quantities labelled, plus **Export SVG** and **Export TikZ** of the figure.
- Section 4's last two bullets (moving the figure as a whole, scene objects in HyperFig) are for the later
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
  remembered formulas. **Section 3b gives the verified unified laws: display those.**

## 3b. Unified laws and figure classification (derived and verified, 2026-12-05)

Derived from Thurston 2.6.7; agrees with Guo–Luo Lemma 3.1. Checked numerically against the engine of
b2cd951 on thousands of random figures per pattern, comparing with lengths measured on the drawn figure
(Poincaré distance): all laws below hold to ~1e-13 in the cases stated.

**Notation** (the page's indexing): vertex quantity m ∈ {1,2,3} belongs to the pair of geodesics other than
g_m; side s_m lies on g_m, joins the vertices/feet of the other two pairs, and is opposite vertex m. For each
vertex m:

| type | C_m | S_m | ε_m |
|---|---|---|---|
| V (angle θ) | cos θ | sin θ | +1 |
| I (ideal) | 1 | 0 | 0 |
| U (orthogeodesic d) | cosh d | sinh d | −1 |

Exception, crossed hexagon only: C₁ = −cosh d₁, with the labels chosen so that **g₁ separates g₂ from g₃**.
Every other pattern, crossed or not, uses the table as is: no Gram sign flips for patterns with a V
vertex (a flip there only replaces θ by π − θ, see below).

**Signed sides.** For a side s_i joining vertices j, k of the same type (V–V or U–U): Φ(s) = sgn(s) cosh s and
Ψ(s) = sinh s. For a side joining a V and a U: Φ(s) = sinh s and Ψ(s) = cosh s. Sides adjacent to an ideal
vertex are infinite and do not appear. With (i, j, k) a cyclic order of (1, 2, 3):

- **(L2) second cosine law**, every pattern, every finite side:
  Φ(s_i) = (C_i + C_j C_k) / (S_j S_k).
  This also *defines* the sign of s_i.
- **(L1) first cosine law**, patterns with three finite sides (VVV, VVU, VUU, UUU):
  C_i = (−ε_i Φ(s_i) + Φ(s_j) Φ(s_k)) / (Ψ(s_j) Ψ(s_k)).
- **(S) sine law**, the same patterns: S₁/Ψ(s₁) = S₂/Ψ(s₂) = S₃/Ψ(s₃).

Spelled out with the usual letters (plain figures; crossed ones are the same formulas with signed sides):
- VVV (angles α, β, γ; sides a, b, c): Thurston 2.6.8, 2.6.9, 2.6.16.
- VVI (γ ideal): cosh c = (1 + cos α cos β)/(sin α sin β) (Thurston 2.6.11); only c is finite, no sine law.
- VVU (angles α, β; orthogeodesic d; c joins the two vertices, a and b join a vertex to a foot):
  cosh c = (cosh d + cos α cos β)/(sin α sin β); sinh a = (cos α + cos β cosh d)/(sin β sinh d);
  cosh d = (cosh c + sinh a sinh b)/(cosh a cosh b); cos α = (−sinh a + sinh b cosh c)/(cosh b sinh c);
  sin α / cosh a = sin β / cosh b = sinh d / sinh c.
- VIU: the one finite side s (vertex to foot): sinh s = (1 + cos α cosh d)/(sin α sinh d).
- VUU (angle α at vertex 1; orthogeodesics d₂, d₃): L2, L1, S as above; with α = π/2 it reduces to Thurston
  2.6.17 (sinh A sinh B = cosh D) for the right-angled pentagon.
- IUU: the one finite side (foot to foot): cosh s = (1 + cosh d₂ cosh d₃)/(sinh d₂ sinh d₃).
- UUU plain (Thurston 2.6.10, 2.6.18): cosh s_i = (cosh d_i + cosh d_j cosh d_k)/(sinh d_j sinh d_k) and
  sinh d₁/sinh s₁ = sinh d₂/sinh s₂ = sinh d₃/sinh s₃.
- UUU crossed (g₁ in the middle): all three signed sides are negative and
  −cosh s₁ = (−cosh d₁ + cosh d₂ cosh d₃)/(sinh d₂ sinh d₃),
  −cosh s₂ = (cosh d₂ − cosh d₃ cosh d₁)/(sinh d₃ sinh d₁) (and cyclically), with L1 and S holding with Ψ(s) = sinh s.

**Classification by the signs of the sides (from L2).** Measured against the drawn figures, using the
engine's crossing test:
- plain (convex) figure ⇔ every finite signed side is positive;
- VVU: s₃ (vertex to vertex) is always positive. Exactly one of s₁, s₂ negative ⇔ the orthogeodesic crosses g₃
  (**crossed quadrilateral**). Both negative ⇔ no crossing: this is the convex quadrilateral with angles
  π − α, π − β, so the given data does not describe a figure with angles α, β; reject it as a solution.
- VIU: s positive ⇔ plain; s negative ⇔ crossed.
- VUU: s₁ (foot to foot) is positive; one of s₂, s₃ negative ⇔ the corresponding orthogeodesic crosses
  (**crossed pentagon**).
- IUU: plain ⇔ s > 0; crossed ⇔ s < 0 (the latter needs the flipped sign C = −cosh d on one U, as in the
  engine's current crossed IUU).
- UUU: plain ⇔ C as in the table, all sides positive. Crossed ⇔ one geodesic separates the other two; label
  it g₁ and use C₁ = −cosh d₁; then all three sides are negative. With C₁ flipped but g₂ or g₃ in the middle,
  the side signs are (+,+,−) or (+,−,+) and L1/S fail by a sign: relabel instead.
- VVV: valid triangles are exactly the class (+,+,+), i.e. α + β + γ < π.

So for patterns with a V vertex, "crossed" is not a separate Gram sign: it is the same Gram matrix, and the
plain/crossed toggle selects solutions by the sign class above. The page should say so for crossed patterns
with a V vertex: "a crossed figure uses the same three geodesics as a plain one; at the vertex, the
interior angle of the plain figure is π − θ".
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

## 5. Tests (in `hypertrig.test.mjs`)

- For every pattern and variant: generate random valid configurations from three geodesics, measure the six
  quantities from the geometry, then for **every** admissible choice of given quantities solve and recover
  the others (within 1e-9 relative), counting solutions correctly in ambiguous cases.
- Every displayed identity holds numerically on random configurations of its pattern.
- The drawn figure measures what was asked (angles, side lengths, orthogeodesic lengths), and the crossed
  variants really cross.
- Impossible data gives the expected message; JSON round trip keeps pattern and data.

In the final report, list for each pattern: the identities displayed, which data choices give closed forms and
which are solved numerically, which can have two solutions, and whether crossed pentagons exist.

## 3c. Angles of crossed figures (owner decision, 2026-12-05: interior-angle convention)

The angle the user enters at a V vertex is the **interior angle of the figure as drawn**. For a crossed
figure (VVU, VIU, VUU) the interior angle at a vertex k adjacent to a negative side is π − θ_k, where θ_k is
the angle in the plain convention of 3b (C_k = cos θ_k). Verified on random data: replacing θ_k by π − θ_k
in the plain Gram matrix yields exactly the sign class whose negative sides are adjacent to k ((+,−,+) for
k = 1 and (−,+,+) for k = 2 in VVU; (+,+,−) or (+,−,+) for VUU; (−) for VIU), whenever a crossed figure
exists.

Solver rule (all patterns with a V vertex; no Gram sign flips):
1. Solve in the plain convention of 3b. For each given angle, try both θ and π − θ as the plain-convention
   value; the unknown quantities are solved as before (multi-start Newton, all solutions).
2. For each solution compute the signed sides (L2) and its class. Convert to **figure angles**: class with no
   negative side → figure angle = plain angle at every vertex (plain figure); negative sides all adjacent to
   one vertex k → figure angle at k = π − θ_k, plain at the others (crossed figure); VVU class (−,−,+) is the
   convex figure with figure angles π − θ₁, π − θ₂ (plain figure).
3. Keep a solution iff its figure angles equal the given angles and its type (plain / crossed) matches the
   toggle. Deduplicate.
4. Display figure angles, and side lengths as positive numbers with the figure type stated; the identities
   are displayed in the plain convention (3b) with a line saying which vertex angle was replaced by its
   supplement, e.g. "crossed at vertex 1: θ₁ = π − α₁ in the laws below".

Consequence, e.g. VVU with given α₁, α₂, d: plain toggle → 0 or 1 figure; crossed toggle → 0 or 1 figure
(checked on 800 random triples: 486 give none, 229 only a plain figure, 85 one plain and one crossed). Data
with side lengths can give two solutions as usual. UUU and IUU keep the sign-flip construction of 3b.

Implemented in `hypertrig.html` (engine: `lawData`, `signedSides`, `classify`, `solve` wrapping `solveRaw`,
`measuredSides`, `identities(pattern, crossed, {solution, right})`).

## 3d. Right-angle subcases (owner request, 2026-12-05)

Each V vertex gets a **right angle** checkbox next to its angle field. Checking it sets that angle to π/2
(C = 0, S = 1 in 3b), counts it as one of the given data, and the page names the figure and shows the
simplified laws below *in addition to* the general ones. All formulas were checked numerically against
figures built by `GTRI.figure` and measured on the drawing (relative error ~1e-13).

- **Right triangle** (VVV, γ = π/2; hypotenuse c, legs a, b opposite α, β):
  cosh c = cosh a cosh b (Pythagoras, Thurston 2.6.13); cosh c = cot α cot β; sin α = sinh a / sinh c;
  cos α = tanh b / tanh c; tan α = tanh a / sinh b; cos α = cosh a sin β (Thurston 2.6.14), and the same with
  (a, α) ↔ (b, β).
- **Triangle with one ideal vertex and a right angle** (VVI, α = π/2): cosh c = 1 / sin β (Thurston 2.6.12).
- **Lambert quadrilateral** (VVU with α = π/2: three right angles, acute angle β; orthogeodesic d;
  c joins the two vertices, a joins the β-vertex to its foot, b joins the α-vertex to its foot):
  cos β = sinh b sinh d; cosh c = cosh d / sin β; sinh a = cot β coth d.
- **Right-angled pentagon** (VUU with α = π/2; orthogeodesics d₂, d₃; s₁ joins the two feet):
  sinh s₂ sinh d₃ = cosh d₂, sinh s₃ sinh d₂ = cosh d₃ (Thurston 2.6.17: the product of the sinh of two sides
  equals the cosh of the side opposite), cosh s₁ = coth d₂ coth d₃.
- **VIU with α = π/2**: sinh s = 1 / sinh d.
- Impossible combinations get a message, not a figure: two right angles in VVV; two right angles in VVU
  (det G < 0 but the sides a, b vanish: there are no hyperbolic rectangles); in general reject any
  solution with a zero side.

In the tests, check every formula above against the drawn figure, and check that VVU with two right
angles is rejected with a clear message.

## 3e. Asymptotic pairs as angle 0 (owner decision, 2026-12-05)

An asymptotic pair is the limit θ → 0 of an intersecting pair (and also d → 0 of an ultraparallel pair):
in 3b it has C = 1, S = 0. So the page shows **four patterns**, by the number of ultraparallel pairs:
**III** (triangle), **IIU** (quadrilateral), **IUU** (pentagon), **UUU** (hexagon), each with its crossed
variant where one exists. An angle of 0 (checkbox "ideal (0)" next to the angle field, or typing 0; also
d = 0 in a U field) makes that pair asymptotic and counts as one given datum, so every figure needs exactly
three data: AAA = III with three angles 0, IIA = III with one angle 0 and two more data, AAU = IIU with both
angles 0 and one more datum, etc. The engine keeps its ten internal patterns; the page maps "I with angle 0"
(or "U with d = 0") to the internal A pattern before calling the engine. The figure name says what it is
("triangle with one ideal vertex", "ideal triangle", "quadrilateral with two ideal vertices", ...).

Picker (owner decision, 2026-12-05): the crossed variants are buttons of their own, marked with a leading ×, in place of
the crossed checkbox: **III · IIU · ×IIU · IUU · ×IUU · UUU · ×UUU**, each with its Klein icon (the ×
icons show the self-intersecting figure).
