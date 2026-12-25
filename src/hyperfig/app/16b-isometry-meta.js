function autoIsometryName(mode, excludeId = null) {
  const prefix = ISOMETRY_NAME_PREFIX[mode] || 'g',
    used = new Set(
      state.objects.filter((o) => o.type === 'isometry' && o.id !== excludeId).map((o) => o.label)
    );
  let n = 1,
    name;
  do {
    const sub = String(n).replace(/\d/g, (d) => ISOMETRY_SUBSCRIPT[+d]);
    name = prefix + sub;
    n++;
  } while (used.has(name));
  return name;
}
function rotationAngleFromPoints(c, p, q) {
  const a = H.mobiusMinus(p, c),
    b = H.mobiusMinus(q, c);
  if (H.abs(a) < 1e-12 || H.abs(b) < 1e-12)
    throw Error('Choose points distinct from the rotation centre');
  return Math.atan2(H.cross(a, b), H.dot(a, b));
}
function signedAxisDistance(g, p, q) {
  const f = H.canonical(g),
    x = f.phi(p).x,
    y = f.phi(q).x,
    d = 2 * (H.artanh(y) - H.artanh(x));
  if (!Number.isFinite(d)) throw Error('Choose finite points on the axis');
  return d;
}
// The chart z ↦ i(1+ξ̄z)/(1−ξ̄z) sends ξ to infinity, where the parabolic map is
// a horizontal translation. projected means q is not on p's horocycle, so the target
// uses q's horizontal coordinate with p's horocycle level instead.
function parabolicMapData(xi, p, q) {
  if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('A parabolic isometry needs an ideal point');
  if (H.abs(p) >= 1 - 1e-10 || H.abs(q) >= 1 - 1e-10) throw Error('Choose two finite points');
  const chart = (z) => H.uhp(H.mul(H.conj(xi), z)),
    a = chart(p),
    b = chart(q),
    target = H.mul(xi, H.fromUhp(H.C(b.x, a.y))),
    t = b.x - a.x;
  if (!Number.isFinite(t)) throw Error('The parabolic parameter is not finite');
  return { t, target, projected: Math.abs(b.y - a.y) > 1e-9 };
}
function isometryTransform(o, stack) {
  const geo = (id) => {
      const r = resolve(id, stack);
      if (!r || !r.geo) throw Error('Choose a geodesic');
      return r.directedGeo || r.geo;
    },
    point = (id) => {
      const fixed = o.staticPoints?.[o.parents.indexOf(id)];
      if (fixed) return fixed;
      const r = resolve(id, stack);
      if (!r || !r.point) throw Error('Choose a point');
      return r.point;
    },
    iso = (id) => {
      const r = resolve(id, stack);
      if (!r || !r.transform) throw Error('Choose an isometry');
      return r.transform;
    };
  switch (o.mode) {
    case 'reflect':
      return ISO.reflection(geo(o.parents[0]));
    case 'rotate':
      return ISO.rotation(
        point(o.parents[0]),
        o.parents.length >= 3
          ? rotationAngleFromPoints(point(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.angle)
      );
    case 'translate':
      return ISO.translation(
        geo(o.parents[0]),
        o.parents.length >= 3 && !o.distanceEdited
          ? signedAxisDistance(geo(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.distance)
      );
    case 'glide':
      return ISO.glide(
        geo(o.parents[0]),
        o.parents.length >= 3 && !o.distanceEdited
          ? signedAxisDistance(geo(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.distance)
      );
    case 'parabolic': {
      const xi = point(o.parents[0]);
      if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('A parabolic isometry needs an ideal point');
      return ISO.parabolic(
        xi,
        o.parents.length >= 3
          ? parabolicMapData(xi, point(o.parents[1]), point(o.parents[2])).t
          : val(o.t)
      );
    }
    case 'pair':
      return ISO.pairMap(...o.parents.map(point), !!o.reflected);
    case 'compose': {
      let t = ISO.identity();
      for (const id of o.components || []) t = ISO.compose(t, iso(id));
      return t;
    }
    case 'inverse':
      return ISO.inverse(iso(o.parents[0]));
    case 'matrix':
      if (o.matrixChart === 'disk') {
        const re = o.matrix.map((row) => row.map(val)),
          im = (
            o.matrixImag || [
              [0, 0],
              [0, 0],
            ]
          ).map((row) => row.map(val));
        return ISO.fromDiskMatrix(H.C(re[0][0], im[0][0]), H.C(re[0][1], im[0][1]), !!o.reflected);
      }
      return ISO.fromUhpMatrix(
        o.matrix.map((row) => row.map(val)),
        !!o.reflected
      );
    default:
      throw Error('Unknown isometry definition');
  }
}
