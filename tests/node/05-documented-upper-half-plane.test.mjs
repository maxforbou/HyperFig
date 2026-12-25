import { C, H, PREAMBLE, assert, close, context, extract, fs, geo, html, path, root, spawnSync, test, testDirectory, testFile, vm } from '../lib/harness.mjs';

test('documented upper-half-plane formula matches 20 random ultraparallel distances', () => {
  for (let n = 0; n < 20; n++) {
    const t = 0.173 + n * 0.371,
      a = t + 0.13 + (n % 4) * 0.11,
      b = t + Math.PI - 0.12 - (n % 3) * 0.13;
    const at = (x) => C(Math.cos(x), Math.sin(x)),
      g = H.geodesicFromEndpoints(at(t), at(t + Math.PI)),
      h = H.geodesicFromEndpoints(at(a), at(b)),
      cp = H.commonPerpendicular(g, h);
    assert(cp.kind === 'ultraparallel', 'test pair is not ultraparallel: ' + cp.kind);
    const f = H.canonical(g),
      xs = h.endpoints.map((z) => H.uhp(f.phi(z)).x).sort((x, y) => x - y);
    if (xs[0] < 0) {
      xs[0] = -xs[0];
      xs[1] = -xs[1];
      xs.sort((x, y) => x - y);
    }
    const [u, v] = xs;
    assert(u > 0 && v > u, 'canonical endpoints are not 0<a<b: ' + xs);
    const documented = Math.log((Math.sqrt(v) + Math.sqrt(u)) / (Math.sqrt(v) - Math.sqrt(u)));
    close(documented, cp.distance, 1e-9, 'upper-half-plane log formula');
    close(2 * Math.atanh(Math.sqrt(u / v)), cp.distance, 1e-9, 'artanh form');
  }
});

test('hypercycle at ln(2): both branches have constant point-to-geodesic distance', () => {
  const g = geo([-1, 0], [1, 0]),
    hc = H.hypercycle(g, Math.log(2)),
    branches = H.sampleHypercycle(hc, 30);
  assert(branches.length === 2);
  for (const b of branches)
    for (const p of b.slice(1, -1)) close(H.pointToGeodesic(p, g).distance, Math.log(2), 1e-8);
});

test('horocycle is tangent to the boundary at chosen ideal point', () => {
  const xi = C(Math.cos(0.7), Math.sin(0.7)),
    p = C(0.2, 0.3),
    h = H.horocycle(xi, p);
  close(H.abs(h.center) + h.radius, 1, 1e-10);
  close(H.abs(H.sub(xi, h.center)), h.radius, 1e-10);
  close(H.dot(H.unit(h.center), xi), 1, 1e-10);
});

test('ln(2) and log(2) share natural value with symbolic output, pretty-prints, evaluates and exports exactly', () => {
  const e = H.parseExpr('ln(2)');
  assert(e.k === 'fn');
  assert(H.pretty(e) === 'log 2');
  close(H.evalExpr(e), Math.log(2), 1e-14);
  close(H.evalExpr(H.parseExpr('log(2)')), Math.log(2), 1e-14);
  assert(H.latex(e).includes('\\log(2)'), H.latex(e));
  const round = JSON.parse(JSON.stringify(e));
  assert(JSON.stringify(round) === JSON.stringify(e));
  assert(H.pretty(round) === 'log 2');
  assert(
    context
      .tikzDocument([{ kind: 'circle', center: C(), radiusTex: H.latex(e), comment: 'log circle' }])
      .includes('\\log(2)')
  );
});

test('rationals use exact BigInt arithmetic and grammar evaluates', () => {
  const e = H.parseExpr('3/4+1/4');
  assert(e.k === 'rat' && e.n === '1' && e.d === '1');
  close(H.evalExpr(H.parseExpr('sqrt(4)+log(8,2)+sinh(0)^2')), 5);
  close(H.evalExpr(H.parseExpr('atanh(1/2)')), Math.atanh(0.5));
  assert(H.pretty(H.parseExpr('e')).trim() === 'e');
});

test('JSON scene save/load reproduces objects and symbolic quantities exactly', () => {
  const scene = {
    version: 1,
    name: 'round trip',
    nextId: 3,
    objects: [
      {
        id: 'o1',
        type: 'point',
        label: '$A_1$',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
        parents: [],
        x: H.parseExpr('1/4'),
        y: H.parseExpr('sqrt(1/16)'),
      },
      {
        id: 'o2',
        type: 'circle',
        label: 'c',
        visible: true,
        layer: 'Layer 1',
        style: 'accent',
        parents: ['o1'],
        mode: 'radius',
        radius: H.parseExpr('ln(2)'),
      },
    ],
    layers: [{ name: 'Layer 1', visible: true, locked: false }],
    styles: { main: { color: '#000', width: 1, dash: '' } },
    view: { model: 'disk', cx: 0, cy: 0, scale: 300 },
  };
  const loaded = JSON.parse(JSON.stringify(scene));
  assert(JSON.stringify(loaded) === JSON.stringify(scene));
  assert(H.pretty(loaded.objects[1].radius) === 'log 2');
});

