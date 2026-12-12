function decodeIsometryTransform(matrix) {
  if (!matrix || !matrix.a || !matrix.b)
    throw Error('The translation needs a serializable disk matrix.');
  return ISO.fromDiskMatrix(
    H.C(Number(matrix.a.x) || 0, Number(matrix.a.y) || 0),
    H.C(Number(matrix.b.x) || 0, Number(matrix.b.y) || 0),
    !!matrix.reflection
  );
}
function domainSideAt(ev, polygon) {
  const z = fromScreen(pointerPos(ev)),
    points = polygon.points;
  let best = 0,
    dist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      samples = H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 16);
    for (let k = 1; k < samples.length; k++) {
      const q = nearestOnModelSegment(z, samples[k - 1], samples[k]),
        d = H.abs(H.sub(q, z));
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
  }
  return best;
}
function clipDomainPoints(o) {
  // Surface-kernel tilings are complete domain translates; clipId identifies their base domain only.
  if (o.type === 'triangleTiling' && o.triangleActionId) return null;
  const id = o.clipId;
  if (!id || id === o.id) return null;
  const target = objectById(id),
    r = target && resolve(id);
  if (!r) return null;
  return (
    r.points || r.domain || (target.type === 'fundamental' ? domainDataFor(target)?.points : null)
  );
}
function clipDomainFor(o) {
  const pts = clipDomainPoints(o);
  if (!pts) return null;
  return polygonGeodesicOutline(pts, 'disk').map(sceneMotionPoint).map(chartPoint);
}
function geodesicPolygonsMeet(A, B) {
  const outline = (poly) =>
      poly.flatMap((a, i) =>
        H.geodesicSegmentSamples(
          H.geodesicFromPoints(a, poly[(i + 1) % poly.length]),
          a,
          poly[(i + 1) % poly.length],
          12
        ).slice(0, -1)
      ),
    oa = outline(A),
    ob = outline(B);
  const on = (p, a, b) => {
    if (H.abs(H.sub(p, a)) < 1e-8 || H.abs(H.sub(p, b)) < 1e-8) return true;
    const ab = H.dist(a, b);
    return Number.isFinite(ab) && H.dist(a, p) + H.dist(p, b) <= ab + 1e-7;
  };
  const boundary = (p, poly) => poly.some((a, i) => on(p, a, poly[(i + 1) % poly.length]));
  for (const p of A) if (boundary(p, B) || pointInDrawnPolygon(p, ob)) return true;
  for (const p of B) if (boundary(p, A) || pointInDrawnPolygon(p, oa)) return true;
  for (let i = 0; i < A.length; i++)
    for (let j = 0; j < B.length; j++) {
      const a = A[i],
        b = A[(i + 1) % A.length],
        c = B[j],
        d = B[(j + 1) % B.length],
        p = H.geodesicIntersection(H.geodesicFromPoints(a, b), H.geodesicFromPoints(c, d));
      if (p && on(p, a, b) && on(p, c, d)) return true;
    }
  return false;
}
