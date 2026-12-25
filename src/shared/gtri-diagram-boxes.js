(function (root) {
  const { clamp, unit } = root.GTRIDiagram;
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

  function boundaryCentre(input, boundary) {
    return (
      input.centre ||
      (() => {
        const all = boundary.flat();
        return all.length
          ? all.reduce((s, q) => ({ x: s.x + q.x / all.length, y: s.y + q.y / all.length }), {
              x: 0,
              y: 0,
            })
          : { x: 0, y: 0 };
      })()
    );
  }
  function labelsAndOrder(input) {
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
    return { labels, order };
  }
  Object.assign(root.GTRIDiagram, {
    turn,
    segmentHitsBox,
    clearLabelAnchors,
    labelBox,
    boxesOverlap,
    pointSegmentDistance,
    segmentIntersection,
    pointSegmentDistanceSquared,
    boxSegmentDistance,
    boxSegmentPenetration,
    boxDistanceSquared,
    boxDistance,
    samplePath,
    boxOutsideUnitCircle,
    indexSampledPaths,
    boxEdgeToward,
    segmentsMeetBeyondOrigin,
    boundaryCentre,
    labelsAndOrder,
  });
})(typeof window !== 'undefined' ? window : globalThis);
