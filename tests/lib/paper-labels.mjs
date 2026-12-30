// Reads the labels of an exported TikZ picture from TeX itself, and checks them against the scene.
// Nothing here uses the app's own label sizes or placement code, or knows a particular figure.
import { fs, path, spawnSync } from './harness.mjs';

// Each label macro draws one node. Name the node, then let TeX write its box and the picture's scale.
function instrumentedSource(tex) {
  const report = String.raw`\newcount\labelcount
\makeatletter
\def\labelcorner#1{\pgfpointtransformed{\pgfpointanchor{label\the\labelcount}{#1}}%
  \immediate\write-1{LABEL \the\labelcount\space #1 \the\pgf@x\space\the\pgf@y}}
\def\labelorigin#1#2{\pgfpointtransformed{\pgfpointxy{#1}{#2}}%
  \immediate\write-1{ORIGIN #1 #2 \the\pgf@x\space\the\pgf@y}}
\makeatother
`;
  const body = tex
    .replace(/^(\s*)\\node\[hypLabelStyle,(.*)$/gm, (line, indent, rest) => {
      // The D macros set inner sep=1pt; the others keep TikZ's default .3333em. Only the glyphs count.
      return `${indent}\\global\\advance\\labelcount by 1 \\node[name=label\\the\\labelcount,hypLabelStyle,${rest}\\labelcorner{south west}\\labelcorner{north east}`;
    })
    .replace(/(\\begin\{tikzpicture\}[^\n]*\n)/, '$1\\labelorigin{0}{0}\\labelorigin{1}{0}\n');
  return (
    '\\documentclass{article}\n\\usepackage{tikz,amsmath,amssymb}\n\\pagestyle{empty}\n' +
    report +
    '\\begin{document}\n\\noindent\n' +
    body +
    '\n\\end{document}\n'
  );
}
// One entry per label call, in order: the object's id comes from the comment the exporter writes above it.
function labelCalls(tex) {
  const calls = [];
  let id = null;
  for (const line of tex.slice(tex.indexOf('\\begin{tikzpicture}')).split('\n')) {
    const comment = /^\s*% (?:.*\((\w+)\)|(\w+) measurement label)$/.exec(line),
      call = /^\s*\\(hypLabel\w*)/.exec(line);
    if (comment) id = comment[1] || comment[2];
    else if (call && !/^hypLabel[XY]$/.test(call[1])) calls.push({ id, macro: call[1] });
  }
  return calls;
}
// Compiles a `picture` export and returns { scale, origin, boxes } in TeX points, y up.
export function paperLabelBoxes(name, tex, directory) {
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, name + '.tex');
  fs.writeFileSync(file, instrumentedSource(tex));
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', file], {
    cwd: directory,
    encoding: 'utf8',
    env: { ...process.env, max_print_line: '1000' },
  });
  if (latex.status !== 0)
    throw Error(name + ': ' + (latex.stdout || latex.stderr || '').slice(-2000));
  const log = fs.readFileSync(path.join(directory, name + '.log'), 'utf8'),
    corners = {},
    origin = {};
  for (const m of log.matchAll(/^LABEL (\d+) (south west|north east) (\S+)pt (\S+)pt/gm))
    (corners[m[1]] ||= {})[m[2]] = [Number(m[3]), Number(m[4])];
  for (const m of log.matchAll(/^ORIGIN (\d) \d (\S+)pt (\S+)pt/gm))
    origin[m[1]] = [Number(m[2]), Number(m[3])];
  const calls = labelCalls(tex);
  if (calls.length !== Object.keys(corners).length)
    throw Error(`${name}: ${calls.length} label calls, ${Object.keys(corners).length} measured`);
  return {
    scale: origin[1][0] - origin[0][0],
    boxes: calls.map(({ id, macro }, i) => {
      const [x0, y0] = corners[i + 1]['south west'],
        [x1, y1] = corners[i + 1]['north east'],
        sep = /^hypLabelD/.test(macro) ? 1 : 10 / 3;
      return {
        id,
        x0: x0 - origin[0][0] + sep,
        y0: y0 - origin[0][1] + sep,
        x1: x1 - origin[0][0] - sep,
        y1: y1 - origin[0][1] - sep,
      };
    }),
  };
}

