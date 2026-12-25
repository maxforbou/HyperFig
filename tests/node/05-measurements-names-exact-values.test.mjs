import { eq } from '../lib/harness.mjs';
import { C, DOMAIN, H, ISO, KEYS, OPTIONS, P, PAINT, PREAMBLE, PRESETS, assert, assertSameLayers, assertUniqueTiles, close, context, extract, fs, geo, html, path, root, spawnSync, test, vm } from '../lib/harness.mjs';
import { assertNoNodeFrames, nodeStyleText, tex } from './05-documented-upper-half-plane.test.mjs';

test('measurements: names and exact values as the panel and the annotation show them', () => {
  const nm = (k, l) => vm.runInContext('measurementName', context)(k, l);
  eq(nm('distance', ['A', 'B']), 'd(A,B)');
  eq(nm('length', ['g1']), 's(g1)');
  eq(nm('angle', ['g1', 'g2']), '∠(g1,g2)');
  eq(nm('area', ['P']), 'area(P)');
  eq(nm('pointGeo', ['P', 'g']), 'd(P,g)');
  eq(nm('angle', ['g1', 'A', 'g2']), '∠(A;g1,g2)'); // the vertex is the middle parent
  const exact = (k) => vm.runInContext(k, context);
  eq(exact('exactPi')(Math.PI / 3), 'π/3');
  eq(exact('exactPi')(Math.PI), 'π');
  eq(exact('exactPi')(Math.PI / 2), 'π/2');
  eq(exact('exactPi')((2 * Math.PI) / 3), '2π/3');
  eq(exact('exactLog')(Math.log(2)), 'log 2');
  eq(exact('exactRational')(0.5), '1/2');
  eq(exact('exactRational')(-0.5), '-1/2');
  eq(exact('exactRational')(1), '1');
  eq(exact('exactRational')(-1), '-1');
  eq(exact('exactTex')(Math.log(2)), '\\log 2');
  eq(exact('exactTex')(Math.PI / 3), '\\frac{\\pi}{3}');
  eq(exact('exactTex')(Math.PI), '\\pi');
  // an annotation's text: a decimal with the configured decimals unless the value is exact
  // annotationText gives {text, tex}: the plain text for the panel, and the same in LaTeX for the figure and the file
  const annText = (o, k, v, d, l) => exact('annotationText')(o, k, v, d, l).text;
  const annTex = (o, k, v, d, l) => exact('annotationText')(o, k, v, d, l).tex;
  // the text block's helpers are pure too: they must load in Node with no DOM
  const P2 = (k) => vm.runInContext(k, context);
  eq(annText(null, 'length', Math.log(2), 3), 'log 2'); // a logarithm is exact
  eq(annText(null, 'length', 1.234567, 3), '1.235');
  eq(annText(null, 'angle', Math.PI / 3, 6), 'π/3');
  eq(annText({ annotateName: true }, 'distance', Math.PI / 2, 6, ['A', 'B']), 'd(A,B) = π/2'); // names come from the caller's labels, never from a lookup
  eq(annText({ annotateName: true }, 'distance', Math.PI / 2, 6, undefined), 'π/2');
  eq(annTex({ annotateName: true }, 'distance', Math.PI / 2, 6, undefined), '$\\frac{\\pi}{2}$');
  // the LaTeX form: the name is maths, the value is maths when it is exact
  eq(
    annTex({ annotateName: true }, 'distance', Math.PI / 2, 6, ['A', 'B']),
    '$\\operatorname{d}(A,B)$ = $\\frac{\\pi}{2}$'
  );
  eq(annTex(null, 'length', Math.log(2), 3), '$\\log 2$');
  eq(annTex(null, 'length', 1.234567, 3), '$1.235$');
  // a text object's content: text mode with $...$ maths, or one formula
  const ts = exact('textSource');
  eq(
    ts('the geodesic $\\gamma$ has length $\\log 2$', false).tex,
    '\\text{the geodesic }\\gamma\\text{ has length }\\log 2'
  );
  eq(ts('E = mc^2', true).tex, 'E = mc^2');
  eq(ts('   ', false), null);
  // LaTeX's specials would end \\text{...} early: they are escaped, and nothing else is touched
  eq(ts('100% #1 & a_b', false).tex, '\\text{100\\% \\#1 \\& a\\_b}');
  // tilde is a non-breaking space in LaTeX: the classic paper is written without; < is not (it would open a );
  eq(exact('textTikzContent')('a~b', false), 'a\\textasciitilde{}b');
  eq(exact('textTikzContent')('E = mc^2', true), 'E = mc^2');
  // ipe's sizes, and the anchor each alignment gives a node
  eq(exact('TEXT_SIZES').normal.pt, 10);
  eq(exact('TEXT_SIZES').large.pt, 14.4);
  eq(exact('textAnchorFor')('left'), 'base west');
  eq(exact('textAnchorFor')('center'), 'base');
  eq(exact('textAnchorFor')('right'), 'base east');
  eq(exact('textAlign')({ align: 'center' }), 'center');
  eq(exact('textAlign')({}), 'left');
  // a label's TeX: $...$ already, a bare control word, a short name as maths, else text
  const tl = exact('texLabel');
  eq(tl('\\alpha'), '\\alpha');
  eq(tl('A'), '$A$');
  eq(tl('A_1'), '$A_1$');
  eq(tl('two words'), '\\text{two words}');
  eq(tl('$x+y$'), '$x+y$');
  // the TikZ form compiles on its own: maths under \\ensuremath, text as it is
  eq(exact('texLabelTikz')('\\alpha'), '\\ensuremath{\\alpha}');
  eq(exact('texLabelTikz')('A'), '\\ensuremath{A}');
  eq(exact('texLabelTikz')('two words'), '\\text{two words}');
  // a pinned text follows its object: a point's offset, or a curve's parameter and signed distance along the normal
  const tp = exact('textPlacement');
  const cur = {
    point: (id) => (id === 'p' ? { x: 1, y: 2 } : null),
    curve: (id, t) => ({ point: { x: t, y: 0 }, tangent: { x: 1, y: 0 } }),
  };
  const at = tp({ pin: { kind: 'point', target: 'p', offset: { x: 0.5, y: -0.5 } } }, cur);
  close(at.point.x, 1.5);
  close(at.point.y, 1.5);
  const on = tp({ pin: { kind: 'curve', target: 'c', t: 0.25, offset: 0.1 } }, cur);
  close(on.point.x, 0.25);
  close(on.point.y, 0.1);
  eq(tp({ pin: { kind: 'point', target: 'gone' } }, cur), null);
  // the display pieces: a $...$ piece is maths, the rest text; nothing is wrapped twice
  const dp = exact('displayPiecesOf');
  eq(dp(String.raw`$\log 2$`).join('|'), String.raw`\log 2`);
  eq(dp('a $x$ b').join('|'), String.raw`\text{a }|x|\text{ b}`);
});

