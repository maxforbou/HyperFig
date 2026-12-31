# Changelog

All notable user-visible changes to HyperFig are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), with new work collected under
**Unreleased** and grouped into milestone releases.

## [Unreleased]

### Removed

- Removed the invisible Grid setting and grid snapping. Draw a hyperbolic grid with the Coordinate grid tool (N) and delete it when no longer needed.

### Changed

- Ordinary measurement labels use stored, object-relative placements chosen separately in each model. Angle labels stay within about 25 px of their own arc or right-angle mark, length labels stay within 25 px and the middle 60% of their segment, and area labels stay inside their polygon. Every label stays on-canvas. Placements follow later edits and arc-radius changes, and old scenes without them keep their previous anchors. In crowded scenes, the best available candidate can still overlap and remains draggable.
- Pasted and duplicated points, including points in groups, receive the next free letters instead of copying source labels. Exact quantity remains available after a construction.
- The ordinary SVG background control is now labelled “SVG background” to distinguish it from PNG export's separate background choice.

### Added

- Edit → Tidy labels and the canvas context menu recompute automatic length, area and angle measurement placements in one undo step, leaving dragged labels fixed.
- In-app anchored dialogs replace native prompt and confirmation boxes. The shared label editor has a live KaTeX preview and validation, stroke colour offers palette and recent swatches, and Point at distance offers temporary direction ghosts with mouse and keyboard control.
- SVG export now offers Transparent or White background. White covers the complete cropped viewBox in ordinary and editable SVG, persists with export settings, and leaves PNG's independent background choice unchanged.

### Fixed

- Fixed-width half-plane and band TikZ exports include the full real-axis range and complete GTRI label bounds. Closed SVG arcs keep their shape at subpixel precision, automatic measurement labels recompute without old-model collisions, crossed HyperTrig presets produce crossed figures, and same-panel editor buttons remain clickable while canvas actions still commit pending edits.
- TikZ export places labels for the printed size of the figure, where text stays 10 pt while the drawing shrinks, so labels that are clear on screen rarely print on top of each other. Angle labels stay in or beside their own angle, and length labels nearest their own segment when there is room. Labels you dragged keep their place, and the figure itself keeps its size, though in a small, crowded figure of given width the labels can make the picture clearly wider than asked. Labels of objects with an accent style are no longer framed. Animation frames, SVG, PNG and scene files keep the canvas positions.
- Measurement labels keep their centres on the meaningful side: inside an angle sector beyond its mark, inside a polygon for area, and outside a polygon for its side lengths. Correct side takes priority over clearance; any remaining contacts are reported.
- Automatic area and angle measurement labels keep clear of their own polygon sides, angle sides and angle marks. Length and distance labels keep a small gap from their measured segment and avoid other drawn curves.
- HyperTrig angle labels move along their bisectors until their boxes clear both adjacent sides, including right angles. Measurement labels no longer block choosing an underlying point with Measure. The half-plane reflex label no longer overlaps its vertex label.
- Point-at-distance ghosts use the nearest visible labelled point on each side of the origin when one exists. Otherwise they say This way or Other way, show a tangent arrow, and use the same wording in the status line.
- Point-at-distance ghost dots are centred on their exact candidate points, with labels placed beside them and kept inside the canvas. Rejected and accepted coordinate edits restore the proper readout.
- Browser regression tests now wait for the exact edit-mode, preview, disclosure and panel-text states they assert, with bounded timeouts that report the last observed state instead of relying on render timing.
- Standalone SVG exports resolve every CSS variable to a concrete colour, including the model boundary and ideal-point fills in every model, preset and theme.
- HyperTrig angle labels sit inside their angles on the bisector just beyond the arc, at normal size with inline π fractions on canvas, SVG and TikZ. Invalid vertex-cycle reports no longer name a surface: sums above 2π are identified explicitly, and smaller non-cone sums retain the 2π/k requirement. The crossed-UUU cheat-sheet figure and all figure PDFs are rebuilt from their sources.
- Dark mode now uses light screen ink while exports retain their light palette. SVG and PNG exports include grid and labels without browser confirmation dialogs. Ideal-point labels remain finite in half-plane and band exports. Small-coordinate geodesics and angle calculations are more stable.
- HyperTrig now writes version-2 scene files and preserves every current pattern, including ideal vertices and nonstandard orders, while applying legacy renames only to compatible old files. Crossed ideal triangles are rejected, angle labels sit at their vertices in SVG and TikZ, and oversized Klein pole markers no longer prevent compilation.
- Custom gluing now handles direct and reverse vertex identifications correctly, accepts valid cone points, rejects invalid angle sums, and reports genus and orientability from topology rather than area alone. Triangle centres produce true Dirichlet domains when robustly computable and explicitly identify recentred fallbacks. Vertex coronas include vertex neighbours and are distinct from word-length layers.
- Non-convex polygons now report reflex interior angles and the correct area, with matching large-sector arcs. Circle, hypercycle and horocycle arcs use the intended short branch and exact endpoints, and their lengths no longer include a closing chord.
- Typed-angle rays and geodesics now use their exact hyperbolic tangent and the clicked base direction. Perpendiculars work on their carrier, straight-angle bisectors are perpendicular, off-axis distances and Fermi grids start at the exact foot, transformed and pasted carriers are rebuilt, curve snapping is exact, zero-distance hypercycles are rejected, and polygon-distance tests use the Klein chart.
- Parabolic isometries now fix the chosen ideal point. Glide reflections report the correct signed and translation lengths and reflection-aware half-plane matrices; editing a point-defined length takes effect, composition follows its displayed order, transformed geodesics retain their direction, negative-determinant half-plane matrices work, and long translations remain numerically stable.
- Perpendicular bisectors now use the correct orthogonal-circle centre and radius. Common perpendiculars retain their resolved type and meeting/asymptotic explanations in drawing, construction and export, including the empty no-common-perpendicular case.
- Generalized triangles show every vertex field, disable only side fields incident on ideal vertices, propagate infinite ideal-side values through measurements and exports, reject numerically degenerate figures, and anchor angle labels at their vertices.
- Word axes accept compact letter words, trace through the fixed domain chart, retain drawable partial pieces with explicit nonclosure counts, and identify primitive versus full translation lengths. All 12 Bolza systoles trace correctly from both the named-surface and regular-octagon routes.
- Free-point coordinate edits reject nonfinite and out-of-disk values without changing the point or its readout. Changing tools clears Exact quantity, partial gluings report their pair counts, side-identification wording distinguishes endpoint orientation from group orientability, and inverse side labels no longer show raw braces.
- Angle measurements between segments and rays now use exact carrier tangents toward the other drawn endpoint, so shared-endpoint arcs follow the visible pieces and values are no longer supplementary or sample-rounded. Crossing geodesics retain the acute-angle convention with matching arcs in the app, SVG and TikZ.

