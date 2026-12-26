// ==== END GTRI DIAGRAM (shared) ====

// ==== GEOMETRY (pure, Node-testable) ====
// No DOM, browser globals, or application state occurs in this block.
(function (root) {
  const EPS = 1e-9,
    TAU = 2 * Math.PI;
  const C = (x = 0, y = 0) => ({ x, y });
  const add = (a, b) => C(a.x + b.x, a.y + b.y),
    sub = (a, b) => C(a.x - b.x, a.y - b.y);
  const mul = (a, b) => C(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  const scale = (a, s) => C(a.x * s, a.y * s),
    neg = (a) => C(-a.x, -a.y);
  const conj = (a) => C(a.x, -a.y),
    dot = (a, b) => a.x * b.x + a.y * b.y,
    cross = (a, b) => a.x * b.y - a.y * b.x;
  const abs2 = (a) => dot(a, a),
    abs = (a) => Math.hypot(a.x, a.y);
  const div = (a, b) => {
    const d = abs2(b);
    return C((a.x * b.x + a.y * b.y) / d, (a.y * b.x - a.x * b.y) / d);
  };
  const unit = (a) => {
    const n = abs(a);
    return n < EPS ? C(1, 0) : scale(a, 1 / n);
  };
  const rot = (a, t) => {
    const c = Math.cos(t),
      s = Math.sin(t);
    return C(c * a.x - s * a.y, s * a.x + c * a.y);
  };
  const perp = (a) => C(-a.y, a.x),
    lerp = (a, b, t) => add(a, scale(sub(b, a), t));
  const nearly = (a, b, eps = EPS) => Math.abs(a - b) < eps;
  const samePoint = (a, b, eps = 1e-7) => abs(sub(a, b)) < eps;
  const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
  const artanh = (x) => Math.atanh(clamp(x, -1 + 1e-15, 1 - 1e-15));
  const acosh = (x) => Math.acosh(Math.max(1, x));
  const dist = (a, b) =>
    2 * Math.asinh(Math.sqrt(abs2(sub(a, b)) / ((1 - abs2(a)) * (1 - abs2(b)))));
  const klein = (z) => {
    const d = 1 + abs2(z);
    return C((2 * z.x) / d, (2 * z.y) / d);
  };
  const fromKlein = (k) => {
    const r = Math.min(1, abs(k)),
      c = 1 + Math.sqrt(Math.max(0, 1 - r * r));
    return C(k.x / c, k.y / c);
  };
  const uhp = (z) => div(C(-z.y, z.x + 1), sub(C(1, 0), z)); // i(1+z)/(1-z)
  const fromUhp = (w) => div(sub(w, C(0, 1)), add(w, C(0, 1))); // (w-i)/(w+i)
  // Exponential band chart, centred on the horizontal geodesic: |Im z|<pi/2.
  const band = (z) => {
    const q = abs(z) > 1 - 1e-12 ? scale(z, 1 - 1e-12) : z,
      w = uhp(q);
    return C(Math.log(abs(w)), Math.atan2(w.y, w.x) - Math.PI / 2);
  };
  const fromBand = (z) => {
    const r = Math.exp(z.x),
      t = z.y + Math.PI / 2;
    return fromUhp(C(r * Math.cos(t), r * Math.sin(t)));
  };
  // Explicit band-coordinate curve equations. w=x+iy=log(zeta)-i*pi/2 and
  // zeta=i(1+z)/(1-z), hence Im(zeta)=exp(x)*cos(y).
  function bandCirclePoint(x0, y0, radius, theta) {
    const u = -Math.exp(x0) * Math.sin(y0),
      v = Math.exp(x0) * Math.cos(y0),
      sh = Math.sinh(radius),
      ch = Math.cosh(radius),
      zeta = { x: u + v * sh * Math.cos(theta), y: v * (ch + sh * Math.sin(theta)) };
    return C(Math.log(abs(zeta)), Math.atan2(zeta.y, zeta.x) - Math.PI / 2);
  }
  function bandCircleResidual(w, x0, y0, radius) {
    return (
      Math.cosh(w.x - x0) -
      Math.cos(w.y - y0) -
      (Math.cosh(radius) - 1) * Math.cos(w.y) * Math.cos(y0)
    );
  }
  function bandDistance(a, b) {
    const numerator = Math.sinh((a.x - b.x) / 2) ** 2 + Math.sin((a.y - b.y) / 2) ** 2;
    return 2 * Math.asinh(Math.sqrt(numerator / (Math.cos(a.y) * Math.cos(b.y))));
  }
  // A nonvertical UHP geodesic has |zeta-m|=R. The quadratic in exp(x) has
  // two candidates; accepting only positive roots avoids spurious branches.
  function bandGeodesicX(m, radius, y, branch = 1) {
    const root = Math.sqrt(Math.max(0, m * m * Math.sin(y) ** 2 - m * m + radius * radius)),
      value = -m * Math.sin(y) + branch * root;
    return value > 0 ? Math.log(value) : NaN;
  }
  function bandVerticalGeodesicX(u, y) {
    return Math.log(-u / Math.sin(y));
  }

  // Exact expression trees. Rationals are decimal strings, so JSON never contains BigInt.
  root.HyperGeometry = {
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
  };
})(typeof window !== 'undefined' ? window : globalThis);
