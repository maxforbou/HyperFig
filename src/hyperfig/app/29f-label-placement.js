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
function measurementPlacementForModel(o, model = state.view.model) {
  if (measurementExportPlacementScale !== null && measurementExportPlacements.has(o)) {
    const placement = measurementExportPlacements.get(o);
    return placement.models?.[model] || placement;
  }
  return o.labelPlacement?.models?.[model] || o.labelPlacement;
}
function measurementLengthPlacementPath(d) {
  const ends = measurementPlacementEnds(d);
  if (!ends) return null;
  return d.path?.length > 1
    ? d.path
    : H.geodesicSegmentSamples(H.geodesicFromPoints(ends[0], ends[1]), ends[0], ends[1], 64);
}
function measurementLengthPlacementFrame(d, fraction) {
  const ends = measurementPlacementEnds(d);
  if (!ends) return null;
  const path = measurementLengthPlacementPath(d),
    index = Math.max(0, Math.min(path.length - 1, Math.round(fraction * (path.length - 1)))),
    point = path[index],
    before = path[Math.max(0, index - 1)],
    after = path[Math.min(path.length - 1, index + 1)],
    u = H.unit(H.sub(after, before));
  return { point, u, v: H.perp(u) };
}
function measurementPlacementPoint(o, d, model = state.view.model) {
  const placement = measurementPlacementForModel(o, model);
  if (!placement) return null;
  if (placement.kind === 'angle') {
    const f = measurementLabelFrame(o, d, true),
      radius =
        placement.arcRadius === undefined
          ? placement.radius
          : placement.radius + d.arcRadius - placement.arcRadius;
    return H.add(d.at, H.scale(H.rot(f.u, placement.turn || 0), radius));
  }
  if (placement.kind === 'area') return H.add(d.anchor, H.C(placement.dx, placement.dy));
  if (placement.fraction !== undefined) {
    const frame = measurementLengthPlacementFrame(d, placement.fraction);
    if (frame) return H.add(frame.point, H.scale(frame.v, placement.side * placement.offset));
  }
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
function measurementDiskLabelPoint(o, d, tex, model = state.view.model) {
  if (o.gtriName) return defaultMeasurementLabelPoint(o, d, tex);
  let p = o.labelPlacement
    ? measurementPlacementPoint(o, d, model)
    : avoidDefaultLabelCollision(o, d, defaultMeasurementLabelPoint(o, d, tex), tex);
  if (o.labelOffset) {
    const f = measurementLabelFrame(o, d);
    p = H.add(f.origin, H.add(H.scale(f.u, o.labelOffset.x), H.scale(f.v, o.labelOffset.y)));
  } else if (o.labelPosition) p = o.labelPosition;
  return p;
}
function placementScreenPoint(z, model) {
  return screenFromModel(placementChartPoint(z, model));
}
function placementScreenBox(box) {
  const a = screenFromModel({ x: box.x0, y: box.y0 }),
    b = screenFromModel({ x: box.x1, y: box.y1 });
  return {
    x0: Math.min(a.x, b.x),
    x1: Math.max(a.x, b.x),
    y0: Math.min(a.y, b.y),
    y1: Math.max(a.y, b.y),
  };
}
function measurementObjectLabelOffsetForModel(o, model) {
  if (measurementExportPlacementScale !== null && ordinaryExportLabelOffsets.has(o))
    return ordinaryExportLabelOffsets.get(o);
  const off = o.labelOffset || { angle: -Math.PI / 4, dist: o.type === 'point' ? 14 : 7 };
  if (o.type !== 'point' || Math.abs(off.angle + Math.PI / 4) > 1e-9 || off.dist !== 14) return off;
  const r = resolve(o.id);
  if (!r?.point) return off;
  const s = placementScreenPoint(r.point, model),
    q = { x: s.x + off.dist * Math.cos(off.angle), y: s.y + off.dist * Math.sin(off.angle) };
  for (const m of state.objects) {
    if (m.type !== 'measure' || !m.show || !m.visible || !layerOK(m) || m.labelPlacementPending)
      continue;
    const data = measureData(m);
    if (data.kind === 'unsupported') continue;
    const p = placementScreenPoint(measurementDiskLabelPoint(m, data, false, model), model);
    if (Math.abs(p.x - q.x) < 80 && Math.abs(p.y - q.y) < 30)
      return { ...off, angle: off.angle + Math.PI };
  }
  return off;
}
function measurementSameParentPair(x, a, b) {
  return x.parents.length === 2 && x.parents.includes(a) && x.parents.includes(b);
}
function measurementOwnsGeometry(o, d, x) {
  return (
    d.kind === 'distance' &&
    o.parents.length === 2 &&
    measurementSameParentPair(x, o.parents[0], o.parents[1])
  );
}
let measurementGeometryCache = new Map();
function clearMeasurementGeometryCache() {
  measurementGeometryCache.clear();
}
function measurementStaticGeometry(model, owner, tex) {
  let byScene = measurementGeometryCache.get(state.objects);
  if (!byScene) {
    byScene = new Map();
    measurementGeometryCache.set(state.objects, byScene);
  }
  const key = model + ':' + owner.id + ':' + !!tex;
  if (byScene.has(key)) return byScene.get(key);
  const paths = [],
    points = [],
    ownerData = measureData(owner);
  for (const x of state.objects) {
    if (!x.visible || !layerOK(x)) continue;
    const ownLengthCarrier =
      ownerData.kind === 'length' && owner.parents.includes(x.id) && x.type !== 'point';
    if (x.id !== owner.id && (ownLengthCarrier || measurementOwnsGeometry(owner, ownerData, x)))
      continue;
    if ((x.type === 'measure' || x.sourceType === 'measure') && x.show) {
      const data = measureData(x);
      if (data.kind === 'angle') {
        const paint = annotationPaint(x);
        paths.push(
          ...angleDecorationPaths(data, paint.marks, usesRightAngleSquare(x, data), false).map(
            (path) => {
              const moved = path.map((z) => placementChartPoint(z, model));
              moved.owner = x.id;
              return moved;
            }
          )
        );
      } else if (data.kind === 'area' && data.points) {
        const moved = polygonGeodesicOutline(data.points, 'disk').map((z) =>
          placementChartPoint(z, model)
        );
        moved.owner = x.id;
        paths.push(moved);
      } else if (x.id !== owner.id || ownerData.kind === 'angle' || ownerData.kind === 'area') {
        const path = measurementLengthPlacementPath(data);
        if (path) {
          const moved = path.map((z) => placementChartPoint(z, model));
          moved.owner = x.id;
          paths.push(moved);
        }
      }
      continue;
    }
    if (x.id === owner.id) continue;
    const r = resolve(x.id);
    if (!r || r.kind === 'error') continue;
    if (r.point) points.push(placementChartPoint(r.point, model));
    if (x.type !== 'point') {
      const branches =
        x.type === 'polygon' && r.points
          ? r.points.map((a, i) => {
              const b = r.points[(i + 1) % r.points.length];
              return H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24);
            })
          : samplesFor(r);
      for (const path of branches) {
        const moved = path.map((z) => placementChartPoint(z, model));
        moved.owner = x.id;
        paths.push(moved);
      }
    }
  }
  const geometry = { paths, points };
  byScene.set(key, geometry);
  return geometry;
}
function measurementLabelObstacles(o, tex, model) {
  const boxes = [],
    { paths, points } = measurementStaticGeometry(model, o, tex);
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
      const diskPoint = measurementDiskLabelPoint(x, data, tex, model),
        point = placementChartPoint(diskPoint, model);
      if (point) {
        const anchor =
          !x.labelOffset && !x.labelPosition
            ? measurementPlacementForModel(x, model)?.anchor
            : null;
        boxes.push({
          ...measurementCandidateBox(x, data, point, tex, anchor),
          measurement: true,
          anchor,
          source: x,
          data,
          diskPoint,
        });
      }
      continue;
    }
    if (x.type === 'measure' || x.sourceType === 'measure') continue;
    const r = resolve(x.id);
    if (!r || r.kind === 'error') continue;
    if (x.id !== o.id && x.label && x.type !== 'text') {
      const at = labelPoint(r),
        off = measurementObjectLabelOffsetForModel(x, model),
        scale = tex ? (3 * 96) / 2.54 : state.view.scale,
        point = placementChartPoint(
          H.C(
            at.x + (Math.cos(off.angle) * off.dist) / scale,
            at.y - (Math.sin(off.angle) * off.dist) / scale
          ),
          model
        ),
        font = 12,
        text = String(x.label),
        metrics = ordinaryActualLabelMetrics(x, tex),
        w = metrics ? metrics.width / scale : (text.length * font * 0.58 + 12) / scale,
        h = metrics ? metrics.height / scale : (font * 1.35) / scale;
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
function measurementCandidatePathScore(candidateBox, obstacles) {
  const box = {
    x0: candidateBox.x0 - 2,
    x1: candidateBox.x1 + 2,
    y0: candidateBox.y0 - 2,
    y1: candidateBox.y1 + 2,
  };
  let score = 0;
  for (const path of obstacles.paths) if (measurementBoxHitsPath(box, path)) score += 100;
  return score;
}
function measurementCandidateScore(candidateBox, obstacles, owner = null, data = null) {
  const labelMargin = owner?.angleOrder === 'ccw' && data?.value > Math.PI ? 12 : 4,
    box = {
      x0: candidateBox.x0 - 2,
      x1: candidateBox.x1 + 2,
      y0: candidateBox.y0 - 2,
      y1: candidateBox.y1 + 2,
    },
    labelBox = {
      x0: candidateBox.x0 - labelMargin,
      x1: candidateBox.x1 + labelMargin,
      y0: candidateBox.y0 - labelMargin,
      y1: candidateBox.y1 + labelMargin,
    },
    pointBox = {
      x0: candidateBox.x0 - 6,
      x1: candidateBox.x1 + 6,
      y0: candidateBox.y0 - 6,
      y1: candidateBox.y1 + 6,
    };
  let score = 0;
  for (const other of obstacles.boxes) {
    if (measurementBoxesMeet(candidateBox, other)) score += 1000;
    else if (measurementBoxesMeet(labelBox, other)) score += 100;
  }
  for (const path of obstacles.paths) if (measurementBoxHitsPath(box, path)) score += 100;
  for (const point of obstacles.points)
    if (
      pointBox.x0 <= point.x &&
      point.x <= pointBox.x1 &&
      pointBox.y0 <= point.y &&
      point.y <= pointBox.y1
    )
      score += 100;
  return score;
}
function measurementScreenObstacles(o, tex, model) {
  const raw = measurementLabelObstacles(o, tex, model);
  return {
    boxes: raw.boxes.map((box) => {
      if (box.measurement)
        return measurementCandidateScreenBox(
          box.source,
          box.data,
          box.diskPoint,
          model,
          box.anchor,
          tex
        );
      const moved = placementScreenBox(box);
      return { x0: moved.x0, x1: moved.x1, y0: moved.y0, y1: moved.y1 };
    }),
    paths: raw.paths.map((path) => {
      const moved = path.map(screenFromModel);
      moved.owner = path.owner;
      return moved;
    }),
    points: raw.points.map(screenFromModel),
  };
}
function measurementCandidateScreenBox(o, d, diskPoint, model, anchor, tex = false) {
  const box = placementScreenBox(
      measurementCandidateBox(o, d, placementChartPoint(diskPoint, model), tex, anchor)
    ),
    gap = anchor === 'east' ? -6 : 6;
  if (tex) return { x0: box.x0 + gap, x1: box.x1 + gap, y0: box.y0 - 6, y1: box.y1 - 6 };
  const point = placementScreenPoint(diskPoint, model),
    actual = measurementActualLabelMetrics(o, d, false),
    height = actual ? actual.height : (annotationPaint(o).labelSize || 12) * 1.35,
    bottom = point.y - 6 + (anchor === 'east' ? height / 2 : 0);
  return {
    x0: box.x0 + gap,
    x1: box.x1 + gap,
    y0: bottom - height,
    y1: bottom,
  };
}
function measurementAngleDistanceToMark(o, d, model, point, box = null) {
  const paths = angleDecorationPaths(
    d,
    annotationPaint(o).marks,
    usesRightAngleSquare(o, d),
    false
  );
  let distance = Infinity;
  for (const path of paths) {
    const screen = path.map((z) => placementScreenPoint(z, model));
    for (let i = 1; i < screen.length; i++)
      distance = Math.min(
        distance,
        box
          ? GTRIDiagram.boxSegmentDistance(box, screen[i - 1], screen[i])
          : segmentDistance(point, screen[i - 1], screen[i])
      );
  }
  return distance;
}
function measurementLengthPolygons(o, d) {
  const carrier = d.kind === 'length' ? objectById(o.parents[0]) : null,
    pair = carrier?.parents || (d.kind === 'distance' && o.parents.length === 2 ? o.parents : null);
  if (!pair || pair.length !== 2) return [];
  return state.objects.filter(
    (x) =>
      x.type === 'polygon' &&
      x.parents.some((id, i) => {
        const next = x.parents[(i + 1) % x.parents.length];
        return (id === pair[0] && next === pair[1]) || (id === pair[1] && next === pair[0]);
      })
  );
}
function measurementAnglePolygon(o) {
  if (o.polygonId) return objectById(o.polygonId);
  if (o.parents.length !== 3) return null;
  return (
    state.objects.find(
      (x) =>
        x.type === 'polygon' &&
        x.parents.length === 3 &&
        o.parents.every((id) => x.parents.includes(id))
    ) || null
  );
}
function measurementAngleSectorContains(o, d, z) {
  const points = o.parents.map((id) => resolve(id)?.point);
  let at = d.at,
    v0,
    v1,
    p;
  if (points.length === 3 && points.every(Boolean)) {
    at = H.klein(at);
    v0 = H.sub(H.klein(points[0]), at);
    v1 = H.sub(H.klein(points[2]), at);
    p = H.sub(H.klein(z), at);
  } else {
    v0 = d.tangents[0];
    v1 = d.tangents[1];
    p = H.sub(z, at);
  }
  if (!p || H.abs(p) < 1e-12) return false;
  let a0 = Math.atan2(v0.y, v0.x),
    a1 = Math.atan2(v1.y, v1.x);
  const turnAngle = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let delta = turnAngle(a1 - a0);
  if (o.angleOrder !== 'ccw' && delta > Math.PI) {
    [v0, v1] = [v1, v0];
    [a0, a1] = [a1, a0];
    delta = 2 * Math.PI - delta;
  }
  const turn = turnAngle(Math.atan2(p.y, p.x) - a0);
  return turn <= delta + 1e-9;
}
function measurementAngleSideCorrect(o, d, centre, model, attachment = centre) {
  const at = placementScreenPoint(d.at, model),
    radius = Math.hypot(centre.x - at.x, centre.y - at.y);
  let markRadius = 0;
  for (const path of angleDecorationPaths(
    d,
    annotationPaint(o).marks,
    usesRightAngleSquare(o, d),
    false
  ))
    for (const z of path) {
      const q = placementScreenPoint(z, model);
      markRadius = Math.max(markRadius, Math.hypot(q.x - at.x, q.y - at.y));
    }
  if (measurementAngleSectorContains(o, d, fromScreen(centre))) return radius > markRadius + 1e-9;
  const polygon = measurementAnglePolygon(o);
  if (!polygon || radius <= markRadius + 1e-9) return false;
  const outline = polygonGeodesicOutline(resolve(polygon.id).points, 'disk').map((z) =>
    placementScreenPoint(z, model)
  );
  if (pointInDrawnPolygon(centre, outline)) return false;
  const outward = H.scale(measurementLabelFrame(o, d, true).u, -1),
    p = H.sub(fromScreen(attachment), d.at);
  return H.abs(p) > 1e-12 && H.dot(H.unit(p), outward) >= Math.cos(0.2);
}
function measurementCandidateAdmissibility(o, d, candidate, model) {
  const point = placementScreenPoint(candidate.diskPoint, model),
    box = measurementCandidateScreenBox(o, d, candidate.diskPoint, model, candidate.data.anchor),
    centre = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 },
    { w, h } = size(),
    insideCanvas = box.x0 >= 0 && box.y0 >= 0 && box.x1 <= w && box.y1 <= h;
  let distancePx = 0,
    fraction = null,
    insideObject = true,
    correctSide = true;
  if (candidate.kind === 'angle') {
    distancePx = measurementAngleDistanceToMark(o, d, model, point, box);
    insideObject = distancePx <= 26.5;
    correctSide = measurementAngleSideCorrect(o, d, centre, model, point);
  } else if (candidate.kind === 'area') {
    const outline = polygonGeodesicOutline(d.points, 'disk').map((z) =>
      placementScreenPoint(z, model)
    );
    correctSide = pointInDrawnPolygon(centre, outline);
  } else {
    const path = measurementLengthPlacementPath(d);
    if (path) {
      const screen = path.map((z) => placementScreenPoint(z, model));
      let total = 0,
        nearestPosition = 0;
      distancePx = Infinity;
      for (let i = 1; i < screen.length; i++) {
        const a = screen[i - 1],
          b = screen[i],
          dx = b.x - a.x,
          dy = b.y - a.y,
          squared = dx * dx + dy * dy,
          length = Math.hypot(dx, dy),
          t =
            squared > 1e-18
              ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared))
              : 0,
          distance = Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
        if (distance < distancePx) {
          distancePx = distance;
          nearestPosition = total + t * length;
        }
        total += length;
      }
      if (total > 1e-9 && Number.isFinite(distancePx)) {
        fraction = nearestPosition / total;
        const clearanceBox = { x0: box.x0 - 2, x1: box.x1 + 2, y0: box.y0 - 2, y1: box.y1 + 2 };
        insideObject =
          fraction >= 0.2 &&
          fraction <= 0.8 &&
          distancePx <= 25.5 &&
          !measurementBoxHitsPath(clearanceBox, screen);
      } else insideObject = false;
    }
    correctSide = measurementLengthPolygons(o, d).every((polygon) => {
      const outline = polygonGeodesicOutline(resolve(polygon.id).points, 'disk').map((z) =>
        placementScreenPoint(z, model)
      );
      return !pointInDrawnPolygon(centre, outline);
    });
  }
  return {
    admissible: insideCanvas && insideObject && correctSide,
    insideCanvas,
    insideObject,
    correctSide,
    distancePx,
    fraction,
    point,
    centre,
    box,
  };
}
function measurementPlacementReport(o, d, model) {
  if (!o.labelPlacement) return null;
  const candidate = {
    kind: o.labelPlacement.kind,
    diskPoint: measurementPlacementPoint(o, d, model),
    data: measurementPlacementForModel(o, model),
  };
  return measurementCandidateAdmissibility(o, d, candidate, model);
}
function measurementPlacementCandidates(o, d) {
  const candidates = [],
    add = (kind, point, data) => {
      if (!point || ![point.x, point.y].every(Number.isFinite)) return;
      candidates.push({ kind, diskPoint: point, data: { kind, ...data } });
    };
  if (d.kind === 'angle') {
    const f = measurementLabelFrame(o, d, true);
    const turnFractions =
      o.angleOrder === 'ccw' && d.value > Math.PI
        ? [0]
        : [
            0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5, 0.6, -0.6, 0.7, -0.7, 0.8,
            -0.8, 0.9, -0.9, 1, -1,
          ];
    const turns = turnFractions.map((fraction) => (fraction * d.value) / 2);
    if (measurementAnglePolygon(o)) turns.push(Math.PI);
    for (const turn of turns) {
      const direction = H.rot(f.u, turn);
      for (let radius = 0.04; radius <= 0.500001; radius += 0.01)
        for (const anchor of ['west', 'east'])
          add('angle', H.add(d.at, H.scale(direction, radius)), {
            radius,
            turn,
            anchor,
            arcRadius: d.arcRadius,
          });
    }
  } else if (d.kind === 'area') {
    for (const radius of [
      0, 0.03, 0.05, 0.06, 0.08, 0.1, 0.12, 0.16, 0.2, 0.24, 0.28, 0.32, 0.36, 0.4, 0.48,
    ])
      for (let k = 0; k < 64; k++) {
        const angle = (k * Math.PI) / 32,
          dx = radius * Math.cos(angle),
          dy = radius * Math.sin(angle);
        for (const anchor of ['west', 'east'])
          add('area', H.add(d.anchor, H.C(dx, dy)), { dx, dy, anchor });
      }
  } else {
    for (const fraction of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      const frame = measurementLengthPlacementFrame(d, fraction);
      if (!frame) continue;
      for (const offset of [0.02, 0.035, 0.05, 0.07, 0.1, 0.14, 0.18, 0.22])
        for (const side of [1, -1])
          for (const anchor of ['west', 'east'])
            add('length', H.add(frame.point, H.scale(frame.v, side * offset)), {
              fraction,
              side,
              offset,
              anchor,
            });
    }
  }
  return candidates;
}
function chooseMeasurementPlacement(o, d, tex) {
  const model = state.view.model,
    obstacles = measurementScreenObstacles(o, tex, model),
    paperObstacles = measurementScreenObstacles(o, true, model),
    candidates = measurementPlacementCandidates(o, d);
  let best = null;
  for (const candidate of candidates) {
    const report = measurementCandidateAdmissibility(o, d, candidate, model);
    if (!report.admissible) continue;
    const pathScore = measurementCandidatePathScore(report.box, obstacles),
      screenScore = measurementCandidateScore(report.box, obstacles, o, d),
      paperScore = measurementCandidateScore(
        measurementCandidateScreenBox(
          o,
          d,
          candidate.diskPoint,
          model,
          candidate.data.anchor,
          true
        ),
        paperObstacles,
        o,
        d
      ),
      score = screenScore + paperScore;
    if (!best || score < best.score || (score === best.score && pathScore < best.pathScore))
      best = { data: candidate.data, score, pathScore };
    if (!score) break;
  }
  return best
    ? {
        data: { ...best.data, models: { [model]: best.data } },
        scores: { [model]: best.score },
        pathScore: best.pathScore,
      }
    : null;
}
function measurementTikZLabelBox(o, d, diskPoint, model, anchor) {
  const box = measurementCandidateBox(o, d, placementChartPoint(diskPoint, model), true, anchor),
    shift = (1.864 * 96) / (72.27 * state.view.scale),
    angle = (anchor === 'east' ? 135 : 45) * (Math.PI / 180),
    dx = Math.cos(angle) * shift,
    dy = Math.sin(angle) * shift;
  return { x0: box.x0 + dx, x1: box.x1 + dx, y0: box.y0 + dy, y1: box.y1 + dy };
}
function measurementPlacementSignature(o, d) {
  return JSON.stringify({
    text: measurementCustomLabel(o, d)?.text || '',
    value: d.value,
    annotateName: !!o.annotateName,
    labels: d.labels,
    font: annotationPaint(o).labelSize || 12,
  });
}
const measurementPlacementTextSignatures = new WeakMap();
function assignMeasurementLabelPlacement(o) {
  if (!o || o.type !== 'measure' || o.gtriName || !o.show || o.labelOffset || o.labelPosition)
    return null;
  const placement = chooseMeasurementPlacement(o, measureData(o), false);
  if (placement)
    o.labelPlacement = {
      ...o.labelPlacement,
      ...placement.data,
      models: { ...o.labelPlacement?.models, ...placement.data.models },
      scores: { ...o.labelPlacement?.scores, ...placement.scores },
    };
  automaticMeasurementLabelHistory.set(o, o.labelPlacement);
  measurementPlacementTextSignatures.set(o, measurementPlacementSignature(o, measureData(o)));
  return placement;
}
function measurementPlacementKindOrder(o) {
  const kind = measureData(o).kind;
  return kind === 'length' ? 0 : kind === 'angle' ? 1 : 2;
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
const measurementPlacementRefined = new WeakMap(),
  automaticMeasurementLabelHistory = new WeakMap();
function refreshAutomaticMeasurementLabels() {
  if (measurementPlacementInProgress) return;
  for (let pass = 0; pass < 3; pass++)
    for (const o of state.objects) {
      if (
        o.type !== 'measure' ||
        o.gtriName ||
        !o.show ||
        !o.visible ||
        o.labelOffset ||
        o.labelPosition ||
        o.labelPlacementPending ||
        !o.labelPlacement
      )
        continue;
      const d = measureData(o),
        signature = measurementPlacementSignature(o, d),
        textChanged =
          measurementPlacementTextSignatures.has(o) &&
          measurementPlacementTextSignatures.get(o) !== signature;
      if (
        !textChanged &&
        o.labelPlacement.models?.[state.view.model] &&
        (measurementPlacementRefined.get(o)?.[state.view.model] || 0) >= 3
      )
        continue;
      const report = measurementPlacementReport(o, d, state.view.model);
      let improvement = textChanged || !report?.admissible;
      if (report?.admissible) {
        const pathScore = measurementCandidatePathScore(
            report.box,
            measurementScreenObstacles(o, false, state.view.model)
          ),
          screenScore = measurementCandidateScore(
            report.box,
            measurementScreenObstacles(o, false, state.view.model),
            o,
            d
          ),
          paperScore = measurementCandidateScore(
            measurementCandidateScreenBox(
              o,
              d,
              measurementPlacementPoint(o, d, state.view.model),
              state.view.model,
              measurementPlacementForModel(o, state.view.model)?.anchor,
              true
            ),
            measurementScreenObstacles(o, true, state.view.model),
            o,
            d
          ),
          score = screenScore + paperScore;
        if (score > 0 && (measurementPlacementRefined.get(o)?.[state.view.model] || 0) < 3) {
          const candidate = chooseMeasurementPlacement(o, d, false);
          improvement =
            candidate &&
            (candidate.scores[state.view.model] < score ||
              (candidate.scores[state.view.model] === score && candidate.pathScore < pathScore));
        }
      }
      if (improvement) {
        const previous = o.labelPlacement,
          placement = assignMeasurementLabelPlacement(o);
        if (!placement) o.labelPlacement = previous;
      }
      measurementPlacementRefined.set(o, {
        ...measurementPlacementRefined.get(o),
        [state.view.model]: (measurementPlacementRefined.get(o)?.[state.view.model] || 0) + 1,
      });
      measurementPlacementTextSignatures.set(o, signature);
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
