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
  function feature(k, name, type, point, extra = {}) {
    return {
      index: k < 3 ? k : k - 3,
      key: name,
      name,
      type,
      colour: type === 'side' ? '#1769aa' : 'var(--draw-accent)',
      ...extra,
    };
  }
  function tangent(f, k, end) {
    const q = f.points[k],
      other =
        end ||
        f.sides.flatMap((s) => (s.line === k ? [s.a, s.b] : [])).find((z) => z && pair(z, q));
    if (!other) return { x: 1, y: 0 };
    return unit(other.x - q.x, other.y - q.y);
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
  function data(name, crossed = false, opts = {}) {
    const f = opts.figure || figure(name, crossed),
      types = [...name],
      corners = outline(f),
      points = corners.concat(
        f.points.filter(Boolean).map(K),
        f.feet.filter(Boolean).flatMap((x) => x.map((y) => K(y.point)))
      );
    let radius = 1.08;
    for (const q of points) radius = Math.max(radius, Math.hypot(q.x, q.y) * 1.05);
    radius = clamp(radius, 1.08, 1.6);
    const S = 70 / radius,
      T = (q) => ({ x: 80 + S * q.x, y: 80 - S * q.y }),
      features = [],
      marks = [],
      lines = [];
    for (let i = 0; i < 3; i++) {
      const [a, b] = idealEnds(f.normals[i]);
      lines.push({ a: T(a), b: T(b) });
    }
    const centroid = corners.length
      ? corners.reduce(
          (s, q) => ({ x: s.x + q.x / corners.length, y: s.y + q.y / corners.length }),
          { x: 0, y: 0 }
        )
      : { x: 0, y: 0 };
    for (let k = 0; k < 3; k++) {
      const name = NAMES[k],
        type = types[k];
      if (type === 'I') {
        const at = K(f.points[k]),
          t1 = tangent(f, k, f.sides.find((s) => s.line === k)?.a),
          t2 = tangent(f, k, f.sides.find((s) => s.line === k)?.b),
          a = Math.atan2(t1.y, t1.x),
          b = Math.atan2(t2.y, t2.x),
          delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
        const arc = Array.from({ length: 21 }, (_, j) => {
          const x = a + (delta * j) / 20;
          return { x: at.x + 0.095 * Math.cos(x), y: at.y + 0.095 * Math.sin(x) };
        }).map(T);
        const mid = arc[Math.floor(arc.length / 2)],
          dir = unit(mid.x - 80, mid.y - 80);
        features.push(
          feature(k, name, 'vertex', T(at), {
            location: 'angle',
            anchor: { x: mid.x + dir.x * 12, y: mid.y + dir.y * 12 },
          })
        );
        marks.push({ kind: 'path', feature: k, points: arc });
      } else if (type === 'A') {
        const q = K(f.points[k]),
          at = T(q),
          dir = unit(at.x - centroid.x, at.y - centroid.y);
        features.push(
          feature(k, name, 'vertex', at, {
            location: 'cusp',
            anchor: { x: at.x + dir.x * 13, y: at.y + dir.y * 13 },
          })
        );
        marks.push({ kind: 'cusp', feature: k, point: at });
      } else {
        const feet = f.feet[k].map((x) => K(x.point)),
          a = T(feet[0]),
          b = T(feet[1]),
          mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          dir = unit(mid.x - centroid.x, mid.y - centroid.y);
        features.push(
          feature(k, name, 'vertex', mid, {
            location: 'perpendicular',
            anchor: { x: mid.x + dir.x * 13, y: mid.y + dir.y * 13 },
          })
        );
        marks.push({ kind: 'perpendicular', feature: k, a, b });
      }
    }
    for (let i = 0; i < 3; i++) {
      const side = f.sides[i],
        a = side.a && K(side.a),
        b = side.b && K(side.b),
        mid = pair(a, b)
          ? T({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
          : T(K(side.geodesic ? side.geodesic.mid : side.a)),
        dir = unit(mid.x - centroid.x, mid.y - centroid.y),
        infinite = !pair(a, b);
      features.push(
        feature(i + 3, NAMES[i + 3], 'side', mid, {
          location: 'side',
          anchor: { x: mid.x + dir.x * 13, y: mid.y + dir.y * 13 },
          infinite,
          line: i,
        })
      );
      marks.push({ kind: 'side', feature: i + 3, a, b, infinite: a ? T(a) : null, line: lines[i] });
    }
    for (const f of features)
      f.anchor = { x: clamp(f.anchor.x, 9, 151), y: clamp(f.anchor.y, 11, 149) };
    const Kf = (q) => q && K(q),
      straight = (g) => ({ diameter: true, a: K(g.a), b: K(g.b) }),
      placementFigure = {
        ...f,
        crossed,
        points: f.points.map(Kf),
        sides: f.sides.map((side) => ({ ...side, a: Kf(side.a), b: Kf(side.b) })),
        geodesics: f.geodesics.map(straight),
        feet: f.feet.map(
          (feet) => feet && feet.map((foot) => ({ ...foot, point: Kf(foot.point) }))
        ),
        orthogeodesics: f.orthogeodesics.map((g) => g && straight(g)),
      },
      labelLayout = figureLabelPlacement(placementFigure, {
        scale: S,
        fontSize: 13,
        arcRadius: 0.095,
      });
    for (const feature of features) {
      const at = labelLayout.positions[feature.key],
        box = labelLayout.boxes[feature.key];
      if (!at) continue;
      feature.anchor = T(at);
      feature.layoutBox = {
        x0: 80 + S * box.x0,
        x1: 80 + S * box.x1,
        y0: 80 - S * box.y1,
        y1: 80 - S * box.y0,
      };
    }
    clearLabelAnchors({ features, marks, lines, corners: corners.map(T) });
    return {
      pattern: name,
      crossed,
      types,
      f,
      corners: corners.map(T),
      lines,
      features,
      marks,
      rightMarks: rightAngleMarks(f).map((m) => ({ ...m, points: m.points.map((z) => T(K(z))) })),
    };
  }
  function turn(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }
  function segmentHitsBox(a, b, box) {
    const inside = (q) =>
      q.x >= box.left && q.x <= box.right && q.y >= box.top && q.y <= box.bottom;
    if (inside(a) || inside(b)) return true;
    const corners = [
      { x: box.left, y: box.top },
      { x: box.right, y: box.top },
      { x: box.right, y: box.bottom },
      { x: box.left, y: box.bottom },
    ];
    for (let i = 0; i < 4; i++) {
      const c = corners[i],
        d = corners[(i + 1) % 4],
        s1 = turn(a, b, c),
        s2 = turn(a, b, d),
        s3 = turn(c, d, a),
        s4 = turn(c, d, b);
      if (
        s1 === 0 &&
        c.x >= Math.min(a.x, b.x) &&
        c.x <= Math.max(a.x, b.x) &&
        c.y >= Math.min(a.y, b.y) &&
        c.y <= Math.max(a.y, b.y)
      )
        return true;
      if (
        s2 === 0 &&
        d.x >= Math.min(a.x, b.x) &&
        d.x <= Math.max(a.x, b.x) &&
        d.y >= Math.min(a.y, b.y) &&
        d.y <= Math.max(a.y, b.y)
      )
        return true;
      if (s1 * s2 < 0 && s3 * s4 < 0) return true;
    }
    return false;
  }
  function clearLabelAnchors(d) {
    // Labels have a small painted glyph box, not just a nominal point anchor. Search
    // outwards, retaining the engine's anchors as a direction cue but not as line contact.
    const prior = [],
      segments = d.corners
        .map((a, i) => [a, d.corners[(i + 1) % d.corners.length]])
        .concat(d.lines.map((l) => [l.a, l.b]));
    for (const [index, f] of d.features.entries()) {
      if (f.layoutBox) {
        const b = f.layoutBox,
          box = { left: b.x0, right: b.x1, top: b.y0, bottom: b.y1 };
        if (!segments.some(([a, q]) => segmentHitsBox(a, q, box))) {
          prior.push(box);
          continue;
        }
      }
      const m = d.marks[index],
        base =
          m.kind === 'path'
            ? m.points[Math.floor(m.points.length / 2)]
            : m.kind === 'cusp'
              ? m.point
              : m.kind === 'side'
                ? { x: (m.line.a.x + m.line.b.x) / 2, y: (m.line.a.y + m.line.b.y) / 2 }
                : m.kind === 'perpendicular'
                  ? { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 }
                  : { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
      const halfW = f.type === 'side' ? (f.infinite ? 12 : 8) : 7,
        halfH = 7;
      const preferred =
          f.type === 'side'
            ? unit(base.x - 80, base.y - 80)
            : unit(f.anchor.x - base.x, f.anchor.y - base.y),
        direction =
          preferred.x || preferred.y ? preferred : unit(f.anchor.x - base.x, f.anchor.y - base.y),
        angle = Math.atan2(direction.y, direction.x),
        directions = Array.from({ length: 12 }, (_, i) => ({
          x: Math.cos(angle + (i * Math.PI) / 6),
          y: Math.sin(angle + (i * Math.PI) / 6),
        }));
      let chosen = null;
      outer: for (const dir of directions)
        for (let distance = 16; distance <= 68; distance += 4) {
          const candidate = {
            x: clamp(base.x + dir.x * distance, 10 + halfW, 150 - halfW),
            y: clamp(base.y + dir.y * distance, 11 + halfH, 149 - halfH),
          };
          const box = {
            left: candidate.x - halfW,
            right: candidate.x + halfW,
            top: candidate.y - halfH,
            bottom: candidate.y + halfH,
          };
          if (
            prior.some(
              (other) =>
                !(
                  other.right < box.left ||
                  box.right < other.left ||
                  other.bottom < box.top ||
                  box.bottom < other.top
                )
            )
          )
            continue;
          if (segments.some(([a, b]) => segmentHitsBox(a, b, box))) continue;
          chosen = { candidate, box };
          break outer;
        }
      if (chosen) {
        f.anchor = chosen.candidate;
        prior.push(chosen.box);
      }
    }
  }
  // Centre-anchored measurement labels in Poincare-disk model coordinates. The caller supplies
  // painted dimensions after dividing its actual font metrics by the screen/export scale.
  function labelBox(at, width, height) {
    return {
      x0: at.x - width / 2,
      x1: at.x + width / 2,
      y0: at.y - height / 2,
      y1: at.y + height / 2,
    };
  }
  function boxesOverlap(a, b) {
    return !(
      a.x1 <= b.x0 + 1e-10 ||
      b.x1 <= a.x0 + 1e-10 ||
      a.y1 <= b.y0 + 1e-10 ||
      b.y1 <= a.y0 + 1e-10
    );
  }
  function pointSegmentDistance(q, a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = dx * dx + dy * dy;
    const t = d ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / d, 0, 1) : 0;
    return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
  }
  function segmentIntersection(a, b, c, d) {
    const x = b.x - a.x,
      y = b.y - a.y,
      u = d.x - c.x,
      v = d.y - c.y,
      den = x * v - y * u;
    if (Math.abs(den) < 1e-13) return null;
    const t = ((c.x - a.x) * v - (c.y - a.y) * u) / den,
      s = ((c.x - a.x) * y - (c.y - a.y) * x) / den;
    return t > 1e-6 && t < 1 - 1e-6 && s > 1e-6 && s < 1 - 1e-6
      ? { x: a.x + t * x, y: a.y + t * y }
      : null;
  }
  function pointSegmentDistanceSquared(q, a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = dx * dx + dy * dy,
      t = d ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / d, 0, 1) : 0,
      x = q.x - a.x - t * dx,
      y = q.y - a.y - t * dy;
    return x * x + y * y;
  }
  function pointSegmentDistance(q, a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = dx * dx + dy * dy;
    const t = d ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / d, 0, 1) : 0;
    return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
  }
  function segmentIntersection(a, b, c, d) {
    const x = b.x - a.x,
      y = b.y - a.y,
      u = d.x - c.x,
      v = d.y - c.y,
      den = x * v - y * u;
    if (Math.abs(den) < 1e-13) return null;
    const t = ((c.x - a.x) * v - (c.y - a.y) * u) / den,
      s = ((c.x - a.x) * y - (c.y - a.y) * x) / den;
    return t > 1e-6 && t < 1 - 1e-6 && s > 1e-6 && s < 1 - 1e-6
      ? { x: a.x + t * x, y: a.y + t * y }
      : null;
  }
  function boxSegmentDistance(box, a, b, suppliedCorners = null) {
    const cs = suppliedCorners || [
      { x: box.x0, y: box.y0 },
      { x: box.x1, y: box.y0 },
      { x: box.x1, y: box.y1 },
      { x: box.x0, y: box.y1 },
    ];
    const inside = (q) => q.x > box.x0 && q.x < box.x1 && q.y > box.y0 && q.y < box.y1;
    if (inside(a) || inside(b)) return 0;
    for (let i = 0; i < 4; i++) if (segmentIntersection(a, b, cs[i], cs[(i + 1) % 4])) return 0;
    const distances = cs.map((q) => pointSegmentDistance(q, a, b));
    if (distances.some((distance) => distance < 1e-12)) return 0;
    let best = Infinity;
    for (const distance of distances) best = Math.min(best, distance);
    for (let i = 0; i < 4; i++) {
      best = Math.min(best, pointSegmentDistance(a, cs[i], cs[(i + 1) % 4]));
      best = Math.min(best, pointSegmentDistance(b, cs[i], cs[(i + 1) % 4]));
    }
    return best;
  }
  function boxSegmentPenetration(box, a, b, corners = null) {
    if (
      Math.max(a.x, b.x) < box.x0 ||
      Math.min(a.x, b.x) > box.x1 ||
      Math.max(a.y, b.y) < box.y0 ||
      Math.min(a.y, b.y) > box.y1
    )
      return null;
    if (boxSegmentDistance(box, a, b, corners) > 1e-12) return null;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      parameters = [0, 1];
    for (const [start, delta, lower, upper, otherStart, otherLower, otherUpper, otherDelta] of [
      [a.x, dx, box.x0, box.x1, a.y, box.y0, box.y1, dy],
      [a.y, dy, box.y0, box.y1, a.x, box.x0, box.x1, dx],
    ])
      if (Math.abs(delta) > 1e-13)
        for (const edge of [lower, upper]) {
          const t = (edge - start) / delta,
            q = otherStart + otherDelta * t;
          if (t > 1e-10 && t < 1 - 1e-10 && q >= otherLower - 1e-10 && q <= otherUpper + 1e-10)
            parameters.push(t);
        }
    parameters.sort((x, y) => x - y);
    let best = Infinity;
    for (let i = 0; i + 1 < parameters.length; i++) {
      const t = (parameters[i] + parameters[i + 1]) / 2,
        x = a.x + dx * t,
        y = a.y + dy * t;
      if (x < box.x0 - 1e-10 || x > box.x1 + 1e-10 || y < box.y0 - 1e-10 || y > box.y1 + 1e-10)
        continue;
      if (
        Math.hypot(
          dx * (parameters[i + 1] - parameters[i]),
          dy * (parameters[i + 1] - parameters[i])
        ) < 1e-11
      )
        continue;
      best = Math.min(best, x - box.x0, box.x1 - x, y - box.y0, box.y1 - y);
    }
    return Number.isFinite(best) ? Math.max(0, best) : 0;
  }
  function boxDistanceSquared(a, b) {
    const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0),
      dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
    return dx * dx + dy * dy;
  }
  function boxDistance(a, b) {
    const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0),
      dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
    return Math.hypot(dx, dy);
  }
  function samplePath(path, t) {
    if (!path || !path.length) return null;
    const x = clamp(t, 0, 1) * (path.length - 1),
      i = Math.min(path.length - 2, Math.floor(x)),
      u = x - i;
    if (path.length === 1) return { point: path[0], tangent: { x: 1, y: 0 } };
    const a = path[Math.max(0, i)],
      b = path[Math.min(path.length - 1, i + 1)];
    return {
      point: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u },
      tangent: unit(b.x - a.x, b.y - a.y),
    };
  }
  function boxOutsideUnitCircle(box) {
    const x0 = box.x0 ** 2,
      x1 = box.x1 ** 2,
      y0 = box.y0 ** 2,
      y1 = box.y1 ** 2,
      radius = (1 - 1e-10) ** 2;
    return Math.max(x0 + y0, x0 + y1, x1 + y0, x1 + y1) > radius;
  }
  function indexSampledPaths(paths) {
    const segments = [],
      tracks = [];
    for (const path of paths) {
      const track = {
        x0: Math.min(...path.map((q) => q.x)),
        x1: Math.max(...path.map((q) => q.x)),
        y0: Math.min(...path.map((q) => q.y)),
        y1: Math.max(...path.map((q) => q.y)),
        segments: [],
      };
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i],
          b = path[i + 1],
          segment = {
            a,
            b,
            x0: Math.min(a.x, b.x),
            x1: Math.max(a.x, b.x),
            y0: Math.min(a.y, b.y),
            y1: Math.max(a.y, b.y),
          };
        track.segments.push(segment);
        segments.push(segment);
      }
      track.groups = [];
      for (let i = 0; i < track.segments.length; i += 8) {
        const segments = track.segments.slice(i, i + 8);
        track.groups.push({
          x0: Math.min(...segments.map((segment) => segment.x0)),
          x1: Math.max(...segments.map((segment) => segment.x1)),
          y0: Math.min(...segments.map((segment) => segment.y0)),
          y1: Math.max(...segments.map((segment) => segment.y1)),
          segments,
        });
      }
      tracks.push(track);
    }
    return { segments, tracks };
  }
  function boxEdgeToward(box, p) {
    const at = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 },
      dx = at.x - p.x,
      dy = at.y - p.y;
    if (!dx && !dy) return at;
    const tx = dx > 0 ? (box.x0 - p.x) / dx : dx < 0 ? (box.x1 - p.x) / dx : Infinity,
      ty = dy > 0 ? (box.y0 - p.y) / dy : dy < 0 ? (box.y1 - p.y) / dy : Infinity;
    let t = Infinity;
    for (const value of [tx, ty]) {
      if (value < 0 || !Number.isFinite(value)) continue;
      const x = p.x + dx * value,
        y = p.y + dy * value;
      if (x >= box.x0 - 1e-12 && x <= box.x1 + 1e-12 && y >= box.y0 - 1e-12 && y <= box.y1 + 1e-12)
        t = Math.min(t, value);
    }
    if (!Number.isFinite(t)) return at;
    const end = { x: p.x + dx * t, y: p.y + dy * t },
      length = Math.hypot(end.x - p.x, end.y - p.y),
      // Stop 0.15 mm before the natural paper box (less for a tiny leader),
      // covering PGF rounding and the four decimals emitted for leader coordinates.
      clearance = Math.min(0.005, length / 50),
      parameter = length ? Math.max(0, t * (1 - clearance / length)) : 0;
    return { x: p.x + dx * parameter, y: p.y + dy * parameter };
  }
  // A leader may touch its own anchor, including at a vertex shared with another leader,
  // but no overlap or contact further along either segment is permitted.
  function segmentsMeetBeyondOrigin(a, b, c, d, epsilon = 1e-9) {
    const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= epsilon,
      x = b.x - a.x,
      y = b.y - a.y,
      u = d.x - c.x,
      v = d.y - c.y,
      sharedOrigin =
        near(a, c) || near(a, d) || pointSegmentDistanceSquared(a, c, d) <= 0.0002 ** 2,
      denominator = x * v - y * u;
    if (Math.abs(denominator) <= epsilon) {
      const crossC = (c.x - a.x) * y - (c.y - a.y) * x,
        crossD = (d.x - a.x) * y - (d.y - a.y) * x;
      if (Math.abs(crossC) > epsilon || Math.abs(crossD) > epsilon) return false;
      const length2 = x * x + y * y;
      if (length2 <= epsilon * epsilon) return false;
      const projection = (q) => ((q.x - a.x) * x + (q.y - a.y) * y) / length2,
        lower = Math.max(0, Math.min(projection(c), projection(d))),
        upper = Math.min(1, Math.max(projection(c), projection(d)));
      if (upper < lower - epsilon) return false;
      return !sharedOrigin || upper > epsilon;
    }
    const t = ((c.x - a.x) * v - (c.y - a.y) * u) / denominator,
      s = ((c.x - a.x) * y - (c.y - a.y) * x) / denominator;
    if (t < -epsilon || t > 1 + epsilon || s < -epsilon || s > 1 + epsilon) return false;
    if (sharedOrigin) {
      const intersection = { x: a.x + t * x, y: a.y + t * y };
      if (t <= epsilon || Math.hypot(intersection.x - a.x, intersection.y - a.y) <= 0.0002)
        return false;
    }
    return true;
  }
  // Exterior orbital labels for a circular disk boundary. Every candidate is checked against
  // the actual finite obstacle paths and current label boxes before a bounded nearest-angle search.
  function orbitalPaperLayout(
    input,
    entries,
    metricsOf,
    candidatePool = [],
    denseInsideCandidates = null,
    rescueStage = 0,
    requiredInside = null,
    ringCache = new Map()
  ) {
    const profileStart = performance.now(),
      insideOverBudget = () => performance.now() - profileStart > (input.crossed ? 5 : 0),
      inside = [],
      outside = [],
      boxSafety = input.orbitalBoxSafety ?? 0.003,
      geometrySafety = input.orbitalGeometrySafety ?? 0.02,
      expandBox = (box, amount = boxSafety) => ({
        x0: box.x0 - amount,
        x1: box.x1 + amount,
        y0: box.y0 - amount,
        y1: box.y1 + amount,
      }),
      chartBox = (box) => box.modelBoxes?.[0]?.box || box,
      boxesCrowd = (a, b) => {
        const expand = (box) => ({
          x0: box.x0 - 0.001,
          x1: box.x1 + 0.001,
          y0: box.y0 - 0.001,
          y1: box.y1 + 0.001,
        });
        return boxesOverlap(expand(chartBox(a)), expand(chartBox(b)));
      },
      chart = input.charts?.[0],
      map = (z) => {
        if (chart?.key !== 'klein') return z;
        const r2 = z.x * z.x + z.y * z.y;
        return r2 > 1 ? z : chart.map(z);
      },
      mapPath = (path) => path.map(map),
      featureFor = (label) =>
        label.kind === 'angle' ? label.angleAnchorPath || label.arc || [] : label.path || [],
      mappedBoundary = input.boundary.map(mapPath),
      finiteFeatureCache = new Map(),
      finiteFeatureFor = (label) => {
        if (!finiteFeatureCache.has(label.key)) {
          const path = featureFor(label).map(map);
          let covered = 0;
          const segments = path.slice(1).map((b, i) => {
            const a = path[i],
              dx = b.x - a.x,
              dy = b.y - a.y,
              length = Math.hypot(dx, dy),
              segment = { a, b, dx, dy, length, length2: length * length, covered };
            covered += length;
            return segment;
          });
          finiteFeatureCache.set(label.key, {
            path,
            segments,
            total: covered,
            x0: Math.min(...path.map((q) => q.x)),
            x1: Math.max(...path.map((q) => q.x)),
            y0: Math.min(...path.map((q) => q.y)),
            y1: Math.max(...path.map((q) => q.y)),
          });
        }
        return finiteFeatureCache.get(label.key);
      },
      angleWedgeCache = new Map(),
      ownershipCache = new Map(),
      geometryCache = new Map(),
      featureDistance = (at, feature) => {
        let best = Infinity;
        for (const segment of feature.segments) {
          const { a, dx, dy, length2 } = segment,
            t = length2
              ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / length2))
              : 0,
            x = at.x - a.x - t * dx,
            y = at.y - a.y - t * dy;
          best = Math.min(best, x * x + y * y);
        }
        return Math.sqrt(best);
      },
      featureProjection = (at, feature) => {
        let best = Infinity,
          fraction = null;
        for (const segment of feature.segments) {
          const { a, dx, dy, length, length2, covered } = segment,
            t = length2
              ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / length2))
              : 0,
            x = at.x - a.x - t * dx,
            y = at.y - a.y - t * dy,
            distance = x * x + y * y;
          if (distance < best) {
            best = distance;
            fraction = feature.total ? (covered + t * length) / feature.total : null;
          }
        }
        return { distance: Math.sqrt(best), fraction };
      },
      inAngleWedge = (label, at) => {
        if (!angleWedgeCache.has(label.key)) {
          const arc = (label.arc || []).map(map);
          if (!label.at || arc.length < 2) {
            angleWedgeCache.set(label.key, null);
            return false;
          }
          const vertex = map(label.at),
            start = Math.atan2(arc[0].y - vertex.y, arc[0].x - vertex.x),
            end = Math.atan2(arc.at(-1).y - vertex.y, arc.at(-1).x - vertex.x);
          angleWedgeCache.set(label.key, {
            vertex,
            start,
            delta: Math.atan2(Math.sin(end - start), Math.cos(end - start)),
          });
        }
        const wedge = angleWedgeCache.get(label.key);
        if (!wedge) return false;
        const direction = Math.atan2(at.y - wedge.vertex.y, at.x - wedge.vertex.x),
          relative = Math.atan2(
            Math.sin(direction - wedge.start),
            Math.cos(direction - wedge.start)
          );
        return wedge.delta >= 0
          ? relative >= -1e-10 && relative <= wedge.delta + 1e-10
          : relative <= 1e-10 && relative >= wedge.delta - 1e-10;
      },
      angleMayFit = (label) => {
        if (label.kind !== 'angle') return true;
        inAngleWedge(label, map(label.at));
        const wedge = angleWedgeCache.get(label.key);
        if (!wedge) return false;
        const normal = wedge.start + wedge.delta / 2 + Math.PI / 2,
          projection =
            (Math.abs(Math.cos(normal)) * label.width + Math.abs(Math.sin(normal)) * label.height) /
              2 +
            geometrySafety,
          capacity = 2 * (2.5 * label.height) * Math.tan(Math.abs(wedge.delta) / 2);
        return capacity + 1e-12 >= projection;
      },
      clearGeometry = (entry) => {
        const rawBox = chartBox(entry.box),
          cacheKey = `${rawBox.x0},${rawBox.y0},${rawBox.x1},${rawBox.y1}`;
        if (geometryCache.has(cacheKey)) return geometryCache.get(cacheKey);
        const box = expandBox(rawBox, geometrySafety);
        if (
          [
            [box.x0, box.y0],
            [box.x0, box.y1],
            [box.x1, box.y0],
            [box.x1, box.y1],
          ].some(([x, y]) => Math.hypot(x, y) > 0.999)
        )
          return false;
        const result = mappedBoundary.every((path) => {
          for (let i = 1; i < path.length; i++)
            if (boxSegmentDistance(box, path[i - 1], path[i]) <= 1e-10) return false;
          return true;
        });
        geometryCache.set(cacheKey, result);
        return result;
      },
      boxInsideDisk = (box) => {
        const actual = chartBox(box);
        return [
          [actual.x0, actual.y0],
          [actual.x0, actual.y1],
          [actual.x1, actual.y0],
          [actual.x1, actual.y1],
        ].every(([x, y]) => Math.hypot(x, y) <= 0.999);
      },
      ownership = (label, p) => {
        const cacheKey = `${label.key}/${p.x},${p.y}/${label.height}`;
        if (ownershipCache.has(cacheKey)) return ownershipCache.get(cacheKey);
        const at = map(p);
        if (label.kind === 'angle') {
          const vertex = map(label.at),
            own = Math.hypot(at.x - vertex.x, at.y - vertex.y);
          const result = {
            own,
            other: Infinity,
            wedge: inAngleWedge(label, at),
            near: inAngleWedge(label, at) && own <= 2.5 * label.height + 1e-12,
            clear: true,
          };
          ownershipCache.set(cacheKey, result);
          return result;
        }
        const projection = featureProjection(at, finiteFeatureFor(label)),
          own = projection.distance;
        let other = Infinity;
        for (const candidate of entries) {
          if (candidate.label.key === label.key) continue;
          const feature = finiteFeatureFor(candidate.label),
            dx = Math.max(feature.x0 - at.x, 0, at.x - feature.x1),
            dy = Math.max(feature.y0 - at.y, 0, at.y - feature.y1);
          if (Math.hypot(dx, dy) >= other) continue;
          other = Math.min(other, featureDistance(at, feature));
        }
        const result = {
          own,
          other,
          fraction: projection.fraction,
          near:
            projection.fraction !== null &&
            projection.fraction >= 0.1 - 1e-10 &&
            projection.fraction <= 0.9 + 1e-10 &&
            own <= 1.5 * label.height + 1e-12,
          clear: own <= 0.625 * other + 1e-12,
        };
        ownershipCache.set(cacheKey, result);
        return result;
      };
    // Side labels get first choice of the finite interior: an interior side can be
    // too far from the exterior ring, while angle labels can still use their marks.
    for (const entry of [...entries].sort(
      (a, b) =>
        Number(a.label.kind !== 'length') - Number(b.label.kind !== 'length') ||
        a.label.key.localeCompare(b.label.key)
    )) {
      const evidence = metricsOf(entry.label, entry.p),
        owned = ownership(entry.label, entry.p),
        preserve = entry.custom || entry.label.position || entry.label.allowOutside || !evidence,
        insideGuard =
          !!evidence &&
          owned.near &&
          owned.clear &&
          clearGeometry(entry) &&
          entry.stage <= 2 &&
          (!input.allOutside || entry.fontScale === 1) &&
          !entry.wrapped &&
          (entry.label.kind === 'length' || !evidence.ambiguous) &&
          !evidence.crossingCount &&
          inside.every((other) => !boxesCrowd(other.box, entry.box));
      if (preserve || insideGuard) {
        if (insideGuard && !preserve) {
          const preferred = input.preferred?.[entry.label.key],
            pinned =
              !!entry.pinned ||
              (!!preferred &&
                Math.hypot(preferred.p.x - entry.p.x, preferred.p.y - entry.p.y) < 1e-12);
          inside.push({ ...entry, ambiguous: false, pinned });
        } else inside.push(entry);
        continue;
      }
      const preferredFeature = featureFor(entry.label);
      // Exterior leaders attach only to the finite drawn side or angle mark,
      // never to an extended carrier or a bare polygon vertex.
      if (preferredFeature.length > 1)
        outside.push({ ...entry, feature: preferredFeature, preferredFeature });
    }
    if (
      input.allOutside &&
      !input.orbitalPaper &&
      entries.every((entry) => {
        if (entry.custom || entry.label.position) return true;
        if (entry.orbital || entry.leader || entry.exception || entry.wrapped) return false;
        if (entry.stage > 2 || entry.fontScale !== 1) return false;
        const box = chartBox(entry.box);
        return [
          [box.x0, box.y0],
          [box.x0, box.y1],
          [box.x1, box.y0],
          [box.x1, box.y1],
        ].every(([x, y]) => Math.hypot(x, y) <= 1 + 1e-8);
      })
    )
      return { inside: entries, outside: [], rows: 0, leaderLength: 0, visits: 0 };
    if (input.allOutside && !outside.length) {
      const fitsInside = inside.every((entry) => {
        if (entry.custom || entry.label.position) return true;
        if (entry.orbital || entry.leader || entry.exception || entry.wrapped) return false;
        if (entry.stage > 2 || entry.fontScale !== 1) return false;
        const box = chartBox(entry.box);
        return [
          [box.x0, box.y0],
          [box.x0, box.y1],
          [box.x1, box.y0],
          [box.x1, box.y1],
        ].every(([x, y]) => Math.hypot(x, y) <= 1 + 1e-8);
      });
      if (fitsInside) return { inside, outside: [], rows: 0, leaderLength: 0, visits: 0 };
    }
    if (input.allOutside && outside.length) {
      const retained = inside.filter((entry) => entry.custom || entry.label.position);
      inside.splice(0, inside.length, ...retained);
      outside.splice(
        0,
        outside.length,
        ...entries
          .filter((entry) => !entry.custom && !entry.label.position)
          .map((entry) => {
            const feature = featureFor(entry.label);
            return { ...entry, feature, preferredFeature: feature };
          })
      );
    }
    // Prefer another already-generated stage-one/two candidate when it keeps
    // the label inside and clears every retained paper box. This can avoid an
    // unnecessarily long exterior leader.
    if (rescueStage === 0 && !input.allOutside)
      for (let i = outside.length - 1; i >= 0; i--) {
        const entry = outside[i],
          item = candidatePool.find((candidate) => candidate.original.key === entry.label.key),
          alternatives = item
            ? [...item.cache.values()]
                .flat()
                .flatMap((candidate) => {
                  if (candidate.stage > 2 || candidate.wrapped) return [];
                  const owned = ownership(candidate.label, candidate.p);
                  if (!owned.near || !owned.clear || !clearGeometry(candidate)) return [];
                  if (inside.some((other) => boxesCrowd(candidate.box, other.box))) return [];
                  const evidence = metricsOf(candidate.label, candidate.p);
                  if (
                    !evidence ||
                    (candidate.label.kind !== 'length' && evidence.ambiguous) ||
                    (chart && evidence.crossingCount)
                  )
                    return [];
                  return [{ candidate, evidence }];
                })
                .sort(
                  (a, b) =>
                    a.evidence.crossingCount - b.evidence.crossingCount ||
                    a.evidence.nearestEdge - b.evidence.nearestEdge ||
                    a.candidate.stage - b.candidate.stage ||
                    b.candidate.label.fontScale - a.candidate.label.fontScale ||
                    b.evidence.other - b.evidence.own - (a.evidence.other - a.evidence.own) ||
                    Math.hypot(a.candidate.p.x - entry.p.x, a.candidate.p.y - entry.p.y) -
                      Math.hypot(b.candidate.p.x - entry.p.x, b.candidate.p.y - entry.p.y)
                )
            : [];
        if (!alternatives.length) continue;
        const chosen = alternatives[0];
        inside.push({
          ...chosen.candidate,
          value: 1,
          ambiguous: false,
          screenEvidence: chosen.evidence,
          pinned: false,
          leader: null,
          orbital: false,
        });
        outside.splice(i, 1);
      }
    const gap = input.orbitalGap || 0.04,
      leaderLimit = input.orbitalLeaderLimit ?? 0.6,
      ringRows = input.allOutside ? 3 : 2,
      slotCount = 144,
      tau = 2 * Math.PI,
      pole = (theta) => ({ x: Math.cos(theta), y: Math.sin(theta) });
    let slots = slotCount,
      anchorStep = 5;
    // Rescue only labels that cannot use the exterior ring. A mixed assignment
    // must not force an exterior-capable side inside while rescuing its neighbour.
    let rescueDiagnostic = null,
      rescueVisits = 0,
      rescueOptionMap = new Map();
    if (requiredInside && outside.length && candidatePool.length) {
      const required = entries.filter((entry) => requiredInside.includes(entry.label.key)),
        options = required.map((entry) => {
          const item = candidatePool.find(
              (candidate) => candidate.original.key === entry.label.key
            ),
            preferred = input.preferred?.[entry.label.key],
            preferredCandidate = preferred
              ? (() => {
                  const width = entry.label.paperWidth ?? entry.label.width,
                    height = entry.label.paperHeight ?? entry.label.height,
                    box = labelBox(preferred.p, width, height);
                  box.modelBoxes = (input.charts || []).map((chart) => ({
                    key: chart.key,
                    box: labelBox(chart.map(preferred.p), width, height),
                  }));
                  return {
                    ...entry,
                    p: preferred.p,
                    box,
                    stage: preferred.stage || 1,
                    fontScale: preferred.fontScale ?? 1,
                    wrapped: preferred.wrapped ?? false,
                  };
                })()
              : entry,
            sourcePool = [preferredCandidate, ...(item ? [...item.cache.values()].flat() : [])],
            pool = [preferredCandidate],
            seen = new Set(),
            candidates = [];
          for (const scale of [1, 0.9, 0.8, 0.7])
            pool.push(
              ...sourcePool
                .filter(
                  (candidate) =>
                    candidate !== preferredCandidate &&
                    (candidate.label?.fontScale ?? candidate.fontScale ?? 1) === scale
                )
                .slice(0, rescueStage >= 2 ? 200 : 50)
            );
          const nearMisses = [];
          for (const candidate of pool) {
            if (candidate.label && !angleMayFit(candidate.label)) continue;
            const key = `${candidate.p.x},${candidate.p.y}/${candidate.stage}/${candidate.fontScale ?? candidate.label?.fontScale}/${candidate.wrapped ?? candidate.label?.wrapped}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const owned = ownership(candidate.label, candidate.p),
              both = owned.near && owned.clear,
              geometry = both && clearGeometry(candidate),
              evidence = geometry && metricsOf(candidate.label, candidate.p),
              evidenceOK =
                evidence &&
                (candidate.label.kind === 'length' || !evidence.ambiguous) &&
                (!chart || !evidence.crossingCount);
            if (geometry && evidence)
              nearMisses.push({
                p: candidate.p,
                scale: candidate.label.fontScale,
                owned,
                evidence,
                box: candidate.box,
                source: candidate,
              });
            if (
              candidate.stage > 2 ||
              candidate.wrapped ||
              !evidenceOK ||
              !owned.near ||
              !owned.clear ||
              !geometry ||
              (candidate.label.withinReach && !candidate.label.withinReach(candidate.p))
            )
              continue;
            candidates.push({ candidate, evidence, owned });
          }
          nearMisses.sort(
            (a, b) =>
              a.evidence.crossingCount - b.evidence.crossingCount ||
              Number(a.evidence.ambiguous) - Number(b.evidence.ambiguous) ||
              a.evidence.own / a.evidence.other - b.evidence.own / b.evidence.other ||
              a.owned.own - b.owned.own
          );
          if (!candidates.length)
            for (const seed of nearMisses.slice(0, 2)) {
              const base = seed.source,
                label = base.label;
              for (let dx = -0.021; dx <= 0.0210001; dx += 0.001)
                for (let dy = -0.021; dy <= 0.0210001; dy += 0.001) {
                  const p = { x: seed.p.x + dx, y: seed.p.y + dy },
                    key = `${p.x},${p.y}/${base.stage}/${label.fontScale}/${base.wrapped}`;
                  if (seen.has(key)) continue;
                  seen.add(key);
                  const box = labelBox(p, label.width, label.height);
                  box.modelBoxes = (input.charts || []).map((chart) => ({
                    key: chart.key,
                    box: labelBox(chart.map(p), label.width, label.height),
                  }));
                  const candidate = { ...base, p, box },
                    evidence = metricsOf(label, p),
                    owned = ownership(label, p),
                    geometry = clearGeometry(candidate);
                  if (
                    evidence &&
                    (label.kind === 'length' || !evidence.ambiguous) &&
                    (!chart || !evidence.crossingCount) &&
                    owned.near &&
                    owned.clear &&
                    geometry &&
                    (!label.withinReach || label.withinReach(p))
                  ) {
                    candidates.push({ candidate, evidence, owned });
                  }
                }
            }
          candidates.sort(
            (a, b) =>
              a.evidence.crossingCount - b.evidence.crossingCount ||
              a.evidence.nearestEdge - b.evidence.nearestEdge ||
              a.candidate.stage - b.candidate.stage ||
              b.candidate.label.fontScale - a.candidate.label.fontScale ||
              b.owned.other - b.owned.own - (a.owned.other - a.owned.own) ||
              Math.hypot(a.candidate.p.x - entry.p.x, a.candidate.p.y - entry.p.y) -
                Math.hypot(b.candidate.p.x - entry.p.x, b.candidate.p.y - entry.p.y)
          );
          const perScale = new Map(),
            scaleCap = rescueStage >= 2 ? 50 : 25,
            balanced = candidates.filter(({ candidate }) => {
              const scale = candidate.label.fontScale,
                count = perScale.get(scale) || 0;
              if (count >= scaleCap) return false;
              perScale.set(scale, count + 1);
              return true;
            });
          return { entry, candidates: balanced };
        });
      for (const option of options) rescueOptionMap.set(option.entry.label.key, option.candidates);
      let visits = 0;
      const retained = inside.filter(
          (entry) => entry.custom || entry.label.position || entry.label.allowOutside
        ),
        selected = [...retained];
      function rescue(remaining) {
        if (!remaining.length) return [];
        if (++visits > 20000) return null;
        const available = remaining.map((item) => ({
          ...item,
          options: item.candidates.filter(
            ({ candidate }) => !selected.some((other) => boxesCrowd(candidate.box, other.box))
          ),
        }));
        available.sort((a, b) => a.options.length - b.options.length);
        const [{ entry, options: choices }, ...rest] = available;
        for (const choice of choices) {
          const final = {
            ...choice.candidate,
            value: 1,
            ambiguous: false,
            screenEvidence: choice.evidence,
            pinned: false,
            leader: null,
            orbital: false,
          };
          selected.push(final);
          const result = rescue(rest);
          if (result) return [final, ...result];
          selected.pop();
        }
        return null;
      }
      const rescued = rescue(options);
      rescueVisits = visits;
      rescueDiagnostic = options.map((item) => ({
        key: item.entry.label.key,
        candidates: item.candidates.length,
      }));
      if (rescued) {
        const rescuedKeys = new Set(rescued.map((entry) => entry.label.key)),
          displaced = inside.filter(
            (entry) =>
              !rescuedKeys.has(entry.label.key) &&
              !entry.custom &&
              !entry.label.position &&
              !entry.label.allowOutside
          );
        for (const entry of displaced) {
          const preferredFeature = featureFor(entry.label);
          if (preferredFeature.length > 1)
            outside.push({ ...entry, feature: preferredFeature, preferredFeature });
        }
        inside.splice(0, inside.length, ...retained, ...rescued);
        for (let i = outside.length - 1; i >= 0; i--)
          if (rescuedKeys.has(outside[i].label.key)) outside.splice(i, 1);
      }
    }
    const uniqueInside = new Map();
    for (const entry of inside) uniqueInside.set(entry.label.key, entry);
    inside.splice(0, inside.length, ...uniqueInside.values());
    const uniqueOutside = new Map();
    for (const entry of outside) uniqueOutside.set(entry.label.key, entry);
    outside.splice(0, outside.length, ...uniqueOutside.values());
    if (!outside.length) return { inside, outside: [], rows: 0, leaderLength: 0, visits: 0 };
    const mapBox = (box) => {
        const corners = [
          { x: box.x0, y: box.y0 },
          { x: box.x1, y: box.y0 },
          { x: box.x1, y: box.y1 },
          { x: box.x0, y: box.y1 },
        ].map(map);
        return {
          x0: Math.min(...corners.map((q) => q.x)),
          x1: Math.max(...corners.map((q) => q.x)),
          y0: Math.min(...corners.map((q) => q.y)),
          y1: Math.max(...corners.map((q) => q.y)),
        };
      },
      ordinary = inside.map((entry) => ({
        key: entry.label.key,
        box: expandBox(entry.box.modelBoxes?.[0]?.box || entry.box, geometrySafety),
      })),
      finitePaths = input.boundary.map(mapPath),
      pathBounds = (path) => ({
        x0: Math.min(...path.map((q) => q.x)),
        x1: Math.max(...path.map((q) => q.x)),
        y0: Math.min(...path.map((q) => q.y)),
        y1: Math.max(...path.map((q) => q.y)),
      }),
      finiteBounds = finitePaths.map(pathBounds),
      figureCentre = {
        x:
          (Math.min(...finiteBounds.map((bounds) => bounds.x0)) +
            Math.max(...finiteBounds.map((bounds) => bounds.x1))) /
          2,
        y:
          (Math.min(...finiteBounds.map((bounds) => bounds.y0)) +
            Math.max(...finiteBounds.map((bounds) => bounds.y1))) /
          2,
      },
      carriers = input.softBoundary.map(mapPath),
      carrierBounds = carriers.map(pathBounds),
      sorted = outside
        .map((entry) => ({
          ...entry,
          angle: (() => {
            const q = map(
              samplePath(entry.preferredFeature || entry.feature, 0.5)?.point || entry.feature[0]
            );
            return input.allOutside
              ? Math.atan2(q.y - figureCentre.y, q.x - figureCentre.x)
              : Math.atan2(q.y, q.x);
          })(),
        }))
        .sort((a, b) => a.angle - b.angle || a.label.key.localeCompare(b.label.key)),
      cache = ringCache,
      baseAnchorCache = new Map(),
      featureAngleCache = new Map(),
      ordinarySignature = ordinary
        .map(
          (entry) => `${entry.key}:${entry.box.x0},${entry.box.y0},${entry.box.x1},${entry.box.y1}`
        )
        .join('|');
    function leaderMayMeet(a, b, bounds) {
      return !(
        Math.max(a.x, b.x) < bounds.x0 ||
        Math.min(a.x, b.x) > bounds.x1 ||
        Math.max(a.y, b.y) < bounds.y0 ||
        Math.min(a.y, b.y) > bounds.y1
      );
    }
    function runsAlongCarrier(a, b, c, d) {
      if (!input.allOutside) return false;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length = Math.hypot(dx, dy);
      if (length <= 1e-9) return false;
      const ux = dx / length,
        uy = dy / length,
        vx = d.x - c.x,
        vy = d.y - c.y,
        carrierLength = Math.hypot(vx, vy);
      if (carrierLength <= 1e-9) return false;
      const parallel = Math.abs(ux * vx + uy * vy) / carrierLength;
      if (parallel < Math.cos(Math.PI / 18)) return false;
      const projection = (q) => ((q.x - a.x) * ux + (q.y - a.y) * uy) / length,
        lower = Math.max(0, Math.min(projection(c), projection(d))),
        upper = Math.min(1, Math.max(projection(c), projection(d)));
      if (upper - lower <= 0.05 / length) return false;
      return pointSegmentDistance(c, a, b) <= 0.025 && pointSegmentDistance(d, a, b) <= 0.025;
    }
    function interiorAnchors(path) {
      const lengths = [];
      let total = 0;
      for (let i = 1; i < path.length; i++) {
        const length = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
        lengths.push(length);
        total += length;
      }
      if (!(total > 0)) return [];
      const at = (fraction) => {
        let remaining = fraction * total;
        for (let i = 1; i < path.length; i++) {
          const length = lengths[i - 1];
          if (remaining <= length || i === path.length - 1) {
            const t = length ? Math.min(1, remaining / length) : 0;
            return {
              x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
              y: path[i - 1].y + (path[i].y - path[i - 1].y) * t,
              fraction,
            };
          }
          remaining -= length;
        }
        return null;
      };
      // Midpoint first, then symmetric 1% steps. Restrict both ends so an
      // exterior side label cannot attach at a vertex or on an extended carrier.
      const anchors = [],
        fractions = [0.5];
      for (let step = anchorStep; step <= 35; step += anchorStep)
        fractions.push(0.5 - step / 100, 0.5 + step / 100);
      for (const fraction of fractions)
        if (fraction >= 0.15 && fraction <= 0.85) anchors.push(at(fraction));
      return anchors.filter(Boolean);
    }
    function angleExteriorAnchors(label) {
      if (!input.allOutside || label.kind !== 'angle' || !label.at || !label.arc?.length) return [];
      return [
        { ...map(label.at), fraction: 0.5 },
        { ...map(label.arc[0]), fraction: 0 },
        { ...map(label.arc.at(-1)), fraction: 1 },
      ];
    }
    function candidate(entry, row, slot, fontScale = entry.baseFontScale ?? 1) {
      const key = `${ordinarySignature}/${slots}/${anchorStep}/${entry.label.key}/${row}/${slot}/${fontScale}`;
      if (cache.has(key)) return cache.get(key);
      const baseLabel = entry.baseLabel || entry.label,
        label =
          fontScale === 1 || !baseLabel.resize
            ? baseLabel
            : { ...baseLabel, ...baseLabel.resize(fontScale, false) },
        width =
          ((input.orbitalPaper ? label.paperWidth : label.screenWidth) ?? label.width) +
          2 * boxSafety,
        height =
          ((input.orbitalPaper ? label.paperHeight : label.screenHeight) ?? label.height) +
          2 * boxSafety,
        radius =
          (input.allOutside
            ? (() => {
                const q = map(
                  samplePath(entry.preferredFeature || entry.feature, 0.5)?.point ||
                    entry.feature[0]
                );
                return input.crossed ? 0 : Math.hypot(q.x - figureCentre.x, q.y - figureCentre.y);
              })()
            : 1) +
          gap +
          Math.hypot(width / 2, height / 2) +
          row * (height + gap),
        theta = (slot / slots) * tau,
        featureAngle = (() => {
          if (!featureAngleCache.has(entry.label.key)) {
            const q = map(
              samplePath(entry.preferredFeature || entry.feature, 0.5)?.point || entry.feature[0]
            );
            featureAngleCache.set(entry.label.key, Math.atan2(q.y, q.x));
          }
          return featureAngleCache.get(entry.label.key);
        })(),
        angularDifference = Math.abs(
          Math.atan2(Math.sin(featureAngle - theta), Math.cos(featureAngle - theta))
        );
      if (!input.allOutside && angularDifference > (11 * Math.PI) / 36) {
        cache.set(key, null);
        return null;
      }
      const radial = pole(theta),
        centre = input.allOutside
          ? input.crossed
            ? map(
                samplePath(entry.preferredFeature || entry.feature, 0.5)?.point || entry.feature[0]
              )
            : figureCentre
          : { x: 0, y: 0 },
        p = { x: centre.x + radial.x * radius, y: centre.y + radial.y * radius },
        box = labelBox(p, width, height);
      box.modelBoxes = chart ? [{ key: chart.key, box: input.allOutside ? box : mapBox(box) }] : [];
      const chartBox = box.modelBoxes[0]?.box || box;
      const geometryBox = expandBox(chartBox, geometrySafety),
        boxHitsGeometry =
          input.allOutside &&
          finitePaths.some((path, pathIndex) => {
            const bounds = finiteBounds[pathIndex];
            if (
              geometryBox.x1 < bounds.x0 ||
              geometryBox.x0 > bounds.x1 ||
              geometryBox.y1 < bounds.y0 ||
              geometryBox.y0 > bounds.y1
            )
              return false;
            for (let i = 1; i < path.length; i++)
              if (boxSegmentDistance(geometryBox, path[i - 1], path[i]) <= 1e-10) return true;
            return false;
          });
      if (
        boxHitsGeometry ||
        boxDistanceSquared(chartBox, finiteFeatureFor(entry.label)) > (leaderLimit + 1e-12) ** 2 ||
        (!input.crossed &&
          ordinary.some((other) => other.key !== label.key && boxesCrowd(chartBox, other.box)))
      ) {
        cache.set(key, null);
        return null;
      }
      let best = null;
      if (!baseAnchorCache.has(`${entry.label.key}/${anchorStep}`))
        baseAnchorCache.set(
          `${entry.label.key}/${anchorStep}`,
          interiorAnchors(finiteFeatureFor(entry.label).path)
        );
      const rawAnchors = angleExteriorAnchors(entry.label)
        .concat(baseAnchorCache.get(`${entry.label.key}/${anchorStep}`))
        .filter((anchor) => {
          const dx = p.x - anchor.x,
            dy = p.y - anchor.y;
          if (
            input.allOutside &&
            Math.hypot(dx, dy) > leaderLimit + Math.hypot(width / 2, height / 2)
          )
            return false;
          if (Math.hypot(dx, dy) < 0.1) return true;
          const direction = Math.atan2(dy, dx),
            deviation = Math.abs(
              Math.atan2(Math.sin(direction - theta), Math.cos(direction - theta))
            );
          return input.allOutside || deviation <= Math.PI / 3;
        })
        .map(({ fraction, ...anchor }) => {
          const end = boxEdgeToward(chartBox, anchor);
          return {
            anchor,
            end,
            preference: Math.abs(fraction - 0.5),
            length: Math.hypot(end.x - anchor.x, end.y - anchor.y),
          };
        })
        .sort((a, b) => a.preference - b.preference || a.length - b.length);
      const anchorKey = `anchors/${slots}/${anchorStep}/${entry.label.key}/${row}/${slot}/${fontScale}`;
      let anchors = cache.get(anchorKey);
      if (!anchors) {
        anchors = [];
        for (const { anchor, end, length, preference } of rawAnchors.filter(
          (candidate) => candidate.length <= leaderLimit + 1e-12
        )) {
          const direction = Math.atan2(end.y - anchor.y, end.x - anchor.x),
            radialDeviation = Math.abs(
              Math.atan2(Math.sin(direction - theta), Math.cos(direction - theta))
            );
          if (!input.allOutside && length > 1e-9 && radialDeviation > Math.PI / 4 + 1e-12) continue;
          let forbidden = false,
            carrierCrossings = 0;
          for (const [pathIndex, path] of finitePaths.entries()) {
            if (!leaderMayMeet(anchor, end, finiteBounds[pathIndex])) continue;
            for (let i = 1; i < path.length; i++) {
              const c = path[i - 1],
                d = path[i];
              if (
                Math.max(anchor.x, end.x) < Math.min(c.x, d.x) ||
                Math.min(anchor.x, end.x) > Math.max(c.x, d.x) ||
                Math.max(anchor.y, end.y) < Math.min(c.y, d.y) ||
                Math.min(anchor.y, end.y) > Math.max(c.y, d.y)
              )
                continue;
              if (segmentsMeetBeyondOrigin(anchor, end, c, d)) {
                forbidden = true;
                break;
              }
            }
            if (forbidden) break;
          }
          // Check the coordinates that TikZ actually receives. Rounding an anchor
          // onto the other side of its own curved side can otherwise create a tiny
          // emitted intersection even when the unrounded leader is clear.
          const emittedAnchor = {
              x: Math.round(anchor.x * 10000) / 10000,
              y: Math.round(anchor.y * 10000) / 10000,
            },
            emittedEnd = {
              x: Math.round(end.x * 10000) / 10000,
              y: Math.round(end.y * 10000) / 10000,
            };
          if (!forbidden)
            for (const [pathIndex, path] of finitePaths.entries()) {
              if (!leaderMayMeet(emittedAnchor, emittedEnd, finiteBounds[pathIndex])) continue;
              for (let i = 1; i < path.length; i++) {
                const c = path[i - 1],
                  d = path[i];
                if (
                  Math.max(emittedAnchor.x, emittedEnd.x) < Math.min(c.x, d.x) ||
                  Math.min(emittedAnchor.x, emittedEnd.x) > Math.max(c.x, d.x) ||
                  Math.max(emittedAnchor.y, emittedEnd.y) < Math.min(c.y, d.y) ||
                  Math.min(emittedAnchor.y, emittedEnd.y) > Math.max(c.y, d.y)
                )
                  continue;
                if (segmentsMeetBeyondOrigin(emittedAnchor, emittedEnd, c, d, 1e-7)) {
                  forbidden = true;
                  break;
                }
              }
              if (forbidden) break;
            }
          if (forbidden) continue;
          for (const [pathIndex, path] of carriers.entries()) {
            if (!leaderMayMeet(anchor, end, carrierBounds[pathIndex])) continue;
            for (let i = 1; i < path.length; i++) {
              const c = path[i - 1],
                d = path[i];
              if (
                Math.max(anchor.x, end.x) < Math.min(c.x, d.x) ||
                Math.min(anchor.x, end.x) > Math.max(c.x, d.x) ||
                Math.max(anchor.y, end.y) < Math.min(c.y, d.y) ||
                Math.min(anchor.y, end.y) > Math.max(c.y, d.y)
              )
                continue;
              if (runsAlongCarrier(anchor, end, c, d)) {
                forbidden = true;
                break;
              }
              if (segmentIntersection(anchor, end, c, d)) {
                carrierCrossings++;
                break;
              }
            }
          }
          anchors.push({ anchor, end, length, preference, carrierCrossings });
        }
        cache.set(anchorKey, anchors);
      }
      // Only this small, geometry-cleared set needs to be reconsidered when the
      // retained inside labels change across rescue stages.
      for (const { anchor, end, length, preference, carrierCrossings } of anchors) {
        if (best && preference > best.preference + 1e-12) break;
        let forbidden = false;
        for (const other of ordinary)
          if (
            other.key !== label.key &&
            (boxesCrowd(chartBox, other.box) ||
              (leaderMayMeet(anchor, end, other.box) &&
                boxSegmentDistance(other.box, anchor, end) < 1e-12))
          ) {
            forbidden = true;
            break;
          }
        if (forbidden) continue;
        if (
          !best ||
          preference < best.preference - 1e-12 ||
          (Math.abs(preference - best.preference) < 1e-12 &&
            (length < best.length - 1e-12 ||
              (Math.abs(length - best.length) < 1e-12 && carrierCrossings < best.carrierCrossings)))
        )
          best = { length, preference, carrierCrossings, leader: [anchor, end], row, slot };
      }
      if (best) {
        best.entry = {
          ...entry,
          label,
          baseLabel,
          baseFontScale: fontScale,
          p,
          box,
          stage: fontScale === 1 ? 1 : 2,
          fontScale,
          wrapped: false,
          rotation: 0,
          leader: best.leader,
          value: 1,
          ambiguous: false,
          screenEvidence: null,
          orbital: true,
          pinned: false,
        };
        best.box = box;
        best.mappedLeader = best.leader;
      }
      cache.set(key, best);
      return best;
    }
    function compatible(a, b) {
      if (a === b) return true;
      if (!a || !b) return false;
      const aBox = a.box.modelBoxes?.[0]?.box || a.box,
        bBox = b.box.modelBoxes?.[0]?.box || b.box;
      if (boxesCrowd(aBox, bBox)) return false;
      // At the natural 3 cm disk scale, 0.0502 model units is just over
      // 1.5 mm. Four-decimal TikZ rounding then remains above 1.499 mm.
      if (
        Math.hypot(
          a.mappedLeader[0].x - b.mappedLeader[0].x,
          a.mappedLeader[0].y - b.mappedLeader[0].y
        ) < (input.crossed ? 0.0334 : 0.0502)
      )
        return false;
      if (segmentsMeetBeyondOrigin(...a.mappedLeader, ...b.mappedLeader)) return false;
      if (boxSegmentDistance(aBox, b.mappedLeader[0], b.mappedLeader[1]) < 1e-12) return false;
      if (boxSegmentDistance(bBox, a.mappedLeader[0], a.mappedLeader[1]) < 1e-12) return false;
      return true;
    }
    function hasCyclicOrder(chosen) {
      const ordered = [...chosen].sort((a, b) => {
        const centre = input.allOutside ? figureCentre : { x: 0, y: 0 },
          aa = input.allOutside
            ? Math.atan2(a.entry.p.y - centre.y, a.entry.p.x - centre.x)
            : Math.atan2(a.leader[0].y, a.leader[0].x),
          ab = input.allOutside
            ? Math.atan2(b.entry.p.y - centre.y, b.entry.p.x - centre.x)
            : Math.atan2(b.leader[0].y, b.leader[0].x);
        return Math.abs(aa - ab) > 1e-9 ? aa - ab : a.slot - b.slot;
      });
      for (let start = 0; start < chosen.length; start++)
        if (ordered.every((entry, i) => chosen[(start + i) % chosen.length] === entry)) return true;
      return false;
    }
    function search(row, order = sorted, incumbent = null, arcLimit = slots) {
      const n = order.length;
      let best = incumbent,
        visits = 0;
      function visit(index, start, chosen, cost, carrierCost) {
        if (ringBudget-- <= 0) {
          ringExhausted = true;
          return null;
        }
        visits++;
        // Each permutation gets a bounded first-feasible search. A different
        // ordering may find a good ring immediately; an unproductive one must not
        // turn a six-label export into millions of recursive calls.
        if (!incumbent && visits > (input.crossed ? 200 : input.allOutside ? 2000 : 200))
          return null;
        if (index === n) {
          if (!incumbent)
            return input.allOutside && !input.crossed && !hasCyclicOrder(chosen)
              ? null
              : [...chosen];
          if (hasCyclicOrder(chosen)) {
            if (
              cost < best.cost - 1e-12 ||
              (cost < best.cost + 1e-12 && carrierCost < best.carrierCost)
            )
              best = { cost, carrierCost, entries: [...chosen], visits };
          }
          return null;
        }
        const lastSlot = index ? chosen[0].slot + 2 * slots : slots;
        const preferredSlot =
            ((Math.round((order[index].angle / (2 * Math.PI)) * slots) % slots) + slots) % slots,
          distance = (slot) => {
            const difference = Math.abs(slot - preferredSlot) % slots;
            return Math.min(difference, slots - difference);
          },
          directions = Array.from({ length: lastSlot - start }, (_, i) => start + i)
            .filter((slot) => incumbent || distance(slot) <= arcLimit)
            .sort((a, b) => distance(a) - distance(b) || a - b);
        for (const slot of directions) {
          if (incumbent && Math.abs(slot - order[index].slot) > 2) continue;
          let next = null;
          for (const candidateRow of input.allOutside && input.crossed
            ? Array.from({ length: ringRows }, (_, index) => index)
            : [row])
            for (const fontScale of input.allOutside ? [1] : [1, 0.9, 0.8, 0.7]) {
              const alternative = candidate(order[index], candidateRow, slot, fontScale);
              if (alternative && chosen.every((other) => compatible(alternative, other))) {
                next = alternative;
                break;
              }
            }
          if (!next || (index === n - 1 && chosen.length && !compatible(next, chosen[0]))) continue;
          const nextCost = cost + next.length;
          if (incumbent && nextCost > best.cost + 1e-12) continue;
          const complete = visit(
            index + 1,
            slot + 1,
            [...chosen, next],
            nextCost,
            carrierCost + next.carrierCrossings
          );
          if (complete) return complete;
        }
        return null;
      }
      const result = visit(0, 0, [], 0, 0);
      if (Array.isArray(result))
        return {
          cost: result.reduce((sum, entry) => sum + entry.length, 0),
          carrierCost: result.reduce((sum, entry) => sum + entry.carrierCrossings, 0),
          entries: result,
          visits,
        };
      if (best && !best.visits) best.visits = visits;
      return ringExhausted ? null : best;
    }
    function* permutations(items, start = 0) {
      if (start === items.length - 1) {
        yield [...items];
        return;
      }
      for (let i = start; i < items.length; i++) {
        [items[start], items[i]] = [items[i], items[start]];
        yield* permutations(items, start + 1);
        [items[start], items[i]] = [items[i], items[start]];
      }
    }
    let solution = null,
      usedArcLimit = slots,
      ringBudget = 2000,
      ringExhausted = false;
    function findRingSolution(budget = input.allOutside ? 50000 : 500, allowPermutations = false) {
      for (const step of input.crossed ? [1] : [5, 1]) {
        anchorStep = step;
        slots = input.allOutside && input.crossed ? 144 : 102;
        ringExhausted = false;
        ringBudget = budget;
        for (const arcLimit of input.crossed ? [4, 12, slots] : [2, 6, slots]) {
          for (let row = 0; row < ringRows && !solution && !ringExhausted; row++) {
            for (const [orderIndex, order] of (allowPermutations
              ? (input.allOutside && input.crossed) ||
                entries.every((entry) => entry.label.kind === 'length')
                ? [...permutations([...sorted])]
                : [[...sorted], [...sorted].reverse()]
              : input.allOutside && input.crossed
                ? [[...sorted], [...sorted].reverse()]
                : [[...sorted]]
            ).entries()) {
              if (orderIndex === 1) {
                ringBudget = budget;
                ringExhausted = false;
              }
              const first = search(row, order, null, arcLimit);
              if (Array.isArray(globalThis.HF_RING_DEBUG))
                globalThis.HF_RING_DEBUG.push({
                  event: 'search',
                  budget,
                  allowPermutations,
                  step,
                  arcLimit,
                  row,
                  orderIndex,
                  order: order.map((entry) => entry.label.key),
                  visits: first?.visits || null,
                  exhausted: ringExhausted,
                  remainingBudget: ringBudget,
                  first: first?.entries.map((entry) => ({
                    key: entry.entry.label.key,
                    slot: entry.slot,
                    row: entry.row,
                    length: entry.length,
                  })) || null,
                  candidates: order.map((entry) => ({
                    key: entry.label.key,
                    count: Array.from({ length: slots }, (_, slot) =>
                      candidate(entry, row, slot)
                    ).filter(Boolean).length,
                  })),
                });
              if (ringExhausted) break;
              if (
                !first ||
                ((!input.allOutside || !input.crossed) && !hasCyclicOrder(first.entries))
              )
                continue;
              solution = input.crossed
                ? search(
                    row,
                    first.entries.map((candidate) => ({
                      ...candidate.entry,
                      slot: candidate.slot,
                    })),
                    first
                  ) || first
                : first;
              break;
            }
          }
          if (ringExhausted && !solution) break;
          if (solution) {
            usedArcLimit = arcLimit;
            break;
          }
        }
        if (solution) break;
      }
    }
    if (Array.isArray(globalThis.HF_RING_DEBUG))
      globalThis.HF_RING_DEBUG.push({
        event: 'attempt',
        crossed: input.crossed,
        allOutside: input.allOutside,
        rescueStage,
        requiredInside,
        inside: inside.map((entry) => entry.label.key),
        outside: outside.map((entry) => entry.label.key),
        sorted: sorted.map((entry) => entry.label.key),
      });
    const centralRingImpossible =
      !input.allOutside &&
      entries.every((entry) =>
        featureFor(entry.label)
          .map(map)
          .every((q) => Math.hypot(q.x, q.y) < 1 + gap - leaderLimit - 1e-12)
      );
    const initiallyUnreachable =
      centralRingImpossible ||
      entries.every((original) => {
        const entry = { ...original, feature: featureFor(original.label) };
        for (let row = 0; row < ringRows; row++)
          for (let slot = 0; slot < slots; slot++)
            for (const fontScale of [1, 0.9, 0.8, 0.7])
              if (candidate(entry, row, slot, fontScale)) return false;
        return true;
      });
    if (!initiallyUnreachable) findRingSolution();
    if (!solution) {
      const unreachable = entries
        .filter((entry) => !entry.custom && !entry.label.position && !entry.label.allowOutside)
        .map((entry) => ({ ...entry, feature: featureFor(entry.label) }))
        .filter((entry) => {
          for (let row = 0; row < ringRows; row++)
            for (let slot = 0; slot < slots; slot++)
              for (const fontScale of [1, 0.9, 0.8, 0.7])
                if (candidate(entry, row, slot, fontScale)) return false;
          return true;
        })
        .map((entry) => entry.label.key);
      const expandedRequired = [...new Set([...(requiredInside || []), ...unreachable])];
      if (expandedRequired.length > (requiredInside?.length || 0))
        return orbitalPaperLayout(
          input,
          entries,
          metricsOf,
          candidatePool,
          denseInsideCandidates,
          rescueStage,
          expandedRequired,
          ringCache
        );
    }
    if (!solution && outside.length < entries.length && rescueStage < 3 && denseInsideCandidates) {
      const expanded = [...candidatePool],
        denseEntries = requiredInside
          ? entries.filter((entry) => requiredInside.includes(entry.label.key))
          : outside;
      let additions = 0;
      for (const entry of denseEntries) {
        const generated = denseInsideCandidates(entry, rescueStage);
        if (!generated.length) continue;
        let item = expanded.find((candidate) => candidate.original.key === entry.label.key);
        if (!item) {
          item = { original: entry.label, cache: new Map() };
          expanded.push(item);
        }
        // Earlier stages have already rejected their candidates. Do not rescan
        // that accumulated pool before trying this stage's new points.
        item.cache = new Map([['orbital-rescue', generated]]);
        additions += generated.length;
      }
      if (additions)
        return orbitalPaperLayout(
          input,
          entries,
          metricsOf,
          expanded,
          denseInsideCandidates,
          rescueStage + 1,
          requiredInside,
          ringCache
        );
    }
    if (!solution && requiredInside?.length) {
      const alreadyInside = new Set(
          inside
            .filter((entry) => requiredInside.includes(entry.label.key))
            .map((entry) => entry.label.key)
        ),
        exceptionKeys = [],
        occupied = inside.map((entry) => entry.box),
        compareRank = (a, b) => {
          for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
          return 0;
        };
      const originalOnlyExceptions = alreadyInside.size === 0 && outside.length === entries.length;
      for (const key of requiredInside) {
        if (alreadyInside.has(key)) continue;
        const original = entries.find((entry) => entry.label.key === key),
          item = candidatePool.find((candidate) => candidate.original.key === key),
          rescueOptions = rescueOptionMap.get(key) || [],
          pool = [original, ...rescueOptions.map((choice) => choice.candidate)];
        const originalCrowded =
          originalOnlyExceptions && occupied.some((box) => boxesCrowd(original.box, box));
        if (originalCrowded && item) pool.push(...[...item.cache.values()].flat());
        let best =
          originalOnlyExceptions && !originalCrowded && boxInsideDisk(original.box)
            ? { candidate: original, evidence: metricsOf(original.label, original.p), rank: [0] }
            : null;
        for (const candidate of originalOnlyExceptions && !originalCrowded ? [] : pool) {
          if (!candidate || !boxInsideDisk(candidate.box)) continue;
          const fontScale = candidate.label.fontScale ?? candidate.fontScale ?? 1;
          if (fontScale !== 1 || candidate.wrapped || candidate.stage > 2) continue;
          const crowded = occupied.some((box) => boxesCrowd(candidate.box, box));
          if (crowded && best && !best.rank[0]) continue;
          const owned = ownership(candidate.label, candidate.p),
            geometry = clearGeometry(candidate),
            evidence = metricsOf(candidate.label, candidate.p),
            rank = [
              Number(crowded),
              Number(!geometry),
              Number(!owned.near || !owned.clear),
              evidence?.crossingCount ?? 100,
              Number(!!evidence?.ambiguous),
              owned.other ? owned.own / owned.other : 0,
              candidate.label.targetDistance
                ? candidate.label.targetDistance(candidate.p)
                : Math.hypot(
                    candidate.p.x -
                      (candidate.label.kind === 'angle'
                        ? candidate.label.at.x
                        : samplePath(featureFor(candidate.label), 0.5).point.x),
                    candidate.p.y -
                      (candidate.label.kind === 'angle'
                        ? candidate.label.at.y
                        : samplePath(featureFor(candidate.label), 0.5).point.y)
                  ),
            ];
          if (!best || compareRank(rank, best.rank) < 0)
            best = { candidate, owned, evidence, rank };
        }
        if (original && (!best || best.rank?.[0])) {
          const label = original.label.resize
              ? { ...original.label, ...original.label.resize(1, false) }
              : original.label,
            target = original.p;
          let nearest = Infinity;
          for (let x = -0.99; x <= 0.9900001; x += 0.02)
            for (let y = -0.99; y <= 0.9900001; y += 0.02) {
              const p = { x, y },
                box = labelBox(p, label.width, label.height);
              box.modelBoxes = (input.charts || []).map((chart) => ({
                key: chart.key,
                box: labelBox(chart.map(p), label.width, label.height),
              }));
              const actual = chartBox(box),
                corners = [
                  [actual.x0, actual.y0],
                  [actual.x0, actual.y1],
                  [actual.x1, actual.y0],
                  [actual.x1, actual.y1],
                ];
              if (
                corners.some(([qx, qy]) => Math.hypot(qx, qy) > 0.999) ||
                occupied.some((other) => boxesCrowd(box, other))
              )
                continue;
              const distance = label.targetDistance
                ? label.targetDistance(p)
                : Math.hypot(x - target.x, y - target.y);
              if (distance < nearest) {
                nearest = distance;
                best = {
                  candidate: {
                    ...original,
                    label,
                    p,
                    box,
                    stage: 1,
                    fontScale: 1,
                    wrapped: false,
                  },
                  evidence: metricsOf(label, p),
                  rank: [0],
                };
              }
            }
        }
        if (!best && original) {
          const label = original.label.resize
              ? { ...original.label, ...original.label.resize(1, false) }
              : original.label,
            box = labelBox(original.p, label.width, label.height);
          box.modelBoxes = (input.charts || []).map((chart) => ({
            key: chart.key,
            box: labelBox(chart.map(original.p), label.width, label.height),
          }));
          best = {
            candidate: {
              ...original,
              label,
              p: original.p,
              box,
              stage: 1,
              fontScale: 1,
              wrapped: false,
            },
            evidence: metricsOf(label, original.p),
          };
        }
        if (!best) break;
        const { candidate, evidence } = best;
        for (let i = inside.length - 1; i >= 0; i--)
          if (inside[i].label.key === key) inside.splice(i, 1);
        occupied.splice(0, occupied.length, ...inside.map((entry) => entry.box));
        occupied.push(candidate.box);
        inside.push({
          ...candidate,
          stage: candidate.stage || 1,
          fontScale: 1,
          wrapped: false,
          value: 1,
          ambiguous: false,
          screenEvidence: evidence,
          pinned: false,
          leader: null,
          orbital: false,
          exception: 'full-size-inside',
        });
        exceptionKeys.push(key);
      }
      if (exceptionKeys.length + alreadyInside.size === requiredInside.length) {
        for (let i = outside.length - 1; i >= 0; i--)
          if (requiredInside.includes(outside[i].label.key)) outside.splice(i, 1);
        ordinary.splice(
          0,
          ordinary.length,
          ...inside.map((entry) => ({
            key: entry.label.key,
            box: expandBox(entry.box.modelBoxes?.[0]?.box || entry.box),
          }))
        );
        sorted.splice(
          0,
          sorted.length,
          ...sorted.filter((entry) => !requiredInside.includes(entry.label.key))
        );
        findRingSolution(input.allOutside ? 2000000 : 5000, true);
        if (solution)
          for (const exceptional of inside.filter((entry) => entry.exception)) {
            const collisions = solution.entries.filter(
              (ring) => boxSegmentDistance(chartBox(exceptional.box), ...ring.mappedLeader) < 1e-8
            );
            if (!collisions.length) continue;
            const item = candidatePool.find(
                (candidate) => candidate.original.key === exceptional.label.key
              ),
              occupied = inside.filter((entry) => entry !== exceptional).map((entry) => entry.box);
            let repaired = null;
            for (const candidate of item ? [...item.cache.values()].flat() : []) {
              if (
                candidate.stage > 2 ||
                !boxInsideDisk(candidate.box) ||
                candidate.wrapped ||
                (candidate.label.fontScale ?? candidate.fontScale ?? 1) !== 1 ||
                occupied.some((box) => boxesCrowd(candidate.box, box)) ||
                solution.entries.some(
                  (ring) => boxSegmentDistance(chartBox(candidate.box), ...ring.mappedLeader) < 1e-8
                )
              )
                continue;
              const evidence = metricsOf(candidate.label, candidate.p),
                owned = ownership(candidate.label, candidate.p),
                rank = [
                  evidence?.crossingCount ?? 100,
                  Number(!clearGeometry(candidate)),
                  Number(!owned.near || !owned.clear),
                  candidate.label.targetDistance?.(candidate.p) ?? 0,
                ];
              if (!repaired || compareRank(rank, repaired.rank) < 0)
                repaired = { candidate, evidence, rank };
            }
            if (repaired)
              Object.assign(exceptional, repaired.candidate, {
                exception: 'full-size-inside',
                orbital: false,
                leader: null,
                screenEvidence: repaired.evidence,
              });
          }
        if (outside.length === 0 || solution)
          return {
            inside,
            outside: solution ? solution.entries.map((entry) => entry.entry) : [],
            rows: solution ? Math.max(...solution.entries.map((entry) => entry.row)) + 1 : 0,
            leaderLength: solution?.cost || 0,
            visits: solution?.visits || 0,
            arcLimit: usedArcLimit,
            exceptions: exceptionKeys,
          };
      }
    }
    if (!solution) {
      const allRequired = entries
        .filter((entry) => !entry.custom && !entry.label.position && !entry.label.allowOutside)
        .map((entry) => entry.label.key);
      if (allRequired.some((key) => !requiredInside?.includes(key)))
        return orbitalPaperLayout(
          input,
          entries,
          metricsOf,
          candidatePool,
          denseInsideCandidates,
          3,
          allRequired,
          ringCache
        );
      const diagnostic = sorted.map((entry) => {
        const counts = [0, 0];
        let minimum = Infinity;
        for (let row = 0; row < ringRows; row++)
          for (let slot = 0; slot < slots; slot++) {
            const result = candidate(entry, row, slot);
            if (result) {
              counts[row]++;
              minimum = Math.min(minimum, result.length);
            }
          }
        return { key: entry.label.key, counts, minimum };
      });
      throw Error(
        'No orbital label layout clears the finite sides, label boxes and leaders: ' +
          JSON.stringify({ outside: diagnostic, inside: rescueDiagnostic, rescueVisits })
      );
    }
    return {
      inside,
      outside: solution.entries.map((entry) => entry.entry),
      rows: Math.max(...solution.entries.map((entry) => entry.row)) + 1,
      leaderLength: solution.cost,
      visits: solution.visits,
      arcLimit: usedArcLimit,
    };
  }
  function placeLabelsLegacy(input) {
    const boundary = input.boundary || [],
      segments = [];
    for (const path of boundary)
      for (let i = 0; i + 1 < path.length; i++) segments.push([path[i], path[i + 1]]);
    const crossings = (input.crossings || []).map((q) => ({ x: q.x, y: q.y }));
    for (let i = 0; i < boundary.length; i++)
      for (let j = i + 1; j < boundary.length; j++)
        for (let a = 0; a + 1 < boundary[i].length; a++)
          for (let b = 0; b + 1 < boundary[j].length; b++) {
            const q = segmentIntersection(
              boundary[i][a],
              boundary[i][a + 1],
              boundary[j][b],
              boundary[j][b + 1]
            );
            if (q && !crossings.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6))
              crossings.push(q);
          }
    const vertices = (input.vertices || []).concat(crossings),
      centre =
        input.centre ||
        (() => {
          const all = boundary.flat();
          return all.length
            ? all.reduce((s, q) => ({ x: s.x + q.x / all.length, y: s.y + q.y / all.length }), {
                x: 0,
                y: 0,
              })
            : { x: 0, y: 0 };
        })(),
      labels = (input.labels || []).filter(
        (l) =>
          l.visible !== false &&
          Number.isFinite(l.width) &&
          Number.isFinite(l.height) &&
          (l.kind === 'angle' ? l.at : l.path?.length)
      ),
      order = labels
        .slice()
        .sort((a, b) => (a.kind === 'angle' ? 0 : 1) - (b.kind === 'angle' ? 0 : 1)),
      positions = {},
      boxes = {},
      placed = [],
      evaluate = (label, p, prior, outside) => {
        const box = labelBox(p, label.width, label.height);
        if (
          input.clipToBoundary &&
          !label.allowOutside &&
          [
            [box.x0, box.y0],
            [box.x0, box.y1],
            [box.x1, box.y0],
            [box.x1, box.y1],
          ].some(([x, y]) => Math.hypot(x, y) > 1 - 1e-10)
        )
          return { p, box, outside, value: -1e9 };
        let score = Infinity,
          fatal = 0;
        for (const q of vertices)
          if (
            q.x >= box.x0 - 1e-10 &&
            q.x <= box.x1 + 1e-10 &&
            q.y >= box.y0 - 1e-10 &&
            q.y <= box.y1 + 1e-10
          )
            fatal += 1e8;
        for (const [a, b] of segments) {
          const d = boxSegmentDistance(box, a, b);
          score = Math.min(score, d);
          if (d < (label.gap || 0)) fatal += 1e5 * (1 + (label.gap || 0) - d);
        }
        for (const other of prior) {
          if (boxesOverlap(box, other)) fatal += 1e8;
          score = Math.min(score, boxDistance(box, other));
        }
        if (!Number.isFinite(score)) score = 1;
        // Beyond a small painted-box margin, farther is not better: preserve the requested
        // nearby arc/normal placement instead of drifting to infinitely distant clear space.
        const clearance = Math.min(score, Math.max(label.width, label.height) * 0.25);
        return { p, box, outside, value: clearance - fatal + (outside ? 1e-7 : 0) };
      };
    for (const label of order) {
      if (label.position) {
        const chosen = {
          p: label.position,
          box: labelBox(label.position, label.width, label.height),
          custom: true,
        };
        positions[label.key] = chosen.p;
        boxes[label.key] = chosen.box;
        placed.push({ label, ...chosen });
        continue;
      }
      let base = null,
        sharp = false,
        delta = 0,
        a0 = 0,
        required = 0,
        normal = null,
        basePoint = null,
        outsideSign = 1;
      if (label.kind === 'angle') {
        const u = unit(label.tangents[0].x, label.tangents[0].y),
          v = unit(label.tangents[1].x, label.tangents[1].y);
        a0 = Math.atan2(u.y, u.x);
        delta = Math.atan2(
          Math.sin(Math.atan2(v.y, v.x) - a0),
          Math.cos(Math.atan2(v.y, v.x) - a0)
        );
        const theta = Math.abs(delta),
          r = label.arcRadius ?? input.arcRadius ?? 0.1;
        required = label.width / (2 * Math.max(1e-8, Math.sin(theta / 2)));
        const distance = Math.max(r + label.height, required);
        sharp = distance > 1.5 * (r + label.height);
        label.sharp = sharp;
        const mid = a0 + delta / 2 + (sharp ? Math.PI : 0);
        normal = { x: Math.cos(mid), y: Math.sin(mid) };
        base = {
          x: label.at.x + normal.x * (sharp ? r + label.height : distance),
          y: label.at.y + normal.y * (sharp ? r + label.height : distance),
        };
      } else {
        const sampled = samplePath(label.path, 0.5);
        basePoint = sampled.point;
        const tangent = sampled.tangent;
        normal = { x: -tangent.y, y: tangent.x };
        outsideSign =
          normal.x * (basePoint.x - centre.x) + normal.y * (basePoint.y - centre.y) < 0 ? -1 : 1;
        const offset =
          label.height + 0.35 * Math.max(0, label.width - label.height) * Math.abs(normal.x);
        base = {
          x: basePoint.x + normal.x * outsideSign * offset,
          y: basePoint.y + normal.y * outsideSign * offset,
        };
      }
      const initial = evaluate(
          label,
          base,
          placed.map((x) => x.box),
          true
        ),
        crowded =
          input.crossed ||
          initial.value < Math.min(Math.max(label.width, label.height) * 0.2, label.gap || 0);
      let chosen = initial;
      if (crowded) {
        const ts = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74],
          factors = [1, 1.3, 1.75, 2.4, 3.2, 4.25, 5.5, 7, 9, 12, 16];
        search: for (const factor of factors) {
          let safe = null;
          for (const t of ts) {
            const candidates = [];
            if (label.kind === 'angle') {
              const angle = sharp ? a0 + delta / 2 + Math.PI : a0 + delta * t,
                r = label.arcRadius ?? input.arcRadius ?? 0.1,
                distance = sharp
                  ? (r + label.height) * factor
                  : Math.max(r + label.height * factor, required);
              candidates.push({
                p: {
                  x: label.at.x + Math.cos(angle) * distance,
                  y: label.at.y + Math.sin(angle) * distance,
                },
                outside: true,
              });
            } else {
              const sampled = samplePath(label.path, t),
                n = { x: -sampled.tangent.y, y: sampled.tangent.x },
                offset =
                  (label.height + 0.35 * Math.max(0, label.width - label.height) * Math.abs(n.x)) *
                  factor;
              for (const sign of [outsideSign, -outsideSign])
                candidates.push({
                  p: {
                    x: sampled.point.x + n.x * sign * offset,
                    y: sampled.point.y + n.y * sign * offset,
                  },
                  outside: sign === outsideSign,
                });
            }
            for (const c of candidates) {
              const radius = Math.hypot(c.p.x, c.p.y),
                p =
                  input.clipToBoundary && !label.allowOutside && radius > 1
                    ? { x: (c.p.x / radius) * (1 - 1e-8), y: (c.p.y / radius) * (1 - 1e-8) }
                    : c.p,
                next = evaluate(
                  label,
                  p,
                  placed.map((x) => x.box),
                  c.outside
                );
              if (
                next.value > chosen.value + 1e-12 ||
                (Math.abs(next.value - chosen.value) < 1e-12 && Math.abs(t - 0.5) < 1e-12)
              )
                chosen = next;
              if (
                next.value >= Math.max(label.width, label.height) * 0.25 &&
                (!safe || next.value > safe.value)
              )
                safe = next;
            }
          }
          if (safe) {
            chosen = safe;
            break search;
          }
        }
      }
      if (input.clipToBoundary && label.kind !== 'angle' && chosen.value < 0) {
        // A normal offset can be squeezed between an ideal vertex and the other labels. As a last
        // resort search the whole disk, still requiring the same box clearance and non-overlap.
        // Prefer the feasible point nearest this side, leaving distant space for subsequent labels.
        const occupied = placed.map((x) => x.box);
        let nearest = null,
          nearestDistance = Infinity;
        for (let ring = 0; ring <= 49; ring++) {
          const radius = ring / 50,
            count = radius ? Math.ceil(72 * radius) : 1;
          for (let j = 0; j < count; j++) {
            const angle = (2 * Math.PI * j) / count,
              p = { x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
              next = evaluate(label, p, occupied, false),
              distance = Math.hypot(p.x - base.x, p.y - base.y);
            if (next.value >= 0 && distance < nearestDistance) {
              nearest = next;
              nearestDistance = distance;
            }
          }
        }
        if (nearest) chosen = nearest;
      }
      positions[label.key] = chosen.p;
      boxes[label.key] = chosen.box;
      placed.push({ label, ...chosen });
    }
    if (input.clipToBoundary && placed.some((entry) => !entry.custom && entry.value < 0)) {
      // Greedy normal placement can paint itself into a corner. Recover with a finite constraint
      // search: every candidate already clears the drawn geometry, then backtrack on box overlap.
      const fixed = placed.filter((entry) => entry.custom),
        fixedBoxes = fixed.map((entry) => entry.box),
        candidateSets = order
          .filter((label) => !label.position)
          .map((label) => {
            const seed = positions[label.key],
              candidates = [],
              append = (p, outside = false) => {
                const radius = Math.hypot(p.x, p.y);
                if (radius > 1 && !label.allowOutside) {
                  p = { x: (p.x / radius) * (1 - 1e-8), y: (p.y / radius) * (1 - 1e-8) };
                }
                if (candidates.some((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < 1e-7)) return;
                const next = evaluate(label, p, fixedBoxes, outside);
                if (next.value >= 0) candidates.push(next);
              };
            if (label.kind === 'angle') {
              const u = unit(label.tangents[0].x, label.tangents[0].y),
                v = unit(label.tangents[1].x, label.tangents[1].y),
                a0 = Math.atan2(u.y, u.x),
                delta = Math.atan2(
                  Math.sin(Math.atan2(v.y, v.x) - a0),
                  Math.cos(Math.atan2(v.y, v.x) - a0)
                ),
                r = label.arcRadius ?? input.arcRadius ?? 0.1,
                required = label.width / (2 * Math.max(1e-8, Math.sin(Math.abs(delta) / 2)));
              for (let j = 0; j <= 20; j++) {
                if (label.sharp && j !== 10) continue;
                const angle = label.sharp ? a0 + delta / 2 + Math.PI : a0 + (delta * j) / 20;
                const coarseFactors = [
                    0.5, 0.75, 1, 1.3, 1.75, 2.4, 3.2, 4.25, 5.5, 7, 9, 12, 16, 24,
                  ],
                  factors = [];
                for (const [index, factor] of coarseFactors.entries()) {
                  // A wide rung can jump from a carrier collision to beyond the disk.
                  // Retain every original candidate and interpolate the narrow annulus.
                  if (index && input.clipToBoundary)
                    for (let part = 1; part < 4; part++)
                      factors.push(
                        coarseFactors[index - 1] + ((factor - coarseFactors[index - 1]) * part) / 4
                      );
                  factors.push(factor);
                }
                for (const factor of factors) {
                  const distance = label.sharp
                    ? (r + label.height) * factor
                    : Math.max(r + label.height * factor, required);
                  append(
                    {
                      x: label.at.x + Math.cos(angle) * distance,
                      y: label.at.y + Math.sin(angle) * distance,
                    },
                    true
                  );
                }
              }
            } else {
              for (let ring = 0; ring <= 40; ring++) {
                const radius = Math.min(1 - 1e-6, ring / 40),
                  count = radius ? Math.ceil(96 * radius) : 1;
                for (let j = 0; j < count; j++) {
                  const angle = (2 * Math.PI * j) / count;
                  append({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
                }
              }
            }
            if (seed) append(seed, true);
            const feature = label.kind === 'angle' ? label.at : samplePath(label.path, 0.5).point;
            candidates.sort(
              (a, b) =>
                Math.hypot(a.p.x - feature.x, a.p.y - feature.y) -
                  Math.hypot(b.p.x - feature.x, b.p.y - feature.y) || b.value - a.value
            );
            return { label, candidates };
          });
      const selected = new Map(),
        selectedBoxes = [];
      let visits = 0;
      const search = (remaining) => {
        if (!remaining.length) return true;
        if (++visits > 100000) return false;
        const options = remaining
          .map((item) => ({
            ...item,
            available: item.candidates.filter(
              (candidate) => !selectedBoxes.some((box) => boxesOverlap(candidate.box, box))
            ),
          }))
          .sort((a, b) => a.available.length - b.available.length);
        if (!options[0].available.length) return false;
        const { label, available } = options[0],
          rest = remaining.filter((item) => item.label !== label);
        for (const candidate of available) {
          selected.set(label.key, candidate);
          selectedBoxes.push(candidate.box);
          if (search(rest)) return true;
          selectedBoxes.pop();
          selected.delete(label.key);
        }
        return false;
      };
      const recovered = search(candidateSets);
      if (recovered) {
        for (const key of Object.keys(positions)) delete positions[key];
        for (const key of Object.keys(boxes)) delete boxes[key];
        placed.length = 0;
        for (const entry of fixed) {
          positions[entry.label.key] = entry.p;
          boxes[entry.label.key] = entry.box;
          placed.push(entry);
        }
        for (const { label } of candidateSets) {
          const entry = { label, ...selected.get(label.key) };
          positions[label.key] = entry.p;
          boxes[label.key] = entry.box;
          placed.push(entry);
        }
      }
    }
    return { positions, boxes, placed, vertices, crossings, boundary };
  }
  function placeLabels(input) {
    if (input.bounded === false) return placeLabelsLegacy(input);
    const boundary = input.boundary || [],
      softBoundary = input.softBoundary || [],
      indexedPaths = indexSampledPaths(boundary),
      indexedSoftPaths = indexSampledPaths(softBoundary),
      segments = indexedPaths.segments,
      tracks = indexedPaths.tracks,
      softTracks = indexedSoftPaths.tracks,
      stageOneRejections = { containment: 0, reach: 0, label: 0, vertex: 0, path: 0 };
    const crossings = (input.crossings || []).map((q) => ({ x: q.x, y: q.y }));
    for (let i = 0; !input.skipPathCrossings && i < boundary.length; i++)
      for (let j = i + 1; j < boundary.length; j++)
        for (let a = 0; a + 1 < boundary[i].length; a++)
          for (let b = 0; b + 1 < boundary[j].length; b++) {
            const q = segmentIntersection(
              boundary[i][a],
              boundary[i][a + 1],
              boundary[j][b],
              boundary[j][b + 1]
            );
            if (q && !crossings.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6))
              crossings.push(q);
          }
    const targetDistances = new Map(),
      reachValues = new Map(),
      vertices = (input.vertices || []).concat(crossings);
    const charts = (input.charts || []).map((chart, index) => {
      const map = chart.map,
        indexedPaths = indexSampledPaths(boundary.map((path) => path.map(map))),
        segments = indexedPaths.segments,
        tracks = indexedPaths.tracks,
        softTracks = indexSampledPaths(softBoundary.map((path) => path.map(map))).tracks;
      return {
        key: chart.key ?? index,
        map,
        segments,
        tracks,
        softTracks,
        vertices: vertices.map(map),
      };
    });
    const domains =
      charts.length > 0
        ? charts
        : [{ key: 'disk', map: (z) => z, segments, tracks, softTracks, vertices }];
    const modelBoxes = (label, p, mapped) =>
      charts.map((chart, index) => ({
        key: chart.key,
        box: labelBox(
          index === domains.length - 1 ? mapped : chart.map(p),
          label.width,
          label.height
        ),
      }));
    const screenTargets = (input.screenTargets || []).map((target) => ({
        ...target,
        track: target.path?.length > 1 ? indexSampledPaths([target.path]).tracks[0] : null,
      })),
      screenCarriers = indexSampledPaths(input.screenCarriers || []).tracks,
      screenMetricCache = new WeakMap(),
      screenMetrics = (label, p) => {
        const target = screenTargets.find((candidate) => candidate.key === label.targetKey);
        if (!target || !input.screenBox || label.allowOutside || label.position) return null;
        let cached = screenMetricCache.get(label);
        if (!cached) {
          cached = new Map();
          screenMetricCache.set(label, cached);
        }
        // Paper font-scale variants share centres but not boxes. Include their
        // dimensions without changing the established screen-cache behaviour.
        const cacheKey = `${p.x},${p.y}${input.orbitalBoundary ? `/${label.width},${label.height}` : ''}`;
        if (cached.has(cacheKey)) return cached.get(cacheKey);
        const box = input.screenBox(p, label),
          corners = [
            { x: box.x0, y: box.y0 },
            { x: box.x1, y: box.y0 },
            { x: box.x1, y: box.y1 },
            { x: box.x0, y: box.y1 },
          ],
          toTrack = (track, bestSoFar = Infinity) => {
            if (!track) return bestSoFar;
            // A track farther than the best competitor cannot change the minimum.
            // This bound skips arithmetic only; it never rejects a label candidate.
            const outsideX = Math.max(track.x0 - box.x1, box.x0 - track.x1, 0),
              outsideY = Math.max(track.y0 - box.y1, box.y0 - track.y1, 0);
            if (Math.hypot(outsideX, outsideY) >= bestSoFar) return bestSoFar;
            let best = bestSoFar;
            for (const group of track.groups) {
              if (best < Infinity) {
                const x = Math.max(group.x0 - box.x1, box.x0 - group.x1, 0),
                  y = Math.max(group.y0 - box.y1, box.y0 - group.y1, 0);
                if (x * x + y * y >= best * best) continue;
              }
              for (const segment of group.segments) {
                if (best < Infinity) {
                  const x = Math.max(segment.x0 - box.x1, box.x0 - segment.x1, 0),
                    y = Math.max(segment.y0 - box.y1, box.y0 - segment.y1, 0);
                  if (x * x + y * y >= best * best) continue;
                }
                best = Math.min(best, boxSegmentDistance(box, segment.a, segment.b, corners));
              }
            }
            return best;
          },
          toVertex = (at) =>
            at ? boxDistance(box, { x0: at.x, x1: at.x, y0: at.y, y1: at.y }) : Infinity;
        let own =
            target.kind === 'angle'
              ? Math.min(toTrack(target.track, toVertex(target.at)), toVertex(target.at))
              : toTrack(target.track),
          other = Infinity,
          otherKey = null,
          crossingCount = 0,
          nearestEdge = Infinity;
        for (const candidate of screenTargets) {
          if (candidate.key === target.key || candidate.kind !== target.kind) continue;
          const distance =
            target.kind === 'angle'
              ? Math.min(toTrack(candidate.track, other), toVertex(candidate.at))
              : toTrack(candidate.track, other);
          if (distance < other) {
            other = distance;
            otherKey = candidate.key;
          }
        }
        for (const track of screenCarriers) {
          if (track.x1 < box.x0 || track.x0 > box.x1 || track.y1 < box.y0 || track.y0 > box.y1)
            continue;
          let trackDepth = Infinity;
          for (const group of track.groups) {
            if (group.x1 < box.x0 || group.x0 > box.x1 || group.y1 < box.y0 || group.y0 > box.y1)
              continue;
            for (const segment of group.segments) {
              const depth = boxSegmentPenetration(box, segment.a, segment.b, corners);
              if (depth !== null) trackDepth = Math.min(trackDepth, depth);
            }
          }
          if (trackDepth !== Infinity) {
            crossingCount++;
            nearestEdge = Math.min(nearestEdge, trackDepth);
          }
        }
        const metrics = {
          own,
          other,
          otherKey,
          crossingCount,
          nearestEdge,
          ambiguous: own > other + 1e-6,
        };
        cached.set(cacheKey, metrics);
        return metrics;
      },
      centre =
        input.centre ||
        (() => {
          const all = boundary.flat();
          return all.length
            ? all.reduce((s, q) => ({ x: s.x + q.x / all.length, y: s.y + q.y / all.length }), {
                x: 0,
                y: 0,
              })
            : { x: 0, y: 0 };
        })();
    const labels = (input.labels || []).filter(
      (l) =>
        l.visible !== false &&
        Number.isFinite(l.width) &&
        Number.isFinite(l.height) &&
        (l.kind === 'angle' ? l.at : l.path?.length)
    );
    const order = labels
      .slice()
      .sort((a, b) => (a.kind === 'angle' ? 0 : 1) - (b.kind === 'angle' ? 0 : 1));
    const positions = {};
    const boxes = {};
    const placed = [];
    let scoreReview = false;
    const betterCandidate = (a, b) =>
      a.stage - b.stage ||
      targetDistance(a.label, a.p) - targetDistance(b.label, b.p) ||
      b.value - a.value;
    const evaluate = (label, p, prior, outside, stage = 1, relaxReach = false) => {
      const box = labelBox(p, label.width, label.height),
        deny = (result, reason, obstacle = null) => {
          if (stage === 1 && stageOneRejections[reason] !== undefined) stageOneRejections[reason]++;
          return reason ? { ...result, reason, obstacle } : result;
        };
      if (
        (!charts.length || input.stageOneGrid) &&
        input.clipToBoundary &&
        !label.allowOutside &&
        boxOutsideUnitCircle(box)
      )
        return deny({ p, box, outside, stage, value: -1e9 }, 'containment');
      if (!relaxReach && label.withinReach && !label.allowOutside) {
        const key = `${label.key}:${p.x},${p.y}`;
        if (!reachValues.has(key)) reachValues.set(key, label.withinReach(p));
        if (!reachValues.get(key)) return deny({ p, box, outside, stage, value: -2e9 }, 'reach');
      }
      for (const other of prior)
        if (boxesOverlapInModels(box, other))
          return deny({ p, box, outside, stage, value: -1e8 }, 'label');
      let score = Infinity,
        softContacts = 0,
        mapped;
      for (const domain of domains) {
        mapped = domain.map(p);
        const domainBox = labelBox(mapped, label.width, label.height);
        if (input.clipToBoundary && !label.allowOutside && boxOutsideUnitCircle(domainBox))
          return deny({ p, box, outside, stage, value: -1e9 }, 'containment');
        for (const q of domain.vertices)
          if (
            q.x >= domainBox.x0 - 1e-10 &&
            q.x <= domainBox.x1 + 1e-10 &&
            q.y >= domainBox.y0 - 1e-10 &&
            q.y <= domainBox.y1 + 1e-10
          )
            return deny({ p, box, outside, stage, value: -1e8 }, 'vertex');
        const ordinaryGap = input.orbitalBoundary
            ? Math.max(
                label.gap || 0,
                input.stageOneGrid ? Math.max(1e-7, (input.pathGapPx || 0) / state.view.scale) : 0
              )
            : input.stageOneGrid
              ? Math.max(1e-7, (input.pathGapPx || 0) / state.view.scale)
              : label.gap || 0,
          gap = stage === 4 ? 1e-10 : ordinaryGap;
        for (const [trackIndex, track] of domain.tracks.entries()) {
          if (
            track.x1 < domainBox.x0 - gap ||
            track.x0 > domainBox.x1 + gap ||
            track.y1 < domainBox.y0 - gap ||
            track.y0 > domainBox.y1 + gap
          )
            continue;
          for (const segment of track.segments) {
            if (
              segment.x1 < domainBox.x0 - gap ||
              segment.x0 > domainBox.x1 + gap ||
              segment.y1 < domainBox.y0 - gap ||
              segment.y0 > domainBox.y1 + gap
            )
              continue;
            const d = boxSegmentDistance(domainBox, segment.a, segment.b);
            if (d < gap)
              return deny(
                { p, box, outside, stage, value: -1e5 * (1 + gap - d) },
                'path',
                trackIndex
              );
            score = Math.min(score, d);
          }
        }
        // Carrier extensions are soft obstacles. A cheap whole-path proximity bias
        // prefers other slots, while the sampled finite figure stays exact above.
        for (const track of domain.softTracks) {
          if (
            track.x1 < domainBox.x0 ||
            track.x0 > domainBox.x1 ||
            track.y1 < domainBox.y0 ||
            track.y0 > domainBox.y1
          )
            continue;
          softContacts++;
        }
      }
      for (const other of prior) score = Math.min(score, boxDistance(box, other));
      if (!Number.isFinite(score)) score = 1;
      // Beyond a small painted-box margin, farther is not better: preserve the requested
      // nearby arc/normal placement instead of drifting to infinitely distant clear space.
      const clearance = Math.min(score, Math.max(label.width, label.height) * 0.25);
      box.modelBoxes = modelBoxes(label, p, mapped);
      return {
        p,
        box,
        outside,
        stage,
        softContacts,
        ambiguous: false,
        screenEvidence: null,
        value:
          clearance -
          Math.min(clearance / 2, softContacts * label.gap * 0.05) +
          (outside ? 1e-7 : 0),
      };
    };
    const variant = (label, stage, fontScale = null, wrapped = null) => {
      if (label.allowOutside) return { ...label, stage: 1, fontScale: 1, wrapped: false };
      const options = [
          [1, 1, false],
          [2, 0.9, false],
          [2, 0.8, false],
          [3, 1, true],
        ][Math.min(stage, 3) - 1],
        resized = label.resize ? label.resize(fontScale ?? options[1], wrapped ?? options[2]) : {};
      return {
        ...label,
        ...resized,
        stage,
        fontScale: resized.fontScale ?? 1,
        wrapped: resized.wrapped ?? false,
      };
    };
    const targetDistance = (label, p) => {
      const key = `${label.key}:${p.x},${p.y}`;
      if (targetDistances.has(key)) return targetDistances.get(key);
      const value = label.targetDistance
        ? label.targetDistance(p)
        : Math.hypot(
            p.x - (label.kind === 'angle' ? label.at : samplePath(label.path, 0.5).point).x,
            p.y - (label.kind === 'angle' ? label.at : samplePath(label.path, 0.5).point).y
          );
      targetDistances.set(key, value);
      return value;
    };
    const localCandidates = (original, label) => {
      const candidates = [],
        append = (p, outside = false, initial = false) => {
          const radius = Math.hypot(p.x, p.y);
          if (input.clipToBoundary && !label.allowOutside && radius > 1)
            p = { x: (p.x / radius) * (1 - 1e-8), y: (p.y / radius) * (1 - 1e-8) };
          if (candidates.some((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < 1e-7)) return;
          const next = evaluate(label, p, [], outside, label.stage);
          if (next.value >= 0)
            candidates.push({
              ...next,
              label,
              fontScale: label.fontScale,
              wrapped: label.wrapped,
              relocated: label.stage === 1 && !initial,
            });
        };
      let base = null,
        sharp = false,
        delta = 0,
        a0 = 0,
        required = 0,
        basePoint = null,
        outsideSign = 1;
      if (label.kind === 'angle') {
        const u = unit(label.tangents[0].x, label.tangents[0].y),
          v = unit(label.tangents[1].x, label.tangents[1].y);
        a0 = Math.atan2(u.y, u.x);
        delta = Math.atan2(
          Math.sin(Math.atan2(v.y, v.x) - a0),
          Math.cos(Math.atan2(v.y, v.x) - a0)
        );
        const theta = Math.abs(delta),
          r = label.arcRadius ?? input.arcRadius ?? 0.1;
        required = label.width / (2 * Math.max(1e-8, Math.sin(theta / 2)));
        const distance = Math.max(r + label.height, required);
        sharp = distance > 1.5 * (r + label.height);
        label.sharp = sharp;
        const mid = a0 + delta / 2 + (sharp ? Math.PI : 0);
        base = {
          x: label.at.x + Math.cos(mid) * (sharp ? r + label.height : distance),
          y: label.at.y + Math.sin(mid) * (sharp ? r + label.height : distance),
        };
      } else {
        const sampled = samplePath(label.path, 0.5);
        basePoint = sampled.point;
        const tangent = sampled.tangent,
          normal = { x: -tangent.y, y: tangent.x };
        outsideSign =
          normal.x * (basePoint.x - centre.x) + normal.y * (basePoint.y - centre.y) < 0 ? -1 : 1;
        const offset =
          (Math.abs(normal.x) * label.width + Math.abs(normal.y) * label.height) / 2 +
          (label.gap || 0) +
          0.004;
        base = {
          x: basePoint.x + normal.x * outsideSign * offset,
          y: basePoint.y + normal.y * outsideSign * offset,
        };
      }
      append(base, true, true);
      if (label.kind !== 'angle' && input.stageOneGrid) {
        const radial = unit(basePoint.x - centre.x, basePoint.y - centre.y);
        for (const distance of [0.025, 0.05, 0.075, 0.1, 0.15, 0.22, 0.32, 0.45])
          for (const sign of [1, -1])
            append(
              {
                x: basePoint.x + radial.x * sign * distance,
                y: basePoint.y + radial.y * sign * distance,
              },
              sign > 0
            );
      }
      if (label.kind === 'angle' && input.stageOneGrid) {
        const r = label.arcRadius ?? input.arcRadius ?? 0.1,
          mid = a0 + delta / 2;
        // A horizontal text box need not fit inside a narrow angular wedge. Search
        // both sides of the arc, including the exterior of the vertex and the
        // carrier extensions, while keeping every finite drawn path forbidden.
        for (let k = 0; k < 24; k++)
          for (const distance of [r + label.height, r + 0.025, 0.1, 0.18, 0.28, 0.42, 0.62]) {
            const angle = mid + Math.PI / 2 + (k * Math.PI) / 12;
            append({
              x: label.at.x + Math.cos(angle) * distance,
              y: label.at.y + Math.sin(angle) * distance,
            });
          }
      }
      const ts = [0.5, 0.44, 0.56, 0.36, 0.64, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9, 0.02, 0.98],
        factors = [
          1, 1.04, 1.08, 1.12, 1.18, 1.25, 1.35, 1.5, 1.75, 2.1, 2.6, 3.2, 4.25, 5.5, 7, 9, 12, 16,
        ];
      for (const factor of factors)
        for (const t of ts) {
          if (label.kind === 'angle') {
            const angle = sharp ? a0 + delta / 2 + Math.PI : a0 + delta * t,
              r = label.arcRadius ?? input.arcRadius ?? 0.1,
              distance = sharp
                ? (r + label.height) * factor
                : Math.max(r + label.height * factor, required);
            append(
              {
                x: label.at.x + Math.cos(angle) * distance,
                y: label.at.y + Math.sin(angle) * distance,
              },
              true
            );
          } else {
            const sampled = samplePath(label.path, t),
              n = { x: -sampled.tangent.y, y: sampled.tangent.x },
              offset =
                ((Math.abs(n.x) * label.width + Math.abs(n.y) * label.height) / 2 +
                  (label.gap || 0) +
                  0.004) *
                factor;
            for (const sign of [outsideSign, -outsideSign])
              append(
                {
                  x: sampled.point.x + n.x * sign * offset,
                  y: sampled.point.y + n.y * sign * offset,
                },
                sign === outsideSign
              );
          }
        }
      return candidates;
    };
    const globalCandidates = (
      label,
      local,
      relaxReach = false,
      nearbyOnly = false,
      denseGrid = relaxReach,
      gridStep = 0.04,
      gridCentre = null,
      gridRadius = 0.98,
      submargin = false
    ) => {
      if (!input.clipToBoundary || label.allowOutside) return [];
      const candidates = [],
        natural = label,
        oriented = [natural],
        seen = new Set(local.map((candidate) => `${candidate.p.x},${candidate.p.y}`)),
        spatial = new Set();
      const append = (p) => {
        const key = `${p.x},${p.y}`;
        if (seen.has(key)) return;
        seen.add(key);
        for (const last of oriented) {
          const spatialUnit = gridCentre ? Math.max(0.005, gridStep * 4) : 0.1,
            spatialKey =
              (last.rotation || 0) * 1048576 +
              ((Math.round(p.x / spatialUnit) + 128) << 16) +
              Math.round(p.y / spatialUnit) +
              128;
          if (spatial.has(spatialKey)) continue;
          const next = evaluate(last, p, [], false, last.stage, relaxReach);
          if (next.value >= 0 || (submargin && next.reason === 'path')) spatial.add(spatialKey);
          if (next.value >= 0 || (submargin && next.reason === 'path'))
            candidates.push({
              ...next,
              label: last,
              fontScale: last.fontScale,
              wrapped: last.wrapped,
              rotation: last.rotation || 0,
              relaxedReach: relaxReach,
            });
        }
      };
      for (let ring = 0; !relaxReach && !input.stageOneGrid && ring <= 12; ring++) {
        const radius = ring / 13,
          count = radius ? Math.ceil(48 * radius) : 1;
        for (let j = 0; j < count; j++) {
          const angle = (2 * Math.PI * j) / count;
          append({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
        }
      }
      if (!relaxReach && label.kind === 'angle') {
        const a0 = Math.atan2(label.tangents[0].y, label.tangents[0].x),
          delta = Math.atan2(
            Math.sin(Math.atan2(label.tangents[1].y, label.tangents[1].x) - a0),
            Math.cos(Math.atan2(label.tangents[1].y, label.tangents[1].x) - a0)
          );
        for (let i = 0; i <= 12; i++)
          for (const distance of [0.12, 0.2, 0.32, 0.5, 0.75, 1.1]) {
            const angle = a0 + delta * (i / 12) + (label.sharp ? Math.PI : 0);
            append({
              x: label.at.x + Math.cos(angle) * distance,
              y: label.at.y + Math.sin(angle) * distance,
            });
          }
      } else if (!relaxReach)
        for (let i = 0; i <= 12; i++) {
          const sampled = samplePath(label.path, i / 12),
            normal = { x: -sampled.tangent.y, y: sampled.tangent.x };
          for (const offset of [-0.42, -0.28, -0.18, -0.1, -0.05, 0.05, 0.1, 0.18, 0.28, 0.42])
            append({
              x: sampled.point.x + normal.x * offset,
              y: sampled.point.y + normal.y * offset,
            });
        }
      const targetPath = label.kind === 'angle' ? label.arc || [label.at] : label.path;
      if (denseGrid) {
        const minX = gridCentre ? gridCentre.x - gridRadius : -0.98,
          maxX = gridCentre ? gridCentre.x + gridRadius : 0.98,
          minY = gridCentre ? gridCentre.y - gridRadius : -0.98,
          maxY = gridCentre ? gridCentre.y + gridRadius : 0.98;
        for (let x = minX; x <= maxX + 1e-12; x += gridStep)
          for (let y = minY; y <= maxY + 1e-12; y += gridStep)
            if (
              Math.hypot(x, y) < 1 &&
              (!gridCentre ||
                Math.hypot(x - gridCentre.x, y - gridCentre.y) <= gridRadius + 1e-12) &&
              (!nearbyOnly || targetPath.some((q) => Math.hypot(x - q.x, y - q.y) <= 0.6))
            )
              append({ x, y });
      }
      return candidates;
    };
    let allCandidates = order
      .filter((label) => !label.position)
      .map((original) => ({
        original,
        variants: [
          variant(original, 1),
          variant(original, 2, 0.9),
          variant(original, 2, 0.8),
          variant(original, 3, 1, true),
          variant(original, 3, 0.9, true),
          variant(original, 3, 0.8, true),
        ],
        cache: new Map(),
      }));
    const candidatesToStage = (item, maximumStage, deferDenseGrid = false) => {
      for (const stage of [1, 2, 3, 4]) {
        if (stage > maximumStage) continue;
        if (stage === 1 && input.stageOneGrid && !deferDenseGrid && !item.denseGrid) {
          const generated = item.cache.get(stage) || [];
          generated.push(...globalCandidates(item.variants[0], generated, false, false, true));
          generated.sort(betterCandidate);
          item.denseGrid = true;
          item.cache.set(stage, generated);
        }
        if (item.cache.has(stage)) continue;
        const generated = [];
        if (stage < 4)
          for (const label of item.variants.filter((variant) => variant.stage === stage))
            generated.push(...localCandidates(item.original, label));
        else if (item.original.resize || input.clipToBoundary)
          generated.push(
            ...globalCandidates(
              { ...item.variants.at(-1), stage: 4 },
              [...item.cache.values()].flat(),
              false
            )
          );
        generated.sort(betterCandidate);
        item.cache.set(stage, generated);
      }
      return [...item.cache.values()].flat().filter((candidate) => candidate.stage <= maximumStage);
    };
    const boxesOverlapInModels = (a, b) =>
      charts.length
        ? boxesOverlap(a.modelBoxes?.[0]?.box || a, b.modelBoxes?.[0]?.box || b)
        : boxesOverlap(a, b);
    for (const original of order.filter((label) => label.position)) {
      const chosen = {
        p: original.position,
        box: labelBox(original.position, original.width, original.height),
        custom: true,
        stage: 1,
        fontScale: 1,
        wrapped: false,
      };
      chosen.box.modelBoxes = modelBoxes(original, original.position);
      positions[original.key] = chosen.p;
      boxes[original.key] = chosen.box;
      placed.push({ label: original, ...chosen });
    }
    // Preferred centres (the TikZ export passes the screen layout): keep a label there when
    // its own-size box passes every placement check; search afresh only for those that fail.
    const pinned = [],
      unpinned = [];
    for (const item of allCandidates) {
      const preferred = input.preferred?.[item.original.key];
      if (!preferred) continue;
      const label = variant(
          item.original,
          preferred.stage || 1,
          preferred.fontScale ?? 1,
          preferred.wrapped ?? false
        ),
        entry = evaluate(
          label,
          preferred.p,
          placed.map((other) => other.box),
          false,
          label.stage
        );
      if (entry.value < 0 || placed.some((other) => boxesOverlapInModels(entry.box, other.box))) {
        unpinned.push(item.original.key);
        continue;
      }
      const chosen = {
        ...entry,
        label,
        stage: label.stage,
        fontScale: label.fontScale,
        wrapped: label.wrapped,
        leader: preferred.leader
          ? [preferred.leader[0], boxEdgeToward(entry.box, preferred.leader[0])]
          : null,
        pinned: true,
      };
      positions[item.original.key] = chosen.p;
      boxes[item.original.key] = chosen.box;
      placed.push(chosen);
      pinned.push(item.original.key);
    }
    const orbitalCandidates = allCandidates;
    if (pinned.length)
      allCandidates = allCandidates.filter((item) => !pinned.includes(item.original.key));
    const recoveryAttempts = [],
      fallback139c = new Map();
    const leaderFor = (entry) => {
        if (entry.stage !== 4 || entry.custom) return null;
        const label = entry.label,
          anchor =
            label.kind === 'angle'
              ? samplePath(label.arc, 0.5)?.point
              : samplePath(label.path, 0.5)?.point;
        if (!anchor) return null;
        return [anchor, boxEdgeToward(entry.box, anchor)];
      },
      leaderAllowed = (entry) => {
        if (entry.stage !== 4 || !input.shortLeaders) return true;
        const leader = leaderFor(entry);
        if (!leader || !entry.label.width) return false;
        const [a, b] = leader;
        if (Math.hypot(b.x - a.x, b.y - a.y) > 1.1 * entry.label.width) return false;
        for (const domain of domains) {
          const start = domain.map(a);
          let previous = start;
          for (let i = 1; i <= 8; i++) {
            const p = domain.map({
              x: a.x + ((b.x - a.x) * i) / 8,
              y: a.y + ((b.y - a.y) * i) / 8,
            });
            for (const track of domain.tracks)
              for (const segment of track.segments)
                if (segmentIntersection(previous, p, segment.a, segment.b)) return false;
            previous = p;
          }
        }
        return true;
      },
      fixedBoxes = placed.map((entry) => entry.box),
      decorateLeader = (entry) => {
        if (entry.stage !== 4 || entry.custom) return entry;
        const label = entry.label,
          anchor =
            label.kind === 'angle'
              ? samplePath(label.arc, 0.5)?.point
              : samplePath(label.path, 0.5)?.point;
        if (!anchor) return entry;
        return { ...entry, leader: [anchor, boxEdgeToward(entry.box, anchor)] };
      },
      recover = (maximumStage, relaxReach = false, nearbyOnly = false, deferDenseGrid = false) => {
        const sets = allCandidates
          .map((item) => {
            let candidates = candidatesToStage(item, maximumStage, deferDenseGrid)
              .concat(
                relaxReach
                  ? globalCandidates({ ...item.variants.at(-1), stage: 4 }, [], true, nearbyOnly)
                  : []
              )
              .sort(betterCandidate)
              .slice(0, maximumStage === 4 ? Infinity : 80)
              .map((candidate) => ({
                ...evaluate(
                  candidate.label,
                  candidate.p,
                  fixedBoxes,
                  candidate.outside,
                  candidate.stage,
                  relaxReach
                ),
                label: candidate.label,
                fontScale: candidate.fontScale,
                wrapped: candidate.wrapped,
                relocated: candidate.relocated,
                relaxedReach: candidate.relaxedReach,
                rotation: candidate.rotation,
              }))
              .filter((candidate) => candidate.value >= 0 && leaderAllowed(candidate));
            return { ...item, candidates };
          })
          .filter((item) => item.candidates.length);
        if (sets.length !== allCandidates.length) {
          recoveryAttempts.push({ maximumStage, relaxReach, infeasible: true });
          return null;
        }
        const rightOrdered = new Map();
        for (const item of sets) {
          for (const [index, candidate] of item.candidates.entries()) candidate.index = index;
          rightOrdered.set(
            item.original.key,
            item.candidates
              .map((candidate, index) => ({
                index,
                box: candidate.box.modelBoxes?.[0]?.box || candidate.box,
              }))
              .sort((a, b) => b.box.x1 - a.box.x1)
          );
        }
        const conflicts = new Map();
        for (const source of sets) {
          const byDestination = new Map();
          for (const destination of sets) {
            const masks = source.candidates.map(
                () => new Uint32Array(Math.ceil(destination.candidates.length / 32))
              ),
              byRight = rightOrdered.get(destination.original.key);
            for (const [i, candidate] of source.candidates.entries()) {
              const box = candidate.box.modelBoxes?.[0]?.box || candidate.box;
              let low = 0,
                high = byRight.length;
              while (low < high) {
                const middle = (low + high) >>> 1;
                if (byRight[middle].box.x1 > box.x0 - 1e-10) low = middle + 1;
                else high = middle;
              }
              for (let position = 0; position < low; position++) {
                const { box: other, index: j } = byRight[position];
                if (
                  other.x0 < box.x1 + 1e-10 &&
                  other.y1 > box.y0 - 1e-10 &&
                  box.y1 > other.y0 - 1e-10
                )
                  masks[i][j >> 5] |= 1 << (j % 32);
              }
            }
            byDestination.set(destination.original.key, masks);
          }
          conflicts.set(source.original.key, byDestination);
        }
        const blocked = new Map(
            sets.map((item) => [
              item.original.key,
              new Uint32Array(Math.ceil(item.candidates.length / 32)),
            ])
          ),
          selected = [],
          dead = new Set();
        let visits = 0;
        const availableIndices = (item) => {
            const mask = blocked.get(item.original.key),
              indices = [];
            for (let i = 0; i < item.candidates.length; i++)
              if (!(mask[i >> 5] & (1 << (i % 32)))) indices.push(i);
            return indices;
          },
          search = (remaining) => {
            if (!remaining.length) return true;
            const signature = remaining
              .map((item) => item.original.key)
              .sort()
              .map((key) => `${key}:${Array.from(blocked.get(key)).join(',')}`)
              .join('|');
            if (dead.has(signature)) return false;
            if (++visits > (relaxReach ? 2000000 : 100000)) return false;
            const item = remaining
              .map((option) => ({ option, indices: availableIndices(option) }))
              .sort((a, b) => a.indices.length - b.indices.length)[0];
            if (!item.indices.length) {
              dead.add(signature);
              return false;
            }
            const source = item.option;
            for (const index of item.indices) {
              const candidate = source.candidates[index],
                saved = [];
              for (const destination of remaining)
                if (destination !== source) {
                  const key = destination.original.key,
                    previous = blocked.get(key),
                    mask = conflicts.get(source.original.key).get(key)[index];
                  saved.push([key, previous]);
                  const next = new Uint32Array(previous.length);
                  for (let i = 0; i < next.length; i++) next[i] = previous[i] | mask[i];
                  blocked.set(key, next);
                }
              selected.push({ label: source.original, ...candidate });
              if (search(remaining.filter((other) => other !== source))) return true;
              selected.pop();
              for (const [key, previous] of saved) blocked.set(key, previous);
            }
            dead.add(signature);
            return false;
          };
        const solution = search(sets);
        recoveryAttempts.push({
          maximumStage,
          relaxReach,
          nearbyOnly,
          visits,
          recovered: !!solution,
          candidates: sets.map((item) => item.candidates.length),
        });
        return solution ? selected : null;
      };
    const runRecovery = (maximumStage = 4) => {
      let result = recover(1, false, false, true);
      for (let stage = 1; !result && stage <= maximumStage; stage++) result = recover(stage);
      if (maximumStage === 4 && !result) result = recover(4, true, true);
      if (maximumStage === 4 && !result) result = recover(4, true);
      return result;
    };
    let recovered = runRecovery();
    for (const entry of recovered || []) {
      const metrics = screenMetrics(entry.label, entry.p);
      fallback139c.set(entry.label.key, {
        ...entry,
        screenEvidence: metrics,
        ambiguous: !!metrics?.ambiguous,
      });
    }
    const originalChoices = new Map(fallback139c);
    if (originalChoices.size) recovered = [...originalChoices.values()];
    scoreReview = Boolean(
      input.stageOneGrid &&
      recovered?.some((entry) => entry.ambiguous || entry.screenEvidence?.crossingCount)
    );
    if (recovered && scoreReview) {
      const ambiguityBudget = 41;
      let ambiguousTotal = recovered.filter((entry) => entry.ambiguous).length;
      for (const item of allCandidates) {
        const original = originalChoices.get(item.original.key);
        if (
          !original ||
          original.label.position ||
          original.label.allowOutside ||
          original.stage === 4
        )
          continue;
        const originalEvidence = original.screenEvidence;
        if (!original.ambiguous && !originalEvidence?.crossingCount) continue;
        const occupied = [
            ...fixedBoxes,
            ...[...fallback139c.values()]
              .filter((entry) => entry.label.key !== item.original.key)
              .map((entry) => entry.box),
          ],
          alternatives = [
            original,
            ...[...item.cache.values()]
              .flat()
              .filter(
                (candidate) =>
                  candidate.stage === original.stage &&
                  candidate.fontScale === original.fontScale &&
                  candidate.wrapped === original.wrapped
              ),
          ]
            .map((candidate) => {
              // Revalidate first: no screen-space work belongs to a candidate already
              // excluded by containment, painted paths, reach or current label boxes.
              const evaluated = evaluate(
                candidate.label,
                candidate.p,
                occupied,
                candidate.outside,
                candidate.stage,
                candidate.relaxedReach
              );
              if (evaluated.value < 0 || !leaderAllowed(evaluated)) return null;
              // Per-label replacement must independently preserve label non-overlap.
              if (occupied.some((box) => boxesOverlap(evaluated.box, box))) return null;
              return {
                ...candidate,
                ...evaluated,
                screenEvidence: screenMetrics(candidate.label, candidate.p),
              };
            })
            .filter((candidate) => {
              if (!candidate?.screenEvidence) return false;
              const evidence = candidate.screenEvidence,
                crossing = evidence.crossingCount < originalEvidence.crossingCount,
                clearer =
                  evidence.crossingCount === originalEvidence.crossingCount &&
                  Number(!!evidence.ambiguous) < Number(!!original.ambiguous);
              // Crossings can be reduced by choosing an imperfect but still admissible
              // neighbour. Keep that trade within the whole-layout ambiguity budget.
              return (
                (crossing || clearer) &&
                (!evidence.ambiguous || original.ambiguous || ambiguousTotal < ambiguityBudget)
              );
            })
            .sort(
              (a, b) =>
                a.screenEvidence.crossingCount - b.screenEvidence.crossingCount ||
                Number(!!a.screenEvidence.ambiguous) - Number(!!b.screenEvidence.ambiguous) ||
                a.screenEvidence.nearestEdge - b.screenEvidence.nearestEdge ||
                targetDistance(a.label, a.p) - targetDistance(b.label, b.p) ||
                b.value - a.value
            );
        let chosen = alternatives[0] || null;
        if (!chosen && original.ambiguous) chosen = { ...original, fallback: true };
        if (chosen) {
          ambiguousTotal += Number(!!chosen.ambiguous) - Number(!!original.ambiguous);
          fallback139c.set(item.original.key, chosen);
        }
      }
      recovered = allCandidates.map((item) => fallback139c.get(item.original.key));
    }
    if (recovered)
      for (const entry of recovered) {
        positions[entry.label.key] = entry.p;
        boxes[entry.label.key] = entry.box;
        placed.push(decorateLeader(entry));
      }
    let orbital = null;
    if ((input.orbitalBoundary || input.allOutside) && Object.keys(positions).length) {
      const completeOrbitalCandidates = [...orbitalCandidates];
      for (const entry of placed)
        if (
          !completeOrbitalCandidates.some((candidate) => candidate.original.key === entry.label.key)
        )
          completeOrbitalCandidates.push({
            original: entry.label,
            variants: [
              variant(entry.label, 1),
              variant(entry.label, 2, 0.9),
              variant(entry.label, 2, 0.8),
              variant(entry.label, 3, 1, true),
              variant(entry.label, 3, 0.9, true),
              variant(entry.label, 3, 0.8, true),
            ],
            cache: new Map(),
          });
      orbital = orbitalPaperLayout(
        input,
        placed,
        screenMetrics,
        completeOrbitalCandidates,
        (entry, stage) => {
          const item = completeOrbitalCandidates.find(
            (candidate) => candidate.original.key === entry.label.key
          ) || {
            original: entry.label,
            variants: [
              variant(entry.label, 1),
              variant(entry.label, 2, 0.9),
              variant(entry.label, 2, 0.8),
              variant(entry.label, 3, 1, true),
              variant(entry.label, 3, 0.9, true),
              variant(entry.label, 3, 0.8, true),
            ],
          };
          const preferred = input.preferred?.[entry.label.key]?.p || null;
          const variants = [
            ...item.variants.filter((label) => label.stage <= 2),
            ...(stage ? [variant(item.original, 2, 0.7)] : []),
          ].sort((a, b) => a.fontScale - b.fontScale);
          return variants.flatMap((label) => {
            const direct = [],
              points = [];
            // Try the preferred side's neighbourhood, then a coarse polar disk,
            // and only then pay for an exhaustive Cartesian grid.
            if (!stage && preferred)
              for (let dx = -0.5; dx <= 0.5000001; dx += 0.01)
                for (let dy = -0.5; dy <= 0.5000001; dy += 0.01)
                  points.push({ x: preferred.x + dx, y: preferred.y + dy });
            else if (stage === 1) {
              points.push({ x: 0, y: 0 });
              for (const radius of [0.25, 0.5, 0.65, 0.75, 0.85, 0.95])
                for (let degree = 0; degree < 360; degree += 5) {
                  const angle = (degree * Math.PI) / 180;
                  points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
                }
            } else
              for (let x = -0.99; x <= 0.9900001; x += 0.02)
                for (let y = -0.99; y <= 0.9900001; y += 0.02) points.push({ x, y });
            for (const p of points) {
              const box = labelBox(p, label.width, label.height);
              box.modelBoxes = (input.charts || []).map((chart) => ({
                key: chart.key,
                box: labelBox(chart.map(p), label.width, label.height),
              }));
              direct.push({
                p,
                box,
                stage: label.stage,
                value: 0,
                outside: false,
                label,
                fontScale: label.fontScale,
                wrapped: label.wrapped,
                rotation: label.rotation || 0,
              });
            }
            return direct.slice(0, stage >= 2 ? 200 : 50);
          });
        }
      );
      const uniquePlaced = new Map();
      for (const entry of [...orbital.inside, ...orbital.outside])
        uniquePlaced.set(entry.label.key, entry);
      placed.splice(0, placed.length, ...uniquePlaced.values());
      for (const key of Object.keys(positions)) delete positions[key];
      for (const key of Object.keys(boxes)) delete boxes[key];
      for (const entry of placed) {
        const preferred = input.preferred?.[entry.label.key];
        if (
          !entry.orbital &&
          preferred &&
          Math.hypot(preferred.p.x - entry.p.x, preferred.p.y - entry.p.y) < 1e-12
        )
          entry.pinned = true;
        positions[entry.label.key] = entry.p;
        boxes[entry.label.key] = entry.box;
      }
    }
    return {
      positions,
      boxes,
      placed,
      vertices,
      crossings,
      boundary,
      softBoundary,
      screenTargets,
      chartBoundary: charts.map((chart) => ({
        key: chart.key,
        paths: boundary.map((path) => path.map(chart.map)),
      })),
      diagnostics: {
        recovered: !!recovered,
        originalStages: [...originalChoices.values()].map((entry) => entry.stage),
        originalChoices: Object.fromEntries(originalChoices),
        fallbacks: placed.filter((entry) => entry.fallback).map((entry) => entry.label.key),
        pinned: placed.filter((entry) => entry.pinned).map((entry) => entry.label.key),
        unpinned: placed.filter((entry) => !entry.pinned).map((entry) => entry.label.key),
        inside: orbital?.inside.map((entry) => entry.label.key) || [],
        outside: orbital?.outside.map((entry) => entry.label.key) || [],
        orbitalLeaderLength: orbital?.leaderLength || 0,
        orbitalRows: orbital?.rows || 0,
        orbitalVisits: orbital?.visits || 0,
        orbitalArcLimit: orbital?.arcLimit || 0,
        orbitalExceptions: orbital?.exceptions || [],
        ambiguous: placed.filter((entry) => entry.ambiguous).map((entry) => entry.label.key),
        crossings: placed
          .filter((entry) => entry.screenEvidence?.crossingCount)
          .map((entry) => ({
            key: entry.label.key,
            count: entry.screenEvidence.crossingCount,
            edgeDepth: entry.screenEvidence.nearestEdge,
          })),
        stageOneRejections,
        recoveryAttempts,
        candidates: allCandidates.map((item) => ({
          key: item.original.key,
          counts: [...item.cache.entries()].map(([stage, candidates]) => [
            stage,
            candidates.length,
          ]),
          sizes: item.variants.map((label) => [label.width, label.height, label.fontScale]),
        })),
      },
    };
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
  function figureLabelPlacement(f, options = {}) {
    const scale = options.scale || 280,
      font = options.fontSize || 13,
      specs = options.labels || {},
      labels = [],
      boundary = [],
      vertices = [];
    const dimension = (key) => {
      const text = options.texts?.[key] || key;
      return {
        width: (String(text).length * font * 0.38 + 2) / scale,
        height: (font * 1.35) / scale,
        gap: (0.6 * 96) / 2.54 / scale,
      };
    };
    for (let k = 0; k < 3; k++) {
      const key = NAMES[k],
        type = f.pattern[k],
        custom = specs[key] || {};
      if (type === 'I' && f.points[k]) {
        const at = f.points[k],
          rays = [];
        for (const side of f.sides) {
          const ends = [side.a, side.b],
            end = ends.findIndex((q) => q && Math.hypot(q.x - at.x, q.y - at.y) < 1e-8);
          if (end >= 0) rays.push(diskCarrierTangent(f.geodesics[side.line], at, ends[1 - end]));
        }
        if (rays.length === 2)
          labels.push({
            key,
            kind: 'angle',
            at,
            tangents: rays,
            arcRadius: options.arcRadius ?? 0.1,
            ...dimension(key),
            ...custom,
          });
      } else if (type === 'U' && f.feet[k]?.length === 2) {
        const a = f.feet[k][0].point,
          b = f.feet[k][1].point,
          path = placementGeoSamples(f.orthogeodesics[k], a, b);
        boundary.push(path);
        labels.push({ key, kind: 'length', path, ...dimension(key), ...custom });
      }
    }
    for (let i = 0; i < 3; i++) {
      const side = f.sides[i];
      if (!side.a || !side.b) continue;
      const path = placementGeoSamples(f.geodesics[side.line], side.a, side.b);
      boundary.push(path);
      vertices.push(side.a, side.b);
      const key = NAMES[i + 3],
        custom = specs[key] || {};
      labels.push({ key, kind: 'length', path, ...dimension(key), ...custom });
    }
    return placeLabels({
      crossed: !!inputCrossed(f),
      labels,
      boundary,
      vertices,
      centre: options.centre,
      bounded: options.bounded ?? false,
    });
  }
  function inputCrossed(f) {
    return !!f.crossed;
  }

  const fixed = (x) => Number(x.toFixed(2));
  const pt = (q) => `${fixed(q.x)},${fixed(q.y)}`;
  function svg(name, crossed = false, opts = {}) {
    const d = data(name, crossed, opts),
      colour = '#1769aa',
      out = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" role="img" aria-label="${crossed ? 'Crossed ' : ''}${name} labelled hyperbolic construction" data-gtri-diagram="${crossed ? '×' : ''}${name}">`,
        '<title>' + (crossed ? '×' : '') + name + ': vertex and side labels</title>',
      ];
    out.push(
      '<defs><clipPath id="gtri-panel-clip"><rect x="2" y="2" width="156" height="156"/></clipPath></defs><g clip-path="url(#gtri-panel-clip)">'
    );
    for (const l of d.lines)
      out.push(
        `<line x1="${fixed(l.a.x)}" y1="${fixed(l.a.y)}" x2="${fixed(l.b.x)}" y2="${fixed(l.b.y)}" stroke="currentColor" stroke-opacity=".34" stroke-width="1.1" fill="none"/>`
      );
    out.push('</g>');
    if (d.corners.length >= 3)
      out.push(
        `<polygon points="${d.corners.map(pt).join(' ')}" fill="var(--draw-accent)" fill-opacity=".1" stroke="var(--draw-accent)" stroke-width="1.2" fill-rule="nonzero"/>`
      );
    for (const m of d.rightMarks)
      out.push(
        `<path class="gtri-right-angle" data-right-angle="${m.key}" d="M${m.points.map(pt).join(' L')}" fill="none" stroke="var(--measure, #c65327)" stroke-width="1.1"/>`
      );
    for (const [i, f] of d.features.entries()) {
      out.push(
        `<g class="gtri-diagram-feature" data-gd-feature="${f.name}" data-gd-type="${f.type}" data-gd-index="${f.index}" style="--gd-color:${f.colour}">`
      );
      const m = d.marks[i];

      if (m.kind === 'path')
        out.push(
          `<path class="gtri-angle" d="M${m.points.map(pt).join(' L')}" fill="none" stroke="var(--gd-color)" stroke-width="1.3"/>`
        );
      if (m.kind === 'cusp')
        out.push(
          `<circle class="gtri-cusp" cx="${fixed(m.point.x)}" cy="${fixed(m.point.y)}" r="3.1" fill="var(--panel)" stroke="var(--gd-color)" stroke-width="1.5"/>`
        );
      if (m.kind === 'perpendicular')
        out.push(
          `<line class="gtri-perpendicular" x1="${fixed(m.a.x)}" y1="${fixed(m.a.y)}" x2="${fixed(m.b.x)}" y2="${fixed(m.b.y)}" stroke="var(--gd-color)" stroke-width="1.4" stroke-dasharray="4 2.7"/>`
        );
      if (m.kind === 'side' && pair(m.a, m.b))
        out.push(
          `<line class="gtri-side" x1="${fixed(m.a.x)}" y1="${fixed(m.a.y)}" x2="${fixed(m.b.x)}" y2="${fixed(m.b.y)}" stroke="var(--gd-color)" stroke-width="1.2"/>`
        );
      const source = f.name + (f.infinite ? '∞' : '');
      out.push(
        (root.HyperMathLabels
          ? root.HyperMathLabels.label({
              tex: root.HyperMathLabels.texName(source),
              text: source,
              x: fixed(f.anchor.x),
              y: fixed(f.anchor.y),
              className: 'gtri-feature-label',
              data: { 'gd-label': f.name },
              colour: 'var(--gd-color)',
              background: 'var(--panel)',
              centre: true,
            })
          : `<text class="gtri-feature-label" data-gd-label="${f.name}" x="${fixed(f.anchor.x)}" y="${fixed(f.anchor.y)}" text-anchor="middle" dominant-baseline="central" fill="var(--gd-color)" stroke="var(--panel)" stroke-width="1.1" paint-order="stroke" font-size="13">${source}</text>`) +
          '</g>'
      );
    }
    out.push('</svg>');
    return out.join('');
  }
  function bind(host, fields) {
    root.HyperMathLabels?.refresh(host);
    const result = new Map(fields.map((f) => [f.dataset.gdFeature, f]));
    const on = (name, active) => {
      host
        .querySelectorAll('[data-gd-feature]')
        .forEach((e) => e.classList.toggle('is-active', active && e.dataset.gdFeature === name));
      for (const [key, field] of result) {
        const activeOne = active && key === name;
        field.closest('label')?.classList.toggle('is-active', activeOne);
        if (activeOne) field.setAttribute('data-highlighted', 'true');
        else delete field.dataset.highlighted;
      }
      host.dataset.activeFeature = active ? name : '';
      root.HyperMathLabels?.refresh(host);
    };
    host.querySelectorAll('[data-gd-feature]').forEach((e) => {
      e.addEventListener('pointerenter', () => on(e.dataset.gdFeature, true));
      e.addEventListener('pointerleave', () => on('', false));
    });
    for (const [key, field] of result) {
      field.addEventListener('pointerenter', () => on(key, true));
      field.addEventListener('pointerleave', () => on('', false));
      field.addEventListener('focus', () => on(key, true));
      field.addEventListener('blur', () => on('', false));
    }
    return on;
  }
  root.GTRIDiagram = {
    NAMES,
    figure,
    data,
    svg,
    bind,
    rightAngleMarks,
    rightAngleFeet: rightAngleMarks,
    samplePath,
    boxEdgeToward,
    placeLabels,
    figureLabelPlacement,
    labelBox,
    boxesOverlap,
    boxSegmentDistance,
    segmentsMeetBeyondOrigin,
    boxSegmentPenetration,
    placementGeoSamples,
    diskCarrierTangent,
  };
})(typeof window !== 'undefined' ? window : globalThis);