test('a measurement is only made for a pairing that can be measured', () => {
  const kind = vm.runInContext('measureKind', context);
  const P = { kind: 'point', point: C() },
    G = { kind: 'geodesic', geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)) },
    Poly = { kind: 'polygon', points: [C(), C(0.2, 0), C(0, 0.2)] };
  eq(kind([P, P]), 'distance');
  eq(kind([P, G]), 'distance');
  eq(kind([G, G]), 'geoGeo');
  eq(kind([Poly]), 'area');
  eq(kind([G]), 'length');
  eq(kind([P]), 'unsupported');
  eq(kind([P, P, P]), 'angle'); // a vertex with two curves, when the parents are points and curves
  eq(kind([P, P, G]), 'angle'); // three parents with a point: an angle
  eq(kind([P, P]), 'distance');
  eq(kind([Poly, G]), 'unsupported');
});

test('no preset draws a frame around a label: node styles set text=, never draw=', () => {
  for (const name of P('PRESET_NAMES')) {
    const doc = PREAMBLE(name);
    assertNoNodeFrames(doc);
    const t = nodeStyleText(doc, 'label');
    assert(t !== null && /text=/.test(t) && !/draw/.test(t), `${name} label style: ${t}`);
  }
  const doc = context.tikzDocument(
    [{ id: 'l', kind: 'label', styleName: 'label', style: 'label', point: C(0, 0), text: '$A$' }],
    'disk',
    'colour'
  );
  assertNoNodeFrames(doc);
  const l = doc.split('\n').find((l) => /^\s*\\hypLabel/.test(l));
  assert(l && !/draw=/.test(l), 'label item carries a stroke: ' + l);
});

test('exact and decimal measurement values include arccosh and respect their display mode', () => {
  const ac = Math.acosh(2);
  eq(P('exactValue')(ac), 'acosh 2');
  eq(P('exactLaTeX')(ac), '\\operatorname{arccosh} 2');
  const exact = vm.runInContext('annotationText', context)(
    null,
    'length',
    ac,
    2,
    null,
    'radians',
    'exact'
  );
  eq(exact.text, 'acosh 2');
  eq(exact.tex, '$\\operatorname{arccosh} 2$');
  const decimal = vm.runInContext('annotationText', context)(
    null,
    'length',
    ac,
    2,
    null,
    'radians',
    'decimal'
  );
  eq(decimal.text, ac.toFixed(2));
  eq(decimal.tex, '$' + ac.toFixed(2) + '$');
  const angle = vm.runInContext('annotationText', context)(
    null,
    'angle',
    Math.PI / 3,
    2,
    null,
    'radians',
    'decimal'
  );
  eq(angle.text, Number(Math.PI / 3).toFixed(2));
});

