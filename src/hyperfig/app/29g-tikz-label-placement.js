// Export-only measurement and ordinary-object label placement at paper scale.
function measurementExportOverlapCount(targets) {
  const rows = targets.map((o) => {
    if (o.type !== 'measure') {
      const off = measurementObjectLabelOffsetForModel(o, state.view.model),
        base = labelPoint(worldResult(resolve(o.id))),
        point = H.add(
          base,
          H.C(
            (Math.cos(off.angle) * off.dist) / state.view.scale,
            (-Math.sin(off.angle) * off.dist) / state.view.scale
          )
        ),
        anchor = Math.cos(off.angle) > 0.35 ? 'west' : Math.cos(off.angle) < -0.35 ? 'east' : null;
      return ordinaryLabelChartBox(o, point, true, anchor);
    }
    const d = measureData(o),
      placement = measurementPlacementForModel(o);
    return measurementTikZLabelBox(
      o,
      d,
      measurementPlacementPoint(o, d),
      state.view.model,
      placement.anchor
    );
  });
  let overlaps = 0;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++)
      if (measurementBoxesMeet(rows[i], rows[j])) overlaps++;
  return overlaps;
}
function optimizeMeasurementTikZPlacements(targets) {
  const model = state.view.model,
    ids = targets.map((o) => o.id),
    lists = new Map();
  for (const o of targets) {
    if (o.type !== 'measure') {
      const r = worldResult(resolve(o.id)),
        base = labelPoint(r),
        current = objectLabelOffset(o),
        obstacles = measurementScreenObstacles(o, false, model),
        paper = measurementScreenObstacles(o, true, model),
        rows = [];
      for (const angle of [
        current.angle,
        ...Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8),
      ]) {
        for (const dist of [current.dist, 7, 10, 14, 18, 24, 32, 40, 48]) {
          const point = H.add(
              base,
              H.C(
                (Math.cos(angle) * dist) / state.view.scale,
                (-Math.sin(angle) * dist) / state.view.scale
              )
            ),
            anchor = Math.cos(angle) > 0.35 ? 'west' : Math.cos(angle) < -0.35 ? 'east' : null,
            box = placementScreenBox(ordinaryLabelChartBox(o, point, false, anchor)),
            pathScore = measurementCandidatePathScore(box, obstacles),
            score =
              measurementCandidateScore(box, obstacles, o, null) +
              measurementCandidateScore(
                placementScreenBox(ordinaryLabelChartBox(o, point, true, anchor)),
                paper,
                o,
                null
              );
          rows.push({
            data: { ordinary: true, angle, dist },
            box,
            tikzBox: ordinaryLabelChartBox(o, point, true, anchor),
            pathScore,
            score,
          });
        }
      }
      rows.sort((a, b) => a.pathScore - b.pathScore || a.score - b.score);
      if (!rows.length) return false;
      lists.set(o.id, rows);
      continue;
    }
    const d = measureData(o),
      obstacles = measurementScreenObstacles(o, false, model),
      paper = measurementScreenObstacles(o, true, model),
      rows = [];
    for (const candidate of measurementPlacementCandidates(o, d)) {
      const report = measurementCandidateAdmissibility(o, d, candidate, model);
      if (!report.admissible) continue;
      const pathScore = measurementCandidatePathScore(report.box, obstacles),
        score =
          measurementCandidateScore(report.box, obstacles, o, d) +
          measurementCandidateScore(
            measurementCandidateScreenBox(
              o,
              d,
              candidate.diskPoint,
              model,
              candidate.data.anchor,
              true
            ),
            paper,
            o,
            d
          );
      rows.push({
        data: candidate.data,
        box: report.box,
        tikzBox: measurementTikZLabelBox(o, d, candidate.diskPoint, model, candidate.data.anchor),
        pathScore,
        score,
      });
    }
    rows.sort((a, b) => a.pathScore - b.pathScore || a.score - b.score);
    if (!rows.length) return false;
    lists.set(o.id, rows);
  }
  function evaluate(assignment) {
    let overlaps = 0,
      paths = 0,
      score = 0;
    for (const id of ids) {
      const row = lists.get(id)[assignment.get(id)];
      paths += row.pathScore;
      score += row.score;
    }
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = lists.get(ids[i])[assignment.get(ids[i])].tikzBox,
          b = lists.get(ids[j])[assignment.get(ids[j])].tikzBox;
        if (measurementBoxesMeet(a, b)) overlaps++;
      }
    return { overlaps, paths, score, total: overlaps * 100000 + paths * 100 + score };
  }
  const initial = new Map(ids.map((id) => [id, 0]));
  let best = initial,
    bestScore = evaluate(initial),
    seed = 155;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (let restart = 0; restart < 100 && bestScore.overlaps; restart++) {
    const current = new Map(ids.map((id) => [id, Math.floor(random() * lists.get(id).length)]));
    let currentScore = evaluate(current);
    for (let step = 0; step < 40000 && currentScore.overlaps; step++) {
      const id = ids[Math.floor(random() * ids.length)],
        previous = current.get(id);
      current.set(id, Math.floor(random() * lists.get(id).length));
      const next = evaluate(current);
      if (next.total <= currentScore.total || random() < 0.0005) {
        currentScore = next;
        if (next.total < bestScore.total) {
          best = new Map(current);
          bestScore = next;
        }
      } else current.set(id, previous);
    }
  }
  for (const o of targets) {
    const row = lists.get(o.id)[best.get(o.id)];
    if (row.data.ordinary)
      ordinaryExportLabelOffsets.set(o, { angle: row.data.angle, dist: row.data.dist });
    else measurementExportPlacements.set(o, { ...row.data, models: { [model]: row.data } });
  }
  return bestScore.overlaps === 0;
}
let ordinaryExportLabelOffsets = new WeakMap();
function ordinaryLabelChartBox(o, point, tex, anchor) {
  const metrics = ordinaryActualLabelMetrics(o, tex),
    scale = tex ? (3 * 96) / 2.54 : state.view.scale,
    font = 12 * (tex ? 10 / 9 : 1),
    width = metrics ? metrics.width / scale : (String(o.label).length * font * 0.58 + 12) / scale,
    height = metrics ? metrics.height / scale : (font * 1.35) / scale,
    box = {
      x0: point.x,
      x1: point.x + width,
      y0: point.y - height,
      y1: point.y + (font * 0.25) / scale,
    };
  if (anchor === 'east') {
    box.x0 -= width;
    box.x1 -= width;
  }
  return box;
}
function chooseOrdinaryTikZLabelPlacement(o, r, tex) {
  const base = labelPoint(r);
  if (!base) return null;
  const obstacles = measurementScreenObstacles(o, tex, state.view.model),
    current = objectLabelOffset(o),
    currentPoint = H.add(
      base,
      H.C(
        (Math.cos(current.angle) * current.dist) / state.view.scale,
        (-Math.sin(current.angle) * current.dist) / state.view.scale
      )
    ),
    currentAnchor = current.angle > 0.35 ? 'west' : current.angle < -0.35 ? 'east' : null,
    currentBox = placementScreenBox(ordinaryLabelChartBox(o, currentPoint, tex, currentAnchor)),
    currentScore = measurementCandidateScore(currentBox, obstacles, o, null);
  if (currentScore === 0) return current;
  const candidates = [];
  for (const angle of [current.angle, ...Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)]) {
    for (const dist of [current.dist, 7, 10, 14, 18, 24, 32, 40, 48]) {
      const point = H.add(
          base,
          H.C(
            (Math.cos(angle) * dist) / state.view.scale,
            (-Math.sin(angle) * dist) / state.view.scale
          )
        ),
        anchor = Math.cos(angle) > 0.35 ? 'west' : Math.cos(angle) < -0.35 ? 'east' : null,
        box = placementScreenBox(ordinaryLabelChartBox(o, point, tex, anchor));
      candidates.push({ angle, dist, score: measurementCandidateScore(box, obstacles, o, null) });
    }
  }
  candidates.sort((a, b) => a.score - b.score || a.dist - b.dist);
  return candidates[0] || null;
}
let measurementExportPlacementScale = null,
  measurementExportPlacements = new WeakMap();
