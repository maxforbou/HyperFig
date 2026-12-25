// Shared, engine-driven labelled generalized-triangle diagrams for both offline pages.
// No toolbar icons are generated here: these are larger explanatory panel figures.
(function (root) {
  'use strict';
  const NAMES = ['α', 'β', 'γ', 'a', 'b', 'c'],
    PLAIN = {
      III: [0.7, 0.8, 0.9],
      IIA: [1.2, 1, 0],
      IAA: [1.2, 0, 0],
      AAA: [0, 0, 0],
      IIU: [1.2, 1.2, 0.6],
      IAU: [1.3, 0, 0.7],
      AAU: [0, 0, 0.8],
      IUU: [1.3, 0.7, 0.8],
      AUU: [0, 0.9, 0.9],
      UUU: [0.9, 0.9, 0.9],
    };
  const CROSSED = { IIU: [0.08, 3.02, 1.73], IUU: [3, 0.08, 1.73], UUU: [0.68, 2.03, 0.68] };
  const engine = () => root.GTRI || (typeof GTRI !== 'undefined' ? GTRI : null);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    unit = (x, y) => {
      const r = Math.hypot(x, y);
      return r > 1e-12 ? { x: x / r, y: y / r } : { x: 0, y: 0 };
    };
  const K = (z) => {
    const d = 1 + z.x * z.x + z.y * z.y;
    return { x: (2 * z.x) / d, y: (2 * z.y) / d };
  };
  const pair = (a, b) => a && b && Math.hypot(a.x - b.x, a.y - b.y) > 1e-7;
  function idealEnds(n) {
    const a = n[0] / Math.hypot(n[0], n[1]),
      b = n[1] / Math.hypot(n[0], n[1]),
      h = n[2] / Math.hypot(n[0], n[1]),
      w = Math.sqrt(Math.max(0, 1 - h * h));
    return [
      { x: h * a - w * b, y: h * b + w * a },
      { x: h * a + w * b, y: h * b - w * a },
    ];
  }
  function outline(f) {
    const pts = [];
    for (const i of [0, 2, 1])
      for (const z of [f.sides[i].a, f.sides[i].b])
        if (z && (!pts.length || Math.hypot(pts.at(-1).x - z.x, pts.at(-1).y - z.y) > 1e-8))
          pts.push(z);
    while (pts.length > 1 && !pair(pts[0], pts.at(-1))) pts.pop();
    return pts.map(K);
  }
  function candidates(name, crossed) {
    if ((crossed ? CROSSED : PLAIN)[name]) return [(crossed ? CROSSED : PLAIN)[name]];
    const values = [0.7, 0.95, 1.15, 0.08, 3.02, 3, 0.08];
    return Array.from({ length: 7 ** name.length }, (_, n) =>
      [...name].map((type, i) => (type === 'A' ? 0 : values[Math.floor(n / 7 ** i) % 7]))
    );
  }
  function figure(name, crossed) {
    if (typeof name !== 'string' || !/^[IUA]{3}$/.test(name))
      throw Error('Unknown pattern ' + name);
    // A vertex-specific toggle may produce a noncanonical permutation such as UIU.
    // The engine accepts a definition object with the same types, so labels never move.
    const pattern = engine().patterns.some((p) => p.name === name)
      ? name
      : {
          name,
          types: [...name],
          ideal: [...name].filter((t) => t === 'A').length,
          dof: 3 - [...name].filter((t) => t === 'A').length,
          crossable: name.includes('U'),
        };
    if (crossed && !name.includes('U'))
      throw Error('No crossed representative is available for this pattern.');
    for (const v of candidates(name, crossed)) {
      let f;
      try {
        f = engine().figure({ pattern, crossed: !!crossed, gramCrossed: !!crossed, vertices: v });
      } catch (e) {
        continue;
      }
      if (!crossed || f.crossings.some(Boolean)) return f;
    }
    // In particular, a zero-turned ideal vertex needs data accepted by the solver, not just
    // any positive angle and distance. Use exact solver results for the representative too.
    const v = [...name].map((t) => (t === 'A' ? 0 : t === 'I' ? 0.8 : 0.9)),
      solved = engine().solve(pattern, !!crossed, v);
    if (solved.ok) {
      const f = engine().figure({ ...solved.solutions[0], pattern });
      if (!crossed || f.crossings.some(Boolean)) return f;
    }
    // Arbitrary permutations of I/U/A need a wider representative search too.
    // Keep it deterministic: diagram snapshots must be stable between render calls.
    let seed = 0x9e3779b9;
    for (let attempt = 0; attempt < 2000; attempt++) {
      const next = () => {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const v = [...name].map((t) =>
        t === 'I' ? 0.04 + 3.05 * next() : t === 'U' ? 0.005 + 3.0 * next() : 0
      );
      let f;
      try {
        f = engine().figure({ pattern, crossed: !!crossed, gramCrossed: !!crossed, vertices: v });
      } catch (e) {
        continue;
      }
      if (!crossed || f.crossings.some(Boolean)) return f;
    }
    throw Error('Representative figure unavailable for ' + (crossed ? '×' : '') + name);
  }
  function diskCarrierTangent(g, at, toward) {
    if (!g || !at || !toward) return null;
    const vx = toward.x - at.x,
      vy = toward.y - at.y;
    if (Math.hypot(vx, vy) <= 1e-14) return null;
    if (g.diameter) return unit(vx, vy);
    const c = g.center || g.c;
    if (!c) return null;
    const x = at.x - c.x,
      y = at.y - c.y,
      n = Math.hypot(x, y);
    if (n <= 1e-14) return null;
    const tangent = { x: -y / n, y: x / n },
      sign = tangent.x * vx + tangent.y * vy < 0 ? -1 : 1;
    return { x: sign * tangent.x, y: sign * tangent.y };
  }
  function rightAngleSquare(key, at, u, v, leg) {
    if (!u || !v || Math.abs(u.x * v.x + u.y * v.y) > 1e-8) return null;
    const a = { x: at.x + leg * u.x, y: at.y + leg * u.y };
    return {
      key,
      leg,
      points: [
        a,
        { x: a.x + leg * v.x, y: a.y + leg * v.y },
        { x: at.x + leg * v.x, y: at.y + leg * v.y },
      ],
    };
  }
  function incidentArcLength(g, a, b) {
    if (!g || !a || !b) return Infinity;
    const path = placementGeoSamples(g, a, b, 64);
    return path
      .slice(1)
      .reduce((sum, q, i) => sum + Math.hypot(q.x - path[i].x, q.y - path[i].y), 0);
  }
  function rightAngleMarks(f, leg = 0.0665) {
    const types = (engine().patterns.find((p) => p.name === f.pattern) || { types: [...f.pattern] })
        .types,
      out = [];
    for (let k = 0; k < 3; k++) {
      if (types[k] === 'U') {
        for (const foot of f.feet[k]) {
          const other = f.feet[k].find((x) => x.line !== foot.line),
            side = f.sides[foot.line];
          if (!other || !side) continue;
          const at = foot.point,
            next = [side.a, side.b].find((q) => q && Math.hypot(q.x - at.x, q.y - at.y) > 1e-7),
            mark = rightAngleSquare(
              'U' + k + '-' + foot.line,
              at,
              diskCarrierTangent(f.orthogeodesics[k], at, other.point),
              diskCarrierTangent(f.geodesics[foot.line], at, next),
              Math.min(
                leg,
                0.4 * incidentArcLength(f.orthogeodesics[k], at, other.point),
                0.4 * incidentArcLength(f.geodesics[foot.line], at, next)
              )
            );
          if (mark) out.push(mark);
        }
      } else if (
        types[k] === 'I' &&
        f.points[k] &&
        Math.abs(f.quantities[k] - Math.PI / 2) <= 1e-9
      ) {
        const at = f.points[k],
          rays = [],
          incidentLengths = [];
        // Opposite sides are not incident. Check the shared endpoints instead
        // of guessing a carrier index from the Greek letter or the side number.
        for (const side of f.sides) {
          const ends = [side.a, side.b],
            atEnd = ends.findIndex((q) => q && Math.hypot(q.x - at.x, q.y - at.y) <= 1e-8);
          if (atEnd < 0) continue;
          const u = diskCarrierTangent(f.geodesics[side.line], at, ends[1 - atEnd]);
          if (u) rays.push(u);
          incidentLengths.push(incidentArcLength(f.geodesics[side.line], at, ends[1 - atEnd]));
        }
        if (rays.length === 2) {
          const mark = rightAngleSquare(
            'I' + k,
            at,
            rays[0],
            rays[1],
            incidentLengths.length === 2
              ? Math.min(leg, ...incidentLengths.map((length) => 0.4 * length))
              : leg
          );
          if (mark) out.push(mark);
        }
      }
    }
    return out;
  }

  function placementGeoSamples(g, a, b, count = 64) {
    if (!a || !b) return [];
    if (g.diameter)
      return Array.from({ length: count + 1 }, (_, i) => ({
        x: a.x + ((b.x - a.x) * i) / count,
        y: a.y + ((b.y - a.y) * i) / count,
      }));
    const start = Math.atan2(a.y - g.center.y, a.x - g.center.x),
      raw = Math.atan2(b.y - g.center.y, b.x - g.center.x),
      delta = Math.atan2(Math.sin(raw - start), Math.cos(raw - start));
    return Array.from({ length: count + 1 }, (_, i) => {
      const t = start + (delta * i) / count;
      return { x: g.center.x + g.radius * Math.cos(t), y: g.center.y + g.radius * Math.sin(t) };
    });
  }
  root.GTRIDiagram = {
    NAMES,
    PLAIN,
    CROSSED,
    engine,
    clamp,
    unit,
    K,
    pair,
    idealEnds,
    outline,
    candidates,
    figure,
    rightAngleMarks,
    rightAngleFeet: rightAngleMarks,
    diskCarrierTangent,
    placementGeoSamples,
  };
})(typeof window !== 'undefined' ? window : globalThis);