## [1.1.0] - 2026-12-22

Generalized-triangle labels stay inside a triangle when they fit and otherwise sit on a ring just outside it,
with short leaders and, in exports, a background box. Tilings can be bounded by a hyperbolic radius and draw much
faster. The models are ordered Disk, Half-plane, Band, Klein.

### Changed

- Model selectors and the M shortcut now list Disk, Half-plane, Band and Klein, keeping the three conformal models together and the projective model last. Saved scenes retain their stored model unchanged.
- Automatic generalized-triangle labels on the exterior ring now have an opaque export-background box in TikZ and SVG, while inside labels remain unboxed. Label centres, leaders and screen placement are unchanged.

### Added

- Tiling extent now selects a hyperbolic radius with an exact expression and a tanh(radius/2) disk-fraction hint, or the previous corona count. New tilings default to radius 3.75; selection, context menus, Undo, scenes and share links preserve both modes, while old scenes without an extent load as coronas.

### Fixed

- Disk and Klein now decide generalized-triangle label placement per triangle and separately for screen and paper. A triangle whose shown labels all fit inside at full size keeps its exact 141e inside layout; otherwise every automatic label uses a local ring just outside the triangle. Plain rings are cyclic and all leaders are short, thin and grey, at most 0.6 disk radii, avoid finite geometry, other labels, extended-carrier parallels and one another. Custom, dragged and infinite-value labels retain their established placement; HyperTrig diagrams are unchanged. Negative exact fractions keep their sign and 1 replaces 1/1. Computed-width crops retain the 1 mm vertical allowance so glyphs are not clipped.

- Generalized-triangle automatic labels now use their actual on-screen extents for the screen search and their actual 3 cm paper-extents for the TikZ search, with separate cache entries. TikZ first keeps a label at its exact screen centre when its paper-size box fits and its carrier ownership is unambiguous, then searches independently for the others. Existing candidates are refined with fewer carrier crossings first, while staying inside the ambiguity budget; clean labels are left alone. HyperTrig's diagram labels retain their established placement.

- Generalized-triangle labels now compare existing candidates in screen space and prefer the one closest to its own side, perpendicular or vertex. When every such candidate is ambiguous, the original 139c choice is retained and reported. Carrier extensions receive a stronger penalty, preferring fewer crossings and crossings closest to a label-box edge. Refinements retain the original candidate set, fallback stages and stage-one floor, and are accepted only when they preserve containment, non-overlap and the original carrier-crossing ceiling; otherwise the original packing is used unchanged.

