// Export-only measurement and ordinary-object label placement at paper scale.
function measurementDenseSmallDiskExport(model) {
  return (
    measurementExportPlacementScale !== null &&
    model === 'disk' &&
    size().w < 1000 &&
    Math.abs(state.view.scale - (3 * 96) / 2.54) > 1e-9
  );
}
function measurementExportOverlapCount(targets) {
  const rows = targets
    .map((o) => {
      if (o.type !== 'measure') {
        const off = measurementObjectLabelOffsetForModel(o, state.view.model),
          base = placementChartPoint(labelPoint(worldResult(resolve(o.id))), state.view.model);
        return ordinaryLabelChartBox(o, base, true, null, off);
      }
      const d = measureData(o),
        placement = measurementPlacementForModel(o);
      if (!placement) return null;
      return measurementTikZLabelBox(
        o,
        d,
        measurementPlacementPoint(o, d),
        state.view.model,
        placement.anchor
      );
    })
    .filter(Boolean);
  let overlaps = 0;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++)
      if (measurementJointBoxesMeet(rows[i], rows[j], targets[i], targets[j])) overlaps++;
  return overlaps;
}
function ordinaryLabelDistances(o, current) {
  return [
    ...new Set([current.dist, 5, 6, 7, 8, 10, 14, 18, ...(o.type === 'point' ? [] : [24, 25])]),
  ];
}
function ordinaryPaperOffsetWithinLimit(o, base, offset) {
  if (o.type !== 'point') return true;
  if (offset.dist > 8) return false;
  const box = ordinaryLabelChartBox(o, base, true, null, offset),
    centre = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  return Math.hypot(centre.x - base.x, centre.y - base.y) <= 1.5 * (box.y1 - box.y0);
}
function ordinaryLabelOffsetIsAutomatic(o, off) {
  const defaultDistance = o.type === 'point' ? 14 : 7;
  return (
    !o.labelOffset ||
    ((Math.abs(off.angle + Math.PI / 4) < 1e-9 || Math.abs(off.angle - (3 * Math.PI) / 4) < 1e-9) &&
      off.dist === defaultDistance)
  );
}
function optimizeMeasurementTikZPlacements(targets, exhaustive = false) {
  const model = state.view.model,
    ids = targets.map((o) => o.id),
    maxRestarts = 4,
    maxSteps = 200,
    maxNodes = model === 'halfplane' ? 20000 : 100000,
    lists = new Map();
  for (const o of targets) {
    if (o.type !== 'measure') {
      const r = worldResult(resolve(o.id)),
        base = placementChartPoint(labelPoint(r), model),
        current = objectLabelOffset(o);
      if (!ordinaryLabelOffsetIsAutomatic(o, current)) {
        ordinaryExportLabelOffsets.set(o, current);
        lists.set(o.id, [
          {
            data: { ordinary: true, angle: current.angle, dist: current.dist },
            box: placementScreenBox(ordinaryLabelChartBox(o, base, false, null, current)),
            tikzBox: ordinaryLabelChartBox(o, base, true, null, current),
            pathScore: 0,
            score: 0,
          },
        ]);
        continue;
      }
      const obstacles = measurementScreenObstacles(o, false, model),
        paper = measurementScreenObstacles(o, true, model),
        rows = [];
      for (const angle of [
        current.angle,
        ...Array.from({ length: 32 }, (_, i) => (i * Math.PI) / 16),
      ]) {
        for (const dist of ordinaryLabelDistances(o, current)) {
          if (!ordinaryPaperOffsetWithinLimit(o, base, { angle, dist })) continue;
          const point = H.add(
              base,
              H.C(
                (Math.cos(angle) * dist) / state.view.scale,
                (-Math.sin(angle) * dist) / state.view.scale
              )
            ),
            anchor = Math.cos(angle) > 0.35 ? 'west' : Math.cos(angle) < -0.35 ? 'east' : null,
            box = placementScreenBox(ordinaryLabelChartBox(o, base, false, null, { angle, dist })),
            pathScore = measurementCandidatePathScore(box, obstacles),
            paperPathScore = measurementCandidatePathScore(
              placementScreenBox(ordinaryLabelChartBox(o, base, true, null, { angle, dist })),
              paper
            ),
            score =
              measurementCandidateScore(box, obstacles, o, null) +
              measurementCandidateScore(
                placementScreenBox(ordinaryLabelChartBox(o, base, true, null, { angle, dist })),
                paper,
                o,
                null
              );
          if (!pathScore && !paperPathScore)
            rows.push({
              data: { ordinary: true, angle, dist },
              box,
              tikzBox: ordinaryLabelChartBox(o, base, true, null, { angle, dist }),
              pathScore,
              score,
            });
        }
      }
      rows.sort((a, b) => a.pathScore - b.pathScore || a.score - b.score);
      if (!rows.length) {
        const chartBox = ordinaryLabelChartBox(o, base, true, null, current);
        rows.push({
          data: { ordinary: true, angle: current.angle, dist: current.dist },
          box: placementScreenBox(ordinaryLabelChartBox(o, base, false, null, current)),
          tikzBox: chartBox,
          pathScore: measurementCandidatePathScore(chartBox, {
            paths: measurementLabelObstacles(o, true, model).paths,
          }),
          score: 1000000,
        });
      }
      lists.set(o.id, rows);
      continue;
    }
    const d = measureData(o),
      obstacles = measurementScreenObstacles(o, false, model),
      paper = measurementScreenObstacles(o, true, model),
      paperChart = measurementLabelObstacles(o, true, model),
      rows = [];
    for (const candidate of measurementPlacementCandidates(o, d)) {
      const report = measurementCandidateAdmissibility(o, d, candidate, model);
      if (!report.admissible) continue;
      const pathScore = measurementCandidatePathScore(report.box, obstacles),
        paperPathScore = measurementCandidatePathScore(
          measurementTikZLabelBox(o, d, candidate.diskPoint, model, candidate.data.anchor),
          { paths: paperChart.paths }
        ),
        score =
          measurementCandidateScore(report.box, obstacles, o, d) +
          measurementCandidateScore(
            measurementCandidateScreenBox(
              o,
              d,
              candidate.diskPoint,
              model,
              candidate.data.anchor,
              true
            ),
            paper,
            o,
            d
          ) +
          measurementCandidateSidePenalty(o, report);
      if (!pathScore && !paperPathScore) {
        rows.push({
          data: candidate.data,
          box: report.box,
          tikzBox: measurementTikZLabelBox(o, d, candidate.diskPoint, model, candidate.data.anchor),
          pathScore,
          score,
        });
      }
    }
    rows.sort((a, b) => a.pathScore - b.pathScore || a.score - b.score);
    if (!rows.length) {
      for (const candidate of measurementPlacementCandidates(o, d)) {
        const report = measurementCandidateAdmissibility(o, d, candidate, model);
        if (!report.admissible) continue;
        const chartBox = measurementTikZLabelBox(
          o,
          d,
          candidate.diskPoint,
          model,
          candidate.data.anchor
        );
        rows.push({
          data: candidate.data,
          box: report.box,
          tikzBox: chartBox,
          pathScore:
            measurementCandidatePathScore(report.box, obstacles) +
            measurementCandidatePathScore(chartBox, { paths: paperChart.paths }),
          score: 1000000,
        });
      }
      rows.sort((a, b) => a.pathScore - b.pathScore || a.score - b.score);
    }
    if (!rows.length) {
      const placement = measurementPlacementForModel(o, model);
      if (!placement) return false;
      const diskPoint = measurementPlacementPoint(o, d, model),
        report = measurementCandidateAdmissibility(
          o,
          d,
          { kind: placement.kind, diskPoint, data: placement },
          model
        ),
        chartBox = measurementTikZLabelBox(o, d, diskPoint, model, placement.anchor);
      rows.push({
        data: placement,
        box: report.box,
        tikzBox: chartBox,
        pathScore: measurementCandidatePathScore(chartBox, { paths: paperChart.paths }),
        score: 1000000,
      });
    }
    lists.set(o.id, rows.slice(0, 240));
  }
  function evaluate(assignment) {
    let overlaps = 0,
      paths = 0,
      score = 0;
    for (const id of ids) {
      const row = lists.get(id)[assignment.get(id)];
      paths += row.pathScore;
      score += row.score;
    }
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = lists.get(ids[i])[assignment.get(ids[i])].tikzBox,
          b = lists.get(ids[j])[assignment.get(ids[j])].tikzBox;
        if (measurementJointBoxesMeet(a, b, objectById(ids[i]), objectById(ids[j]))) overlaps++;
      }
    return { overlaps, paths, score, total: overlaps * 100000 + paths * 100 + score };
  }
  const initial = new Map(ids.map((id) => [id, 0]));
  let best = initial,
    bestScore = evaluate(initial),
    seed = 155;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (let restart = 0; restart < maxRestarts && bestScore.overlaps; restart++) {
    const current = new Map(
      ids.map((id) => [id, restart ? Math.floor(random() * lists.get(id).length) : 0])
    );
    let currentScore = evaluate(current);
    for (let step = 0; step < maxSteps && currentScore.overlaps; step++) {
      const conflicts = ids.filter((id) => {
        const box = lists.get(id)[current.get(id)].tikzBox;
        return ids.some((other) => {
          if (other === id) return false;
          const otherBox = lists.get(other)[current.get(other)].tikzBox;
          return measurementJointBoxesMeet(box, otherBox, objectById(id), objectById(other));
        });
      });
      if (!conflicts.length) break;
      const id = conflicts[Math.floor(random() * conflicts.length)],
        previous = current.get(id),
        rows = lists.get(id);
      let selected = previous,
        selectedCost = Infinity;
      for (let index = 0; index < rows.length; index++) {
        const box = rows[index].tikzBox;
        let overlaps = 0;
        for (const other of ids)
          if (
            other !== id &&
            measurementJointBoxesMeet(
              box,
              lists.get(other)[current.get(other)].tikzBox,
              objectById(id),
              objectById(other)
            )
          )
            overlaps++;
        const cost = overlaps * 100000 + rows[index].score;
        if (cost < selectedCost) {
          selected = index;
          selectedCost = cost;
        }
      }
      if (selected === previous && random() < 0.08) selected = Math.floor(random() * rows.length);
      current.set(id, selected);
      const next = evaluate(current);
      if (next.total <= currentScore.total || random() < 0.0005) {
        currentScore = next;
        if (next.total < bestScore.total) {
          best = new Map(current);
          bestScore = next;
        }
      } else current.set(id, previous);
    }
  }
  if (bestScore.overlaps > 0 && bestScore.overlaps <= 4)
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i],
          b = ids[j];
        if (
          !measurementJointBoxesMeet(
            lists.get(a)[best.get(a)].tikzBox,
            lists.get(b)[best.get(b)].tikzBox,
            objectById(a),
            objectById(b)
          )
        )
          continue;
        let repaired = false;
        for (let ai = 0; ai < lists.get(a).length && !repaired; ai++)
          for (let bi = 0; bi < lists.get(b).length && !repaired; bi++) {
            const candidate = new Map(best);
            candidate.set(a, ai);
            candidate.set(b, bi);
            const next = evaluate(candidate);
            if (next.total < bestScore.total) {
              best = candidate;
              bestScore = next;
            }
            repaired = bestScore.overlaps === 0;
          }
        if (repaired) break;
      }
  if (bestScore.overlaps && exhaustive) {
    const order = [...ids].sort((a, b) => lists.get(a).length - lists.get(b).length),
      assignment = new Map();
    let nodes = 0;
    const visit = (depth) => {
      if (++nodes > maxNodes) return false;
      if (depth === order.length) {
        best = new Map(assignment);
        bestScore = evaluate(best);
        return bestScore.overlaps === 0;
      }
      const id = order[depth];
      for (let index = 0; index < lists.get(id).length; index++) {
        const box = lists.get(id)[index].tikzBox;
        let clear = true;
        for (const other of assignment.keys())
          if (
            measurementJointBoxesMeet(
              box,
              lists.get(other)[assignment.get(other)].tikzBox,
              objectById(id),
              objectById(other)
            )
          ) {
            clear = false;
            break;
          }
        if (!clear) continue;
        assignment.set(id, index);
        if (visit(depth + 1)) return true;
        assignment.delete(id);
      }
      return false;
    };
    visit(0);
  }
  for (const o of targets) {
    const row = lists.get(o.id)[best.get(o.id)];
    if (row.data.ordinary)
      ordinaryExportLabelOffsets.set(o, { angle: row.data.angle, dist: row.data.dist });
    else measurementExportPlacements.set(o, { ...row.data, models: { [model]: row.data } });
  }
  return bestScore.overlaps === 0;
}
function measurementRepairBox(o, model) {
  if (o.type !== 'measure') {
    const off = measurementObjectLabelOffsetForModel(o, model),
      base = placementChartPoint(labelPoint(worldResult(resolve(o.id))), model);
    return ordinaryLabelChartBox(o, base, true, null, off);
  }
  const d = measureData(o),
    placement = measurementPlacementForModel(o, model);
  if (!placement) return null;
  return measurementTikZLabelBox(
    o,
    d,
    measurementPlacementPoint(o, d, model),
    model,
    placement.anchor
  );
}
function measurementRepairBoxes(targets, model) {
  return new Map(targets.map((o) => [o.id, measurementRepairBox(o, model)]));
}
function measurementRepairPathScore(box, obstacles) {
  return measurementCandidatePathScore(
    { x0: box.x0 - 2, x1: box.x1 + 2, y0: box.y0 - 2, y1: box.y1 + 2 },
    obstacles
  );
}
function measurementRepairOverlaps(box, boxes, ignoreId, tight = false) {
  for (const [id, other] of boxes)
    if (
      other &&
      id !== ignoreId &&
      (tight
        ? measurementBoxesMeet(box, other)
        : measurementJointBoxesMeet(box, other, objectById(ignoreId), objectById(id)))
    )
      return true;
  return false;
}
function measurementRepairOverlapArea(box, boxes, ignoreId) {
  let area = 0;
  for (const [id, other] of boxes) {
    if (!other || id === ignoreId) continue;
    area +=
      Math.max(0, Math.min(box.x1, other.x1) - Math.max(box.x0, other.x0)) *
      Math.max(0, Math.min(box.y1, other.y1) - Math.max(box.y0, other.y0));
  }
  return area;
}
function measurementAngleRepairPathScore(box, obstacles) {
  // Width-mode path scoring normally reserves 2 px. Compensate one of those
  // pixels so this final compiled-label repair tests a 1 px clearance.
  const natural = (3 * 96) / 2.54,
    shrink = Math.abs(state.view.scale - natural) > 1e-9 ? 1 / state.view.scale : 0;
  return measurementCandidatePathScore(
    {
      x0: box.x0 + shrink,
      x1: box.x1 - shrink,
      y0: box.y0 + shrink,
      y1: box.y1 - shrink,
    },
    obstacles
  );
}
function repairOriginalAngleTikZPlacement(o, d, model, boxes) {
  const placement = measurementPlacementForModel(o, model);
  if (!placement) return;
  const current = {
      kind: placement.kind,
      diskPoint: measurementPlacementPoint(o, d, model),
      data: placement,
    },
    currentReport = measurementCandidateAdmissibility(o, d, current, model);
  if ((currentReport.paperArcDistanceRatio || 0) <= 0.2) return;
  const candidates = measurementPlacementCandidates(o, d)
    .map((candidate) => {
      const report = measurementCandidateAdmissibility(o, d, candidate, model);
      if (!report.admissible) return null;
      const chartBox = measurementTikZLabelBox(
          o,
          d,
          candidate.diskPoint,
          model,
          candidate.data.anchor
        ),
        pathScore = measurementCandidatePathScore(
          report.box,
          measurementScreenObstacles(o, false, model)
        ),
        paperPathScore = measurementCandidatePathScore(chartBox, {
          paths: measurementLabelObstacles(o, true, model).paths,
        });
      if (pathScore || paperPathScore || measurementRepairOverlaps(chartBox, boxes, o.id))
        return null;
      return { candidate, chartBox, ratio: report.paperArcDistanceRatio || 0, report };
    })
    .filter(Boolean)
    .sort((a, b) => a.ratio - b.ratio || a.report.distancePx - b.report.distancePx);
  const best = candidates[0];
  if (best && best.ratio + 0.02 < (currentReport.paperArcDistanceRatio || 0)) {
    measurementExportPlacements.set(o, {
      ...best.candidate.data,
      models: { [model]: best.candidate.data },
    });
    boxes.set(o.id, best.chartBox);
  }
}
function repairMeasurementTikZPlacements(targets) {
  const model = state.view.model,
    boxes = measurementRepairBoxes(targets, model),
    denseSmallDisk = measurementDenseSmallDiskExport(model);
  const repairedAngles = new Set(),
    anglePriority = (o) => {
      if (o.type !== 'measure') return 2;
      const d = measureData(o);
      return d.kind === 'angle' && usesRightAngleSquare(o, d) ? 0 : 1;
    };
  for (let pass = 0; pass < 2; pass++) {
    const ordered = denseSmallDisk
      ? [...targets].sort((a, b) => anglePriority(a) - anglePriority(b))
      : targets;
    for (const o of ordered) {
      if (o.type !== 'measure' || repairedAngles.has(o.id)) continue;
      const d = measureData(o);
      if (d.kind !== 'angle') continue;
      if (!denseSmallDisk) {
        repairOriginalAngleTikZPlacement(o, d, model, boxes);
        continue;
      }
      const placement = measurementPlacementForModel(o, model);
      if (!placement) continue;
      const current = {
          kind: placement.kind,
          diskPoint: measurementPlacementPoint(o, d, model),
          data: placement,
        },
        currentReport = measurementCandidateAdmissibility(o, d, current, model),
        currentBox = measurementTikZLabelBox(o, d, current.diskPoint, model, placement.anchor),
        currentPathScore = measurementAngleRepairPathScore(currentBox, {
          paths: measurementLabelObstacles(o, true, model).paths,
        });
      if (currentPathScore === 0 && (currentReport.paperArcDistanceRatio || 0) <= 0.2) continue;
      const candidates = measurementPlacementCandidates(o, d)
          .map((candidate) => {
            const report = measurementCandidateAdmissibility(
              o,
              d,
              candidate,
              model,
              denseSmallDisk && currentPathScore > 0,
              denseSmallDisk ? (currentPathScore === 0 ? 0.45 : 1.5) : null
            );
            if (
              denseSmallDisk &&
              currentPathScore > 0 &&
              report.paperOwnVertexDistance >= report.paperNearestOtherVertexDistance
            )
              return null;
            if (!report.admissible) return null;
            const chartBox = measurementTikZLabelBox(
                o,
                d,
                candidate.diskPoint,
                model,
                candidate.data.anchor
              ),
              pathScore = measurementCandidatePathScore(
                report.box,
                measurementScreenObstacles(o, false, model)
              ),
              paperPathScore = measurementAngleRepairPathScore(chartBox, {
                paths: measurementLabelObstacles(o, true, model).paths,
              });
            const row = {
              candidate,
              chartBox,
              ratio: report.paperArcDistanceRatio || 0,
              report,
              pathScore: pathScore + paperPathScore,
              overlap: measurementRepairOverlaps(chartBox, boxes, o.id, true),
              overlapArea: measurementRepairOverlapArea(chartBox, boxes, o.id),
            };
            return row;
          })
          .filter(Boolean),
        nonOverlapping = candidates.filter((candidate) => !candidate.overlap),
        clearCandidates = nonOverlapping.filter((candidate) => candidate.pathScore === 0),
        candidatePool = clearCandidates.length
          ? clearCandidates
          : nonOverlapping.length
            ? nonOverlapping
            : candidates;
      candidatePool.sort((a, b) =>
        !nonOverlapping.length
          ? a.pathScore - b.pathScore ||
            (currentPathScore > 0 ? b.ratio - a.ratio : a.ratio - b.ratio) ||
            a.overlapArea - b.overlapArea
          : currentPathScore > 0
            ? b.ratio - a.ratio ||
              a.pathScore - b.pathScore ||
              a.report.distancePx - b.report.distancePx
            : a.ratio - b.ratio ||
              a.pathScore - b.pathScore ||
              a.report.distancePx - b.report.distancePx
      );
      const best = candidatePool[0],
        ratioLimit = usesRightAngleSquare(o, d)
          ? 1
          : denseSmallDisk
            ? currentPathScore === 0
              ? 0.45
              : 1.5
            : 0.9;
      if (
        best &&
        best.ratio <= ratioLimit &&
        (currentPathScore > 0 || best.ratio + 0.02 < (currentReport.paperArcDistanceRatio || 0))
      ) {
        measurementExportPlacements.set(o, {
          ...best.candidate.data,
          models: { [model]: best.candidate.data },
        });
        boxes.set(o.id, best.chartBox);
        repairedAngles.add(o.id);
      }
    }
    for (const o of targets) {
      if (o.type === 'measure') continue;
      const current = objectLabelOffset(o);
      if (!ordinaryLabelOffsetIsAutomatic(o, current)) continue;
      const currentBox = measurementRepairBox(o, model),
        obstacles = measurementScreenObstacles(o, false, model),
        paper = measurementScreenObstacles(o, true, model);
      if (
        !measurementRepairOverlaps(currentBox, boxes, o.id) &&
        !measurementRepairPathScore(placementScreenBox(currentBox), obstacles) &&
        !measurementRepairPathScore(currentBox, {
          paths: measurementLabelObstacles(o, true, model).paths,
        })
      )
        continue;
      const base = placementChartPoint(labelPoint(worldResult(resolve(o.id))), model),
        candidates = [];
      for (const angle of [
        current.angle,
        ...Array.from({ length: 32 }, (_, i) => (i * Math.PI) / 16),
      ])
        for (const dist of ordinaryLabelDistances(o, current)) {
          if (!ordinaryPaperOffsetWithinLimit(o, base, { angle, dist })) continue;
          const chartBox = ordinaryLabelChartBox(o, base, true, null, { angle, dist }),
            screenBox = placementScreenBox(
              ordinaryLabelChartBox(o, base, false, null, { angle, dist })
            );
          if (
            measurementRepairPathScore(screenBox, obstacles) ||
            measurementRepairPathScore(chartBox, {
              paths: measurementLabelObstacles(o, true, model).paths,
            }) ||
            measurementRepairOverlaps(chartBox, boxes, o.id)
          )
            continue;
          candidates.push({
            angle,
            dist,
            chartBox,
            score: dist + Math.abs(angle - current.angle) * 4,
          });
        }
      candidates.sort((a, b) => a.score - b.score);
      const best =
        (o.type === 'polygon' && candidates.find((candidate) => candidate.angle === 0)) ||
        candidates[0];
      if (best) {
        ordinaryExportLabelOffsets.set(o, { angle: best.angle, dist: best.dist });
        boxes.set(o.id, best.chartBox);
      }
    }
  }
}
let ordinaryExportLabelOffsets = new WeakMap(),
  measurementExportFontScales = new WeakMap();
