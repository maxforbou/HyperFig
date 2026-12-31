// Rebuild docs.html from hyperfig.html's own tool and shortcut lists. No network requests are made.
// Usage: node scripts/generate-docs.mjs [hyperfig.html] [docs.html]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { documentationKaTeX } from './docs-katex.mjs';
import { renderDocumentationMath, findInvalidInlineMath } from './docs-math.mjs';
const appPath = process.argv[2] || 'hyperfig.html',
  outPath = process.argv[3] || 'docs.html';
const app = fs.readFileSync(appPath, 'utf8');
const versionMatch = app.match(/const HYPERFIG_VERSION\s*=\s*'([^']+)'/);
if (!versionMatch) throw Error('Missing the single HYPERFIG_VERSION declaration in ' + appPath);
const VERSION = versionMatch[1];
function between(a, b) {
  return app.slice(app.indexOf(a) + a.length, app.indexOf(b, app.indexOf(a) + a.length));
}
const metadataSource = [
  `const TOOLS=${between('const TOOLS = ', 'const ICONS = ')}`,
  `const ICONS=${between('const ICONS = ', 'const TOOL_GROUPS = ')}`,
  `const GROUPS=${between('const TOOL_GROUPS = ', 'const SHORTCUTS = ')}`,
  `const HINTS=${between('const HINTS = ', 'function clonePreset')}`,
  'this.meta={TOOLS,ICONS,GROUPS,HINTS};',
].join('\n');
const metadata = vm.runInNewContext(metadataSource);
const { TOOLS, ICONS, GROUPS, HINTS } = metadata;
const macShortcutText = vm.runInNewContext(
  'globalThis.navigator={userAgentData:{platform:"Mac OS"}};\nconst IS_MAC_PLATFORM=' +
    between('const IS_MAC_PLATFORM = ', 'function formatShortcutLabels') +
    '\n({format:shortcutText})',
  {}
).format;
const macShortcut = (text) => (text.startsWith('Home') ? 'Fn+Left (Home)' : macShortcutText(text));
const sandbox = {};
vm.runInNewContext(
  between('// ==== GEOMETRY (pure, Node-testable) ====', '// ==== END GEOMETRY ===='),
  sandbox
);
const HG = sandbox.HyperGeometry;
const { katex, katexCss, licence: lic } = documentationKaTeX();
if ((katexCss.match(/data:font\/woff2/g) || []).length !== 20)
  throw Error('all 20 KaTeX fonts must be inlined in the committed bundle');
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const katexTex = (tex) => katex.renderToString(tex, { output: 'html', throwOnError: true });
const math = (tex) => `<span class="math">${katexTex(tex)}</span>`;
const icon = (id) =>
  `<svg class="tool-icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[id] || ''}</svg>`;
const largeIcon = (id) =>
  `<svg class="tool-icon large-icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[id] || ''}</svg>`;
const reviewIcon = (id) => `<span class="icon-pair">${icon(id)}${largeIcon(id)}</span>`;
const headerModelIcon = (id, label) => {
  const match = app.match(
    new RegExp(
      `<!-- GENERATED MODEL ICON ${id} -->([\\s\\S]*?)<!-- END GENERATED MODEL ICON ${id} -->`
    )
  );
  return `<span class="model-icon-cell">${label}<svg class="tool-icon" viewBox="0 0 16 16" aria-label="${label} model icon">${match ? match[1] : ''}</svg></span>`;
};
const notes = {
  select:
    'Click Unsnap in the left Select group to turn snapping off; click it once more to restore snapping. Its selected state is independent of the construction tool and is not cleared by choosing another tool. Snapping defaults to on and snaps to object points and rendered curve intersections. Click an object to select it; the last pick is primary and the others secondary. Shift+click toggles membership. Drag empty space for a selection rectangle (fully contained objects; Alt for touching). Alt+drag empty space moves the whole plane hyperbolically, and Alt+Shift+drag rotates it about the disk centre. Alternatively, toggle Move plane in the top bar to make left-drag anywhere on the canvas move the plane. Space/Tab cycles overlapping candidates. Drag selected geometry to move its free points. Space+drag or middle-drag pans; wheel scrolls and Ctrl+wheel zooms. With a selection, arrow keys nudge its movable free points by 1 screen pixel, or 10 with Shift; constructions update, and one quiet burst of arrows is one undo step.',
  point:
    'One click: sets a point. Hover previews existing points, on-curve snaps and intersections before you click. An intersection takes priority over either curve through it and creates a live point with both curves as parents. On-curve and intersection points stay constrained; Alt (or Shift) creates a free point instead. Click the boundary for an ideal point in every model. New points take the next free letter (A, B, …).',
  geodesic:
    'Two points: choose P first and Q second. Empty clicks construct any missing points. The second click finishes it; previews show a P→Q arrowhead and positive translation follows that direction. Trim to selected point replaces the geodesic by a segment; the original is deleted or hidden as a dependent carrier, with one-step undo.',
  ray: 'Start point, then a second point through which the ray continues to the ideal boundary. Blank clicks create points; the second point may be ideal. The ray stays linked to both defining points, and Length reports ∞.',
  midpoint:
    'Two points, or one segment: the hyperbolic midpoint on their geodesic, with the next free letter. It stays linked to its inputs. If either endpoint is ideal, the tool explains that no midpoint exists instead of creating one.',
  bisector:
    'Two points: the perpendicular bisector of the segment joining them, drawn as a geodesic.',
  angleBisector: 'Three points: a point on one ray, the vertex, then a point on the other ray.',
  perpendicular:
    'Two choices: the point, then a geodesic. Constructs the perpendicular from the point to that geodesic.',
  atDistance:
    'Origin, then geodesic. The exact quantity in Tool options supplies the distance (for example log(2), pi/3, 3/4). Two temporary ghosts then offer directions along the geodesic. Each uses the nearest visible labelled point on that side of the origin, if one exists; otherwise it says This way or Other way and shows a small tangent arrow. The status line uses the same names. Click a ghost or its button, use the arrows to switch and Enter to apply, or press Escape to cancel. The ghosts never enter the scene, history or exports, and the exact quantity remains after construction.',
  circle:
    'Centre then a radius point. Or switch to Through-3 in Tool options and choose three distinct points.',
  arc: 'First a curve, then two points on or near it: the arc along the curve between the two parameters. A geodesic-backed arc can be trimmed the same way: it is replaced by the segment, with the original deleted or kept hidden for dependents.',
  polygon:
    'Polygon (vertices or regular) is one toolbar button with shortcut Y. Vertices mode clicks vertices in cyclic order; right-click places the last vertex and closes, while the first vertex, double-click or Enter closes without adding a duplicate. Backspace or Delete removes the last pending vertex and removes a newly created point that nothing else uses; removing the only vertex cancels the polygon. Regular mode remembers this selection across reloads and offers the same construction as the former Regular polygon tool. Centre and first vertex asks for a finite centre, then an existing or new first vertex, possibly ideal. Centre and interior angle asks for a finite centre and a direction point, without keeping a direction helper. Sides is an integer n ≥ 3; angle input accepts usual expressions and deg / °, with 0 ≤ \\theta < (n−2)π/n and \\theta = 0 representing n ideal vertices. Both regular construction choices have a geodesic live ghost and Place at centre. Centred placement has hyperbolic circumradius 1 and direction 0, except that angle mode uses the current angle. Every result is an ordinary polygon linked to ordinary vertex points, with n-sided regular polygons identified in the inspector. Legacy scenes and links keep their polygon objects; an old regularPolygon tool identifier opens Polygon in Regular mode. Escape and tool switching cancel incomplete construction without partial objects; ghost geometry is omitted from picking and exports.',
  hypercycle:
    'Base geodesic first. Enter an exact distance to finish at once; otherwise choose a point at the desired offset from it.',
  horocycle:
    'An ideal point first, then a point on the horocycle — or enter a Busemann level instead. Ideal points lie on the boundary.',
  commonPerp:
    'Two geodesics. If they meet or are asymptotic, it reports zero with “no common perpendicular”; otherwise it constructs and measures their common perpendicular.',
  reflect:
    'An object, then the mirror geodesic. Constructs the reflection of every object you selected.',
  rotate:
    'An object, then the centre point. Enter the angle in radians (pi/3), or in degrees with a suffix (60deg or 60°).',
  translate:
    'An object, then a geodesic to translate along. The exact quantity is the signed distance of the translation: positive moves from the geodesic’s first defining point P to its second Q. Repeated translations on one axis retain object/group identity and compose by their distances.',
  newIsometry:
    'Choose one of nine icon-button types, follow the step prompts, use Back or Cancel as needed, then Save. Point-defined rotations, translations, glides and parabolic maps retain their references and update when those points move. Typed fields offer angle, signed distance and t alternatives. Composition picks saved isometries in order; matrices support real half-plane and complex disk charts.',
  applyIsometry:
    'Choose a saved isometry as a strip button, then Copy linked images or Move free objects. Copy n produces g(X), …, gⁿ(X); Move applies gⁿ once and reports constrained objects. With no current selection, choose the isometry and click objects one by one. Detach selected images to make them independent.',
  measure:
    'Automatic mode previews two-point distance. Click a third point for the angle at the second point, or press Enter (or Escape) to keep the distance. Explicit angles accept ordered point / vertex / other point, vertex + two curves, or polygon + vertex. New measurements follow the persistent figure-visibility preference.',
  tiling:
    'Tiling has one toolbar button and a {P,Q} | (p,q,r) segmented switch, remembered between sessions. In {P,Q} mode, set P and Q. Extent chooses Radius or Coronas; in (p,q,r) mode it is chosen independently for each ordered triple. New tilings use Radius, an exact hyperbolic-distance expression initially 3.75, and the hint prints the equivalent fraction of the Poincaré disk radius, tanh(radius/2). A tile is kept exactly when its minimum hyperbolic distance from the tiling centre is strictly smaller than the chosen radius: zero for tiles containing that centre, otherwise the smallest distance to one of its geodesic edges. Its circumradius is used only for inexpensive pre-filtering, with an expanded parent bound that guarantees no intersecting tile can be pruned. After each corona, the first complete corona with no kept tile is discarded and generation stops: geodesics from the tiling centre stay in the ball and cross coronas in order, so no later corona can meet the ball. The usual 20,000 polygon and 200,000 triangle caps apply if reached before that stopping corona. Saved scenes and URLs preserve the extent and exact radius expression; older files without them use coronas unchanged. The selection panel and context menu offer both modes in one undo step. The centre and direction points remain live for dragging. Place at centre creates the current tessellation at the model centre in any of the four models, with a live ghost and one-step undo. Corona 1 is one polygon; each following corona is the complete vertex corona, including tiles that touch only at a vertex. The strip checks (p−2)(q−2)>4, shows the polygon count and refuses more than 20,000 polygons. The boundary-state automaton supplies every corona directly, with no geometric-search fallback. Scenes saved with the old reflection depth still use that rendering. With Show only inside, Fill domain is on by default: only tiles that meet the clipping polygon or domain are kept, including boundary contacts, and complete coronas are added until the next whole corona has no meeting tile. Uncheck Fill domain to draw exactly the manual Coronas result. Regular tile outlines use exact geodesic arcs on canvas, in SVG and in TikZ (straight chords in Klein and sampled segments in the band model). The Klein and Bolza clip presets rotate the tiling so tile vertices point at domain vertices. The Group tab checks every endpoint-defined side pairing against the tiling vertices at a tolerance of 1e-9. A mismatch names the pairing and offers Align tiling to the group, which tries rotations by multiples of π/n about the domain centre and saves a successful rotation in scene JSON.',
  generalizedTriangle:
    'Each of α, β and γ has its own two-way Angle | Distance control. Angle means intersecting sides (I), Distance means ultraparallel sides and common-perpendicular length (U). Enter 0 in either mode for an ideal vertex (A), or π/2 in Angle mode for a right angle. Crossed appears only when at least one vertex is a Distance. The pattern comes from these controls and zeros, never a separate choice. The labelled diagram follows them live. Then complete each field (fewer when ideal vertices fix them), Solve, and place. Before drawing, the mathematically computed diagram labels every quantity: angle arcs for I, cusps for A, dashed common perpendiculars for U, and sides a, b, c opposite α, β, γ. It covers all ten named patterns and six crossed variants. Field labels use the diagram’s colour cue; hovering either a field or its feature highlights the other. The status tells you to place the result: a dashed half-opacity ghost follows the cursor, click to place it exactly there, or choose Place at centre. Escape cancels placement. Select any part to edit the data, choose another solution or copy the identity laws. Drag the complete construction to translate it; Shift-drag rotates about its centre.',
  coordinateGrid:
    'Polar: choose a centre. Fermi: choose an axis and an optional base point. Horocyclic: choose an ideal point, then an optional base point. Use the worded controls: polar Radius step, Circles, Rays and Start angle; Fermi Offset step, Step along axis, Offsets per side and Cross-geodesics per side; horocyclic Offset step, Step along horocycle, Horocycles per side and Geodesics per side. The grid follows its defining objects. Number spinners update every step and typed expressions debounce briefly. Successful one-shot grids, tilings and known surfaces return to Select with the new object selected. For the polar grid, Place at centre puts the centre and the grid at the model origin in any model, with a live ghost and a single undo that also removes a newly constructed centre point. Selecting a base point by clicking still works.',
  triangleTiling:
    ' In (p,q,r) mode, set p, q, r in any order and Coronas, then click once; r selects the polygon family. Place at centre creates the current tiling at the model centre, with a live ghost and one-step undo. The triple is checked against 1/p+1/q+1/r<1 using exact integer arithmetic. Both triangle and r-polygon coronas use r as entered: corona 1 has 2r triangles around the r-vertex, and every triangle belongs to an r-polygon in the same corona. The strip shows triangle and r-polygon counts and refuses more than 200,000 triangles. Draw chooses all triangles, r-polygons only, or both (main-style r-polygons over construction-style triangles). r-polygons have r vertices when the smallest parameter is 2 and 2r alternating vertices otherwise. Checkerboard shades g(ACD), or g(ABC) with “shade ABC”. The first half uses the tiling inspector’s Fill colour and Fill opacity; the other half uses Second fill and Second fill opacity. Defaults preserve the old appearance: the first fill follows the line colour at 0.16 opacity and the second is none. Colouring “none” disables every fill. The fill colours and opacities are saved in scene JSON and match on canvas, SVG and TikZ. r-polygons alternate the fills only when their adjacency graph is bipartite; otherwise they have no fills. Their outlines remain in both polygon modes. The finite-state generator is described in arXiv:2312.03504.',
  fundamental:
    'Choose one of two exclusive sources: Known surface or Glue my own polygon. New reflection tilings use Tiling; old reflection-source scenes remain readable. Saved isometries remain under Advanced. The Group tab reports Fuchsian (orientation-preserving) when every resolved generator preserves orientation, and Contains orientation-reversing elements otherwise. A custom gluing reports orientability and computes genus and cone orders from vertex cycles; valid ' +
    '$2\pi/k$' +
    ' cycles are accepted and all others rejected, updating when a pairing arrow flips. Previous scene presets, including standard 4g-gons, Wiman, Bolza, Klein, Picard and Bring, remain readable. Known surfaces include the triangle-group surfaces of genus 2–7 from Marston Conder’s catalogue, with distinct actions deduplicated offline, and regular-polygon surfaces. Each triangle presentation has its own Dirichlet domain and kernel triangle tiling; Todd–Coxeter decides quotient membership exactly. A centre that cannot be paired robustly is explicitly labelled as a recentred r-domain, not as a Dirichlet domain. The Group tab, not Selection, contains operational controls: side labels and numbering, coronas, regular-tiling fill and invariance checks, clipping, wrappings, side-letter axis words, orbits and systoles. Selection keeps ordinary labels and style controls. Custom gluing selects side a then its partner side b. Until every side is paired, the panel reports partial gluing: k of n pairs rather than a closed surface. Side identification chooses reverse endpoints (holomorphic) or direct endpoints (anti-holomorphic); it does not assert that the group contains orientation-reversing elements. Equal hyperbolic lengths and unique sides are required. The default reverse pairing is holomorphic and maps side endpoints A, B to D, C; flipping selects the anti-holomorphic direct map to C, D. Every identification must take the domain to the far side of its target, with no alternate-map fallback. The overlay colours pairs, dashes unpaired sides, shows orientation arrows and clicking an arrow flips that identification. The strip reports pair/free-side counts and validity, and Undo last pair removes the most recent pairing. Saved-isometry generators use each chosen map and its inverse. Show only inside clips objects to a polygon or fundamental domain on canvas, SVG and TikZ. Continue through pairings follows paired sides with a cap of 50 pieces and reports nonclosure or vertex hits. Translation lengths are checked independently. Word axes preserve side-generator letters and inverses. Orbits create linked copies through vertex coronas or word length, with clipping to the domain, view or neither. Show one/all systoles is available for the named Bolza, Klein, Picard, Bring and Macbeath surfaces. Candidates come from finite Dirichlet side-pairing products within d(c,g(c)) ≤ L+2ρ, where ρ is the domain radius. Geometric equivalence deduplicates axes. The five independent numerical checks use lengths 3.0571418390, 3.9359462488, 3.983304782, 4.603183310 and 5.7962988907, with respectively 12, 21, 24, 20 and 126 unoriented classes. Every result is an ordinary editable wrapped-geodesic object with a plain serializable matrix, so labels, styling, JSON, SVG and TikZ work normally. showLength is false by default: no length list is produced. If an axis cannot be continued unambiguously through domain vertices, a finite lift of the full verified translation period is displayed instead. The finite-state generator used by regular tessellations and triangle tilings is described in arXiv:2312.03504.',
  text: 'Click anywhere, even outside the disk: start typing text (LaTeX with $...$ maths). Enter finishes, Shift+Enter is a new line, Escape cancels. Size, alignment and pinning are attributes in Selection.',
  label:
    'Choose an object to open the shared label editor in the Selection inspector, the Label tool or right-click Label. Its anchored popover typesets a live KaTeX preview as you type, explains invalid LaTeX, and enables Apply only when the canvas can render the label. Enter applies, Escape cancels, and focus returns to the canvas.',
  delete:
    'Click an object to delete it and every dependent, or select objects and press Backspace or Delete. Undo restores everything in one step.',
};
notes.tiling += ' In (p,q,r) mode: ' + notes.triangleTiling;
for (const id of [
  'point',
  'geodesic',
  'segment',
  'ray',
  'bisector',
  'angleBisector',
  'perpendicular',
  'circle',
  'arc',
  'polygon',
  'hypercycle',
  'horocycle',
  'reflect',
  'translate',
  'rotate',
  'newIsometry',
  'coordinateGrid',
  'measure',
])
  notes[id] =
    (notes[id] || '') +
    ' Points that the tool creates as side effects are unlabelled hidden helpers by default. Selecting or hovering an object shows faint draggable defining-point handles. Use Show point on a helper to reveal it and assign the next free letter, or change Settings → New helper points to shown.';