- Generalized-triangle labels now keep every finite automatic or named value inside the model without covering drawn geometry or another label. Relocation precedes font sizing and compact two-line values. Full-carrier geodesics inform ownership and collision checks; finite sides, perpendiculars, angle arcs and right-angle marks remain exact obstacles. Screen, SVG and TikZ share one search, preserve dragged labels and infinite-value exterior positions, and keep labels within hyperbolic distance 2 of their sampled targets. The 0.6 mm offset calculation uses correct units, and any rare leader is short, straight and does not cross the drawn sides.

- Radius-bounded tilings now keep exactly the tiles whose minimum hyperbolic distance from the tiling centre is less than the chosen radius, using convex tile geometry and sound expanded-parent pruning. Visibility-dependent inspector selectors refresh their fields immediately, including Extent, isometry matrix chart and coordinate-grid mode.

- Large tilings render with cached canvas measurements and batched canvas fills and strokes. Every hyperbolic triangle and regular tiling in every parameter order uses one exact-word combinatorial boundary-state construction, with no precomputed tables or geometric-search fallback. Matrix and fan drawing reuse cached kite points and matched-kite parity instead of repeated geodesic and adjacency work. The triangle cap is now 200,000.

- Geodesic guide arrowheads now point in the defining direction in disk, Klein, half-plane and band, including both click orders and translation, distance and isometry tools. TikZ width mode lets its bounding box include paper-sized labels instead of clipping them with a separately scaled model box. Generalized-triangle labels prefer nearby non-overlapping positions inside the model, with a carrier-local search before moving further away; only infinite side labels may use ideal exterior positions. HyperTrig simplifies crossed sign substitutions into compact documented identities and prints elementary trig/hyperbolic powers as $\cos^2$ and $\cosh^2$.


## [1.0.0] - 2026-12-17

First stable release. HyperFig adds a figure bank for illustrating isometries, hidden helper points with in-place
editing of figures and groups, construction previews for every tool, Save As with editable SVG, readable TikZ,
and counterclockwise angle measurement; HyperTrig typesets its figures in KaTeX and gives closed-form formulas from named inputs. Geodesics are directed, tilings and grids are draggable and fast to preview, and generalized-triangle figures size their right-angle marks and place their labels for print; a trigonometry cheat sheet accompanies the apps. Two public beta passes and a full
review preceded it.

### Added

