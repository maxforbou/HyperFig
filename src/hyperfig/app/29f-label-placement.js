// Bounded, non-recursive placement for newly created and explicitly tidied measurement labels.
// Legacy unpinned scenes keep the historical fallback in 29d-annotations.js.
function measurementPlacementEnds(d) {
  return (
    d.segment ||
    d.perp ||
    (d.segments?.[0] && [d.segments[0][0], d.segments[0][d.segments[0].length - 1]]) ||
    (d.path?.length > 1 && [d.path[0], d.path[d.path.length - 1]])
  );
}
function measurementPlacementPoint(o, d) {
  const placement = o.labelPlacement;
  if (!placement) return null;
  if (placement.kind === 'angle') {
    const f = measurementLabelFrame(o, d, true),
      radius =
        placement.arcRadius === undefined
          ? placement.radius
          : placement.radius + d.arcRadius - placement.arcRadius;
    return H.add(d.at, H.scale(f.u, radius));
  }
  if (placement.kind === 'area') return H.add(d.anchor, H.C(placement.dx, placement.dy));
  const ends = measurementPlacementEnds(d);
  if (!ends) return d.anchor;
  const u = H.unit(H.sub(ends[1], ends[0])),
    v = H.perp(u);
  return H.add(
    d.anchor,
    H.add(H.scale(u, placement.slide), H.scale(v, placement.side * placement.offset))
  );
}
function measurementCandidateBox(o, d, p, tex, anchor = null) {
  const box = estimatedLabelBox(o, d, p, tex);
  if (anchor === 'east') {
    const width = box.x1 - box.x0;
    box.x0 -= width;
    box.x1 -= width;
  }
  return box;
}
function measurementBoxesMeet(a, b) {
  return !(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0);
}
function measurementBoxHitsPath(box, path) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (
      Math.max(a.x, b.x) < box.x0 ||
      Math.min(a.x, b.x) > box.x1 ||
      Math.max(a.y, b.y) < box.y0 ||
      Math.min(a.y, b.y) > box.y1
    )
      continue;
    if (GTRIDiagram.boxSegmentDistance(box, a, b) <= 1e-10) return true;
  }
  return false;
}
function placementChartPoint(z, model) {
  const moved = sceneMotionPoint(z);
  return model === 'disk'
    ? moved
    : model === 'klein'
      ? H.klein(moved)
      : model === 'band'
        ? H.band(moved)
        : H.uhp(moved);
}
function measurementObjectLabelOffsetForModel(o, model) {
  const off = o.labelOffset || { angle: -Math.PI / 4, dist: o.type === 'point' ? 14 : 7 };
  if (o.type !== 'point' || Math.abs(off.angle + Math.PI / 4) > 1e-9 || off.dist !== 14) return off;
  const r = resolve(o.id);
  if (!r?.point) return off;
  const s = placementChartPoint(r.point, model),
    q = { x: s.x + off.dist * Math.cos(off.angle), y: s.y + off.dist * Math.sin(off.angle) };
  for (const m of state.objects) {
    if (m.type !== 'measure' || !m.show || !m.visible || !layerOK(m)) continue;
    const data = measureData(m);
    if (data.kind === 'unsupported') continue;
    const stored = measurementLabelPoint(m, data, 'disk', false),
      p = placementChartPoint(stored, model);
    if (Math.abs(p.x - q.x) < 80 && Math.abs(p.y - q.y) < 30)
      return { ...off, angle: off.angle + Math.PI };
  }
  return off;
}
let measurementGeometryCache = new Map();
function clearMeasurementGeometryCache() {
  measurementGeometryCache.clear();
}
function measurementStaticGeometry(model) {
  let byScene = measurementGeometryCache.get(state.objects);
  if (!byScene) {
    byScene = new Map();
    measurementGeometryCache.set(state.objects, byScene);
  }
  if (byScene.has(model)) return byScene.get(model);
  const paths = [],
    points = [];
  for (const x of state.objects) {
    if (!x.visible || !layerOK(x)) continue;
    if ((x.type === 'measure' || x.sourceType === 'measure') && x.show) {
      const data = measureData(x);
      if (data.kind === 'angle') {
        const paint = annotationPaint(x);
        paths.push(
          ...angleDecorationPaths(data, paint.marks, usesRightAngleSquare(x, data), false).map(
            (path) => path.map((z) => placementChartPoint(z, model))
          )
        );
      }
      continue;
    }
    const r = resolve(x.id);
    if (!r || r.kind === 'error') continue;
    if (r.point) points.push(placementChartPoint(r.point, model));
    if (x.type !== 'point')
      paths.push(...samplesFor(r).map((path) => path.map((z) => placementChartPoint(z, model))));
  }
  const geometry = { paths, points };
  byScene.set(model, geometry);
  return geometry;
}
function measurementLabelObstacles(o, tex, model) {
  const boxes = [],
    { paths, points } = measurementStaticGeometry(model);
  for (const x of state.objects) {
    if (!x.visible || !layerOK(x)) continue;
    if (
      x.id !== o.id &&
      !x.labelPlacementPending &&
      (x.type === 'measure' || x.sourceType === 'measure') &&
      x.show
    ) {
      const data = measureData(x);
      if (data.kind === 'unsupported') continue;
      const point = measurementLabelPoint(x, data, model, tex);
      if (point)
        boxes.push(
          measurementCandidateBox(
            x,
            data,
            point,
            tex,
            !x.labelOffset && !x.labelPosition ? x.labelPlacement?.anchor : null
          )
        );
      continue;
    }
    if (x.type === 'measure' || x.sourceType === 'measure') continue;
    const r = resolve(x.id);
    if (!r || r.kind === 'error') continue;
    if (x.label && x.type !== 'text') {
      const at = labelPoint(r),
        off = measurementObjectLabelOffsetForModel(x, model),
        scale = tex ? (3 * 96) / 2.54 : state.view.scale,
        point = placementChartPoint(
          H.C(
            at.x + (Math.cos(off.angle) * off.dist) / scale,
            at.y + (Math.sin(off.angle) * off.dist) / scale
          ),
          model
        ),
        font = 12,
        text = String(x.label),
        w = (text.length * font * 0.58 + 12) / scale,
        h = (font * 1.35) / scale;
      boxes.push({
        x0: point.x,
        x1: point.x + w,
        y0: point.y - h,
        y1: point.y + (font * 0.25) / scale,
      });
    }
  }
  return { boxes, paths, points };
}
function measurementCandidateScore(candidate, obstacles) {
  const { box, point, polygon } = candidate,
    inside =
      polygon &&
      pointInDrawnPolygon(candidate.diskPoint || point, polygonGeodesicOutline(polygon, 'disk'));
  let score = candidate.kind === 'area' ? (inside ? 0 : 10000) : inside ? 10000 : 0;
  for (const other of obstacles.boxes) if (measurementBoxesMeet(box, other)) score += 100;
  for (const path of obstacles.paths) if (measurementBoxHitsPath(box, path)) score += 100;
  for (const point of obstacles.points)
    if (box.x0 <= point.x && point.x <= box.x1 && box.y0 <= point.y && point.y <= box.y1)
      score += 100;
  return score;
}
function chooseMeasurementPlacement(o, d, tex) {
  const obstacles = Object.fromEntries(
      MODEL_ORDER.map((model) => [model, measurementLabelObstacles(o, tex, model)])
    ),
    candidates = [],
    add = (kind, point, data, polygon = null) => {
      if (!point || ![point.x, point.y].every(Number.isFinite)) return;
      candidates.push({
        kind,
        point,
        diskPoint: point,
        data: { kind, ...data },
        polygon,
        box: measurementCandidateBox(o, d, point, tex, data.anchor),
      });
    };
  if (d.kind === 'angle') {
    const f = measurementLabelFrame(o, d, true),
      right = usesRightAngleSquare(o, d),
      base = Math.max(
        d.arcRadius + 0.055,
        right ? (d.squareLegLimit || d.arcRadius * 0.7) * Math.SQRT2 + 0.055 : 0
      );
    for (const radius of [
      base,
      base + 0.05,
      base + 0.1,
      base + 0.18,
      base + 0.3,
      base + 0.48,
      base + 0.72,
      base + 0.95,
      base + 1.2,
      base + 1.6,
      base + 2.2,
      base + 3,
    ])
      for (const anchor of ['west', 'east'])
        add('angle', H.add(d.at, H.scale(f.u, radius)), {
          radius,
          anchor,
          arcRadius: d.arcRadius,
        });
  } else if (d.kind === 'area') {
    const offsets = [[0, 0]];
    for (const radius of [0.45, 0.65, 0.32, 0.24, 0.18, 0.12, 0.08, 0.045, 0])
      for (let k = 0; k < 8; k++) {
        const angle = (k * Math.PI) / 4;
        offsets.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
      }
    for (const [dx, dy] of offsets)
      for (const anchor of ['west', 'east'])
        add('area', H.add(d.anchor, H.C(dx, dy)), { dx, dy, anchor }, d.points);
  } else {
    const ends = measurementPlacementEnds(d);
    if (ends) {
      const u = H.unit(H.sub(ends[1], ends[0])),
        v = H.perp(u),
        polygons = state.objects
          .filter((x) => x.type === 'polygon' && x.visible && layerOK(x))
          .map((x) => resolve(x.id)?.points)
          .filter(Boolean);
      for (const offset of [0.055, 0.09, 0.14, 0.21, 0.32, 0.46, 0.65, 0.9, 1.2, 1.5])
        for (const slide of [0, 0.07, -0.07, 0.14, -0.14, 0.24, -0.24, 0.5, -0.5])
          for (const side of [1, -1])
            for (const anchor of ['west', 'east']) {
              const point = H.add(d.anchor, H.add(H.scale(u, slide), H.scale(v, side * offset)));
              add('length', point, { side, offset, slide, anchor }, polygons[0] || null);
            }
    }
  }
  let best = null;
  for (const candidate of candidates) {
    candidate.score = 0;
    for (const model of MODEL_ORDER) {
      const point = placementChartPoint(candidate.diskPoint, model),
        box = measurementCandidateBox(o, d, point, tex, candidate.data.anchor),
        margin = 0.08,
        scoredBox = {
          x0: box.x0 - margin,
          x1: box.x1 + margin,
          y0: box.y0 - margin,
          y1: box.y1 + margin,
        };
      candidate.score += measurementCandidateScore(
        { ...candidate, point, box: scoredBox },
        obstacles[model]
      );
    }
    if (!best || candidate.score < best.score) best = candidate;
    if (!candidate.score) return candidate;
  }
  return best;
}
function assignMeasurementLabelPlacement(o) {
  if (!o || o.type !== 'measure' || o.gtriName || !o.show || o.labelOffset || o.labelPosition)
    return null;
  const placement = chooseMeasurementPlacement(o, measureData(o), false);
  if (placement) o.labelPlacement = placement.data;
  return placement;
}
function measurementPlacementKindOrder(o) {
  const kind = measureData(o).kind;
  return kind === 'length' ? 0 : kind === 'area' ? 1 : 2;
}
let measurementPlacementInProgress = false;
function placePendingMeasurementLabels() {
  if (measurementPlacementInProgress) return;
  const pending = state.objects.filter((o) => o.labelPlacementPending);
  if (!pending.length) return;
  measurementPlacementInProgress = true;
  try {
    pending.sort((a, b) => measurementPlacementKindOrder(a) - measurementPlacementKindOrder(b));
    for (const o of pending) {
      assignMeasurementLabelPlacement(o);
      delete o.labelPlacementPending;
    }
  } finally {
    measurementPlacementInProgress = false;
  }
}
function tidyMeasurementLabels() {
  clearMeasurementGeometryCache();
  const before = snapshot(),
    targets = state.objects
      .filter(
        (o) =>
          (o.type === 'measure' || o.sourceType === 'measure') &&
          !o.gtriName &&
          o.show &&
          o.visible &&
          !o.labelOffset &&
          !o.labelPosition
      )
      .sort((a, b) => measurementPlacementKindOrder(a) - measurementPlacementKindOrder(b));
  for (const o of targets) assignMeasurementLabelPlacement(o);
  commit(before);
  schedule();
}
