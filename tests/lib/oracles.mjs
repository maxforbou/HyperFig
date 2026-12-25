import { H, C, assert, close } from './harness.mjs';

export const lorentzDot = (u, v) => u[0] * v[0] + u[1] * v[1] - u[2] * v[2];

export function lorentzLift(z) {
  const q = z.x * z.x + z.y * z.y,
    d = 1 - q;
  return [(2 * z.x) / d, (2 * z.y) / d, (1 + q) / d];
}

export function lorentzEdgeNormal(a, b) {
  const u = lorentzLift(a),
    v = lorentzLift(b),
    cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  let n = [cross[0], cross[1], -cross[2]],
    size = Math.sqrt(lorentzDot(n, n));
  assert(Number.isFinite(size) && size > 0, 'Lorentz edge normal is spacelike');
  n = n.map((x) => x / size);
  if (n[2] < 0) n = n.map((x) => -x);
  return n;
}

export function pilot2RegularCheck(points, centre, expectedAngle = null) {
  const n = points.length,
    normals = points.map((z, i) => lorentzEdgeNormal(z, points[(i + 1) % n])),
    angles = points.map((_, i) =>
      Math.acos(Math.max(-1, Math.min(1, -lorentzDot(normals[(i + n - 1) % n], normals[i]))))
    );
  const radii = points.map((z) => Math.acosh(-lorentzDot(lorentzLift(centre), lorentzLift(z)))),
    sides = points.map((z, i) =>
      Math.acosh(-lorentzDot(lorentzLift(z), lorentzLift(points[(i + 1) % n])))
    );
  for (let i = 0; i < n; i++) {
    close(radii[i], radii[0], 3e-9, 'Lorentz circumradius ' + i);
    close(sides[i], sides[0], 3e-9, 'Lorentz side ' + i);
    close(
      angles[i],
      expectedAngle === null ? angles[0] : expectedAngle,
      3e-9,
      'Gram interior angle ' + i
    );
    const local = H.mobiusMinus(points[i], centre),
      next = H.mobiusMinus(points[(i + 1) % n], centre),
      turn = Math.atan2(H.cross(local, next), H.dot(local, next));
    close(turn, H.TAU / n, 3e-9, 'counterclockwise turn ' + i);
  }
  return { angles, radii, sides };
}

export function sideMidpoint(a, b) {
  const f = H.canonical(H.geodesicFromPoints(a, b));
  return f.inv(C(Math.tanh((Math.atanh(f.phi(a).x) + Math.atanh(f.phi(b).x)) / 2), 0));
}

export function coronaOracle(seed, orders, count) {
  const eps = 1e-9,
    bins = new Map(),
    seen = [];
  const avg = (poly) => H.scale(poly.reduce(H.add, C()), 1 / poly.length);
  function add(poly) {
    const c = avg(poly),
      x = Math.floor(c.x / eps),
      y = Math.floor(c.y / eps);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const k of bins.get(i + ',' + j) || [])
          if (H.abs(H.sub(seen[k], c)) <= eps) return false;
    seen.push(c);
    if (!bins.has(x + ',' + y)) bins.set(x + ',' + y, []);
    bins.get(x + ',' + y).push(seen.length - 1);
    return true;
  }
  let front = seed;
  for (const p of seed) add(p);
  const out = [seed];
  while (out.length < count) {
    const next = [];
    for (const poly of front)
      for (let i = 0; i < poly.length; i++) {
        const order = typeof orders === 'number' ? orders : orders[i];
        for (let k = 1; k < order; k++) {
          const image = poly.map((z) => H.rotatePoint(z, poly[i], (H.TAU * k) / order));
          if (add(image)) next.push(image);
        }
      }
    front = next;
    out.push(front);
  }
  return out;
}

export function assertUniqueTiles(polys, label) {
  const eps = 1e-9,
    bins = new Map();
  for (const poly of polys) {
    const c = H.tileCentre(poly.points || poly),
      x = Math.floor(c.x / eps),
      y = Math.floor(c.y / eps);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const q of bins.get(i + ',' + j) || [])
          assert(H.abs(H.sub(q, c)) > eps, 'duplicate centre in ' + label);
    if (!bins.has(x + ',' + y)) bins.set(x + ',' + y, []);
    bins.get(x + ',' + y).push(c);
  }
}

export function assertSameLayers(actual, expected, label) {
  assert(actual.length === expected.length, label + ' layer count');
  for (let n = 0; n < actual.length; n++) {
    assert(
      actual[n].length === expected[n].length,
      `${label}: layer ${n + 1}: ${actual[n].length} != ${expected[n].length}`
    );
    const remaining = expected[n].slice();
    for (const a0 of actual[n]) {
      const a = a0.points || a0,
        c = H.tileCentre(a);
      let best = -1,
        d = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dd = H.abs(H.sub(c, H.tileCentre(remaining[i])));
        if (dd < d) {
          d = dd;
          best = i;
        }
      }
      assert(best >= 0 && d < 2e-7, `${label}: unmatched tile in layer ${n + 1} at distance ${d}`);
      remaining.splice(best, 1);
    }
  }
}

export function assertVertexTouch(layers, label) {
  for (let n = 1; n < layers.length; n++) {
    const vertices = new Set();
    for (const poly0 of layers[n - 1])
      for (const z of poly0.points || poly0)
        vertices.add(Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6));
    for (const poly0 of layers[n])
      assert(
        (poly0.points || poly0).some((z) =>
          vertices.has(Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6))
        ),
        `${label}: layer ${n + 1} tile does not touch layer ${n}`
      );
  }
}

export const eq = (a, b) => {
  if (a !== b) throw Error(`expected ${b}, got ${a}`);
};