test('style presets are complete stylesheets and the preset drives the TikZ style keys', () => {
  for (const name of P('PRESET_NAMES')) {
    const p = PRESETS[name];
    for (const key of KEYS) {
      const s = p.styles[key];
      assert(s && s.color && Number(s.width) > 0, `${name}.${key} incomplete`);
    }
    assert(p.palette.length >= 4, `${name} palette`);
  }
  const paper = PREAMBLE('paper'),
    lecture = PREAMBLE('lecture').replace(/\s+/g, ' ').replace(/, /g, ',').replace(/ }/g, '}');
  assert(paper !== lecture, 'preset must change the preamble');
  assert(
    /hypGeodesicStyle\/\.style=\{draw=\{rgb,255:red,17;green,17;blue,17\},line width=1\.6pt\}/.test(
      lecture
    ),
    lecture.split('\n').find((l) => /hypGeodesicStyle/.test(l))
  );
  assert(
    /hypHypercycleStyle\/\.style=\{draw=\{rgb,255:red,192;green,16;blue,42\},line width=2\.2pt\}/.test(
      lecture
    ),
    'lecture accent colour: ' +
      lecture.split('\n').filter((l) => l.trim().startsWith('\\tikzset{hypHypercycleStyle'))
  );
  assert(paper.includes('% Preset Paper'), 'preset named in the preamble');
  const doc = context.tikzDocument(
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
    'lecture'
  );
  assert(
    /^\s*\\hyp(Geodesic|GeodesicIdeal|Diameter)\[main\]\{/.test(
      doc.split('\n').find((l) => l.trim().startsWith('\\hyp'))
    ),
    'geodesic keeps its semantic style key when nothing is overridden: ' +
      doc
        .split('\n')
        .filter((l) => /^\\hyp/.test(l))
        .join(' | ')
  );
  assert(
    /\\hyp(Geodesic|GeodesicIdeal|Diameter)\[main\]\{/.test(doc),
    'geodesic keeps its semantic style key when nothing is overridden: ' +
      doc
        .split('\n')
        .filter((l) => /^\\hyp/.test(l))
        .join(' | ')
  );
});

test('standard LaTeX colours parse exactly, preserve SVG hex and define the paper defaults', () => {
  assert(
    JSON.stringify(PRESETS.paper.palette) ===
      JSON.stringify([
        'black',
        'red',
        'blue',
        'green!60!black',
        'orange',
        'violet',
        'gray',
        'white',
      ])
  );
  eq(PRESETS.paper.styles.main.color, 'black');
  eq(PRESETS.paper.styles.construction.color, 'gray');
  eq(PRESETS.paper.styles.accent.color, 'blue');
  eq(PRESETS.paper.styles.measurement.color, 'red!70!black');
  const parse = P('parseColourInput');
  for (const [input, value, hex] of [
    ['#1F77B4', '#1f77b4', '#1f77b4'],
    ['1f77b4', '#1f77b4', '#1f77b4'],
    ['black', 'black', '#000000'],
    ['green!60!black', 'green!60!black', '#009900'],
    ['red!70!black', 'red!70!black', '#b30000'],
    ['gray!50', 'gray!50', '#c0c0c0'],
  ]) {
    const got = parse(input);
    eq(got.value, value);
    eq(got.hex, hex);
  }
  for (const input of ['', 'not-a-colour', 'red!101!black', '#12ab', 'red!70!correct']) {
    let message = '';
    try {
      parse(input);
    } catch (e) {
      message = e.message;
    }
    assert(message.includes('Invalid colour'), input + ' should be rejected');
  }
  assert(
    P('tikzColourName')('#1f77b4') === null,
    'near-blue hex is not matched by an approximate colour name'
  );
  eq(P('tikzColourName')('#0000ff'), 'blue');
  eq(P('tikzColourName')('red!70!black'), 'red!70!black');
  const paint = PAINT(PRESETS.paper, 'measurement', {});
  eq(paint.stroke, '#b30000');
  const accent = PAINT(PRESETS.paper, 'accent', {});
  eq(accent.stroke, '#0000ff');
  eq(accent.fill, '#0000ff');
  const defs = P('tikzStyleDefinitions')('paper');
  assert(
    defs.includes('main/.style={draw=black') &&
      defs.includes('construction/.style={draw=gray') &&
      defs.includes('accent/.style={draw=blue') &&
      defs.includes('measurement/.style={draw=red!70!black') &&
      defs.includes('measurementLabel/.style={text=red!70!black'),
    defs
  );
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  for (const snippet of [
    'green!60!black',
    'native colour picker',
    'eight most recently used',
    'draw=blue',
    'legacy scenes keep their stored palette',
  ])
    assert(docs.toLowerCase().includes(snippet.toLowerCase()), 'colour documentation: ' + snippet);
});

test('an override reaches the TikZ options, the SVG paint and the style comment, and reset removes it', () => {
  const it = {
    id: 'g',
    kind: 'geodesic',
    geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
    comment: 'g',
    styleName: 'main',
    override: { dash: '1.2 2', color: '#c0102a', width: 1.6 },
  };
  const doc = context.tikzDocument([it], 'disk', 'paper');
  const line = doc.split('\n').find((l) => l.trim().startsWith('\\hypGeodesicIdeal['));
  assert(line, 'geodesic line');
  assert(/^\\hyp(?:Geodesic|GeodesicIdeal)\[main,/.test(line.trim()), line);
  for (const opt of ['dotted', 'line width=1.6pt', 'hypLn'])
    assert(line.includes(opt), `${opt} missing from ${line}`);
  const defs = doc.split('\n').filter((l) => l.trim().startsWith('\\definecolor'));
  assert(
    defs.some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
    'the override colour must be defined, not emitted as a bare key: ' + defs
  );
  assert(
    !/\[main,[^\]]*(palette:|-?\d\d\d\d)/.test(
      doc.split('\n').find((l) => l.trim().startsWith('\\hypGeodesicIdeal['))
    ),
    'a palette slot leaked into the options'
  );
  assert(
    /^\s*% override: dash=1\.2 2, color=#c0102a, width=1\.6 \(style main\)$/m.test(doc),
    'override comment'
  );
  const paint = PAINT(PRESETS.paper, 'main', it.override);
  close(paint['stroke-width'], 1.6);
  assert(paint['stroke-dasharray'] === '1.2 2');
  assert(paint.stroke === '#c0102a', paint.stroke);
  const plain = PAINT(PRESETS.paper, 'main', {});
  assert(plain['stroke-dasharray'] === 'none', 'reset means the style value');
  close(plain['stroke-width'], 0.6);
  const resetDoc = context
    .tikzDocument([{ ...it, override: {} }], 'disk', 'paper')
    .split('\n')
    .find((l) => l.trim().startsWith('\\hypGeodesicIdeal['));
  assert(/^\s*\\hyp(?:Geodesic|GeodesicIdeal)\[main\]/.test(resetDoc), resetDoc);
});

test('override options reset the preset first so a dash override is not shadowed by the style key', () => {
  const style = {
    styles: {
      main: {
        color: '#000000',
        width: 0.6,
        dash: '5 3',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 3,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
    },
    palette: ['#000000', '#ff0000'],
  };
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'geodesic', styleName: 'main', override: { dash: '1.2 2' } }, style)
    ) === JSON.stringify(['dotted'])
  );
  assert(
    JSON.stringify(OPTIONS({ kind: 'geodesic', styleName: 'main', override: {} }, style)) ===
      JSON.stringify([]),
    'no override, no options'
  );
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'geodesic', styleName: 'main', override: { dash: '5 3' } }, style)
    ) === JSON.stringify(['dashed']),
    'an override naming the same dash as the style is still a real override (the style option does not exist without it)'
  );
  assert(
    JSON.stringify(
      OPTIONS(
        { kind: 'polygon', styleName: 'main', override: { fill: 'light', fillOpacity: 0.2 } },
        style
      )
    ) === JSON.stringify(['fill=blue!12', 'fill opacity=0.2']),
    JSON.stringify(
      OPTIONS(
        { kind: 'polygon', styleName: 'main', override: { fill: 'light', fillOpacity: 0.2 } },
        style
      )
    )
  );
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'point', styleName: 'main', override: { fill: 'light' } }, style)
    ) === JSON.stringify([]),
    'points are filled by their macro, not by a fill option'
  );
});