- A two-page trigonometry cheat sheet for generalized triangles (`cheatsheet/generalized-triangles.pdf`, with LaTeX source and HyperFig-drawn figures), linked from the README.
- HyperTrig accepts three named or mixed named/numeric inputs and shows closed-form solutions from the same generalized-triangle laws, without a numerical solve or drawing. It supports all ten patterns and crossed sign conventions, exact numeric expressions, Greek/subscripted names, dependency-ordered KaTeX, per-formula LaTeX copying, fully substituted forms, and both SSA-type branches with explicit conditions.
- Angle measurements at π/2 within 10⁻⁹ now use a three-point square with legs 0.7 times their arc radius by default, with a saved per-measurement square/arc override and matching canvas, SVG, editable SVG, PNG, print and TikZ output. Generalized triangles show the corresponding squares at right I vertices and both feet of every U truncating perpendicular in HyperFig, HyperTrig and their labelled diagrams; the Gtir Right-angle marks toggle controls them without changing numerical labels.
- Generalized-triangle measurement labels are centred on their computed model positions, with angle, side and common-perpendicular defaults derived from arc geometry and the painted font scale. Crowded and crossed figures search both arc-normal directions around nearby candidates, preserve dragged offsets, and export the same placement to canvas, SVG, PNG, print/PDF and TikZ. HyperTrig uses matching labels in both models.
- Crossed HyperFig generalized-triangle U-foot squares now follow the finite common perpendicular and polygon side into the lobe containing that foot, including after controller transforms and legacy-scene recovery. The configured radius is preserved even when a very small crossed lobe cannot contain the full square.
- Generalized triangles now show crossed identities in the figure’s own positive angles, common-perpendicular lengths and side lengths. The plain-law substitution flips cosh at the geometric crossed vertex and C for every side, with finite-only equations after ideal vertices; plain identities and solvers remain unchanged.
- Generalized-triangle TikZ keeps the exact canvas model centre in natural-scale and computed-width output across all four models; paper font scaling affects collision and crop bounds only. Crossed and plain region fills use the same effective colour and opacity in TikZ, SVG and PNG.
- Direct regular and triangle tilings have live centre and direction points. Their geometry follows defining-point dragging, coexists with dragging other objects and supports ordinary pan/undo behaviour.
- Band-model grids and other curved paths use explicit circle and geodesic equations, adaptive 0.3-pixel screen-space subdivision and visible-chart clipping, with matching canvas, SVG, PDF and TikZ samples. Numerical helpers expose the exact circle residual, band distance and positive-root geodesic formulas.
- Generalized-triangle right-angle markers keep nominal size on long sides but cap each leg or short angle arc at 40% of either incident drawn side. Measurement labels now keep a visible 0.6 mm box clearance from sides, angle arcs and right-angle squares, on canvas and in every export.
- HyperFig's test runner now emits one GitHub Actions error annotation with an escaped, bounded message per failing test and a final pass/fail notice. CI-sensitive reflection and domain-filling checks now wait for their actual object and render states.
- Added hidden, unlabelled helper points by default for construction clicks on empty space, faint selected/hovered defining-point handles for editing, Show point with consecutive naming, and a persistent **New helper points: hidden (default) / shown** setting. Intentional points and saved-scene visibility and labels remain unchanged, and helpers never export.
- Added **Delete point, keep dependents** to point context menus: direct constructions retain fixed positions, circles remain editable by centre and radius, and one Undo restores every removed link.
- Added in-place point editing for any group: double-click or use Edit figure/group points, drag hidden joints, move the stick figure’s head by its circle, or delete individual joints with ordinary or dependent-preserving deletion. Handles remain hidden in every export.
- Added **Insert → Figure**: original chiral stick figure, flag, letter F and half-headed arrow drawings for illustrating isometries. They follow the cursor, have a hyperbolic size parameter, arrive as one selected group with hidden construction points, share the Group tab and all ordinary isometries, and survive undo, JSON, editable SVG, TikZ and SVG without a special figure type. Empty-canvas right-click offers the same choices.
- Added exact, dashed previews while completing Perpendicular, Horocycle, Arc, Common perpendicular, coordinate-grid, midpoint, Point at distance, transformation and isometry constructions; three-point Circle previews now use the actual circumcircle. Temporary previews never create scene objects or history.
- Edit now shows Undo and Redo at the top, organized clipboard, grouping and stacking sections; File includes Save As with Ctrl/Cmd+Shift+S. Right-click menus group style, label, centring, object actions, stacking, clipboard, visibility and Delete.
- Side tabs are ordered Select, Group, Measure, Objects, Isometries, Layers, Styles, Settings, with matching keyboard navigation and last-tab restoration.
- Free Polygon now previews placed sides, the rubber band and a faint closing side as dashed geodesics in every model, including the snapped cursor and ideal endpoints.
- Right-clicking a regular tiling, triangle tiling, Group domain or vertex-corona orbit offers guarded Add corona and Remove corona commands, preserving identities, styling and links in one undo step.
- Shift+C recentres on the pointer while the view is over the canvas, using the same animation and undo entry as Centre on selection. Ctrl/Cmd+V places a ghosted copy at the cursor and commits on click, with Escape/right-click cancellation; Ctrl/Cmd+Shift+V and Paste in place retain the original behaviour.
- Right-clicking while using free Polygon places the last vertex and closes, with ordinary snapping, duplicate suppression and ideal-point support. Existing points are reused, while too few vertices leave the polygon in progress. Backspace or Delete removes the last pending vertex and removes a newly created point that nothing else uses; removing the only vertex cancels the polygon.
- Added File → Save As with JSON and editable-SVG formats, safe scene metadata, format-preserving repeat saves, and opening of editable SVG files.
- Added Plain, the default style preset for new figures: every style class is black and solid, with a white background and Paper's palette. Legacy scenes with no stylesheet still open as Paper.
- Added a combined Polygon tool, with a persistent Vertices | Regular switch and the existing live ghost and Place at centre options.
- Added a View → Move plane toggle for mouse-only hyperbolic translation and rotation on the canvas, including over objects.
- Added platform-specific Windows/Linux and Mac keyboard guidance, plus discoverable hyperbolic-plane gesture hints.
- Added this changelog and displayed the application version in the documentation footer and exported figure headers.
- Added a contributor guide for preparing and reviewing round-based pull requests.
- Added a grouped bibliography and cited Hodgson–Weeks for the finite systole-search bound.

### Changed