for (const id of ['midpoint', 'atDistance'])
  notes[id] +=
    ' Inputs created as side effects are hidden helpers by default; the point constructed by this tool stays visible and labelled. Selecting or hovering an object shows faint draggable defining-point handles. Use Show point on a helper to reveal and name it, or choose shown in Settings.';
function section(id, title, body) {
  return `<section class="doc-section" id="${id}"><h2 id="${id}-heading"><a href="#${id}">${esc(title)}</a></h2>${renderDocumentationMath(body, katexTex)}</section>`;
}
const toolsGroup = (group, ids) =>
  `<section class="doc-section" id="tools-${group.toLowerCase()}"><h2 id="tools-${group.toLowerCase()}-heading"><a href="#tools-${group.toLowerCase()}">Tools: ${esc(group)}</a></h2>${ids
    .map((id) => {
      const t = TOOLS.find((t) => t[0] === id);
      return `<article class="tool" id="tool-${id}"><h3 id="tool-${id}-heading"><a href="#tool-${id}">${icon(id)}${esc(t[1])}</a></h3><p class="tool-summary"><strong>Shortcut:</strong> ${t[2] ? `<kbd>${t[2]}</kbd>` : '(none)'} — ${esc(HINTS[id] || 'Complete it with the stated selections.')}</p><p>${renderDocumentationMath(esc(notes[id] || HINTS[id]), katexTex)}</p></article>`;
    })
    .join('')}</section>`;
const modelEndpoints = [205, 320].map((a) => {
  const t = (a * Math.PI) / 180;
  return HG.C(Math.cos(t), Math.sin(t));
});
const modelSamples = HG.sampleGeodesic(HG.geodesicFromEndpoints(...modelEndpoints), 48);
const modelPath = (kind) =>
  modelSamples.map((z) =>
    kind === 'klein'
      ? HG.klein(z)
      : kind === 'band'
        ? HG.band(z)
        : kind === 'halfplane'
          ? HG.uhp(z)
          : z
  );
const svgPath = (pts, project) =>
  pts
    .map((z, i) => {
      const [x, y] = project(z);
      return `${i ? 'L' : 'M'}${x.toFixed(6)} ${y.toFixed(6)}`;
    })
    .join(' ');