test('Pilot 3 palette-fill markers stay out of TikZ options while resolved paint and other options remain', () => {
  for (const [slot, colour, hex] of [
    [0, 'black', '#000000'],
    [1, 'red', '#ff0000'],
  ]) {
    const override = {
        fill: 'palette',
        fillOpacity: 0.35,
        color: `palette:${slot}`,
        width: 1.6,
        dash: '1.2 2',
      },
      item = {
        id: 'p',
        kind: 'polygon',
        points: [C(-0.35, -0.2), C(0.4, -0.1), C(0.05, 0.4)],
        filled: true,
        fillOpacity: 0.35,
        styleName: 'main',
        override,
      };
    assert(
      JSON.stringify(OPTIONS(item, 'paper')) ===
        JSON.stringify([colour, 'line width=1.6pt', 'dotted']),
      `Palette ${slot + 1} option list: ${JSON.stringify(OPTIONS(item, 'paper'))}`
    );
    const doc = context.tikzDocument([item], 'disk', 'paper'),
      outline = doc.split('\n').find((l) => l.trim().startsWith('\\hypPolygon[')),
      fill = doc.split('\n').find((l) => l.trim().startsWith('\\fill['));
    assert(
      outline &&
        outline.trim().startsWith(`\\hypPolygon[main,${colour},line width=1.6pt,dotted]`) &&
        !outline.includes('fill=palette'),
      `Palette ${slot + 1} outline: ${outline}`
    );
    assert(
      fill && fill.trim().startsWith(`\\fill[${colour},fill opacity=0.35]`),
      `Palette ${slot + 1} resolved fill: ${fill}`
    );
    const paint = PAINT(PRESETS.paper, 'main', override);
    assert(
      paint.stroke === hex && paint.fill === hex && paint['fill-opacity'] === 0.35,
      `Palette ${slot + 1} SVG paint: ${JSON.stringify(paint)}`
    );
  }
  const authored = OPTIONS(
    { kind: 'polygon', styleName: 'main', override: { fill: 'red', fillOpacity: 0.2 } },
    'paper'
  );
  assert(
    JSON.stringify(authored) === JSON.stringify(['fill=red!14', 'fill opacity=0.2']),
    'genuine authored fill options are unchanged: ' + JSON.stringify(authored)
  );
});