- HyperTrig simplifies symbolic formulas to the documented cosine, sine and side-law notation, typesets inverse-hyperbolic operators and dependency labels with KaTeX, gives explicit sign-domain conditions, and handles rotated and reflected patterns as well as the canonical names.
- Geodesics are directed from the first defining point P to the second Q, with arrowheads on construction and orientation-sensitive tools, literal point-name hints, and positive translations moving P→Q. Legacy scenes migrate their signed translation and point-at-distance expressions so existing figures keep their positions, while Fermi grids and reflections retain their geometry.
- Coordinate-grid controls now use words that vary with the grid: Radius step, Circles, Rays and Start angle; Offset step, Step along axis/horocycle, Offsets or Horocycles per side, and Cross-geodesics or Geodesics per side. Object inspectors, context menus and documentation use the same labels without symbolic abbreviations.
- Tilings, coordinate grids and one-shot triangle-group surfaces return to Select after a successful build, leaving the new object selected. Polar/Fermi/horocyclic inputs debounce typed expressions but update number spinners immediately, with shared geometry caches for previews and completed objects.
- Large tiling previews update more quickly without dropping outlines or reducing placed-figure detail, including four {2,3,7} coronas.
- Ordered angle measurements sweep counterclockwise from the first choice around the vertex, including three-point and vertex-plus-curves routes. The same sector drives canvas and TikZ arcs; new scenes store `angleOrder: "ccw"`, while old scenes without it keep their previous sector. Automatic two-curve and bulk polygon-interior measurements retain their interior angles.
- Renamed Paste to `Paste at cursor` throughout the UI and docs. Its Edit and context actions begin ghost placement at the last canvas anchor instead of silently pasting at the copied coordinates. Paste in place remains distinct.
- Custom measurement Labels follow the name/value toggle: `α = value` when enabled, and `α` alone when disabled, while preserving decimal or exact formatting on screen and in TikZ. Choosing a HyperTrig preset keeps the first Data field visible.
- Tiling and orbit counts now use Coronas, distinct from drawing layers; old scenes and internal JSON keys remain unchanged. Legacy reflection tiling retains its Reflection depth label.
- Typeset HyperTrig's mathematical figure labels and the shared generalized-triangle diagrams in KaTeX, with their side colours, measurement colours and dark-mode halos retained. HyperTrig SVG exports include the fonts and native SVG glyphs needed to display those labels offline.
- Made TikZ exports hand-readable and easy to edit: named shared coordinates, semantic object macros, compact four-decimal numbers, indented paths, comments identifying each object and its owner, and preambles limited to the macros, styles, libraries and packages the figure uses. Inline macros now survive repeated picture inclusion, while all export dialog options continue to work.
- Combined regular and triangle tilings into one Tiling button with a remembered {P,Q} | (p,q,r) switch, reducing the toolbar from 30 to 29 tools; old tool names, scenes and links still open their original mode.
- Group action offers only Known surface and Glue my own polygon for new scenes. Reflection-source scenes still open, and the Group tab reports the computed group type and orientability, including genus for custom gluings whose closed surfaces have valid 2π vertex cycles.
- Ordinary curve tools now use the main style by default, and Polygon or Regular polygon modes open through the same Y shortcut with remembered mode and legacy tool identifiers supported.
- Future rounds will use their own `round-N` branch and a pull request reviewed by the outside reviewer or the owner.
- Replaced browser-reserved New/TikZ promises with Alt/Option+N and Ctrl/Cmd+Shift+E, and made the generalized-triangle diagram a compact collapsible canvas panel.

### Fixed