export let tex = '';

test('TikZ export contains preamble and all semantic object macros', () => {
  const g = geo([-0.8, -0.2], [0.4, 0.8]),
    hc = H.hypercycle(g, Math.log(2)),
    hor = H.horocycle(C(1, 0), C(0.2, 0.2)),
    items = [
      { kind: 'point', point: C(), comment: 'origin' },
      { kind: 'geodesic', geo: g, comment: 'geodesic' },
      {
        kind: 'circle',
        center: C(0.1, 0.1),
        radiusTex: '\\log(2)',
        radiusPGF: 'log(2)',
        measureTex: 'radius = \\log(2)',
        comment: 'circle',
      },
      { kind: 'polygon', points: [C(), C(0.3, 0), C(0.1, 0.3)], comment: 'polygon' },
      { kind: 'hypercycle', circles: hc.branches, comment: 'hypercycle' },
      { kind: 'horocycle', xi: hor.xi, point: C(0.2, 0.2), comment: 'horocycle' },
      { kind: 'path', points: [C(), C(0.1, 0.1), C(0.2, 0.2)], comment: 'arc' },
      { kind: 'label', point: C(), text: '$A_1$', comment: 'label' },
    ];
  tex = context.tikzDocument(items);
  for (const macro of [
    'hypPoint',
    'hypCircle',
    'hypPolygon',
    'hypHypercycle',
    'hypHorocycle',
    'hypArc',
    'hypLabel',
  ])
    assert(tex.includes('\\newcommand{\\' + macro + '}'), macro);
  assert(
    tex.includes('\\newcommand{\\hypGeodesic}') || tex.includes('\\newcommand{\\hypGeodesicIdeal}'),
    'geodesic macro'
  );
  for (const p of tex.matchAll(/-?\d+\.\d+/g)) assert(p[0].split('.')[1].length <= 4, p[0]);
  fs.mkdirSync(testDirectory(), { recursive: true });
  fs.writeFileSync(testFile('hyperfig-export.tex'), tex);
});

test('Round 106 named coordinates are shared and emitted with semantic macros', () => {
  const ref = (id, label, x, y) => ({ id, label, point: C(x, y) }),
    a = ref('o1', 'A', 0.1, 0.1),
    b = ref('o2', '$P_2$', 0.3, 0.2),
    geo = geoSegmentForRound106(a.point, b.point),
    definition = { kind: 'geodesic', points: [a, b], extend: true },
    items = [
      {
        id: a.id,
        kind: 'point',
        point: a.point,
        definition: { kind: 'point', points: [a], atPoint: true },
        styleName: 'main',
      },
      {
        id: b.id,
        kind: 'point',
        point: b.point,
        definition: { kind: 'point', points: [b], atPoint: true },
        styleName: 'main',
      },
      { id: 'o3', kind: 'geodesic', geo, definition, styleName: 'main' },
      {
        id: 'o4',
        kind: 'circle',
        center: a.point,
        radiusPGF: '0.56770551',
        radiusTex: '0.56770551',
      },
      {
        id: 'o5',
        kind: 'segment',
        geo,
        definition: { ...definition, kind: 'segment' },
        styleName: 'main',
      },
      { id: 'o6', kind: 'ray', geo, definition: { ...definition, kind: 'ray' }, styleName: 'main' },
      {
        id: 'o1-label',
        kind: 'label',
        point: a.point,
        text: '$A$',
        ...context.tikzLabelPlacement({ angle: 0, dist: 8 }),
      },
    ],
    tex = context.tikzDocument(items);
  function geoSegmentForRound106(a, b) {
    return H.geodesicFromPoints(a, b);
  }
  for (const line of [
    '\\coordinate (A) at (0.1,0.1);',
    '\\coordinate (P2) at (0.3,0.2);',
    '\\hypPoint[main]{A}',
    '\\hypPoint[main]{P2}',
    '\\hypGeodesic[main]{A}{P2}',
    '\\hypSegment[main]{A}{P2}',
    '\\hypRay[main]{A}{P2}',
    '\\hypCircle{A}{0.5677}',
  ])
    assert(tex.includes(line), line + '\n' + tex);
  assert(tex.split('\\coordinate (A)').length === 2, 'a shared centre is declared once');
  assert(
    tex.includes('\\hypLabelDAt{A}{') && tex.includes('{0}{1.5pt}'),
    'the point label is named and uses paper units'
  );
  assert(!/%\s+\/>/.test(tex) && !tex.includes('/ o1 /'), 'no empty label slots in comments');
  const unused = context.tikzDocument([
    { kind: 'circle', center: C(), radiusTex: '0.5', radiusPGF: '0.5' },
  ]);
  assert(!unused.includes('\\hypGeodesic['), 'unused geodesic macro is omitted');
  assert(!unused.includes('hypHypercycleStyle'), 'unused style key is omitted');
  assert(
    !unused.includes('amsmath') && !unused.includes('amssymb'),
    'plain geometry needs no AMS packages'
  );
  assert((unused.match(/HyperFig semantic Poincare-disk macros/g) || []).length === 1);
  const ams = context.tikzDocument([
    {
      kind: 'text',
      point: C(),
      text: 'values $\\mathbb{R}$ and $\\operatorname{d}(A,B)$',
      math: true,
      textAlign: 'left',
      fs: 'normal',
    },
  ]);
  assert(
    ams.includes('\\usepackage{amsmath}') && ams.includes('\\usepackage{amssymb}'),
    'label packages are detected'
  );
});

