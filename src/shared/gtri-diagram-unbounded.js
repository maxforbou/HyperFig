(function (root) {
  const {
    clamp,
    unit,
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
  } = root.GTRIDiagram;
  function placeLabelsUnbounded(input) {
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
      centre = boundaryCentre(input, boundary),
      { labels, order } = labelsAndOrder(input),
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
  Object.assign(root.GTRIDiagram, { placeLabelsUnbounded });
})(typeof window !== 'undefined' ? window : globalThis);