- HyperTrig now prints compound powers and expanded definitions with correct LaTeX precedence, refreshes symbolic formulas immediately when any defining mode or field changes, hides the numeric empty-solutions message when symbolic formulas are present, and names SSA roots by their +/- branch. Numeric-symbolic branches must satisfy the unsquared law and the realizability conditions. Validity conditions use reader-facing quantities and discard redundant bounds. HyperFig names its isometry types and waits for explicit Save before committing a new isometry.
- Stick figures keep their hidden defining points hidden during ordinary selection; clicking, dragging, transforming and deleting any part acts on the whole figure, with only Edit figure points revealing joints. Repeated translations can reselect the intended axis through a copied group and compose numerically by distance, including undo/redo.
- Generalized-triangle labels use actual typeset extents and avoid other labels, angle arcs, I-vertex and U-foot right-angle squares, and full-carrier crossing points with identical placement on canvas and in exports, while preserving centre equality in natural and computed-width TikZ.
- Crossed generalized triangles now have one consistent fill over both lobes in HyperFig and HyperTrig exports. Every displayed crossed side value is the positive measured polygon length in the Solutions table, diagrams, measurement and Objects panels, and all exports; solver signs remain internal.
- Corrected surface side pairings: the default reversed-endpoint maps are holomorphic and hyperbolic, while a flipped custom pair is anti-holomorphic. Group words, lifts, coronas, vertex-cycle validation and type reporting now use those resolved maps.
- Right-clicking a polygon interior now opens its context menu, and right-clicking with Polygon active no longer creates a point.
- Canvas scrollbars now use native-looking rectangular handles over flat, square-ended tracks in both themes, without slider artifacts at the ends.
- Corrected Drop perpendicular to use the main curve style by default.
- Fixed missing LaTeX commands, control characters, and formula rendering in the offline documentation, and corrected the verification terminology.
- Copy names in Objects and Group tabs now use readable fallbacks such as “a point”, “a geodesic” and “saved isometry” for unnamed references, never internal object identifiers, including unnamed single images.
- Documentation generation and all browser/export test artefacts now use only committed inputs and installed workflow dependencies. Test-generated files live in a temporary OS directory instead of relying on local cache or results folders.
- Objects and Group tabs now distinguish transformed copies by their mirror, centre, angle, translation distance, or saved isometry and power. These live panel descriptions follow reference renames and scene restoration, are included in row-button accessible names, and never change drawing labels or SVG, editable SVG, PNG and TikZ exports.
- Bulk polygon interior-angle rows now identify the correct vertices in order for ideal, mixed ideal/finite and ordinary polygons, with names unchanged by row reordering or deleting another measurement.
- Circle radii must be positive and finite, with invalid field edits restoring the last valid value. Exact distances, levels, grid counts and isometry matrix entries reject non-finite expressions, and SVG, editable SVG, PNG and TikZ exports reject invalid legacy geometry rather than silently substituting zero or emitting division by zero.
- Regular-tiling fills now honour Fill and Selection colours and opacities on canvas and in SVG, editable SVG, PNG and TikZ while retaining every tile outline.
- Autosave no longer offers to restore a scene containing only hidden, unfinished-construction helpers.
- Documentation quick start includes showing all polygon interior angles, and generation rejects missing-text placeholders without treating bibliography values such as `full_auto=null` as errors.
- Repeated measurement-label collision checks are now memoized within each placement, keeping generalized-triangle scenes with many prior labels responsive under throttled CPU conditions. Label placement still follows current geometry and edits.
- Reflecting, rotating, translating and applying a saved isometry to a whole group now produces one grouped image containing every member, follows later transforms and scene saves, and is fully removed by one Undo. Member-local transformations in point-edit mode still affect only the chosen member.
- Midpoint, Reflect, Rotate, Translate and Point at distance now show every requested construction preview after their first choice, including all members of a grouped figure. Each grouped member has its own preview identity, avoiding a shared cached point in place of the complete figure. Escape, tool changes, Undo and model changes clear the ghosts without adding scene objects or history.
- Ctrl+G disclosures in Objects now toggle by click, Enter or Space, stay in their chosen state while the current scene is displayed, and start expanded in a newly loaded scene.
- Bulk polygon angles identify their defining polygon vertex in the Measurements rows instead of repeatedly naming every helper point P. Unnamed helpers now show a bare value on canvas, SVG, editable SVG and TikZ in exact and decimal displays, with no dangling equals sign. A custom label remains alone or changes to “label = value” according to the name switch. Ordinary labelled-point names are preserved, and selecting an angle row highlights its vertex.
- Ctrl/Cmd+P and Export → Print / PDF now print only the cropped exported figure on one A4 landscape page, excluding editor controls, selection highlights, construction ghosts and helper handles.
- The Objects list now uses all free remaining panel height before scrolling, while short lists retain their natural height.
- Circle images under hyperbolic isometries now preserve the exact transformed hyperbolic centre and radius instead of using an ill-conditioned three-sample chart-space refit.
- Corrected the inserted stick figure’s neck/head tangency, Size-scaled head radius and arms (now an Egyptian-dance pose facing right: forearms up and down, hands pointing outward, symmetric legs with both feet pointing toward the raised hand), and gave Letter F a shorter horizontal crossbar from the geometric midpoint of its stem.
- Header menus remain reachable and correctly positioned when the header scrolls horizontally.
- Generalized-triangle panel diagrams now support every permutation of ideal, intersecting and ultraparallel vertices, including ideal/right-angle data opened from HyperTrig, and retain the α, β, γ labels of ideal vertices.
- Switching models clears pending construction ghosts without changing the pending steps or scene history.
- Reflex angle labels now sit beyond the drawn arc along its bisector and extend away from the vertex on canvas and in TikZ, with quadrant-appropriate anchors. Convex, polygon-interior, legacy and dragged labels retain their earlier placement. Klein geodesic chords now register their paths for measurement picking.
- Construction clicks now commit the actual pointer position used by previews, instead of relying on a potentially stale hover cursor. The preview regression checks wait for app rendering rather than imposing a two-second wall-clock timeout.
- HyperTrig now preserves noncanonical ideal-vertex positions through solution values, drawing, identities, SVG/TikZ and Open in HyperFig, without replacing finite angles or inventing finite ideal-side lengths. HyperTrig also opens with the Data panel at the top.
- Tiling interior right-clicks reach Add/Remove corona, Group tiling fields display rational parameter values numerically, and Escape after a pending polygon restores a working Tab path through the menus.
- Measurement Label now replaces both the visible and exported annotation, and default compact-triangle angle labels avoid overlapping paper-space boxes.
- Generalized-triangle option fields remain hidden when another tool is active instead of overlapping the canvas and Tool options button.
- Opening a context menu during a right-button press cancels the pan and releases pointer capture without moving the view or closing the menu.
- Centre at cursor reports its target correctly rather than saying Centre on selection.
- Turning off Move plane no longer leaves its hint in the status bar or overwrites a newer message.
- Removing a polygon vertex with Backspace no longer undoes unrelated later edits, including edits made while the undo history is full; it deletes only the fresh point when another edit or undo/redo has changed the history tail.
- Measure no longer carries pending picks or a remembered angle polygon when the tool, mode or scene changes; deleting or replacing a stale target no longer swallows a new angle pick.
- Trim to segment and Trim to ray now accept existing defining points, independent points and shared polygon vertices as either endpoint, even when those points lie between curve samples.
- Selection, undo and scene changes now commit pending Selection, Group and isometry edits before replacing their focused controls, preventing edits from being applied to the next selected object.
- Context menus now ignore unchanged-viewport resize events and dismiss only on a real viewport change.
- Group and selection panels now preserve focused form controls until editing finishes instead of discarding their pending change events.
- The startup generalized-triangle prompt no longer overwrites the status and errors of other tools.