const modelFigure = (kind, label) => {
  const endpoint = (x, y) => `<circle cx="${x}" cy="${y}" r="1.6"/>`;
  let drawing;
  if (kind === 'band') {
    const points = modelPath(kind),
      xmin = Math.min(...points.map((z) => z.x)),
      xmax = Math.max(...points.map((z) => z.x)),
      mid = (xmin + xmax) / 2,
      scale = Math.min(32 / Math.PI, 56 / Math.abs(xmax - xmin)),
      project = (z) => [42 + (z.x - mid) * scale, 58 - z.y * scale],
      top = 58 + (Math.PI / 2) * scale,
      bottom = 58 - (Math.PI / 2) * scale;
    drawing = `<path class="boundary" d="M4 ${bottom}H80M4 ${top}H80"/><path class="geo" d="${svgPath(points, project)}"/>`;
    const first = project(points[0]),
      last = project(points.at(-1));
    drawing += endpoint(first[0], first[1]) + endpoint(last[0], last[1]);
  } else if (kind === 'halfplane') {
    const points = modelPath(kind),
      a = points[0].x,
      b = points.at(-1).x,
      mid = (a + b) / 2,
      scale = 56 / Math.abs(b - a),
      project = (z) => [42 + (z.x - mid) * scale, 58 - z.y * scale];
    drawing = `<path class="boundary" d="M4 58H80"/><path class="geo" d="${svgPath(points, project)}"/>`;
    const first = project(points[0]),
      last = project(points.at(-1));
    drawing += endpoint(first[0], first[1]) + endpoint(last[0], last[1]);
  } else {
    const points = modelPath(kind),
      project = (z) => [42 + 32 * z.x, 40 - 32 * z.y];
    drawing = `<circle cx="42" cy="40" r="32" class="boundary"/><path class="geo" d="${svgPath(points, project)}"/>`;
    const first = project(points[0]),
      last = project(points.at(-1));
    drawing += endpoint(first[0], first[1]) + endpoint(last[0], last[1]);
  }
  return `<figure class="model-figure"><svg viewBox="0 0 84 92" role="img" aria-label="${kind}">${drawing}<text x="42" y="88" text-anchor="middle">${label}</text></svg></figure>`;
};
const tocEntries = [
  ['getting-started', 'Getting started'],
  ['models', 'Four hyperbolic models'],
  ['tools-icons', 'Tool icons'],
  ['tools-select', 'Tools: Select'],
  ['tools-points', 'Tools: Points'],
  ['tools-lines', 'Tools: Lines'],
  ['tools-curves', 'Tools: Curves'],
  ['tools-shapes', 'Tools: Shapes'],
  ['tools-transform', 'Tools: Transform'],
  ['tools-measure', 'Tools: Measure'],
  ['tools-text', 'Tools: Text'],
  ['tools-delete', 'Tools: Delete'],
  ['editing', 'Selecting and editing'],
  ['measurements', 'Measurements'],
  ['latex', 'Text and LaTeX'],
  ['export', 'Export'],
  ['isometries', 'Isometries'],
  ['parameters', 'Parameters'],
  ['grids', 'Coordinate grids'],
  ['gtriangles', 'HyperTrig'],
  ['shortcuts', 'Keyboard shortcuts'],
  ['references', 'References and data sources'],
  ['limitations', 'Conventions and limits'],
];
const extraShortcuts = [
  ['Alt+N', 'New', 'New scene, if the unsaved-scene question is accepted.'],
  ['Ctrl+O', 'Open', 'Restore a JSON or editable-SVG scene, preserving exact values.'],
  ['Ctrl+S', 'Save', 'Download in the current JSON or editable-SVG format.'],
  [
    'Ctrl+C',
    'Copy',
    'Copy selected objects and their group structure to HyperFig’s browser-local clipboard.',
  ],
  ['Ctrl+X', 'Cut', 'Copy the selection, then remove it as one undoable action.'],
  [
    'Ctrl+V',
    'Paste at cursor',
    'Place a raw-cursor ghost with a left click; Escape or right-click cancels. Fresh IDs keep the copy independent of the source.',
  ],
  [
    'Ctrl+D',
    'Duplicate',
    'Duplicate the selection on top of the original; drag the selected copy away.',
  ],
  ['Ctrl+G', 'Group', 'Group the selected objects without combining their geometry.'],
  ['Ctrl+Shift+G', 'Ungroup', 'Remove one selected group level, keeping nested groups intact.'],
  [
    'Ctrl+Shift+]',
    'Bring to front',
    'Move the selection to the front of its layer, preserving relative and group order.',
  ],
  [
    'Ctrl+]',
    'Bring forward',
    'Move the selection past the next unselected drawing unit in its layer.',
  ],
  [
    'Ctrl+[',
    'Send backward',
    'Move the selection past the previous unselected drawing unit in its layer.',
  ],
  [
    'Ctrl+Shift+[',
    'Send to back',
    'Move the selection to the back of its layer, preserving relative and group order.',
  ],
  [
    'Ctrl+P',
    'Print / PDF',
    'The cropped figure only, on one A4 landscape page in the browser print dialog.',
  ],
  [
    'Ctrl+Shift+E',
    'Export TikZ',
    'Open the remembered output, macro and width choices, then download or copy the figure.',
  ],
  [
    'Ctrl+Shift+V',
    'Paste in place',
    'Keep the copied objects’ original position, with fresh IDs and the usual overlapping-object message.',
  ],
  ['Ctrl+Shift+S', 'Save As', 'Choose HyperFig JSON or editable SVG format before downloading.'],
  ['Ctrl+Z', 'Undo', 'One action, including construction dragging and deletions.'],
  ['Ctrl+Shift+Z / Ctrl+Y', 'Redo', 'Restore an action just undone.'],
  ['Ctrl+0', 'Fit view', 'Show the disk with the current view transform fitted.'],
  [
    'Shift+C',
    'Centre at cursor',
    'Recentre on the pointer inside the disk, with the same animation and one undo step as Centre on selection.',
  ],
  [
    'M',
    'Cycle model',
    'Disk → half-plane → band → Klein. One scene is stored once, not three times.',
  ],
  [
    'Backspace / Delete',
    'Delete',
    'Remove selected objects and their dependents. While using free Polygon, remove the last pending vertex instead.',
  ],
  [
    'Enter / double-click / right-click',
    'Finish',
    'Finish the current polygon. Right-click places the last vertex; the first vertex closes without a duplicate.',
  ],
  ['Escape', 'Cancel', 'Cancel a current construction or the text editor.'],
  [
    'Arrow keys',
    'Nudge / menus / tabs',
    'With Select and a selection, move free points by 1 CSS screen pixel; elsewhere move between menu entries or tabs.',
  ],
  [
    'Shift+arrow',
    'Larger nudge',
    'Move the selection’s free points by 10 CSS screen pixels instead. A quiet burst of arrows is one undo step.',
  ],
  ['Shift+pointer', 'Multi-select', 'Add or remove objects from the current selection.'],
  [
    'Space / Tab',
    'Cycle candidates',
    'Cycle overlapping objects accepted by the current tool or construction step. Space+drag pans instead.',
  ],
  [
    'Alt+drag on empty canvas',
    'Move the plane',
    'Apply a hyperbolic translation that keeps the point under the cursor fixed, with any tool active.',
  ],
  [
    'Move plane button (no key)',
    'Move the plane',
    'Toggle Move plane in the top bar to make left-drag anywhere on the canvas move or Shift+drag rotate the plane. Click the button again, press Escape, or choose a tool to leave.',
  ],
  [
    'Alt+Shift+drag on empty canvas',
    'Rotate the plane',
    'Rotate the whole scene about the disk centre. One drag is one undo step.',
  ],
  [
    'Alt / Shift while placing a point',
    'Free point',
    'Temporarily disable snapping so the new point does not acquire an on-object parent.',
  ],
  [
    'Mouse wheel / trackpad scroll',
    'Pan',
    'Wheel-down moves content up, capped at about 50 screen pixels per notch; small trackpad deltas move 1:1. Shift+wheel or horizontal trackpad scroll pans horizontally. Plain empty-space dragging under Select makes a selection rectangle.',
  ],
  [
    'Zoom buttons',
    'Zoom in / out',
    'Use +/− or the top-bar buttons to zoom about the canvas centre. Plain grey scrollbar tracks pan by dragging or by focusing them and using arrow keys, Home and End. A centred thumb puts the disk or band origin in the centre.',
  ],
  ['Scrollbars', 'Pan', 'Arrow keys on a focused scrollbar also pan without using the mouse.'],
  [
    'Ctrl+wheel / trackpad pinch',
    'Zoom',
    'Zoom smoothly about the cursor, from 25% to 4000%. The model is kept partly in view.',
  ],
  [
    'Space+drag / middle-drag',
    'Pan',
    'Pan without changing the current selection. Mouse-wheel and drag pans are clamped so the canvas cannot become empty.',
  ],
  [
    'Home / Recentre / empty Select double-click',
    'Recentre',
    'Restore the fitted view. The Recentre button appears when the view differs from fit.',
  ],
  ['?', 'Documentation', 'Open this page at the keyboard shortcuts section.'],
];
const globalRowsContent =
  '<table class="shortcut-table"><thead><tr><th>Windows / Linux</th><th>Mac</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
  extraShortcuts
    .map(([key, activity, desc]) => {
      const anchor = key
          .toLowerCase()
          .replace(/\[/g, ' open bracket ')
          .replace(/\]/g, ' close bracket '),
        id = `shortcut-global-${anchor.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
      return `<tr id="${id}" class="shortcut" data-key="${esc(key)}" data-shortcut="${esc(key)}"><td><kbd>${esc(key)}</kbd></td><td><kbd>${esc(macShortcut(key))}</kbd></td><td><a href="#${id}">${esc(activity)}</a></td><td class="hint">${esc(desc)}</td></tr>`;
    })
    .join('') +
  '</tbody></table>';
const rowsByTool = TOOLS.filter((t) => t[2])
  .map(([id, title, key]) => {
    const anchor = `shortcut-${key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id}`;
    return `<h3 id="${anchor}" data-shortcut="${esc(key)}" data-tool="${id}"><a href="#${anchor}"><kbd>${esc(key)}</kbd></a> <span>activate ${esc(title)}</span></h3>`;
  })
  .join('');
const docsSections = [
  section(
    'getting-started',
    'Getting started',
    `<ol>
<li>Choose <strong>Point</strong> (${icon('point')}) and click in the disk. Place two or three points.</li>
<li>Choose <strong>Geodesic</strong> (${icon('geodesic')}), click the two points (a click on empty space creates an unlabelled hidden helper point there by default), and finish it.</li>
<li>Choose <strong>Polygon</strong> (${icon('polygon')}) to enclose the triangle; right-click to place the last vertex, or finish with double-click or Enter.</li>
<li>Right-click the polygon and choose <strong>Show all interior angles</strong>. Each row identifies its vertex and shows the measured angle.</li>
<li>Choose <strong>Measure</strong> (${icon('measure')}). Click A then B for distance, or inside the polygon for its area, perimeter and angle sum.</li>
<li>Use <strong>Export → TikZ</strong> (or SVG). The figure includes the macros it uses and any maths packages its labels require; compile with pdflatex.</li></ol>
<p><strong>Hidden helper points:</strong> points placed directly with Point, or produced as the result of Midpoint, Point at distance or an intersection chosen with Point, remain visible and labelled. A point another tool creates as a side effect on empty space is instead an unlabelled hidden helper by default. Selecting or hovering its object reveals faint handles that you can drag, and other tools can still pick and snap to those helpers. Right-click a helper and choose <strong>Show point</strong> to reveal it with the next free letter, or use its Objects-tab visibility toggle. In Settings, <strong>New helper points: hidden (default) / shown</strong> controls only subsequently created helpers; <strong>shown</strong> preserves the previous behaviour. Saved scenes always reopen with their stored point visibility and labels unchanged, and Undo and Redo preserve them.</p><p>Every object can be dragged or edited later: construction is not a one-way snapshot. Objects already chosen in a construction stay selection-highlighted until it finishes. View controls beside the model selector offer fit, Move plane, plus/minus zoom, centre on selection and dark mode. Toggle <strong>Move plane</strong> to use left-drag on the canvas, including over objects, without needing a modifier key. The small tab at the right inspector’s top-left edge collapses and expands the panel and remains accessible when collapsed; text, label, measure and delete tools are grouped under Edit. The side tabs are, in order: <strong>Select, Group, Measure, Objects, Isometries, Layers, Styles, Settings</strong>. Arrow keys follow this order too, and the last selected tab is restored on reopening. Top menus open only when clicked.</p><p>Shift+C recentres on the pointer anywhere within the disk, including during a construction, using the same 300 ms animation and undo entry as centre on selection. A boundary pointer shows a short message instead. The polygon steps and trim picking are retained.</p><p>While a free polygon is being traced, dashed geodesic previews show its placed sides, the rubber band to the snapped cursor and a faint closing side. They follow the cursor, Backspace, recentring, zoom and plane motion, and never enter a saved scene or export.</p><p>Regular and triangle tilings, Group domains and vertex-corona orbits offer <strong>Add corona</strong> and <strong>Remove corona</strong> by right-click, with the current and next counts shown. The commands apply to every selected tiling, use one undo step and keep object identities, styles, clipping and links. Actions that exceed the geometry or orbit limits are disabled with an explanation. Drawing layers retain their separate name and controls.</p><p class="hint">Right-click objects for their style and label, and use the Objects tab to hide or remove them.</p>`
  ),
  section(
    'models',
    'Four hyperbolic models',
    `<div class="model-grid">${modelFigure('disk', 'Poincaré disk')}${modelFigure('halfplane', 'Upper half-plane')}${modelFigure('band', 'Band')}${modelFigure('klein', 'Klein')}</div>
<ul><li><strong>Poincaré disk:</strong> geodesics are orthogonal circular arcs or diameters. Hyperbolic angles equal the Euclidean angle between their tangents in the drawing.</li>
<li><strong>Upper half-plane:</strong> geodesics are semicircles perpendicular to the real axis or vertical rays. Angles are preserved.</li><li><strong>Band:</strong> the centred exponential chart ${math('\\operatorname{band}(z)=\\log\\!\\left(i\\frac{1+z}{1-z}\\right)-\\frac{i\\pi}{2}')}, with the horizontal strip ${math('|\\operatorname{Im}z|<\\pi/2')}. A diameter through the centre maps to the horizontal axis; ideal endpoints approach the horizontal boundary lines. Geodesics and other curves are sampled for export because log images need not be circles.</li>
<li><strong>Klein disk:</strong> geodesics are straight chords of the unit disk. The coordinate map is projective; angles are not preserved in this screen picture.</li></ul>
<div class="model-icon-compare">${headerModelIcon('disk', 'Disk')}${headerModelIcon('halfplane', 'Half-plane')}${headerModelIcon('band', 'Band')}${headerModelIcon('klein', 'Klein')}</div>
<p>Press <kbd>M</kbd> to cycle disk → half-plane → band → Klein, in that order. Objects are stored <strong>once</strong> as hyperbolic objects with defining points and symbolic quantities. Nothing needs reconstruction when you change the view: the same data are redrawn in the other model, then exported in that model.</p>
<p>The disk's boundary is the unit circle; the upper half-plane's real axis is ${math('\\operatorname{Im}z=0')}; the band's boundaries are ${math('\\operatorname{Im}z=\\pm\\pi/2')}. Ideal points live at ideal endpoints and remain linked to the same hyperbolic scenes. M cycles disk, half-plane, band and Klein. SVG and TikZ clip all four views to their model boundaries. In the disk and upper half-plane, circular curves and geodesic polygon sides use exact circular SVG and TikZ arcs, not polygonal approximations.</p>
<p><strong>Move the plane:</strong> Alt+drag empty canvas, with any tool active, applies one disk Möbius translation so the point under the cursor follows it. Alt+Shift+drag rotates the picture about the disk centre. Alternatively, toggle <strong>Move plane</strong> in the top bar, immediately left of Centre on selection. Then an ordinary left-drag anywhere on the canvas, including over objects, uses the same motion without a modifier; Shift+drag rotates. Clicks do not select or create objects in this mode, and the cursor shows grab/grabbing. Leave by clicking Move plane again, pressing Escape or choosing any tool; the footer explains this once when the mode is enabled. There is no keyboard shortcut for the button itself. Space+drag still pans normally and wheel behaviour is unchanged. These are hyperbolic isometries, not pans or per-object distortions: finite and ideal points and every construction anchor follow together, distances remain invariant, and SVG, TikZ and PNG show the same transformed scene. Right-click a finite point for <strong>Centre here</strong>, an approximately 0.3-second geodesic animation to the centre, or use <strong>Centre on selection</strong> in the top bar. Each drag or animated centre is one undo step, and the motion is saved in scene JSON.</p>`
  ),
  section(
    'tools-trim',
    'Trim and extend lines',
    `<p>Right-click a geodesic, ray or segment to use <strong>Trim to segment…</strong>, or a geodesic to choose <strong>Trim to ray…</strong>. For a segment, click two endpoints on the curve; for a ray, click one endpoint and a guide point for its direction. Existing points on the curve can be picked directly, and other near-curve clicks are projected onto it, including ideal endpoints. A geodesic and one or two selected points can be trimmed directly from the same menu. The replacement keeps the style and overrides; a source with dependents is hidden instead of deleted. Escape cancels picking, and one undo reverses the complete operation.</p><p><strong>Extend to complete geodesic</strong>, also in a curve's right-click menu, replaces a segment, ray or geodesic arc with the full carrier. A grouped construction keeps its linked definition and dependencies intact.</p>`
  ),
  section(
    'tool-prompts',
    'Tool prompts and status',
    `<p>Every tool shows its next-step instruction in the same first line of the options strip above the canvas. It changes as you click inputs, including messages such as “Click the first point” and “Now click the second point”. Current-tool errors use the warning colour there until the next action. Group-action guidance uses the same line, and the strip still grows rather than scrolling.</p>
<p>The bottom bar retains its place below the canvas only for passive model, zoom and pointer-coordinate readouts and short confirmations such as Copied, Saved and Exported. A current instruction or error is never duplicated in that bar.</p>`
  ),
  section(
    'tools-icons',
    'Tool icons',
    `<p>The icons are drawn by <code>scripts/icons.py</code> from exact hyperbolic constructions (geodesics orthogonal to the boundary, true {5,4} and (4,4,4) tiles, a right-angled hexagon) and written into the app by <code>scripts/generate-icons.mjs</code> from <code>scripts/icons.json</code>. Each icon is a small construction schematic in the spirit of Ipe and Cinderella: neutral inputs and an accent-coloured result, with no cropped strokes. Review each at its real <strong>18 px</strong> size (left) and <strong>64 px</strong> (right); main strokes are 1.4 units at 16 units. Redraw with <code>python scripts/icons.py</code>, apply with <code>node scripts/generate-icons.mjs</code>, and verify with <code>--check</code>.</p><div class="icon-sheet">${TOOLS.map(([id, title, key]) => `<div class="icon-card">${reviewIcon(id)}<span>${esc(title)}${key ? ` <kbd>${esc(key)}</kbd>` : ''}</span></div>`).join('')}</div>`
  ),
  ...GROUPS.map(([group, ids]) => toolsGroup(group, ids)),
  section(
    'figures',
    'Figures for isometries',
    `<p><strong>Insert → Figure</strong> offers original <strong>Stick figure, Flag, Letter F</strong> and <strong>Arrow</strong> drawings. Choose a figure, move its ghost to the wanted centre and click to place it. <strong>Size</strong> in the options strip is a hyperbolic size parameter; the default $0.5$ fits the figure in a disk of about that hyperbolic radius. Right-click empty canvas and choose <strong>Insert figure</strong> for the same four drawings. The ordinary construction points are hidden, the flag has a light fill and the circular head is outlined. No special export object is introduced.</p>
<p>The figure arrives as a selected <strong>group</strong> and is named in the <strong>Group</strong> tab. One Undo removes the entire insertion. Reflecting, rotating, translating or applying a saved isometry to the group works like any other grouped geometry in HyperFig: each construction is transformed exactly in hyperbolic space, longer segments are still hyperbolic geodesics, and its screen size decreases appropriately towards the model boundary. Each transformation creates one grouped image containing every member, so it can be transformed again, saved, or removed with one Undo. In point-edit mode those tools transform only the chosen member. The half-headed arrow is useful for translation along a geodesic because its single barb distinguishes the reflected copy. Each design is ordinary asymmetric geometry, without borrowed motifs or a figure-specific shortcut. Use the menu and its arrow keys.</p>
<p><strong>Double-click a figure</strong> or choose <strong>Edit figure points</strong> in its context menu to show its hidden defining points as editable handles. This also works for any group. Drag a joint and its attached limbs follow; in the stick figure, dragging the head circle moves the head. Select a handle and press Delete to remove that joint and the limbs it defines, or right-click it for <strong>Delete point, keep dependents</strong>. Each drag or deletion is one Undo step. Escape, a click on empty canvas or another tool finishes editing and hides the handles again; the stored points stay hidden and handles never appear in exports. The group remains intact for copying, isometries and the Group tab.</p>
<ol><li>Place the <strong>Stick figure</strong> with Insert → Figure. Make a geodesic, choose <strong>Reflect</strong>, click a limb of the stick figure and then the axis.</li><li>Select the original figure again, choose <strong>Rotate</strong> and click the figure followed by the wanted rotation centre.</li><li>Compare the copies. The stick figure dances like an Egyptian frieze, facing right: the raised hand and both feet point right, the lowered hand points left. A reflection makes it face left; a rotation never reverses the figure’s handedness.</li></ol>`
  ),
  section(
    'editing',
    'Selecting and editing',
    `<h3 id="editing-inspector"><a href="#editing-inspector">Selection and styles</a></h3>
<p>When something is selected, the <strong>Selection</strong> tab shows its label, numeric defining formulas, style and overrides. It opens on a direct selection and reads “Nothing selected” otherwise.</p>
<p>Styles: <strong>main</strong> for ordinary objects and every curve, including new hypercycles and horocycles; <strong>construction</strong> for auxiliary work (grey), with Plain making that class black too; <strong>accent</strong> for optional emphasis; and <strong>measure</strong>/<strong>measurement</strong> for measured values and their annotation outlines and labels. In a new scene, Plain makes all five classes black and solid while retaining Paper's different weights, point sizes, shapes, label sizes and angle-arc radius. Paper retains main black, construction grey, accent blue and measurement red for figures that use it. The swatches are <code>black</code>, <code>red</code>, <code>blue</code>, <code>green!60!black</code>, <code>orange</code>, <code>violet</code>, <code>gray</code> and <code>white</code>, with their xcolor names as tooltips. Lecture and Colour retain their own palettes.</p>
<p>Presets: <strong>Plain</strong> is the default for new figures, with a white background, Paper's palette, and every style class black and solid; its grids, tilings and Group action domains are therefore black and solid as well. <strong>Paper</strong> preserves the former colours, <strong>Lecture</strong> emphasizes prominence and <strong>Colour</strong> distinguishes roles. Each preset is a full stylesheet, not just a palette. Existing scenes keep their stored preset and overrides; a scene with no stored preset opens as Paper.</p>
<p><strong>Overrides</strong> change colour, width, dashes, fill or point size on the selected objects without changing other objects. Beside the native colour picker, the text field accepts a six-digit hex code (with or without <code>#</code>) or an xcolor base name or simple mix, such as <code>blue</code>, <code>green!60!black</code>, <code>red!70!black</code> or <code>gray!50</code>. A name without a second colour mixes with white. Invalid input is reported without changing the object. The eight most recently used colours are stored per browser and appear as swatches; expressions and recent swatches preserve their xcolor spelling. Overrides survive a preset change; Reset removes an object's overrides. Saved stylesheets are never migrated to new colours: legacy scenes keep their stored palette and style colours, while clipped scenes with no explicit styles open as Paper. <strong>Arrows</strong> offers none, start, end, both, middle or middle ×2 on every curve, including Ray. Segments, arcs and polygon sides additionally offer 1, 2 or 3 equal-length ticks. These settings are in Selection, the right-click Style submenu and the named style editor. TikZ uses native <code>-{Stealth}</code> arrows and <code>decorations.markings</code>; arrowheads and tick lengths have fixed paper size in every model and export.</p>
<p>Right-click an object or the canvas for edits from style, override and preset to Label, layers and deletion. Those menus apply to the selected group, not to unrelated objects.</p>
<p>The <strong>Edit</strong> menu and right-click menu provide Copy, Cut, Paste at cursor, Duplicate, Group and Ungroup. Clipboard packets persist in this browser, retain exact expression parameters, remap every internal reference, and materialize unselected defining geometry at its current position so a paste is independent of the old scene. Duplicate and Paste put the selected copy on top of the source; drag it away. Bring to front, Bring forward, Send backward and Send to back are in both Edit and the right-click menu. They preserve multi-selection and group order, stay within each layer, and persist through JSON, autosave, undo/redo, SVG and TikZ. Groups select and move as one unit and may be nested; clicking any member selects its outermost group, and a selection rectangle includes whole groups. Alt+click selects only that member and says so in the status line. Ungroup removes one level only. Group visibility and structure survive JSON save/load. Ctrl/Cmd+V over the canvas places the copy’s centroid at the cursor by a hyperbolic automorphism without snapping. Move the ghost and left-click to paste as one undo entry; Escape or right-click cancels. The pasted copy is selected, preserving exact parameters, remapped groups and references, materialised definitions and ideal points. Ctrl/Cmd+Shift+V and <strong>Paste in place</strong> paste at the original coordinates with the usual overlapping-object message. Every pasted or duplicated point, including every point in a group, receives the next free letter (A…Z, then A_1…) rather than its source label; measurements therefore read unambiguously. Isometry images retain their primes.</p>
<h3 id="editing-layers"><a href="#editing-layers">Layers and Objects</a></h3>
<p>Layers control visibility and lock their contents against editing. The Isometries tab lists saved transformations with editable names, live data summaries and Apply, Edit, Duplicate and Delete actions. The Objects tab lists all scene objects by kind, lets you select or hide each, and is also the reliable way to delete an object and its dependents. Group rows expand to show their members without repeating them elsewhere in the list. Disclosure arrows work by click, Enter or Space, remember their state while the current scene is displayed, and start expanded after loading another scene.</p>
<p>Undo/restoration is one operation per command (including drag edits). JSON save/load retains object IDs, visibility, layers, labels, group hierarchy, measurement-label positions and overrides.</p>`
  ),
  section(
    'isometries',
    'Isometries',
    String.raw`<p>Isometries are named scene objects in the fifth <strong>Isometries</strong> tab. Their references and exact expression parameters are saved in scene JSON, participate in undo/redo and update when defining points, geodesics or component isometries change. Each row shows a type and live one-line data preview; its name is editable inline. Hovering previews the transform through the selection-only overlay, never in TikZ, SVG or PNG. Row selection and scene-object selection are linked. The inspector shows the definition, class, trace, geometric parameter, fixed point or axis, and real half-plane matrix.</p>
<h3 id="isometries-definitions"><a href="#isometries-definitions">Definitions</a></h3>
<ul><li><strong>Reflection:</strong> inversion in a geodesic.</li><li><strong>Rotation:</strong> about a point by an exact angle, in radians or with a degree suffix.</li><li><strong>Translation:</strong> signed hyperbolic length along an oriented geodesic.</li><li><strong>Glide reflection:</strong> translation along that axis composed with its reflection.</li><li><strong>Parabolic:</strong> fixes an ideal point. Its parameter $t$ uses the half-plane chart at that ideal point, with normal form $z \mapsto z+t$.</li><li><strong>Two-point map:</strong> sends $(A,B)$ to $(A',B')$, requiring $d(A,B)=d(A',B')$. The default is orientation-preserving; <strong>reflected</strong> selects the orientation-reversing map. A distance mismatch is an error, not an approximate construction.</li><li><strong>Composition and inverse:</strong> compose defined isometries in list order, $g_1\circ g_2\circ\cdots$, or invert one.</li><li><strong>Matrix:</strong> either a real $2\times2$ matrix in $\operatorname{SL}(2,\mathbb R)$ or $\operatorname{PGL}(2,\mathbb R)$ in the half-plane model, or a complex disk matrix in $\operatorname{PSL}(2,\mathbb C)$. The disk chart enters $a$ and $b$ with real and imaginary fields for $\begin{pmatrix}a&b\\\overline b&\overline a\end{pmatrix}$ and validates $|a|^2-|b|^2>0$, the SU(1,1) disk-preserving condition. Both charts normalize scalar multiples and reject degenerate input. The conjugated option supplies the orientation-reversing variant.</li></ul>
<h3 id="isometries-classification"><a href="#isometries-classification">Classification and parameters</a></h3>
<p>For an orientation-preserving half-plane matrix with determinant 1, write $T$ for its trace. The classes are elliptic for $|T|&lt;2$, parabolic for $|T|=2$, and hyperbolic for $|T|&gt;2$. A hyperbolic translation length is $2\operatorname{acosh}(|T|/2)$; an elliptic rotation angle is $2\arccos(|T|/2)$. Orientation-reversing maps are reflections exactly when their square is the identity; other orientation-reversing maps are glides. All four models use the same disk Möbius or anti-Möbius action, and SVG/TikZ, natural-size and cropped export retain the transformed figures.</p>
<h3 id="isometries-apply"><a href="#isometries-apply">Apply, link and detach</a></h3>
<p><strong>New isometry</strong> in the <strong>Isometries</strong> tab opens the step creator: nine icon buttons, a step prompt with dots, Back and Cancel. Saved rows offer Apply, Edit, Duplicate and Delete. Delete warns about linked images and offers Detach or Cancel; Detach followed by Delete is one undo operation. Select objects and choose <strong>Apply isometry</strong> in the right-click submenu (shortcut <kbd>I</kbd>). The selector lists saved definitions as strip buttons. <strong>Copy</strong>, the default, creates linked $g(X),g^2(X),\ldots,g^n(X)$ for $n\ge1$. It works for points, constrained constructions, polygons, groups, tilings, generalized-triangle parts, text, labels and measurements. Images follow their originals and isometry parameters, keep source styles and label names with primes, and measurements retain their values. Whole groups become one corresponding grouped image containing every member; that image group can be transformed again, saved, or removed with one Undo. <strong>Detach</strong> materializes selected images as independent geometry.</p>
<p><strong>Move</strong> applies $g^n$ once, replacing coordinates only for free points and unpinned text. Constrained objects are left untouched and reported. Without a selection, choose an isometry and then click objects one by one. Existing Reflect, Rotate and Translate tools, unnamed legacy inline definitions and old scene images keep working with their original interpretation; blank legacy names receive unique automatic names.</p>`
  ),
  section(
    'parameters',
    'Parameters',
    `<p>The <strong>Parameters</strong> section of Settings creates named numeric quantities such as <code>t</code>, <code>L</code> and <code>\\theta</code>. Each row stores its exact value expression, minimum, maximum, slider step, unit (length, angle or number), animation mode and speed. Add, rename, edit or delete rows as ordinary undoable scene edits; names and current values persist in scene JSON.</p>
<p>Numeric expressions elsewhere in the app can reference these parameters directly: for example <code>acosh(2)+t</code>, <code>2*\\theta</code> or <code>L/4</code>. Point coordinates, circle radii and distances, angles, isometry data, generalized-triangle data, tiling and coordinate-grid quantities, angle snapping and measurement arc radii all use the same environment. During a slider drag, only objects depending on that parameter and their descendants are recomputed; unrelated resolutions stay cached. A native slider drag or a Play/Pause session is one undo step, not one history entry per animation frame or tick. Value fields accept exact expressions, including another parameter, with unknown names and cycles reported.</p>
<h3 id="parameters-animation"><a href="#parameters-animation">Animation and frame export</a></h3>
<p>Each parameter has a Play/Pause button. Animation advances at the chosen units per second between min and max in <strong>bounce</strong> mode (reverse at either endpoint) or <strong>loop</strong> mode (wrap to the other endpoint). Current geometry updates smoothly while the slider moves, and pausing creates one undo step. New scenes and scene loading stop animation.</p>
<p><strong>Export frames</strong> samples the selected parameter evenly, including both endpoints. SVG mode downloads a ZIP containing exactly <em>N</em> standalone <code>frame-000.svg</code>, <code>frame-001.svg</code>,  images using the current view and export choices. TikZ mode downloads <em>N</em> picture files (<code>frame-000.tex</code>, ) and <code>beamer.tex</code>, a <code>\\foreach</code> wrapper that inputs one picture per beamer slide. ZIP writing and CRC32 computation run offline; no package or service is required. Export restores the parameter’s original value.</p>`
  ),
  section(
    'measurements',
    'Measurements',
    `<p>Automatic Measure takes the first thing it can measure from these selections:</p>
<table><tr><th>Selection</th><th>Measurement</th></tr>
<tr><td>Two points A, B</td><td>preview of their hyperbolic distance ${math('d(A,B) = 2\\operatorname{artanh}\\left|\\frac{A-B}{1-\\overline A B}\\right|')}; a third point C gives the angle at B, while Enter or Escape keeps the distance. Escape also returns to Select</td></tr>
<tr><td>A geodesic (twice)</td><td>its hyperbolic segment length</td></tr>
<tr><td>A ray</td><td>length ${math('\\infty')}</td></tr>
<tr><td>A polygon</td><td>area, perimeter and angle sum</td></tr>
<tr><td>A point and a geodesic</td><td>projection foot and perpendicular distance</td></tr>
<tr><td>Two geodesics</td><td>angle if they meet; common-perpendicular distance otherwise</td></tr></table>
<p>Each measurement is a row in the <strong>Measure</strong> tab, with its name, objects and live value; rows update during dragging. Selecting a row highlights those objects; Delete removes that measurement. For a bulk polygon-interior angle, the row identifies the defining vertex, selecting it highlights that vertex, and unnamed helper points do not produce repeated P labels. Figure annotations retain ordinary point names and custom labels, but show a bare numeric value when a contributing point is an unnamed helper, with no dangling equals sign when no name is available. A custom label appears alone when its name switch is off and as “label = value” when it is on.</p>
<p>Explicit <strong>Angle</strong> mode accepts an ordered point on one ray, the vertex, then a point on the other ray; a vertex followed by two curves through it; or a polygon followed by one of its vertices. The prompt says that the sector is counterclockwise from the first choice. The sweep is measured counterclockwise from the first chosen ray, curve or point to the second around the vertex: choosing the opposite order gives $2\\pi$ minus the first angle, and the angle arc follows the same sector on the canvas and in TikZ. Angles are counterclockwise in the orientation you see: y up in the disk and TikZ, rather than the SVG element’s downward pixel axis. Every current view and plane motion preserves that orientation, in every model. If a future view includes a reflection, the visible screen orientation takes precedence. New ordered measurements store <code>angleOrder: "ccw"</code>; an old scene without that property keeps the sector it previously used. The two-point distance preview in Automatic mode is not a scene object until Enter or Escape commits it. Right-angle measurements use a three-point square with legs 0.7 times the chosen arc radius by default; Selection’s <strong>Right-angle mark: square (default) / arc</strong> is saved per measurement, and older scenes default to square.</p><p>Automatic two-curve measurement without an explicit vertex deliberately keeps its interior angle; the order of its two selections does not choose a sector. Ordered measurements explicitly choose the first side, so their sweep is counterclockwise from that choice. Polygon/vertex measurements keep their interior angles, including the bulk <strong>Show all interior angles</strong> action; changing the object-selection order does not select an exterior sector. Ordered point and curve choices determine counterclockwise sectors.</p><p>A measurement’s custom Label uses the same name and value controls as the generated name. With <strong>name</strong> enabled it becomes, for example, ${math('\\alpha=0.58')}; with name disabled it is just ${math('\\alpha')}. The value’s decimal or exact display choice is retained on screen and in TikZ.</p>
<p>New measurements are shown on the figure by default. The persistent <strong>Show new measurements on the figure</strong> preference in Settings changes this for subsequent measurements; each measurement's <strong>show</strong> switch controls it individually, and <strong>Show all on figure</strong> reveals every measurement. Values and extents appear as exact symbolic quantities where possible, or with the precision chosen under <strong>Readout decimals</strong>: 2 places by default, adjustable from 0 to 12. Thus ordinary readouts look like <code>85.92°</code>, <code>1.50</code> or <code>0.48π</code>, while exact values such as ${math('\\frac{\\pi}{3}')} and <code>60°</code> stay exact. Scene files retain their own setting; files without one load with 2. Annotation math in TikZ is a separate LaTeX path.</p>\n<p><strong>Decimal or exact when possible:</strong> the scene-wide <strong>Measurement values</strong> setting and each measurement’s own <strong>Value display</strong> inspector select the same two modes. Exact mode recognizes simple rationals such as ${math('\\frac{9}{10}')}, multiples of π, ${math('\\log 3')} and ${math('\\operatorname{arccosh} 2')} on canvas, in SVG and in TikZ (for example ${math('\\frac{\\pi}{3}')} and ${math('\\log 3')}). Decimal mode always uses the scene’s decimal precision. If no exact form is known, exact mode falls back to decimals. The per-measurement choice overrides Settings and both are saved in JSON and undo/redo.</p>
<p><strong>Measurement label positions:</strong> drag any shown angle, length, area or distance value to move it. The offset is stored in disk-model units in the measurement's own frame: angle labels use the vertex and arc bisector, length and distance labels use the segment midpoint and direction, and area labels use the centroid. Moving or rotating the defining objects transports the label with its measurement. SVG and TikZ preserve that position in natural-size and computed-width output; New ordinary measurement labels receive a stored object-relative placement chosen separately in each model. An angle label stays within about 25 px of its own arc or right-angle mark, a length label stays within 25 px and the middle 60% of its segment, and an area label stays inside its polygon. Every label stays on-canvas, and own-object geometry and polygon fills are not obstacles. Edit → Tidy labels, also available in the canvas context menu, recomputes undragged placements in length, angle and area order while preserving dragged labels in one undo step. Old scenes without stored placements retain their historical anchors. In a crowded figure the best available candidate may still overlap, and the label can be dragged manually. Double-click the value, or use <strong>Reset label position</strong> in its right-click menu or the Selection inspector, to restore the default. A drag is one undo step. An undragged reflex angle’s label sits outside its arc and extends away from the vertex along the drawn bisector, with a quadrant-appropriate anchor on canvas and in TikZ. Convex, polygon-interior and legacy angles retain their earlier alignment, and explicitly dragged labels are unaffected. Custom positions persist in scene JSON and the browser's localStorage. Round-31 pixel offsets are ignored, and Round-32 absolute anchors are converted into the measurement frame on load. Older JSON without a custom position uses the default anchor. Natural-size, computed-width, cropped and uncropped exports all include the moved label in their bounds. Generalized-triangle labels use centre anchors and model-coordinate default positions derived from the angle arc or length midpoint, the normal direction and the painted font scale. Sharp angles put the label on the opposite bisector just outside the tip. Crowded and crossed figures try nearby positions on both normal sides, keeping clear of vertices, crossings, the boundary and earlier labels; hidden and infinite measurements do not participate. Their defaults and dragged centres are preserved in every export. Automatic generalized-triangle labels are searched separately at their real screen and 3 cm paper sizes. In Disk and Klein, each triangle decides separately for screen and paper. When every shown label fits inside at full size under the 141e rules, its exact inside layout is preserved; otherwise all automatic labels use a local ring just outside the triangle. Straight thin grey leaders attach to a finite side or angle mark, including an angle vertex, stay within 0.6 disk radii, avoid finite geometry, labels, extended-carrier parallels and one another, and stop just before the actual text box. Plain rings are cyclic; crossed figures use local non-crossing placements. Side and perpendicular anchors stay in the 15%–85% arclength interior. Custom, dragged and infinite-value labels retain their established placement, and HyperTrig’s standalone angle labels are pushed along their bisectors until their boxes clear both adjacent sides, including right angles. Natural and computed-width output use matching physical node boxes; orbital computed-width crops have a 1 mm vertical allowance. Paper font scaling affects only collision and crop bounds. Flattened SVG generalized-triangle labels use the live canvas centres and font metrics, with preserved equals-sign spacing in all four models. Crossed and plain regions use the same effective fill colour and opacity in TikZ, SVG and PNG.</p>
<p><strong>Angle units</strong>, beside Readout decimals, applies to canvas and panel readouts, angle sums, and SVG/TikZ measurement labels. Choose <strong>Radians</strong> (the default), <strong>Degrees</strong> with ° (<code>85.92°</code>, exported as ${math('85.92^\\circ')}), or <strong>Multiples of π</strong> with a π suffix (<code>0.48π</code>, exported as ${math('0.48\\pi')}). Pi mode shows an exact small-denominator multiple such as ${math('\\frac{\\pi}{3},\\ \\frac{2\\pi}{5},\\ \\frac{\\pi}{2}')} when the denominator is at most 24; zero stays 0. The choice is stored in the scene and browser preferences. Rotation input accepts plain radians or a degree suffix such as <code>60deg</code> / <code>60°</code>. Angle arcs point toward the endpoints that define their geodesics; value labels sit outside the arc at its angular midpoint. Arcs default to a 6 mm radius on paper and use the matching size on screen. An angle measurement's <strong>Arc radius</strong> field in the Selection inspector accepts 2–30 mm and can edit several selected angles at once. The measurement style also has an <strong>Arc radius</strong> setting used when an angle has no individual value. Both are saved in scene JSON; older files use 6 mm. Natural-size and computed-width exports keep the chosen physical radius. <strong>Marks</strong> in Select, Styles and the measurement style chooses 1, 2 or 3 arcs, or 1 or 2 short ticks, for equal-angle notation.</p>
<p>Distance between geodesics is zero with an explicit “no common perpendicular” report if they intersect or are asymptotic. For ultraparallel geodesics, send the first to ${math('(0,\\infty)')} in the upper half-plane. If the second then has endpoints ${math('0<a<b')}, its distance is the common-perpendicular length ${math('d=\\log\\frac{\\sqrt b+\\sqrt a}{\\sqrt b-\\sqrt a}=2\\operatorname{artanh}\\sqrt{\\frac ab}')}.</p>
<p>Area annotations shade the boundary sampled along the <em>geodesic</em> sides, not its straight chord, in every model.</p>`
  ),
  section(
    'latex',
    'Text and LaTeX',
    `<h3 id="latex-usage"><a href="#latex-usage">Text mode, math mode</a></h3>
<p>Write ordinary text and delimit inline formulas with <code>$...$</code>. Source: <code>the geodesic $&#92;gamma$ has length $&#92;log 2$</code></p>
<p>Rendered: the geodesic ${math('\\gamma')} has length ${math('\\log 2')}. Use the “display formula” checkbox when the entire object is one formula, without dollar delimiters. Blank text does not make an object.</p>
<p>Pin text to a point with an offset, or to a curve at a parameter and a signed normal offset. Moving the point (or dragging along the curve) carries the text with it. Alignment is left/centre/right with matching anchors; sizes are small, normal (the default) and large.</p>
<p>KaTeX 0.16.25 is bundled, with its fonts, for offline rendering: relations, fractions, sub/superscripts, Greek letters, radicals, delimiters, stretchable brackets and main TeX text and math alphabets. Settings ▸ Persistent settings accepts a scene copy of custom macros in several common one-line forms; unsupported lines receive a warning rather than being silently trusted. KaTeX cannot load arbitrary LaTeX packages. Unrenderable content stays as monospace source with a subtle <b>!</b>, never an error popup.</p>
<h3 id="latex-export"><a href="#latex-export">Exports keep the source</a></h3>
<p>On screen, labels and text are typeset with KaTeX. The Selection inspector, Label tool and right-click Label entry share one anchored editor with a live KaTeX preview; invalid LaTeX is explained and cannot be applied. Enter applies, Escape cancels, and the popover stays on screen beside the object when space permits. TikZ keeps text verbatim in a node with its alignment anchor, so your LaTeX installation does the real typesetting. SVG embeds the glyph runs and font data URLs, not a browser-dependent foreignObject.</p>`
  ),
  section(
    'export',
    'Export',
    `<h3 id="export-tikz"><a href="#export-tikz">TikZ for a paper</a></h3>
<p><strong>Export → TikZ</strong> or <kbd>Ctrl+Shift+E</kbd> opens the export dialog, which remembers its last choices. Output is either a standalone document or just a tikzpicture suitable for <code>\\input{fig.tex}</code>; picture-only output has no document class or document environment. Enter downloads, Escape cancels.</p>
<p><strong>Inline macros</strong> use <code>\\providecommand</code>, so two picture files can be input into one paper without redefinition errors. <strong>Separate hyperfig.sty</strong> downloads the proper package <code>\\ProvidesPackage{hyperfig}</code> alongside the figure; standalone package mode uses <code>\\usepackage{hyperfig}</code> and picture-only output carries a comment saying it is needed. Copy to clipboard uses the Clipboard API with a textarea fallback; in separate-package mode it copies only the picture, not the package, and says so.</p>
<p><strong>Natural</strong> keeps the usual scale. <strong>Width</strong> accepts any TeX length, such as <code>0.6\\textwidth</code> or <code>8cm</code>, and computes a TikZ scale from the complete picture, including exterior ring labels, while labels and line widths keep their natural size. Standalone width mode uses varwidth with no outer padding, so an 8cm PDF is 8cm wide. TeX width is enabled only in Width mode; Margin is enabled only when Draw boundary is off.</p>
<p><strong>Draw boundary</strong> is on by default and remembered. Turn it off to omit the disk/Klein circle or half-plane real axis and crop to the drawn objects, including label extents. TikZ uses a reset content bounding box with a default 2mm margin (any TeX length is accepted); SVG and Print/PDF use the rendered geometry and a pixel margin, with the SVG viewBox, width and height set to that crop. Objects reaching an ideal boundary retain that extent, while half-plane content is still cut at the current view rectangle first. Ctrl/Cmd+P and Export → Print / PDF pass only that cropped SVG to a figure-only print document; with 12 mm margins on one A4 landscape page, all editor chrome, helper handles, selection highlights and construction ghosts are excluded.</p>
<p>Named coordinates make common and shared points easy to edit. Semantic macros and comments identify ordinary objects and their owners; finite coordinates and angles are printed with at most four decimals, without trailing zeros. Paths and macro bodies use short indented lines, and the preamble includes only the macros, styles, colours and libraries the figure uses. Clipped pieces, tiles in other models and decorated or sampled curves retain resolved paths where a semantic form would be less accurate.</p>
<p>The semantic macros use named styles for the preset and for those object classes in the figure: main, construction, accent, measure, measurement and label. TikZ writes the exact xcolor expression when one was chosen, and otherwise uses an xcolor name only for an exact base-colour match: for example <code>draw=blue</code>, <code>fill=green!60!black</code> and <code>text=red!70!black</code>. Other hex colours keep their exact RGB definitions; no approximate name matching is used, and no xcolor add-on package is required. Object-specific colour overrides stay in the picture rather than in hyperfig.sty. SVG resolves every named colour to hex. Geometry and fills stay in one clip scope; every label and text node comes afterward, so labels still work in all modes. The <code>decorations.markings</code> library is included only when middle arrows or ticks require it; start/end arrows use TikZ's standard arrow tips.</p>
<h3 id="persistent-settings"><a href="#persistent-settings">Persistent settings</a></h3>
<p>The Settings tab stores application defaults under <code>hyperfig.settings.v1</code>, separately from the scene and autosave. It offers model, theme, units, readout decimals, snapping, autosave, <strong>New helper points: hidden (default) / shown</strong>, default styles, LaTeX preamble packages and macros, and TikZ/SVG export defaults. Changing them does not mutate existing objects or their styles; a new figure receives copies. A saved scene carries its own preamble and macros, which override changed globals when it is reopened. Export defaults replace the older remembered export selections when the panel is applied, imported or reset. Export settings and Import settings exchange the global JSON. Reset to defaults does not clear the current scene.</p>
<h3 id="export-raster"><a href="#export-raster">PNG and clipboard</a></h3>
<p><strong>Export → PNG</strong> rasterizes the current self-contained SVG at 1×, 2× or 4×, with a transparent or white background. The dialog reports the integer pixel dimensions. <strong>Copy TikZ</strong> and <strong>Copy SVG</strong> in the Export menu copy the current document directly; the TikZ dialog offers the same operation and, in separate-package mode, still copies only the picture.</p>
<p><strong>Copy link to this figure</strong> deflates the complete scene JSON, encodes it as base64url in <code>#scene=...</code>, and copies the URL. Opening the link on a fresh page loads the exact scene offline. Replacing a scene that already contains objects requires confirmation. Very long links are still copied but include a warning because hosts may impose URL-length limits.</p>
<h3 id="export-svg"><a href="#export-svg">SVG and JSON</a></h3>
<p>SVG writes the drawing and flattened typed text with inline font data. JSON is the complete editable scene: object types, coordinates, parameter formulas, colours, style names, fills, line dashes, tiling-corona options, text pins and measurement switches. Standalone exports and picture files input twice into a minimal article are compile-checked with pdflatex, including the 8cm option.</p>
<p>The SVG <strong>Background</strong> control is Transparent by default, or White to place a white rectangle behind the complete final viewBox, including cropping and margin, in both ordinary and editable SVG exports.</p>
<p><strong>File → Save As</strong> offers <strong>HyperFig scene (.json)</strong> or <strong>Editable SVG (.svg)</strong>. Editable SVG is the ordinary SVG picture plus the complete scene JSON in a namespaced <code>&lt;hyperfig:scene&gt;</code> element inside <code>&lt;metadata&gt;</code>, preserved in CDATA rather than interpreted as markup. Export → SVG omits this scene metadata and remains the paper-only picture. File → Open accepts JSON and editable SVG; foreign SVG without scene metadata receives a clear message, while malformed scenes and active or HTML content are refused without being rendered. Save or Ctrl/Cmd+S after opening an editable SVG writes editable SVG again.</p>
<h3 id="autosave"><a href="#autosave">Autosave and keeping figures</a></h3>
<p>HyperFig autosaves the edited scene in this browser about one second after a change, and again when the page is hidden or closed. It uses IndexedDB when available, with localStorage as a fallback. The record contains the scene JSON, timestamp and opened or saved filename and format. It belongs only to this browser and this address; clearing site data removes it, and private windows may discard it when they close.</p>
<p>On reopening, a non-blocking banner offers to restore the previous figure. Abandon, or the × at its top right, discards only the old stored autosave and closes the banner; anything already drawn on the current page is preserved. Empty or unchanged figures are not autosaved and are never offered for restoring. Shared scene links and Open in HyperFig hand-offs take priority over the restore offer. Closing or reloading with modifications not saved to a file asks for confirmation. Autosave is not a download and cannot preserve a figure outside this browser: use <strong>File ▸ Save As</strong> to keep a JSON or editable-SVG file.</p>`
  ),
  section(
    'grids',
    'Coordinate grids',
    String.raw`<p>Coordinate-grid objects live in Shapes (<strong>Coordinate grid</strong>, shortcut <kbd>N</kbd>). Each is one construction-style object, linked to its defining point, geodesic or ideal point. Tool options accept exact spacing expressions such as <code>log(2)</code>, <code>pi/6</code> and <code>acosh(2)</code>; the Selection inspector edits spacing, starting angle, counts and the main-style axis/base option later. The grid follows its references, survives scene JSON and undo/redo, works in all four models, and can be transformed as an isometry image.</p>
<h3 id="grids-polar"><a href="#grids-polar">Polar grid</a></h3><p>Choose a centre $c$. Circles have hyperbolic radii $r,2r,\ldots,nr$, and $k$ geodesics through $c$ make equal angles $2\pi/k$; an optional starting angle rotates the fan. The circles are genuine hyperbolic circles even when their Euclidean centres differ from $c$.</p>
<h3 id="grids-fermi"><a href="#grids-fermi">Fermi grid around a geodesic</a></h3><p>Choose an axis and optionally a base point on it (the default is the foot from the disk centre). Hypercycles have signed offsets $\pm h,\pm2h,\ldots,\pm nh$. Perpendicular geodesics cross the axis at equally spaced points $js$, $-m\le j\le m$, measured along the axis. In the upper half-plane a hypercycle at offset $h$ is a Euclidean ray at angle $\theta$ with $\cosh h=1/\sin\theta$.</p>
<h3 id="grids-horocyclic"><a href="#grids-horocyclic">Horocyclic grid</a></h3><p>Choose an ideal point and optionally a point on the base horocycle (disk centre by default). Levels step by $h$ with $2n+1$ horocycles including the base, and $2m+1$ geodesics end at the ideal point. Cross-geodesics are equally spaced by hyperbolic distance $s$ measured along the base horocycle. At ideal $\infty$ the base is $y=y_0$, so level offsets $jh$ give $y=e^{jh}y_0$, and displacement $s$ along it means $x=js\,y_0$.</p>
<p>The app uses exact hyperbolic-circle, geodesic, hypercycle and horocycle geometry. In the disk and upper half-plane, canvas and SVG strokes use exact SVG arc commands for geodesics, circles, hypercycles, horocycles, finite arcs and geodesic polygon sides; TikZ receives matching exact arc records. Full circles use two SVG arcs. Straight chords remain in Klein and non-circular transformed curves retain the sampled fallback in every model. Regular tessellation sides likewise use exact arcs in disk and half-plane and straight chords in Klein. Band-model curves are sampled because their logarithmic images need not be circles.</p>`
  ),
  section(
    'gtriangles',
    'Generalized triangles',
    `<p>The <strong>Generalized triangle</strong> tool in Shapes constructs figures from three geodesics using the shared GTRI engine. Each vertex quantity α, β or γ has a small two-way toggle: <strong>Angle</strong> for intersecting sides (I), or <strong>Distance</strong> for ultraparallel sides with their common-perpendicular length (U). Type <strong>0</strong> in either mode for an asymptotic ideal vertex (A), or <strong>π/2</strong> in Angle mode for a right angle. The pattern comes from these toggles and zeros, with no separate pattern choice. <strong>Crossed</strong> appears only when at least one vertex is a Distance. Signed-distance conventions remain internal to the solver.</p><p>Square markers appear at both feet of every U truncating perpendicular and at any I vertex whose angle is π/2 within 10⁻⁹, on the main figures and shared labelled diagrams; the Generalized triangle inspector’s <strong>Right-angle marks</strong> switch, on by default, hides both kinds without changing numeric labels and is saved with the group. At a HyperFig U foot, the legs follow the finite common perpendicular and polygon side into the lobe containing that foot, including crossed lobes. At a short corner, the leg is capped at 40% of the drawn length of each incident geodesic segment, leaving at least a 20% gap along that side; longer corners keep 0.7 times the chosen arc radius. Angle arcs use the same short-side rule. Generalized-triangle label boxes keep clearance from sides, angle arcs and right-angle squares, using the actual extents of each output. In Disk and Klein, a triangle keeps its exact 141e inside layout when every shown label fits at full size; otherwise all automatic labels use a local triangle ring with short thin grey leaders, decided independently for screen and paper. Custom, dragged and infinite-value labels retain their established placement. HyperTrig placements are unchanged.</p><p>The live labelled diagram updates with each toggle, zero and Crossed choice before solving. Opposite sides are <strong>a, b, c</strong>: a is opposite α, b is opposite β and c is opposite γ, with cyclic order a, γ, b, α, c, β; these remain side lengths. Fields stay grouped α β γ / a b c. Formulas accept the usual exact quantities including acosh(2), log and π; angles accept degree suffixes. Clearing a field or changing it to a nonzero value restores the ordinary pair. Saved scenes and share links containing the old pattern choice are mapped back into the new controls.</p><p>Solve keeps the full message visible in the wrapping status, with the same text in its tooltip, and says how to place the result. The options strip grows as needed rather than scrolling or truncating controls. A dashed half-opacity ghost follows the cursor and is not selectable or exported. Click the canvas to place it exactly at the ghost, use <strong>Place at centre</strong> for the model centre, or press Escape to cancel. The status then returns to the normal data prompt. The construction consists of ordinary individually selectable geodesics, finite and ideal points, side and perpendicular segments, a light-filled polygon, and shown length and angle measurements. It appears in disk, Klein and upper half-plane views; the normal SVG, TikZ, natural-width and cropped exporters apply. The controller and every part are saved in scene JSON and participate in undo/redo.</p><p>Select any part to open the <strong>Generalized triangle</strong> inspector. Edit the data and choose Solve / update, or choose among solutions when several exist. Styles and measurement-label positions survive updates. <strong>Identities used</strong> provides Copy LaTeX buttons. Drag the whole construction to translate it; Shift-drag rotates about its centre. Single vertices are fixed by the given data. Deleting the controller removes all its parts.</p><p>If only the other figure type exists, the message says so and offers Switch to ×, with any necessary supplementary angle supplied. <a href="hypertrig.html">HyperTrig</a> uses the same canonical engine block as a standalone page; Open in HyperFig sends the current pattern and data through the URL hash and places the construction here. HyperTrig keeps seven figures as compact presets: each loads and solves a repeatable example and highlights the actual solved pattern. Its primary input is still the per-vertex Angle / Distance selector, and its state files remain backward compatible. The diagram and exports use the same engine.</p>
<p><strong>I</strong> means an ordinary intersection (angle), <strong>A</strong> an asymptotic/ideal vertex, and <strong>U</strong> an ultraparallel pair (orthogeodesic distance). The engine's ten named patterns are:</p>
<table><tr><th>Pattern</th><th>Figure</th></tr>
<tr><td>III</td><td>Triangle with three ordinary vertices.</td></tr>
<tr><td>IIA</td><td>Triangle with one ideal vertex.</td></tr>
<tr><td>IAA</td><td>Triangle with two ideal vertices.</td></tr>
<tr><td>AAA</td><td>Ideal triangle, unique up to isometry.</td></tr>
<tr><td>IIU</td><td>Quadrilateral with two ordinary vertices and one ultraparallel pair; the right-angle case is a Lambert quadrilateral.</td></tr>
<tr><td>IAU</td><td>Quadrilateral with one ordinary vertex, one ideal vertex and one ultraparallel pair.</td></tr>
<tr><td>AAU</td><td>Quadrilateral with two ideal vertices and one ultraparallel pair.</td></tr>
<tr><td>IUU</td><td>Pentagon with one ordinary vertex and two ultraparallel pairs; the right-angle case is a right-angled pentagon.</td></tr>
<tr><td>AUU</td><td>Pentagon with one ideal vertex and two ultraparallel pairs.</td></tr>
<tr><td>UUU</td><td>Orthogonal hexagon, with three ultraparallel distances.</td></tr></table>
<p>The picker exposes <strong>III, IIU, ×IIU, IUU, ×IUU, UUU, ×UUU</strong>. The × variants are self-crossing (bow-tie) figures. Setting a pair's value to zero changes it to A, so the same picker also reaches the asymptotic types above; the underlying solver also handles the other signed configurations.</p>
<p><strong>Asymptotic data:</strong> enter a zero vertex quantity (${math('\\alpha=0')}, and likewise for β or γ). This zero is the angle or orthogeodesic distance, not a side length: sides incident to an ideal vertex are infinite, such as ${math('a=\\infty')}, and are fixed rather than entered as finite inputs.</p>
<p>Generalized-triangle measurement labels are centre-anchored in HyperFig and HyperTrig, with positions derived from the same geometry in every view. Automatic HyperFig labels use independent screen and paper-size searches, while HyperTrig's diagram labels keep their established placement. In Disk and Klein, each triangle independently decides screen and paper placement. If every shown label fits inside at full size under the 141e rules, the exact inside layout is preserved; otherwise all automatic labels use a local ring just outside the triangle. Leaders are thin and grey, at most 0.6 disk radii, avoid labels, finite geometry, extended-carrier parallels and one another. Plain rings are cyclic; crossed figures use local non-crossing placements. Side and perpendicular anchors stay in the 15%–85% arclength interior. Custom, dragged and infinite-value labels retain their established placement. Half-plane and Band are unchanged. A crossed region is filled once over both lobes with the plain figure’s colour and opacity. Crossed Solutions tables, diagram labels, HyperFig measurement and Objects panels, and every export show each side as the positive measured polygon length; infinite ideal sides and ordinary angles are unchanged.</p>
<p><strong>Crossed-identity convention:</strong> the displayed ${math('\\alpha')}, ${math('\\beta')}, ${math('\\gamma')} and ${math('a')}, ${math('b')}, ${math('c')} remain the positive angles, common-perpendicular lengths and side lengths of the self-intersecting polygon. Internal supplementary-angle and signed-side conventions belong only to the solver. For the U vertex ${math('X')} whose perpendicular is crossed by the third geodesic, the displayed laws are the plain laws with ${math('\\cosh\\mapsto-\\cosh')} at ${math('X')} and ${math('C\\mapsto-C')} for every side; the sine law is unchanged.</p>
<p><strong>Symbolic formulas in HyperTrig.</strong> Exactly three filled fields activate symbolic solving when at least one is a name. Names may be letters, Greek letters or commands such as <code>theta</code> or <code>\theta</code>, and may carry a subscript such as <code>a_1</code>. Exact numeric expressions and names can be mixed: an entry such as <code>acosh(2)</code> or <code>pi/2</code> keeps its exact text in the displayed and copied LaTeX. Choose <strong>Solve formulas</strong> to solve without drawing; Open in HyperFig and the figure exports become available again after returning to three numeric inputs.</p><p>The sheet uses the same unified cosine and sine laws as the numerical solver, with no Newton iterations. It shows the other quantities in dependency order, with per-formula Copy LaTeX buttons and a fully substituted view when the result is short. Quadratic SSA-type cases provide both branches with discriminant, domain, unsquared-equation and realizability conditions, including the linear limiting case when the quadratic leading coefficient is zero; the short definitions <i>R</i>, <i>D</i> and <i>X</i> keep them readable. In these conditions <i>C<sub>i</sub></i> and <i>S<sub>i</sub></i> are the cosine and sine at an ordinary vertex, the hyperbolic cosine and sine at an ultraparallel vertex, and the corresponding signed side functions are the same as in the identity laws. Ideal zeros and exact right angles simplify these functions. All ten patterns and the engine's crossed sign conventions are supported.</p>
<h3 id="gtriangles-identities"><a href="#gtriangles-identities">Identity laws</a></h3>
<p>The page uses unified laws, not separate formulas for each pattern. Writing ${math('v')} for a vertex quantity (one of α, β, γ), an ordinary angle has ${math('C=\\cos v')}, ${math('S=\\sin v')}, ${math('\\varepsilon=1')}; an ideal vertex has ${math('C=1')}, ${math('S=0')}, ${math('\\varepsilon=0')}; and an ultraparallel pair has ${math('C=\\cosh v')}, ${math('S=\\sinh v')}, ${math('\\varepsilon=-1')}. For plain figures the defining table is used unchanged.</p>
<p>For a plain figure, a side between vertices of the same type has ${math('\\Phi(s)=\\operatorname{sgn}(s)\\cosh s')} and ${math('\\Psi(s)=\\sinh s')}; between an ordinary and an ultraparallel vertex, ${math('\\Phi(s)=\\sinh s')} and ${math('\\Psi(s)=\\cosh s')}. These are internal solver normalizations. For crossed figures the displayed side quantities are positive, and equations that use an infinite side are omitted. Ideal vertices substitute angle 0, with cos 0 = 1 and sin 0 = 0. The formulas below use side a and its opposite vertex α; cyclic substitutions give the other cases and the geometric crossing vertex determines the signs.</p>
<p><strong>L2 (second cosine law), three vertex data give a side:</strong> ${math('\\Phi(a)=\\frac{C_\\alpha+C_\\beta C_\\gamma}{S_\\beta S_\\gamma}')}. <strong>L1 (first cosine law), the sides give a vertex datum:</strong> ${math('C_\\alpha=\\frac{-\\varepsilon_\\alpha\\Phi(a)+\\Phi(b)\\Phi(c)}{\\Psi(b)\\Psi(c)}')}. <strong>Sine law:</strong> ${math('\\frac{S_\\alpha}{\\Psi(a)}=\\frac{S_\\beta}{\\Psi(b)}=\\frac{S_\\gamma}{\\Psi(c)}')}.</p>
<p>For an ordinary III triangle these reduce to the two hyperbolic cosine laws and the sine law: ${math('\\cosh a=\\cosh b\\cosh c-\\sinh b\\sinh c\\cos\\alpha')}, ${math('\\cos\\alpha=-\\cos\\beta\\cos\\gamma+\\sin\\beta\\sin\\gamma\\cosh a')}, and ${math('\\frac{\\sin\\alpha}{\\sinh a}=\\frac{\\sin\\beta}{\\sinh b}=\\frac{\\sin\\gamma}{\\sinh c}')}.</p>
<p><strong>Right-triangle laws:</strong> with hypotenuse ${math('c')}, Pythagoras is ${math('\\cosh c = \\cosh a \\cosh b')}; also ${math('\\sin A = \\frac{\\sinh a}{\\sinh c}')}, ${math('\\cos A = \\frac{\\tanh b}{\\tanh c}')}, and ${math('\\tan A = \\frac{\\tanh a}{\\sinh b}')}. The page displays the applicable Lambert, right-pentagon, ideal and signed-side variants only for configurations that support them, and checks every displayed identity against the explicit solution.</p>`
  ),
  section(
    'shortcuts',
    'Keyboard shortcuts',
    `<p>Each key is listed once. Tool letters are case-insensitive; modifier shortcuts follow the displayed menu items.</p>
<h3 id="shortcuts-tools"><a href="#shortcuts-tools">Tool keys</a></h3>${rowsByTool}
<h3 id="shortcuts-application"><a href="#shortcuts-application">Application and navigation</a></h3>${globalRowsContent}`
  ),
  section(
    'references',
    'References and data sources',
    `<p>These sources document the constructions, trigonometry, presets, systole search and independent database comparison in HyperFig. They are reference links only: HyperFig itself remains offline.</p>
<h3 id="reference-tilings"><a href="#reference-tilings">Triangle tilings</a></h3><p>The triangle-tiling coronas use the finite-state generator described in the following paper:</p><ul class="reference-list">
<li>Maxime Fortier Bourque, Émile Gruda-Mediavilla, Bram Petri and Mathieu Pineault, <a href="https://arxiv.org/abs/2312.03504"><em>Three counterexamples to a conjecture of Colin de Verdière on multiplicity</em></a>, arXiv:2312.03504.</li>
</ul>
<h3 id="reference-trigonometry"><a href="#reference-trigonometry">Trigonometry</a></h3><p>HyperTrig's formulas for triangles and generalized triangles follow Thurston:</p><ul class="reference-list">
<li>William P. Thurston, <a href="https://library.msri.org/books/gt3m/"><em>The Geometry and Topology of Three-Manifolds</em></a>, lecture notes, Princeton University, 1980, Section 2.6.</li>
<li>William P. Thurston, <em>Three-Dimensional Geometry and Topology</em>, Volume 1, Princeton University Press, 1997, Section 2.4.</li>
</ul>
<h3 id="reference-surfaces"><a href="#reference-surfaces">Surface presets</a></h3><p>The presentations of the triangle surfaces are taken from Conder's list of triangle-group quotients, which his survey describes:</p><ul class="reference-list">
<li>Marston Conder, <a href="https://www.math.auckland.ac.nz/~conder/TriangleGroupQuotients101.txt">Quotients of triangle groups acting on surfaces of genus 2 to 101</a>.</li>
<li>Marston Conder, <a href="https://www.math.auckland.ac.nz/~conder/publist"><em>Large group actions on surfaces</em></a>, in <em>Riemann and Klein Surfaces, Automorphisms, Symmetries and Moduli Spaces</em>, Contemporary Mathematics 629 (2014), 77–97.</li>
</ul>
<h3 id="reference-systoles"><a href="#reference-systoles">Systoles</a></h3><p>The systole search uses the bound ${math('d(c,g(c))\\leq L+2\\rho')}: from a Dirichlet domain of radius ρ about c, only these translations can give closed geodesics of length at most L:</p><ul class="reference-list">
<li>Craig D. Hodgson and Jeffrey R. Weeks, <em>Symmetries, isometries and length spectra of closed hyperbolic three-manifolds</em>, Experimental Mathematics 3 (1994), no. 4, 261–274.</li>
</ul>
<h3 id="reference-checking"><a href="#reference-checking">Checking the list</a></h3><p>The preset list was compared with the LMFDB database of group actions:</p><ul class="reference-list">
<li>Jennifer Paulhus, <a href="https://doi.org/10.1007/978-3-031-17859-7_35"><em>A database of group actions on Riemann surfaces</em></a>, Springer Proceedings in Mathematics &amp; Statistics 409, 693–708.</li>
<li>The LMFDB, <a href="https://www.lmfdb.org/HigherGenus/C/Aut/">higher-genus families</a> and their <a href="https://www.lmfdb.org/HigherGenus/C/Aut/Source">source and citation information</a>.</li>
</ul>
<p>The checker <code>scripts/check-lmfdb.py</code> uses GAP to compare the actual surface kernels with LMFDB generating vectors. Candidate rows are restricted by genus, group order and unordered signature before kernel comparison. Exported LMFDB rows and generated GAP files stay in <code>.scratch</code>; the repository stores the checker, not database downloads.</p>
<h3 id="lmfdb-verification"><a href="#lmfdb-verification">Verification and its limits</a></h3>
<p><strong>Comparison run 2026-12-10 (UTC):</strong> all 163 Conder presentations had at least one exact kernel match in LMFDB: by genus 2–7, respectively 11, 25, 28, 31, 33 and 35. The comparison used 960 distinct LMFDB rows, 366 with <code>full_auto=null</code>, and found 1,164 matching vector links (843 direct, 321 through <code>GQuotients</code>). Multiple rows or generating vectors can match one presentation, and rows can participate in several matches; neither 1,164 nor the number of LMFDB rows is a surface count. Every matched group label agreed with the independently computed GAP SmallGroup ID.</p>
<p>Full-action signatures are stored per matching record in the generated JSON report. For example, T2.1 matched two full [48,29] actions and T3.1 matched two full [168,42] actions. Other presentations have several full signatures or no full-action match: T3.24 includes full signatures [0,2,7,14] and [0,2,3,7]. These are recorded as family/passport distinctions, not automatically as errors in the app list. The exported CSV hash was <code>e47b28d7f518440d7f374ba6071abf40d228f1dd00907d601e5aa352e3951964</code>.</p>
<p>A matching GAP SmallGroup identifier and signature is not enough to identify a group action. The checker instead constructs the oriented triangle-group presentation and compares kernels under direct maps and <code>GQuotients</code> automorphism classes. An LMFDB row with <code>full_auto=null</code> is marked as a full action; <code>signH</code> retains the full signature for other rows. Duplicate aliases and ambiguous passports are reported rather than treated automatically as list errors. The LMFDB is a database of group actions, not an independent proof of the deduplication or of geometric side pairings.</p>`
  ),
  section(
    'limitations',
    'Conventions and limits',
    `<h3 id="coordinates"><a href="#coordinates">Coordinates and precision</a></h3>
<p>Disk coordinates are centred at the origin with the y-axis pointing up. Distances, radii and angles are hyperbolic, rather than disk-plane distances or circular Euclidean angles. Radians are the default angle unit; degrees and multiples of π are available for readouts. Exact radius and distance syntax includes <code>log(2)</code>, <code>pi/3</code> and <code>3/4</code>; symbolic forms persist through JSON and TikZ.</p>
<p>Values of ${math('"log 2"')} remain symbolic for exact editing and export; doubles approximate only the drawing. The exact display library keeps simple logarithms, rational multiples of ${math('\\pi')} and small rationals, not arbitrary simplification.</p>
<h3 id="not-supported"><a href="#not-supported">What is not supported yet</a></h3>
<ul><li>Drawing and exports use double-precision coordinates and sampled geodesic segments, not interval arithmetic. Very large or strongly boundary-hugging figures can lose detail; tessellations are also limited by their stated corona caps.</li>
<li>Stored exact quantities support numbers, rational arithmetic, common hyperbolic functions, logarithms and multiples of π. The app is not a general computer-algebra simplifier.</li>
<li>LaTeX on canvas is limited to the KaTeX-supported commands and text pinning offered here. The limited macro forms listed in Text and LaTeX are interpreted; other macro lines are warned about. Arbitrary packages are not loaded, although exported TikZ may use packages available in your document.</li>
<li>Measurements cover the combinations listed above. Unsupported or degenerate selections, intersecting or asymptotic geodesic pairs, and non-realizable generalized triangles are reported rather than assigned a fictitious finite value.</li></ul>`
  ),
];
const toc = tocEntries.map(([id, title]) => `<a href="#${id}">${esc(title)}</a>`).join('\n');
const mainStyle = `
:root{color-scheme:light;--bg:#f7f7f5;--panel:#fff;--ink:#20242a;--muted:#6d7480;--line:#d9dce1;--accent:#6B2D5C;--sel:#F3E6EF;--primary-bg:#6B2D5C;--primary-ink:#ffffff;--button:#f4f5f6;--canvas:#fff;--disk:#27303a}
:root{--style-main:#000000;--style-construction:#808080;--style-accent:#0000ff;--style-measure:#b30000}
:root[data-theme=dark]{color-scheme:dark;--style-main:#e8ebef;--style-construction:#a4abb5;--style-accent:#67b7ed;--style-measure:#ff9b73;--bg:#181b20;--panel:#20242a;--ink:#e8ebef;--muted:#a4abb5;--line:#3b414b;--accent:#E1A6D0;--sel:#432A3D;--primary-bg:#8A4C7B;--primary-ink:#ffffff;--button:#2a2f37;--canvas:#171a1f;--disk:#e1e5ea}
@media(prefers-color-scheme:dark){:root:not([data-theme]){color-scheme:dark;--style-main:#e8ebef;--style-construction:#a4abb5;--style-accent:#67b7ed;--style-measure:#ff9b73;--bg:#181b20;--panel:#20242a;--ink:#e8ebef;--muted:#a4abb5;--line:#3b414b;--accent:#E1A6D0;--sel:#432A3D;--primary-bg:#8A4C7B;--primary-ink:#ffffff;--button:#2a2f37;--canvas:#171a1f;--disk:#e1e5ea}}
*{box-sizing:border-box}html{background:var(--bg)}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--ink)}
a{color:var(--accent);text-decoration:none}h1{font-size:20px;margin:0 0 3px}h2{font-size:17px;line-height:1.25;margin:0 0 12px}h3{font-size:14px;margin:16px 0 5px}a[href^="#"]{text-decoration:none}
kbd{border:1px solid var(--line);border-radius:3px;background:var(--button);padding:1px 4px;font:12px ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}
code{font:12px ui-monospace,Menlo,Consolas,monospace}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid var(--line);padding:5px 8px 5px 0;vertical-align:top;text-align:left}th{color:var(--muted);font-size:12px}
.layout{display:grid;grid-template-columns:240px minmax(0,1fr);min-height:100vh}
.toc{position:sticky;top:0;height:100vh;overflow:auto;background:var(--panel);border-right:1px solid var(--line);padding:16px 14px}
.toc header{position:sticky;top:-16px;background:var(--panel);padding:16px 0 10px;margin:-16px 0 12px}#docSearch{width:100%;border:1px solid var(--line);background:var(--canvas);color:var(--ink);padding:6px 8px;border-radius:4px}
.toc nav{display:grid;gap:3px}.toc nav a{display:block;color:var(--muted);font-size:12px;text-transform:capitalize}.toc nav a.active,.toc nav a:hover{background:var(--sel);color:var(--accent)}
main{padding:20px 30px;max-width:925px}.doc-section{margin-bottom:26px;border-bottom:1px solid var(--line);padding-bottom:12px}.hint{color:var(--muted);font-size:12px}.tool{margin-bottom:14px}h2,h3{scroll-margin-top:20px}.tool h3{margin-bottom:5px}.tool h3 a{display:flex;gap:9px;align-items:center}.tool-icon{width:18px;height:18px;flex:none;background:var(--button);border:1px solid var(--line);border-radius:3px;color:var(--ink)}.tool-icon .st{stroke:currentColor;fill:none;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}.tool-icon .sf{fill:currentColor;stroke:none}.tool-icon .result{stroke:var(--accent);stroke-width:1.55}.tool-icon .sf.result{fill:var(--accent);stroke:none}.tool-icon .thin{stroke-width:1;opacity:.7}.icon-sheet{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}.icon-card{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:5px;padding:7px;background:var(--canvas)}.large-icon{width:64px;height:64px}.icon-pair{display:flex;align-items:center;gap:6px}.model-icon-compare{display:flex;gap:24px;align-items:center;margin:10px 0}.model-icon-cell{display:inline-flex;align-items:center;gap:6px}
footer pre{white-space:pre-wrap;font:11px/1.4 ui-monospace,monospace}
.shortcut-table td kbd{white-space:normal}
.geo{fill:none;stroke:var(--style-accent);stroke-width:1.5}.boundary{fill:none;stroke:var(--muted);stroke-width:1}.model-grid{display:flex;gap:9px;flex-wrap:wrap}.model-figure{margin:0;width:135px;max-width:33%}.model-figure svg{display:block;width:100%;background:var(--canvas);border:1px solid var(--line);border-radius:4px}.model-figure text{fill:var(--muted);font-size:9px}
#empty{border:1px dashed var(--line);padding:14px;border-radius:6px;color:var(--muted);margin-bottom:20px}[hidden]{display:none!important}
@media(max-width:760px){.layout{display:block}.toc{position:relative;height:auto;border-right:0;border-bottom:1px solid var(--line)}.toc header{top:-16px}.toc nav{grid-template-columns:repeat(2,minmax(0,1fr))}main{padding:17px}}
`;
const script = `
const STORAGE_MIGRATIONS=[['hyperdraw.theme','hyperfig.theme'],['HyperDraw.theme','hyperfig.theme'],['hyperdraw-theme','hyperfig.theme']];
try{for(const[oldKey,newKey]of STORAGE_MIGRATIONS){const value=localStorage.getItem(oldKey);if(value===null)continue;if(localStorage.getItem(newKey)===null)localStorage.setItem(newKey,value);localStorage.removeItem(oldKey);}}catch(e){}
const settingsKeys=['hyperfig.theme','theme'];
let chosen=null;try{const s=settingsKeys.find(k=>['dark','light'].includes(localStorage.getItem(k)));if(s)chosen=localStorage.getItem(s);}catch(e){}
if(!chosen)chosen=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
document.documentElement.dataset.theme=chosen;
document.getElementById('docSearch').addEventListener('input',event=>{
 const q=event.target.value.trim().toLowerCase();
 for(const tool of document.querySelectorAll('main .tool'))tool.hidden=!!q&&!tool.textContent.toLowerCase().includes(q);
 let shown=0;
 for(const section of document.querySelectorAll('main .doc-section')){
  const tools=[...section.querySelectorAll('.tool')];
  if(tools.length){
   const heading=section.querySelector('h2').textContent.toLowerCase();
   if(q&&heading.includes(q))for(const tool of tools)tool.hidden=false;
   section.hidden=!tools.some(tool=>!tool.hidden);
  }else section.hidden=!!q&&!section.textContent.toLowerCase().includes(q);
  if(!section.hidden)shown++;
 }
 document.getElementById('empty').hidden=shown>0;
 let activeSet=false;for(const a of document.querySelectorAll('.toc a')){const href=a.getAttribute('href');const dest=href&&document.querySelector(href),on=!!dest&&!dest.hidden&&!activeSet;if(on)activeSet=true;a.classList.toggle('active',on);}
});`;
const html =
  '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HyperFig documentation</title>\n<style id="katex-style">' +
  katexCss +
  '</style><style>' +
  mainStyle +
  '</style></head><body>' +
  `<div class="layout"><aside class="toc"><header><a href="hyperfig.html" class="brand">← HyperFig</a><h1 id="documentation"><a href="#documentation">Documentation</a></h1><label for="docSearch">Search</label><input id="docSearch" type="search" placeholder="filter tools and pages" autocomplete="off" /></header><nav>${toc}</nav></aside><main>
<p>This page is the offline reference for constructing, measuring, styling and exporting figures in HyperFig.</p>
<div id="empty" hidden>No matching section or tool.</div>
${docsSections.join('\n')}
<footer class="hint"><strong>HyperFig ${esc(VERSION)}</strong> · <a href="CHANGELOG.md">Changelog</a><br>Built from the current app. Coordinate figures are small inline SVGs, not screenshots.<details><summary>KaTeX licence (MIT)</summary><pre>${esc(lic)}</pre></details></footer>
</main></div><script>${script}</script></body></html>`;
const invalidMath = findInvalidInlineMath(html);
if (invalidMath.length)
  throw Error('Invalid literal TeX in generated documentation: ' + JSON.stringify(invalidMath));
const generatedText = html
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]+>/g, ' ');
const placeholder = /(?<![A-Za-z0-9_=])(?:undefined|null|NaN)\b/i.exec(generatedText);
if (placeholder)
  throw Error(
    'Generated documentation contains placeholder text: ' + JSON.stringify(placeholder[0])
  );
fs.writeFileSync(outPath, html, 'utf8');
console.log(
  JSON.stringify({
    output: outPath,
    bytes: Buffer.byteLength(html),
    tools: TOOLS.length,
    shortcuts: TOOLS.filter((x) => x[2]).length,
    fonts: (katexCss.match(/data:font\/woff2/g) || []).length,
  })
);