test('Round 106 readable paths stay within four decimals and one operation per line', () => {
  const tile = {
      id: 'o12-triangle-0',
      kind: 'tilePolygon',
      comment: 'tile 3 of {7,3} tessellation (o12)',
      filled: true,
      fillColor: 'black',
      fillOpacity: 0.16,
      sides: [
        { a: C(0.266077, 0), b: C(0, 0), radius: 1.746114, start: -Math.PI, delta: -Math.PI / 42 },
        { kind: 'tileLine', a: C(0, 0), b: C(0.266077, 0) },
      ],
    },
    tex = context.tikzDocument([tile]),
    lines = tex.split('\n');
  // Coordinates only: comment lines carry the application version (e.g. HyperFig 1.1.0).
  const code = lines.filter((line) => !line.trimStart().startsWith('%')).join('\n');
  for (const number of code.matchAll(/-?\d+\.\d+/g))
    assert(number[0].split('.')[1].length <= 4 && !/\.\d*0$/.test(number[0]), number[0]);
  for (const line of lines) assert(line.length <= 100, line.length + ': ' + line);
  const fill = lines.findIndex((l) => l.trim().startsWith('\\fill['));
  assert(/^ {4}\\fill\[black,fill opacity=0.16\] \(0.2661,0\)$/.test(lines[fill]), lines[fill]);
  assert(/^ {6}arc\[/.test(lines[fill + 1]), lines[fill + 1]);
  assert(/^ {6}-- \(0\.2661,0\)$/.test(lines[fill + 2]), lines[fill + 2]);
  assert(/^ {6}-- cycle;$/.test(lines[fill + 3]), lines[fill + 3]);
  assert(tex.includes('% tile 3 of {7,3} tessellation (o12)'), 'the owner comment stays intact');
  const presets = ['paper', 'lecture', 'plain', 'colour'];
  for (const preset of presets) {
    const doc = PREAMBLE(preset);
    for (const line of doc.split('\n')) assert(line.length <= 100, preset + ': ' + line);
  }
});

test('Round 106 resolved clipped curves close their scope', () => {
  const a = { id: 'a', label: 'A', point: C(-0.4, 0.2) },
    b = { id: 'b', label: 'B', point: C(0.35, -0.25) },
    tex = context.tikzDocument([
      {
        id: 'clipped',
        kind: 'ray',
        geo: geo([-0.4, 0.2], [0.35, -0.25]),
        definition: { kind: 'ray', points: [a, b], extend: true },
        clipPoints: [C(-0.7, -0.7), C(0.7, -0.7), C(0, 0.8)],
        styleName: 'main',
      },
    ]);
  assert(
    (tex.match(/\\begin\{scope\}/g) || []).length === (tex.match(/\\end\{scope\}/g) || []).length,
    'a resolved path must not skip its clipping scope close'
  );
  assert(tex.lastIndexOf('arc[radius=') < tex.lastIndexOf('\\end{scope}'));
});

test('default point naming is A..Z, then A_1.. and skips names already in use', () => {
  const seq = context.pointLabelNameSequence(29, []);
  if (seq.join(',') !== 'A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,A_1,B_1,C_1')
    throw Error('sequence: ' + seq.join(','));
  const skipped = context.pointLabelNameSequence(4, ['A', 'B_1', 'D']);
  if (skipped.join(',') !== 'B,C,E,F') throw Error('skip rule: ' + skipped.join(','));
  if (context.pointLabelNameSequence(1, ['$A$', '$A_{1}$', '$B$'])[0] !== 'C')
    throw Error('subscripted/dollar labels not recognised as in use');
});

test('labels have an offset direction and anchor in TikZ (no bare overlapping node)', () => {
  const p = context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }, 'disk'); // up-right
  // Offsets are screen pixels; TikZ takes a physical length (1 px at 100% zoom = 0.75 pt, less the anchor radius).
  if (p.anchor !== 'south west' || p.direction !== '45' || p.shift !== '6pt')
    throw Error('placement ' + JSON.stringify(p));
  const up = context.tikzLabelPlacement({ angle: -Math.PI / 2, dist: 10 }, 'disk'); // above
  if (up.anchor !== 'south')
    throw Error('label above a point should anchor south: ' + JSON.stringify(up));
  const custom = context.tikzLabelPlacement({ angle: Math.PI / 6, dist: 9 }, 'disk'); // screen down-right -> label above-right
  if (custom.anchor !== 'north west' || custom.direction !== '-30' || custom.shift !== '2.25pt')
    throw Error('stored direction: ' + JSON.stringify(custom));
  if (!/pt$/.test(p.shift) || /,/.test(p.shift))
    throw Error('label shift must be a single TikZ length: ' + p.shift);
  const doc = context.tikzDocument([
    { id: 'o1', kind: 'point', point: C(0, 0) },
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A_1$',
      ...context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }, 'disk'),
    },
  ]);
  if (!doc.includes('\\hypLabelDAt{p1}{south west}{$A_1$}{45}{6pt}'))
    throw Error('offset label macro missing:' + doc.slice(doc.indexOf('o1-label')).slice(0, 250));
  if (doc.includes(' at (0,0) {$A_1$}')) throw Error('label emitted without offset');
  if (!doc.includes('\\hypLabelDAt') || !doc.includes('anchor=#3'))
    throw Error('label macro lacks an anchor key');
  const plain = context.tikzDocument([
    { id: 'o1-label', kind: 'label', point: C(0, 0), text: '$A_1$', anchor: 'west' },
  ]);
  if (!plain.includes('\\hypLabelAAt{p1}{west}{$A_1$}'))
    throw Error('anchored label macro missing');
});

