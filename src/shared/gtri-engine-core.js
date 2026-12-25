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
  const patterns = patternNames.map(getPattern);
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
    if (!/^[IUA]{3}$/.test(pattern)) return null;
    return {
      name: pattern,
      types: [...pattern],
      ideal: [...pattern].filter((t) => t === 'A').length,
      dof: 3 - [...pattern].filter((t) => t === 'A').length,
      crossable: pattern.includes('U'),
    };
  }
  // Patterns with an I vertex always use the plain Gram matrix: a crossed figure is selected
  // by the signs of its sides, not by a Gram sign flip. UUU, IUU, IIU keep the flip for "crossed".
  function signs(p, crossed) {
    // Every entry starts at −1 before the crossed flips.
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
  return {
    patterns,
    getPattern,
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
    combinations,
    EPS,
  };
})();