export const buildRound8Scene = async (page) =>
  page.evaluate(() => {
    const fr = window.HyperFig;
    const A = fr.constructPoint(H.C(-0.4, 0.2)),
      B = fr.constructPoint(H.C(0.4, -0.2));
    const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
    const c = fr.newObject('circle', {
      parents: [A.id],
      mode: 'radius',
      radius: H.parseExpr('ln(2)'),
    });
    fr.setOverride([g.id], 'color', '#c0102a');
    fr.setOverride([g.id], 'width', 1.6);
    fr.setOverride([g.id], 'dash', '1.2 2');
    fr.selected = new Set();
    fr.commit();
    return { A: A.id, B: B.id, g: g.id, c: c.id };
  });

test('documentation covers every tool and shortcut, with unique anchors and no external assets', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  const meta = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const HINTS = ')};this.meta={TOOLS,SHORTCUTS};`
  );
  const ids = [...docs.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert(ids.length === new Set(ids).size, 'duplicate HTML ids in docs.html');
  for (const [key, id] of [
    ['Ctrl+Shift+]', 'shortcut-global-ctrl-shift-close-bracket'],
    ['Ctrl+]', 'shortcut-global-ctrl-close-bracket'],
    ['Ctrl+[', 'shortcut-global-ctrl-open-bracket'],
    ['Ctrl+Shift+[', 'shortcut-global-ctrl-shift-open-bracket'],
  ])
    assert(
      docs.includes(`id="${id}" class="shortcut" data-key="${key}"`),
      `bracket-safe shortcut anchor ${key}`
    );
  assert(
    !docs.includes('Ctrl+Shift+T'),
    'replaced TikZ shortcut is absent from generated documentation'
  );
  for (const [id, , key] of meta.TOOLS) {
    assert(docs.includes(`id="tool-${id}"`), 'missing tool anchor ' + id);
    assert(docs.includes(`data-tool="${id}"`) || !key, 'missing tool shortcut row ' + id);
    if (key)
      assert(
        docs.includes(`data-shortcut="${key}" data-tool="${id}"`),
        `shortcut ${key} is not keyed to ${id}`
      );
  }
  for (const [id, key] of Object.entries(meta.SHORTCUTS))
    assert(docs.includes(`data-shortcut="${key}" data-tool="${id}"`), 'SHORTCUTS parity ' + id);
  assert(
    (docs.match(/class="tool-summary"/g) || []).length === meta.TOOLS.length,
    'each docs tool entry needs its shortcut and short phrase'
  );
  assert(
    docs.includes('Shortest segment between two ultraparallel geodesics'),
    'common-perpendicular phrase missing from docs'
  );
  const toolShortcutRows = [...docs.matchAll(/data-shortcut="([^"]+)" data-tool="([^"]+)"/g)].map(
    (m) => m[1].toLowerCase() + '|' + m[2]
  );
  assert(
    new Set(toolShortcutRows).size === toolShortcutRows.length,
    'duplicate tool/key shortcut entry'
  );
  for (const h of docs.matchAll(/<h[1-3]\b[^>]*>/g))
    assert(/\bid="[^"]+"/.test(h[0]), 'heading without an anchor: ' + h[0]);
  const docsBody = docs.replace(
    /<section class=\"doc-section\" id=\"references\">[\s\S]*?(?=<section class=\"doc-section\" id=\"limitations\">)/,
    ''
  );
  assert(
    !/(?:src|href)=["'](?:https?:)?\/\//i.test(docsBody),
    'external executable or asset reference outside documentation citations'
  );
  assert(
    !/@import|<script[^>]+src=|<link[^>]+href=|url\(["']?(?:https?:)?\/\//i.test(docs),
    'external CSS/script/font asset'
  );
  assert(
    (docs.match(/data:font\/woff2;base64,/g) || []).length === 20,
    'all 20 KaTeX woff2 fonts must be inlined'
  );
  assert(
    docs.includes('class="katex"') && docs.includes('Permission is hereby granted'),
    'static KaTeX HTML and its licence'
  );
  for (const name of ['III', 'IIA', 'IAA', 'AAA', 'IIU', 'IAU', 'AAU', 'IUU', 'AUU', 'UUU'])
    assert(docs.includes(`<td>${name}</td>`), 'missing generalized-triangle type ' + name);
});

test('documentation prose, literal LaTeX, conjugate and model arc are correct', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    readable = docs.replaceAll('&#92;', '\\');
  for (const text of [
    'id="isometries"',
    'PSL',
    'PGL',
    'normal form',
    'Detach',
    'distance mismatch',
  ])
    assert(readable.includes(text), 'missing Isometries documentation: ' + text);
  assert(
    readable.includes('<code>the geodesic $\\gamma$ has length'),
    'Text section lacks literal $\\gamma$ in code'
  );
  for (const title of ['Tools: Select', 'Text and LaTeX', 'HyperTrig'])
    assert(docs.includes(`>${title}</a>`), 'TOC title ' + title);
  assert(
    !docs.includes('No assets are fetched') &&
      !docs.includes('legacy toolbar letter') &&
      !docs.includes('no 3D hyperbolic geometry'),
    'stale documentation prose'
  );
  assert(
    docs.includes('Overrides</strong> change') && docs.includes('Reset removes an object'),
    'plain override/reset explanation'
  );
  assert(
    docs.includes('Φ') &&
      docs.includes('Ψ') &&
      docs.includes('ε') &&
      docs.includes('second cosine law') &&
      docs.includes('first cosine law'),
    'unified generalized-triangle identities'
  );
  const measurements = docs.slice(docs.indexOf('id="measurements"'), docs.indexOf('id="latex"'));
  assert(measurements.includes('overline'), 'point-distance conjugate is not rendered');
  const m = /aria-label="disk"><circle[^>]+><path class="geo" d="([^"]+)"/.exec(docs);
  assert(m, 'generated disk geodesic');
  const pts = [...m[1].matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((x) =>
    C((Number(x[1]) - 42) / 32, (40 - Number(x[2])) / 32)
  );
  assert(pts.length > 20, 'sampled disk arc');
  const g = H.geodesicFromEndpoints(pts[0], pts.at(-1)),
    radial = H.unit(pts[0]),
    tangent = H.tangentAt(g, pts[0], pts[1]);
  close(
    H.dot(H.perp(radial), tangent) / H.abs(tangent),
    0,
    1e-8,
    'disk arc meets boundary orthogonally'
  );
  assert(pts[0].y < 0 && pts.at(-1).y < 0, 'both illustration endpoints are below centre');
  assert(docs.includes('<text x="42" y="88"'), 'space below model circles before captions');
});