test('subscript label A_1 survives JSON with its offset and exports as $A_1$', () => {
  const o = {
    id: 'o1',
    type: 'point',
    label: 'A_1',
    labelOffset: { angle: -Math.PI / 4, dist: 14 },
  };
  const back = JSON.parse(JSON.stringify(o));
  assert(
    back.label === 'A_1' &&
      back.labelOffset.angle === o.labelOffset.angle &&
      back.labelOffset.dist === 14
  );
  const doc = context.tikzDocument([
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A_1$',
      ...context.tikzLabelPlacement(o.labelOffset),
    },
  ]);
  if (!doc.includes('{$A_1$}')) throw Error('label text not exported as a formula');
});

test('non-point objects carry an empty default label and no label in TikZ', () => {
  const ui = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const src = ui.slice(ui.indexOf('function newObject('), ui.indexOf('function addObject('));
  const m = /label\s*=\s*type\s*===\s*'point'\s*\?([\s\S]+?):\s*(''|"[^"]*")/.exec(src);
  assert(m, 'newObject label rule not found');
  assert(m[2] === "''", 'non-point default label is ' + m[2]);
  assert(m[1].includes('pointLabelNameSequence'), 'point default must use the naming sequence');
  const ctx = {
    state: { nextId: 1, activeLayer: 'L', objects: [] },
    pointLabelNameSequence: () => ['A'],
    isPlaceholderLabel: () => false,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\nglobalThis.make=function(t){return newObject(t)};', ctx);
  for (const type of [
    'geodesic',
    'circle',
    'hypercycle',
    'horocycle',
    'polygon',
    'measure',
    'arc',
    'commonPerp',
    'tessellation',
    'fundamental',
    'image',
  ]) {
    const o = ctx.make(type);
    if (o.label !== '') throw Error(type + ' got label ' + JSON.stringify(o.label));
  }
  if (ctx.make('point').label !== 'A') throw Error('point label');
  const doc = context.tikzDocument([
    { id: 'g1', kind: 'geodesic', geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0)) },
    { id: 'c1', kind: 'circle', center: C(0.1, 0.1), radiusTex: '1', radiusPGF: '1' },
    { id: 'o1', kind: 'point', point: C(0, 0) },
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A$',
      ...context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }),
    },
  ]);
  const body = doc
    .slice(doc.indexOf('begin{tikzpicture}'))
    .split('\n')
    .filter((l) => /^\s*\\hypLabel/.test(l));
  if (body.length !== 1 || !body[0].includes('{$A$}'))
    throw Error('TikZ label calls: ' + JSON.stringify(body));
});

test('numeric nodes evaluate, print and export as decimals; typed rationals stay exact', () => {
  const n = H.Num(0.5677055116034047);
  assert(H.isNumericExpr(n) && n.k === 'num', 'numeric node kind');
  close(H.evalExpr(n), 0.5677055116034047, 1e-16);
  assert(H.pretty(n) === '0.5677055116034047', 'pretty ' + H.pretty(n));
  assert(/^0\.567705512$/.test(H.latex(n)), 'latex ' + H.latex(n));
  assert(context.pgfExpression(n) === '0.5677055116034047', 'pgf ' + context.pgfExpression(n));
  const back = JSON.parse(JSON.stringify(n));
  assert(back.k === 'num' && back.v === n.v, 'JSON round trip');
  const q = H.parseExpr('3/4');
  assert(q.k === 'rat' && q.n === '3' && q.d === '4', 'typed 3/4 must stay a rational');
  assert(H.latex(q) === '\\frac{3}{4}', 'typed latex ' + H.latex(q));
  assert(H.pretty(H.parseExpr('ln(2)')) === 'log 2', 'typed symbolic value changed');
  const doc = context.tikzDocument([
    { kind: 'circle', center: C(), radiusTex: H.latex(n), radiusPGF: context.pgfExpression(n) },
    {
      kind: 'circle',
      center: C(0.1, 0),
      radiusTex: H.latex(q),
      radiusPGF: context.pgfExpression(q),
    },
  ]);
  if (!doc.includes('{0.5677}')) throw Error('decimal circle missing');
  if (!doc.includes('{(3/4)}')) throw Error('exact circle missing');
  if (/\\d{12,}\/\\d{12,}/.test(doc)) throw Error('huge rational leaked into TikZ');
});

