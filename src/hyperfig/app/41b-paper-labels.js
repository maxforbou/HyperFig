// Label placement for TikZ export. On paper the text stays 10 pt while the figure is scaled, so labels that are clear
// on screen can pile up. One pass, in a fixed order, gives each label the first position in a short list that is clear;
// if none is, the one that overlaps least. Labels the user dragged and generalized-triangle layouts never move.
// All lengths below are TeX points, y up; the unit of the model is `scale` points.
const PAPER_NATURAL_SCALE = (3 * 72.27) / 2.54,
  PAPER_REACH = 50,
  PAPER_MISREAD = 1e5,
  PAPER_LABEL_ORDER = ['point', 'angle', 'length', 'area', 'name', 'curve'];
function texLengthInPoints(text) {
  const m = /^(\d*\.?\d*)\s*(\\(?:line|text|column)width|cm|mm|in|pt|bp)$/.exec(
    String(text).trim()
  );
  if (!m) return null;
  // The width of the reader's text block is unknown here: assume the article class, 345 pt.
  const unit =
    { cm: 72.27 / 2.54, mm: 7.227 / 2.54, in: 72.27, pt: 1, bp: 72.27 / 72 }[m[2]] || 345;
  return (m[1] === '' ? 1 : Number(m[1])) * unit;
}
// Points per model unit. In width mode the figure and the labels beyond its frame share the requested width.
function paperLabelScale(frame, options, overhang = 0) {
  const margins =
      options.boundary !== false ? 0 : 2 * (texLengthInPoints(options.margin || '2mm') || 0),
    width = texLengthInPoints(options.width || '0.6\\textwidth') - margins - overhang;
  return width > 0 && frame.x1 > frame.x0 ? width / (frame.x1 - frame.x0) : PAPER_NATURAL_SCALE;
}
// How many points the placed labels stick out of the frame on the left and right together.
function paperLabelOverhang(items, frame, scale) {
  const boxes = items.map((it) => it.paperBox).filter(Boolean),
    left = Math.min(frame.x0, ...boxes.map((box) => box.x0)),
    right = Math.max(frame.x1, ...boxes.map((box) => box.x1));
  return (frame.x0 - left + right - frame.x1) * scale;
}
// Width, height and depth of each label at 10 pt, all measured in one layout. KaTeX has TeX's own font metrics, and
// its struts carry the height and depth of the formula.
function paperLabelMetrics(labels) {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;font-size:100px';
  const spans = labels.map((item) => {
    const text = String(item.text).trim(),
      formula = /^\$([^$]*)\$$/.exec(text) || /^\\ensuremath\{([\s\S]*)\}$/.exec(text),
      span = document.createElement('span');
    span.style.cssText = 'position:absolute;white-space:nowrap';
    span.innerHTML =
      (formula || text.startsWith('\\textrm{')
        ? katexRender(formula ? formula[1] : text, false).html
        : katexDisplayTeX(text)) || '';
    host.appendChild(span);
    return span;
  });
  $('labelLayer').appendChild(host);
  const metrics = spans.map((span, i) => {
    const katex = span.querySelector('.katex');
    if (!katex) return { width: 5 * String(labels[i].text).length, height: 7.5, depth: 2.5 };
    let height = 0,
      depth = 0;
    for (const strut of span.querySelectorAll('.strut')) {
      const below = -parseFloat(strut.style.verticalAlign || 0);
      depth = Math.max(depth, below);
      height = Math.max(height, parseFloat(strut.style.height) - below);
    }
    return {
      width:
        (10 * span.getBoundingClientRect().width) / parseFloat(getComputedStyle(katex).fontSize),
      height: 10 * height,
      depth: 10 * depth,
    };
  });
  host.remove();
  return metrics;
}
function paperBoxAt(centre, size) {
  return {
    x0: centre.x - size.width / 2,
    x1: centre.x + size.width / 2,
    y0: centre.y - (size.height + size.depth) / 2,
    y1: centre.y + (size.height + size.depth) / 2,
  };
}
// The glyph box of a label item as tikzDocument writes it: node anchor, inner separation and shift.
function paperItemBox(item, size, scale) {
  const fixed = item.paperFixedLabel && item.vertex,
    placement =
      item.paperFixedLabel && (!item.anchor || item.anchor === 'west')
        ? tikzLabelPlacement({ angle: -Math.PI / 4, dist: 6 * Math.SQRT2 })
        : item,
    shifted = placement.direction !== undefined && placement.shift !== undefined,
    separation = shifted ? 1 : 10 / 3,
    anchor = placement.anchor || 'west',
    angle = (Number(placement.direction) * Math.PI) / 180,
    shift = shifted ? parseFloat(placement.shift) : 0,
    at = (axis) =>
      fixed
        ? item.vertex[axis] * scale + (item.point[axis] - item.vertex[axis]) * PAPER_NATURAL_SCALE
        : item.point[axis] * scale,
    tall = (size.height + size.depth) / 2,
    centre = {
      x: at('x') + (shifted ? shift * Math.cos(angle) : 0),
      y: at('y') + (shifted ? shift * Math.sin(angle) : 0),
    };
  if (anchor.includes('west')) centre.x += size.width / 2 + separation;
  if (anchor.includes('east')) centre.x -= size.width / 2 + separation;
  if (anchor.includes('south')) centre.y += tall + separation;
  if (anchor.includes('north')) centre.y -= tall + separation;
  if (anchor.startsWith('base')) centre.y += tall - size.depth;
  return paperBoxAt(centre, size);
}
// Everything drawn, as short segments with their boxes, and points. Angle marks and the model's boundary are to be
// avoided, but are nothing a label could belong to.
function paperObstacles(items, model, scale, boundary) {
  const segments = [],
    points = [],
    // Curves are sampled much finer than a label needs: steps of about 1 pt are enough.
    add = (path, mark = false) => {
      let a = path[0];
      for (let i = 1; i < path.length; i++) {
        const b = path[i],
          known = [a.x, a.y, b.x, b.y].every(Number.isFinite);
        if (known && i < path.length - 1 && Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
        if (known)
          segments.push({
            a,
            b,
            mark,
            x0: Math.min(a.x, b.x),
            x1: Math.max(a.x, b.x),
            y0: Math.min(a.y, b.y),
            y1: Math.max(a.y, b.y),
          });
        a = b;
      }
    },
    paper = (p) => ({ x: p.x * scale, y: p.y * scale });
  for (const it of items) {
    if (it.kind === 'label' || it.kind === 'text') continue;
    if (it.kind === 'point') points.push(paper(it.point));
    else if (it.kind === 'angleArc')
      add(
        it.points.flat().map((p) => ({
          x: it.vertex.x * scale + (p.x - it.vertex.x) * PAPER_NATURAL_SCALE,
          y: it.vertex.y * scale + (p.y - it.vertex.y) * PAPER_NATURAL_SCALE,
        })),
        true
      );
    else if (it.points?.length) {
      const path = it.points.flat().map(paper);
      add(it.kind === 'polygon' || it.kind === 'tilePolygon' ? [...path, path[0]] : path);
    } else if (objectById(it.id))
      for (const branch of samplesFor(worldResult(resolve(it.id))))
        add(branch.map(chartPoint).map(paper));
  }
  if (boundary && (model === 'disk' || model === 'klein'))
    add(
      Array.from({ length: 91 }, (_, i) => paper(paperDirection((i * Math.PI) / 45))),
      true
    );
  const edges = { halfplane: [0], band: [-Math.PI / 2, Math.PI / 2] }[model] || [];
  if (boundary) for (const y of edges) add([paper({ x: -5, y }), paper({ x: 5, y })], true);
  return { segments, points, floor: model === 'halfplane' ? 0 : -Infinity };
}
// Lines further than 50 pt from all of a label's possible boxes cannot touch it or be mistaken for its object.
function paperObstaclesNear(boxes, obstacles) {
  const reach = {
    x0: Math.min(...boxes.map((box) => box.x0)) - PAPER_REACH,
    x1: Math.max(...boxes.map((box) => box.x1)) + PAPER_REACH,
    y0: Math.min(...boxes.map((box) => box.y0)) - PAPER_REACH,
    y1: Math.max(...boxes.map((box) => box.y1)) + PAPER_REACH,
  };
  return {
    ...obstacles,
    segments: obstacles.segments.filter((segment) => paperBoxGap(segment, reach) === 0),
  };
}
// The object a label belongs to, and what kind of label it is; null when the label must stay where it is.
function paperLabelSubject(item) {
  const match = item.kind === 'label' && /^(.*)-(annotation|label)$/.exec(item.id || ''),
    o = match && objectById(match[1]);
  if (!o || o.gtriName || o.labelPosition) return null;
  // A new point stores the default offset; any other offset was dragged.
  const off = o.labelOffset;
  if (off && !(o.type === 'point' && Math.abs(off.angle + Math.PI / 4) < 1e-9 && off.dist === 14))
    return null;
  if (o.groupId && objectById(o.groupId)?.type === 'gtri') return null;
  if (match[2] === 'label')
    return { o, kind: o.type === 'point' ? 'point' : o.type === 'polygon' ? 'name' : 'curve' };
  const d = measureData(o);
  return { o, d, kind: d.kind === 'angle' || d.kind === 'area' ? d.kind : 'length' };
}
// The centre of the box nearest to p in the direction u that keeps `gap` between the box and p.
function paperBoxBeyond(p, u, size, gap) {
  let near = 0,
    far = gap + size.width + size.height + size.depth;
  for (let i = 0; i < 24; i++) {
    const r = (near + far) / 2,
      dx = Math.max(0, Math.abs(r * u.x) - size.width / 2),
      dy = Math.max(0, Math.abs(r * u.y) - (size.height + size.depth) / 2);
    if (Math.hypot(dx, dy) < gap) near = r;
    else far = r;
  }
  return { x: p.x + far * u.x, y: p.y + far * u.y };
}
// The box beside p in the direction u: its nearest corner, or edge for a horizontal or vertical u, is `gap` from p.
function paperBoxBeside(p, u, size, gap) {
  const part = (c) => Math.max(-1, Math.min(1, c * Math.SQRT2));
  return {
    x: p.x + gap * u.x + (part(u.x) * size.width) / 2,
    y: p.y + gap * u.y + (part(u.y) * (size.height + size.depth)) / 2,
  };
}
// The box on the side u of a line through p, `gap` away from the line.
function paperBoxAcross(p, u, size, gap) {
  const r =
    gap + (Math.abs(u.x) * size.width) / 2 + (Math.abs(u.y) * (size.height + size.depth)) / 2;
  return { x: p.x + r * u.x, y: p.y + r * u.y };
}
const paperDirection = (angle) => ({ x: Math.cos(angle), y: Math.sin(angle) });
// Candidate positions, nearest first: each is a reference point on the object and the centre of the label's box.
function paperAngleCandidates({ d }, size, scale, items, item) {
  const paper = (z) => {
      const p = modelPoint(z);
      return { x: p.x * scale, y: p.y * scale };
    },
    at = paper(d.at),
    arc = d.arc?.[0] || [];
  if (!arc.length) return { candidates: [], own: [at] };
  const turnOf = (z) => {
      const p = paper(z);
      return Math.atan2(p.y - at.y, p.x - at.x);
    },
    middle = turnOf(arc[Math.floor(arc.length / 2)]),
    first = turnOf(arc[0]) - middle,
    half = Math.abs(Math.atan2(Math.sin(first), Math.cos(first))),
    markId = item.id.replace(/annotation$/, 'arc'),
    reach = Math.max(
      0,
      ...items
        .filter((it) => it.kind === 'angleArc' && it.id.startsWith(markId))
        .flatMap((it) => it.points.flat())
        .map((p) => Math.hypot(p.x - at.x / scale, p.y - at.y / scale) * PAPER_NATURAL_SCALE)
    ),
    candidates = [];
  for (const gap of [3, 10])
    for (const part of [0, 0.4, -0.4]) {
      const u = paperDirection(middle + part * half);
      candidates.push({ ref: at, centre: paperBoxBeyond(at, u, size, reach + gap) });
    }
  for (const gap of [5, 12, 20])
    for (const turn of [0, 1, -1, 2, -2, 3, -3]) {
      const u = paperDirection(middle + Math.PI + (turn * Math.PI) / 6);
      candidates.push({ ref: at, centre: paperBoxBeside(at, u, size, gap) });
    }
  return { candidates, own: [at] };
}
function paperCurveCandidates(path, size, inside) {
  const candidates = [],
    sideFirst = (point, normal) => {
      const probe = { x: point.x + 2 * normal.x, y: point.y + 2 * normal.y };
      return inside.length
        ? inside.some((outline) => pointInDrawnPolygon(probe, outline))
          ? -1
          : 1
        : normal.y < 0 || (normal.y === 0 && normal.x < 0)
          ? -1
          : 1;
    };
  for (const [gap, ...fractions] of [
    [3, 0.5, 0.35, 0.65, 0.2, 0.8],
    [9, 0.5, 0.35, 0.65, 0.2, 0.8],
    [18, 0.5, 0.3, 0.7],
    [30, 0.5, 0.3, 0.7],
    [42, 0.5],
  ])
    for (const fraction of fractions) {
      const i = Math.max(1, Math.min(path.length - 2, Math.round(fraction * (path.length - 1)))),
        along = H.unit(H.sub(path[Math.min(path.length - 1, i + 1)], path[i - 1])),
        normal = { x: -along.y, y: along.x },
        side = sideFirst(path[i], normal);
      for (const sign of [side, -side])
        candidates.push({
          ref: path[i],
          centre: paperBoxAcross(path[i], { x: sign * normal.x, y: sign * normal.y }, size, gap),
        });
    }
  return candidates;
}
function paperAreaCandidates(outline, size) {
  const x = outline.map((p) => p.x),
    y = outline.map((p) => p.y),
    centre = { x: 0, y: 0 },
    candidates = [];
  let area = 0;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length],
      cross = p.x * q.y - q.x * p.y;
    area += 3 * cross;
    centre.x += (p.x + q.x) * cross;
    centre.y += (p.y + q.y) * cross;
  });
  if (Math.abs(area) < 1e-9)
    Object.assign(centre, {
      x: (Math.min(...x) + Math.max(...x)) / 2,
      y: (Math.min(...y) + Math.max(...y)) / 2,
    });
  else Object.assign(centre, { x: centre.x / area, y: centre.y / area });
  for (const [dx, dy] of [
    [0, 0],
    [0, 12],
    [0, -12],
    [16, 0],
    [-16, 0],
    [14, 14],
    [-14, 14],
    [14, -14],
    [-14, -14],
    [0, 24],
    [0, -24],
  ]) {
    const at = { x: centre.x + dx, y: centre.y + dy };
    if (pointInDrawnPolygon(at, outline)) candidates.push({ ref: centre, centre: at });
  }
  // Outside: below, above, right and left of the whole figure, then beyond its corners.
  const [left, right, bottom, top] = [
      Math.min(...x),
      Math.max(...x),
      Math.min(...y),
      Math.max(...y),
    ],
    middle = { x: (left + right) / 2, y: (bottom + top) / 2 };
  for (const gap of [6, 20, 34])
    for (const [ref, turn] of [
      [{ x: middle.x, y: bottom }, -2],
      [{ x: middle.x, y: top }, 2],
      [{ x: right, y: middle.y }, 0],
      [{ x: left, y: middle.y }, 4],
    ])
      candidates.push({
        ref,
        centre: paperBoxBeside(ref, paperDirection((turn * Math.PI) / 4), size, gap),
      });
  for (const gap of [6, 20])
    for (const turn of [-1, -3, 1, 3]) {
      const u = paperDirection((turn * Math.PI) / 4),
        ref = outline.reduce((a, b) => (b.x * u.x + b.y * u.y > a.x * u.x + a.y * u.y ? b : a));
      candidates.push({ ref, centre: paperBoxBeside(ref, u, size, gap) });
    }
  return candidates;
}
function paperLabelCandidates(subject, item, size, scale, items) {
  const { o, d, kind } = subject,
    paper = (p) => ({ x: p.x * scale, y: p.y * scale }),
    outlineOf = (id) =>
      items.find((it) => it.id === id && it.kind === 'polygon')?.points.map(paper);
  if (kind === 'angle') return paperAngleCandidates(subject, size, scale, items, item);
  if (kind === 'point') {
    const candidates = [];
    for (const dist of [14, 20, 26])
      for (const turn of [-1, -3, 1, 3, 0, 4, -2, 2]) {
        const change = tikzLabelPlacement({ angle: (turn * Math.PI) / 4, dist });
        candidates.push({ change, box: paperItemBox({ ...item, ...change }, size, scale) });
      }
    return { candidates, own: [paper(item.point)] };
  }
  if (kind === 'area' || kind === 'name') {
    const outline = outlineOf(kind === 'area' ? o.id + '-area' : o.id);
    return { candidates: outline ? paperAreaCandidates(outline, size) : [] };
  }
  const samples =
      kind === 'length'
        ? measurementLengthPlacementPath(d)
        : samplesFor(worldResult(resolve(o.id)))[0],
    path = (samples || [])
      .map(kind === 'length' ? modelPoint : chartPoint)
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
      .map(paper);
  if (path.length < 3) return { candidates: [] };
  const inside =
    kind === 'length'
      ? measurementLengthPolygons(o, d)
          .map((x) => outlineOf(x.id))
          .filter(Boolean)
      : [];
  return {
    candidates: paperCurveCandidates(path, size, inside),
    own: kind === 'length' ? path : null,
  };
}
// How much of the segment ab lies in the box.
function paperLengthInBox(segment, box) {
  if (paperBoxGap(segment, box) > 0) return 0;
  const { a, b } = segment;
  let t0 = 0,
    t1 = 1;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  for (const [p, q] of [
    [-dx, a.x - box.x0],
    [dx, box.x1 - a.x],
    [-dy, a.y - box.y0],
    [dy, box.y1 - a.y],
  ]) {
    if (p === 0 && q < 0) return 0;
    if (p < 0) t0 = Math.max(t0, q / p);
    if (p > 0) t1 = Math.min(t1, q / p);
  }
  return t1 > t0 ? (t1 - t0) * Math.hypot(dx, dy) : 0;
}
// A lower bound for the distance between two boxes.
const paperBoxGap = (a, b) => Math.max(0, a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
const paperGrow = (box, by) => ({
  x0: box.x0 - by,
  x1: box.x1 + by,
  y0: box.y0 - by,
  y1: box.y1 + by,
});
const paperPointDistance = (box, p) =>
  Math.hypot(Math.max(box.x0 - p.x, 0, p.x - box.x1), Math.max(box.y0 - p.y, 0, p.y - box.y1));
// Whether the reader takes the label for its own object's: a point or an angle label must be nearer to its own point
// than to any other, a length label nearer to its own segment than to any other line.
function paperReadsAsOwn(kind, box, own, obstacles) {
  if (!own) return true;
  if (kind !== 'length') {
    const reach = paperPointDistance(box, own[0]) + 1;
    return obstacles.points.every(
      (p) => Math.hypot(p.x - own[0].x, p.y - own[0].y) < 0.5 || paperPointDistance(box, p) > reach
    );
  }
  let reach = Infinity;
  for (let i = 1; i < own.length; i++)
    reach = Math.min(reach, 1 + GTRIDiagram.boxSegmentDistance(box, own[i - 1], own[i]));
  if (reach > PAPER_REACH) return false;
  const onOwn = (p) => own.some((q, i) => i > 0 && segmentDistance(p, own[i - 1], q) < 0.5);
  return !obstacles.segments.some(
    (s) =>
      !s.mark &&
      paperBoxGap(s, box) <= reach &&
      GTRIDiagram.boxSegmentDistance(box, s.a, s.b) <= reach &&
      !(onOwn(s.a) && onOwn(s.b))
  );
}
// 0 when the box is clear. Covering another label is worst, then reading as another object's label, then touching lines
// or leaving the frame, which makes a figure of given width smaller.
function paperBoxCost(box, taken, obstacles, readsAsOwn, pointGap) {
  let cost = readsAsOwn ? 0 : PAPER_MISREAD;
  const wide = paperGrow(box, 3);
  for (const other of taken) {
    const dx = Math.min(wide.x1, other.x1) - Math.max(wide.x0, other.x0),
      dy = Math.min(wide.y1, other.y1) - Math.max(wide.y0, other.y0);
    if (dx > 0 && dy > 0) cost += 1e6 * dx * dy;
  }
  const near = paperGrow(box, 1);
  for (const segment of obstacles.segments) cost += paperLengthInBox(segment, near);
  for (const p of obstacles.points) if (paperPointDistance(box, p) < pointGap) cost += 10;
  if (box.y0 < obstacles.floor) cost += 50;
  const { frame } = obstacles;
  if (frame) cost += Math.max(0, frame.x0 - box.x0) + Math.max(0, box.x1 - frame.x1);
  return cost;
}
function placePaperLabels(items, model, options = {}) {
  const labels = items.filter((it) => it.kind === 'label'),
    subjects = new Map(labels.map((it) => [it, paperLabelSubject(it)])),
    moving = labels
      .filter((it) => subjects.get(it))
      .sort((a, b) => {
        const rank = (it) => PAPER_LABEL_ORDER.indexOf(subjects.get(it).kind);
        return rank(a) - rank(b);
      });
  if (!moving.length) return items;
  const sizes = new Map(paperLabelMetrics(labels).map((size, i) => [labels[i], size])),
    figure = { items, labels, subjects, moving, sizes, model, options };
  if (options.size !== 'width') return placePaperLabelsAt(figure, PAPER_NATURAL_SCALE, null).items;
  // Labels beyond the frame make TeX shrink the figure to fit the width, and the labels must be clear at the scale TeX
  // really uses. So allow more room until the labels fit in the room allowed; two or three rounds are usual.
  // Labels are kept inside the frame unless they would then overlap or misread.
  const frame = tikzExportContentBox(model, options.boundary !== false);
  let inside = frame,
    room = 0;
  for (let round = 0; ; round++) {
    const scale = paperLabelScale(frame, options, room),
      placed = placePaperLabelsAt(figure, scale, inside),
      overhang = paperLabelOverhang(placed.items, frame, scale);
    if (inside && placed.worst >= PAPER_MISREAD) {
      inside = null;
      room = 0;
    } else if (overhang <= room + 1 || round >= 5)
      return paperLabelsWithRoom(placed.items, frame, (room - overhang) / scale);
    else room = overhang;
  }
}
// Leaves the room that the labels did not use empty on both sides, so that TeX finds the scale they were placed for.
function paperLabelsWithRoom(items, frame, spare) {
  const boxes = items.map((it) => it.paperBox).filter(Boolean);
  if (spare <= 0 || !boxes.length) return items;
  const x0 = Math.min(frame.x0, ...boxes.map((box) => box.x0)) - spare / 2,
    x1 = Math.max(frame.x1, ...boxes.map((box) => box.x1)) + spare / 2;
  return items.map((it) => (it.paperBox ? { ...it, paperBox: { ...it.paperBox, x0, x1 } } : it));
}
function placePaperLabelsAt(figure, scale, frame) {
  const { items, labels, subjects, moving, sizes, model, options } = figure,
    obstacles = {
      ...paperObstacles(items, model, scale, options.boundary !== false),
      frame: frame && Object.fromEntries(Object.entries(frame).map(([k, v]) => [k, v * scale])),
    },
    taken = labels
      .filter((it) => !subjects.get(it))
      .map((it) => paperItemBox(it, sizes.get(it), scale)),
    placed = new Map();
  let worst = 0;
  for (const item of moving) {
    const subject = subjects.get(item),
      size = sizes.get(item),
      { candidates, own } = paperLabelCandidates(subject, item, size, scale, items),
      // The position the canvas gives comes first, so a figure whose labels are clear on paper is not changed.
      choices = [{ change: null, box: paperItemBox(item, size, scale) }, ...candidates].map(
        (choice) => ({ ...choice, box: choice.box || paperBoxAt(choice.centre, size) })
      ),
      near = paperObstaclesNear(
        choices.map((choice) => choice.box),
        obstacles
      ),
      // The name or area of a polygon must not look like the name of a vertex.
      pointGap = subject.kind === 'area' || subject.kind === 'name' ? 12 : 3;
    let best = null;
    for (const choice of choices) {
      const cost = paperBoxCost(
        choice.box,
        taken,
        near,
        paperReadsAsOwn(subject.kind, choice.box, own, near),
        pointGap
      );
      if (!best || cost < best.cost) best = { ...choice, cost };
      if (!cost) break;
    }
    taken.push(best.box);
    worst = Math.max(worst, best.cost);
    if (best.change === null) continue;
    const change = best.change || paperCentredPlacement(best, scale);
    placed.set(item, {
      ...item,
      ...change,
      paperBox: ['x0', 'y0', 'x1', 'y1'].reduce(
        (box, k) => ({ ...box, [k]: best.box[k] / scale }),
        {}
      ),
    });
  }
  return { items: items.map((it) => placed.get(it) || it), worst };
}
// The label is centred at a paper distance from its reference point, so it stays put if the figure is rescaled.
function paperCentredPlacement({ ref, centre }, scale) {
  const dx = centre.x - ref.x,
    dy = centre.y - ref.y;
  return {
    point: { x: ref.x / scale, y: ref.y / scale },
    paperFixedLabel: undefined,
    vertex: undefined,
    anchor: 'center',
    direction: tikzNumber((Math.atan2(dy, dx) * 180) / Math.PI, 2),
    shift: tikzNumber(Math.hypot(dx, dy), 2) + 'pt',
  };
}
