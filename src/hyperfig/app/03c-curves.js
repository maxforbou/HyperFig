(function (root) {
  const {
    EPS,
    TAU,
    C,
    add,
    sub,
    mul,
    div,
    scale,
    neg,
    conj,
    dot,
    cross,
    abs2,
    abs,
    unit,
    rot,
    perp,
    lerp,
    dist,
    uhp,
    fromUhp,
    band,
    fromBand,
    bandCirclePoint,
    bandCircleResidual,
    bandDistance,
    bandGeodesicX,
    bandVerticalGeodesicX,
    klein,
    fromKlein,
    artanh,
    acosh,
    nearly,
    samePoint,
    clamp,
  } = root.HyperGeometry;
  function geodesicFromPoints(a, b) {
    if (samePoint(a, b)) throw Error('A geodesic needs two distinct points');
    if (
      Math.abs(cross(a, b)) < 1e-8 &&
      (abs(a) < 1e-8 || abs(b) < 1e-8 || Math.abs(cross(unit(a), unit(b))) < 1e-8)
    ) {
      const u = unit(abs(a) > EPS ? a : b);
      return { diameter: true, c: C(0, 0), r: 0, endpoints: [u, neg(u)] };
    }
    const rhs = (a2) => (abs2(a2) + 1) / 2,
      det = cross(a, b);
    if (det === 0) throw Error('Degenerate geodesic');
    const c = C((rhs(a) * b.y - a.y * rhs(b)) / det, (a.x * rhs(b) - rhs(a) * b.x) / det),
      r = Math.sqrt(Math.max(0, abs2(c) - 1));
    const t = unit(c),
      u = scale(c, 1 / abs2(c)),
      v = scale(perp(t), r / abs(c));
    return { diameter: false, c, r, endpoints: [add(u, v), sub(u, v)] };
  }
  function geodesicFromTangent(point, tangent) {
    const u = unit(tangent);
    if (abs(u) < 1e-15) throw Error('A tangent direction is required');
    return geodesicFromPoints(mobiusPlus(point, u), mobiusPlus(point, neg(u)));
  }
  function geodesicFromEndpoints(a, b) {
    return geodesicFromPoints(a, b);
  }
  function orthogonalResidual(g) {
    return g.diameter ? 0 : abs2(g.c) - g.r * g.r - 1;
  }
  function mobiusMinus(z, a) {
    return div(sub(z, a), sub(C(1, 0), mul(conj(a), z)));
  }
  function mobiusPlus(a, z) {
    return div(add(z, a), add(C(1, 0), mul(conj(a), z)));
  }
  function canonical(g) {
    let m = C(0, 0);
    if (!g.diameter) m = scale(g.c, (abs(g.c) - g.r) / abs(g.c));
    const p = mobiusMinus(g.endpoints[0], m),
      theta = -Math.atan2(p.y, p.x);
    const phi = (z) => rot(mobiusMinus(z, m), theta),
      inv = (z) => mobiusPlus(m, rot(z, -theta));
    return { phi, inv, m, theta };
  }
  function reflectPoint(z, g) {
    if (g.diameter) {
      const n = perp(unit(g.endpoints[0]));
      return sub(z, scale(n, 2 * dot(z, n)));
    }
    const v = sub(z, g.c);
    return add(g.c, scale(v, (g.r * g.r) / abs2(v)));
  }
  function rotatePoint(z, a, angle) {
    return mobiusPlus(a, rot(mobiusMinus(z, a), angle));
  }
  // Regular polygons are computed in a canonical disk chart, then returned by the same
  // exact Möbius translation used elsewhere. Only their ordinary vertices are stored.
  function regularPolygonCircumradius(n, theta) {
    if (!Number.isInteger(n) || n < 3) throw Error('Sides must be an integer at least 3.');
    const upper = ((n - 2) * Math.PI) / n;
    if (!Number.isFinite(theta) || theta < 0 || theta >= upper)
      throw Error('Interior angle must satisfy 0 ≤ θ < (n−2)π/n.');
    if (theta === 0) return { radius: Infinity, rho: 1, ideal: true };
    const coshR = (1 / Math.tan(Math.PI / n)) * (1 / Math.tan(theta / 2)),
      radius = Math.acosh(coshR),
      rho = Math.tanh(radius / 2);
    if (!Number.isFinite(radius) || !(rho > 0 && rho < 1))
      throw Error('The regular polygon is numerically degenerate.');
    return { radius, rho, ideal: false };
  }
  function regularPolygonCentre(centre) {
    if (!centre || ![centre.x, centre.y].every(Number.isFinite) || abs(centre) >= 1 - 1e-9)
      throw Error('Choose a finite centre.');
  }
  function regularPolygonFromLocal(n, centre, first, ideal) {
    const points = Array.from({ length: n }, (_, i) =>
      mobiusPlus(centre, rot(first, (TAU * i) / n))
    );
    if (ideal) for (let i = 0; i < points.length; i++) points[i] = unit(points[i]);
    if (points.some((z) => ![z.x, z.y].every(Number.isFinite) || abs(z) > 1 + 1e-7))
      throw Error('The regular polygon could not be computed.');
    return points;
  }
  function regularPolygonFromVertex(n, centre, first, ideal = false) {
    regularPolygonCentre(centre);
    if (!Number.isInteger(n) || n < 3) throw Error('Sides must be an integer at least 3.');
    if (!first || ![first.x, first.y].every(Number.isFinite))
      throw Error('Choose a valid first vertex.');
    const local = mobiusMinus(first, centre),
      rho = abs(local);
    if (!(rho > 1e-10)) throw Error('The first vertex must differ from the centre.');
    if (rho > 1 + 1e-7) throw Error('Choose a first vertex in the disk or on its boundary.');
    const boundary = ideal || Math.abs(rho - 1) < 1e-7,
      canonical = boundary ? unit(local) : local,
      points = regularPolygonFromLocal(n, centre, canonical, boundary);
    points[0] = first;
    return points;
  }
  function regularPolygonFromAngle(n, theta, centre, direction) {
    regularPolygonCentre(centre);
    const { rho, ideal } = regularPolygonCircumradius(n, theta),
      local = direction && mobiusMinus(direction, centre);
    if (!local || ![local.x, local.y].every(Number.isFinite) || abs(local) <= 1e-10)
      throw Error('The direction must differ from the centre.');
    return regularPolygonFromLocal(n, centre, scale(unit(local), rho), ideal);
  }
  function translation(g, d) {
    const f = canonical(g),
      t = C(Math.tanh(d / 2), 0);
    return (z) => f.inv(mobiusPlus(t, f.phi(z)));
  }
  function translatePoint(z, g, d) {
    return translation(g, d)(z);
  }
  function geodesicIntersection(g, h) {
    const inside = (p) => abs(p) < 1 - 1e-7,
      results = [];
    if (g.diameter && h.diameter) {
      const a = g.endpoints[0],
        b = h.endpoints[0],
        t = unit(a),
        u = unit(b);
      if (Math.abs(cross(t, u)) > EPS) results.push(C(0, 0));
    } else if (g.diameter || h.diameter) {
      const d = g.diameter ? g : h,
        o = g.diameter ? h : g,
        t = unit(d.endpoints[0]),
        v = sub(o.c, C(0, 0));
      const B = 2 * dot(t, v),
        D = abs2(v) - o.r * o.r,
        disc = B * B - 4 * D;
      if (disc >= 0) {
        for (const s of [(B + Math.sqrt(disc)) / 2, (B - Math.sqrt(disc)) / 2])
          results.push(scale(t, s));
      }
    } else {
      const delta = sub(h.c, g.c),
        d = abs(delta);
      if (d > EPS && Math.abs(g.r - h.r) - EPS <= d && d <= g.r + h.r + EPS) {
        const a = (g.r * g.r - h.r * h.r + d * d) / (2 * d),
          hh = Math.sqrt(Math.max(0, g.r * g.r - a * a)),
          u = scale(delta, 1 / d),
          base = add(g.c, scale(u, a));
        results.push(add(base, scale(perp(u), hh)), add(base, scale(perp(u), -hh)));
      }
    }
    return results.find(inside) || null;
  }
  function sharedIdeal(g, h) {
    for (const a of g.endpoints) for (const b of h.endpoints) if (samePoint(a, b, 1e-6)) return a;
    return null;
  }
  function sampleGeodesic(g, n = 100) {
    if (g.diameter)
      return Array.from({ length: n + 1 }, (_, i) => lerp(g.endpoints[0], g.endpoints[1], i / n));
    const a = g.endpoints[0],
      b = g.endpoints[1],
      t0 = Math.atan2(a.y - g.c.y, a.x - g.c.x);
    let delta = Math.atan2(b.y - g.c.y, b.x - g.c.x) - t0;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    let mid = add(g.c, scale(C(Math.cos(t0 + delta / 2), Math.sin(t0 + delta / 2)), g.r));
    if (abs(mid) > 1) delta = delta > 0 ? delta - TAU : delta + TAU;
    return Array.from({ length: n + 1 }, (_, i) =>
      add(g.c, scale(C(Math.cos(t0 + (delta * i) / n), Math.sin(t0 + (delta * i) / n)), g.r))
    );
  }
  function geodesicSegmentSamples(g, a, b, n = 24) {
    const f = canonical(g),
      x = f.phi(a).x,
      y = f.phi(b).x;
    return Array.from({ length: n + 1 }, (_, i) => f.inv(C(x + ((y - x) * i) / n, 0)));
  }
  function geodesicMidpoint(g, a, b) {
    const f = canonical(g),
      x = Math.tanh((Math.atanh(f.phi(a).x) + Math.atanh(f.phi(b).x)) / 2);
    return f.inv(C(x, 0));
  }
  function tangentAt(g, p, toward) {
    let t;
    if (g.diameter) {
      t = unit(g.endpoints[1]);
      if (toward) t = scale(t, dot(t, sub(toward, p)) >= 0 ? 1 : -1);
    } else {
      const centre =
        Math.abs(cross(g.c, p)) < 1e-7
          ? {
              x: Math.abs(g.c.x) < 1e-7 ? 0 : g.c.x,
              y: Math.abs(g.c.y) < 1e-7 ? 0 : g.c.y,
            }
          : g.c;
      t = unit(perp(sub(p, centre)));
    }
    if (toward && dot(t, sub(toward, p)) < 0) t = neg(t);
    // Near-straight carriers lose a few ulps in this subtraction. Do not let
    // that off-axis noise turn a drawing-precision right angle into a round arc.
    return { x: Math.abs(t.x) < 1e-8 ? 0 : t.x, y: Math.abs(t.y) < 1e-8 ? 0 : t.y };
  }
  function pointToGeodesic(p, g) {
    const f = canonical(g),
      z = f.phi(p),
      x = z.x,
      s = abs2(z);
    let t = 0;
    if (Math.abs(x) > 1e-12) {
      const q = 1 + s;
      t = (2 * x) / (q + Math.sqrt(Math.max(0, q * q - 4 * x * x)));
    }
    let foot = f.inv(C(t, 0));
    // When the point and carrier centre are collinear with the origin, the
    // projection is radial. Keep numerical noise from moving it off that line.
    if (!g.diameter && abs(p) > 1e-12 && Math.abs(cross(g.c, p)) < 1e-7) {
      const u = unit(p);
      foot = scale(u, dot(u, foot));
    }
    return { distance: dist(z, C(t, 0)), foot };
  }
  // Smallest distance in the disk from a point to a closed geodesic segment.
  // The orthogonal projection is used only when it lies between the endpoints.
  function distanceToGeodesicSegment(point, a, b) {
    if (samePoint(a, b)) return dist(point, a);
    const g = geodesicFromPoints(a, b),
      f = canonical(g),
      projection = pointToGeodesic(point, g),
      xa = f.phi(a).x,
      xb = f.phi(b).x,
      // foot is in disk coordinates. Compare it with the endpoints in the
      // geodesic's canonical coordinate system, not in that disk coordinate.
      xf = f.phi(projection.foot).x,
      tolerance = 1e-10;
    if (xf >= Math.min(xa, xb) - tolerance && xf <= Math.max(xa, xb) + tolerance)
      return projection.distance;
    return Math.min(dist(point, a), dist(point, b));
  }

  // Exact distance to a convex geodesic polygon. Klein geodesics are straight,
  // so ordinary half-plane tests decide whether the point is inside.
  function distanceToTilingPolygon(point, polygon) {
    const vertices = polygon.points || polygon,
      projected = [point, ...vertices].map(klein);
    if (projected.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) {
      const centre = projected[0];
      let positive = false,
        negative = false;
      for (let i = 1; i < projected.length; i++) {
        const a = projected[i],
          b = projected[i === projected.length - 1 ? 1 : i + 1],
          side = (b.x - a.x) * (centre.y - a.y) - (b.y - a.y) * (centre.x - a.x);
        if (side > 0) positive = true;
        if (side < 0) negative = true;
      }
      if (!(positive && negative)) return 0;
    }
    let result = Infinity;
    for (let i = 0; i < vertices.length; i++)
      result = Math.min(
        result,
        distanceToGeodesicSegment(point, vertices[i], vertices[(i + 1) % vertices.length])
      );
    return result;
  }

  function commonPerpendicular(g, h) {
    const meet = geodesicIntersection(g, h),
      asymptotic = sharedIdeal(g, h);
    if (meet || asymptotic)
      return {
        kind: meet ? 'intersecting' : 'asymptotic',
        distance: 0,
        geodesic: null,
        feet: null,
        reason: 'No common perpendicular',
      };
    const f = canonical(g),
      hh = geodesicFromPoints(f.phi(h.endpoints[0]), f.phi(h.endpoints[1]));
    let q;
    if (hh.diameter) throw Error('Invalid ultraparallel configuration');
    if (Math.abs(hh.c.x) < 1e-8)
      q = { diameter: true, c: C(0, 0), r: 0, endpoints: [C(0, 1), C(0, -1)] };
    else {
      const s = 1 / hh.c.x,
        c = C(s, 0),
        r = Math.sqrt(Math.max(0, s * s - 1)),
        u = scale(c, 1 / abs2(c)),
        v = scale(perp(unit(c)), r / abs(c));
      q = { diameter: false, c, r, endpoints: [add(u, v), sub(u, v)] };
    }
    const geo = geodesicFromPoints(f.inv(q.endpoints[0]), f.inv(q.endpoints[1])),
      f2 = geodesicIntersection(h, geo);
    if (!f2) throw Error('Could not locate common-perpendicular feet');
    // A diameter has two intersections with the perpendicular circle. Choose by projection onto g,
    // not by which signed x happens to appear first in geodesicIntersection.
    const f1 = pointToGeodesic(f2, g).foot;
    return { kind: 'ultraparallel', distance: dist(f1, f2), geodesic: geo, feet: [f1, f2] };
  }
  function endpointCrossRatio(g, h) {
    const [a, b] = g.endpoints,
      [c, d] = h.endpoints;
    return div(mul(sub(a, c), sub(b, d)), mul(sub(a, d), sub(b, c))).x;
  }
  // For disjoint geodesics cosh(d)=|(CR+1)/(CR-1)|. The often miscopied
  // |log(CR)| expression is an intersection-angle formula, not this distance.
  function crossRatioDistance(g, h) {
    const cr = endpointCrossRatio(g, h);
    return acosh(Math.abs((cr + 1) / (cr - 1)));
  }
  function hyperbolicCircle(c, r) {
    const rho = Math.tanh(r / 2),
      den = 1 - abs2(c) * rho * rho;
    return { center: scale(c, (1 - rho * rho) / den), radius: (rho * (1 - abs2(c))) / den, rho };
  }
  function circumcircle(a, b, c) {
    const d = 2 * cross(sub(b, a), sub(c, a));
    if (Math.abs(d) < EPS) throw Error('Points are collinear');
    const aa = abs2(a),
      bb = abs2(b),
      cc = abs2(c);
    const ux = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d,
      uy = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d;
    const center = C(ux, uy);
    return { center, radius: abs(sub(a, center)) };
  }
  // Fit one Euclidean line or circle to chart-space samples. The tileArc/tileLine records are shared by SVG and TikZ.
  // A residual check rejects polylines and genuinely non-circular curves, which retain their sampled representation.
  function circularArcFromPoints(points) {
    const ps = points.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    if (ps.length < 2) return null;
    const a = ps[0],
      b = ps[ps.length - 1],
      span = Math.max(1, ...ps.map(abs)),
      closed = abs(sub(a, b)) < 1e-9 * span,
      mid = ps[Math.floor((ps.length - 1) / 2)];
    if (abs(sub(a, mid)) < 1e-14 || (abs(sub(b, mid)) < 1e-14 && !closed)) return null;
    const ab = sub(b, a),
      am = sub(mid, a),
      det = cross(ab, am),
      line = abs(det) < 1e-12 * Math.max(1, abs(ab) * abs(am));
    if (!closed && abs(am) > 1e-14) {
      const direction = unit(am),
        tolerance = 2e-8 * Math.max(1, Math.min(span, 100));
      let straight = true;
      for (const p of ps)
        if (Math.abs(cross(direction, sub(p, a))) > tolerance) {
          straight = false;
          break;
        }
      if (straight) return { kind: 'tileLine', a, b, points: [a, b] };
    }
    if (line && !closed) {
      const direction = unit(ab);
      for (const p of ps) if (Math.abs(cross(direction, sub(p, a))) > 2e-8 * span) return null;
      return { kind: 'tileLine', a, b, points: [a, b] };
    }
    const third = closed ? ps[Math.floor((3 * (ps.length - 1)) / 4)] : b;
    let cc;
    try {
      cc = circumcircle(a, mid, third);
    } catch (e) {
      return null;
    }
    const c = cc.center,
      radius = cc.radius;
    if (!Number.isFinite(radius) || !(radius > 0)) return null;
    for (const p of ps) if (Math.abs(abs(sub(p, c)) - radius) > 2e-6 * span) return null;
    const start = Math.atan2(a.y - c.y, a.x - c.x),
      end = Math.atan2(b.y - c.y, b.x - c.x),
      midAngle = Math.atan2(mid.y - c.y, mid.x - c.x);
    let delta;
    if (closed) {
      const next = ps.find((p) => abs(sub(p, a)) > 1e-10 * span) || mid,
        nextAngle = Math.atan2(next.y - c.y, next.x - c.x),
        step = Math.atan2(Math.sin(nextAngle - start), Math.cos(nextAngle - start));
      delta = step >= 0 ? TAU : -TAU;
    } else {
      delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
      const positive = delta > 0,
        midSweep = positive
          ? (((midAngle - start) % TAU) + TAU) % TAU
          : (((start - midAngle) % TAU) + TAU) % TAU;
      if (midSweep > Math.abs(delta) + 1e-10) delta += positive ? -TAU : TAU;
    }
    return {
      kind: 'tileArc',
      a,
      b,
      mid: closed ? sub(c, sub(a, c)) : mid,
      c,
      radius,
      start,
      delta,
      closed,
      points: [a, b],
    };
  }
  function circleThroughThree(a, b, c) {
    const e = circumcircle(a, b, c),
      m = abs(e.center);
    if (m < EPS) return { center: C(0, 0), radius: 2 * artanh(e.radius), euclidean: e };
    if (m + e.radius >= 1) throw Error('The circle is not contained in the disk');
    const direction = scale(e.center, 1 / m),
      lo = m - e.radius,
      hi = m + e.radius,
      s = Math.tanh((artanh(lo) + artanh(hi)) / 2),
      center = scale(direction, s),
      radius = artanh(hi) - artanh(lo);
    return { center, radius, euclidean: hyperbolicCircle(center, radius) };
  }
  function hypercycle(g, d) {
    const f = canonical(g),
      y = Math.tanh(d / 2),
      h = (y * y - 1) / (2 * y),
      r = Math.sqrt(1 + h * h);
    const make = (hh) => {
      const c = C(0, hh),
        a = f.inv(add(c, C(r, 0))),
        b = f.inv(sub(c, C(r, 0))),
        mid = f.inv(add(c, C(0, hh < 0 ? r : -r)));
      return circleFromThreePoints(a, b, mid);
    };
    return { branches: [make(h), make(-h)], canonical: f, y0: y };
  }
  function circleFromThreePoints(a, b, c) {
    const cc = circumcircle(a, b, c);
    return { c: cc.center, r: cc.radius };
  }
  function sampleHypercycle(h, n = 100) {
    return h.branches.map((e) => {
      const tc = Math.atan2(-e.c.y, -e.c.x),
        cs = (abs2(e.c) + e.r * e.r - 1) / (2 * abs(e.c) * e.r),
        delta = Math.acos(clamp(cs));
      return Array.from({ length: n + 1 }, (_, i) => {
        const t = tc - delta + (2 * delta * i) / n;
        return add(e.c, C(e.r * Math.cos(t), e.r * Math.sin(t)));
      });
    });
  }
  function horocycle(xi, p) {
    const den = 2 * (1 - dot(p, xi));
    if (Math.abs(den) < EPS) throw Error('The point is the ideal tangency point');
    const radius = abs2(sub(p, xi)) / den;
    return { center: scale(xi, 1 - radius), radius, xi };
  }
  function horocycleLevel(xi, level) {
    const b = Math.exp(-level),
      radius = (2 * b) / (1 + b),
      p = scale(xi, 1 - radius);
    return horocycle(xi, p);
  }
  function sampleCircle(c, r, n = 180) {
    return Array.from({ length: n + 1 }, (_, i) =>
      add(c, C(r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n)))
    );
  }
  function polygonAngles(vertices) {
    const orientation =
      vertices.reduce(
        (s, v, i) => s + cross(klein(v), klein(vertices[(i + 1) % vertices.length])),
        0
      ) < 0
        ? -1
        : 1;
    return vertices.map((v, i) => {
      if (Math.abs(abs(v) - 1) < 1e-6) return 0;
      const prev = vertices[(i + vertices.length - 1) % vertices.length],
        next = vertices[(i + 1) % vertices.length],
        incoming = neg(tangentAt(geodesicFromPoints(v, prev), v, prev)),
        outgoing = tangentAt(geodesicFromPoints(v, next), v, next),
        exterior = Math.atan2(cross(incoming, outgoing), dot(incoming, outgoing)),
        interior = orientation > 0 ? Math.PI - exterior : Math.PI + exterior;
      return ((interior % TAU) + TAU) % TAU;
    });
  }
  function polygonArea(vertices) {
    return Math.max(
      0,
      (vertices.length - 2) * Math.PI - polygonAngles(vertices).reduce((a, b) => a + b, 0)
    );
  }
  function polygonPerimeter(vertices) {
    return vertices.reduce(
      (s, v, i) =>
        s +
        (abs(v) < 1 - 1e-7 && abs(vertices[(i + 1) % vertices.length]) < 1 - 1e-7
          ? dist(v, vertices[(i + 1) % vertices.length])
          : Infinity),
      0
    );
  }
  Object.assign(root.HyperGeometry, {
    geodesicFromPoints,
    geodesicFromTangent,
    geodesicFromEndpoints,
    orthogonalResidual,
    mobiusMinus,
    mobiusPlus,
    canonical,
    reflectPoint,
    rotatePoint,
    regularPolygonCircumradius,
    regularPolygonFromVertex,
    regularPolygonFromAngle,
    translatePoint,
    geodesicIntersection,
    sharedIdeal,
    sampleGeodesic,
    geodesicSegmentSamples,
    tangentAt,
    pointToGeodesic,
    distanceToGeodesicSegment,
    distanceToTilingPolygon,
    commonPerpendicular,
    crossRatioDistance,
    hyperbolicCircle,
    circumcircle,
    circleThroughThree,
    circularArcFromPoints,
    endpointCrossRatio,
    hypercycle,
    sampleHypercircle: sampleHypercycle,
    sampleHypercycle,
    horocycle,
    horocycleLevel,
    sampleCircle,
    polygonAngles,
    polygonArea,
    polygonPerimeter,
    geodesicMidpoint,
  });
})(typeof window !== 'undefined' ? window : globalThis);