test('the tool hint has a single home in the options strip', () => {
  if (/id="hint"/.test(html)) throw Error('floating hint element still present');
  if (/\$\('hint'\)/.test(html)) throw Error('floating hint still updated');
  if (!/toolInstruction\(nextToolInstruction\(\)\)/.test(html))
    throw Error('shared top-line tool hint not wired');
  if (!/id="toolInstruction"/.test(html)) throw Error('shared tool prompt is missing');
});

test('tool options sit in a context strip; Selection is the first tab; panel ids stay stable', () => {
  const ids = [
    'quantity',
    'circleMode',
    'measureMode',
    'inspector',
    'layers',
    'styles',
    'objectList',
    'snapToggle',
    'angleSnap',
    'decimals',
    'styleSelect',
    'styleColor',
    'styleWidth',
    'styleDash',
    'addLayer',
  ];
  for (const id of ids) if (!html.includes(id)) throw Error('missing control #' + id);
  if (!/id="toolStrip"/.test(html)) throw Error('the thin context strip is missing');
  const strip = html.indexOf('id="toolStrip"'),
    canvas = html.indexOf('id="canvasWrap"');
  if (strip < 0 || strip > canvas) throw Error('the tool options strip must sit above the canvas');
  for (const t of ['selection', 'layers', 'styles', 'isometries', 'objects', 'settings'])
    if (!html.includes(`id="tab-${t}"`)) throw Error('missing tab ' + t);
  const first = /data-tab="([a-z]+)"/.exec(html.slice(html.indexOf('class="tabstrip"')));
  if (first[1] !== 'selection') throw Error('Selection must be the first tab');
  if (!/id="panel-selection"[\s\S]*id="inspector"/.test(html))
    throw Error('the inspector must be inside the Selection tab');
  if (!/role="tablist"/.test(html)) throw Error('tab strip lacks role=tablist');
  if (!/function showTab\(/.test(html) || !/ArrowRight/.test(html))
    throw Error('keyboard tab navigation missing');
  if (!/function updateToolOptions\(/.test(html))
    throw Error('the strip does not follow the active tool');
});

test('top bar has File/Edit/Export menus, model switch, icon actions and a scene bar', () => {
  for (const id of [
    'menuBtn-file',
    'menuBtn-edit',
    'menuBtn-export',
    'menuList-file',
    'menuList-edit',
    'menuList-export',
    'newBtn',
    'openBtn',
    'saveBtn',
    'copyBtn',
    'cutBtn',
    'pasteBtn',
    'duplicateBtn',
    'groupBtn',
    'ungroupBtn',
    'tikzBtn',
    'svgBtn',
    'pdfBtn',
    'modelDisk',
    'modelHalf',
    'undoBtn',
    'redoBtn',
    'fitBtn',
    'themeBtn',
    'sceneName',
    'dirtyDot',
  ])
    if (!html.includes(id)) throw Error('missing control #' + id);
  if (
    !/aria-haspopup="menu"/.test(html) ||
    !/role="menu"/.test(html) ||
    !/role="menuitem"/.test(html)
  )
    throw Error('menu ARIA missing');
  for (const k of ['Alt+N', 'Ctrl+O', 'Ctrl+S', 'Ctrl+P'])
    if (!html.includes('>' + k + '<')) throw Error('shortcut not shown: ' + k);
  if (!/aria-pressed="true"[^>]*title="Poincaré disk/.test(html))
    throw Error('model switch initial state');
  if (!/function sceneFileName\(/.test(html) || !/dirtyDot/.test(html))
    throw Error('scene name/dirty marker wiring');
  if (!html.includes('Zoom to fit') || !html.includes('Ctrl+0'))
    throw Error('View zoom tooltip and Ctrl+0 are missing');
  const ui = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const snapshotStart = ui.indexOf('function snapshot()');
  const snap = ui.slice(snapshotStart, ui.indexOf('function finishNudgeBurst', snapshotStart));
  if (snapshotStart < 0 || !/dirty\s*:/.test(snap))
    throw Error('undo snapshot must discard the dirty flag');
});

test('tool shortcuts are unique and reserved global keys stay global', () => {
  const tools = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};this.TOOLS=TOOLS;`
  );
  const keyed = tools.filter((t) => t[2]),
    keys = keyed.map((t) => t[2].toLowerCase());
  assert(new Set(keys).size === keys.length, 'two TOOLS entries share a key');
  for (const key of keys)
    assert(
      !['m', '?', 'delete', 'enter', 'escape'].includes(key),
      'tool key is globally reserved: ' + key
    );
  const byId = Object.fromEntries(tools.map((t) => [t[0], t]));
  assert(
    byId.measure[2] === 'R' && byId.text[2] === 'T' && !byId.tiling[2],
    'R=Measure, T=Text, tilings unassigned'
  );
  assert(
    /\btext:\s*'Click anywhere to place text; \$\.\.\.\$ for formulas; Enter to finish\.'/.test(
      html
    ),
    'real Text status hint'
  );
});

test('no two tool icons have identical SVG markup, and every tool has a tooltip phrase', () => {
  const meta = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};const ICONS=${extract('const ICONS = ', 'const TOOL_GROUPS = ')};const HINTS=${extract('const HINTS = ', 'function clonePreset')};this.meta={TOOLS,ICONS,HINTS};`
  );
  const seen = new Map();
  for (const [id, title] of meta.TOOLS) {
    const markup = meta.ICONS[id];
    assert(typeof markup === 'string' && markup.trim().length > 0, `missing icon for ${id}`);
    if (id !== 'tiling')
      assert(!seen.has(markup), `${id} and ${seen.get(markup)} have identical SVG markup`);
    seen.set(markup, id);
    assert(
      typeof meta.HINTS[id] === 'string' && meta.HINTS[id].trim().length > 0,
      `missing tooltip phrase for ${title}`
    );
  }
  const byId = Object.fromEntries(meta.TOOLS.map((t) => [t[0], t[2]]));
  assert(
    byId.bisector === 'B' &&
      byId.perpendicular === 'E' &&
      byId.reflect === 'F' &&
      byId.translate === 'S',
    'new mnemonic shortcuts'
  );
});

test('generated hyperbolic icons reproduce the committed SVG and documentation sheet', () => {
  const run = spawnSync(process.execPath, ['scripts/generate-icons.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(run.status === 0, run.stderr || run.stdout);
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    meta = vm.runInNewContext(
      `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};const ICONS=${extract('const ICONS = ', 'const TOOL_GROUPS = ')};this.meta={TOOLS,ICONS};`
    );
  const sheet = docs.split('id="tools-icons"')[1].split('</section>')[0],
    cards = [...sheet.matchAll(/<div class="icon-card">([\s\S]*?)<\/div>/g)];
  assert(cards.length === meta.TOOLS.length, 'every tool has a large icon-sheet entry');
  for (const [index, [id, title]] of meta.TOOLS.entries()) {
    const source = meta.ICONS[id],
      bodies = [
        ...cards[index][1].matchAll(
          /<svg class="tool-icon(?: large-icon)?"[^>]*>([\s\S]*?)<\/svg>/g
        ),
      ].map((m) => m[1]);
    assert(typeof source === 'string' && source.trim(), `icon-sheet source is nonempty for ${id}`);
    assert(
      bodies.length === 2 && bodies.every((body) => body === source),
      `${title} icon-sheet markup differs from ICONS.${id}`
    );
  }
  assert(
    docs.includes('id="tools-icons"') && docs.includes('scripts/generate-icons.mjs'),
    'icon sheet and its generator are documented'
  );
});

test('Klein maps round-trip and put ideal points on the circle', () => {
  let worst = 0;
  for (let i = 0; i < 500; i++) {
    const r = 0.998 * Math.sqrt(i / 500),
      a = 2.399 * i;
    const z = C(r * Math.cos(a), r * Math.sin(a)),
      b = H.fromKlein(H.klein(z));
    worst = Math.max(worst, Math.abs(b.x - z.x), Math.abs(b.y - z.y));
  }
  close(worst, 0, 1e-12);
  close(H.abs(H.klein(C(Math.cos(0.7), Math.sin(0.7)))), 1, 1e-12);
});

test('a geodesic is a straight line in Klein: sampled images are collinear', () => {
  const g = geo([0.2, 0.2], [0.5, 0.4]),
    pts = H.sampleGeodesic(g, 80).map((z) => H.klein(z)),
    a = pts[0],
    b = pts[pts.length - 1];
  let worst = 0;
  for (const q of pts)
    worst = Math.max(
      worst,
      Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) /
        Math.hypot(b.x - a.x, b.y - a.y)
    );
  close(worst, 0, 1e-10);
  // Endpoints in Klein are the ideal endpoints: the same chord.
  const K = g.endpoints.map((z) => H.klein(z));
  close(K[0].x, a.x, 1e-12);
  close(K[1].y, b.y, 1e-12);
});

test('hyperbolic geometry is the same in every model (disk vs Klein)', () => {
  const a = C(-0.4, 0.1),
    b = C(0.5, 0.3),
    c = C(0.1, -0.45),
    g = H.geodesicFromPoints(a, b);
  const dist = H.dist(a, b),
    area = H.polygonArea([a, b, c]),
    p2g = H.pointToGeodesic(c, g).distance,
    dgg = H.commonPerpendicular(g, H.geodesicFromPoints(C(-0.6, -0.1), C(-0.3, 0.6))).distance;
  // Same quantities recomputed after mapping to Klein and back with the inverse map.
  const back = (z) => H.fromKlein(H.klein(z));
  close(H.dist(back(a), back(b)), dist, 1e-10);
  close(H.polygonArea([a, b, c].map(back)), area, 1e-9);
  close(H.pointToGeodesic(back(c), H.geodesicFromPoints(back(a), back(b))).distance, p2g, 1e-9);
  close(
    H.commonPerpendicular(
      H.geodesicFromPoints(back(a), back(b)),
      H.geodesicFromPoints(back(C(-0.6, -0.1)), back(C(-0.3, 0.6)))
    ).distance,
    dgg,
    1e-8
  );
});

test('Klein TikZ export uses a straight draw and a % Klein model comment', () => {
  const doc = context.tikzDocument(
    [
      {
        id: 'g',
        kind: 'geodesic',
        geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
        comment: 'g',
      },
    ],
    'klein'
  );
  if (!doc.includes('% Klein model')) throw Error('no Klein comment');
  if (!/^\s*-- \(-?\d+(?:\.\d{1,4})?,-?\d+(?:\.\d{1,4})?\);$/m.test(doc))
    throw Error('geodesic is not a straight draw');
  if (doc.includes('\\hypGeodesic[]')) throw Error('arc macro used in Klein');
});

context.tikzDocument = vm.runInContext('tikzDocument', context);

export const latexCheck = spawnSync('sh', ['-c', 'command -v pdflatex'], { encoding: 'utf8' });

export function compileTikZ(name, tex, allowLabelsOutside = false) {
  const dir = testDirectory();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name + '.tex'), tex);
  const pdf = path.join(dir, name + '.pdf'),
    log = path.join(dir, name + '.log');
  for (const f of [pdf, log]) if (fs.existsSync(f)) fs.unlinkSync(f);
  const out = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(fs.existsSync(log), 'no log written: ' + (out.stdout || '') + (out.stderr || ''));
  const text = fs.readFileSync(log, 'utf8'),
    errors = text.split('\n').filter((l) => l.trim().startsWith('!'));
  if (out.status !== 0 || errors.length)
    throw Error(`${name}: pdflatex exit ${out.status}\n${errors.slice(0, 4).join('\n')}`);
  assert(fs.statSync(pdf).size > 1000, `${name}: PDF too small`);
  const info = spawnSync('pdfinfo', [pdf], { encoding: 'utf8' });
  const m = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info.stdout || '');
  assert(m, `${name}: no page size in pdfinfo`);
  const [w, h] = [Number(m[1]), Number(m[2])];
  if (!allowLabelsOutside)
    assert(
      w < 220 && h < 220,
      `${name}: page ${w}x${h} pt is larger than the 6 cm disk plus border`
    );
  return { w, h };
}