## [0.9.0] - 2026-12-11

### Added

- Added labelled generalized-triangle diagrams, with field/feature highlighting and all plain and crossed variants.
- Added live ghost previews and Place at centre for every click-to-place construction.
- Added four Group action sources: known surfaces, custom gluing, Reflection {P,Q}, and Reflection (p,q,r).
- Moved domain coronas, labels, tiling alignment, clipping, wrapped geodesics, axis words, orbits, and systoles to the Group tab.
- Added generalized-triangle Angle | Distance controls for each vertex, including zero-valued ideal vertices, optional crossed figures, and compatibility with older scenes and links.
- Added linked kernel-surface tilings and editable wrapped-geodesic objects with optional length annotations.
- Added a persistent Unsnap control, scrollbars, and a collapsible inspector.

### Changed

- Restructured the Group action tool and its prompts so only relevant options are shown.
- Made the tool-options strip grow to fit its contents and moved construction prompts and errors into it.
- Improved menu hit targets, narrow-window layouts, and the readability of hyperbolic tool icons.
- Distinguished ordinary objects, group members, construction curves, and measurements more clearly through styling and selection.

### Fixed

- Corrected Mac shortcut symbols, Option-drag wording, diagram control overlap, labels touching construction lines, and clipped diagram extensions.
- Fixed automatic distance measurements waiting for the intended Enter/Escape or third-point action.
- Fixed tooltips, status messages, object row selection, and inspector controls becoming stale after edits.
- Corrected polygon-vertex angle measurements and stabilized grouped construction editing.
- Staggered wrapped-length labels that would otherwise overlap.

## [0.8.0] - 2026-12-10

### Added

- Added triangle-group surface presentations through genus 7, with alias-specific linked tilings.
- Added Wiman, Picard, Bring, and standard regular-polygon domain choices.
- Added angled rays, extension of segments and rays, and geodesic/arc trimming.
- Added exact circular arcs and two-curve intersection snapping.
- Added an explicit Abandon action for the autosave restore banner.

### Changed

- Moved Wiman domains into the Triangle surface choices and kept older saved presets readable.
- Made ordinary construction curves black by default and left existing saved styles unchanged.
- Improved scrolling, context menus, tool requirements, and ideal-point placement.

### Fixed

- Fixed full circles and near-antipodal arcs in SVG output.
- Fixed object-list selection and stale selection inspectors.
- Fixed custom polygon trim and angle-input interactions.
- Preserved an already started drawing when abandoning an autosave.

## [0.7.0] - 2026-12-08

### Added

- Added fundamental-domain creation from custom side pairings and named reflection groups.
- Added complete vertex coronas, tiled-domain clipping, wrapped geodesics, and group orbits.
- Added editable side numbers, arrows, ticks, and angle marks for paper output.
- Added segments, nested groups and clipboard copying, midpoints, animated recentring, and text annotations.
- Added scene export with LaTeX packages and user-defined macros preserved across SVG and TikZ routes.

### Changed

- Made group selection and editing operate on the intended whole group or individual member.
- Kept tessellations invariant under the selected domain's group and aligned them with its tiling.
- Improved offline help, shortcuts, and the distinction between linked and independent objects.

### Fixed

- Fixed half-plane boundary ideal points, duplicate polygon vertices, and failed constructions leaving invalid objects.
- Fixed near-diameter and diameter geodesics in TikZ export.
- Corrected linked-group references after duplication, trimming, deletion, and undo.
- Prevented source curves and hidden construction points from painting unwanted marks in exports.

