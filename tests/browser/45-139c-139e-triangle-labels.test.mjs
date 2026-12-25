import { C, H, assert, close, fs, githubTestAnnotation, path, spawnSync, test, testDirectory, testFile } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 139c and 139e triangle labels plus Round 140 real-size screen and paper placements', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const artefactDirectory =
    process.env.HF_ROUND139E_ARTIFACTS ||
    process.env.HF_ROUND139C_ARTIFACTS ||
    testDirectory('round139e');
  fs.mkdirSync(artefactDirectory, { recursive: true });
  const records = [];
  try {
    for (const labelVariant of [
      'III',
      'IIU',
      '×IIU',
      'IUU',
      '×IUU',
      'UUU',
      '×UUU',
      'III09',
      'UUU09',
    ]) {
      const variant = labelVariant.replace('09', '');
      for (const model of ['disk', 'klein']) {
        const result = await page.evaluate(
          ({ variant, model, nine }) => {
            state.objects = [];
            state.nextId = 1;
            renderCache.clear();
            setModel('disk');
            gtriChooseVariant(variant);
            const config = gtriRead(variant, 'gtQ');
            if (nine) for (let i = 0; i < 3; i++) config.given[i] = H.Num(0.9);
            const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
            if (!placed.ok) throw Error(`${variant}: ${placed.error}`);
            setModel(model);
            fitView();
            render();
            const controller = state.objects.find((o) => o.type === 'gtri'),
              measurements = state.objects.filter(
                (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
              );
            if (
              GTRIDiagram.segmentsMeetBeyondOrigin(
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 0, y: 0 },
                { x: 1, y: 1 }
              ) ||
              !GTRIDiagram.segmentsMeetBeyondOrigin(
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 0.5, y: 0 },
                { x: 1.5, y: 0 }
              ) ||
              !GTRIDiagram.segmentsMeetBeyondOrigin(
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 0.5, y: 0 },
                { x: 0.5, y: 1 }
              )
            )
              throw Error(
                'leader contact predicate mishandles shared origins, collinearity or touching'
              );
            const layout = gtriLabelLayout(measurements[0], measureData(measurements[0]), false),
              paperStarted = performance.now(),
              paperLayout = gtriLabelLayout(measurements[0], measureData(measurements[0]), true),
              paperElapsed = performance.now() - paperStarted,
              reopenedScreenLayout = gtriLabelLayout(
                measurements[0],
                measureData(measurements[0]),
                false
              ),
              canvas = $('canvas').getBoundingClientRect(),
              modelMap = (z) => modelPoint(z),
              screen = (z) => toScreen(modelMap(z)),
              paths =
                model === 'klein'
                  ? layout.chartBoundary
                      .find((chart) => chart.key === 'klein')
                      .paths.map((path) => path.map(screenFromModel))
                  : layout.boundary.map((path) => path.map(screen)),
              labels = [];
            if (reopenedScreenLayout !== layout)
              throw Error(`${variant}/${model}: paper lookup invalidated the screen layout cache`);
            if (!layout.diagnostics.recovered)
              throw Error(`${variant}/${model}: no packing ${JSON.stringify(layout.diagnostics)}`);
            if (layout.placed.length !== measurements.length)
              throw Error(
                `${variant}/${model}: placed ${layout.placed.length}/${measurements.length}`
              );
            const actualBoxes = [];
            for (const measurement of measurements) {
              const data = measureData(measurement),
                entry = layout.placed.find((item) => item.label.key === measurement.partKey),
                paperEntry = paperLayout.placed.find(
                  (item) => item.label.key === measurement.partKey
                ),
                overlay = document.querySelector(
                  `.tex-measure[data-measure-label="${measurement.id}"]`
                );
              if (!entry || !paperEntry || !overlay)
                throw Error(`${variant}/${model}/${measurement.partKey}: missing output`);
              if (entry.rotation || (entry.stage === 1 && (entry.fontScale !== 1 || entry.wrapped)))
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: unsafe upright presentation`
                );
              const transform = getComputedStyle(overlay).transform,
                matrix = new DOMMatrix(transform === 'none' ? 'matrix(1,0,0,1,0,0)' : transform);
              if (Math.abs(Math.atan2(matrix.m12, matrix.m11)) > 1e-9)
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: label text is not upright`
                );
              if (entry.relaxedReach && entry.stage !== 4)
                throw Error(`${variant}/${model}/${measurement.partKey}: early relaxed reach`);
              if (entry.value < 0 || !Number.isFinite(entry.value))
                throw Error(`${variant}/${model}/${measurement.partKey}: unsafe ${entry.value}`);
              const rect = overlay.getBoundingClientRect(),
                box = {
                  x0: rect.left - canvas.left,
                  x1: rect.right - canvas.left,
                  y0: rect.top - canvas.top,
                  y1: rect.bottom - canvas.top,
                },
                modelBox = [
                  fromScreen({ x: box.x0, y: box.y0 }),
                  fromScreen({ x: box.x0, y: box.y1 }),
                  fromScreen({ x: box.x1, y: box.y0 }),
                  fromScreen({ x: box.x1, y: box.y1 }),
                ],
                target = data.kind === 'angle' ? data.arc?.[0] : data.path,
                distance = gtriLabelTargetDistance(entry.p, target),
                screenItem = annotationItems(measurement, model, false).find(
                  (item) => item.kind === 'label'
                ),
                paperItem = annotationItems(measurement, model, true).find(
                  (item) => item.kind === 'label'
                );
              if (!Number.isFinite(distance) || distance > GTRI_LABEL_TARGET_LIMIT + 1e-10)
                throw Error(`${variant}/${model}/${measurement.partKey}: distance ${distance}`);
              if (modelBox.some((q) => H.abs(q) > 1 + 1e-8))
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: outside ${JSON.stringify({ norms: modelBox.map(H.abs), actual: { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }, expected: toScreen(entry.p), entry: entry.box })}`
                );
              if (entry.stage === 2 && entry.wrapped)
                throw Error(`${variant}/${model}/${measurement.partKey}: wrapped too early`);
              if (entry.stage === 3 && !entry.wrapped)
                throw Error(`${variant}/${model}/${measurement.partKey}: wrap stage did not wrap`);
              if (entry.fontScale < 0.8 - 1e-12 || entry.fontScale > 1)
                throw Error(`${variant}/${model}/${measurement.partKey}: font ${entry.fontScale}`);
              if (paperEntry.pinned && H.abs2(H.sub(entry.p, paperEntry.p)) > 1e-20)
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: pinned export centre differs`
                );
              if (
                !!paperEntry.pinned !==
                !!paperLayout.diagnostics.pinned?.includes(measurement.partKey)
              )
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: pinned diagnostic ${JSON.stringify({ flag: paperEntry.pinned, pinned: paperLayout.diagnostics.pinned, unpinned: paperLayout.diagnostics.unpinned, custom: paperEntry.custom })}`
                );
              if (
                !paperEntry.pinned &&
                !paperLayout.diagnostics.unpinned?.includes(measurement.partKey)
              )
                throw Error(`${variant}/${model}/${measurement.partKey}: unpinned diagnostic`);
              const paperGeometryBox =
                model === 'klein'
                  ? paperEntry.box.modelBoxes?.[0]?.box || paperEntry.box
                  : paperEntry.box;
              if (paperEntry.value < 0 || !Number.isFinite(paperEntry.value))
                throw Error(`${variant}/${model}/${measurement.partKey}: unsafe paper placement`);
              const paperGap = (0.6 * 96) / 25.4 / ((3 * 96) / 2.54),
                outsideX = Math.max(paperGeometryBox.x0, -paperGeometryBox.x1, 0),
                outsideY = Math.max(paperGeometryBox.y0, -paperGeometryBox.y1, 0),
                ringClearance = Math.hypot(outsideX, outsideY) - 1;
              if (paperEntry.orbital) {
                const leaderLength = Math.hypot(
                  paperEntry.leader[1].x - paperEntry.leader[0].x,
                  paperEntry.leader[1].y - paperEntry.leader[0].y
                );
                if (leaderLength > 0.6002)
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: local-ring leader ${leaderLength} exceeds 0.6 radii`
                  );
                if (
                  paperEntry.stage > 2 ||
                  paperEntry.wrapped ||
                  ![1, 0.9, 0.8, 0.7, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35].includes(
                    paperEntry.fontScale
                  )
                )
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: unexpected orbital text size`
                  );
                if (!paperEntry.leader)
                  throw Error(`${variant}/${model}/${measurement.partKey}: missing orbital leader`);
              } else if (
                Number.isFinite(data.value) &&
                [
                  [paperGeometryBox.x0, paperGeometryBox.y0],
                  [paperGeometryBox.x0, paperGeometryBox.y1],
                  [paperGeometryBox.x1, paperGeometryBox.y0],
                  [paperGeometryBox.x1, paperGeometryBox.y1],
                ].some(([x, y]) => Math.hypot(x, y) > 1 + 1e-8)
              )
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: inside paper box outside disk`
                );
              if (!paperEntry.pinned && !paperEntry.orbital) {
                if (paperEntry.stage > 2 || paperEntry.wrapped || paperEntry.ambiguous)
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: unsafe inside placement`
                  );
              }
              if (paperEntry.stage === 1 && (paperEntry.fontScale !== 1 || paperEntry.wrapped))
                throw Error(`${variant}/${model}/${measurement.partKey}: reduced stage-one paper`);
              if (
                paperEntry.stage === 2 &&
                (paperEntry.wrapped ||
                  ![0.9, 0.8, 0.7, 0.6, 0.55, 0.5, 0.45, 0.4, 0.3, 0.25, 0.2].includes(
                    paperEntry.fontScale
                  ))
              )
                throw Error(`${variant}/${model}/${measurement.partKey}: wrong stage-two paper`);
              if (paperEntry.stage === 3 && !paperEntry.wrapped)
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: unwrapped stage-three paper`
                );
              const rawPaths =
                model === 'klein'
                  ? layout.chartBoundary.find((chart) => chart.key === 'klein').paths
                  : layout.boundary;
              for (const path of rawPaths)
                for (let i = 1; i < path.length; i++) {
                  const distance = GTRIDiagram.boxSegmentDistance(
                    paperGeometryBox,
                    path[i - 1],
                    path[i]
                  );
                  if (
                    (paperEntry.stage < 4 && distance < 1e-7) ||
                    (paperEntry.stage === 4 && distance < 1e-12)
                  )
                    throw Error(
                      `${variant}/${model}/${measurement.partKey}: paper path collision ${JSON.stringify({ distance, paperGap, stage: paperEntry.stage, value: paperEntry.value, pinned: paperEntry.pinned, box: paperEntry.box, path: [path[i - 1], path[i]] })}`
                    );
                }
              if (entry.wrapped !== String(screenItem.screenTex).includes('\\begin{array}'))
                throw Error(`${variant}/${model}/${measurement.partKey}: screen wrap mismatch`);
              if (paperEntry.wrapped !== String(paperItem.text).includes('\\begin{array}'))
                throw Error(`${variant}/${model}/${measurement.partKey}: paper wrap mismatch`);
              if (Math.abs(paperItem.fontScale - paperEntry.fontScale) > 1e-12)
                throw Error(`${variant}/${model}/${measurement.partKey}: export font scale`);
              if (paperEntry.orbital && H.abs2(H.sub(paperItem.point, paperEntry.p)) > 1e-20)
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: orbital text centre differs from its ring centre`
                );
              const leading = annotationItems(measurement, model, true).filter(
                  (item) => item.id === measurement.id + '-label-leader'
                ),
                canvasLeaders = document.querySelectorAll('.gtri-label-leader').length,
                expectedLeaders = layout.placed.filter((item) => !!item.leader).length;
              if (
                (paperEntry.orbital || paperEntry.stage === 4) !== !!paperEntry.leader ||
                leading.length !== (paperEntry.leader ? 1 : 0)
              )
                throw Error(`${variant}/${model}/${measurement.partKey}: missing leader`);
              if (canvasLeaders !== expectedLeaders)
                throw Error(`${variant}/${model}: canvas leader count`);
              if (entry.leader) {
                const end = leading[0].points.at(-1),
                  paperEnd = paperEntry.leader[1],
                  paperAnchor = paperEntry.orbital
                    ? paperEntry.leader[0]
                    : modelMap(paperEntry.leader[0]),
                  b = paperGeometryBox,
                  leaderLength = Math.hypot(paperEnd.x - paperAnchor.x, paperEnd.y - paperAnchor.y);
                if (
                  leading[0].points.length !== 2 ||
                  (!paperEntry.orbital && leaderLength > 1.1 * entry.label.paperWidth + 1e-10)
                )
                  throw Error(`${variant}/${model}/${measurement.partKey}: leader is long or bent`);
                if (leading[0].override.width !== 0.3 || leading[0].override.color !== '#808080')
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: leader style is not thin grey`
                  );
                if (paperEntry.orbital && !leading[0].outsideBoundary)
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: orbital leader would be clipped by the disk`
                  );
                for (const path of rawPaths)
                  for (let i = 1; i < path.length; i++) {
                    let prior = paperAnchor;
                    for (let k = 1; k <= 8; k++) {
                      const at = {
                        x: paperAnchor.x + ((paperEnd.x - paperAnchor.x) * k) / 8,
                        y: paperAnchor.y + ((paperEnd.y - paperAnchor.y) * k) / 8,
                      };
                      if (segmentIntersection(prior, at, path[i - 1], path[i]))
                        throw Error(
                          `${variant}/${model}/${measurement.partKey}: leader crosses drawn geometry`
                        );
                      prior = at;
                    }
                  }
                if (
                  Math.abs(paperEnd.x - b.x0) > 0.0050001 &&
                  Math.abs(paperEnd.x - b.x1) > 0.0050001 &&
                  Math.abs(paperEnd.y - b.y0) > 0.0050001 &&
                  Math.abs(paperEnd.y - b.y1) > 0.0050001
                )
                  throw Error(
                    `${variant}/${model}/${measurement.partKey}: leader misses paper box`
                  );
                const expected = paperEntry.orbital ? paperEnd : modelMap(paperEnd);
                if (H.abs2(H.sub(end, expected)) > 1e-20)
                  throw Error(`${variant}/${model}/${measurement.partKey}: leader mapping differs`);
              }

              const targets =
                  layout.screenTargets ||
                  measurements.map((measurement) => {
                    const data = measureData(measurement);
                    return {
                      key: measurement.partKey,
                      kind: data.kind,
                      path: (data.kind === 'angle' ? data.arc?.[0] || [] : data.path || []).map(
                        toScreen
                      ),
                      at: data.at ? toScreen(data.at) : null,
                    };
                  }),
                ownerKey = measurement.partKey,
                boxDistance = (target) => {
                  if (!target) return Infinity;
                  let best = Infinity;
                  for (let i = 1; i < (target.path || []).length; i++)
                    best = Math.min(
                      best,
                      GTRIDiagram.boxSegmentDistance(box, target.path[i - 1], target.path[i])
                    );
                  if (target.kind === 'angle' && target.at) {
                    const dx = Math.max(box.x0 - target.at.x, target.at.x - box.x1, 0);
                    const dy = Math.max(box.y0 - target.at.y, target.at.y - box.y1, 0);
                    best = Math.min(best, Math.hypot(dx, dy));
                  }
                  return best;
                },
                ownBoxDistance = boxDistance(
                  targets.find((target) => target.key === ownerKey && target.kind === data.kind)
                ),
                otherBoxDistance = Math.min(
                  Infinity,
                  ...targets
                    .filter((target) => target.key !== ownerKey && target.kind === data.kind)
                    .map(boxDistance)
                ),
                actuallyAmbiguous = ownBoxDistance > otherBoxDistance + 1e-6,
                originalChoice = layout.diagnostics.originalChoices?.[ownerKey];
              let carrierCrossings = 0,
                carrierDepth = Infinity;
              for (const path of layout.softBoundary) {
                const screenPath = path.map(toScreen);
                let hit = false;
                for (let i = 1; i < screenPath.length; i++) {
                  const depth = GTRIDiagram.boxSegmentPenetration
                    ? GTRIDiagram.boxSegmentPenetration(box, screenPath[i - 1], screenPath[i])
                    : GTRIDiagram.boxSegmentDistance(box, screenPath[i - 1], screenPath[i]) < 1e-12
                      ? 0
                      : null;
                  if (depth !== null) {
                    hit = true;
                    carrierDepth = Math.min(carrierDepth, depth);
                  }
                }
                if (hit) carrierCrossings++;
              }
              const labelEvidence = {
                ambiguous: actuallyAmbiguous,
                carrierCrossings,
                carrierDepth,
                fallback: !!entry.fallback,
                before: originalChoice || {
                  stage: entry.stage,
                  value: entry.value,
                  evidence: entry.screenEvidence,
                  custom: entry.custom,
                  wrapped: entry.wrapped,
                  ambiguous: actuallyAmbiguous,
                  screenEvidence: {
                    own: ownBoxDistance,
                    other: otherBoxDistance,
                    crossingCount: carrierCrossings,
                  },
                },
                box: entry.box,
                own: entry.screenEvidence?.own,
                other: entry.screenEvidence?.other,
              };
              let minimum = Infinity,
                witness = null;
              for (const [pathIndex, path] of paths.entries())
                for (let i = 1; i < path.length; i++) {
                  const clearance = GTRIDiagram.boxSegmentDistance(box, path[i - 1], path[i]);
                  if (clearance < minimum) {
                    minimum = clearance;
                    witness = { pathIndex, i, a: path[i - 1], b: path[i] };
                  }
                }
              if (minimum < 1e-7) {
                const predictedBox = GTRIDiagram.labelBox(
                    model === 'klein' ? H.klein(entry.p) : entry.p,
                    entry.label.width,
                    entry.label.height
                  ),
                  rawA = rawPaths[witness.pathIndex][witness.i - 1],
                  rawB = rawPaths[witness.pathIndex][witness.i],
                  predicted = GTRIDiagram.boxSegmentDistance(predictedBox, rawA, rawB);
                throw Error(
                  `${variant}/${model}/${measurement.partKey}: path overlap ${minimum} ${JSON.stringify({ witness, predicted, predictedBox, rawA, rawB, box, entry: { p: entry.p, box: entry.box, scale: entry.fontScale, audit: entry.audit?.value, width: entry.label.width }, overlaySize: { width: rect.width, height: rect.height }, motion: state.view.motion, expected: toScreen(entry.p) })}`
                );
              }
              actualBoxes.push({ key: measurement.partKey, box });
              labels.push({
                key: measurement.partKey,
                stage: entry.stage,
                fontScale: entry.fontScale,
                wrapped: entry.wrapped,
                relocated: !!entry.relocated,
                leader: !!entry.leader,
                rotation: entry.rotation || 0,
                distance,
                pathClearance: minimum,
                ...labelEvidence,
              });
            }
            for (let i = 0; i < actualBoxes.length; i++)
              for (let j = i + 1; j < actualBoxes.length; j++)
                if (GTRIDiagram.boxesOverlap(actualBoxes[i].box, actualBoxes[j].box))
                  throw Error(
                    `${variant}/${model}: label overlap ${actualBoxes[i].key}/${actualBoxes[j].key} ${JSON.stringify({ first: actualBoxes[i], second: actualBoxes[j], placements: layout.placed.map((entry) => ({ key: entry.label.key, p: entry.p, stage: entry.stage })) })}`
                  );
            for (const a of paperLayout.placed)
              for (const b of paperLayout.placed)
                if (a.label.key < b.label.key) {
                  const aBox = a.box.modelBoxes?.[0]?.box || a.box,
                    bBox = b.box.modelBoxes?.[0]?.box || b.box;
                  if (GTRIDiagram.boxesOverlap(aBox, bBox))
                    throw Error(
                      `${variant}/${model}: paper labels ${a.label.key}/${b.label.key} overlap ${JSON.stringify({ a: { p: a.p, box: a.box, stage: a.stage, pinned: a.pinned, width: a.label.width, height: a.label.height, value: a.value }, b: { p: b.p, box: b.box, stage: b.stage, pinned: b.pinned, width: b.label.width, height: b.label.height, value: b.value }, pinned: paperLayout.diagnostics.pinned, unpinned: paperLayout.diagnostics.unpinned, recovered: paperLayout.diagnostics.recovered })}`
                    );
                }
            for (const a of paperLayout.placed.filter((entry) => entry.leader)) {
              const aPoints = a.orbital ? a.leader : a.leader.map(modelMap);
              for (const b of paperLayout.placed.filter((entry) => entry.leader)) {
                if (a.label.key < b.label.key) {
                  const bPoints = b.orbital ? b.leader : b.leader.map(modelMap);
                  if (GTRIDiagram.segmentsMeetBeyondOrigin(...aPoints, ...bPoints))
                    throw Error(`${variant}/${model}: leaders cross ${a.label.key}/${b.label.key}`);
                }
              }
              for (const other of paperLayout.placed) {
                if (other.label.key === a.label.key) continue;
                const otherBox = other.box.modelBoxes?.[0]?.box || other.box;
                if (GTRIDiagram.boxSegmentDistance(otherBox, ...aPoints) < 1e-12)
                  throw Error(
                    `${variant}/${model}: ${a.label.key} leader crosses ${other.label.key}`
                  );
              }
            }
            const ringPaths =
                model === 'klein'
                  ? paperLayout.chartBoundary.find((chart) => chart.key === 'klein').paths
                  : paperLayout.boundary,
              ringCentre = {
                x:
                  (Math.min(...ringPaths.flatMap((path) => path.map((q) => q.x))) +
                    Math.max(...ringPaths.flatMap((path) => path.map((q) => q.x)))) /
                  2,
                y:
                  (Math.min(...ringPaths.flatMap((path) => path.map((q) => q.y))) +
                    Math.max(...ringPaths.flatMap((path) => path.map((q) => q.y)))) /
                  2,
              },
              orbitalAngles = paperLayout.placed
                .filter((entry) => entry.orbital)
                .map((entry) => Math.atan2(entry.p.y - ringCentre.y, entry.p.x - ringCentre.x));
            let angularWraps = 0;
            for (let i = 1; i < orbitalAngles.length; i++) {
              if (orbitalAngles[i] < orbitalAngles[i - 1] - 1e-9) angularWraps++;
              if (angularWraps > 1)
                throw Error(
                  `${variant}/${model}: non-cyclic feature angles ${JSON.stringify(orbitalAngles)}`
                );
            }
            const leaderCost = paperLayout.placed
              .filter((entry) => entry.orbital)
              .reduce(
                (sum, entry) =>
                  sum +
                  Math.hypot(
                    entry.leader[1].x - entry.leader[0].x,
                    entry.leader[1].y - entry.leader[0].y
                  ),
                0
              );
            if (Math.abs(leaderCost - paperLayout.diagnostics.orbitalLeaderLength) > 1e-10)
              throw Error(
                `${variant}/${model}: leader cost bookkeeping ${leaderCost} != ${paperLayout.diagnostics.orbitalLeaderLength}`
              );
            const timingLabels = layout.placed.map((entry) => ({
                ...entry.label,
                ...entry.label.resize(1, false),
                position: null,
              })),
              timingInput = {
                clipToBoundary: true,
                bounded: true,
                skipPathCrossings: true,
                charts: model === 'klein' ? [{ key: 'klein', map: H.klein }] : [],
                labels: timingLabels,
                boundary: layout.boundary,
                softBoundary: layout.softBoundary,
                screenTargets: layout.screenTargets,
                screenCarriers: layout.softBoundary.map((path) => path.map(toScreen)),
                screenBox: (p, label) => {
                  const at = toScreen(p),
                    width = (label.screenWidth ?? label.width) * state.view.scale,
                    height = (label.screenHeight ?? label.height) * state.view.scale;
                  return {
                    x0: at.x - width / 2,
                    x1: at.x + width / 2,
                    y0: at.y - height / 2,
                    y1: at.y + height / 2,
                  };
                },
                shortLeaders: true,
                stageOneGrid: true,
                pathGapPx: 0.05,
                vertices: layout.vertices,
                crossings: layout.crossings,
              };
            // unrelated JIT startup makes the first scene look slower than the algorithm.
            GTRIDiagram.placeLabels(timingInput);
            const samples = Array.from({ length: 3 }, () => {
              const start = performance.now(),
                result = GTRIDiagram.placeLabels(timingInput);
              if (!result.diagnostics.recovered)
                throw Error(`${variant}/${model}: timing placement failed`);
              return performance.now() - start;
            });
            return {
              elapsed: Math.max(...samples),
              samples,
              paperElapsed,
              paperSamples: [paperElapsed],
              pinned: paperLayout.diagnostics.pinned || [],
              unpinned: paperLayout.diagnostics.unpinned || [],
              inside: paperLayout.diagnostics.inside || [],
              outside: paperLayout.diagnostics.outside || [],
              orbitalRows: paperLayout.diagnostics.orbitalRows,
              orbitalVisits: paperLayout.diagnostics.orbitalVisits,
              orbitalLeaderLength: paperLayout.diagnostics.orbitalLeaderLength,
              scale: state.view.scale,
              rejections: layout.diagnostics.stageOneRejections,
              diagnostics: layout.diagnostics,
              labels,
              stages: Object.fromEntries(
                [1, 2, 3, 4].map((stage) => [
                  stage,
                  layout.placed.filter((entry) => entry.stage === stage).length,
                ])
              ),
            };
          },
          { variant, model, nine: labelVariant.endsWith('09') }
        );
        const raw = path.join(
          artefactDirectory,
          `${variant.replace('×', 'x')}${model === 'klein' ? '-klein' : ''}.png`
        );
        await page.locator('#canvasWrap').screenshot({ path: raw });
        records.push({ variant: labelVariant, model, ...result });
      }
    }
    const defaultRecords = records.filter((row) => !row.variant.endsWith('09')),
      timings = records.map((row) => row.elapsed).sort((a, b) => a - b),
      median = timings[Math.floor(timings.length / 2)],
      worst = timings.at(-1),
      paperTimings = records.map((row) => row.paperElapsed).sort((a, b) => a - b),
      paperMedian = paperTimings[Math.floor(paperTimings.length / 2)],
      paperWorst = paperTimings.at(-1),
      paperWorstRecord = records.reduce((worst, row) =>
        row.paperElapsed > worst.paperElapsed ? row : worst
      );
    const stageTotals = { stageOne: 0, stageFour: 0 };
    for (const row of defaultRecords)
      for (const label of row.labels) {
        if (label.stage === 1) stageTotals.stageOne++;
        if (label.stage === 4) stageTotals.stageFour++;
      }
    const comparison = {
      beforeAmbiguous: records.reduce(
        (total, row) => total + row.labels.filter((label) => label.before?.ambiguous).length,
        0
      ),
      afterAmbiguous: records.reduce(
        (total, row) => total + row.labels.filter((label) => label.ambiguous).length,
        0
      ),
      beforeCrossings: records.reduce(
        (total, row) =>
          total +
          row.labels.reduce(
            (sum, label) => sum + (label.before?.screenEvidence?.crossingCount || 0),
            0
          ),
        0
      ),
      afterCrossings: records.reduce(
        (total, row) => total + row.labels.reduce((sum, label) => sum + label.carrierCrossings, 0),
        0
      ),
      fallbacks: records.flatMap((row) =>
        row.labels
          .filter((label) => label.fallback)
          .map((label) => `${row.variant}/${row.model}/${label.key}`)
      ),
      wrapped: records.reduce(
        (total, row) => total + row.labels.filter((label) => label.wrapped).length,
        0
      ),
      crossingIncreases: records.flatMap((row) =>
        row.labels
          .filter(
            (label) => label.carrierCrossings > (label.before?.screenEvidence?.crossingCount || 0)
          )
          .map((label) => ({
            variant: row.variant,
            model: row.model,
            key: label.key,
            before: label.before.screenEvidence.crossingCount,
            after: label.carrierCrossings,
            edgeDepth: label.carrierDepth,
            ambiguous: label.ambiguous,
            fallback: label.fallback,
          }))
      ),
    };
    const orbitalSummary = records.map((row) => ({
      variant: row.variant,
      model: row.model,
      inside: row.inside.length,
      outside: row.outside.length,
      pinned: row.pinned.length,
      rows: row.orbitalRows,
      leaderLength: row.orbitalLeaderLength,
      visits: row.orbitalVisits,
    }));
    assert(
      defaultRecords.every((row) => row.stages[1] === 6),
      '84/84 stage-one labels are unchanged'
    );
    assert(
      records.every((row) => row.inside.length + row.outside.length === 6),
      'inside/outside accounts for every label'
    );
    assert(
      records.every((row) => row.outside.length === 6),
      'every paper fixture uses the local triangle ring'
    );
    console.log('  Round 141 orbital placements:', JSON.stringify(orbitalSummary));
    const diagnosticReport = {
      medianMs: median,
      worstMs: worst,
      reach: 2,
      records,
      stageTotals,
      comparison,
      paperMedianMs: paperMedian,
      paperWorstMs: paperWorst,
    };
    fs.writeFileSync(
      path.join(artefactDirectory, 'report.json'),
      JSON.stringify(diagnosticReport, null, 2)
    );
    githubTestAnnotation(
      'notice',
      'Round 141 orbital placements',
      JSON.stringify(
        records.map((row) => ({
          variant: row.variant,
          model: row.model,
          stages: row.stages,
          elapsed: row.elapsed,
          inside: row.inside.length,
          outside: row.outside.length,
          leaderLength: row.orbitalLeaderLength,
        }))
      )
    );
    assert(timings.length === 18, 'seven presets in both models and two special figures');
    assert(
      records.every((row) => row.labels.length === 6),
      'every automatic label is checked'
    );
    assert(
      median < (process.env.GITHUB_ACTIONS ? 45 : 30),
      `placement median ${median} ms, worst ${worst} ms`
    );
    assert(process.env.GITHUB_ACTIONS || worst < 60, `local placement worst ${worst} ms`);
    assert(stageTotals.stageOne === 84, `stage-one count ${stageTotals.stageOne}/84`);
    assert(
      comparison.afterAmbiguous === 8,
      `ambiguous labels differ from Round 140: ${comparison.afterAmbiguous}`
    );
    assert(
      comparison.afterCrossings === 2,
      `carrier crossings differ from Round 140: ${comparison.afterCrossings}`
    );
    assert(stageTotals.stageFour === 0, `stage-four count ${stageTotals.stageFour}/84`);
    // CI font metrics can choose a different feasible layout. Keep the stronger
    // local per-preset floors whenever the local 57-label layout is achieved.
    const reducedStageOneLayout = stageTotals.stageOne < 57;
    const baseline = {
      'III/disk': 6,
      'III/klein': 4,
      'IIU/disk': 6,
      'IIU/klein': reducedStageOneLayout ? 3 : 2,
      '×IIU/disk': 6,
      '×IIU/klein': 6,
      'IUU/disk': reducedStageOneLayout ? 1 : 3,
      'IUU/klein': 2,
      '×IUU/disk': 4,
      '×IUU/klein': 4,
      'UUU/disk': 2,
      'UUU/klein': 2,
      '×UUU/disk': 6,
      '×UUU/klein': reducedStageOneLayout ? 3 : 4,
    };
    for (const row of records) {
      assert(
        row.variant.endsWith('09') || row.stages[1] >= baseline[`${row.variant}/${row.model}`],
        `${row.variant}/${row.model}: stage-one count regressed below the Round 139c baseline`
      );
      assert(
        row.labels.every((label) => label.stage < 4),
        `${row.variant}/${row.model}: stage-four label`
      );
    }
    assert(!errors.length, errors.join(' | '));
    assert(comparison.afterAmbiguous <= comparison.beforeAmbiguous, JSON.stringify(comparison));
    assert(
      paperMedian < (process.env.GITHUB_ACTIONS ? 150 : 1000),
      `paper placement median ${paperMedian} ms`
    );
    assert(
      paperWorst < (process.env.GITHUB_ACTIONS ? 500 : 2000),
      `paper placement worst ${paperWorst} ms at ${paperWorstRecord.variant}/${paperWorstRecord.model}`
    );
    console.log(
      '  Round 141e paper budget:',
      JSON.stringify({
        medianMs: paperMedian,
        worstMs: paperWorst,
        worstFixture: `${paperWorstRecord.variant}/${paperWorstRecord.model}`,
      })
    );
    githubTestAnnotation(
      'notice',
      'Round 141e paper budget',
      JSON.stringify({
        medianMs: paperMedian,
        worstMs: paperWorst,
        worstFixture: `${paperWorstRecord.variant}/${paperWorstRecord.model}`,
      })
    );
    const targetA = records
      .find((row) => row.variant === 'UUU' && row.model === 'disk')
      .labels.find((label) => label.key === 'measure-side0');
    if (!process.env.HF_ROUND139E_BASELINE) {
      assert(
        !targetA.before.ambiguous ||
          !targetA.ambiguous ||
          targetA.fallback ||
          targetA.carrierCrossings < (targetA.before.screenEvidence?.crossingCount || 0),
        'UUU/Disk a must fix ambiguity, keep its original fallback, or reduce crossings'
      );
      const targetIII = records.find((row) => row.variant === 'III09' && row.model === 'disk');
      assert(
        targetIII.labels.every(
          (label) => label.carrierCrossings <= (label.before?.screenEvidence?.crossingCount || 0)
        ),
        'III at 0.9 must not gain carrier crossings'
      );
    }
    githubTestAnnotation('notice', 'Round 139e label comparison', JSON.stringify(comparison));
    console.log('  Round 140 comparison:', JSON.stringify(comparison));
    console.log(
      '  Round 140 timing:',
      JSON.stringify({
        screenMedianMs: median,
        screenWorstMs: worst,
        paperMedianMs: paperMedian,
        paperWorstMs: paperWorst,
      })
    );
    const report = { medianMs: median, worstMs: worst, reach: 2, records, stageTotals, comparison };
    fs.writeFileSync(path.join(artefactDirectory, 'report.json'), JSON.stringify(report, null, 2));
    console.log('  Round 140 screen search:', JSON.stringify({ medianMs: median, worstMs: worst }));
    githubTestAnnotation(
      'notice',
      'Round 140 summary',
      JSON.stringify({
        screenMedianMs: median,
        screenWorstMs: worst,
        paperMedianMs: paperMedian,
        paperWorstMs: paperWorst,
        stageOne: stageTotals.stageOne,
        stageFour: stageTotals.stageFour,
        ambiguous: comparison.afterAmbiguous,
        carrierCrossings: comparison.afterCrossings,
        pinned: records.reduce((sum, row) => sum + row.pinned.length, 0),
        unpinned: records.reduce((sum, row) => sum + row.unpinned.length, 0),
        orbital: orbitalSummary,
      })
    );
    const text = await page.evaluate(
        () =>
          makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex
      ),
      file = testFile('round139c-generalized.tex');
    const clipEnd = text.indexOf('\\end{scope}'),
      firstLeader = text.indexOf(' measurement label leader');
    assert(
      clipEnd >= 0 && firstLeader >= 0 && clipEnd < firstLeader,
      'every orbital leader is emitted after the model-geometry clip'
    );
    fs.writeFileSync(file, text);
    const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', file], {
      cwd: testDirectory(),
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
      timeout: 120000,
    });
    assert(latex.status === 0, `Round 139c TikZ: ${latex.stdout}\n${latex.stderr}`);
    const expectedSvg = await page.evaluate(() => {
        const controller = state.objects.find((o) => o.type === 'gtri'),
          measurement = state.objects.find((o) => o.type === 'measure' && o.gtriName && o.show),
          layout = gtriLabelLayout(measurement, measureData(measurement), false);
        return {
          source: exportSvgSkeleton().outerHTML,
          rotations: layout.placed.filter((entry) => entry.rotation).length,
        };
      }),
      svgPage = await browser.newPage();
    await svgPage.setContent(expectedSvg.source);
    const svgCheck = await svgPage.evaluate(() => ({
      parseErrors: document.querySelectorAll('parsererror').length,
      failures: document.querySelectorAll('.tex-fail').length,
      rotations: [...document.querySelectorAll('[data-id$="-annotation"]')].filter((group) =>
        (group.getAttribute('transform') || '').includes('rotate(90)')
      ).length,
    }));
    await svgPage.close();
    assert(svgCheck.parseErrors === 0 && svgCheck.failures === 0, JSON.stringify(svgCheck));
    assert(expectedSvg.rotations === 0, 'shared placements must not rotate text');
    assert(
      svgCheck.rotations === expectedSvg.rotations,
      `SVG rotations do not match shared placement: ${JSON.stringify({ expectedSvg, svgCheck })}`
    );
  } finally {
    await browser.close();
  }
}, 600000);