test('all eight TikZ export configurations compile, with hyperfig.sty in a two-figure article', () => {
  const sample = [
    {
      kind: 'geodesic',
      geo: geo([-0.6, -0.2], [0.5, 0.4]),
      comment: 'red line',
      styleName: 'main',
      override: { color: '#c0102a' },
    },
    { kind: 'label', point: C(0.1, 0.1), text: '$\\alpha$', anchor: 'west', comment: 'alpha' },
    {
      kind: 'text',
      point: C(-0.8, 0.6),
      text: 'paper note',
      math: false,
      align: 'left',
      fs: 'normal',
      comment: 'text',
    },
  ];
  for (const output of ['standalone', 'picture'])
    for (const macros of ['inline', 'sty'])
      for (const size of ['natural', 'width']) {
        const result = context.tikzExportSources(sample, 'disk', 'paper', {
            output,
            macros,
            size,
            width: '8cm',
          }),
          key = `${output}-${macros}-${size}`;
        assert(result.tex.length > 500, 'empty TikZ ' + key);
        assert(result.tex.includes('% HyperFig'), 'exports use HyperFig comments: ' + key);
        assert(
          !/HyperDraw|hyperdraw/i.test(result.tex + (result.sty || '')),
          'old application name in export: ' + key
        );
        if (result.sty) fs.writeFileSync(testFile('hyperfig.sty'), result.sty);
        if (output === 'standalone') {
          if (latexCheck.status === 0) {
            const info = compileTikZ('hyperfig-' + key, result.tex, size === 'width');
            if (size === 'width')
              close(info.w, (8 * 72) / 2.54, ((8 * 72) / 2.54) * 0.006, '8cm target');
          }
        } else {
          assert(
            !result.tex.includes('\\documentclass') && !result.tex.includes('\\begin{document}'),
            'picture-only has a document wrapper'
          );
          if (latexCheck.status === 0) {
            const base = `hyperfig-paper-${key}`,
              figure = `${base}-figure`;
            fs.writeFileSync(testFile(figure + '.tex'), result.tex);
            const paper =
              '\\documentclass{article}\\usepackage{tikz,amsmath}' +
              (macros === 'sty' ? '\\usepackage{hyperfig}' : '') +
              '\\begin{document}\\input{' +
              figure +
              '.tex}\\input{' +
              figure +
              '.tex}\\end{document}';
            compileTikZ(base, paper, true);
          }
        }
        if (macros === 'sty') {
          assert(
            result.sty.includes('\\ProvidesPackage{hyperfig}') &&
              result.sty.includes('\\RequirePackage{tikz}'),
            'proper package'
          );
          assert(
            !result.sty.includes('192,16,42') && result.tex.includes('192,16,42'),
            'object colour stays in picture'
          );
        }
      }
});

