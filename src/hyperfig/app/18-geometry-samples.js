function resultCurveCarriers(r) {
  if (!r) return [];
  const out = [],
    addLine = (a, b, samples = null) => {
      if (a && b && H.abs2(H.sub(b, a)) > 1e-20) out.push({ kind: 'line', a, b, samples });
    },
    addCircle = (c, radius, samples = null) => {
      if (c && Number.isFinite(radius) && radius > 0)
        out.push({ kind: 'circle', c, r: radius, samples });
    },
    addGeo = (g, samples = null) => {
      if (!g) return;
      if (g.diameter) addLine(g.endpoints[0], g.endpoints[1], samples);
      else addCircle(g.c, g.r, samples);
    };
  if (r.geo) addGeo(r.geo, ['segment', 'ray', 'arc'].includes(r.kind) ? samplesFor(r)[0] : null);
  if (r.circle) addCircle(r.circle.center, r.circle.radius);
  if (r.hypercycle) {
    const samples = H.sampleHypercycle(r.hypercycle);
    r.hypercycle.branches.forEach((c, i) => addCircle(c.c, c.r, samples[i]));
  }
  if (r.horocycle) addCircle(r.horocycle.center, r.horocycle.radius);
  if (r.geodesic) addGeo(r.geodesic);
  if (!out.length && r.kind === 'arc')
    for (const branch of samplesFor(r)) {
      const side = H.circularArcFromPoints(branch);
      if (!side) continue;
      if (side.kind === 'tileLine') addLine(side.a, side.b, branch);
      else addCircle(side.c, side.radius, branch);
    }
  return out;
}
function carrierIncludesPoint(carrier, p) {
  if (!carrier.samples) return true;
  if (H.abs(p) >= 1 - 1e-7) return false;
  for (const branch of [carrier.samples])
    for (let i = 1; i < branch.length; i++) {
      const q = nearestOnModelSegment(p, branch[i - 1], branch[i]);
      if (H.abs2(H.sub(q, p)) < 4e-8) return true;
    }
  return false;
}
function carrierPairIntersections(a, b) {
  const out = [],
    inside = (p) => {
      if (Number.isFinite(p.x) && Number.isFinite(p.y) && H.abs(p) < 1 - 1e-7) out.push(p);
    };
  if (a.kind === 'line' && b.kind === 'line') {
    const u = H.sub(a.b, a.a),
      v = H.sub(b.b, b.a),
      den = H.cross(u, v);
    if (Math.abs(den) < 1e-14) return out;
    inside(H.add(a.a, H.scale(u, H.cross(H.sub(b.a, a.a), v) / den)));
    return out;
  }
  if (a.kind === 'line' || b.kind === 'line') {
    const l = a.kind === 'line' ? a : b,
      c = a.kind === 'line' ? b : a,
      direction = H.unit(H.sub(l.b, l.a)),
      v = H.sub(c.c, l.a),
      foot = H.add(l.a, H.scale(direction, H.dot(v, direction))),
      d = H.abs(H.sub(c.c, foot)),
      h2 = c.r * c.r - d * d;
    if (h2 < -1e-12) return out;
    const h = Math.sqrt(Math.max(0, h2));
    inside(H.add(foot, H.scale(direction, h)));
    inside(H.add(foot, H.scale(direction, -h)));
    return out;
  }
  const delta = H.sub(b.c, a.c),
    d = H.abs(delta);
  if (d < 1e-14 || d > a.r + b.r + 1e-10 || d < Math.abs(a.r - b.r) - 1e-10) return out;
  const x = (a.r * a.r - b.r * b.r + d * d) / (2 * d),
    h2 = a.r * a.r - x * x;
  if (h2 < -1e-10) return out;
  const h = Math.sqrt(Math.max(0, h2)),
    u = H.scale(delta, 1 / d),
    base = H.add(a.c, H.scale(u, x)),
    perp = H.scale(H.perp(u), h);
  inside(H.add(base, perp));
  inside(H.sub(base, perp));
  return out;
}
function sampledIntersectionOfResults(a, b, near) {
  let best = null,
    bd = Infinity;
  for (const ba of samplesFor(a))
    for (let i = 1; i < ba.length; i++)
      for (const bb of samplesFor(b))
        for (let j = 1; j < bb.length; j++) {
          const p = segmentIntersection(ba[i - 1], ba[i], bb[j - 1], bb[j]);
          if (!p || H.abs(p) >= 1 - 1e-7) continue;
          const d = H.abs2(H.sub(p, near));
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
  return best;
}
function intersectionForResults(a, b, near) {
  const ac = resultCurveCarriers(a),
    bc = resultCurveCarriers(b);
  if (!ac.length || !bc.length) return sampledIntersectionOfResults(a, b, near);
  let best = null,
    bd = Infinity;
  for (const x of ac)
    for (const y of bc)
      for (const p of carrierPairIntersections(x, y)) {
        if (!carrierIncludesPoint(x, p) || !carrierIncludesPoint(y, p)) continue;
        const d = H.abs2(H.sub(p, near));
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
  return best;
}
function drawIsometryGhost(id, host, transform) {
  const o = objectById(id);
  if (!o || o.type === 'isometry') return;
  const r = resolve(id);
  if (!r || r.kind === 'error') return;
  try {
    const q = transformResult(r, (z) => ISO.apply(transform, z)),
      group = el('g', { 'data-isometry-preview': id, 'data-selection-highlight': 'hover' }, host);
    if (q.point) {
      const p = toScreen(q.point);
      if (Number.isFinite(p.x))
        el(
          'circle',
          { cx: p.x, cy: p.y, r: 4, stroke: 'var(--selection-hover)', 'stroke-width': 1.5 },
          group
        );
    }
    for (const branch of samplesFor(q)) {
      const d = pathD(branch, q.kind === 'polygon');
      if (d)
        el(
          'path',
          { d, stroke: 'var(--selection-hover)', 'stroke-width': 1.3, 'stroke-dasharray': '5 3' },
          group
        );
    }
  } catch (e) {}
}
function renderIsometryPreviews(host) {
  if (isoCreator)
    for (const id of [...isoCreator.refs, ...isoCreator.components])
      if (!selected.has(id)) drawObjectHighlight(id, 'hover', host);
  if (isoTransformPreviewId) {
    const r = resolve(isoTransformPreviewId);
    if (r?.transform) {
      const sources = applySourceIds([...selected]);
      for (const id of sources) drawIsometryGhost(id, host, r.transform);
      const o = objectById(isoTransformPreviewId);
      if (o)
        for (const id of [...o.parents, ...(o.components || [])])
          if (!selected.has(id)) drawObjectHighlight(id, 'hover', host);
    }
  }
}
function samplesFor(r) {
  if (!r) return [];
  if (r.kind === 'wrapped') return r.pieces.map((p) => p.points).concat(r.liftBranches || []);
  if (r.kind === 'groupOrbit') return [];
  if (r.kind === 'domain')
    return r.polygons.map((poly) =>
      poly
        .flatMap((p, i) =>
          H.geodesicSegmentSamples(
            H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
            p,
            poly[(i + 1) % poly.length],
            12
          ).slice(0, -1)
        )
        .concat([poly[0]])
    );
  if (r.kind === 'arc' || r.kind === 'segment' || r.kind === 'ray') return [r.points];
  if (r.kind === 'coordinateGrid') return r.items.map((item) => gridItemSamples(item));
  if (r.geo) return [H.sampleGeodesic(r.geo)];
  if (r.circle) return [H.sampleCircle(r.circle.center, r.circle.radius)];
  if (r.hypercycle) return H.sampleHypercycle(r.hypercycle);
  if (r.horocycle) return [H.sampleCircle(r.horocycle.center, r.horocycle.radius)];
  if (r.points)
    return [
      r.points
        .flatMap((p, i) =>
          H.geodesicSegmentSamples(
            H.geodesicFromPoints(p, r.points[(i + 1) % r.points.length]),
            p,
            r.points[(i + 1) % r.points.length],
            24
          ).slice(0, -1)
        )
        .concat([r.points[0]]),
    ];
  if (r.branches) return r.branches;
  if (r.tiling) return r.tiling.triangles.map((x) => x.points);
  if (r.tessellation)
    return r.tessellation.polygons.map((poly) =>
      poly
        .flatMap((p, i) =>
          H.geodesicSegmentSamples(
            H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
            p,
            poly[(i + 1) % poly.length],
            8
          ).slice(0, -1)
        )
        .concat([poly[0]])
    );
  return [];
}
function nearestIndex(a, p) {
  let k = 0,
    d = Infinity;
  a.forEach((z, i) => {
    const q = H.abs2(H.sub(z, p));
    if (q < d) {
      d = q;
      k = i;
    }
  });
  return k;
}
