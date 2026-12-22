// ---- Measurements: the panel, their live values, and their annotations on the figure ----
// A measured value and everything needed to annotate it, from the parents' resolutions.
function measureData(o) {
  if (o.type === 'image' && o.sourceType === 'measure') return resolve(o.id).data;
  const rs = o.parents.map((id, i) =>
    o.staticPoints?.[i] ? { kind: 'point', point: o.staticPoints[i] } : resolve(id)
  );
  const kind = measureKind(rs, o.mode || 'auto');
  const labels = o.parents.map((id, index) => measureLabelOf(id, o, index));
  const out = { kind, labels, value: null, detail: null };
  if (kind === 'distance' || kind === 'pointGeo') {
    const p = rs.find((r) => r.point),
      q = rs.find((r) => !r.point);
    if (q && q.geo) {
      const d = H.pointToGeodesic(p.point, q.geo);
      out.value = d.distance;
      out.perp = [p.point, d.foot];
      out.anchor = H.lerp(p.point, d.foot, 0.5);
    } else if (kind === 'distance' && rs[0].point && rs[1].point) {
      out.value = H.dist(rs[0].point, rs[1].point);
      out.segment = [rs[0].point, rs[1].point];
      out.anchor = centroid([rs[0].point, rs[1].point]);
    } else out.kind = 'unsupported';
  } else if (
    kind === 'geoGeo' ||
    (kind === 'distance' && rs.length === 2 && rs.every((r) => r && r.geo))
  ) {
    const cp = H.commonPerpendicular(rs[0].geo, rs[1].geo);
    out.value = cp.distance;
    if (cp.geodesic) {
      out.segments = [H.geodesicSegmentSamples(cp.geodesic, cp.feet[0], cp.feet[1], 24)];
      out.anchor = H.lerp(cp.feet[0], cp.feet[1], 0.5);
      out.note = 'no common perpendicular (' + cp.kind + ')';
    } else {
      out.note = 'no common perpendicular (' + cp.kind + ')';
      out.anchor = H.C();
    }
  } else if (kind === 'angle') {
    let v = null,
      at = null;
    if (rs.length === 3 && rs.every((r) => r.point)) {
      const toward0 = rs[0].point,
        at0 = rs[1].point,
        toward1 = rs[2].point,
        g0 = H.geodesicFromPoints(at0, toward0),
        g1 = H.geodesicFromPoints(at0, toward1),
        t0 = H.tangentAt(g0, at0, toward0),
        t1 = H.tangentAt(g1, at0, toward1),
        a = H.dot(t0, t1) / (H.abs(t0) * H.abs(t1));
      v = Math.acos(Math.max(-1, Math.min(1, a)));
      at = at0;
      out.tangents = [t0, t1];
    } else if (rs.length === 3) {
      const at0 = rs.find((r) => r.point).point,
        curves = rs.filter((r) => !r.point),
        ts = curves.map((r) => curveTangent(r, at0));
      v = Math.acos(Math.max(-1, Math.min(1, H.dot(ts[0], ts[1]) / (H.abs(ts[0]) * H.abs(ts[1])))));
      at = at0;
    } else {
      const g = rs[0].geo,
        h = rs[1].geo,
        x = H.geodesicIntersection(g, h);
      // meet inside the disk (the centre counts)
      if (x && !(H.abs(x) > 1 - 1e-7)) {
        const tang = (gz) => {
          const sa = H.sampleGeodesic(gz, 64);
          let i = 0,
            best = Infinity;
          for (let k = 0; k < sa.length; k++) {
            const d2 = H.abs(H.sub(sa[k], x));
            if (d2 < best) {
              best = d2;
              i = k;
            }
          }
          return H.unit(H.sub(sa[Math.min(sa.length - 1, i + 2)], sa[Math.max(0, i - 2)]));
        };
        const t1 = tang(g),
          t2 = tang(h);
        v = Math.acos(Math.max(-1, Math.min(1, H.dot(t1, t2) / (H.abs(t1) * H.abs(t2)))));
        v = Math.min(v, Math.PI - v);
        at = x;
      }
    }
    if (v === null) out.kind = 'unsupported';
    else {
      out.value = v;
      out.at = at;
      out.anchor = at;
      // each tangent from the geodesic's own parametrisation, pointing away from the vertex (an arc is drawn there)
      if (!rs.every((r) => r.point))
        out.tangents = rs
          .filter((r) => r.geo)
          .map((r) => {
            const sa = H.sampleGeodesic(r.geo, 64);
            const q = H.C(at.x + 1e-6, at.y);
            let i = 0,
              best = Infinity;
            for (let k = 0; k < sa.length; k++) {
              const d2 = H.abs(H.sub(sa[k], at));
              if (d2 < best) {
                best = d2;
                i = k;
              }
            }
            return H.unit(H.sub(sa[Math.min(sa.length - 1, i + 2)], sa[Math.max(0, i - 2)]));
          });
      out.tangents = directedAngleTangents(o, at, out.tangents);
      out.tangents = gtriAngleTangents(o, at, out.tangents);
      if (o.angleOrder === 'ccw') {
        const [t0, t1] = out.tangents,
          rotation = Math.atan2(H.cross(t0, t1), H.dot(t0, t1));
        out.value = rotation < 0 ? rotation + 2 * Math.PI : rotation;
      }
      out.angleOrder = o.angleOrder || null;
      out.arcRadiusMm = angleArcRadiusMm(o);
      out.arcRadius = out.arcRadiusMm / 30;
      out.arc = angleArc(at, out.tangents, out.arcRadius, out.angleOrder);
    }
  } else if (kind === 'area') {
    const v = rs[0].points;
    out.value = H.polygonArea(v);
    out.perimeter = H.polygonPerimeter(v);
    out.sum = H.polygonAngles(v).reduce((a, b) => a + b, 0);
    out.anchor = centroid(v.filter((q) => H.abs(q) < 1));
    out.points = v;
  } else if (kind === 'length') {
    const r = rs[0],
      a = r.from || (r.geo && r.geo.endpoints[0]),
      b = r.to || (r.geo && r.geo.endpoints[1]);
    if (r.kind === 'ray') {
      out.value = Infinity;
      out.segment = [r.from, r.to];
      out.anchor = centroid([r.from, r.to]);
      out.path = r.points;
    } else if (r.geo && a && b) {
      out.value = H.dist(a, b);
      out.segment = [a, b];
      out.anchor = centroid([a, b]);
      out.path = H.geodesicSegmentSamples(r.geo, a, b, 24);
    } else if (r.points) {
      out.value = H.polygonPerimeter(r.points);
      out.anchor = centroid(r.points);
      out.points = r.points;
    } else out.kind = 'unsupported';
  }
  if (out.kind === 'angle' && (o.gtriName || o.type === 'rightAngleMarker')) {
    const lengths = gtriAngleLegLengths(o, out.at);
    if (lengths.length === 2 && lengths.every((length) => Number.isFinite(length) && length > 0)) {
      out.rightLegLengths = lengths;
      out.squareLegLimit = Math.min(out.arcRadius * 0.7, 0.4 * lengths[0], 0.4 * lengths[1]);
      out.arcRadius = Math.min(out.arcRadius, 0.4 * lengths[0], 0.4 * lengths[1]);
      out.arc = angleArc(out.at, out.tangents, out.arcRadius, out.angleOrder);
    }
  }
  if (o.gtriValue !== undefined) out.value = o.gtriValue;
  if (o.type === 'rightAngleMarker' && out.kind === 'angle') {
    // The shared Gram construction makes these feet orthogonal exactly. Don't replace
    // that fact with a coarse sampled intersection or tangent approximation.
    out.value = Math.PI / 2;
    if (o.geoFoot) {
      const controller = o.groupId && objectById(o.groupId),
        at = controller ? gtriApply(controller.transform || gtriIdentity(), o.geoFoot) : o.geoFoot;
      out.at = at;
      out.anchor = at;
      const targets = o.geoLegTargets || gtriFootLegTargets(controller, o),
        transform = controller.transform || gtriIdentity();
      out.tangents = o.parents.map((id, i) => {
        const g = resolve(id).geo;
        return targets
          ? gtriFootSideTangent(g, at, gtriApply(transform, targets[i]))
          : H.tangentAt(g, at, g.endpoints[1]);
      });
      if (!targets) out.tangents = gtriAngleTangents(o, at, out.tangents);
    }
  }
  return out;
}
// A perpendicular foot is a vertex of the truncated polygon, including either lobe of a
// crossed figure. Its legs follow the finite sides, not a carrier orientation or a
// centroid chosen using the convention for an uncrossed figure.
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
// Point-defined curves pick the ray toward the named vertex of the construction,
// not the arbitrary orientation of the sampled geodesic. Other angle measurements keep their old sector.
function directedAngleTangents(o, at, fallback) {
  const curves = o.parents.map((id) => objectById(id)).filter((g) => g && g.type === 'geodesic');
  if (curves.length !== 2) return fallback;
  const out = [];
  for (const g of curves) {
    if (g.parents.length !== 2) return fallback;
    const a = resolve(g.parents[0]) && resolve(g.parents[0]).point,
      b = resolve(g.parents[1]) && resolve(g.parents[1]).point;
    if (!a || !b) return fallback;
    const da = H.dist(a, at),
      db = H.dist(b, at);
    if (da < 1e-8 === db < 1e-8) return fallback;
    const other = da < 1e-8 ? b : a,
      carrier = resolve(g.id).geo;
    // The carrier is an orthogonal circle or a diameter, so its exact tangent needs no sampling.
    let tangent = carrier.diameter
      ? H.unit(H.sub(carrier.endpoints[1], carrier.endpoints[0]))
      : H.unit(H.perp(H.sub(at, carrier.c)));
    if (H.dot(tangent, H.sub(other, at)) < 0) tangent = H.scale(tangent, -1);
    out.push(tangent);
  }
  return out;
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
      orbitalBoundary: ['disk', 'klein'].includes(state.view.model),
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
      orbitalBoundary: ['disk', 'klein'].includes(state.view.model),
      orbitalPaper: tex,
      orbitalGap: (0.6 * 96) / 25.4 / scale,
    };
    const legacyLayout = GTRIDiagram.placeLabels({
      ...placementInput,
      allOutside: false,
      orbitalBoundary: tex && ['disk', 'klein'].includes(state.view.model),
    });
    const fitsInside = legacyLayout.placed.every((entry) => {
      if (entry.custom || entry.label.position) return true;
      if (entry.orbital || entry.leader || entry.exception || entry.wrapped) return false;
      if (entry.stage > 2 || entry.fontScale !== 1) return false;
      const box = entry.box.modelBoxes?.[0]?.box || entry.box;
      return [
        [box.x0, box.y0],
        [box.x0, box.y1],
        [box.x1, box.y0],
        [box.x1, box.y1],
      ].every(([x, y]) => Math.hypot(x, y) <= 1 + 1e-8);
    });
    cached = {
      key: cacheKey,
      layout: fitsInside ? legacyLayout : GTRIDiagram.placeLabels(placementInput),
    };
    perMode[tex ? 'paper' : 'screen'] = cached;
  }
  return cached.layout;
}
function gtriLabelPlacement(o, d, tex) {
  return gtriLabelLayout(o, d, tex)?.positions[o.partKey] || null;
}