test('width mode computes a TikZ scale and keeps label glyphs at natural size', () => {
  const items = [
    { kind: 'point', point: C(), comment: 'origin' },
    { kind: 'label', point: C(0.1, 0.1), text: '$A$', anchor: 'west', comment: 'label A' },
    { kind: 'geodesic', geo: geo([-0.6, -0.2], [0.5, 0.4]), comment: 'line', styleName: 'main' },
  ];
  const natural = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'natural',
  }).tex;
  const wide = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'width',
    width: '8cm',
  }).tex;
  assert(
    !wide.includes('\\resizebox') && wide.includes('scale=\\hypWidthScale'),
    'width mode must use a computed TikZ scale, not resizebox'
  );
  if (latexCheck.status !== 0) return;
  const a = compileTikZ('hyperfig-width-natural', natural, true),
    b = compileTikZ('hyperfig-width-computed', wide, true);
  assert(Math.abs(b.w - (8 * 72) / 2.54) / b.w < 0.01, `8cm target: got ${b.w}pt`);
  const words = (name) => {
    const xml = spawnSync('pdftotext', ['-bbox', testFile(name + '.pdf'), '-'], {
      encoding: 'utf8',
    }).stdout;
    return Object.fromEntries(
      [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => [m[5], { w: Number(m[3]) - Number(m[1]), h: Number(m[4]) - Number(m[2]) }])
    );
  };
  const left = words('hyperfig-width-natural'),
    right = words('hyperfig-width-computed');
  assert(left.A && right.A, 'label glyph A is missing from PDF text');
  close(right.A.w, left.A.w, 0.02, 'label glyph width');
  close(right.A.h, left.A.h, 0.02, 'label glyph height');
});

