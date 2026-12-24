// ==== GTRI ENGINE (pure) ====
/* Lorentzian generalized-triangle engine. No DOM or non-Math dependencies.
 * Pair index 0 is (g2,g3), 1 is (g1,g3), 2 is (g1,g2) (zero-based:
 * 0:(1,2), 1:(0,2), 2:(0,1)). vertex[k] is angle/distance for that pair;
 * side[i] lies on geodesic i. Plain U entries are -cosh(d). Crossed signs:
 * one U: +cosh(d); two U: [+,-] in U-index order; UUU: [+,-,-].
 * All UUU sides are signed: plain sides are positive and crossed sides may
 * be negative. Other sides and all inputs are ordinary positive lengths.
 */
const GTRI = (() => {
  'use strict';
  const EPS = 1e-10,
    TAU = 2 * Math.PI;
  const patternNames = ['III', 'IIA', 'IAA', 'AAA', 'IIU', 'IAU', 'AAU', 'IUU', 'AUU', 'UUU'];
  const patterns = patternNames.map((name) => ({
    name,
    types: name.split(''),
    ideal: [...name].filter((x) => x === 'A').length,
    dof: 3 - [...name].filter((x) => x === 'A').length,
    crossable: name.includes('U'),
  }));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] - a[2] * b[2];
  const norm = (a, k = 1) => {
    const s = Math.sqrt(Math.abs(dot(a, a)));
    return a.map((x) => (k * x) / s);
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    -(a[0] * b[1] - a[1] * b[0]),
  ];
  const det = (G) =>
    G[0][0] * (G[1][1] * G[2][2] - G[1][2] * G[2][1]) -
    G[0][1] * (G[1][0] * G[2][2] - G[1][2] * G[2][0]) +
    G[0][2] * (G[1][0] * G[2][1] - G[1][1] * G[2][0]);
  function inverse(G) {
    const d = det(G),
      a = G[0][0],
      b = G[0][1],
      c = G[0][2],
      e = G[1][1],
      f = G[1][2],
      h = G[2][2];
    return [
      [(e * h - f * f) / d, (c * f - b * h) / d, (b * f - c * e) / d],
      [(c * f - b * h) / d, (a * h - c * c) / d, (b * c - a * f) / d],
      [(b * f - c * e) / d, (b * c - a * f) / d, (a * e - b * b) / d],
    ];
  }
  function getPattern(pattern) {
    if (typeof pattern !== 'string') return pattern;
    const canonical = patterns.find((p) => p.name === pattern);
    if (canonical) return canonical;
    if (!/^[IUA]{3}$/.test(pattern)) return null;
    return {
      name: pattern,
      types: [...pattern],
      ideal: [...pattern].filter((t) => t === 'A').length,
      dof: 3 - [...pattern].filter((t) => t === 'A').length,
      crossable: pattern.includes('U'),
    };
  }
  // Patterns with a V vertex always use the plain Gram matrix (spec 3b/3c): a crossed figure is selected
  // by the signs of its sides, not by a Gram sign flip. UUU, IUU, IIU keep the flip for "crossed".
  function signs(p, crossed) {
    const s = p.types.map((t) => (t === 'I' || t === 'A' ? -1 : -1));
    if (!crossed || p.types.includes('I')) return s;
    const us = p.types.map((t, i) => (t === 'U' ? i : -1)).filter((i) => i >= 0);
    if (us.length === 1) s[us[0]] = 1;
    else if (us.length === 2) s[us[0]] = 1;
    else if (us.length === 3) s[0] = 1;
    return s;
  }
  function gram(pattern, crossed, vertices) {
    const p = getPattern(pattern),
      s = signs(p, crossed),
      G = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      ij = [
        [1, 2],
        [0, 2],
        [0, 1],
      ];
    for (let k = 0; k < 3; k++) {
      const v = vertices[k],
        g = p.types[k] === 'I' ? -Math.cos(v) : p.types[k] === 'A' ? -1 : s[k] * Math.cosh(v);
      const [i, j] = ij[k];
      G[i][j] = G[j][i] = g;
    }
    return G;
  }
  function realizable(pattern, crossed, vertices) {
    return (
      vertices.every(
        (v, i) =>
          getPattern(pattern).types[i] === 'A' ||
          (Number.isFinite(v) && v > 0 && (getPattern(pattern).types[i] !== 'I' || v < Math.PI))
      ) && det(gram(pattern, crossed, vertices)) < 0
    );
  }
  // Jacobi eigendecomposition of a real symmetric 3x3 matrix. Q has eigenvectors as columns.
  function eigenSymmetric(A) {
    const a = A.map((r) => r.slice()),
      q = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
    for (let sweep = 0; sweep < 64; sweep++) {
      let p = 0,
        r = 1,
        m = Math.abs(a[0][1]);
      if (Math.abs(a[0][2]) > m) {
        p = 0;
        r = 2;
        m = Math.abs(a[0][2]);
      }
      if (Math.abs(a[1][2]) > m) {
        p = 1;
        r = 2;
        m = Math.abs(a[1][2]);
      }
      if (m < 1e-14) break;
      const app = a[p][p],
        arr = a[r][r],
        apq = a[p][r],
        tau = (arr - app) / (2 * apq),
        t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau)),
        c = 1 / Math.sqrt(1 + t * t),
        s = t * c;
      for (let k = 0; k < 3; k++)
        if (k !== p && k !== r) {
          const akp = a[k][p],
            akr = a[k][r];
          a[k][p] = a[p][k] = c * akp - s * akr;
          a[k][r] = a[r][k] = s * akp + c * akr;
        }
      a[p][p] = app - t * apq;
      a[r][r] = arr + t * apq;
      a[p][r] = a[r][p] = 0;
      for (let k = 0; k < 3; k++) {
        const qkp = q[k][p],
          qkr = q[k][r];
        q[k][p] = c * qkp - s * qkr;
        q[k][r] = s * qkp + c * qkr;
      }
    }
    return { values: [a[0][0], a[1][1], a[2][2]], vectors: q };
  }
  function normalsFromGram(G) {
    const e = eigenSymmetric(G),
      time = e.values.findIndex((x) => x < 0);
    if (time < 0 || e.values.filter((x) => x < 0).length !== 1)
      throw Error('Gram matrix does not have signature (2,1)');
    const space = [0, 1, 2].filter((k) => k !== time);
    return [0, 1, 2].map((i) => [
      ...space.map((k) => Math.sqrt(Math.abs(e.values[k])) * e.vectors[i][k]),
      Math.sqrt(Math.abs(e.values[time])) * e.vectors[i][time],
    ]);
  }
  function gramOfRows(N) {
    return N.map((a) => N.map((b) => dot(a, b)));
  }
  function diskPoint(p) {
    const t = p[2];
    return { x: p[0] / (1 + t), y: p[1] / (1 + t) };
  }
  function idealPoint(p) {
    return { x: p[0] / p[2], y: p[1] / p[2] };
  }
  function geodesic(n) {
    const r = Math.hypot(n[0], n[1]);
    if (r < 1e-14)
      return {
        diameter: true,
        a: { x: -1, y: 0 },
        b: { x: 1, y: 0 },
        center: { x: 0, y: 0 },
        radius: Infinity,
      };
    const a = n[0] / r,
      b = n[1] / r,
      h = n[2] / r,
      w = Math.sqrt(Math.max(0, 1 - h * h));
    return {
      diameter: Math.abs(h) < 1e-12,
      a: { x: h * a - w * b, y: h * b + w * a },
      b: { x: h * a + w * b, y: h * b - w * a },
      center: Math.abs(h) < 1e-12 ? { x: 0, y: 0 } : { x: a / h, y: b / h },
      radius: Math.abs(h) < 1e-12 ? Infinity : Math.sqrt(Math.max(0, 1 / (h * h) - 1)),
    };
  }
  function vertexValueFromDual(types, k, M) {
    return M[k][k];
  }
  function sidesFromGram(p, crossed, G) {
    const M = inverse(G),
      D = det(G),
      ij = [
        [1, 2],
        [0, 2],
        [0, 1],
      ],
      sides = [Infinity, Infinity, Infinity],
      signed = [Infinity, Infinity, Infinity];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3,
        k = (i + 2) % 3,
        tj = p.types[k],
        tk = p.types[j];
      if (tj === 'A' || tk === 'A') continue;
      const A = G[j][k] - G[i][j] * G[i][k];
      if (tj === 'I' && tk === 'I') {
        const c = Math.abs(A) / Math.sqrt((1 - G[i][j] * G[i][j]) * (1 - G[i][k] * G[i][k]));
        sides[i] = Math.acosh(Math.max(1, c));
      } else if (tj === 'U' && tk === 'U') {
        const den = Math.sqrt((G[i][j] * G[i][j] - 1) * (G[i][k] * G[i][k] - 1)),
          c = -A / den;
        if (p.name === 'UUU') {
          signed[i] = Math.sign(c) * Math.acosh(Math.max(1, Math.abs(c)));
          sides[i] = signed[i];
        } else sides[i] = Math.acosh(Math.max(1, Math.abs(c)));
      } else {
        const u = tj === 'U' ? k : j,
          v = tj === 'U' ? j : k;
        const gu = G[i][u],
          gv = G[i][v],
          den = Math.sqrt((gu * gu - 1) * (1 - gv * gv));
        sides[i] = Math.asinh(Math.abs(A) / den);
      }
    }
    return { sides, dual: M };
  }
  function quantities(pattern, crossed, vertices) {
    const p = getPattern(pattern),
      G = gram(p, crossed, vertices);
    if (det(G) >= 0) throw Error('The three geodesics are not realizable: det G must be negative.');
    return vertices
      .map((v, i) => (p.types[i] === 'A' ? 0 : v))
      .concat(sidesFromGram(p, crossed, G).sides);
  }
  function figure(solution) {
    const p = getPattern(solution.pattern),
      crossed = solution.gramCrossed !== undefined ? !!solution.gramCrossed : !!solution.crossed,
      vertices = solution.plainVertices || solution.vertices || solution.slice(0, 3),
      G = gram(p, crossed, vertices),
      D = det(G);
    if (!(D < 0)) throw Error('The three geodesics are not realizable: det G must be negative.');
    const N = normalsFromGram(G),
      inv = inverse(G),
      dual = [0, 1, 2].map((i) =>
        [0, 1, 2].reduce((v, k) => v.map((x, c) => x + inv[i][k] * N[k][c]), [0, 0, 0])
      );
    const points = dual.map((v, k) => {
      if (p.types[k] === 'I') {
        const q = norm(v, -1);
        if (q[2] < 0) q.forEach((x, i) => (q[i] = -x));
        return diskPoint(q);
      }
      if (p.types[k] === 'A') {
        const q = v[2] < 0 ? v.map((x) => -x) : v;
        return idealPoint(q);
      }
      return null;
    });
    const feet = [null, null, null],
      perps = [null, null, null],
      ij = [
        [1, 2],
        [0, 2],
        [0, 1],
      ];
    for (let k = 0; k < 3; k++)
      if (p.types[k] === 'U') {
        perps[k] = norm(dual[k], 1);
        const [i, j] = ij[k];
        feet[k] = [];
        for (const l of [i, j]) {
          let f = cross(N[l], dual[k]);
          f = norm(f, -1);
          if (f[2] < 0) f = f.map((x) => -x);
          feet[k].push({ line: l, point: diskPoint(f), lorentz: f });
        }
      }
    function incident(vertex, line) {
      if (p.types[vertex] === 'U') {
        const f = feet[vertex].find((f) => f.line === line);
        return f && f.point;
      }
      return points[vertex];
    }
    const q = sidesFromGram(p, crossed, G),
      sides = [0, 1, 2].map((i) => ({
        line: i,
        a: incident((i + 2) % 3, i),
        b: incident((i + 1) % 3, i),
        length: q.sides[i],
      })),
      crossings = [null, null, null];
    for (let k = 0; k < 3; k++)
      if (p.types[k] === 'U') {
        const third = [0, 1, 2].find((x) => !ij[k].includes(x)),
          v = feet[k].map((f) => dot(N[third], f.lorentz));
        crossings[k] = v[0] * v[1] < 0;
      }
    return {
      pattern: p.name,
      crossed,
      G,
      normals: N,
      dual,
      gram: gramOfRows(N),
      vertices,
      quantities: vertices.concat(q.sides),
      sides,
      geodesics: N.map(geodesic),
      points,
      feet,
      crossings,
      orthogeodesics: perps.map((n) => n && geodesic(n)),
      detG: D,
    };
  }
  function combinations(a, k) {
    const out = [];
    function rec(start, v) {
      if (v.length === k) {
        out.push(v.slice());
        return;
      }
      for (let i = start; i <= a.length - (k - v.length); i++) {
        v.push(a[i]);
        rec(i + 1, v);
        v.pop();
      }
    }
    rec(0, []);
    return out;
  }
  function linearSolve(A, b) {
    const n = b.length,
      M = A.map((r, i) => r.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-18) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let v = M[i][n];
      for (let j = i + 1; j < n; j++) v -= M[i][j] * x[j];
      x[i] = v / M[i][i];
    }
    return x;
  }
  function normalizeGiven(given) {
    if (Array.isArray(given)) return given.slice(0, 6);
    if (given && given.vertices && given.sides) return given.vertices.concat(given.sides);
    return [null, null, null, null, null, null];
  }
  function validQuantity(p, i, v, crossed) {
    if (i < 3 && p.types[i] === 'A') return v == null || v === 0;
    if (v == null) return true;
    if (!Number.isFinite(v)) return false;
    if (i < 3 && p.types[i] === 'I') return v > 0 && v < Math.PI;
    if (p.name === 'UUU' && crossed && i >= 3) return v !== 0;
    return v > 0;
  }
  function halton(i, b) {
    let f = 1,
      r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  }
  function solveRaw(pattern, crossed, given) {
    const p = getPattern(pattern);
    if (!p) return { ok: false, error: 'Unknown pattern.' };
    crossed = !!crossed;
    const target = normalizeGiven(given),
      residualTarget = target.slice();
    if (p.name === 'UUU' && crossed)
      for (let i = 3; i < 6; i++)
        if (residualTarget[i] != null) residualTarget[i] = -Math.abs(residualTarget[i]);
    for (let i = 0; i < 6; i++)
      if (!validQuantity(p, i, target[i], crossed))
        return {
          ok: false,
          error:
            i < 3 && p.types[i] === 'I'
              ? 'Angles must be finite and strictly between 0 and π.'
              : 'Lengths must be finite and nonzero; unsigned lengths must be positive. Infinite ideal sides are not inputs.',
        };
    const givenIds = [];
    for (let i = 0; i < 6; i++) {
      if (i < 3 && p.types[i] === 'A') continue;
      if (i >= 3) {
        const j = (i - 3 + 1) % 3,
          k = (i - 3 + 2) % 3;
        if (p.types[k] === 'A' || p.types[j] === 'A') continue;
      }
      if (target[i] != null) givenIds.push(i);
    }
    if (givenIds.length !== p.dof)
      return {
        ok: false,
        error: `Enter exactly ${p.dof} finite ${p.dof === 1 ? 'quantity' : 'quantities'}; ideal angles and infinite sides are fixed.`,
      };
    if (
      p.name === 'III' &&
      [0, 1, 2].every((i) => target[i] != null) &&
      target[0] + target[1] + target[2] >= Math.PI - 1e-12
    )
      return {
        ok: false,
        error: `No solution: the angle sum must be less than π (α + β + γ < π); the given sum is ${target[0] + target[1] + target[2]}.`,
      };
    if (p.dof === 0)
      return {
        ok: true,
        solutions: [makeSolution(p, crossed, [0, 0, 0])],
        method: 'unique ideal triangle',
      };
    // All vertex data determine G directly. VVV SSS and UUU six-side data use the dual cosine law.
    if (givenIds.every((i) => i < 3)) {
      if (!realizable(p, crossed, target.slice(0, 3)))
        return {
          ok: false,
          error:
            'No realizable figure: the vertex data give det G ≥ 0, but three geodesics require det G < 0.',
        };
      return {
        ok: true,
        solutions: [makeSolution(p, crossed, target.slice(0, 3))],
        method: 'direct Gram construction',
      };
    }
    if (p.name === 'III' && givenIds.every((i) => i >= 3)) {
      const a = target.slice(3),
        v = [0, 1, 2].map((i) => {
          const j = (i + 1) % 3,
            k = (i + 2) % 3,
            c =
              (Math.cosh(a[j]) * Math.cosh(a[k]) - Math.cosh(a[i])) /
              (Math.sinh(a[j]) * Math.sinh(a[k]));
          return Math.acos(Math.max(-1, Math.min(1, c)));
        });
      if (v.every(Number.isFinite) && realizable(p, false, v))
        return {
          ok: true,
          solutions: [makeSolution(p, false, v)],
          method: 'second hyperbolic cosine law',
        };
      return {
        ok: false,
        error: 'No solution: the three sides violate the hyperbolic triangle cosine law.',
      };
    }
    if (p.name === 'UUU' && !crossed && givenIds.every((i) => i >= 3)) {
      const a = target.slice(3),
        v = [0, 1, 2].map((i) => {
          const j = (i + 1) % 3,
            k = (i + 2) % 3,
            c =
              (Math.cosh(a[j]) * Math.cosh(a[k]) + Math.cosh(a[i])) /
              (Math.sinh(a[j]) * Math.sinh(a[k]));
          return c > 1 ? Math.acosh(c) : NaN;
        });
      if (v.every(Number.isFinite) && realizable(p, false, v))
        return {
          ok: true,
          solutions: [makeSolution(p, false, v)],
          method: 'dual right-hexagon cosine law',
        };
    }
    const unknown = [];
    for (let i = 0; i < 6; i++) {
      if (i < 3 && p.types[i] === 'A') continue;
      if (i >= 3) {
        const j = (i - 3 + 1) % 3,
          k = (i - 3 + 2) % 3;
        if (p.types[k] === 'A' || p.types[j] === 'A') continue;
      }
      if (target[i] == null) unknown.push(i);
    }
    function decode(z, i) {
      if (i < 3 && p.types[i] === 'I') return Math.PI / (1 + Math.exp(-z));
      if (p.name === 'UUU' && crossed && i >= 3) return Math.sinh(z);
      return Math.exp(z);
    }
    function encode(v, i) {
      if (i < 3 && p.types[i] === 'I') return Math.log(v / (Math.PI - v));
      if (p.name === 'UUU' && crossed && i >= 3) return Math.asinh(v);
      return Math.log(Math.abs(v));
    }
    function evaluate(z) {
      const q = target.slice();
      for (let k = 0; k < unknown.length; k++) q[unknown[k]] = decode(z[k], unknown[k]);
      for (let i = 0; i < 3; i++) if (p.types[i] === 'A') q[i] = 0;
      const G = gram(p, crossed, q.slice(0, 3)),
        D = det(G);
      if (!(D < 0) || !Number.isFinite(D)) return null;
      let sides;
      try {
        sides =
          p.name === 'UUU' && crossed
            ? lawData(p, true, q.slice(0, 3)).signed
            : sidesFromGram(p, crossed, G).sides;
      } catch (e) {
        return null;
      }
      for (let i = 0; i < 3; i++) q[i + 3] = sides[i];
      const r = givenIds.map((i) => {
        const a = q[i],
          b = residualTarget[i];
        if (!Number.isFinite(a)) return null;
        if (i < 3 && p.types[i] === 'I') return a - b;
        if (p.name === 'UUU' && crossed && i >= 3) return (a - b) / Math.max(1, Math.abs(b));
        return Math.log(Math.abs(a) / Math.abs(b));
      });
      return r.every((x) => x !== null && Number.isFinite(x)) ? { q, r, D } : null;
    }
    function residual(z) {
      const e = evaluate(z);
      return e && e.r;
    }
    function norm2(r) {
      return r.reduce((s, x) => s + x * x, 0);
    }
    function newton(z) {
      let e = evaluate(z);
      if (!e) return null;
      let lambda = 1e-3,
        cost = norm2(e.r);
      const n = z.length;
      for (let iter = 0; iter < 100 && cost > 1e-23; iter++) {
        const J = e.r.map(() => Array(n).fill(0));
        for (let j = 0; j < n; j++) {
          const h = 1e-5,
            za = z.slice(),
            zb = z.slice();
          za[j] += h;
          zb[j] -= h;
          const ra = residual(za),
            rb = residual(zb);
          if (!ra || !rb) return null;
          for (let i = 0; i < e.r.length; i++) J[i][j] = (ra[i] - rb[i]) / (2 * h);
        }
        const A = Array.from({ length: n }, () => Array(n).fill(0)),
          b = Array(n).fill(0);
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            for (let k = 0; k < e.r.length; k++) A[i][j] += J[k][i] * J[k][j];
          }
          A[i][i] += lambda * Math.max(1, A[i][i]);
          for (let k = 0; k < e.r.length; k++) b[i] -= J[k][i] * e.r[k];
        }
        const step = linearSolve(A, b);
        if (!step) return null;
        const zn = z.map((x, i) => x + step[i]),
          en = evaluate(zn);
        if (en) {
          const cn = norm2(en.r);
          if (cn < cost) {
            z = zn;
            e = en;
            cost = cn;
            lambda = Math.max(1e-9, lambda * 0.25);
            continue;
          }
        }
        lambda = Math.min(1e12, lambda * 10);
      }
      return cost < 1e-14 ? e.q : null;
    }
    const starts = [],
      maxAttempts = 1400,
      primes = [2, 3, 5, 7, 11, 13];
    for (let attempt = 1; attempt <= maxAttempts && starts.length < 88; attempt++) {
      const z = unknown.map((idx, j) => {
        const u = halton(attempt, primes[j]),
          v = halton(attempt + 17, primes[j] + 1);
        if (idx < 3 && p.types[idx] === 'I') return (u - 0.5) * 6;
        return (u - 0.5) * (unknown.length === 1 ? 14 : 8) + (v - 0.5) * 0.8;
      });
      if (evaluate(z)) starts.push(z);
    }
    if (!starts.length)
      return {
        ok: false,
        error: 'No realizable starting point: check the strict inequalities and det G < 0.',
      };
    const solutions = [];
    for (const z of starts) {
      const q = newton(z);
      if (!q) continue;
      const sol = makeSolution(p, crossed, q.slice(0, 3));
      if (p.name === 'UUU' && crossed && sol.middle == null) continue;
      if (
        givenIds.some((i) => {
          const a = sol.quantities[i],
            b = target[i];
          return (
            Math.abs(
              (p.name === 'UUU' && crossed && i >= 3 ? Math.abs(a) : a) -
                (p.name === 'UUU' && crossed && i >= 3 ? Math.abs(b) : b)
            ) >
            2e-7 * Math.max(1, Math.abs(a), Math.abs(b))
          );
        })
      )
        continue;
      if (
        p.name === 'III' &&
        sol.vertices[0] + sol.vertices[1] + sol.vertices[2] >= Math.PI - 1e-10
      )
        continue;
      if (
        sol.quantities.some(
          (v, i) =>
            Number.isFinite(v) &&
            i >= 3 &&
            (crossed && p.name === 'UUU' ? Math.abs(v) < 1e-10 : v < 1e-10)
        )
      )
        continue;
      const key = sol.quantities
        .map((v, i) => (Number.isFinite(v) ? v.toPrecision(8) : String(v)))
        .join('|');
      if (
        !solutions.some((s) =>
          s.solution.quantities.every(
            (v, i) =>
              v === sol.quantities[i] ||
              (Number.isFinite(v) &&
                Number.isFinite(sol.quantities[i]) &&
                Math.abs(v - sol.quantities[i]) <
                  2e-7 * Math.max(1, Math.abs(v), Math.abs(sol.quantities[i])))
          )
        )
      )
        solutions.push({ key, solution: sol });
    }
    if (!solutions.length)
      return {
        ok: false,
        error:
          'No solution found: the data violate a strict realizability or side-length inequality (det G < 0 is required).',
      };
    solutions.sort((a, b) => a.key.localeCompare(b.key));
    return {
      ok: true,
      solutions: solutions.map((s) => s.solution),
      method: 'deterministic multi-start Newton solve',
    };
  }
  function makeSolution(p, crossed, vertices) {
    const v = vertices.slice(0, 3).map((x, i) => (p.types[i] === 'A' ? 0 : x)),
      law = p.name === 'UUU' && crossed ? lawData(p, true, v) : null,
      q = law
        ? v.map((x, i) => (p.types[i] === 'A' ? 0 : x)).concat(law.signed)
        : quantities(p, crossed, v);
    return {
      pattern: p.name,
      crossed: !!crossed,
      vertices: v,
      sides: q.slice(3),
      quantities: q,
      middle: law && law.middle,
      signedSides: law && law.signed,
      detG: det(gram(p, crossed, v)),
    };
  }
  // ---- Spec 3b/3c/3d: signed sides, classification, interior-angle solver, identities ----
  // Vertex m (0-based) is the pair of geodesics other than g_{m+1}; side i lies on g_{i+1} and is opposite vertex i.
  const PAIRS = [
    [1, 2],
    [0, 2],
    [0, 1],
  ];
  function lawC(p, crossed, v) {
    const G = gram(p, crossed, v);
    return [0, 1, 2].map((k) => -G[PAIRS[k][0]][PAIRS[k][1]]);
  }
  function lawS(p, v) {
    return p.types.map((t, k) => (t === 'I' ? Math.sin(v[k]) : t === 'A' ? 0 : Math.sinh(v[k])));
  }
  function sameType(p, i) {
    return p.types[(i + 1) % 3] === p.types[(i + 2) % 3];
  }
  function finiteSide(p, i) {
    return p.types[(i + 1) % 3] !== 'A' && p.types[(i + 2) % 3] !== 'A';
  }
  function sidesL2(p, C, S) {
    return [0, 1, 2].map((i) => {
      if (!finiteSide(p, i)) return Infinity;
      const j = (i + 1) % 3,
        k = (i + 2) % 3,
        r = (C[i] + C[j] * C[k]) / (S[j] * S[k]);
      return sameType(p, i) ? Math.sign(r) * Math.acosh(Math.max(1, Math.abs(r))) : Math.asinh(r);
    });
  }
  // Law data in the plain convention (angle cos v | 1 | cosh v at U). Crossed hexagon: C_m = −cosh v_m for the
  // geodesic g_{m+1} that separates the other two; then all three signed sides are negative.
  function lawData(pattern, crossed, v) {
    const p = getPattern(pattern);
    crossed = !!crossed;
    let C = lawC(p, crossed, v);
    const S = lawS(p, v);
    let signed = sidesL2(p, C, S),
      middle = null;
    if (p.name === 'UUU' && crossed) {
      for (let m = 0; m < 3; m++) {
        const Cm = v.map((x, k) => (k === m ? -1 : 1) * Math.cosh(x)),
          sm = sidesL2(p, Cm, S);
        if (sm.every((x) => x < 0)) {
          C = Cm;
          signed = sm;
          middle = m;
          break;
        }
      }
    }
    return { C, S, signed, middle };
  }
  function signedSides(pattern, crossed, v) {
    return lawData(pattern, crossed, v).signed;
  }
  // Classification (spec 3b/3c). Returns the figure type and the figure (interior) angles.
  function classify(pattern, crossed, v) {
    const p = getPattern(pattern),
      L = lawData(p, crossed, v),
      s = L.signed,
      fv = v.map((x, k) => (p.types[k] === 'A' ? 0 : x));
    const base = { signed: s, middle: L.middle, figureVertices: fv, crossingVertex: null };
    if ([0, 1, 2].some((i) => Number.isFinite(s[i]) && Math.abs(s[i]) < 1e-9))
      return { ...base, type: 'invalid', reason: 'a side of length zero' };
    if (!p.types.includes('I')) return { ...base, type: crossed ? 'crossed' : 'plain' };
    const neg = [0, 1, 2].filter((i) => Number.isFinite(s[i]) && s[i] < 0);
    if (!neg.length) return { ...base, type: 'plain' };
    if (p.name === 'III')
      return { ...base, type: 'invalid', reason: 'not a triangle with these angles' };
    const ks = [0, 1, 2].filter((k) => p.types[k] === 'I' && neg.every((i) => i !== k));
    if (neg.length === 1 && ks.length === 1) {
      const k = ks[0],
        f = fv.slice();
      f[k] = Math.PI - v[k];
      return { ...base, type: 'crossed', crossingVertex: k, figureVertices: f };
    }
    return {
      ...base,
      type: 'invalid',
      reason: 'the convex figure with supplementary angles (solved separately)',
    };
  }
  function decorate(p, gramCrossed, plainVertices, c) {
    const raw = makeSolution(p, gramCrossed, plainVertices);
    const absSides = c.signed.map((x) => (Number.isFinite(x) ? Math.abs(x) : x));
    const sides = p.name === 'UUU' && gramCrossed ? raw.sides : absSides;
    return {
      pattern: p.name,
      crossed: c.type === 'crossed',
      type: c.type,
      gramCrossed: !!gramCrossed,
      plainVertices: raw.vertices,
      vertices: c.figureVertices,
      sides,
      signedSides: c.signed,
      quantities: c.figureVertices.concat(sides),
      crossingVertex: c.crossingVertex,
      middle: c.middle,
      detG: raw.detG,
    };
  }
  function sameSolution(a, b) {
    return a.quantities.every(
      (x, i) =>
        x === b.quantities[i] ||
        (Number.isFinite(x) &&
          Number.isFinite(b.quantities[i]) &&
          Math.abs(x - b.quantities[i]) < 2e-7 * Math.max(1, Math.abs(x)))
    );
  }
  function solve(pattern, crossed, given) {
    const p = getPattern(pattern);
    if (!p) return { ok: false, error: 'Unknown pattern.' };
    crossed = !!crossed;
    if (p.name === 'III' && crossed)
      return { ok: false, error: 'Triangles have no crossed variant.' };
    if (p.name === 'AAA' && crossed)
      return { ok: false, error: 'Ideal triangles have no crossed variant.' };
    const target = normalizeGiven(given),
      angleIds = [0, 1, 2].filter((k) => p.types[k] === 'I' && target[k] != null);
    const masks = p.types.includes('I') && p.name !== 'III' ? 1 << angleIds.length : 1;
    const sols = [],
      alternatives = [];
    let lastError = null,
      otherType = 0,
      method = null;
    for (let mask = 0; mask < masks; mask++) {
      const t = target.slice();
      angleIds.forEach((k, b) => {
        if ((mask >> b) & 1) t[k] = Math.PI - t[k];
      });
      const gramCrossed = p.types.includes('I') ? false : crossed,
        r = solveRaw(p, gramCrossed, t);
      if (!r.ok) {
        lastError = r.error;
        continue;
      }
      method = r.method;
      for (const s of r.solutions) {
        const c = classify(p, gramCrossed, s.vertices);
        if (c.type === 'invalid') {
          lastError = `No figure: ${c.reason}.`;
          continue;
        }
        if ((c.type === 'crossed') !== crossed) {
          otherType++;
          const alt = decorate(p, gramCrossed, s.vertices, c);
          if (!alternatives.some((x) => sameSolution(x, alt))) alternatives.push(alt);
          continue;
        }
        if (
          p.types.includes('I') &&
          angleIds.some((k) => Math.abs(c.figureVertices[k] - target[k]) > 1e-7)
        )
          continue;
        const sol = decorate(p, gramCrossed, s.vertices, c);
        if (sol.quantities.slice(3).some((x) => Number.isFinite(x) && Math.abs(x) < 1e-10)) {
          lastError = 'No realizable figure: a side or common-perpendicular length is zero.';
          continue;
        }
        if (!sols.some((x) => sameSolution(x, sol))) sols.push(sol);
      }
    }
    if (!sols.length) {
      if (otherType) {
        const alt = alternatives[0],
          k = alt.crossingVertex,
          detail =
            k == null
              ? ''
              : ` with angle π − ${['α', 'β', 'γ'][k]} = ${Number(alt.vertices[k].toFixed(6))}`;
        return {
          ok: false,
          error: `No ${crossed ? 'crossed' : 'convex'} figure: these data give the ${crossed ? 'plain' : 'crossed'} figure ${alt.crossed ? '×' : ''}${p.name}${detail}.`,
          alternative: alt,
          alternatives,
        };
      }
      return { ok: false, error: lastError || 'No solution.' };
    }
    return {
      ok: true,
      solutions: sols,
      method: (method || '') + (masks > 1 ? ' (interior-angle convention, spec 3c)' : ''),
    };
  }
  // Measured check data: |side| from the Poincaré distance of the drawn endpoints, sign from L2.
  function measuredSides(solution) {
    const f = figure(solution),
      L = lawData(
        solution.pattern,
        solution.gramCrossed !== undefined ? solution.gramCrossed : solution.crossed,
        solution.plainVertices || solution.vertices
      );
    return f.sides.map((sd, i) => {
      if (!Number.isFinite(L.signed[i]) || !sd.a || !sd.b) return Infinity;
      const rr = (x) => x.x * x.x + x.y * x.y,
        d2 = (sd.a.x - sd.b.x) ** 2 + (sd.a.y - sd.b.y) ** 2;
      return Math.sign(L.signed[i]) * Math.acosh(1 + (2 * d2) / ((1 - rr(sd.a)) * (1 - rr(sd.b))));
    });
  }
  function positiveCrossedMeasurements(solution) {
    const f = figure(solution),
      dist = (a, b) => {
        const aa = (z) => z.x * z.x + z.y * z.y;
        return Math.acosh(
          Math.max(1, 1 + (2 * ((a.x - b.x) ** 2 + (a.y - b.y) ** 2)) / ((1 - aa(a)) * (1 - aa(b))))
        );
      },
      tangent = (g, at, target) => {
        const toward = { x: target.x - at.x, y: target.y - at.y };
        let t;
        if (g.diameter) t = toward;
        else {
          t = { x: -(at.y - g.center.y), y: at.x - g.center.x };
          if (t.x * toward.x + t.y * toward.y < 0) t = { x: -t.x, y: -t.y };
        }
        const n = Math.hypot(t.x, t.y);
        return { x: t.x / n, y: t.y / n };
      };
    const vertices = [0, 1, 2].map((k) => {
      const type = f.pattern[k];
      if (type === 'A') return 0;
      if (type === 'U') return dist(...f.feet[k].map((foot) => foot.point));
      const at = f.points[k],
        rays = [];
      for (const side of f.sides) {
        const ends = [side.a, side.b],
          end = ends.findIndex((q) => q && Math.hypot(q.x - at.x, q.y - at.y) < 1e-8);
        if (end >= 0) rays.push(tangent(f.geodesics[side.line], at, ends[1 - end]));
      }
      if (rays.length !== 2) throw Error('Cannot measure the two incident sides at vertex ' + k);
      const [u, v] = rays;
      return Math.atan2(Math.abs(u.x * v.y - u.y * v.x), u.x * v.x + u.y * v.y);
    });
    return vertices.concat(
      f.sides.map((side, i) =>
        finiteSide(getPattern(solution.pattern), i) && side.a && side.b
          ? dist(side.a, side.b)
          : Infinity
      )
    );
  }
  // Display-only quantities: solver signs remain available on the solution itself.
  function displayQuantities(solution) {
    return solution && solution.crossed
      ? positiveCrossedMeasurements(solution)
      : [...(solution?.quantities || [])];
  }
  function crossedIdentityLaws(p, sol, add) {
    const vertexNames = ['α', 'β', 'γ'],
      vertexTex = ['\\alpha', '\\beta', '\\gamma'],
      sideNames = ['a', 'b', 'c'];
    const us = p.types.map((t, i) => (t === 'U' ? i : -1)).filter((i) => i >= 0),
      canonical = us.length === 3 ? 0 : us.length === 2 ? 1 : 2;
    let x = us[0];
    if (sol) {
      const crossings = figure(sol).crossings,
        actual = us.filter((k) => crossings[k]);
      if (actual.length === 1) x = actual[0];
      else if (actual.length > 1)
        throw Error('More than one crossing vertex: ' + actual.join(', '));
      else if (sol.middle != null) x = sol.middle;
      else if (us.length === 1) x = us[0];
    } else if (us.length === 1) x = us[0];
    const rotation = (canonical - x + 3) % 3,
      ordinary = p.types.findIndex((type) => type !== 'U'),
      otherU = us.find((k) => k !== x),
      // Preserve both the crossing and the type roles. In IUU the sole ordinary
      // vertex is canonical alpha; beta is the actual crossing, not a rotation of
      // the other U into the ordinary position.
      toActual =
        us.length === 1 || us.length === 3
          ? (k) => (k - rotation + 3) % 3
          : (k) => (k === 0 ? ordinary : k === 1 ? x : otherU),
      fromActual =
        us.length === 1 || us.length === 3
          ? (k) => (k + rotation) % 3
          : (k) => (k === ordinary ? 0 : k === x ? 1 : 2),
      same = (i) => p.types[toActual((i + 1) % 3)] === p.types[toActual((i + 2) % 3)],
      fin = [0, 1, 2].filter((i) => finiteSide(p, toActual(i))),
      V = (k, tex) => (tex ? vertexTex[toActual(k)] : vertexNames[toActual(k)]),
      S = (i) => sideNames[toActual(i)],
      Ct = (k, tex = false) => {
        const type = p.types[toActual(k)];
        return type === 'A'
          ? '1'
          : (type === 'I' ? (tex ? '\\cos ' : 'cos ') : tex ? '\\cosh ' : 'cosh ') + V(k, tex);
      },
      St = (k, tex = false) => {
        const type = p.types[toActual(k)];
        return type === 'A'
          ? '0'
          : (type === 'I' ? (tex ? '\\sin ' : 'sin ') : tex ? '\\sinh ' : 'sinh ') + V(k, tex);
      },
      Phi = (i, tex = false) =>
        (same(i) ? (tex ? '\\cosh ' : 'cosh ') : tex ? '\\sinh ' : 'sinh ') + S(i),
      Psi = (i, tex = false) =>
        (same(i) ? (tex ? '\\sinh ' : 'sinh ') : tex ? '\\cosh ' : 'cosh ') + S(i);
    add(
      `Crossed figure: the plain laws with cosh -> -cosh at the crossed vertex ${V(canonical)} and C -> -C for every side.`,
      `\\text{Crossed figure: }\\cosh\\mapsto-\\cosh\\text{ at the crossed vertex }` +
        `${vertexTex[x]}\\text{ and }C\\mapsto-C\\text{ for every side.}`,
      () => 0
    );
    const sameValue = (p, i) => p.types[(i + 1) % 3] === p.types[(i + 2) % 3],
      values = (s) => {
        const measured = positiveCrossedMeasurements(s),
          mapped = toActual;
        return {
          C: (k) =>
            p.types[mapped(k)] === 'A'
              ? 1
              : p.types[mapped(k)] === 'I'
                ? Math.cos(measured[mapped(k)])
                : Math.cosh(measured[mapped(k)]),
          S: (k) =>
            p.types[mapped(k)] === 'A'
              ? 0
              : p.types[mapped(k)] === 'I'
                ? Math.sin(measured[mapped(k)])
                : Math.sinh(measured[mapped(k)]),
          Phi: (i) =>
            sameValue(p, toActual(i))
              ? Math.cosh(measured[3 + toActual(i)])
              : Math.sinh(measured[3 + toActual(i)]),
          Psi: (i) =>
            sameValue(p, toActual(i))
              ? Math.sinh(measured[3 + toActual(i)])
              : Math.cosh(measured[3 + toActual(i)]),
        };
      },
      product = (factors, tex) => {
        if (factors.some((factor) => factor === '0')) return null;
        const kept = factors.filter((factor) => factor !== '1');
        // Expand products in the sheet's order, including its cyclic variants.
        const key = (factor) => {
          const name = factor.slice(factor.lastIndexOf(' ') + 1),
            side = sideNames.includes(name);
          return side ? sideNames.indexOf(name) : vertexNames.indexOf(name);
        };
        const name0 = kept[0]?.slice(kept[0].lastIndexOf(' ') + 1),
          name1 = kept[1]?.slice(kept[1].lastIndexOf(' ') + 1);
        if (
          (sideNames.includes(name0) && sideNames.includes(name1)) ||
          (vertexNames.includes(name0) && vertexNames.includes(name1))
        ) {
          const ordered = [kept[0], kept[1]].sort((a, b) => key(a) - key(b));
          kept.splice(0, 2, ...ordered);
        }
        return kept.length ? kept.join(tex ? '\\,' : ' ') : '1';
      },
      terms = (parts, tex) => {
        let result = '';
        for (const [sign, factors] of parts) {
          const rendered = product(
            factors.map((factor) => factor(tex)),
            tex
          );
          if (rendered === null) continue;
          if (!result) result = (sign < 0 ? (tex ? '-' : '−') : '') + rendered;
          else result += (sign < 0 ? (tex ? ' - ' : ' − ') : ' + ') + rendered;
        }
        return result || '0';
      },
      law = (i, left, check, parts) => {
        const text = terms(parts, false),
          latex = terms(parts, true);
        add(left(false) + ' = ' + text, left(true) + '=' + latex, (s) => {
          const V = values(s),
            value = (factor) => {
              if (factor === '0' || factor === '1') return Number(factor);
              const split = factor.lastIndexOf(' '),
                kind = factor.slice(0, split),
                name = factor.slice(split + 1),
                displayed = vertexNames.includes(name)
                  ? vertexNames.indexOf(name)
                  : sideNames.indexOf(name);
              if (displayed < 0) throw Error('Unknown identity factor ' + factor);
              const k = fromActual(displayed),
                side = sideNames.includes(name);
              if (kind === 'cos') return V.C(k);
              if (kind === 'sin') return V.S(k);
              if (kind === 'cosh') return side ? (same(k) ? V.Phi(k) : V.Psi(k)) : V.C(k);
              if (kind === 'sinh') return side ? (same(k) ? V.Psi(k) : V.Phi(k)) : V.S(k);
              throw Error('Unknown factor ' + factor);
            },
            result = check(V),
            expected = parts.reduce((sum, [sign, parts]) => {
              const product = parts.reduce(
                (product, factor) =>
                  product * value(typeof factor === 'function' ? factor(false) : factor),
                1
              );
              return sum + sign * product;
            }, 0);
          return Math.abs(result - expected) / Math.max(1, Math.abs(result), Math.abs(expected));
        });
      };
    const i = (k) => (k + 1) % 3,
      j = (k) => (k + 2) % 3;
    if (us.length === 1)
      for (const k of fin) {
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            [
              [k < 2 ? -1 : 1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
              [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
            ]
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k < 2 ? -1 : 1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    else if (us.length === 2)
      for (const k of fin) {
        const first =
          k === 0
            ? [
                [-1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
                [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
              ]
            : k === 1
              ? [
                  [1, [(tex) => Phi(j(k), tex), (tex) => Phi(i(k), tex)]],
                  [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
                ]
              : [
                  [1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
                  [-1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
                ];
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            first
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k === 1 ? 1 : -1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    else
      for (const k of fin) {
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            [
              [1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
              [
                k === 0 ? 1 : -1,
                [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)],
              ],
            ]
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k === 0 ? 1 : -1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    if (fin.length === 3)
      add(
        `${St(0)} / ${Psi(0)} = ${St(1)} / ${Psi(1)} = ${St(2)} / ${Psi(2)}`,
        `\\frac{${St(0, 1)}}{${Psi(0, 1)}}=\\frac{${St(1, 1)}}{${Psi(1, 1)}}=\\frac{${St(2, 1)}}{${Psi(2, 1)}}`,
        (s) => {
          const V = values(s),
            ratios = [0, 1, 2].map((k) => V.S(k) / V.Psi(k));
          return (Math.max(...ratios) - Math.min(...ratios)) / Math.max(...ratios.map(Math.abs));
        }
      );
  }

  function identities(pattern, crossed, ctx) {
    const p = getPattern(pattern);
    crossed = !!crossed;
    ctx = ctx || {};
    const sol = ctx.solution || null,
      out = [];
    const middle = sol && sol.middle != null ? sol.middle : 0;
    const vertexNames = ['α', 'β', 'γ'],
      vertexTex = ['\\alpha', '\\beta', '\\gamma'],
      sideNames = ['a', 'b', 'c'];
    const vName = (k, tex) => (tex ? vertexTex[k] : vertexNames[k]);
    const sN = (i) => sideNames[i],
      vN = (k, tex) => vName(k, tex);
    const Ct = (k, tex) =>
      p.types[k] === 'I'
        ? tex
          ? `\\cos ${vN(k, 1)}`
          : `cos ${vN(k)}`
        : p.types[k] === 'A'
          ? '1'
          : (p.name === 'UUU' && crossed && k === middle ? '−' : '') +
            (tex ? `\\cosh ${vN(k, 1)}` : `cosh ${vN(k)}`);
    const St = (k, tex) =>
      p.types[k] === 'I'
        ? tex
          ? `\\sin ${vN(k, 1)}`
          : `sin ${vN(k)}`
        : tex
          ? `\\sinh ${vN(k, 1)}`
          : `sinh ${vN(k)}`;
    const Phi = (i, tex) =>
      sameType(p, i)
        ? tex
          ? `\\cosh ${sN(i, 1)}`
          : `cosh ${sN(i)}`
        : tex
          ? `\\sinh ${sN(i, 1)}`
          : `sinh ${sN(i)}`;
    const Psi = (i, tex) =>
      sameType(p, i)
        ? tex
          ? `\\sinh ${sN(i, 1)}`
          : `sinh ${sN(i)}`
        : tex
          ? `\\cosh ${sN(i, 1)}`
          : `cosh ${sN(i)}`;
    const prod = (a, b, tex) => (a === '1' ? b : b === '1' ? a : `${a}${tex ? '\\,' : ' '}${b}`);
    function add(text, latex, check) {
      out.push({ text, latex, check });
    }
    const L = (s) =>
      lawData(
        p,
        s.gramCrossed !== undefined ? s.gramCrossed : crossed,
        s.plainVertices || s.vertices
      );
    const phiV = (i, s) => (sameType(p, i) ? Math.sign(s) * Math.cosh(s) : Math.sinh(s)),
      psiV = (i, s) => (sameType(p, i) ? Math.sinh(s) : Math.cosh(s));
    const rel = (a, b) => Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
    const fin = [0, 1, 2].filter((i) => finiteSide(p, i));
    if (crossed) {
      crossedIdentityLaws(p, sol, add);
      return out;
    }
    if (fin.some((i) => sameType(p, i)))
      add(
        'Sides are signed (spec 3b): for a side between vertices of the same type, "cosh s" means sgn(s)·cosh s and "sinh s" is signed.',
        '\\text{signed sides}',
        () => 0
      );
    for (const i of fin) {
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      add(
        `${Phi(i)} = (${Ct(i)} + ${prod(Ct(j), Ct(k))}) / (${prod(St(j), St(k))})`,
        `${Phi(i, 1)}=\\frac{${Ct(i, 1)}+${prod(Ct(j, 1), Ct(k, 1), 1)}}{${prod(St(j, 1), St(k, 1), 1)}}`,
        (s) => {
          const D = L(s),
            m = measuredSides(s);
          return rel(phiV(i, m[i]), (D.C[i] + D.C[j] * D.C[k]) / (D.S[j] * D.S[k]));
        }
      );
    }
    if (fin.length === 3) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3,
          k = (i + 2) % 3,
          eps = p.types[i] === 'I' ? 1 : -1;
        add(
          `${Ct(i)} = (${eps > 0 ? '−' : ''}${Phi(i)} + ${prod(Phi(j), Phi(k))}) / (${prod(Psi(j), Psi(k))})`,
          `${Ct(i, 1)}=\\frac{${eps > 0 ? '-' : ''}${Phi(i, 1)}+${prod(Phi(j, 1), Phi(k, 1), 1)}}{${prod(Psi(j, 1), Psi(k, 1), 1)}}`,
          (s) => {
            const D = L(s),
              m = measuredSides(s);
            return rel(
              D.C[i],
              (-eps * phiV(i, m[i]) + phiV(j, m[j]) * phiV(k, m[k])) /
                (psiV(j, m[j]) * psiV(k, m[k]))
            );
          }
        );
      }
      add(
        `${St(0)} / ${Psi(0)} = ${St(1)} / ${Psi(1)} = ${St(2)} / ${Psi(2)}`,
        `\\frac{${St(0, 1)}}{${Psi(0, 1)}}=\\frac{${St(1, 1)}}{${Psi(1, 1)}}=\\frac{${St(2, 1)}}{${Psi(2, 1)}}`,
        (s) => {
          const D = L(s),
            m = measuredSides(s),
            r = [0, 1, 2].map((i) => D.S[i] / psiV(i, m[i]));
          return (Math.max(...r) - Math.min(...r)) / Math.max(...r.map(Math.abs));
        }
      );
    }
    if (p.types.every((t) => t === 'A'))
      add('The ideal triangle is unique up to isometry.', '\\alpha=\\beta=\\gamma=0', () => 0);
    if (p.types.filter((t) => t === 'A').length === 2 && p.types.includes('U'))
      add(
        'The orthogeodesic length γ is the only invariant; all sides are infinite.',
        '\\gamma>0,\\quad a=b=c=\\infty',
        () => 0
      );
    if (p.types.filter((t) => t === 'A').length === 2 && !p.types.includes('U'))
      add(
        'One finite angle α; the other two vertices are ideal and every side is infinite.',
        '0<\\alpha<\\pi',
        () => 0
      );
    // Spec 3d: right-angle subcases (plain figures only).
    const right =
      ctx.right ||
      (sol && sol.type === 'plain'
        ? [0, 1, 2].filter(
            (k) => p.types[k] === 'I' && Math.abs(sol.vertices[k] - Math.PI / 2) < 1e-12
          )
        : []);
    const M = (s) => measuredSides(s).map(Math.abs),
      A = (s, k) => s.vertices[k];
    for (const r of right) {
      if (p.types[r] !== 'I') continue;
      if (p.types.every((t) => t === 'I')) {
        const j = (r + 1) % 3,
          k = (r + 2) % 3,
          h = sN(r),
          a = sN(j),
          b = sN(k),
          al = vN(j),
          be = vN(k);
        add(
          `Right triangle (right angle at vertex ${r + 1}): cosh ${h} = cosh ${a} cosh ${b}`,
          `\\cosh ${sN(r, 1)}=\\cosh ${sN(j, 1)}\\cosh ${sN(k, 1)}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[r]), Math.cosh(m[j]) * Math.cosh(m[k]));
          }
        );
        add(
          `cosh ${h} = cot ${al} cot ${be}`,
          `\\cosh ${sN(r, 1)}=\\cot ${vN(j, 1)}\\cot ${vN(k, 1)}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[r]), 1 / Math.tan(A(s, j)) / Math.tan(A(s, k)));
          }
        );
        for (const [x, y] of [
          [j, k],
          [k, j],
        ]) {
          const X = vN(x),
            Y = vN(y),
            sx = sN(x),
            sy = sN(y);
          add(
            `sin ${X} = sinh ${sx} / sinh ${h};  cos ${X} = tanh ${sy} / tanh ${h};  tan ${X} = tanh ${sx} / sinh ${sy};  cos ${X} = cosh ${sx} sin ${Y}`,
            `\\sin ${vN(x, 1)}=\\tfrac{\\sinh ${sN(x, 1)}}{\\sinh ${sN(r, 1)}},\\ \\cos ${vN(x, 1)}=\\tfrac{\\tanh ${sN(y, 1)}}{\\tanh ${sN(r, 1)}},\\ \\tan ${vN(x, 1)}=\\tfrac{\\tanh ${sN(x, 1)}}{\\sinh ${sN(y, 1)}},\\ \\cos ${vN(x, 1)}=\\cosh ${sN(x, 1)}\\sin ${vN(y, 1)}`,
            (s) => {
              const m = M(s),
                t = A(s, x),
                u = A(s, y);
              return Math.max(
                rel(Math.sin(t), Math.sinh(m[x]) / Math.sinh(m[r])),
                rel(Math.cos(t), Math.tanh(m[y]) / Math.tanh(m[r])),
                rel(Math.tan(t), Math.tanh(m[x]) / Math.sinh(m[y])),
                rel(Math.cos(t), Math.cosh(m[x]) * Math.sin(u))
              );
            }
          );
        }
      }
      if (p.types.filter((t) => t === 'A').length === 1 && !p.types.includes('U')) {
        const q = [0, 1, 2].find((k) => p.types[k] === 'I' && k !== r),
          m0 = [0, 1, 2].find((k) => p.types[k] === 'A');
        add(
          `Right angle with an ideal vertex: cosh ${sN(m0)} = 1 / sin ${vN(q)}`,
          `\\cosh ${sN(m0, 1)}=\\frac{1}{\\sin ${vN(q, 1)}}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[m0]), 1 / Math.sin(A(s, q)));
          }
        );
      }
      if (p.types.filter((t) => t === 'I').length === 2 && p.types.includes('U')) {
        const q = [0, 1, 2].find((k) => p.types[k] === 'I' && k !== r),
          u = [0, 1, 2].find((k) => p.types[k] === 'U');
        add(
          `Lambert quadrilateral (acute angle ${vN(q)}): cos ${vN(q)} = sinh ${sN(q)} sinh ${vN(u)};  cosh ${sN(u)} = cosh ${vN(u)} / sin ${vN(q)};  sinh ${sN(r)} = cot ${vN(q)} coth ${vN(u)}`,
          `\\cos ${vN(q, 1)}=\\sinh ${sN(q, 1)}\\sinh ${vN(u, 1)},\\ \\cosh ${sN(u, 1)}=\\frac{\\cosh ${vN(u, 1)}}{\\sin ${vN(q, 1)}},\\ \\sinh ${sN(r, 1)}=\\cot ${vN(q, 1)}\\coth ${vN(u, 1)}`,
          (s) => {
            const m = M(s),
              b = A(s, q),
              d = A(s, u);
            return Math.max(
              rel(Math.cos(b), Math.sinh(m[q]) * Math.sinh(d)),
              rel(Math.cosh(m[u]), Math.cosh(d) / Math.sin(b)),
              rel(Math.sinh(m[r]), 1 / Math.tan(b) / Math.tanh(d))
            );
          }
        );
      }
      if (p.types.filter((t) => t === 'U').length === 2 && p.types.includes('I')) {
        const j = (r + 1) % 3,
          k = (r + 2) % 3;
        add(
          `Right-angled pentagon: sinh ${sN(j)} sinh ${vN(k)} = cosh ${vN(j)};  sinh ${sN(k)} sinh ${vN(j)} = cosh ${vN(k)};  cosh ${sN(r)} = coth ${vN(j)} coth ${vN(k)}`,
          `\\sinh ${sN(j, 1)}\\sinh ${vN(k, 1)}=\\cosh ${vN(j, 1)},\\ \\sinh ${sN(k, 1)}\\sinh ${vN(j, 1)}=\\cosh ${vN(k, 1)},\\ \\cosh ${sN(r, 1)}=\\coth ${vN(j, 1)}\\coth ${vN(k, 1)}`,
          (s) => {
            const m = M(s),
              dj = A(s, j),
              dk = A(s, k);
            return Math.max(
              rel(Math.sinh(m[j]) * Math.sinh(dk), Math.cosh(dj)),
              rel(Math.sinh(m[k]) * Math.sinh(dj), Math.cosh(dk)),
              rel(Math.cosh(m[r]), 1 / Math.tanh(dj) / Math.tanh(dk))
            );
          }
        );
      }
      if (p.types.includes('A') && p.types.includes('U') && p.types.includes('I')) {
        const u = [0, 1, 2].find((k) => p.types[k] === 'U'),
          f = fin[0];
        add(
          `Right angle: sinh ${sN(f)} = 1 / sinh ${vN(u)}`,
          `\\sinh ${sN(f, 1)}=\\frac{1}{\\sinh ${vN(u, 1)}}`,
          (s) => {
            const m = M(s);
            return rel(Math.sinh(m[f]), 1 / Math.sinh(A(s, u)));
          }
        );
      }
    }
    return out;
  }
  // Exact reduced multiples of pi, shared with HyperFig's angle-readout convention.
  function exactPiFraction(v, maxDenominator = 24) {
    if (!Number.isFinite(v)) return null;
    const ratio = v / Math.PI,
      gcd = (a, b) => (b ? gcd(b, a % b) : a);
    for (let d = 1; d <= maxDenominator; d++) {
      const n = Math.round(ratio * d);
      if (Math.abs(ratio - n / d) < 1e-9) {
        const g = gcd(Math.abs(n), d);
        return { n: n / g, d: d / g };
      }
    }
    return null;
  }
  function formatPiFraction(v, tex = false, maxDenominator = 24) {
    const exact = exactPiFraction(v, maxDenominator);
    if (!exact) return null;
    const { n, d } = exact;
    if (n === 0) return '0';
    const plain = n === 1 ? 'π' : n === -1 ? '-π' : n + 'π';
    if (d === 1) return plain;
    if (!tex) return plain + '/' + d;
    const numerator = n === 1 ? '\\pi' : n === -1 ? '-\\pi' : n + '\\pi';
    return `\\frac{${numerator}}{${d}}`;
  }
  function serializeState(state) {
    return JSON.stringify(
      {
        version: 2,
        pattern: state.pattern,
        pagePattern: state.pagePattern,
        ideal: state.ideal || [],
        crossed: !!state.crossed,
        given: state.given,
      },
      null,
      2
    );
  }
  const LEGACY_PATTERN_NAMES = {
    VVV: 'III',
    VVI: 'IIA',
    VII: 'IAA',
    III: 'AAA',
    VVU: 'IIU',
    VIU: 'IAU',
    IIU: 'AAU',
    VUU: 'IUU',
    IUU: 'AUU',
    UUU: 'UUU',
  };
  function parseState(json) {
    const s = JSON.parse(json);
    if (
      ![1, 2].includes(s.version) ||
      (!getPattern(s.pattern) && !LEGACY_PATTERN_NAMES[s.pattern]) ||
      !Array.isArray(s.given)
    )
      throw Error('Invalid generalized-triangle state');
    if (s.version === 2) return s;
    if (s.pagePattern || s.ideal) return s;
    const renamed = LEGACY_PATTERN_NAMES[s.pattern];
    if (!renamed || renamed === s.pattern) return s;
    if (s.pattern.startsWith('V')) return { ...s, pattern: renamed, legacyPattern: s.pattern };
    const idealData =
      (s.pattern === 'III' && s.given.slice(0, 3).every((v) => !v || Number(v) === 0)) ||
      (s.pattern === 'IIU' && s.given.slice(0, 2).every((v) => !v || Number(v) === 0)) ||
      (s.pattern === 'IUU' && (!s.given[0] || Number(s.given[0]) === 0));
    return idealData ? { ...s, pattern: renamed, legacyPattern: s.pattern } : s;
  }
  return {
    patterns,
    signs,
    gram,
    realizable,
    det,
    inverse,
    eigenSymmetric,
    normalsFromGram,
    gramOfRows,
    quantities,
    sidesFromGram,
    geodesic,
    figure,
    solve,
    solveRaw,
    lawData,
    signedSides,
    classify,
    measuredSides,
    displayQuantities,
    positiveCrossedMeasurements,
    identities,
    combinations,
    exactPiFraction,
    formatPiFraction,
    serializeState,
    parseState,
    EPS,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GTRI;
// ==== END GTRI ENGINE ====