function ordinaryLabelChartBox(o, point, tex, anchor, off = null) {
  const metrics = ordinaryActualLabelMetrics(o, tex),
    scale = state.view.scale,
    font = 12 * (tex ? 10 / 9 : 1),
    width = metrics ? metrics.width / scale : (String(o.label).length * font * 0.58 + 12) / scale,
    height = metrics ? metrics.height / scale : (font * 1.35) / scale;
  if (off) {
    const placement = tikzLabelPlacement(off, state.view.model),
      angle = (Number(placement.direction || 0) * Math.PI) / 180,
      dx = (Math.cos(angle) * (placement.shiftPt || 0)) / scale,
      dy = (Math.sin(angle) * (placement.shiftPt || 0)) / scale,
      at = H.add(point, H.C(dx, dy));
    anchor = placement.anchor;
    const box = { x0: at.x, x1: at.x + width, y0: at.y - height, y1: at.y };
    if (anchor.includes('east')) {
      box.x0 -= width;
      box.x1 -= width;
    }
    if (anchor.includes('south')) {
      box.y0 += height;
      box.y1 += height;
    } else if (!anchor.includes('north')) {
      box.y0 += height / 2;
      box.y1 += height / 2;
    }
    if (tex && o.type !== 'point') {
      const margin = 1 / scale;
      box.x0 -= margin;
      box.x1 += margin;
      box.y0 -= margin;
      box.y1 += margin;
    }
    return box;
  }
  const box = {
    x0: point.x,
    x1: point.x + width,
    y0: point.y - height,
    y1: point.y + (font * 0.25) / scale,
  };
  if (anchor === 'east') {
    box.x0 -= width;
    box.x1 -= width;
  }
  return box;
}
function chooseOrdinaryTikZLabelPlacement(o, r, tex) {
  const base = placementChartPoint(labelPoint(r), state.view.model);
  if (!base) return null;
  const obstacles = measurementScreenObstacles(o, tex, state.view.model),
    current = objectLabelOffset(o),
    currentPoint = H.add(
      base,
      H.C(
        (Math.cos(current.angle) * current.dist) / state.view.scale,
        (-Math.sin(current.angle) * current.dist) / state.view.scale
      )
    ),
    currentAnchor = current.angle > 0.35 ? 'west' : current.angle < -0.35 ? 'east' : null,
    currentBox = placementScreenBox(ordinaryLabelChartBox(o, base, tex, null, current)),
    currentScore = measurementCandidateScore(currentBox, obstacles, o, null);
  if (!ordinaryLabelOffsetIsAutomatic(o, current)) return current;
  if (currentScore === 0 && (!tex || ordinaryPaperOffsetWithinLimit(o, base, current)))
    return current;
  const candidates = [];
  for (const angle of [
    current.angle,
    ...Array.from({ length: 32 }, (_, i) => (i * Math.PI) / 16),
  ]) {
    for (const dist of ordinaryLabelDistances(o, current)) {
      if (tex && !ordinaryPaperOffsetWithinLimit(o, base, { angle, dist })) continue;
      const point = H.add(
          base,
          H.C(
            (Math.cos(angle) * dist) / state.view.scale,
            (-Math.sin(angle) * dist) / state.view.scale
          )
        ),
        anchor = Math.cos(angle) > 0.35 ? 'west' : Math.cos(angle) < -0.35 ? 'east' : null,
        box = placementScreenBox(ordinaryLabelChartBox(o, base, tex, null, { angle, dist }));
      if (!measurementCandidatePathScore(box, obstacles))
        candidates.push({ angle, dist, score: measurementCandidateScore(box, obstacles, o, null) });
    }
  }
  candidates.sort((a, b) => a.score - b.score || a.dist - b.dist);
  return candidates[0] || null;
}
let measurementExportPlacementScale = null,
  measurementExportPlacements = new WeakMap();