export const TIKZSET_RE = /\\tikzset\{([^/}]+)\/\.style=\{([^}]*)\}\}/g;

export function nodeStyleText(tex, key) {
  for (const m of tex.matchAll(TIKZSET_RE)) if (m[1] === key) return m[2];
  return null;
}

export function assertNoNodeFrames(tex) {
  const problems = [];
  for (const m of tex.matchAll(TIKZSET_RE)) {
    const key = m[1],
      body = m[2];
    if ((key === 'label' || /^hypLabel/.test(key)) && /(^|,)\s*draw\s*=/.test(body))
      problems.push(key + ': ' + m[0]);
  }
  for (const line of tex.split('\n')) {
    if (/^\\hypLabel[A-D]?\[/.test(line)) {
      const opts = line.slice(line.indexOf('[') + 1, line.indexOf(']'));
      if (/(^|,)\s*draw\s*=/.test(opts)) problems.push(line);
    }
  }
  if (problems.length) throw Error('a label style draws a frame: ' + problems.join(' | '));
}

test('point dot diameter is constant between natural mode and computed-scale 8cm mode', () => {
  const items = [{ kind: 'point', point: C(), comment: 'dot' }];
  const natural = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'natural',
  }).tex;
  const wide = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'width',
    width: '8cm',
  }).tex;
  if (latexCheck.status !== 0) return;
  compileTikZ('hyperfig-point-natural', natural, true);
  compileTikZ('hyperfig-point-width', wide, true);
  const diameter = (name) => {
    const pdf = testFile(name + '.pdf'),
      svgPath = testFile(name + '.svg'),
      result = spawnSync('pdftocairo', ['-svg', pdf, svgPath], { encoding: 'utf8' });
    assert(result.status === 0, result.stderr);
    const svg = fs.readFileSync(svgPath, 'utf8'),
      paths = [...svg.matchAll(/<path fill-rule="nonzero"[^>]*\sd="([^"]+)"/g)];
    assert(paths.length === 1, `${name}: expected one point path, found ${paths.length}`);
    const numbers = [...paths[0][1].matchAll(/-?\d*\.?\d+/g)].map((m) => Number(m[0]));
    return Math.max(...numbers) - Math.min(...numbers);
  };
  const a = diameter('hyperfig-point-natural'),
    b = diameter('hyperfig-point-width'),
    expected = (2 * 0.018 * 3 * 72) / 2.54;
  close(a, expected, 0.05, 'natural dot diameter');
  close(b, a, a * 0.03, 'width-mode dot diameter');
});

if (latexCheck.status === 0)
  test('exported TikZ compiles with pdflatex', () => {
    const r = compileTikZ(
      'hyperfig-export',
      context.tikzDocument(
        [
          {
            id: 'g',
            kind: 'geodesic',
            geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
            comment: 'g',
            styleName: 'main',
          },
        ],
        'disk',
        'paper'
      )
    );
  });
else console.log('ok - pdflatex unavailable; TikZ compilation skipped');

export const M = (key) => vm.runInContext(key, context);

