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
function adaptiveBandSamples(fn, t0 = 0, t1 = 1, close = false) {
  if (state.view.model !== 'band') return null;
  const initial = Math.max(1, close ? 32 : 16),
    out = [];
  let nodes = 0;
  const distance = (p, a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = dx * dx + dy * dy,
      t = d ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  const visit = (a, b, depth) => {
    const za = fn(a),
      zb = fn(b),
      zm = fn((a + b) / 2);
    if (![za, zb, zm].every((z) => z && Number.isFinite(z.x) && Number.isFinite(z.y))) return;
    const sa = toScreen(za),
      sb = toScreen(zb),
      sm = toScreen(zm);
    if (![sa.x, sa.y, sb.x, sb.y, sm.x, sm.y].every(Number.isFinite)) return;
    if (nodes < 9000 && depth < 14 && distance(sm, sa, sb) > 0.02 && Math.abs(a - b) > 1e-12) {
      nodes++;
      visit(a, (a + b) / 2, depth + 1);
      visit((a + b) / 2, b, depth + 1);
    } else if (!out.length || H.abs2(H.sub(out.at(-1), za)) > 1e-24) out.push(za);
    if (!out.length || H.abs2(H.sub(out.at(-1), zb)) > 1e-24) out.push(zb);
  };
  for (let i = 0; i < initial; i++)
    visit(t0 + ((t1 - t0) * i) / initial, t0 + ((t1 - t0) * (i + 1)) / initial, 0);
  // A band chart is unbounded in x. Restrict sampled exports and hit geometry to
  // the visible paper/chart (with a two-pixel antialiasing margin), while keeping
  // one outside endpoint on either side so clipping remains geometrically faithful.
  const { w } = size(),
    margin = 2 / state.view.scale,
    lo = Math.max(-5, state.view.cx - w / (2 * state.view.scale) - margin),
    hi = Math.min(5, state.view.cx + w / (2 * state.view.scale) + margin),
    inside = out.map((z) => {
      const x = H.band(z).x;
      return x >= lo && x <= hi;
    });
  let first = inside.indexOf(true),
    last = inside.lastIndexOf(true);
  if (first >= 0) {
    first = Math.max(0, first - 1);
    last = Math.min(out.length - 1, last + 1);
    out.splice(0, out.length, ...out.slice(first, last + 1));
  } else out.splice(0, out.length);
  if (close && out.length && H.abs2(H.sub(out[0], out.at(-1))) > 1e-24) out.push(out[0]);
  return out;
}
function adaptiveBandCircle(centre, radius) {
  const points = adaptiveBandSamples(
    (t) => H.add(centre, H.C(radius * Math.cos(t), radius * Math.sin(t))),
    0,
    2 * Math.PI,
    true
  );
  // The complete Euclidean carrier is only a parametrization convenience. As in
  // sampleHypercycle, export just the arc represented in the disk (plus a tiny
  // roundoff margin); the other arc is not part of the object or its crop.
  return points.filter((z) => H.abs(z) <= 1 + 1e-9);
}
function adaptiveBandGeodesic(geo) {
  const samples = H.sampleGeodesic(geo, 6).slice(1, -1).map(H.uhp);
  if (samples.every((q) => Math.abs(q.x - samples[0].x) < 1e-8)) {
    const u = samples[0].x;
    if (Math.abs(u) < 1e-8) {
      const { w, h } = size(),
        margin = 24 / state.view.scale,
        x0 = state.view.cx - w / (2 * state.view.scale) - margin,
        x1 = state.view.cx + w / (2 * state.view.scale) + margin;
      return adaptiveBandSamples((x) => H.fromBand(H.C(x, 0)), x0, x1);
    }
    const positive = u < 0,
      lo = positive ? 1e-7 : -Math.PI / 2 + 1e-7,
      hi = positive ? Math.PI / 2 - 1e-7 : -1e-7;
    return adaptiveBandSamples((y) => H.fromBand(H.C(H.bandVerticalGeodesicX(u, y), y)), lo, hi);
  }
  const circle = H.circumcircle(samples[0], samples[1], samples[2]),
    m = circle.center.x,
    radius = circle.radius;
  const point = (s) => {
    const zeta = H.C(m + radius * Math.cos(s), Math.max(1e-12, radius * Math.sin(s)));
    return H.fromBand(H.C(Math.log(H.abs(zeta)), Math.atan2(zeta.y, zeta.x) - Math.PI / 2));
  };
  const a = adaptiveBandSamples(point, 0, Math.PI / 2) || [],
    b = adaptiveBandSamples(point, Math.PI / 2, Math.PI) || [];
  return a.concat(b.slice(1));
}
function adaptiveBandGeodesicSegment(geo, a, b) {
  return adaptiveBandSamples((t) => {
    const f = H.canonical(geo),
      x = f.phi(a).x,
      y = f.phi(b).x;
    return f.inv(H.C(x + (y - x) * t, 0));
  });
}
function samplesFor(r) {
  if (!r) return [];
  if (r.kind === 'wrapped') return r.pieces.map((p) => p.points).concat(r.liftBranches || []);
  if (r.kind === 'groupOrbit') return [];
  if (r.kind === 'domain')
    return r.polygons.map((poly) =>
      poly
        .flatMap((p, i) =>
          (state.view.model === 'band'
            ? adaptiveBandGeodesicSegment(
                H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
                p,
                poly[(i + 1) % poly.length]
              )
            : H.geodesicSegmentSamples(
                H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
                p,
                poly[(i + 1) % poly.length],
                12
              )
          ).slice(0, -1)
        )
        .concat([poly[0]])
    );
  if (r.kind === 'arc' || r.kind === 'segment' || r.kind === 'ray')
    return state.view.model === 'band' && r.geo
      ? [adaptiveBandGeodesicSegment(r.geo, r.from, r.to)]
      : [r.points];
  if (r.kind === 'coordinateGrid') return r.items.map((item) => gridItemSamples(item));
  if (r.geo)
    return state.view.model === 'band'
      ? [adaptiveBandGeodesicSegment(r.geo, r.geo.endpoints[0], r.geo.endpoints[1])]
      : [H.sampleGeodesic(r.geo)];
  if (r.circle)
    return state.view.model === 'band'
      ? [adaptiveBandCircle(r.circle.center, r.circle.radius)]
      : [H.sampleCircle(r.circle.center, r.circle.radius)];
  if (r.hypercycle)
    return state.view.model === 'band'
      ? r.hypercycle.branches.map((c) => adaptiveBandCircle(c.c, c.r))
      : H.sampleHypercycle(r.hypercycle);
  if (r.horocycle)
    return state.view.model === 'band'
      ? [adaptiveBandCircle(r.horocycle.center, r.horocycle.radius)]
      : [H.sampleCircle(r.horocycle.center, r.horocycle.radius)];
  if (r.points)
    return [
      r.points
        .flatMap((p, i) =>
          (state.view.model === 'band'
            ? adaptiveBandGeodesicSegment(
                H.geodesicFromPoints(p, r.points[(i + 1) % r.points.length]),
                p,
                r.points[(i + 1) % r.points.length]
              )
            : H.geodesicSegmentSamples(
                H.geodesicFromPoints(p, r.points[(i + 1) % r.points.length]),
                p,
                r.points[(i + 1) % r.points.length],
                24
              )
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
          (state.view.model === 'band'
            ? adaptiveBandGeodesicSegment(
                H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
                p,
                poly[(i + 1) % poly.length]
              )
            : H.geodesicSegmentSamples(
                H.geodesicFromPoints(p, poly[(i + 1) % poly.length]),
                p,
                poly[(i + 1) % poly.length],
                8
              )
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