function labelDisplay(o) {
  const specific = o && o.valueDisplay;
  return specific === 'decimal' || specific === 'exact'
    ? specific
    : state.valueLabels === 'decimal'
      ? 'decimal'
      : 'exact';
}
// The text the panel and the annotation show.
// A measurement's text with its maths in $...$: what the figure and the panel show with symbols (π, ∠, ∞) is
// \pi, \angle, \infty in LaTeX, and a name (d(A,B)) is \operatorname{d}(A,B). Names are built here, not rewritten.
// The plain-value path: panel rows and status line keep plain text (spaces and Unicode included). angles are shown
// in degrees-style decimals along with the other exact readings, never as a \frac in the status line.
function gtriPlainMeasurement(o, d, decimals = state.decimals) {
  const value =
    d.kind === 'angle'
      ? formatAngle(d.value, decimals, state.angleUnit).text
      : Number.isFinite(d.value)
        ? Number(d.value).toFixed(decimals)
        : '∞';
  return `${o.gtriName} = ${value}`;
}
function gtriTexMeasurement(o, d, decimals = state.decimals) {
  const i = GTRI_VERTEX_NAMES.indexOf(o.gtriName),
    name = i >= 0 ? GTRI_TEX_NAMES[i] : o.gtriName,
    value =
      d.kind === 'angle'
        ? formatAngle(d.value, decimals, state.angleUnit).body
        : Number.isFinite(d.value)
          ? Number(d.value).toFixed(decimals)
          : '\\infty';
  return `$${name} = ${value}$`;
}
function measurementCustomLabel(o, d) {
  const text = String(o.label || '').trim();
  if (!text) return null;
  const vertex = GTRI_VERTEX_NAMES.indexOf(o.gtriName),
    math =
      vertex >= 0 && text === o.gtriName
        ? GTRI_TEX_NAMES[vertex]
        : text.replace(/^\$([\s\S]*)\$$/, '$1');
  if (!o.annotateName) return { text, tex: '$' + math + '$' };
  const value = annotationText(
    null,
    d.kind,
    d.value,
    state.decimals,
    null,
    state.angleUnit,
    labelDisplay(o)
  );
  return { text: text + ' = ' + value.text, tex: '$' + math + ' = ' + value.body + '$' };
}
function measureText(o, d, decimals = state.decimals) {
  if (d.kind === 'area')
    return `area = ${annotationText(null, 'area', d.value, decimals, null, state.angleUnit, labelDisplay(o)).text} (perimeter ${Number.isFinite(d.perimeter) ? d.perimeter.toFixed(decimals) : '∞'}, ∠sum ${Number.isFinite(d.sum) ? formatAngle(d.sum, decimals, state.angleUnit).text : '∞'})`;
  if (d.value === null || !Number.isFinite(d.value)) return d.note || 'unsupported selection';
  return o.gtriName
    ? gtriPlainMeasurement(o, d, decimals)
    : `${measurementName(d.kind, d.labels)} = ${annotationText(null, d.kind, d.value, decimals, null, state.angleUnit, labelDisplay(o)).text}`;
}
// An exact value as LaTeX maths when it is exact, else a decimal; π/3 and ∞ use the maths font too.
function texExact(v, decimals = state.decimals) {
  if (!Number.isFinite(v)) return v === Infinity ? '$\\infty$' : String(v);
  const t = exactTex(v, decimals);
  return exactValue(v) ? (t === 'π' ? '$\\pi$' : '$' + t + '$') : t;
}
// What a measurement calls a parent: a point's label, else a short name (g1, g2, P1, ...) from a stable list of
// the scene's non-point objects, in creation order. Hidden helpers describe the defining object instead.
function polygonVertexForMeasurement(measurement) {
  for (const polygon of state.objects.filter((o) => o.type === 'polygon'))
    for (let i = 0; i < polygon.parents.length; i++)
      if (
        polygon.parents[(i + polygon.parents.length - 1) % polygon.parents.length] ===
          measurement.parents[0] &&
        polygon.parents[i] === measurement.parents[1] &&
        polygon.parents[(i + 1) % polygon.parents.length] === measurement.parents[2]
      )
        return { polygon, index: i };
  return null;
}
function measurementObjectName(o) {
  return o?.label || (o ? isoObjectName(o) : '?');
}
function measureLabelOf(id, measurement, index) {
  const x = objectById(id);
  if (!x) return '?';
  if (x.type === 'point') {
    if (x.label) return x.label;
    const vertex = measurement && polygonVertexForMeasurement(measurement);
    if (vertex && x.id === vertex.polygon.parents[vertex.index])
      return `vertex ${vertex.index + 1} of ${measurementObjectName(vertex.polygon)}`;
    const related =
      measurement?.parents.map(objectById).find((o) => o?.type !== 'point') ||
      state.objects.find((o) => o.type !== 'point' && o.parents.includes(id));
    return `endpoint ${index + 1} of ${measurementObjectName(related)}`;
  }
  const same = state.objects.filter((o) => o.type === x.type);
  if (x.type === 'geodesic') return `g${same.indexOf(x) + 1}`;
  if (x.type === 'polygon') return `P${same.indexOf(x) + 1}`;
  if (x.type === 'circle') return `c${same.indexOf(x) + 1}`;
  return x.label || x.type[0].toUpperCase() + same.indexOf(x) + 1;
}
function annotationLabelsForMeasurement(o) {
  if (
    !String(o.label || '').trim() &&
    o.parents.some((id) => {
      const point = objectById(id);
      return point?.type === 'point' && !String(point.label || '').trim();
    })
  )
    return null;
  return measureData(o).labels;
}
function measurementObjects() {
  return state.objects.filter((o) => o.type === 'measure' || o.sourceType === 'measure');
}
function renderMeasurements() {
  const host = $('measureList');
  if (!host) return;
  host.replaceChildren();
  const ms = measurementObjects();
  if (!ms.length) {
    host.innerHTML = '<div class="small">No measurements yet.</div>';
    return;
  }
  for (const o of ms) {
    const d = measureData(o),
      row = document.createElement('div');
    row.className = 'mrow' + (selected.has(o.id) ? ' selected' : '');
    row.dataset.measure = o.id;
    const main = document.createElement('div');
    main.className = 'mrow-main';
    const name = document.createElement('span');
    name.className = 'mname';
    name.title = d.labels.join(', ');
    const n = o.gtriName || measurementName(d.kind, d.labels);
    if (n) name.textContent = n + ' = ';
    else name.style.display = 'none'; // plain text: d(A,B), ∠(g1,g2), area(P1)
    const val = document.createElement('span');
    val.className = 'mval';
    val.textContent = o.gtriName
      ? d.kind === 'angle'
        ? formatAngle(d.value, state.decimals, state.angleUnit).text
        : Number.isFinite(d.value)
          ? Number(d.value).toFixed(state.decimals)
          : '∞'
      : annotationText(
          null,
          d.kind,
          d.value,
          state.decimals,
          null,
          state.angleUnit,
          labelDisplay(o)
        ).text;
    main.append(name, val);
    if (d.kind === 'area') {
      const extra = document.createElement('span');
      extra.className = 'mval small';
      extra.textContent = ` (perimeter ${Number.isFinite(d.perimeter) ? d.perimeter.toFixed(state.decimals) : '∞'}, ∠sum ${Number.isFinite(d.sum) ? formatAngle(d.sum, state.decimals, state.angleUnit).text : '∞'})`;
      main.appendChild(extra);
    }
    const refs = document.createElement('div');
    refs.className = 'small mrefs';
    refs.textContent =
      o.parents
        .map((id) => {
          const x = objectById(id);
          return x ? x.label || x.label || x.id : '?';
        })
        .join(' · ') +
      '  ·  ' +
      (d.kind === 'unsupported' ? 'cannot be measured' : d.kind);
    const tools = document.createElement('div');
    tools.className = 'mtools';
    const show = document.createElement('label');
    show.className = 'mshow';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'measure-show';
    cb.dataset.id = o.id;
    cb.checked = !!o.show;
    cb.title = 'Show this measurement on the figure';
    cb.onchange = () => {
      const b = snapshot();
      o.show = cb.checked;
      commit(b);
    };
    show.append(cb, document.createTextNode(' show'));
    const nm = document.createElement('label');
    nm.className = 'mshow';
    const cb2 = document.createElement('input');
    cb2.type = 'checkbox';
    cb2.className = 'measure-name';
    cb2.dataset.id = o.id;
    cb2.checked = !!o.annotateName;
    cb2.title = 'Show "name = value" instead of the value alone';
    cb2.onchange = () => {
      const b = snapshot();
      o.annotateName = cb2.checked;
      commit(b);
    };
    nm.append(cb2, document.createTextNode(' name'));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'iconbtn measure-del';
    del.dataset.id = o.id;
    del.title = 'Delete this measurement';
    del.setAttribute('aria-label', 'Delete measurement');
    del.textContent = '✕';
    del.onclick = () => {
      const b = snapshot();
      deleteObject(o.id);
      commit(b);
    };
    tools.append(show, nm, del);
    row.append(main, refs, tools);
    row.onclick = (ev) => {
      if (
        ev.target.tagName === 'INPUT' ||
        ev.target.tagName === 'BUTTON' ||
        ev.target.tagName === 'LABEL'
      )
        return;
      selected = new Set([o.id]);
      schedule();
    };
    row.onkeydown = (ev) => {
      if (ev.key === 'Delete') {
        ev.preventDefault();
        const b = snapshot();
        deleteObject(o.id);
        commit(b);
      }
    };
    row.tabIndex = 0;
    host.appendChild(row);
  }
}
// Drags call this: the panel and the shown annotations follow every move.
function refreshMeasurements() {
  renderMeasurements();
}
$('showAllMeasurements').onclick = () => {
  const before = snapshot();
  for (const o of measurementObjects()) o.show = true;
  commit(before);
  message('All measurements are shown on the figure.');
};
// ---- Annotations on the figure ----
function annotationPaint(o) {
  return objectPaint({ style: 'measurement', override: o && o.override });
}
// An annotation's label sits just past its mark: a short offset along the mark's direction (a segment's midpoint,
// an angle's bisector), so two annotations at one vertex do not overlap.
function offsetPast(o, anchor) {
  if (!anchor) return anchor;
  let dir = null;
  if (o.type === 'measure') {
    const d = measureData(o);
    if (d.segment) dir = H.unit(H.sub(d.segment[1], d.segment[0]));
    else if (d.arc) {
      const a0 = d.arc[0],
        a1 = d.arc[d.arc.length - 1];
      dir = H.unit(H.add(H.sub(a0, d.at), H.sub(a1, d.at)));
    } else if (d.path && d.path.length > 2) {
      dir = H.unit(H.sub(d.path[d.path.length - 1], d.path[0]));
    } else if (d.points) {
      dir = H.unit(H.sub(d.anchor, centroid(d.points)));
    }
  } // inside the figure: the label's east anchor stays in
  if (!dir || !(H.abs(dir) > 0.5)) dir = H.C(Math.cos(-Math.PI / 4), Math.sin(-Math.PI / 4));
  const step = 0.07;
  return H.C(anchor.x + dir.x * step, anchor.y + dir.y * step);
}
function drawAnnotation(o, group, d) {
  const paint = annotationPaint(o),
    gtriPlacement =
      o.gtriName && !o.labelOffset && !o.labelPosition
        ? gtriLabelLayout(o, d, false)?.placed.find((entry) => entry.label.key === o.partKey)
        : null,
    gtriFontScale = gtriPlacement?.fontScale || 1;
  const ink = paint.stroke,
    w = paint['stroke-width'] || 0.6; // a measurement's own mark is not a pick target: it spans what it measures, and a click there is a click on that object
  const attrs = {
    class: 'annotation',
    stroke: ink,
    'stroke-width': w,
    'stroke-dasharray': paint['stroke-dasharray'],
    fill: 'none',
  };
  // the annotation's text is LaTeX: the drawing keeps a copy of the source (an export carries it), and what the reader
  // sees is its typesetting, placed over the canvas at the same point
  const labelAt = (s, txt, isTex) => {
    if (!Number.isFinite(s.x)) return;
    const placement = o.gtriName
        ? {
            gapX: 0,
            gapY: 0,
            textAnchor: 'middle',
            baseline: 'central',
            anchor: 'center',
            translateX: '-50%',
            translateY: '-50%',
          }
        : d.at &&
          automaticReflexAngleLabelPlacement(
            o,
            d,
            measurementLabelPoint(o, d, state.view.model, true),
            modelPoint(d.at)
          ),
      x = s.x + (placement?.gapX ?? 6),
      y = s.y + (placement?.gapY ?? -6);
    const t = el(
      'text',
      {
        x,
        y,
        'text-anchor': placement?.textAnchor,
        'dominant-baseline': placement?.baseline,
        fill: ink,
        'font-size': (paint.labelSize || 12) * gtriFontScale,
        transform: gtriPlacement?.rotation ? `rotate(90 ${s.x} ${s.y})` : undefined,
        class: 'label annotation-label measure-label',
        'data-id': o.id,
        'data-owner': o.id,
        'data-label': '1',
        'data-annotation': '1',
      },
      group
    );
    t.textContent = isTex ? String(txt.tex != null ? txt.tex : txt) : String(txt); // what an export carries
    const layer = $('labelLayer');
    if (isTex && layer) {
      const div = document.createElement('div');
      div.className = 'tex-overlay tex-measure';
      div.dataset.id = 'annot-' + o.id;
      div.dataset.measure = '1';
      div.dataset.measureLabel = o.id;
      div.dataset.annotation = '1';
      div.dataset.sx = String(x);
      div.dataset.sy = String(y);
      if (placement) {
        div.dataset.labelAnchor = placement.anchor;
        div.dataset.labelTranslateX = placement.translateX;
        div.dataset.labelTranslateY = placement.translateY;
      }
      div.style.fontSize = (paint.labelSize || 12) * gtriFontScale + 'px';
      if (gtriPlacement?.rotation) div.dataset.labelRotation = '90';
      div.style.color = ink;
      div.title = 'Drag to move the value; double-click to reset its position';
      if (applyKatex(div, { tex: txt.tex != null ? txt.tex : String(txt), color: ink }) === null) {
        t.style.visibility = 'hidden';
        t.style.stroke = 'none';
      }
      layer.appendChild(div);
      bindMeasurementLabel(div, o);
    }
  };
  if (d.kind === 'unsupported') return;
  const shape = [];
  if (d.kind === 'length' && d.path) shape.push(d.path);
  if (d.kind === 'distance' && d.perp)
    shape.push(
      H.geodesicSegmentSamples(H.geodesicFromPoints(d.perp[0], d.perp[1]), d.perp[0], d.perp[1], 24)
    );
  if (d.kind === 'distance' && d.segment)
    shape.push(
      H.geodesicSegmentSamples(
        H.geodesicFromPoints(d.segment[0], d.segment[1]),
        d.segment[0],
        d.segment[1],
        24
      )
    );
  if (d.kind === 'geoGeo' && d.segments) shape.push(...d.segments);
  if (d.kind === 'angle') {
    shape.push(
      ...angleDecorationPaths(
        d,
        paint.marks,
        usesRightAngleSquare(o, d),
        gtriRightAngleHidden(o, d)
      )
    );
  }
  if (d.kind === 'area' && d.points) {
    shape.push(polygonGeodesicOutline(d.points, 'disk'));
  }
  for (const s2 of shape) {
    const dd = pathD(s2, d.kind === 'area', state.view.model === 'klein');
    if (dd)
      el(
        'path',
        {
          ...attrs,
          d: dd,
          class: 'annotation' + (d.kind === 'area' || d.kind === 'angle' ? ' accent' : ''),
          fill: d.kind === 'area' ? ink : 'none',
          'fill-opacity': d.kind === 'area' ? 0.08 : undefined,
        },
        group
      );
  }
  if (gtriPlacement?.leader)
    el(
      'path',
      {
        ...attrs,
        d: gtriPlacement.orbital
          ? gtriPlacement.leader
              .map((p, i) => {
                const s = screenFromModel(p);
                return `${i ? 'L' : 'M'}${s.x.toFixed(2)} ${s.y.toFixed(2)}`;
              })
              .join(' ')
          : pathD(gtriPlacement.leader, false, state.view.model === 'klein'),
        class: 'annotation gtri-label-leader',
        'stroke-width': 0.3,
      },
      group
    );
  if (o.type !== 'rightAngleMarker')
    labelAt(
      measurementLabelPoint(o, d, state.view.model, false, true),
      measurementCustomLabel(o, d) ||
        (o.gtriName
          ? {
              text: gtriPlainMeasurement(o, d),
              tex: gtriPlacement?.wrapped ? gtriWrappedMeasurement(o, d) : gtriTexMeasurement(o, d),
            }
          : {
              text: annotationText(
                null,
                d.kind,
                d.value,
                state.decimals,
                null,
                state.angleUnit,
                labelDisplay(o)
              ).text,
              tex: annotationText(
                o,
                d.kind,
                d.value,
                state.decimals,
                annotationLabelsForMeasurement(o),
                state.angleUnit,
                labelDisplay(o)
              ).tex,
            }),
      true
    );
}
// A small circular arc at a vertex between the two tangents, as a polyline in disk coordinates (Euclidean arc around
// the vertex; the drawing is small, so this reads as an angle mark).
const DEFAULT_ANGLE_ARC_MM = 6;
function angleArcRadiusMm(o) {
  const raw = o.arcRadius === undefined ? state.styles.styles.measurement.arcRadius : o.arcRadius,
    n = typeof raw === 'number' ? raw : val(raw);
  return Number.isFinite(n) ? Math.max(2, Math.min(30, n)) : DEFAULT_ANGLE_ARC_MM;
}
function angleArc(at, tangents, radius = 0.2, order = null) {
  if (!at || !tangents || tangents.length < 2) return [];
  const u = H.unit(tangents[0]),
    v = H.unit(tangents[1]);
  const a0 = Math.atan2(u.y, u.x);
  let delta = Math.atan2(v.y, v.x) - a0;
  delta =
    order === 'ccw'
      ? ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      : Math.atan2(Math.sin(delta), Math.cos(delta));
  const n = Math.max(24, Math.ceil((Math.abs(delta) * 12) / Math.PI)),
    scale = radius;
  return [
    Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + (delta * i) / n;
      const q = H.C(at.x + scale * Math.cos(a), at.y + scale * Math.sin(a));
      return H.abs(q) > 0.999 ? H.scale(q, 0.999 / H.abs(q)) : q;
    }),
  ];
}
function usesRightAngleSquare(o, d) {
  return (
    d.kind === 'angle' && Math.abs(d.value - Math.PI / 2) <= 1e-9 && o.rightAngleMark !== 'arc'
  );
}
function rightAngleMarkerPath(at, tangents, radius, limit) {
  if (!at || !tangents || tangents.length < 2) return [];
  const leg = limit ?? (radius || 0.2) * 0.7,
    a = H.add(at, H.scale(H.unit(tangents[0]), leg)),
    b = H.add(a, H.scale(H.unit(tangents[1]), leg));
  return [a, b, H.add(at, H.scale(H.unit(tangents[1]), leg))];
}
function gtriRightAngleHidden(o, d) {
  const controller = o.groupId && objectById(o.groupId);
  return (
    controller?.type === 'gtri' &&
    controller.rightAngleMarks === false &&
    d.kind === 'angle' &&
    Math.abs(d.value - Math.PI / 2) <= 1e-9
  );
}
function angleDecorationPaths(d, mode, useSquare = false, hidden = false) {
  if (hidden) return [];
  if (useSquare) return [rightAngleMarkerPath(d.at, d.tangents, d.arcRadius, d.squareLegLimit)];
  const base = (d.arc || [])[0] || [];
  if (!base.length) return [];
  if (mode === 'arc2' || mode === 'arc3') {
    const count = mode === 'arc3' ? 3 : 2;
    return Array.from({ length: count }, (_, i) =>
      base.map((z) => H.add(d.at, H.scale(H.sub(z, d.at), 1 + 0.3 * i)))
    );
  }
  if (mode === 'tick1' || mode === 'tick2') {
    const positions = mode === 'tick2' ? [0.43, 0.57] : [0.5],
      len = (d.arcRadius || 0.2) * 0.28;
    return positions.map((f) => {
      const p = base[Math.round(f * (base.length - 1))],
        u = H.unit(H.sub(p, d.at));
      return [H.sub(p, H.scale(u, len)), H.add(p, H.scale(u, len))];
    });
  }
  return [base];
}
// Nine points beyond the arc's fixed radius, at its actual angular midpoint.
function angleLabelPoint(d, ratio = 1) {
  if (!d.at) return d.anchor;
  const branch = d.arc && d.arc.length ? d.arc[0] : [],
    mid = branch[Math.floor(branch.length / 2)];
  if (!mid) return d.anchor;
  const radial = H.unit(H.sub(mid, d.at)),
    gap = ((9 * 2.54) / 72 / 3) * ratio,
    outside = d.angleOrder === 'ccw' && d.value > Math.PI && d.value <= 2 * Math.PI,
    base = (d.arcRadius || 0.2) * (outside ? 1 : ratio) + gap;
  return H.add(d.at, H.scale(radial, base));
}
// A reflex label follows the bisector of its drawn sector, and its box extends away from the vertex. Only new
// counterclockwise reflex angles use this: all other measurements keep the historical west anchor and alignment.
function automaticReflexAngleLabelAnchor(o, d, point, vertex) {
  if (
    !vertex ||
    o.angleOrder !== 'ccw' ||
    o.labelOffset ||
    o.labelPosition ||
    !(d.kind === 'angle' && d.value > Math.PI && d.value <= 2 * Math.PI)
  )
    return null;
  const horizontal = point.x - vertex.x,
    vertical = point.y - vertex.y,
    norm = Math.hypot(horizontal, vertical);
  if (!Number.isFinite(norm) || !(norm > 0)) return null;
  const horizontalAnchor =
    horizontal > norm * 0.38 ? 'west' : horizontal < -norm * 0.38 ? 'east' : '';
  const verticalAnchor = vertical > norm * 0.38 ? 'south' : vertical < -norm * 0.38 ? 'north' : '';
  if (verticalAnchor && horizontalAnchor) return verticalAnchor + ' ' + horizontalAnchor;
  return verticalAnchor || horizontalAnchor || null;
}
function automaticReflexAngleLabelPlacement(o, d, point, vertex) {
  const anchor = automaticReflexAngleLabelAnchor(o, d, point, vertex);
  if (!anchor) return null;
  const right = anchor.includes('west'),
    left = anchor.includes('east'),
    down = anchor.startsWith('north'),
    up = anchor.startsWith('south');
  return {
    anchor,
    gapX: right ? 6 : left ? -6 : 0,
    gapY: down ? 6 : up ? -6 : 0,
    textAnchor: left ? 'end' : right ? 'start' : 'middle',
    baseline: down ? 'hanging' : up ? 'auto' : 'middle',
    translateX: left ? '-100%' : right ? '0' : '-50%',
    translateY: down ? '0' : up ? '-100%' : '-50%',
  };
}
// Default labels keep their paper size. Dragged labels carry {x,y} in the measurement's current Euclidean disk
// frame. The angle bisector turns with either arm; lengths use their segment; areas use their centroid's axes.
function defaultMeasurementLabelPoint(o, d, tex) {
  const gtri = gtriLabelPlacement(o, d, tex);
  if (gtri) return gtri;
  const ratio = tex ? 1 : (3 * 96) / 2.54 / state.view.scale;
  return d.kind === 'angle' ? angleLabelPoint(d, ratio) : offsetPast(o, d.anchor);
}
function measurementLabelFrame(o, d) {
  let origin = d.anchor || H.C(),
    u = H.C(1, 0);
  if (d.kind === 'angle' && d.at) {
    origin = d.at;
    const branch = (d.arc && d.arc[0]) || [];
    if (branch.length > 1) {
      const a = H.unit(H.sub(branch[0], d.at)),
        b = H.unit(H.sub(branch[branch.length - 1], d.at));
      u = H.unit(H.add(a, b));
      if (!(H.abs(u) > 0.5)) u = a;
    }
  } else {
    let ends =
      d.segment ||
      d.perp ||
      (d.segments &&
        d.segments[0] && [d.segments[0][0], d.segments[0][d.segments[0].length - 1]]) ||
      (d.path && d.path.length > 1 && [d.path[0], d.path[d.path.length - 1]]);
    if (ends) u = H.unit(H.sub(ends[1], ends[0]));
  }
  if (!(H.abs(u) > 0.5)) u = H.C(1, 0);
  return { origin, u, v: H.perp(u) };
}
function measurementLabelOffsetFromPoint(o, d, p) {
  const f = measurementLabelFrame(o, d),
    q = H.sub(p, f.origin);
  return { x: H.dot(q, f.u), y: H.dot(q, f.v) };
}
function estimatedLabelBox(o, d, p, tex, extra = 0) {
  const text = o.gtriName ? o.gtriName : measureText(o, d),
    font =
      o.style === 'measurement' || o.type === 'measure' ? annotationPaint(o).labelSize || 12 : 12,
    scale = tex ? (3 * 96) / 2.54 : state.view.scale,
    w = (String(text).length * font * 0.58 + 12) / scale,
    h = (font * 1.35) / scale;
  return {
    x0: p.x - extra,
    x1: p.x + w + extra,
    y0: p.y - h - extra,
    y1: p.y + (font * 0.25) / scale + extra,
  };
}
function avoidDefaultLabelCollision(o, d, p, tex) {
  if (o.labelOffset || o.labelPosition) return p;
  // Rechecking the same earlier measurement multiplies exponentially with the number of labels.
  // Memoize only inside this top-level placement so scene edits and later renders start fresh.
  const collisionCache = new Map();
  const placeLabel = (o, d, p, tex) => {
    const key = o.id + ':' + tex + ':' + p.x + ',' + p.y;
    if (collisionCache.has(key)) return collisionCache.get(key);
    const scale = tex ? (3 * 96) / 2.54 : state.view.scale,
      scope = state.objects.filter(
        (x) => x.type === 'measure' && x.show && x.visible && layerOK(x)
      ),
      ownBox = estimatedLabelBox(o, d, p, tex),
      same = scope.filter((x) => {
        if (
          x.id === o.id ||
          state.objects.indexOf(x) >= state.objects.indexOf(o) ||
          x.labelOffset ||
          x.labelPosition ||
          measureData(x).kind === 'unsupported'
        )
          return false;
        const otherData = measureData(x),
          at = placeLabel(x, otherData, defaultMeasurementLabelPoint(x, otherData, tex), tex),
          box = estimatedLabelBox(x, otherData, at, tex);
        // Exact anchor sharing is only one case. Compact triangles also put separate vertices' boxes on
        // top of one another, so use the estimated painted extents rather than an anchor coincidence test.
        return !(
          ownBox.x1 <= box.x0 ||
          box.x1 <= ownBox.x0 ||
          ownBox.y1 <= box.y0 ||
          box.y1 <= ownBox.y0
        );
      });
    if (!same.length) {
      collisionCache.set(key, p);
      return p;
    }
    const sharedAnchor = same.some(
      (x) => H.abs(H.sub(defaultMeasurementLabelPoint(x, measureData(x), tex), p)) < 1e-8
    );
    if (!sharedAnchor) {
      // Nearby angle labels often have long generated names. A small vertical move separates the beta
      // triangle's 1.06/0.91 pair without pushing an entire figure hundreds of points sideways.
      const directions = [1, -1].map((direction) => {
        const distances = same.map((x) => {
          const data = measureData(x),
            at = placeLabel(x, data, defaultMeasurementLabelPoint(x, data, tex), tex),
            box = estimatedLabelBox(x, data, at, tex);
          return Math.max(0, direction > 0 ? box.y1 - ownBox.y0 : ownBox.y1 - box.y0);
        });
        return direction * (Math.max(...distances) + 6 / scale);
      });
      const shift = directions.reduce((best, value) =>
        Math.abs(value) < Math.abs(best) ? value : best
      );
      const result = H.C(p.x, p.y + shift);
      collisionCache.set(key, result);
      return result;
    }
    const width = Math.max(
      ...[o, ...same].map((x) => {
        const data = x === o ? d : measureData(x),
          at = x === o ? p : defaultMeasurementLabelPoint(x, data, tex);
        return estimatedLabelBox(x, data, at, tex).x1 - at.x;
      })
    );
    const result = H.C(p.x + same.length * (width + 6 / scale), p.y);
    collisionCache.set(key, result);
    return result;
  };
  return placeLabel(o, d, p, tex);
}
function measurementLabelPoint(o, d, model, tex, screen = false) {
  const orbital =
    o.gtriName && !o.labelOffset && !o.labelPosition
      ? gtriLabelLayout(o, d, tex)?.placed.find((entry) => entry.label.key === o.partKey)
      : null;
  if (orbital?.orbital) return screen ? screenFromModel(orbital.p) : orbital.p;
  let p = defaultMeasurementLabelPoint(o, d, tex);
  if (!o.gtriName) p = avoidDefaultLabelCollision(o, d, p, tex);
  if (o.labelOffset) {
    const f = measurementLabelFrame(o, d);
    p = H.add(f.origin, H.add(H.scale(f.u, o.labelOffset.x), H.scale(f.v, o.labelOffset.y)));
  } else if (o.labelPosition) p = o.labelPosition;
  return screen ? toScreen(p) : modelPoint(p);
}
// ---- Text objects, page side: the inline editor, placement, and the panel/menu controls ----------------------
// Each text control edits one property of one object as a single undo step; the context menu edits the whole
// selection through the same functions.
function editObject(o, fn) {
  const b = snapshot();
  fn(o);
  commit(b);
}
function resetLabelPositions(ids) {
  const before = snapshot();
  for (const o of ids.map(objectById).filter(Boolean)) {
    delete o.labelPosition;
    delete o.labelOffset;
  }
  commit(before);
  schedule();
}
function appendResetLabelPosition(root, targets) {
  if (!targets.some((o) => o.type === 'measure' || o.label || o.labelOffset)) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'resetLabelPosition';
  b.className = 'wide small';
  b.textContent = 'Reset label position';
  b.disabled = !targets.some((o) => o.labelPosition || o.labelOffset);
  b.onclick = () => resetLabelPositions(targets.map((o) => o.id));
  root.appendChild(b);
}
function appendRightAngleMarkControl(root, targets) {
  const angles = targets.filter(
    (o) =>
      (o.type === 'measure' || (o.type === 'image' && o.sourceType === 'measure')) &&
      measureData(o).kind === 'angle'
  );
  if (!angles.length) return;
  const values = [...new Set(angles.map((o) => o.rightAngleMark || 'square'))],
    row = document.createElement('label');
  row.className = 'ovrow';
  row.textContent = 'Right-angle mark';
  const select = document.createElement('select');
  select.id = 'rightAngleMark';
  select.setAttribute('aria-label', 'Right-angle mark');
  for (const [value, text] of [
    ['square', 'square (default)'],
    ['arc', 'arc'],
  ]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.appendChild(option);
  }
  select.value = values.length === 1 ? values[0] : '';
  select.onchange = () => {
    const before = snapshot();
    for (const o of angles) o.rightAngleMark = select.value;
    commit(before);
  };
  row.appendChild(select);
  root.appendChild(row);
}
function appendAngleArcRadiusControl(root, targets) {
  const angles = targets.filter((o) => o.type === 'measure' && measureData(o).kind === 'angle');
  if (!angles.length) return;
  const values = [...new Set(angles.map(angleArcRadiusMm))],
    row = document.createElement('label');
  row.className = 'ovrow';
  row.textContent = 'Arc radius (mm)';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'arcRadius';
  input.min = '2';
  input.max = '30';
  input.step = '0.5';
  input.setAttribute('aria-label', 'Arc radius (mm)');
  input.value = values.length === 1 ? values[0] : '';
  input.placeholder = values.length === 1 ? String(values[0]) : 'multiple';
  input.onchange = () => {
    try {
      const before = snapshot(),
        expr = H.parseExpr(input.value),
        n = val(expr);
      if (!Number.isFinite(n)) throw Error('Arc radius must be finite');
      for (const o of angles) o.arcRadius = expr;
      commit(before);
    } catch (e) {
      message(e.message, true);
    }
  };
  row.appendChild(input);
  root.appendChild(row);
}
