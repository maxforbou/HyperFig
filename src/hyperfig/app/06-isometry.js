// ==== ISOMETRY (pure, Node-testable) ====
// Each transform is (a,b,reflection): z -> M(z) or M(conj(z)), with M(z)=(a z+b)/(conj(b) z+conj(a)).
const ISO = (() => {
  'use strict';
  const C = H.C,
    one = () => C(1),
    zero = () => C(),
    conj = H.conj,
    EPS = 1e-9;
  function make(a, b, reflection = false, normalize = true) {
    if (!normalize) return { a, b, reflection: !!reflection };
    const n = Math.sqrt(Math.max(1e-30, H.abs2(a) - H.abs2(b)));
    if (!(n > 1e-12)) throw Error('Degenerate isometry matrix');
    return { a: H.scale(a, 1 / n), b: H.scale(b, 1 / n), reflection: !!reflection };
  }
  const identity = () => make(one(), zero());
  const conjMatrix = (t) => ({ a: conj(t.a), b: conj(t.b), reflection: t.reflection });
  function apply(t, z) {
    if (t.reflection) z = conj(z);
    return H.div(H.add(H.mul(t.a, z), t.b), H.add(H.mul(conj(t.b), z), conj(t.a)));
  }
  function compose(s, t) {
    const u = s.reflection ? conjMatrix(t) : t;
    return make(
      H.add(H.mul(s.a, u.a), H.mul(s.b, conj(u.b))),
      H.add(H.mul(s.a, u.b), H.mul(s.b, conj(u.a))),
      s.reflection !== t.reflection,
      false
    );
  }
  function inverse(t) {
    const u = make(conj(t.a), H.neg(t.b), false, false);
    return t.reflection ? { ...conjMatrix(u), reflection: true } : u;
  }
  function power(t, n) {
    if (n < 0) return power(inverse(t), -n);
    let out = identity();
    for (let i = 0; i < n; i++) out = compose(t, out);
    return out;
  }
  function same(s, t, eps = 1e-7) {
    const direct = H.abs(H.sub(s.a, t.a)) < eps && H.abs(H.sub(s.b, t.b)) < eps,
      negative = H.abs(H.add(s.a, t.a)) < eps && H.abs(H.add(s.b, t.b)) < eps;
    return s.reflection === t.reflection && (direct || negative);
  }
  function rotation(a, angle) {
    return compose(
      make(one(), a),
      compose(make(H.rot(one(), angle / 2), zero()), make(one(), H.neg(a)))
    );
  }
  function canonical(g) {
    const f = H.canonical(g),
      m = f.m,
      th = f.theta;
    return {
      phi: make(H.rot(one(), th / 2), H.neg(H.mul(m, H.rot(one(), th / 2)))),
      inv: make(H.rot(one(), -th / 2), H.mul(m, H.rot(one(), th / 2))),
    };
  }
  function translation(g, length) {
    const f = canonical(g),
      // cosh² − sinh² is one by construction. Do not recover it by cancellation.
      step = make(C(Math.cosh(length / 2)), C(Math.sinh(length / 2)), false, false);
    return compose(f.inv, compose(step, f.phi));
  }
  function reflection(g) {
    const f = canonical(g);
    return compose(f.inv, compose(make(one(), zero(), true), f.phi));
  }
  function glide(g, length) {
    return compose(translation(g, length), reflection(g));
  }
  const mm = (A, B) =>
    A.map((r, i) => B[0].map((_, j) => r.reduce((s, x, k) => H.add(s, H.mul(x, B[k][j])), zero())));
  const F = [
      [C(0, 1), C(0, 1)],
      [C(-1), C(1)],
    ],
    Fi = [
      [C(1), C(0, -1)],
      [C(1), C(0, 1)],
    ];
  function fromUhpMatrix(matrix, reflection = false) {
    if (!Array.isArray(matrix) || matrix.length !== 2 || matrix.some((r) => r.length !== 2))
      throw Error('Enter a 2×2 real matrix');
    const det = matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0];
    if (!(Math.abs(det) > 1e-14)) throw Error('The matrix must be invertible');
    // det < 0 already includes z ↦ conj z. Factor it out before the SU(1,1) conversion.
    const conjugated = det < 0 !== !!reflection,
      source = det < 0 ? matrix.map((row) => [row[0], -row[1]]) : matrix,
      scale = Math.sqrt(Math.abs(det)),
      M = source.map((r) => r.map((x) => C(x / scale))),
      T = mm(mm(Fi, M), F),
      a = H.scale(T[0][0], 0.5),
      b = H.scale(T[0][1], 0.5),
      ratio = H.div(conj(a), H.scale(T[1][1], 0.5)),
      theta = Math.atan2(ratio.y, ratio.x) / 2,
      phase = C(Math.cos(theta), Math.sin(theta));
    return make(H.mul(phase, a), H.mul(phase, b), conjugated, false);
  }
  // PSL(2,C) matrices preserving the unit disk have the SU(1,1) form [[a,b],[conj(b),conj(a)]].
  // Scalar complex multiples give the same map, so normalization is validation as well as canonicalization.
  function fromDiskMatrix(a, b, reflection = false) {
    if (!a || !b || ![a.x, a.y, b.x, b.y].every(Number.isFinite))
      throw Error('Enter finite complex a and b');
    const determinant = H.abs2(a) - H.abs2(b);
    if (!(determinant > 1e-14)) throw Error('A disk matrix must satisfy |a|² − |b|² > 0');
    return make(a, b, reflection);
  }
  function toUhp(t) {
    if (t.reflection) {
      const M = toUhp({ ...t, reflection: false });
      return M.map((row) => [row[0], -row[1]]);
    }
    const T = mm(
        mm(F, [
          [t.a, t.b],
          [conj(t.b), conj(t.a)],
        ]),
        Fi
      ),
      flat = T.flat(),
      pivot = flat.reduce((best, x) => (H.abs(x) > H.abs(best) ? x : best), zero()),
      scale = H.div(conj(pivot), C(H.abs(pivot) || 1)),
      M = T.map((r) =>
        r.map((z) => {
          const q = H.mul(z, scale);
          if (Math.abs(q.y) > 1e-6) throw Error('Could not realify the half-plane matrix');
          return q.x;
        })
      );
    // F·Fi = 2iI. Divide by its fixed factor instead of recovering a determinant by cancellation.
    return M.map((row) => row.map((x) => x / 2));
  }
  function parabolic(xi, t) {
    const q = make(H.rot(one(), -Math.atan2(xi.y, xi.x) / 2), zero());
    return compose(
      inverse(q),
      compose(
        fromUhpMatrix([
          [1, t],
          [0, 1],
        ]),
        q
      )
    );
  }
  function pairMap(A, B, A1, B1, reflected = false) {
    const d = H.dist(A, B),
      d1 = H.dist(A1, B1);
    if (Math.abs(d - d1) > 1e-9)
      throw Error(`Distance mismatch: ${d.toFixed(6)} ≠ ${d1.toFixed(6)}`);
    const frame = (P, Q) => {
        const start = make(one(), H.neg(P)),
          at = apply(start, Q),
          u = H.unit(at),
          turn = make(H.rot(one(), -Math.atan2(u.y, u.x) / 2), zero());
        return compose(turn, start);
      },
      source = frame(A, B),
      target = frame(A1, B1);
    return compose(
      inverse(target),
      compose(reflected ? make(one(), zero(), true) : identity(), source)
    );
  }
  function info(t) {
    const M = toUhp(t),
      trace = M[0][0] + M[1][1];
    const absTrace = Math.abs(trace),
      traceEps = 4 * Number.EPSILON * Math.max(1, absTrace);
    const exactIdentity =
      Math.abs(M[0][0] - 1) < 1e-12 &&
      Math.abs(M[0][1]) < 1e-12 &&
      Math.abs(M[1][0]) < 1e-12 &&
      Math.abs(M[1][1] - 1) < 1e-12;
    let kind;
    if (exactIdentity) kind = 'identity';
    else if (t.reflection) kind = same(power(t, 2), identity()) ? 'reflection' : 'glide';
    else
      kind =
        same(t, identity()) || absTrace < 2 - traceEps
          ? 'elliptic'
          : Math.abs(absTrace - 2) <= traceEps
            ? 'parabolic'
            : 'hyperbolic';
    const squaredTrace =
      kind === 'glide' ? Math.abs(toUhp(power(t, 2))[0][0] + toUhp(power(t, 2))[1][1]) : null;
    const a = M[0][0],
      b = M[0][1],
      c = M[1][0],
      d = M[1][1],
      // At the upper-half-plane fixed point z0, c*z0+d has real part trace/2 and
      // imaginary part sign(c)*root/2. This form of -2 arg(c*z0+d) avoids
      // recovering a small angle from 2-|trace| by cancellation.
      root = Math.sqrt(Math.max(0, -((d - a) * (d - a) + 4 * b * c))),
      sign = c !== 0 ? -Math.sign(c) : b !== 0 ? Math.sign(b) : 0;
    let angle = kind === 'elliptic' ? 2 * Math.atan2((sign * root) / 2, trace / 2) : null;
    if (root === 0 && same(t, identity())) angle = 0;
    if (angle <= -Math.PI) angle += 2 * Math.PI;
    else if (angle > Math.PI) angle -= 2 * Math.PI;
    return {
      kind,
      trace,
      matrix: M,
      reflection: t.reflection,
      length:
        kind === 'hyperbolic'
          ? 4 * Math.asinh(Math.sqrt(Math.max(0, absTrace - 2)) / 2)
          : kind === 'glide'
            ? 2 * Math.asinh(Math.sqrt(Math.max(0, squaredTrace - 2)) / 2)
            : null,
      angle,
    };
  }
  return {
    make,
    identity,
    apply,
    compose,
    inverse,
    power,
    same,
    rotation,
    translation,
    reflection,
    glide,
    parabolic,
    pairMap,
    fromUhpMatrix,
    fromDiskMatrix,
    canonical,
    toUhp,
    info,
  };
})();
// ==== END ISOMETRY ====
