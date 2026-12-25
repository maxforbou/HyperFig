(() => {
  const {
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
  } = GTRI;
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
  function finiteAnglesFromSides(sides) {
    if (!sides.every((side) => Number.isFinite(side) && side > 0)) return null;
    const angles = [0, 1, 2].map((i) => {
      const a = sides[i],
        b = sides[(i + 1) % 3],
        c = sides[(i + 2) % 3],
        x = Math.sinh((a + b - c) / 2),
        y = Math.sinh((a - b + c) / 2),
        ratio = (x * y) / (Math.sinh(b) * Math.sinh(c));
      if (!(ratio > 0)) return NaN;
      return 2 * Math.asin(Math.min(1, Math.sqrt(ratio)));
    });
    return angles.every((angle) => Number.isFinite(angle) && angle > 0 && angle < Math.PI) &&
      angles.reduce((sum, angle) => sum + angle, 0) < Math.PI - 1e-12
      ? angles
      : null;
  }
  function finiteTriangleMixedSolutions(target) {
    const angleIds = [0, 1, 2].filter((i) => target[i] != null),
      sideIds = [3, 4, 5].filter((i) => target[i] != null),
      candidates = [];
    if (angleIds.length === 1 && sideIds.length === 2) {
      const k = angleIds[0],
        oppositeIndex = sideIds.find((i) => i === k + 3),
        otherSide = sideIds.find((i) => i !== k + 3),
        opposite = oppositeIndex === undefined ? null : target[oppositeIndex];
      if (oppositeIndex === undefined) {
        const b = target[((k + 1) % 3) + 3],
          c = target[((k + 2) % 3) + 3],
          a =
            2 *
            Math.asinh(
              Math.sqrt(
                Math.sinh((b - c) / 2) ** 2 +
                  Math.sinh(b) * Math.sinh(c) * Math.sin(target[k] / 2) ** 2
              )
            ),
          sides = [0, 1, 2].map((i) => (i === k ? a : target[i + 3]));
        candidates.push(sides);
      } else {
        const m = otherSide - 3,
          ratio = (Math.sinh(target[otherSide]) * Math.sin(target[k])) / Math.sinh(opposite);
        if (!(ratio > 0 && ratio <= 1 + 1e-14)) return [];
        const principal = Math.asin(Math.min(1, ratio));
        for (const angleM of [principal, Math.PI - principal]) {
          // Write the cosine law as R cosh(side n − delta) = cosh(side m).
          // This phase-shift form avoids a nearly singular quadratic when angle m is right.
          const delta = Math.atanh(Math.tanh(opposite) * Math.cos(angleM)),
            scale = Math.sqrt(1 + (Math.sinh(opposite) * Math.sin(angleM)) ** 2),
            coshOffsetMinusOne =
              (Math.sinh(target[otherSide]) * Math.cos(target[k])) ** 2 /
              (scale * (Math.cosh(target[otherSide]) + scale)),
            offset = 2 * Math.asinh(Math.sqrt(coshOffsetMinusOne / 2));
          for (const sideN of [delta + offset, delta - offset]) {
            if (!(sideN > 0)) continue;
            const sides = [0, 1, 2].map((i) =>
              i === k ? opposite : i === m ? target[otherSide] : sideN
            );
            candidates.push(sides);
          }
        }
      }
    } else if (angleIds.length === 2 && sideIds.length === 1) {
      const sideIndex = sideIds[0] - 3,
        side = target[sideIds[0]],
        missing = 3 - angleIds[0] - angleIds[1],
        known = angleIds.find((i) => i !== missing),
        other = 3 - missing - known,
        angleCandidates = [];
      if (sideIndex === missing) {
        const cosine =
          -Math.cos(target[known]) * Math.cos(target[other]) +
          Math.sin(target[known]) * Math.sin(target[other]) * Math.cosh(side);
        if (cosine > -1 && cosine < 1) angleCandidates.push(Math.acos(cosine));
      } else {
        // Eliminate the unknown sides with the sine law, then apply the second cosine law.
        const otherAngle = 3 - missing - sideIndex,
          P = Math.sin(target[otherAngle]) * Math.cosh(side),
          Q = -Math.cos(target[otherAngle]),
          rhs = Math.cos(target[sideIndex]),
          phase = Math.atan2(Q, P),
          ratio = rhs / Math.hypot(P, Q);
        if (Math.abs(ratio) <= 1 + 1e-14) {
          const principal = Math.asin(Math.max(-1, Math.min(1, ratio)));
          angleCandidates.push(principal - phase, Math.PI - principal - phase);
        }
      }
      for (let angle of angleCandidates) {
        angle = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        const angles = [0, 1, 2].map((i) => (i === missing ? angle : target[i]));
        if (!(angles[missing] > 0 && angles[missing] < Math.PI)) continue;
        const sides = [0, 1, 2].map((i) =>
          i === sideIndex
            ? side
            : Math.asinh((Math.sinh(side) * Math.sin(angles[i])) / Math.sin(angles[sideIndex]))
        );
        candidates.push(sides);
      }
    }
    const solutions = [];
    for (const sides of candidates) {
      const angles = finiteAnglesFromSides(sides);
      if (!angles || !realizable(getPattern('III'), false, angles)) continue;
      const quantities = angles.concat(sides);
      if (
        quantities.some(
          (value, i) =>
            target[i] != null &&
            Math.abs(value - target[i]) > 2e-9 * Math.max(1, Math.abs(target[i]))
        )
      )
        continue;
      if (
        !solutions.some((solution) =>
          solution.every((value, i) => Math.abs(value - quantities[i]) < 1e-9)
        )
      )
        solutions.push(quantities);
    }
    return solutions;
  }
  function solveRaw(pattern, crossed, given, enforceAngleSum = true) {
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
    if (p.types.includes('A') && enforceAngleSum) {
      const angleSum = [0, 1, 2]
        .filter((i) => p.types[i] === 'I')
        .reduce((sum, i) => sum + (target[i] || 0), 0);
      if (angleSum >= Math.PI - 1e-12)
        return {
          ok: false,
          error: `No solution: the non-ideal angles must sum to less than π; their sum is ${angleSum}.`,
        };
    }
    if (p.dof === 0)
      return {
        ok: true,
        solutions: [makeSolution(p, crossed, [0, 0, 0])],
        method: 'unique ideal triangle',
      };
    if (p.name === 'III' && givenIds.some((i) => i < 3) && givenIds.some((i) => i >= 3)) {
      const solutions = finiteTriangleMixedSolutions(target);
      return solutions.length
        ? {
            ok: true,
            solutions: solutions.map((q) => makeSolution(p, false, q.slice(0, 3))),
            method: 'direct hyperbolic sine and cosine laws',
          }
        : {
            ok: false,
            error:
              'No solution: these mixed side and angle data do not form a hyperbolic triangle.',
          };
    }
    // All vertex data determine G directly. III and UUU data use the dual cosine law.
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
        v = finiteAnglesFromSides(a);
      if (v && realizable(p, false, v))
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
        r = solveRaw(p, gramCrossed, t, mask === 0);
      if (!r.ok) {
        if (mask === 0 && /non-ideal angles/.test(r.error)) return r;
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
      return (
        Math.sign(L.signed[i]) * 2 * Math.asinh(Math.sqrt(d2 / ((1 - rr(sd.a)) * (1 - rr(sd.b)))))
      );
    });
  }
  function positiveCrossedMeasurements(solution) {
    const f = figure(solution),
      dist = (a, b) => {
        const aa = (z) => z.x * z.x + z.y * z.y;
        return (
          2 *
          Math.asinh(Math.sqrt(((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / ((1 - aa(a)) * (1 - aa(b)))))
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
  Object.assign(GTRI, {
    solve,
    solveRaw,
    lawData,
    signedSides,
    classify,
    measuredSides,
    displayQuantities,
    positiveCrossedMeasurements,
    lawC,
    lawS,
    sameType,
    finiteSide,
    sidesL2,
    makeSolution,
    decorate,
    sameSolution,
  });
})();