## [0.6.0] - 2026-12-07

### Added

- Added exact parameter sliders, animation, and frame-archive export.
- Added the exponential band model and the ability to change models without rebuilding a figure.
- Added PNG export, clipboard actions, share links, and browser autosave with a restore banner.
- Added previous-colour swatches, named LaTeX colours, dark mode, and persistent interface settings.
- Added snapping previews and constrained-point feedback.

### Changed

- Let exact angle input infer ideal vertices and right angles instead of requiring extra boxes.
- Reduced exact multiples of pi consistently in HyperTrig input, identities, drawings, and exports.
- Redrew hyperbolic tool icons and clarified their names and keyboard shortcuts.
- Kept measured labels draggable in model coordinates and followed by their constructions.

### Fixed

- Hardened construction, undo, model switching, and selection against invalid and duplicate objects.
- Fixed autosave failures being reported instead of crashing editing.
- Fixed wheel/pan behaviour and compact parameter and style panels.
- Corrected inconsistent colour, angle-unit, and measurement-value settings across exports.

## [0.5.0] - 2026-12-07

### Added

- Added saved isometry creation and application, including composition, inverse, and half-plane/disk matrix charts.
- Added live solved-figure placement for generalized triangles.
- Added a standalone HyperTrig page with crossed solutions, identities, SVG, and TikZ export.
- Added Open in HyperFig hand-offs carrying the current triangle and its exact input formulas.

### Changed

- Improved linked-image editing, matrix-chart validation, and multiple-solution selection.
- Kept generalized-triangle inputs and HyperFig/HyperTrig notation consistent.

### Fixed

- Corrected generalized-triangle labels, linked measurements, and export integration.
- Fixed supplementary-angle suggestions when only a crossed figure exists.

## [0.4.0] - 2026-12-07

### Added

- Added generalized triangles using triangles, quadrilaterals, pentagons, and right-angled hexagons, including ideal and crossed cases.
- Added the identities used by each construction and editable exact angle/distance inputs.
- Added polar, Fermi, and horocyclic coordinate grids linked to their defining objects.
- Added independent fills and dual colouring for (p,q,r) tilings.

### Changed

- Renamed HyperDraw to HyperFig and standardized natural-logarithm notation as log.
- Grouped the offline documentation around tools and regular figures.

### Fixed

- Corrected tiling polygon sizes and edge matching.
- Corrected triangle labels, generalized-hexagon sides, and quantity placement.

## [0.3.0] - 2026-12-06

### Added

- Added angle units in radians, degrees, and multiples of pi, with exact quantities when possible.
- Added draggable measurement values, per-angle arc radii, and angle-label positions that follow their figures.
- Added {P,Q} and (p,q,r) tilings with complete corona layers and exportable outlines.

### Changed

- Kept measurement labels at physical paper size independent of figure scaling.
- Made exact values available in readouts, fields, SVG, and TikZ consistently.

### Fixed

- Fixed arcs using the wrong angular sector and full-circle midpoint paths turning into lemons.
- Prevented arbitrary input expressions from breaking angle and measurement rendering.

## [0.2.0] - 2026-12-06

### Added

- Added standalone TikZ documents and reusable `hyperfig.sty` pictures with semantic drawing macros.
- Added natural-size and explicit-width exports, cropped figures with margins, SVG export, and print/PDF output.
- Added scene Save/Open as JSON and a searchable offline reference.
- Added vertex-corona layers and triangle-group tiling conventions.

### Changed

- Kept labels outside the geometry clipping scope so they remain visible in cropped exports.
- Made tool- and mode-specific export choices disable irrelevant dialog controls.

### Fixed

- Fixed clipped bounding boxes and label placement in cropped SVG and TikZ output.
- Made TeX comment line endings safe across export options.

## [0.1.0] - 2026-12-05

### Added

- Added a single-file, offline hyperbolic-geometry editor using Poincaré disk, Klein disk, and upper half-plane models.
- Added linked exact constructions for points, geodesics, segments, rays, perpendiculars, angle bisectors, polygons, circles, hypercycles, and horocycles.
- Added draggable constructions, undo/redo, styles, layers, and persistent scene structure.
- Added hyperbolic distance, angle, and area measurements linked to original objects.
- Made the app run without a server or network access and included a geometry test suite.

[Unreleased]: https://github.com/maxforbou/HyperFig/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/maxforbou/HyperFig/releases/tag/v1.1.0
[1.0.0]: https://github.com/maxforbou/HyperFig/releases/tag/v1.0.0
[0.9.0]: https://github.com/maxforbou/HyperFig/releases/tag/v0.9.0
