function gtriFootLegTargets(controller, marker) {
  if (!controller || controller.type !== 'gtri' || !controller.solution) return null;
  const parts = /^right-angle-([0-9]+)-([0-9]+)$/.exec(marker.partKey || '');
  if (!parts) return null;
  const f = GTRI.figure(controller.solution),
    i = Number(parts[1]),
    line = Number(parts[2]),
    feet = f.feet[i] || [],
    foot = feet.find((x) => x.line === line),
    otherFoot = feet.find((x) => x.line !== line),
    side = f.sides[line],
    next =
      foot &&
      side &&
      [side.a, side.b].find((q) => q && Math.hypot(q.x - foot.point.x, q.y - foot.point.y) > 1e-7);
  return foot && otherFoot && next ? [otherFoot.point, next] : null;
}
function gtriFootSideTangent(g, at, target) {
  if (!g || !at || !target) return null;
  const samples = H.sampleGeodesic(g, 256);
  if (samples.length < 2) return g.diameter ? H.unit(H.sub(target, at)) : null;
  const footIndex = nearestIndex(samples, at),
    targetIndex = nearestIndex(samples, target);
  if (footIndex === targetIndex) return GTRIDiagram.diskCarrierTangent(g, at, target);
  const direction = targetIndex > footIndex ? 1 : -1,
    alongSide = samples[footIndex + direction];
  return GTRIDiagram.diskCarrierTangent(g, at, alongSide);
}
// Return the other defining point when a drawn piece starts or ends at the vertex.
function anglePieceOtherPoint(r, at) {
  if (!r?.geo) return null;
  const near = (a, b) => a && H.abs(H.sub(a, b)) < 1e-7;
  if (near(r.from, at)) return r.kind === 'ray' ? r.through || r.to : r.to;
  if (near(r.to, at)) return r.from;
  return null;
}
// Exact tangents of orthogonal circles and diameters. Shared endpoints use the drawn
// direction toward the other point; crossings retain the acute-angle convention.
function exactAngleTangents(rs, at) {
  const targets = rs.map((r) => anglePieceOtherPoint(r, at)),
    tangents = rs.map((r, i) => H.tangentAt(r.geo, at, targets[i] || r.geo.endpoints[1])),
    angle = (u, v) => Math.acos(Math.max(-1, Math.min(1, H.dot(u, v) / (H.abs(u) * H.abs(v))))),
    directed = targets.findIndex(Boolean);
  if (directed < 0) {
    if (angle(tangents[0], tangents[1]) > Math.PI / 2) tangents[1] = H.neg(tangents[1]);
  } else {
    for (let i = 0; i < tangents.length; i++)
      if (i !== directed && !targets[i] && angle(tangents[directed], tangents[i]) > Math.PI / 2)
        tangents[i] = H.neg(tangents[i]);
  }
  return tangents;
}
function gtriAngleTangents(o, at, tangents) {
  if (!o.groupId || tangents.length !== 2) return tangents;
  const controller = objectById(o.groupId),
    area =
      controller && state.objects.find((x) => x.groupId === controller.id && x.partKey === 'area');
  if (!area) return tangents;
  const points = resolve(area.id).points.filter((z) => H.abs(z) < 1 - 1e-7),
    target = centroid(points.length ? points : resolve(area.id).points),
    dir = H.unit(H.sub(target, at));
  if (H.abs(dir) < 0.5) return tangents;
  let best = tangents,
    bestScore = -Infinity;
  for (const mask of [0, 1, 2, 3]) {
    const u = mask & 1 ? H.neg(tangents[0]) : tangents[0],
      v = mask & 2 ? H.neg(tangents[1]) : tangents[1],
      bisector = H.unit(H.add(u, v)),
      score = H.dot(bisector, dir);
    if (score > bestScore) {
      bestScore = score;
      best = [u, v];
    }
  }
  return best;
}
const gtriAngleLegLengthCache = new WeakMap();
function gtriAngleLegLengths(o, at) {
  if (!at) return [];
  const cached = gtriAngleLegLengthCache.get(o);
  if (cached) {
    const controller = o.groupId && objectById(o.groupId);
    if (
      controller?.type === 'gtri' &&
      controller.solution &&
      cached.revision === (controller.gtriRevision || 0) &&
      cached.transform === (controller.transform || null) &&
      cached.partKey === o.partKey &&
      cached.targets === (o.geoLegTargets || null) &&
      cached.solution === controller.solution
    )
      return cached.value;
  }

  const controller = o.groupId && objectById(o.groupId);
  if (!controller || controller.type !== 'gtri' || !controller.solution) return [];
  const f = GTRI.figure(controller.solution),
    T = controller.transform || gtriIdentity(),
    targets = [];
  if (o.geoLegTargets) {
    if (o.geoLegTargets.some((q) => !q) || o.geoLegTargets.length !== 2) return [];
    targets.push(...o.geoLegTargets.map((q) => gtriApply(T, q)));
  } else if (/^angle\d$/.test(o.partKey || '')) {
    const k = Number(o.partKey.slice(5)),
      point = f.points[k];
    if (!point) return [];
    for (const side of f.sides) {
      const ends = [side.a, side.b],
        incident = ends.findIndex((q) => q && Math.hypot(q.x - point.x, q.y - point.y) <= 1e-8);
      if (incident >= 0) targets.push(gtriApply(T, ends[1 - incident]));
    }
  } else return [];
  const curves = o.parents.map((id) => resolve(id));
  if (targets.length !== 2 || curves.length !== 2 || curves.some((r) => !r.geo)) return [];
  const value = targets.map((target, i) => {
    const path = H.geodesicSegmentSamples(curves[i].geo, at, target, 64);
    return path.slice(1).reduce((sum, q, j) => sum + H.abs(H.sub(q, path[j])), 0);
  });
  gtriAngleLegLengthCache.set(o, {
    revision: controller.gtriRevision || 0,
    transform: controller.transform || null,
    partKey: o.partKey,
    targets: o.geoLegTargets || null,
    solution: controller.solution,
    value,
  });
  return value;
}
const GTRI_LABEL_TARGET_LIMIT = 2,
  gtriLabelPlacementCaches = new WeakMap(),
  gtriTextMetricCache = new Map();