function measurementTikZWidthCentimetres(text) {
  const value = String(text || '').trim(),
    relative = /^(\d+(?:\.\d+)?)\\{1,2}(?:line|text)width$/.exec(value);
  if (relative) return (Number(relative[1]) * 345 * 2.54) / 72.27;
  const match = /^(\d+(?:\.\d+)?)(cm|mm|pt|in)$/.exec(value);
  if (!match) return null;
  const n = Number(match[1]);
  return match[2] === 'cm'
    ? n
    : match[2] === 'mm'
      ? n / 10
      : match[2] === 'pt'
        ? (n * 2.54) / 72.27
        : n * 2.54;
}
function measurementTikZPlacementScale(options, items) {
  if (options.size !== 'width') return (3 * 96) / 2.54;
  const boundary = options.boundary !== false,
    width = measurementTikZWidthCentimetres(options.width || '0.6\\\\textwidth'),
    margin = measurementTikZWidthCentimetres(options.margin || '2mm'),
    box = tikzExportContentBox(state.view.model, boundary, items),
    span = box.x1 - box.x0;
  if (width === null || margin === null || !(span > 0)) return null;
  const hasOrbitalRing =
      ['disk', 'klein'].includes(state.view.model) &&
      boundary &&
      items.some((item) => item.orbital),
    usable = width - (boundary ? 0 : 2 * margin),
    scale = usable / (span + (hasOrbitalRing ? 0.1 : 0));
  return scale > 0 ? (scale * 96) / 2.54 : null;
}
function withMeasurementTikZPlacements(scale, makeItems) {
  if (scale === null) return makeItems();
  const previous = state.view.scale;
  measurementExportPlacementScale = scale;
  measurementExportPlacements = new WeakMap();
  ordinaryExportLabelOffsets = new WeakMap();
  try {
    state.view.scale = scale;
    const targets = state.objects
      .filter(
        (o) =>
          o.type === 'measure' &&
          !o.gtriName &&
          o.show &&
          o.visible &&
          layerOK(o) &&
          !o.labelOffset &&
          !o.labelPosition &&
          !o.labelPlacementPending
      )
      .sort((a, b) => {
        const da = measureData(a),
          db = measureData(b),
          wa = measurementActualLabelMetrics(a, da, true)?.width || 0,
          wb = measurementActualLabelMetrics(b, db, true)?.width || 0;
        return wb - wa;
      });
    for (let pass = 0; pass < 3; pass++)
      for (const o of targets) {
        const placement = chooseMeasurementPlacement(o, measureData(o), true);
        if (placement) measurementExportPlacements.set(o, placement.data);
      }
    const ordinaryTargets = state.objects.filter(
      (o) =>
        o.label &&
        !['measure', 'text', 'gtri', 'isometry'].includes(o.type) &&
        o.visible &&
        layerOK(o)
    );
    for (let pass = 0; pass < 3; pass++)
      for (const o of ordinaryTargets) {
        const placement = chooseOrdinaryTikZLabelPlacement(o, worldResult(resolve(o.id)), true);
        if (placement) ordinaryExportLabelOffsets.set(o, placement);
      }
    const jointTargets = [...targets, ...ordinaryTargets];
    if (jointTargets.length > 3 && measurementExportOverlapCount(jointTargets) > 0)
      optimizeMeasurementTikZPlacements(jointTargets);
    return makeItems();
  } finally {
    state.view.scale = previous;
    measurementExportPlacementScale = null;
  }
}
