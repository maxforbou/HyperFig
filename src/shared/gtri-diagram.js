(function (root) {
  const {
    clamp,
    unit,
    placementGeoSamples,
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
    placeLabelsUnbounded,
  } = root.GTRIDiagram;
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
          // Small paper fonts must not collapse the outer rows back into the
          // crossed triangle. The 0.31 pitch is 9.3 mm at the natural disk scale.
          row * Math.max(height + gap, input.allOutside && input.crossed ? 0.31 : 0),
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

  function placeLabels(input) {
    if (input.bounded === false) return placeLabelsUnbounded(input);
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
      centre = boundaryCentre(input, boundary);
    const { labels, order } = labelsAndOrder(input);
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
  Object.assign(root.GTRIDiagram, { orbitalPaperLayout, placeLabels });
})(typeof window !== 'undefined' ? window : globalThis);