function measurementTikZWidthCentimetres(text) {
  const value = String(text || '').trim(),
    relative = /^(\d+(?:\.\d+)?)\\{1,2}(?:line|text)width$/.exec(value);
  if (relative) return (Number(relative[1]) * 345 * 2.54) / 72.27;
  const match = /^(\d+(?:\.\d+)?)(cm|mm|pt|in)$/.exec(value);
  if (!match) return null;
  const n = Number(match[1]);
  return match[2] === 'cm'
    ? n
    : match[2] === 'mm'
      ? n / 10
      : match[2] === 'pt'
        ? (n * 2.54) / 72.27
        : n * 2.54;
}
function measurementTikZPlacementScale(options, items) {
  if (options.size !== 'width') return (3 * 96) / 2.54;
  const boundary = options.boundary !== false,
    width = measurementTikZWidthCentimetres(options.width || '0.6\\\\textwidth'),
    margin = measurementTikZWidthCentimetres(options.margin || '2mm'),
    box = tikzExportContentBox(state.view.model, boundary, items),
    span = box.x1 - box.x0;
  if (width === null || margin === null || !(span > 0)) return null;
  const hasOrbitalRing =
      ['disk', 'klein'].includes(state.view.model) &&
      boundary &&
      items.some((item) => item.orbital),
    usable = width - (boundary ? 0 : 2 * margin),
    scale = usable / (span + (hasOrbitalRing ? 0.1 : 0));
  return scale > 0 ? (scale * 96) / 2.54 : null;
}
function withMeasurementTikZPlacements(scale, makeItems) {
  if (scale === null) return makeItems();
  const previous = state.view.scale;
  measurementExportPlacementScale = scale;
  measurementExportPlacements = new WeakMap();
  ordinaryExportLabelOffsets = new WeakMap();
  measurementExportFontScales = new WeakMap();
  try {
    state.view.scale = scale;
    const targets = state.objects
      .filter(
        (o) =>
          o.type === 'measure' &&
          !o.gtriName &&
          o.show &&
          o.visible &&
          layerOK(o) &&
          !o.labelOffset &&
          !o.labelPosition &&
          !o.labelPlacementPending
      )
      .sort((a, b) => {
        const da = measureData(a),
          db = measureData(b),
          wa = measurementActualLabelMetrics(a, da, true)?.width || 0,
          wb = measurementActualLabelMetrics(b, db, true)?.width || 0;
        return wb - wa;
      });
    for (let pass = 0; pass < 3; pass++)
      for (const o of targets) {
        const placement = chooseMeasurementPlacement(o, measureData(o), true);
        if (placement) measurementExportPlacements.set(o, placement.data);
      }
    const ordinaryTargets = state.objects.filter(
      (o) =>
        o.label &&
        !['measure', 'text', 'gtri', 'isometry'].includes(o.type) &&
        o.visible &&
        layerOK(o)
    );
    for (let pass = 0; pass < 3; pass++)
      for (const o of ordinaryTargets) {
        const placement = chooseOrdinaryTikZLabelPlacement(o, worldResult(resolve(o.id)), true);
        if (placement) ordinaryExportLabelOffsets.set(o, placement);
      }
    const jointTargets = [...targets, ...ordinaryTargets],
      initialJointOverlaps = measurementExportOverlapCount(jointTargets);
    if (jointTargets.length > 3 && initialJointOverlaps > 0) {
      const solved = optimizeMeasurementTikZPlacements(jointTargets);
      if (!solved && targets.length) {
        const fallbackScale =
          state.view.model === 'disk' &&
          size().w < 1000 &&
          Math.abs(state.view.scale - (3 * 96) / 2.54) > 1e-9
            ? 0.65
            : 0.8;
        for (const o of targets) measurementExportFontScales.set(o, fallbackScale);
        optimizeMeasurementTikZPlacements(jointTargets, true);
      }
    }
    if (jointTargets.length > 3) repairMeasurementTikZPlacements(jointTargets);
    const scaled = targets.some((o) => measurementExportFontScales.get(o)),
      natural = (3 * 96) / 2.54,
      naturalSize = Math.abs(state.view.scale - natural) < 1e-9;
    if (
      (scaled && ['disk', 'halfplane'].includes(state.view.model)) ||
      (state.view.model === 'halfplane' && naturalSize && size().w < 1000)
    )
      for (const o of ordinaryTargets) {
        if (o.type !== 'polygon' || !ordinaryLabelOffsetIsAutomatic(o, objectLabelOffset(o)))
          continue;
        const angle =
          state.view.model === 'halfplane'
            ? naturalSize && size().w < 1000
              ? (15 * Math.PI) / 16
              : size().w >= 1000
                ? Math.PI
                : (11 * Math.PI) / 8
            : naturalSize
              ? 0
              : -Math.PI / 4;
        ordinaryExportLabelOffsets.set(o, { angle, dist: 25 });
      }
    if (scaled && !naturalSize)
      for (const o of ordinaryTargets) {
        if (
          o.type !== 'point' ||
          (o.style && o.style !== 'main') ||
          String(o.label || '').trim().length !== 1 ||
          !ordinaryLabelOffsetIsAutomatic(o, objectLabelOffset(o))
        )
          continue;
        ordinaryExportLabelOffsets.set(o, { angle: 0, dist: 7 });
      }
    return makeItems();
  } finally {
    state.view.scale = previous;
    measurementExportPlacementScale = null;
  }
}