function gtriLabelTargetDistance(p, path) {
  if (!path?.length) return 0;
  let best = Infinity;
  for (const q of path) best = Math.min(best, H.dist(p, q));
  return best;
}
function gtriLabelWithinReach(p, path) {
  if (!path?.length) return true;
  // Poincare distance is never smaller than the Euclidean chord distance. Use
  // the cheap lower bound before the full hyperbolic sample scan.
  let squared = Infinity;
  for (const q of path) squared = Math.min(squared, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
  return squared > GTRI_LABEL_TARGET_LIMIT ** 2
    ? false
    : gtriLabelTargetDistance(p, path) <= GTRI_LABEL_TARGET_LIMIT;
}
let gtriTextMetricProbe = null;
function gtriTextMetrics(o, custom, d, font, scale, fontScale = 1, wrapped = false, paper = false) {
  const text = custom?.text || gtriPlainMeasurement(o, d),
    tex =
      (wrapped && o.gtriName ? gtriWrappedMeasurement(o, d) : null) ||
      custom?.tex ||
      gtriTexMeasurement(o, d),
    key = JSON.stringify([tex, text, font, fontScale, paper, document.fonts?.status]);
  if (gtriTextMetricCache.has(key)) {
    const size = gtriTextMetricCache.get(key);
    return {
      width: size.width / scale,
      height: size.height / scale,
      textWidth: size.textWidth,
      textHeight: size.textHeight,
    };
  }
  const layer = $('labelLayer');
  if (!gtriTextMetricProbe || gtriTextMetricProbe.parentElement !== layer) {
    gtriTextMetricProbe = document.createElement('div');
    gtriTextMetricProbe.className = 'tex-overlay gtri-metric-probe';
    gtriTextMetricProbe.setAttribute('aria-hidden', 'true');
    gtriTextMetricProbe.style.cssText =
      'position:absolute;display:inline-block;white-space:nowrap;left:0;top:0;visibility:hidden;pointer-events:none;transform:none';
    layer.appendChild(gtriTextMetricProbe);
  }
  // Measure under exactly the visible overlay's scoped font rules. A body-level probe misses
  // #labelLayer's inherited KaTeX size and line height and reports a different box.
  gtriTextMetricProbe.style.fontSize = font * fontScale + 'px';
  applyKatex(gtriTextMetricProbe, { tex });
  const box = gtriTextMetricProbe.getBoundingClientRect(),
    // TikZ uses a 10 pt font and its default 3.333 pt inner separation. Convert the
    // CSS measurement to that physical size; the matching minimum node dimensions in
    // the exporter make this reserved box the actual TeX node boundary.
    paperScale = 40 / (3 * font),
    paperInnerSeparation = (2 * (10 / 3) * 96) / 72,
    size = paper
      ? {
          width: Math.max(1, box.width * paperScale + 5 + paperInnerSeparation),
          height: Math.max(1, box.height * paperScale + 2),
          textWidth: (box.width * paperScale) / scale,
          textHeight: (box.height * paperScale) / scale,
        }
      : // One pixel on either side covers small KaTeX/TeX side-bearing differences.
        { width: Math.max(1, box.width + 2), height: Math.max(1, box.height) };
  gtriTextMetricCache.set(key, size);
  if (gtriTextMetricCache.size > 2000)
    gtriTextMetricCache.delete(gtriTextMetricCache.keys().next().value);
  return {
    width: size.width / scale,
    height: size.height / scale,
    textWidth: size.textWidth,
    textHeight: size.textHeight,
  };
}

function gtriWrappedMeasurement(o, d) {
  const [name, value] = gtriTexMeasurement(o, d).slice(1, -1).split(' = ');
  return (
    '$' +
    String.raw`{\def\arraystretch{0.4}\begin{array}{c}\mkern-10mu ` +
    name +
    String.raw`\mkern-10mu\\\mkern-10mu ` +
    value +
    String.raw`\mkern-10mu\end{array}` +
    '}$'
  );
}

function gtriLabelLayout(o, d, tex) {
  if (!o.gtriName || !o.groupId) return null;
  const controller = objectById(o.groupId);
  if (!controller || controller.type !== 'gtri') return null;
  const scale = tex ? (3 * 96) / 2.54 : state.view.scale,
    measures = state.objects.filter(
      (x) => x.groupId === controller.id && x.type === 'measure' && x.gtriName
    ),
    area = state.objects.find((x) => x.groupId === controller.id && x.partKey === 'area'),
    boundary = [],
    softBoundary = [],
    labels = [],
    screenTargets = [];
  for (const x of measures) {
    const data = measureData(x);
    // Only the drawn figure itself is a hard obstacle. In particular, a side's
    // unbounded carrier may cross an ordinary label beside that side.
    if (data.path?.length > 1) boundary.push(data.path);
    if (data.segments) for (const path of data.segments) if (path.length > 1) boundary.push(path);
    if (data.kind === 'angle' && x.show && x.visible && layerOK(x))
      for (const path of angleDecorationPaths(
        data,
        x.rightAngleMark,
        usesRightAngleSquare(x, data),
        gtriRightAngleHidden(x, data)
      ))
        if (path.length > 1) boundary.push(path);
    const custom = measurementCustomLabel(x, data),
      text = custom?.text || gtriPlainMeasurement(x, data),
      font = annotationPaint(x).labelSize || 12,
      paperMetrics = gtriTextMetrics(x, custom, data, font, (3 * 96) / 2.54, 1, false, true),
      metrics = tex ? paperMetrics : gtriTextMetrics(x, custom, data, font, scale),
      screenMetrics = gtriTextMetrics(x, custom, data, font, state.view.scale),
      position = x.labelOffset
        ? (() => {
            const f = measurementLabelFrame(x, data);
            return H.add(
              f.origin,
              H.add(H.scale(f.u, x.labelOffset.x), H.scale(f.v, x.labelOffset.y))
            );
          })()
        : x.labelPosition || null;
    if (data.kind === 'length' && Number.isFinite(data.value) && data.path?.length > 1)
      screenTargets.push({ key: x.partKey, kind: 'length', path: data.path });
    if (data.kind === 'angle' && Number.isFinite(data.value))
      screenTargets.push({ key: x.partKey, kind: 'angle', path: data.arc?.[0] || [], at: data.at });
    labels.push({
      key: x.partKey,
      targetKey: x.partKey,
      kind: data.kind === 'angle' ? 'angle' : 'length',
      at: data.at,
      tangents: data.tangents,
      arcRadius: data.arcRadius,
      arc: data.arc?.[0] || null,
      path: data.path,
      angleAnchorPath:
        data.kind === 'angle'
          ? angleDecorationPaths(
              data,
              x.rightAngleMark,
              usesRightAngleSquare(x, data),
              gtriRightAngleHidden(x, data)
            )[0] ||
            data.arc?.[0] ||
            null
          : null,
      // Each output is searched at its own size: the 3 cm paper disk makes text about four
      // times larger relative to the disk than the screen does, and reserving the paper box on
      // screen left no room beside the sides.
      width: metrics.width,
      height: metrics.height,
      paperWidth: paperMetrics.width,
      paperHeight: paperMetrics.height,
      paperTextWidth: paperMetrics.textWidth,
      paperTextHeight: paperMetrics.textHeight,
      screenWidth: screenMetrics.width,
      screenHeight: screenMetrics.height,
      gap: (0.6 * 96) / 25.4 / scale,
      visible: !!(x.show && x.visible && layerOK(x) && data.kind !== 'unsupported'),
      position,
      allowOutside: data.value === Infinity,
      targetDistance:
        data.value !== Infinity && !position
          ? (p) => gtriLabelTargetDistance(p, data.kind === 'angle' ? data.arc?.[0] : data.path)
          : null,
      withinReach:
        data.value !== Infinity && !position
          ? (p) => gtriLabelWithinReach(p, data.kind === 'angle' ? data.arc?.[0] : data.path)
          : null,
      resize: (fontScale, wrap) => {
        const wrapped = wrap && !custom,
          paper = gtriTextMetrics(x, custom, data, font, (3 * 96) / 2.54, fontScale, wrapped, true),
          screen = tex ? paper : gtriTextMetrics(x, custom, data, font, scale, fontScale, wrapped);
        return {
          fontScale,
          wrapped,
          rotation: 0,
          width: screen.width,
          height: screen.height,
          paperWidth: paper.width,
          paperHeight: paper.height,
          screenWidth: screen.width,
          screenHeight: screen.height,
        };
      },
    });
  }
  for (const marker of state.objects.filter(
    (x) =>
      x.groupId === controller.id &&
      x.type === 'rightAngleMarker' &&
      x.show &&
      x.visible &&
      layerOK(x)
  )) {
    const data = measureData(marker);
    for (const path of angleDecorationPaths(
      data,
      marker.rightAngleMark,
      true,
      gtriRightAngleHidden(marker, data)
    ))
      if (path.length > 1) boundary.push(path);
  }
  // Prefer avoiding the thin carrier extensions, but do not sacrifice an ordinary
  // full-size position beside a side merely because its carrier continues onwards.
  for (const carrier of state.objects.filter(
    (x) => x.groupId === controller.id && x.type === 'geodesic' && x.visible && layerOK(x)
  )) {
    const geo = resolve(carrier.id)?.geo;
    if (geo) softBoundary.push(H.sampleGeodesic(geo, 64));
  }
  // All finite automatic labels are bounded. An infinite measurement or a
  // deliberate user position keeps its established unconstrained behaviour.
  const bounded = true,
    stageOneGrid = measures
      .filter((x) => x.show && x.visible && layerOK(x))
      .every((x) => !String(x.label || '').trim()),
    key = JSON.stringify({
      fontStatus: document.fonts?.status,
      stageOneGrid,
      model: state.view.model,
      crossed: !!controller.crossed,
      labels,
      boundary,
      softBoundary,
      bounded,
      allOutside: ['disk', 'klein'].includes(state.view.model),
      orbitalBoundary: tex && ['disk', 'klein'].includes(state.view.model),
    });
  // The export keeps each label where the screen shows it whenever its paper-size box fits
  // there; only labels that do not fit at paper size are placed afresh.
  let preferred = null;
  if (tex) {
    const screen = gtriLabelLayout(o, d, false);
    preferred = {};
    for (const entry of screen?.placed || [])
      if (!entry.custom && !entry.label.position)
        preferred[entry.label.key] = {
          p: entry.p,
          stage: entry.stage,
          fontScale: entry.fontScale,
          wrapped: entry.wrapped,
          leader: entry.leader || null,
        };
  }
  const cacheKey = preferred ? JSON.stringify({ key, preferred }) : key;
  let perMode = gtriLabelPlacementCaches.get(controller);
  if (!perMode) gtriLabelPlacementCaches.set(controller, (perMode = {}));
  let cached = perMode[tex ? 'paper' : 'screen'];
  if (!cached || cached.key !== cacheKey) {
    const vertices = area ? resolve(area.id).points.filter((q) => H.abs(q) < 1 - 1e-8) : [],
      carrierCrossings = [],
      carriers = [0, 1, 2].map((i) => {
        const carrier = state.objects.find(
          (x) => x.groupId === controller.id && x.partKey === 'g' + i
        );
        return carrier && resolve(carrier.id)?.geo;
      });
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++) {
        if (!carriers[i] || !carriers[j]) continue;
        const q = H.geodesicIntersection(carriers[i], carriers[j]);
        if (q && H.abs(q) < 1 - 1e-8 && !carrierCrossings.some((p) => H.abs2(H.sub(p, q)) < 1e-18))
          carrierCrossings.push(q);
      }
    const placementInput = {
      crossed: !!controller.crossed,
      clipToBoundary: bounded,
      bounded,
      shortLeaders: stageOneGrid,
      stageOneGrid,
      pathGapPx: 0.05,
      skipPathCrossings: true,
      charts: state.view.model === 'klein' ? [{ key: 'klein', map: H.klein }] : [],
      labels,
      boundary,
      softBoundary,
      screenTargets: screenTargets.map((target) => ({
        ...target,
        path: target.path?.map(toScreen),
        at: target.at ? toScreen(target.at) : null,
      })),
      screenCarriers: softBoundary.map((path) => path.map(toScreen)),
      screenBox: (p, label) => {
        // The searched size in screen pixels (paper boxes scaled alike for TikZ).
        const at = toScreen(p),
          safety = tex ? 0.003 * state.view.scale : 0,
          width = label.width * state.view.scale + 2 * safety,
          height = label.height * state.view.scale + 2 * safety;
        return {
          x0: at.x - width / 2,
          x1: at.x + width / 2,
          y0: at.y - height / 2,
          y1: at.y + height / 2,
        };
      },
      vertices,
      crossings: [],
      preferred,
      allOutside: ['disk', 'klein'].includes(state.view.model),
      orbitalBoundary: tex && ['disk', 'klein'].includes(state.view.model),
      orbitalPaper: tex,
      orbitalGap: (0.6 * 96) / 25.4 / scale,
    };
    cached = { key: cacheKey, layout: GTRIDiagram.placeLabels(placementInput) };
    perMode[tex ? 'paper' : 'screen'] = cached;
  }
  return cached.layout;
}
function gtriLabelPlacement(o, d, tex) {
  return gtriLabelLayout(o, d, tex)?.positions[o.partKey] || null;
}
