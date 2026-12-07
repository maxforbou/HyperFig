// Rebuild docs.html from index.html's own tool and shortcut lists. No network requests are made.
// Usage: node scripts/generate-docs.mjs [index.html] [docs.html]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const appPath=process.argv[2]||'index.html',outPath=process.argv[3]||'docs.html';
const app=fs.readFileSync(appPath,'utf8');
function between(a,b){return app.slice(app.indexOf(a)+a.length,app.indexOf(b,app.indexOf(a)+a.length));}
const metadataSource=[
 `const TOOLS=${between('const TOOLS=','const ICONS=')}`,
 `const ICONS=${between('const ICONS=','const TOOL_GROUPS=')}`,
 `const GROUPS=${between('const TOOL_GROUPS=','const SHORTCUTS=')}`,
 `const HINTS=${between('const HINTS=','function clonePreset')}`,
 'this.meta={TOOLS,ICONS,GROUPS,HINTS};'
].join('\n');
const metadata=vm.runInNewContext(metadataSource);
const {TOOLS,ICONS,GROUPS,HINTS}=metadata;
const sandbox={};vm.runInNewContext(between('// ==== GEOMETRY (pure, Node-testable) ====','// ==== END GEOMETRY ===='),sandbox);const HG=sandbox.HyperGeometry;
const katexPackage=path.join('.scratch','katex','package','dist');
const katex=require(path.resolve(katexPackage,'katex.min.js'));
const cssFile=path.join(katexPackage,'katex.min.css');
let katexCss=fs.readFileSync(cssFile,'utf8');
katexCss=katexCss.replace(/src:url\(fonts\/([A-Za-z0-9_-]+)\.woff2\) format\("woff2"\),url\(fonts\/[A-Za-z0-9_-]+\.woff\) format\("woff"\),url\(fonts\/[A-Za-z0-9_-]+\.ttf\) format\("truetype"\)/g,(_,name)=>`src:url(data:font/woff2;base64,${fs.readFileSync(path.join(katexPackage,'fonts',name+'.woff2')).toString('base64')}) format("woff2")`);
if(/url\(fonts\//.test(katexCss))throw Error('a KaTeX font is not inlined');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const katexTex=tex=>katex.renderToString(tex,{output:'html',throwOnError:true});
const math=tex=>`<span class="math">${katexTex(tex)}</span>`;
const icon=id=>`<svg class="tool-icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[id]||''}</svg>`;
const largeIcon=id=>`<svg class="tool-icon large-icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[id]||''}</svg>`;
const notes={
 select:'Click an object to select it. Click in empty space and drag to pan the figure, or use the wheel to zoom. Drag points or polygons to move them. Shift+click adds to the selection.',
 point:'One click: sets a point. Click on the boundary for an ideal point. New points take the next free letter (A, B, …).',
 geodesic:'Two points: choose the two endpoints. Empty clicks construct any missing points. The second click finishes it.',
 bisector:'Two points: the perpendicular bisector of the segment joining them, drawn as a geodesic.',
 angleBisector:'Three points: a point on one ray, the vertex, then a point on the other ray.',
 perpendicular:'Two choices: the point, then a geodesic. Constructs the perpendicular from the point to that geodesic.',
 atDistance:'Origin, then geodesic. The exact quantity in Tool options supplies the distance (for example log(2), pi/3, 3/4).',
 circle:'Centre then a radius point. Or switch to Through-3 in Tool options and choose three distinct points.',
 arc:'First a curve, then two points on or near it: the arc along the curve between the two parameters.',
 polygon:'Click vertices in cyclic order. The first vertex closes a polygon too; double-click or press Enter to finish. Escape cancels. Its fill follows geodesic arcs, not chords.',
 hypercycle:'Base geodesic first. Enter an exact distance to finish at once; otherwise choose a point at the desired offset from it.',
 horocycle:'An ideal point first, then a point on the horocycle — or enter a Busemann level instead. Ideal points lie on the boundary.',
 commonPerp:'Two geodesics. If they meet or are asymptotic, it reports zero with “no common perpendicular”; otherwise it constructs and measures their common perpendicular.',
 reflect:'An object, then the mirror geodesic. Constructs the reflection of every object you selected.',
 rotate:'An object, then the centre point. Enter the angle in radians (pi/3), or in degrees with a suffix (60deg or 60°).',
 translate:'An object, then a geodesic to translate along. The exact quantity is the signed distance of the translation.',
 applyIsometry:'Choose an existing isometry or define and name one inline, then Copy linked images or Move free objects. Copy n produces g(X), …, gⁿ(X); Move applies gⁿ once and reports constrained objects. Detach selected images to make them independent.',
 measure:'Select objects to measure (see the Measurements section). Automatic mode keeps choosing a complete measurement, or pick the kind in Tool options. New measurements start with their “show” switch off.',
 tessellation:'Set p, q and Layers in the context strip, then click once. Layer 1 is one polygon; each following layer is the complete vertex corona, including tiles that touch only at a vertex. The strip checks (p−2)(q−2)>4, shows the polygon count and refuses more than 20,000 polygons. For q>p a geometric corona BFS is used; otherwise the (2,q,p) automaton supplies the layers. Scenes saved with the old reflection depth still use that rendering.',
 generalizedTriangle:'Choose a pattern and enter three data (or fewer when ideal vertices make them fixed), then Solve and click the canvas. Select any part to edit the data, choose another solution or copy the identity laws. Drag the complete construction to translate it; Shift-drag rotates about its centre.',
 coordinateGrid:'Polar: choose a centre. Fermi: choose an axis and an optional base point. Horocyclic: choose an ideal point, then an optional base point. Set exact spacings and counts in Tool options; the grid follows its defining objects.',
 triangleTiling:'Set P, Q, R in any order and Layers, then click once; R selects the polygon family. The triple is checked against 1/P+1/Q+1/R<1 using exact integer arithmetic. Both triangle and R-polygon layers use R as entered: layer 1 has 2R triangles around the R-vertex, and every triangle belongs to an R-polygon in the same layer. The strip shows triangle and R-polygon counts and refuses more than 40,000 triangles. Draw chooses all triangles, R-polygons only, or both (main-style R-polygons over construction-style triangles). R-polygons have R vertices when the smallest parameter is 2 and 2R alternating vertices otherwise. Checkerboard shades g(ACD), or g(ABC) with “shade ABC”. The first half uses the tiling inspector’s Fill colour and Fill opacity; the other half uses Second fill and Second fill opacity. Defaults preserve the old appearance: the first fill follows the line colour at 0.16 opacity and the second is none. Colouring “none” disables every fill. The fill colours and opacities are saved in scene JSON and match on canvas, SVG and TikZ. R-polygons alternate the fills only when their adjacency graph is bipartite; otherwise they have no fills. Their outlines remain in both polygon modes.',
 fundamental:'First choose a polygon, then reflect that fundamental domain in its edges. Reflection depth is set in Selection.',
 text:'Click anywhere, even outside the disk: start typing text (LaTeX with $...$ maths). Enter finishes, Shift+Enter is a new line, Escape cancels. Size, alignment and pinning are attributes in Selection.',
 label:'Choose an object and supply its (LaTeX) label. The prompt remains in the Selection inspector and in the right-click Label… entry.',
 delete:'Click an object to delete it and every dependent. Undo restores everything in one step.'
};
function section(id,title,body){return `<section class="doc-section" id="${id}"><h2 id="${id}-heading"><a href="#${id}">${esc(title)}</a></h2>${body}</section>`;}
const toolsGroup=(group,ids)=>`<section class="doc-section" id="tools-${group.toLowerCase()}"><h2 id="tools-${group.toLowerCase()}-heading"><a href="#tools-${group.toLowerCase()}">Tools: ${esc(group)}</a></h2>${ids.map(id=>{const t=TOOLS.find(t=>t[0]===id);
return `<article class="tool" id="tool-${id}"><h3 id="tool-${id}-heading"><a href="#tool-${id}">${icon(id)}${esc(t[1])}</a></h3><p class="tool-summary"><strong>Shortcut:</strong> ${t[2]?`<kbd>${t[2]}</kbd>`:'(none)'} — ${esc(HINTS[id]||'Complete it with the stated selections.')}</p><p>${esc(notes[id]||HINTS[id])}</p></article>`;}).join('')}</section>`;
const modelEndpoints=[205,320].map(a=>{const t=a*Math.PI/180;return HG.C(Math.cos(t),Math.sin(t));});
const modelSamples=HG.sampleGeodesic(HG.geodesicFromEndpoints(...modelEndpoints),48);
const modelPath=kind=>modelSamples.map(z=>kind==='klein'?HG.klein(z):kind==='halfplane'?HG.uhp(z):z);
const svgPath=(pts,project)=>pts.map((z,i)=>{const [x,y]=project(z);return `${i?'L':'M'}${x.toFixed(6)} ${y.toFixed(6)}`;}).join(' ');
const modelFigure=(kind,label)=>{
 const endpoint=(x,y)=>`<circle cx="${x}" cy="${y}" r="1.6"/>`;
 let drawing;
 if(kind==='halfplane'){
  const points=modelPath(kind),a=points[0].x,b=points.at(-1).x,mid=(a+b)/2,scale=56/Math.abs(b-a),project=z=>[42+(z.x-mid)*scale,58-z.y*scale];
  drawing=`<path class="boundary" d="M4 58H80"/><path class="geo" d="${svgPath(points,project)}"/>`;
  const first=project(points[0]),last=project(points.at(-1));drawing+=endpoint(first[0],first[1])+endpoint(last[0],last[1]);
 }else{
  const points=modelPath(kind),project=z=>[42+32*z.x,40-32*z.y];
  drawing=`<circle cx="42" cy="40" r="32" class="boundary"/><path class="geo" d="${svgPath(points,project)}"/>`;
  const first=project(points[0]),last=project(points.at(-1));drawing+=endpoint(first[0],first[1])+endpoint(last[0],last[1]);
 }
 return `<figure class="model-figure"><svg viewBox="0 0 84 92" role="img" aria-label="${kind}">${drawing}<text x="42" y="88" text-anchor="middle">${label}</text></svg></figure>`;};
const tocEntries=[['getting-started','Getting started'],['models','Three hyperbolic models'],['tools-icons','Tool icons'],['tools-select','Tools: Select'],['tools-points','Tools: Points'],['tools-lines','Tools: Lines'],['tools-curves','Tools: Curves'],['tools-shapes','Tools: Shapes'],['tools-transform','Tools: Transform'],['tools-measure','Tools: Measure'],['tools-text','Tools: Text'],['tools-delete','Tools: Delete'],['editing','Selecting and editing'],['measurements','Measurements'],['latex','Text and LaTeX'],['export','Export'],['isometries','Isometries'],['parameters','Parameters'],['grids','Coordinate grids'],['gtriangles','HyperTrig'],['shortcuts','Keyboard shortcuts'],['limitations','Conventions and limits']];
const extraShortcuts=[
 ['Ctrl+N','New','New scene, if the unsaved-scene question is accepted.'],
 ['Ctrl+O','Open…','Restore a JSON scene, preserving exact values.'],
 ['Ctrl+S','Save','Download the JSON scene.'],
 ['Ctrl+P','Print / PDF','The browser print dialog.'],
 ['Ctrl+Shift+T','Export TikZ…','Open the remembered output, macro and width choices, then download or copy the figure.'],
 ['Ctrl+Shift+S','Export SVG','Download the drawing as a self-contained SVG.'],
 ['Ctrl+Z','Undo','One action, including construction dragging and deletions.'],
 ['Ctrl+Shift+Z / Ctrl+Y','Redo','Restore an action just undone.'],
 ['Ctrl+0','Fit view','Show the disk with the current view transform fitted.'],
 ['M','Cycle model','Disk → Klein → upper half-plane. One scene is stored once, not three times.'],
 ['Delete','Delete','Remove selected objects and their dependents.'],
 ['Enter / double-click','Finish','Finish the current polygon (first vertex also closes it).'],
 ['Escape','Cancel','Cancel a current construction or the text editor.'],
 ['Arrow keys','Menus / tabs','Move between menu entries, or between tabs.'],
 ['Shift+pointer','Multi-select','Add or remove objects from the current selection.'],
 ['Mouse wheel','Zoom','Zoom about the cursor; dragging blank space pans.'],
 ['?','Documentation','Open this page at the keyboard shortcuts section.']];
const globalRowsContent=extraShortcuts.map(([key,activity,desc])=>{const id=`shortcut-global-${key.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}`;return `<h3 id="${id}" class="shortcut" data-key="${esc(key)}" data-shortcut="${esc(key)}"><a href="#${id}"><kbd>${esc(key)}</kbd></a> <span>${esc(activity)}</span> <span class="hint">${esc(desc)}</span></h3>`;}).join('');
const rowsByTool=TOOLS.filter(t=>t[2]).map(([id,title,key])=>{const anchor=`shortcut-${key.toLowerCase().replace(/[^a-z0-9]+/g,'-')}-${id}`;return `<h3 id="${anchor}" data-shortcut="${esc(key)}" data-tool="${id}"><a href="#${anchor}"><kbd>${esc(key)}</kbd></a> <span>activate ${esc(title)}</span></h3>`;}).join('');
const docsSections=[
section('getting-started','Getting started',`<ol>
<li>Choose <strong>Point</strong> (${icon('point')}) and click in the disk. Place two or three points.</li>
<li>Choose <strong>Geodesic</strong> (${icon('geodesic')}), click the two points (a click on empty space creates a point there), and finish it.</li>
<li>Choose <strong>Polygon</strong> (${icon('polygon')}) to enclose the triangle; double-click or press Enter to finish it.</li>
<li>Choose <strong>Measure</strong> (${icon('measure')}). Click A then B for distance, or inside the polygon for its area, perimeter and angle sum.</li>
<li>Use <strong>Export → TikZ</strong> (or SVG). TikZ includes its own macros and needs only <code>\\usepackage{tikz,amsmath}</code>; compile with pdflatex.</li></ol>
<p>Every object can be dragged or edited later: construction is not a one-way snapshot.</p><p class="hint">Right-click objects for their style and label, and use the Objects tab to hide or remove them.</p>`),
section('models','Three hyperbolic models',`<div class="model-grid">${modelFigure('disk','Poincaré disk')}${modelFigure('klein','Klein')}${modelFigure('halfplane','Upper half-plane')}</div>
<ul><li><strong>Poincaré disk:</strong> geodesics are orthogonal circular arcs or diameters. Hyperbolic angles equal the Euclidean angle between their tangents in the drawing.</li>
<li><strong>Klein disk:</strong> geodesics are straight chords of the unit disk. The coordinate map is projective; angles are not preserved in this screen picture.</li>
<li><strong>Upper half-plane:</strong> geodesics are semicircles perpendicular to the real axis or vertical rays. Angles are preserved.</li></ul>
<p>Press <kbd>M</kbd> to cycle models. Objects are stored <strong>once</strong> as hyperbolic objects with defining points and symbolic quantities. Nothing needs reconstruction when you change the view: the same data are redrawn in the other model, then exported in that model.</p>
<p>The disk's boundary is the unit circle; the upper half-plane's real axis is ${math('\\operatorname{Im}z=0')}. Ideal points live on the boundary and cannot drag off it.</p>`),
section('tools-icons','Tool icons',`<p>The geometry icons are generated by <code>scripts/generate-icons.mjs</code> from the same HyperGeometry and GTRI constructions used by the app. They are enlarged here for inspection; in the toolbar they use the same 1.4/1 px strokes at 16–20 px. Regenerate with <code>node scripts/generate-icons.mjs</code>, and verify with <code>--check</code>.</p><div class="icon-sheet">${TOOLS.map(([id,title,key])=>`<div class="icon-card">${largeIcon(id)}<span>${esc(title)}${key?` <kbd>${esc(key)}</kbd>`:''}</span></div>`).join('')}</div>`),
...GROUPS.map(([group,ids])=>toolsGroup(group,ids)),
section('editing','Selecting and editing',`<h3 id="editing-inspector"><a href="#editing-inspector">Selection and styles</a></h3>
<p>When something is selected, the <strong>Selection</strong> tab shows its label, numeric defining formulas, style and overrides. It opens on a direct selection and reads “Nothing selected” otherwise.</p>
<p>Styles: <strong>main</strong> for ordinary objects (black in a new Paper scene), <strong>construction</strong> for auxiliary work (gray), <strong>accent</strong> for hypercycles and horocycles (blue), and <strong>measure</strong>/<strong>measurement</strong> for measured values and their annotation outlines and labels (red!70!black). The default Paper swatches, in order, are <code>black</code>, <code>red</code>, <code>blue</code>, <code>green!60!black</code>, <code>orange</code>, <code>violet</code>, <code>gray</code> and <code>white</code>, with their xcolor names as tooltips. Lecture and Colour retain their own palettes.</p>
<p>Presets: <strong>Paper</strong> for print, <strong>Lecture</strong> for prominence and <strong>Colour</strong> to distinguish roles while retaining paper-grey construction lines. Each preset is a full stylesheet, not just a palette.</p>
<p><strong>Overrides</strong> change colour, width, dashes, fill or point size on the selected objects without changing other objects. Beside the native colour picker, the text field accepts a six-digit hex code (with or without <code>#</code>) or an xcolor base name or simple mix, such as <code>blue</code>, <code>green!60!black</code>, <code>red!70!black</code> or <code>gray!50</code>. A name without a second colour mixes with white. Invalid input is reported without changing the object. The eight most recently used colours are stored per browser and appear as swatches; expressions and recent swatches preserve their xcolor spelling. Overrides survive a preset change; Reset removes an object's overrides. Saved stylesheets are never migrated to new colours: legacy scenes keep their stored palette and style colours, while clipped scenes with no explicit styles use the current defaults.</p>
<p>Right-click an object or the canvas for edits from style, override and preset to Label…, layers and deletion. Those menus apply to the selected group, not to unrelated objects.</p>
<h3 id="editing-layers"><a href="#editing-layers">Layers and Objects</a></h3>
<p>Layers control visibility and lock their contents against editing. The Objects tab lists objects by kind, lets you select or hide each, and is also the reliable way to delete an object and its dependents.</p>
<p>Undo/restoration is one operation per command (including drag edits). JSON save/load retains object IDs, visibility, layers, labels, measurement-label positions and overrides.</p>`),
section('isometries','Isometries',`<p>Isometries are named scene objects in the <strong>Isometries</strong> section of the Objects tab. Their references and exact expression parameters are saved in scene JSON, participate in undo/redo and update when defining points, geodesics or component isometries change. The inspector shows the definition, class, trace, geometric parameter, fixed point or axis, and real half-plane matrix.</p>
<h3 id="isometries-definitions"><a href="#isometries-definitions">Definitions</a></h3>
<ul><li><strong>Reflection:</strong> inversion in a geodesic.</li><li><strong>Rotation:</strong> about a point by an exact angle, in radians or with a degree suffix.</li><li><strong>Translation:</strong> signed hyperbolic length along an oriented geodesic.</li><li><strong>Glide reflection:</strong> translation along that axis composed with its reflection.</li><li><strong>Parabolic:</strong> fixes an ideal point. Its parameter $t$ uses the half-plane chart at that ideal point, with normal form $z \mapsto z+t$.</li><li><strong>Two-point map:</strong> sends $(A,B)$ to $(A',B')$, requiring $d(A,B)=d(A',B')$. The default is orientation-preserving; <strong>reflected</strong> selects the orientation-reversing map. A distance mismatch is an error, not an approximate construction.</li><li><strong>Composition and inverse:</strong> compose defined isometries in list order, $g_1\circ g_2\circ\cdots$, or invert one.</li><li><strong>Matrix:</strong> a real $2\times2$ matrix in $\operatorname{PSL}(2,\mathbb R)$ or $\operatorname{PGL}(2,\mathbb R)$ in the half-plane model. PGL uses the displayed matrix after conjugating $z$; entries are rescaled to unit determinant magnitude.</li></ul>
<h3 id="isometries-classification"><a href="#isometries-classification">Classification and parameters</a></h3>
<p>For an orientation-preserving half-plane matrix with determinant 1, write $T$ for its trace. The classes are elliptic for $|T|&lt;2$, parabolic for $|T|=2$, and hyperbolic for $|T|&gt;2$. A hyperbolic translation length is $2\operatorname{acosh}(|T|/2)$; an elliptic rotation angle is $2\arccos(|T|/2)$. Orientation-reversing maps are reflections exactly when their square is the identity; other orientation-reversing maps are glides. All three models use the same disk Möbius or anti-Möbius action, and SVG/TikZ, natural-size and cropped export retain the transformed figures.</p>
<h3 id="isometries-apply"><a href="#isometries-apply">Apply, link and detach</a></h3>
<p>Select objects and choose <strong>Apply isometry…</strong> in the right-click menu or Transform group (shortcut <kbd>I</kbd>). Choose an existing definition or save a named inline definition. <strong>Copy</strong>, the default, creates linked $g(X),g^2(X),\ldots,g^n(X)$ for $n\ge1$. It works for points, constrained constructions, polygons, groups, tilings, generalized-triangle parts, text, labels and measurements. Images follow their originals and isometry parameters, keep source styles and label names with primes, and measurements retain their values. <strong>Detach</strong> materializes selected images as independent geometry.</p>
<p><strong>Move</strong> applies $g^n$ once, replacing coordinates only for free points and unpinned text. Constrained objects are left untouched and reported. An inline application and its new definition form one undo step. Existing Reflect, Rotate and Translate tools and old scene images keep working with their original interpretation.</p>`),
section('parameters','Parameters',`<p>The <strong>Parameters</strong> section of Settings creates named numeric quantities such as <code>t</code>, <code>L</code> and <code>θ</code>. Each row stores its exact value expression, minimum, maximum, slider step, unit (length, angle or number), animation mode and speed. Add, rename, edit or delete rows as ordinary undoable scene edits; names and current values persist in scene JSON.</p>
<p>Numeric expressions elsewhere in the app can reference these parameters directly: for example <code>acosh(2)+t</code>, <code>2*θ</code> or <code>L/4</code>. Point coordinates, circle radii and distances, angles, isometry data, generalized-triangle data, tiling and coordinate-grid quantities, and measurement arc radii all use the same environment. During a slider drag, only objects depending on that parameter and their descendants are recomputed; unrelated resolutions stay cached. A native slider drag or a Play/Pause session is one undo step, not one history entry per animation frame or tick. Value fields accept exact expressions, including another parameter, with unknown names and cycles reported.</p>
<h3 id="parameters-animation"><a href="#parameters-animation">Animation and frame export</a></h3>
<p>Each parameter has a Play/Pause button. Animation advances at the chosen units per second between min and max in <strong>bounce</strong> mode (reverse at either endpoint) or <strong>loop</strong> mode (wrap to the other endpoint). Current geometry updates smoothly while the slider moves, and pausing creates one undo step. New scenes and scene loading stop animation.</p>
<p><strong>Export frames…</strong> samples the selected parameter evenly, including both endpoints. SVG mode downloads a ZIP containing exactly <em>N</em> standalone <code>frame-000.svg</code>, <code>frame-001.svg</code>, … images using the current view and export choices. TikZ mode downloads <em>N</em> picture files (<code>frame-000.tex</code>, …) and <code>beamer.tex</code>, a <code>\\foreach</code> wrapper that inputs one picture per beamer slide. ZIP writing and CRC32 computation run offline; no package or service is required. Export restores the parameter’s original value.</p>`),
section('measurements','Measurements',`<p>Automatic Measure takes the first thing it can measure from these selections:</p>
<table><tr><th>Selection</th><th>Measurement</th></tr>
<tr><td>Two points A, B</td><td>their hyperbolic distance ${math('d(A,B) = 2\\operatorname{artanh}\\left|\\frac{A-B}{1-\\overline A B}\\right|')}</td></tr>
<tr><td>A geodesic (twice)</td><td>its hyperbolic segment length</td></tr>
<tr><td>A polygon</td><td>area, perimeter and angle sum</td></tr>
<tr><td>A point and a geodesic</td><td>projection foot and perpendicular distance</td></tr>
<tr><td>Two geodesics</td><td>angle if they meet; common-perpendicular distance otherwise</td></tr></table>
<p>Each measurement is a row in <strong>Measurements</strong>, with its name, objects and live value; rows update during dragging. Selecting a row highlights those objects; Delete removes that measurement.</p>
<p>The <strong>show</strong> switch keeps annotations out of the figure by default. Values and extents appear as exact symbolic quantities where possible, or with the precision chosen under <strong>Readout decimals</strong>: 2 places by default, adjustable from 0 to 12. Thus ordinary readouts look like <code>85.92°</code>, <code>1.50</code> or <code>0.48π</code>, while exact values such as ${math('\\frac{\\pi}{3}')} and <code>60°</code> stay exact. Scene files retain their own setting; files without one load with 2. Annotation math in TikZ is a separate LaTeX path.</p>
<p><strong>Measurement label positions:</strong> drag any shown angle, length, area or distance value to move it. The offset is stored in disk-model units in the measurement's own frame: angle labels use the vertex and arc bisector, length and distance labels use the segment midpoint and direction, and area labels use the centroid. Moving or rotating the defining objects transports the label with its measurement. SVG and TikZ preserve that position in natural-size and computed-width output; undragged labels retain their default paper-fixed placement. Double-click the value, or use <strong>Reset label position</strong> in its right-click menu or the Selection inspector, to restore the default. A drag is one undo step. Custom positions persist in scene JSON and the browser's localStorage. Round-31 pixel offsets are ignored, and Round-32 absolute anchors are converted into the measurement frame on load. Older JSON without a custom position uses the default anchor. Natural-size, computed-width, cropped and uncropped exports all include the moved label in their bounds.</p>
<p><strong>Angle units</strong>, beside Readout decimals, applies to canvas and panel readouts, angle sums, and SVG/TikZ measurement labels. Choose <strong>Radians</strong> (the default), <strong>Degrees</strong> with ° (<code>85.92°</code>, exported as ${math('85.92^\\circ')}), or <strong>Multiples of π</strong> with a π suffix (<code>0.48π</code>, exported as ${math('0.48\\pi')}). Pi mode shows an exact small-denominator multiple such as ${math('\\frac{\\pi}{3},\\ \\frac{2\\pi}{5},\\ \\frac{\\pi}{2}')} when the denominator is at most 24; zero stays 0. The choice is stored in the scene and browser preferences. Rotation input accepts plain radians or a degree suffix such as <code>60deg</code> / <code>60°</code>. Angle arcs point toward the endpoints that define their geodesics; value labels sit outside the arc at its angular midpoint. Arcs default to a 6 mm radius on paper and use the matching size on screen. An angle measurement's <strong>Arc radius</strong> field in the Selection inspector accepts 2–30 mm and can edit several selected angles at once. The measurement style also has an <strong>Arc radius</strong> setting used when an angle has no individual value. Both are saved in scene JSON; older files use 6 mm. Natural-size and computed-width exports keep the chosen physical radius.</p>
<p>Distance between geodesics is zero with an explicit “no common perpendicular” report if they intersect or are asymptotic. For ultraparallel geodesics, send the first to ${math('(0,\\infty)')} in the upper half-plane. If the second then has endpoints ${math('0<a<b')}, its distance is the common-perpendicular length ${math('d=\\log\\frac{\\sqrt b+\\sqrt a}{\\sqrt b-\\sqrt a}=2\\operatorname{artanh}\\sqrt{\\frac ab}')}.</p>
<p>Area annotations shade the boundary sampled along the <em>geodesic</em> sides, not its straight chord, in every model.</p>`),
section('latex','Text and LaTeX',`<h3 id="latex-usage"><a href="#latex-usage">Text mode, math mode</a></h3>
<p>Write ordinary text and delimit inline formulas with <code>$...$</code>. Source: <code>the geodesic $&#92;gamma$ has length $&#92;log 2$</code></p>
<p>Rendered: the geodesic ${math('\\gamma')} has length ${math('\\log 2')}. Use the “display formula” checkbox when the entire object is one formula, without dollar delimiters. Blank text does not make an object.</p>
<p>Pin text to a point with an offset, or to a curve at a parameter and a signed normal offset. Moving the point (or dragging along the curve) carries the text with it. Alignment is left/center/right with matching anchors; sizes are small, normal (the default) and large.</p>
<p>KaTeX 0.16.25 is bundled, with its fonts, for offline rendering: relations, fractions, sub/superscripts, Greek letters, radicals, delimiters, stretchable brackets and main TeX text and math alphabets. It is not all of LaTeX: no arbitrary packages or custom macros. Unrenderable content stays as monospace source with a subtle <b>!</b>, never an error popup.</p>
<h3 id="latex-export"><a href="#latex-export">Exports keep the source</a></h3>
<p>On screen, labels and text are typeset with KaTeX. TikZ keeps text verbatim in a node with its alignment anchor, so your LaTeX installation does the real typesetting. SVG embeds the glyph runs and font data URLs, not a browser-dependent foreignObject.</p>`),
section('export','Export',`<h3 id="export-tikz"><a href="#export-tikz">TikZ for a paper</a></h3>
<p><strong>Export → TikZ…</strong> or <kbd>Ctrl+Shift+T</kbd> opens the export dialog, which remembers its last choices. Output is either a standalone document or just a tikzpicture suitable for <code>\\input{fig.tex}</code>; picture-only output has no document class or document environment. Enter downloads, Escape cancels.</p>
<p><strong>Inline macros</strong> are guarded by <code>\\ifdefined\\hypPoint</code>, so two picture files can be input into one paper without redefining anything. <strong>Separate hyperfig.sty</strong> downloads the proper package <code>\\ProvidesPackage{hyperfig}</code> alongside the figure; standalone package mode uses <code>\\usepackage{hyperfig}</code> and picture-only output carries a comment saying it is needed. Copy to clipboard uses the Clipboard API with a textarea fallback; in separate-package mode it copies only the picture, not the package, and says so.</p>
<p><strong>Natural</strong> keeps the usual scale. <strong>Width</strong> accepts any TeX length, such as <code>0.6\\textwidth</code> or <code>8cm</code>, and computes a TikZ scale that fits the picture while labels and line widths keep their natural size. Standalone width mode uses varwidth with no outer padding, so an 8cm PDF is 8cm wide. TeX width is enabled only in Width mode; Margin is enabled only when Draw boundary is off.</p>
<p><strong>Draw boundary</strong> is on by default and remembered. Turn it off to omit the disk/Klein circle or half-plane real axis and crop to the drawn objects, including label extents. TikZ uses a reset content bounding box with a default 2mm margin (any TeX length is accepted); SVG and Print/PDF use the rendered geometry and a pixel margin, with the SVG viewBox, width and height set to that crop. Objects reaching an ideal boundary retain that extent, while half-plane content is still cut at the current view rectangle first.</p>
<p>The semantic macros use named styles: main, construction, accent, measure and measurement. TikZ writes the exact xcolor expression when one was chosen, and otherwise uses an xcolor name only for an exact base-colour match: for example <code>draw=blue</code>, <code>fill=green!60!black</code> and <code>text=red!70!black</code>. Other hex colours keep their exact RGB definitions; no approximate name matching is used, and no xcolor add-on package is required. Object-specific colour overrides stay in the picture rather than in hyperfig.sty. SVG resolves every named colour to hex. Geometry and fills stay in one clip scope; every label and text node comes afterward, so labels still work in all modes.</p>
<h3 id="export-svg"><a href="#export-svg">SVG and JSON</a></h3>
<p>SVG writes the drawing and flattened typed text with inline font data. JSON is the complete editable scene: object types, coordinates, parameter formulas, colors, style names, fills, line dashes, layer options, text pins and measurement switches. Standalone exports and picture files input twice into a minimal article are compile-checked with pdflatex, including the 8cm option.</p>`),
section('grids','Coordinate grids',`<p>Coordinate-grid objects live in Shapes (<strong>Coordinate grid</strong>, shortcut <kbd>N</kbd>). Each is one construction-style object, linked to its defining point, geodesic or ideal point. Tool options accept exact spacing expressions such as <code>log(2)</code>, <code>pi/6</code> and <code>acosh(2)</code>; the Selection inspector edits spacing, starting angle, counts and the main-style axis/base option later. The grid follows its references, survives scene JSON and undo/redo, works in all three models, and can be transformed as an isometry image.</p>
<h3 id="grids-polar"><a href="#grids-polar">Polar grid</a></h3><p>Choose a centre $c$. Circles have hyperbolic radii $r,2r,\ldots,nr$, and $k$ geodesics through $c$ make equal angles $2\pi/k$; an optional starting angle rotates the fan. The circles are genuine hyperbolic circles even when their Euclidean centres differ from $c$.</p>
<h3 id="grids-fermi"><a href="#grids-fermi">Fermi grid around a geodesic</a></h3><p>Choose an axis and optionally a base point on it (the default is the foot from the disk centre). Hypercycles have signed offsets $\pm h,\pm2h,\ldots,\pm nh$. Perpendicular geodesics cross the axis at equally spaced points $js$, $-m\le j\le m$, measured along the axis. In the upper half-plane a hypercycle at offset $h$ is a Euclidean ray at angle $\theta$ with $\cosh h=1/\sin\theta$.</p>
<h3 id="grids-horocyclic"><a href="#grids-horocyclic">Horocyclic grid</a></h3><p>Choose an ideal point and optionally a point on the base horocycle (disk centre by default). Levels step by $h$ with $2n+1$ horocycles including the base, and $2m+1$ geodesics end at the ideal point. Cross-geodesics are equally spaced by hyperbolic distance $s$ measured along the base horocycle. At ideal $\infty$ the base is $y=y_0$, so level offsets $jh$ give $y=e^{jh}y_0$, and displacement $s$ along it means $x=js\,y_0$.</p>
<p>The app uses exact hyperbolic-circle, geodesic, hypercycle and horocycle geometry. Disk TikZ uses the corresponding exact circle macros; geodesics use exact arcs in disk and half-plane and straight chords in Klein. Other transformed curves follow the app's sampled conic/segment pipeline for Klein and half-plane SVG and TikZ exports, clipped to the model.</p>`),
section('gtriangles','Generalized triangles',`<p>The <strong>Generalized triangle</strong> tool in Shapes constructs figures from three geodesics using the shared GTRI engine. Choose III, IIU, ×IIU, IUU, ×IUU, UUU or ×UUU, enter the displayed data (angles, distances and side lengths) and press Solve. Vertex quantities are <strong>α, β, γ</strong> (angle, orthogeodesic distance, or zero at an ideal vertex); opposite sides are <strong>a, b, c</strong>. Thus side a is opposite α, b opposite β and c opposite γ, with cyclic order a, γ, b, α, c, β; the input fields remain grouped α β γ / a b c. The geodesics carrying those sides have the same names. Formulas accept the usual exact quantities, including acosh(2), log and π; angles accept degree suffixes. An <strong>ideal (0)</strong> pair is asymptotic and its zero counts as one of the three data.</p><p>Click the canvas to place the solved figure. The construction consists of ordinary individually selectable geodesics, finite and ideal points, side and perpendicular segments, a light-filled polygon, and shown length and angle measurements. It appears in disk, Klein and upper half-plane views; the normal SVG, TikZ, natural-width and cropped exporters apply. The controller and every part are saved in scene JSON and participate in undo/redo.</p><p>Select any part to open the <strong>Generalized triangle</strong> inspector. Edit the data and choose Solve / update, or choose among solutions when several exist. Styles and measurement-label positions survive updates. <strong>Identities used</strong> provides Copy LaTeX buttons. Drag the whole construction to translate it; Shift-drag rotates about its centre. Single vertices are fixed by the given data. Deleting the controller removes all its parts.</p><p>If only the other figure type exists, the message says so and offers Switch to ×…, with any necessary supplementary angle supplied. <a href="hypertrig.html">HyperTrig</a> uses the same canonical engine block as a standalone page; Open in HyperFig sends the current pattern and data through the URL hash and places the construction here. The plain HyperTrig workflow and its own state export remain available.</p>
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
<p><strong>Supplement convention:</strong> an angle and its supplement have the same sine but describe different signed configurations. The solver checks these branches and classifies plain versus crossed figures; at a crossing vertex its laws use the plain angle while the displayed interior angle is its supplement.</p>
<h3 id="gtriangles-identities"><a href="#gtriangles-identities">Identity laws</a></h3>
<p>The page uses unified laws, not separate formulas for each pattern. Writing ${math('v')} for a vertex quantity (one of α, β, γ), an ordinary angle has ${math('C=\\cos v')}, ${math('S=\\sin v')}, ${math('\\varepsilon=1')}; an ideal vertex has ${math('C=1')}, ${math('S=0')}, ${math('\\varepsilon=0')}; and an ultraparallel pair has ${math('C=\\cosh v')}, ${math('S=\\sinh v')}, ${math('\\varepsilon=-1')}. Except for the middle sign in a crossed hexagon, the defining table is used unchanged.</p>
<p>For a side between vertices of the same type, ${math('\\Phi(s)=\\operatorname{sgn}(s)\\cosh s')} and ${math('\\Psi(s)=\\sinh s')}; between an ordinary and an ultraparallel vertex, ${math('\\Phi(s)=\\sinh s')} and ${math('\\Psi(s)=\\cosh s')}. Sides incident to an ideal vertex are infinite and are omitted. The formulas below use side a and its opposite vertex α; cyclic substitutions give b/β and c/γ.</p>
<p><strong>L2 (second cosine law), three vertex data give a side:</strong> ${math('\\Phi(a)=\\frac{C_\\alpha+C_\\beta C_\\gamma}{S_\\beta S_\\gamma}')}. <strong>L1 (first cosine law), the sides give a vertex datum:</strong> ${math('C_\\alpha=\\frac{-\\varepsilon_\\alpha\\Phi(a)+\\Phi(b)\\Phi(c)}{\\Psi(b)\\Psi(c)}')}. <strong>Sine law:</strong> ${math('\\frac{S_\\alpha}{\\Psi(a)}=\\frac{S_\\beta}{\\Psi(b)}=\\frac{S_\\gamma}{\\Psi(c)}')}.</p>
<p>For an ordinary III triangle these reduce to the two hyperbolic cosine laws and the sine law: ${math('\\cosh a=\\cosh b\\cosh c-\\sinh b\\sinh c\\cos\\alpha')}, ${math('\\cos\\alpha=-\\cos\\beta\\cos\\gamma+\\sin\\beta\\sin\\gamma\\cosh a')}, and ${math('\\frac{\\sin\\alpha}{\\sinh a}=\\frac{\\sin\\beta}{\\sinh b}=\\frac{\\sin\\gamma}{\\sinh c}')}.</p>
<p><strong>Right-triangle laws:</strong> with hypotenuse ${math('c')}, Pythagoras is ${math('\\cosh c = \\cosh a \\cosh b')}; also ${math('\\sin A = \\frac{\\sinh a}{\\sinh c}')}, ${math('\\cos A = \\frac{\\tanh b}{\\tanh c}')}, and ${math('\\tan A = \\frac{\\tanh a}{\\sinh b}')}. The page displays the applicable Lambert, right-pentagon, ideal and signed-side variants only for configurations that support them, and checks every displayed identity against the explicit solution.</p>`),
section('shortcuts','Keyboard shortcuts',`<p>Each key is listed once. Tool letters are case-insensitive; modifier shortcuts follow the displayed menu items.</p>
<h3 id="shortcuts-tools"><a href="#shortcuts-tools">Tool keys</a></h3>${rowsByTool}
<h3 id="shortcuts-application"><a href="#shortcuts-application">Application and navigation</a></h3>${globalRowsContent}`),
section('limitations','Conventions and limits',`<h3 id="coordinates"><a href="#coordinates">Coordinates and precision</a></h3>
<p>Disk coordinates are centered at the origin with the y-axis pointing up. Distances, radii and angles are hyperbolic, rather than disk-plane distances or circular Euclidean angles. Radians are the default angle unit; degrees and multiples of π are available for readouts. Exact radius and distance syntax includes <code>log(2)</code>, <code>pi/3</code> and <code>3/4</code>; symbolic forms persist through JSON and TikZ.</p>
<p>Values of ${math('"log 2"')} remain symbolic for exact editing and export; doubles approximate only the drawing. The exact display library keeps simple logarithms, rational multiples of ${math('\\pi')} and small rationals, not arbitrary simplification.</p>
<h3 id="not-supported"><a href="#not-supported">What is not supported yet</a></h3>
<ul><li>Drawing and exports use double-precision coordinates and sampled geodesic segments, not interval arithmetic. Very large or strongly boundary-hugging figures can lose detail; tessellations are also limited by their stated layer-count caps.</li>
<li>Stored exact quantities support numbers, rational arithmetic, common hyperbolic functions, logarithms and multiples of π. The app is not a general computer-algebra simplifier.</li>
<li>LaTeX on canvas is limited to the KaTeX-supported commands and text pinning offered here. Arbitrary packages and custom macros are not interpreted, although exported TikZ may use packages available in your document.</li>
<li>Measurements cover the combinations listed above. Unsupported or degenerate selections, intersecting or asymptotic geodesic pairs, and non-realizable generalized triangles are reported rather than assigned a fictitious finite value.</li></ul>`),
];
const toc=tocEntries.map(([id,title])=>`<a href="#${id}">${esc(title)}</a>`).join('\n');
const mainStyle=`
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
main{padding:20px 30px;max-width:925px}.doc-section{margin-bottom:26px;border-bottom:1px solid var(--line);padding-bottom:12px}.hint{color:var(--muted);font-size:12px}.tool{margin-bottom:14px}h2,h3{scroll-margin-top:20px}.tool h3{margin-bottom:5px}.tool h3 a{display:flex;gap:9px;align-items:center}.tool-icon{width:18px;height:18px;flex:none;background:var(--button);border:1px solid var(--line);border-radius:3px;color:var(--ink)}.tool-icon .st{stroke:currentColor;fill:none;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}.tool-icon .sf{fill:currentColor;stroke:none}.tool-icon .thin{stroke-width:1;opacity:.7}.icon-sheet{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}.icon-card{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:5px;padding:7px;background:var(--canvas)}.large-icon{width:48px;height:48px}
footer pre{white-space:pre-wrap;font:11px/1.4 ui-monospace,monospace}
.geo{fill:none;stroke:var(--style-accent);stroke-width:1.5}.boundary{fill:none;stroke:var(--muted);stroke-width:1}.model-grid{display:flex;gap:9px;flex-wrap:wrap}.model-figure{margin:0;width:135px;max-width:33%}.model-figure svg{display:block;width:100%;background:var(--canvas);border:1px solid var(--line);border-radius:4px}.model-figure text{fill:var(--muted);font-size:9px}
#empty{border:1px dashed var(--line);padding:14px;border-radius:6px;color:var(--muted);margin-bottom:20px}[hidden]{display:none!important}
@media(max-width:760px){.layout{display:block}.toc{position:relative;height:auto;border-right:0;border-bottom:1px solid var(--line)}.toc header{top:-16px}.toc nav{grid-template-columns:repeat(2,minmax(0,1fr))}main{padding:17px}}
`;
const script=`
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
const lic=fs.readFileSync(path.join(katexPackage,'..','LICENSE'),'utf8');
const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HyperFig documentation</title>\n<style id="katex-style">'+katexCss+'</style><style>'+mainStyle+'</style></head><body>' +
`<div class="layout"><aside class="toc"><header><a href="index.html" class="brand">← HyperFig</a><h1 id="documentation"><a href="#documentation">Documentation</a></h1><label for="docSearch">Search</label><input id="docSearch" type="search" placeholder="filter tools and pages" autocomplete="off" /></header><nav>${toc}</nav></aside><main>
<p>This page is the offline reference for constructing, measuring, styling and exporting figures in HyperFig.</p>
<div id="empty" hidden>No matching section or tool.</div>
${docsSections.join('\n')}
<footer class="hint">Built from the current app. Coordinate figures are small inline SVGs, not screenshots.<details><summary>KaTeX licence (MIT)</summary><pre>${esc(lic)}</pre></details></footer>
</main></div><script>${script}</script></body></html>`;
fs.writeFileSync(outPath,html, 'utf8');
console.log(JSON.stringify({output:outPath,bytes:Buffer.byteLength(html),tools:TOOLS.length,shortcuts:TOOLS.filter(x=>x[2]).length,fonts:(katexCss.match(/data:font\/woff2/g)||[]).length}));