// Runs in the page: what each label belongs to, in the coordinates of the current model.
export function paperLabelScene() {
  const model = state.view.model,
    plain = (z) => {
      const p = modelPoint(z);
      return [p.x, p.y];
    },
    side = (a, b) => H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 48).map(plain),
    points = [],
    sides = [],
    labels = {};
  for (const o of state.objects) {
    if (!o.visible) continue;
    const r = resolve(o.id);
    if (o.type === 'point') points.push({ id: o.id, at: plain(r.point) });
    if (o.type === 'segment') sides.push({ ids: o.parents, path: side(r.a || resolve(o.parents[0]).point, r.b || resolve(o.parents[1]).point) });
    if (o.type === 'polygon')
      r.points.forEach((p, i) =>
        sides.push({
          ids: [o.parents[i], o.parents[(i + 1) % r.points.length]],
          path: side(p, r.points[(i + 1) % r.points.length]),
        })
      );
    if (o.label) labels[o.id] = { kind: o.type === 'point' ? 'point' : 'name', name: o.label, own: [o.id] };
    if (o.type === 'measure' && o.show) {
      const d = measureData(o),
        carrier = d.kind === 'length' ? objectById(o.parents[0]) : o;
      labels[o.id] = {
        kind: d.kind === 'distance' ? 'length' : d.kind,
        name: d.kind + ' ' + o.id,
        own: d.kind === 'angle' ? (o.parents.length === 3 ? [o.parents[1]] : []) : carrier.parents,
        // Where a line goes on beyond the vertex, the label must be in the marked angle and not in the one beside it.
        sector:
          d.kind === 'angle' &&
          d.arc?.[0]?.length &&
          (o.parents.length === 2 ||
            state.objects.some((g) => g.type === 'geodesic' && g.parents.includes(o.parents[1])))
            ? [plain(d.at), ...d.arc[0].map(plain)]
            : null,
        dragged: !!(o.labelOffset || o.labelPosition),
      };
    }
  }
  return { model, points, sides, labels };
}

const gap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);
const boxPoint = (b, [x, y]) => Math.hypot(gap(b.x0, b.x1, x, x), gap(b.y0, b.y1, y, y));
function boxPath(b, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1],
      [bx, by] = points[i],
      n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5));
    for (let k = 0; k <= n; k++)
      best = Math.min(best, boxPoint(b, [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]));
  }
  return best;
}
// Failures: labels overlapping by more than `tolerance` points both ways, an angle label at least as near another
// vertex as its own, a length label at least as near another side as its own. Contacts with lines are only reported.
export function paperLabelProblems({ scale, boxes }, scene, tolerance = 1) {
  const failures = [],
    contacts = [],
    paper = (p) => [p[0] * scale, p[1] * scale],
    same = (a, b) => a.length === b.length && a.every((id) => b.includes(id)),
    name = (b) => scene.labels[b.id]?.name || b.id;
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0),
        dy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (dx > tolerance && dy > tolerance)
        failures.push(`${name(a)} overlaps ${name(b)} by ${dx.toFixed(1)} x ${dy.toFixed(1)} pt`);
    }
    const label = scene.labels[a.id];
    if (!label) return;
    if (label.sector) {
      const [at, ...arc] = label.sector,
        turn = (p) => Math.atan2(p[1] - at[1], p[0] - at[0]),
        middle = turn(arc[Math.floor(arc.length / 2)]),
        off = (p) => Math.abs(Math.atan2(Math.sin(turn(p) - middle), Math.cos(turn(p) - middle))),
        centre = [(a.x0 + a.x1) / 2 / scale, (a.y0 + a.y1) / 2 / scale];
      if (off(centre) > off(arc[0])) failures.push(`${name(a)} is outside its angle`);
    }
    if (label.kind === 'angle') {
      const distances = scene.points.map((p) => [boxPoint(a, paper(p.at)), p.id]).sort((p, q) => p[0] - q[0]),
        own = distances.find((d) => d[1] === label.own[0]),
        other = distances.find((d) => d[1] !== label.own[0]);
      if (own && other && !(own[0] < other[0]))
        failures.push(`${name(a)} is ${own[0].toFixed(1)} pt from its vertex, ${other[0].toFixed(1)} pt from ${other[1]}`);
    }
    if (label.kind === 'length') {
      const distance = (list) => Math.min(Infinity, ...list.map((s) => boxPath(a, s.path.map(paper)))),
        own = distance(scene.sides.filter((s) => same(s.ids, label.own))),
        other = distance(scene.sides.filter((s) => !same(s.ids, label.own)));
      if (Number.isFinite(own) && !(own < other))
        failures.push(`${name(a)} is ${own.toFixed(1)} pt from its segment, ${other.toFixed(1)} pt from another side`);
    }
    for (const s of scene.sides)
      if (boxPath(a, s.path.map(paper)) === 0) contacts.push(`${name(a)} touches side ${s.ids.join('-')}`);
  });
  return { failures, contacts: [...new Set(contacts)] };
}