test('natural logarithm is log in docs, visible app strings, and TikZ of typed ln(2)', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  assert(!/\\ln|ln\(/.test(docs), 'ln remains in generated documentation');
  const visible =
    html.slice(0, html.indexOf('<script id="katex-script">')) +
    html.slice(html.lastIndexOf('<script>'));
  assert(!/\\ln|ln\(/.test(visible), 'ln remains in visible app strings');
  const e = H.parseExpr('ln(2)');
  const tex = context.tikzDocument([
    {
      kind: 'circle',
      center: C(),
      radiusTex: H.latex(e),
      radiusPGF: context.pgfExpression(e),
      measureTex: 'radius = ' + H.latex(e),
    },
  ]);
  assert(tex.includes('\\log(2)') && !/\\ln|ln\(/.test(tex), 'TikZ must export log, not ln');
  assert(
    H.pretty(e) === 'log 2' && JSON.stringify(e).includes('"ln"'),
    'display changes, stored typed function stays compatible'
  );
});

test('Round 73 user-visible spelling is Canadian while technical tokens and keys stay unchanged', () => {
  const docsGenerator = fs.readFileSync(path.join(root, 'scripts/generate-docs.mjs'), 'utf8'),
    docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  for (const forbidden of [
    'center + radius',
    'Center-radius',
    'Euclidean center',
    'then the center point',
    '<label for="styleColor">Color</label>',
  ])
    assert(!html.includes(forbidden), forbidden);
  for (const forbidden of [
    'left/center/right',
    'Disk coordinates are centered',
    'parameter formulas, colors',
    'auxiliary work (gray)',
  ])
    assert(!docsGenerator.includes(forbidden) && !docs.includes(forbidden), forbidden);
  assert(
    html.includes('centre + radius') &&
      html.includes('Centre-radius') &&
      html.includes('Euclidean centre') &&
      html.includes('<label for="styleColor">Colour</label>'),
    'Canadian UI labels'
  );
  assert(
    docsGenerator.includes('left/centre/right') &&
      docsGenerator.includes('centred at the origin') &&
      docsGenerator.includes('parameter formulas, colours') &&
      docsGenerator.includes('auxiliary work (grey)'),
    'documentation prose is regenerated with Canadian spelling'
  );
  assert(
    /const TEXT_ALIGN\s*=\s*\['left',\s*'center',\s*'right'\]/.test(html) &&
      html.includes("'gray'"),
    'internal alignment and xcolor tokens are not migrated'
  );
  for (const file of [
    'hyperfig.html',
    'hypertrig.html',
    'README.md',
    'docs.html',
    'scripts/generate-docs.mjs',
  ]) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert(
      !/\b(?:normalise|analyse|traveled)\b/i.test(source),
      file + ' contains British-only or American spelling'
    );
  }
});

test('HyperFig branding has no legacy name outside compatibility code, including docs and HyperTrig', () => {
  const oldNameLines = (source) =>
    source
      .split('\n')
      .filter(
        (line) =>
          /HyperDraw|hyperdraw/.test(line) &&
          !/STOR(?:AGE_MIGRATIONS)|window\.HyperDraw|HyperDrawIO|'hyperdraw\./.test(line)
      );
  for (const file of ['hyperfig.html', 'docs.html', 'hypertrig.html', 'README.md'])
    assert(
      !oldNameLines(fs.readFileSync(path.join(root, file), 'utf8')).length,
      file + ' has old user-visible branding'
    );
  assert(
    html.includes('Hyper<span>Fig</span>') && html.includes('<title>HyperFig'),
    'HyperFig title and header'
  );
  const trig = fs.readFileSync(path.join(root, 'hypertrig.html'), 'utf8');
  assert(
    trig.includes('<title>HyperTrig') && trig.includes('<h1>HyperTrig'),
    'HyperTrig title and header'
  );
  assert(
    fs
      .readFileSync(path.join(root, 'docs.html'), 'utf8')
      .includes('href="hypertrig.html">HyperTrig</a>'),
    'documentation links to HyperTrig'
  );
});

test('angle units cover radians, degrees, pi coefficients and exact small-denominator multiples', () => {
  const f = (v, d, u) => vm.runInContext('formatAngle', context)(v, d, u);
  const r = f(1.4995, 4, 'radians');
  eq(r.text, '1.4995');
  eq(r.tex, '$1.4995$');
  const d = f(1.4995, 2, 'degrees');
  eq(d.text, '85.92°');
  eq(d.tex, '$85.92^\\circ$');
  const p = f(1.4995, 4, 'pi');
  eq(p.text, '0.4773π');
  eq(p.tex, '$0.4773\\pi$');
  for (const [v, text, body] of [
    [Math.PI / 3, 'π/3', '\\frac{\\pi}{3}'],
    [(2 * Math.PI) / 5, '2π/5', '\\frac{2\\pi}{5}'],
    [Math.PI / 2, 'π/2', '\\frac{\\pi}{2}'],
    [Math.PI, 'π', '\\pi'],
    [0, '0', '0'],
  ]) {
    const x = f(v, 4, 'pi');
    eq(x.text, text);
    eq(x.body, body);
  }
  eq(f(Math.PI / 25, 4, 'pi').text, '0.0400π', 'denominator 25 must stay decimal');
  eq(f(Math.PI / 2, 2, 'degrees').text, '90°');
  eq(f(Math.PI / 3, 2, 'degrees').text, '60°');
  const a = vm.runInContext('annotationText', context)(null, 'angle', Math.PI / 3, 2, null, 'pi');
  eq(a.text, 'π/3');
  eq(a.tex, '$\\frac{\\pi}{3}$');
});

test('Round 72 group-domain engine stays in sync and its preset topology and areas are exact', () => {
  const synced = spawnSync(process.execPath, ['scripts/build-hyperfig.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert(synced.status === 0, synced.stderr || synced.stdout);
  for (let g = 2; g <= 6; g++) {
    const d = DOMAIN.preset('g' + g),
      v = DOMAIN.validateSurface(d.points, d.pairs),
      expected = 4 * Math.PI * (g - 1);
    close(H.polygonArea(d.points), expected, 2e-9, 'regular 4g area');
    assert(
      v.valid && v.type === 'closed' && v.cycles.length === 1,
      'standard 4g vertex cycle: ' + JSON.stringify(v)
    );
    close(v.cycles[0].sum, H.TAU, 2e-9, 'standard 4g angle sum');
    assert(d.pairs.length === 2 * g, 'two side pairings per genus');
  }
  const bolza = DOMAIN.preset('bolza'),
    bv = DOMAIN.validateSurface(bolza.points, bolza.pairs);
  close(H.polygonArea(bolza.points), 4 * Math.PI, 2e-9, 'Bolza area');
  for (const angle of H.polygonAngles(bolza.points))
    close(angle, Math.PI / 4, 1e-10, 'Bolza interior angle');
  assert(bv.valid && bv.cycles.length === 1, 'Bolza cycle');
  const capped = DOMAIN.preset('g2'),
    generators = [...DOMAIN.augmentPairs(capped.points, capped.pairs).values()];
  for (const expand of [
    () => DOMAIN.normalSurfaceLayers(capped.points, capped.pairs, 8),
    () => DOMAIN.genericLayers(capped.points, generators, 8),
  ]) {
    let guard = '';
    try {
      expand();
    } catch (e) {
      guard = e.message;
    }
    assert(guard.includes('20,000 polygons'), 'deep expansion needs a polygon guard: ' + guard);
  }
  const klein = DOMAIN.preset('klein'),
    kv = DOMAIN.validateSurface(klein.points, klein.pairs);
  close(H.polygonArea(klein.points), 8 * Math.PI, 3e-9, 'Klein area');
  for (const angle of H.polygonAngles(klein.points))
    close(angle, (2 * Math.PI) / 7, 1e-10, 'Klein interior angle');
  assert(
    kv.valid && kv.cycles.length === 2 && kv.cycles.every((c) => c.vertices.length === 7),
    'Klein needs two seven-vertex cycles: ' + JSON.stringify(kv)
  );
  for (const c of kv.cycles) close(c.sum, H.TAU, 3e-9, 'Klein cycle angle sum');
});

test('Round 105 preset generators are hyperbolic and reverse each paired side’s endpoint order', () => {
  for (const [key, genus, sides] of [
    ['bolza', 2, 8],
    ['g3', 3, 12],
    ['klein', 3, 14],
  ]) {
    const d = DOMAIN.preset(key, genus),
      generators = [...DOMAIN.augmentPairs(d.points, d.pairs).values()];
    assert(
      d.points.length === sides && generators.length === sides,
      key + ' has one directed generator per side'
    );
    for (const generator of generators) {
      assert(
        generator.map.reflection === false && ISO.info(generator.map).kind === 'hyperbolic',
        key + ' generator ' + generator.index + ' must be holomorphic and hyperbolic'
      );
    }
    for (const pair of d.pairs) {
      const { source: s, target: t, map } = pair,
        A = d.points[s],
        B = d.points[(s + 1) % sides],
        targetStart = d.points[t],
        targetEnd = d.points[(t + 1) % sides];
      close(H.dist(ISO.apply(map, A), targetEnd), 0, 1e-11, key + ' A maps to D');
      close(H.dist(ISO.apply(map, B), targetStart), 0, 1e-11, key + ' B maps to C');
      for (const [actual, expected] of [
        [ISO.apply(ISO.inverse(map), targetStart), B],
        [ISO.apply(ISO.inverse(map), targetEnd), A],
      ])
        close(H.dist(actual, expected), 0, 1e-10, key + ' inverse reverses target endpoints');
      const expected = ISO.pairMap(A, B, targetEnd, targetStart, false),
        probe = C(0.123, -0.045);
      close(H.dist(ISO.apply(map, probe), ISO.apply(expected, probe)), 0, 1e-11);
    }
    const v = DOMAIN.validateSurface(d.points, d.pairs);
    assert(
      v.valid && v.type === 'closed' && v.cycles.every((c) => Math.abs(c.sum - H.TAU) < 1e-7),
      key + ' holomorphic pairings retain closed 2π cycles'
    );
  }
});

test('Round 72 normal forms preserve random group words through length twelve', () => {
  let seed = 0x72d04a1;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const g of [2, 3]) {
    assert(
      DOMAIN.normalForm(DOMAIN.relator(g), g).length === 0,
      'the surface relator reduces to identity'
    );
    const d = DOMAIN.preset('g' + g),
      recipes = [...DOMAIN.augmentPairs(d.points, d.pairs).values()];
    const transform = (w) => {
      let T = ISO.identity();
      for (const letter of w) {
        const gen = recipes.find((r) =>
          r.source < r.target ? r.index === letter : -r.index === letter
        );
        assert(gen, 'missing generator ' + letter);
        T = ISO.compose(gen.map, T);
      }
      return T;
    };
    for (let k = 0; k < 250; k++) {
      const length = Math.floor(random() * 13),
        w = Array.from({ length }, () => {
          let x = 0;
          while (!x) x = Math.floor(random() * (2 * g + 1)) - g;
          return x;
        }),
        nf = DOMAIN.normalForm(w, g),
        key = DOMAIN.wordString(nf);
      assert(
        DOMAIN.wordString(DOMAIN.normalForm(nf, g)) === key,
        'normal form is idempotent: ' + key
      );
      const a = ISO.apply(transform(w), C(0.123, 0.021)),
        b = ISO.apply(transform(nf), C(0.123, 0.021));
      close(
        H.abs(H.sub(a, b)),
        0,
        2e-9,
        `g=${g}: group-word matrix disagreement for ${w} -> ${nf}`
      );
    }
  }
});

test('Round 72 exact and geometric group expansions contain the same tiles, not just the same counts', () => {
  for (const key of ['g2', 'g3', 'bolza', 'klein']) {
    const d = DOMAIN.preset(key),
      exact = DOMAIN.normalSurfaceLayers(d.points, d.pairs, 3),
      geometric = DOMAIN.genericLayers(
        d.points,
        [...DOMAIN.augmentPairs(d.points, d.pairs).values()],
        3
      );
    assertSameLayers(
      exact,
      geometric.map((layer) => layer.map((rec) => rec.points)),
      'Round 72 ' + key
    );
    assertUniqueTiles(exact.flat(), 'Round 72 ' + key);
    console.log(`   ${key} domain layers: ${exact.map((x) => x.length).join(', ')}`);
  }
});
