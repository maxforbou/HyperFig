import { H, assert, close, fs, launchPage, path, root, settleView, spawnSync, test, waitForInteraction } from '../lib/harness.mjs';

const screenshotDirectory = path.join(root, '.scratch', 'round154', 'screenshots');
const baselineCommit = '439310a27c9399929f76db3ab7d2a7e19a8c9a2c';
function baselineHtml(file) {
  const source = spawnSync('git', ['show', baselineCommit + ':' + file], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  assert(source.status === 0, source.stderr || 'Cannot read the Round 154 baseline');
  const target = path.join(root, '.scratch', 'round154', 'main-439310a' + (file === 'hypertrig.html' ? '-hypertrig' : '') + '.html');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source.stdout);
  return target;
}
const oldHyperFig = baselineHtml('hyperfig.html');
const oldHyperTrig = baselineHtml('hypertrig.html');

function makeRightTriangle(beta = false) {
  const D = constructPoint(H.C(0, 0)),
    A = constructPoint(H.C(0.62, 0)),
    C = constructPoint(H.C(0, 0.55));
  D.label = 'D';
  A.label = 'A';
  C.label = 'C';
  const polygon = newObject('polygon', { parents: [A.id, C.id, D.id] }),
    segments = [
      [A.id, C.id],
      [C.id, D.id],
      [D.id, A.id],
    ].map((parents) => newObject('segment', { parents })),
    triples = [
      [C, A, D],
      [A, C, D],
      [C, D, A],
    ];
  for (const segment of segments) newObject('measure', { parents: [segment.id], mode: 'length', show: true });
  for (const triple of triples)
    newObject('measure', { parents: triple.map((point) => point.id), mode: 'angle', show: true });
  newObject('measure', { parents: [polygon.id], mode: 'area', show: true });
  if (beta) {
    const B = constructPoint(H.C(-0.35, -0.2));
    B.label = "B'";
    newObject('measure', { parents: [A.id, B.id], mode: 'distance', show: true });
  }
  render();
  return { polygon, segments };
}

function labelScore(o, model) {
  const report = measurementPlacementReport(o, measureData(o), model);
  return report ? measurementCandidateScore(report.box, measurementScreenObstacles(o, false, model), o, measureData(o)) : Infinity;
}
function independentLengthBounds(d, model, point) {
  const path = measurementLengthPlacementPath(d);
  if (!path) return null;
  const screen = path.map((z) => placementScreenPoint(z, model));
  let total = 0,
    nearestPosition = 0,
    distancePx = Infinity;
  for (let i = 1; i < screen.length; i++) {
    const a = screen[i - 1],
      b = screen[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      squared = dx * dx + dy * dy,
      length = Math.hypot(dx, dy),
      t = squared ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared)) : 0,
      distance = Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
    if (distance < distancePx) {
      distancePx = distance;
      nearestPosition = total + t * length;
    }
    total += length;
  }
  return { distancePx, fraction: total ? nearestPosition / total : null };
}
function measurementAllDrawnPaths(owner, model) {
  const ownerData = measureData(owner),
    paths = [],
    own = [];
  for (const x of state.objects) {
    if (!x.visible || !layerOK(x)) continue;
    if ((x.type === 'measure' || x.sourceType === 'measure') && x.show) {
      const data = measureData(x);
      if (data.kind === 'angle') {
        const paint = annotationPaint(x);
        for (const path of angleDecorationPaths(data, paint.marks, usesRightAngleSquare(x, data), false)) {
          const moved = path.map((z) => placementScreenPoint(z, model));
          moved.owner = x.id;
          moved.mark = true;
          paths.push(moved);
        }
      } else if (data.kind === 'area' && data.points) {
        const moved = polygonGeodesicOutline(data.points, 'disk').map((z) => placementScreenPoint(z, model));
        moved.owner = x.id;
        paths.push(moved);
      } else {
        const path = measurementLengthPlacementPath(data);
        if (path) {
          const moved = path.map((z) => placementScreenPoint(z, model));
          moved.owner = x.id;
          if (x.id === owner.id) own.push(moved);
          else paths.push(moved);
        }
      }
      continue;
    }
    const r = resolve(x.id);
    if (!r || r.kind === 'error' || x.type === 'point') continue;
    const branches =
      x.type === 'polygon' && r.points
        ? r.points.map((a, i) => {
            const b = r.points[(i + 1) % r.points.length];
            return H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24);
          })
        : samplesFor(r);
    for (const path of branches) {
      const moved = path.map((z) => placementScreenPoint(z, model));
      moved.owner = x.id;
      const ownLength = ownerData.kind === 'length' && owner.parents.includes(x.id),
        ownDistance =
          ownerData.kind === 'distance' &&
          owner.parents.length === 2 &&
          x.parents?.length === 2 &&
          owner.parents.every((id) => x.parents.includes(id));
      if (ownLength || ownDistance) own.push(moved);
      else paths.push(moved);
    }
  }
  return { paths, own };
}
function independentLabelSide(o, d, report, model) {
  const centre = report.centre;
  if (d.kind === 'area') {
    const outline = polygonGeodesicOutline(d.points, 'disk').map((z) => placementScreenPoint(z, model));
    return pointInDrawnPolygon(centre, outline);
  }
  if (d.kind === 'angle') {
    const points = o.parents.map((id) => resolve(id)?.point);
    if (points.length !== 3 || !points.every(Boolean)) return false;
    const at = H.klein(d.at),
      v0 = H.sub(H.klein(points[0]), at),
      v1 = H.sub(H.klein(points[2]), at),
      z = fromScreen(centre),
      p = H.sub(H.klein(z), at),
      turnAngle = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let a0 = Math.atan2(v0.y, v0.x),
      a1 = Math.atan2(v1.y, v1.x),
      delta = turnAngle(a1 - a0);
    if (o.angleOrder !== 'ccw' && delta > Math.PI) {
      [a0, a1] = [a1, a0];
      delta = 2 * Math.PI - delta;
    }
    const turn = turnAngle(Math.atan2(p.y, p.x) - a0);
    const vertex = placementScreenPoint(d.at, model),
      radius = Math.hypot(centre.x - vertex.x, centre.y - vertex.y);
    if (turn > delta + 1e-9) {
      const polygon = measurementAnglePolygon(o);
      if (!polygon) return false;
      const outline = polygonGeodesicOutline(resolve(polygon.id).points, 'disk').map((z) =>
        placementScreenPoint(z, model)
      );
      let exteriorMarkRadius = 0;
      for (const path of angleDecorationPaths(d, annotationPaint(o).marks, usesRightAngleSquare(o, d), false))
        for (const q of path) {
          const s = placementScreenPoint(q, model);
          exteriorMarkRadius = Math.max(exteriorMarkRadius, Math.hypot(s.x - vertex.x, s.y - vertex.y));
        }
      return radius > exteriorMarkRadius + 1e-9 && !pointInDrawnPolygon(centre, outline);
    }
    let markRadius = 0;
    for (const path of angleDecorationPaths(d, annotationPaint(o).marks, usesRightAngleSquare(o, d), false))
      for (const q of path) {
        const s = placementScreenPoint(q, model);
        markRadius = Math.max(markRadius, Math.hypot(s.x - vertex.x, s.y - vertex.y));
      }
    return radius > markRadius + 1e-9;
  }
  const carrier = d.kind === 'length' ? objectById(o.parents[0]) : null,
    pair = carrier?.parents || (d.kind === 'distance' && o.parents.length === 2 ? o.parents : null);
  if (!pair || pair.length !== 2) return true;
  return state.objects
    .filter((x) => x.type === 'polygon')
    .filter((polygon) =>
      polygon.parents.some((id, i) => {
        const next = polygon.parents[(i + 1) % polygon.parents.length];
        return (id === pair[0] && next === pair[1]) || (id === pair[1] && next === pair[0]);
      })
    )
    .every((polygon) => {
      const outline = polygonGeodesicOutline(resolve(polygon.id).points, 'disk').map((z) =>
        placementScreenPoint(z, model)
      );
      return !pointInDrawnPolygon(centre, outline);
    });
}
function minimumMeasurementBoxPathDistance(box, path) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++)
    best = Math.min(best, GTRIDiagram.boxSegmentDistance(box, path[i - 1], path[i]));
  return best;
}
function labelScoreDetails(o, model) {
  const report = measurementPlacementReport(o, measureData(o), model),
    obstacles = measurementScreenObstacles(o, false, model),
    box = report.box;
  return {
    score: measurementCandidateScore(box, obstacles),
    boxes: obstacles.boxes.filter((other) => measurementBoxesMeet({ x0: box.x0 - 12, x1: box.x1 + 12, y0: box.y0 - 12, y1: box.y1 + 12 }, other)),
    paths: obstacles.paths.filter((path) => measurementBoxHitsPath({ x0: box.x0 - 2, x1: box.x1 + 2, y0: box.y0 - 2, y1: box.y1 + 2 }, path)).map((path) => path.owner),
    points: obstacles.points.filter((q) => box.x0 - 6 <= q.x && q.x <= box.x1 + 6 && box.y0 - 6 <= q.y && q.y <= box.y1 + 6),
  };
}

async function screenshot(page, name) {
  fs.mkdirSync(screenshotDirectory, { recursive: true });
  await page.screenshot({ path: path.join(screenshotDirectory, name + '.jpg'), type: 'jpeg', quality: 80 });
}

async function setHyperTrigIII(page, values = ['pi/3', 'pi/4', 'pi/6']) {
  await page.click('[data-pattern="III"]');
  await page.evaluate(() => clearInputs());
  for (const [i, value] of values.entries()) await page.evaluate(({ i, value }) => GTRIPage.set(i, value), { i, value });
  await page.evaluate(() => GTRIPage.solve());
}

async function installRightTriangle(page) {
  await page.evaluate((sources) => {
    window.makeRightTriangle = eval('(' + sources.makeRightTriangle + ')');
    window.labelScore = eval('(' + sources.labelScore + ')');
    window.independentLengthBounds = eval('(' + sources.independentLengthBounds + ')');
    window.measurementAllDrawnPaths = eval('(' + sources.measurementAllDrawnPaths + ')');
    window.minimumMeasurementBoxPathDistance = eval('(' + sources.minimumMeasurementBoxPathDistance + ')');
    window.independentLabelSide = eval('(' + sources.independentLabelSide + ')');
  }, {
    makeRightTriangle: makeRightTriangle.toString(),
    labelScore: labelScore.toString(),
    independentLengthBounds: independentLengthBounds.toString(),
    measurementAllDrawnPaths: measurementAllDrawnPaths.toString(),
    minimumMeasurementBoxPathDistance: minimumMeasurementBoxPathDistance.toString(),
    independentLabelSide: independentLabelSide.toString(),
  });
  await page.evaluate((source) => {
    window.labelScoreDetails = eval('(' + source + ')');
  }, labelScoreDetails.toString());
}

async function compileNatural(name, source) {
  const tex = path.join(screenshotDirectory, name + '.tex'),
    pdf = path.join(screenshotDirectory, name + '.pdf');
  fs.mkdirSync(screenshotDirectory, { recursive: true });
  fs.writeFileSync(tex, source);
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', tex], {
    cwd: screenshotDirectory,
    encoding: 'utf8',
  });
  assert(latex.status === 0, name + ': ' + (latex.stdout || latex.stderr).slice(-3000));
  const png = spawnSync('pdftocairo', ['-png', '-singlefile', '-r', '110', pdf, path.join(screenshotDirectory, name)], {
    encoding: 'utf8',
  });
  assert(png.status === 0, png.stderr);
}

test('154b.1 labels stay near their objects in all models with residuals reported', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  const disjoint = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  try {
    for (const beta of [false, true]) {
      await page.evaluate((beta) => {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        state.theme = 'light';
        makeRightTriangle(beta);
      }, beta);
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const report = await page.evaluate((model) => {
          setModel(model);
          render();
          const canvas = document.getElementById('canvas').getBoundingClientRect().toJSON();
          return {
            canvas,
            rows: state.objects.filter((o) => o.type === 'measure').map((o) => {
              const d = measureData(o),
                item = annotationItems(o, model, true).find((item) => item.kind === 'label'),
                expected = measurementLabelPoint(o, d, model, true),
                admissibility = measurementPlacementReport(o, d, model);
              return {
                id: o.id,
                kind: d.kind,
                value: d.value,
                score: labelScore(o, model),
                point: item.point,
                expected,
                anchor: item.anchor,
                admissibility,
                independentLength: d.kind === 'length' ? independentLengthBounds(d, model, admissibility.point) : null,
                details: labelScoreDetails(o, model),
                box: document.querySelector(`[data-measure-label="${o.id}"]`)?.getBoundingClientRect().toJSON(),
              };
            }),
            points: state.objects.filter((o) => o.type === 'point' && o.visible && layerOK(o)).map((o) => ({
              id: o.id,
              box: document.querySelector(`.point[data-id="${o.id}"]`)?.getBoundingClientRect().toJSON(),
            })),
          };
        }, model);
        for (const row of report.rows) {
          close(row.point.x, row.expected.x, 1e-12, model + ' TikZ x');
          close(row.point.y, row.expected.y, 1e-12, model + ' TikZ y');
          assert(['base west', 'base east'].includes(row.anchor), row.anchor);
          assert(row.admissibility?.admissible, `${model} ${row.id} violates its object/canvas bound: ${JSON.stringify(row.admissibility)}`);
          if (row.independentLength) {
            assert(row.independentLength.distancePx <= 25.5 + 1e-9, `${model} ${row.id} curved-path distance: ${row.independentLength.distancePx}`);
            assert(
              row.independentLength.fraction >= 0.2 - 1e-12 && row.independentLength.fraction <= 0.8 + 1e-12,
              `${model} ${row.id} curved-path fraction: ${row.independentLength.fraction}`
            );
          }
          assert(row.box, `${model} ${row.id} has a typeset label box`);
          assert(
            row.box.left >= report.canvas.left && row.box.top >= report.canvas.top &&
              row.box.right <= report.canvas.right && row.box.bottom <= report.canvas.bottom,
            `${model} ${row.id} leaves the canvas: ${JSON.stringify({ box: row.box, canvas: report.canvas })}`
          );
          for (const other of report.rows)
            if (other.id > row.id)
              assert(disjoint(row.box, other.box), `${model} ${row.id} overlaps ${other.id}`);
          for (const point of report.points)
            if (point.box)
              assert(disjoint(row.box, point.box), `${model} ${row.id} covers point ${point.id}`);
        }
        const residual = report.rows.filter((row) => row.score > 0);
        console.log('Round154b distances ' + model + ' beta=' + beta + ': ' + JSON.stringify(report.rows.map((row) => ({
          id: row.id,
          kind: row.kind,
          distancePx: row.independentLength?.distancePx ?? row.admissibility.distancePx,
          fraction: row.independentLength?.fraction ?? row.admissibility.fraction,
          score: row.score,
        }))));
        if (residual.length) console.log(`Round154d label residuals ${model} beta=${beta}: ${JSON.stringify(residual.map((row) => ({ id: row.id, score: row.score })))}`);
      }
    }
    const obstacles = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      steps = [];
      renderCache.clear();
      setModel('disk');
      const a = newObject('point', { staticPoint: H.C(-0.4, 0), label: 'A' }),
        b = newObject('point', { staticPoint: H.C(0.4, 0), label: 'B' }),
        c = newObject('point', { staticPoint: H.C(0, 0.3), label: 'C' }),
        d = newObject('point', { staticPoint: H.C(0, -0.3), label: 'D' }),
        e = newObject('point', { staticPoint: H.C(-0.2, 0), label: 'E' }),
        f = newObject('point', { staticPoint: H.C(0.2, 0), label: 'F' }),
        incident = newObject('geodesic', { parents: [a.id, d.id] }),
        measured = newObject('segment', { parents: [a.id, b.id] }),
        collinear = newObject('segment', { parents: [e.id, f.id] }),
        angle = newObject('measure', { parents: [b.id, a.id, c.id], mode: 'angle', show: true }),
        length = newObject('measure', { parents: [measured.id], mode: 'length', show: true });
      fitView();
      render();
      return {
        incident: incident.id,
        measured: measured.id,
        collinear: collinear.id,
        angleOwners: measurementScreenObstacles(angle, false, 'disk').paths.map((path) => path.owner),
        lengthOwners: measurementScreenObstacles(length, false, 'disk').paths.map((path) => path.owner),
      };
    });
    assert(obstacles.angleOwners.includes(obstacles.incident), 'incident non-parent geodesic remains an angle obstacle');
    assert(obstacles.angleOwners.includes(obstacles.measured), 'the measured angle side remains an obstacle');
    assert(obstacles.lengthOwners.includes(obstacles.collinear), 'distinct collinear segment remains a length obstacle');
    assert(!obstacles.lengthOwners.includes(obstacles.measured), 'the directly measured parent is not its own obstacle');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154d.1 labels stay on the correct side with 154c residuals reported', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  try {
    for (const beta of [false, true]) {
      await page.evaluate((beta) => {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        state.theme = 'light';
        makeRightTriangle(beta);
      }, beta);
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const rows = await page.evaluate((model) => {
          setModel(model);
          render();
          const canvasElement = document.getElementById('canvas'),
            canvas = canvasElement.getBoundingClientRect(),
            annotations = [...canvasElement.querySelectorAll('path.annotation')].map((element) => ({
              element,
              length: element.getTotalLength(),
            }));
          function renderedAnnotationHits(box) {
            const hits = [];
            for (const { element, length } of annotations) {
              if (!(length > 0)) continue;
              const ctm = element.getScreenCTM();
              if (!ctm) continue;
              const step = Math.max(0.5, length / 6000);
              let hit = false;
              for (let at = 0; at <= length && !hit; at += step) {
                const p = element.getPointAtLength(at),
                  x = p.x * ctm.a + p.y * ctm.c + ctm.e - canvas.left,
                  y = p.x * ctm.b + p.y * ctm.d + ctm.f - canvas.top;
                hit = box.x0 <= x && x <= box.x1 && box.y0 <= y && y <= box.y1;
              }
              if (hit) hits.push(element.getAttribute('d').slice(0, 60));
            }
            return hits;
          }
          return state.objects.filter((o) => o.type === 'measure').map((o) => {
            const d = measureData(o),
              report = measurementPlacementReport(o, d, model),
              { paths, own } = measurementAllDrawnPaths(o, model),
              box = report.box,
              clearanceBox = { x0: box.x0 - 2, x1: box.x1 + 2, y0: box.y0 - 2, y1: box.y1 + 2 },
              element = document.querySelector(`[data-measure-label="${o.id}"]`).getBoundingClientRect(),
              dom = {
                x0: element.left - canvas.left,
                x1: element.right - canvas.left,
                y0: element.top - canvas.top,
                y1: element.bottom - canvas.top,
              };
            return {
              id: o.id,
              kind: d.kind,
              admissible: report.admissible,
              correctSide: report.correctSide,
              independentSide: independentLabelSide(o, d, report, model),
              ownMark: d.kind !== 'angle' || paths.some((path) => path.owner === o.id && path.mark),
              ownOutline: d.kind !== 'area' || paths.some((path) => path.owner === o.id),
              ownSides:
                d.kind !== 'angle' ||
                [
                  [o.parents[0], o.parents[1]],
                  [o.parents[1], o.parents[2]],
                ].every((pair) =>
                  state.objects.some(
                    (x) =>
                      x.parents?.length === 2 &&
                      pair.every((id) => x.parents.includes(id)) &&
                      paths.some((path) => path.owner === x.id)
                  )
                ),
              hits: paths.filter((path) => measurementBoxHitsPath(clearanceBox, path)).map((path) => path.owner),
              domHits: paths.filter((path) => minimumMeasurementBoxPathDistance(dom, path) <= 1e-10).map((path) => path.owner),
              svgHits: renderedAnnotationHits(dom),
              ownDistances: own.map((path) => minimumMeasurementBoxPathDistance(box, path)),
              domOwnDistances: own.map((path) => minimumMeasurementBoxPathDistance(dom, path)),
            };
          });
        }, model);
        for (const row of rows) {
          assert(row.admissible, `${model} ${row.id} is inadmissible`);
          assert(row.correctSide && row.independentSide, `${model} ${row.id} is on the wrong side`);
          assert(row.ownMark, `${model} ${row.id} does not include its own angle mark in the check`);
          assert(row.ownOutline, `${model} ${row.id} does not include its own area outline in the check`);
          assert(row.ownSides, `${model} ${row.id} does not include both angle sides in the check`);
          for (const distance of row.ownDistances)
            assert(distance > 2 - 1e-9, `${model} ${row.id} own-segment estimated gap ${distance}`);
          for (const distance of row.domOwnDistances)
            assert(distance > 1e-9, `${model} ${row.id} own-segment actual gap ${distance}`);
        }
        console.log('Round154d clearance ' + model + ' beta=' + beta + ': ' + JSON.stringify(rows.map((row) => ({
          id: row.id,
          correctSide: row.independentSide ? 'yes' : 'no',
          residual: row.hits.length + row.domHits.length + row.svgHits.length,
          contacts: [...new Set([...row.hits, ...row.domHits, ...row.svgHits])],
          minimumOwnGap: row.ownDistances.length ? Math.min(...row.ownDistances) : null,
        }))));
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154.2 dragging recomputes values, Tidy preserves a dragged label and undo restores', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  try {
    await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      makeRightTriangle(false);
    });
    const before = await page.evaluate(() => {
      const A = state.objects.find((o) => o.label === 'A');
      return { id: A.id, placements: state.objects.filter((o) => o.type === 'measure').map((o) => o.labelPlacement) };
    });
    const from = await page.evaluate((id) => {
      const p = toScreen(resolve(id).point),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x - 4, y: r.top + p.y + 4 };
    }, before.id);
    const to = await page.evaluate(() => {
      const p = toScreen(H.C(0.2, 0.15)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await waitForInteraction(page);
    assert(
      JSON.stringify(await page.evaluate(() => state.objects.filter((o) => o.type === 'measure').map((o) => o.labelPlacement))) !==
        JSON.stringify(before.placements),
      'dragging A recomputes labels whose values changed'
    );
    const first = await page.evaluate(() => state.objects.find((o) => o.type === 'measure').id);
    await settleView(page);
    const box = await page.locator(`[data-measure-label="${first}"]`).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 95, box.y + 45, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction((id) => objectById(id).labelOffset && !objectById(id).labelPlacement, first);
    const dragged = await page.evaluate((id) => objectById(id).labelOffset, first);
    const historyBefore = await page.evaluate(() => history.length);
    await page.click('#menuBtn-edit');
    await page.click('#tidyLabelsBtn');
    assert((await page.evaluate(() => history.length)) === historyBefore + 1, 'Tidy is one undo step');
    assert(
      JSON.stringify(await page.evaluate((id) => objectById(id).labelOffset, first)) === JSON.stringify(dragged),
      'dragged label keeps its position'
    );
    await page.click('#undoBtn');
    assert(
      JSON.stringify(await page.evaluate((id) => objectById(id).labelOffset, first)) === JSON.stringify(dragged),
      'undo restores the dragged offset'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154.3 a saved main-era scene keeps byte-for-byte label anchors', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  const oldPage = await browser.newPage();
  try {
    await oldPage.goto('file://' + oldHyperFig);
    await oldPage.waitForFunction(() => window.HyperFig?.state);
    await installRightTriangle(oldPage);
    const saved = await oldPage.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      const a = constructPoint(H.C(0, 0)),
        b = constructPoint(H.C(0.62, 0)),
        segment = newObject('segment', { parents: [a.id, b.id] });
      newObject('measure', { parents: [segment.id], mode: 'length', show: true });
      render();
      const text = saveText(), positions = {};
      for (const model of MODEL_ORDER) {
        loadScene(text);
        setModel(model);
        positions[model] = state.objects.filter((o) => o.type === 'measure').map((o) => measurementLabelPoint(o, measureData(o), model, false));
      }
      return { text, positions };
    });
    for (const model of ['disk', 'halfplane', 'band', 'klein']) {
      const positions = await page.evaluate(({ text, model }) => {
        loadScene(text);
        setModel(model);
        return state.objects.filter((o) => o.type === 'measure').map((o) => measurementLabelPoint(o, measureData(o), model, false));
      }, { text: saved.text, model });
      assert(
        JSON.stringify(positions) === JSON.stringify(saved.positions[model]),
        model + ' legacy anchors changed: ' + JSON.stringify({ before: saved.positions[model], after: positions })
      );
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await oldPage.close();
    await browser.close();
  }
});

test('154.4 sixty measurements stay bounded and before/after artifacts are written', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  const oldPage = await browser.newPage();
  try {
    const speed = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      const created = performance.now();
      for (let i = 0; i < 60; i++) {
        const a = constructPoint(H.C(-0.8 + (i % 10) * 0.17, -0.7 + Math.floor(i / 10) * 0.23)),
          b = constructPoint(H.C(-0.73 + (i % 10) * 0.17, -0.63 + Math.floor(i / 10) * 0.23)),
          segment = newObject('segment', { parents: [a.id, b.id] });
        newObject('measure', { parents: [segment.id], mode: 'length', show: true });
      }
      const creationMs = performance.now() - created,
        before = performance.now();
      render();
      return { creationMs, renderMs: performance.now() - before, measurements: state.objects.filter((o) => o.type === 'measure').length };
    });
    assert(speed.measurements === 60, JSON.stringify(speed));
    console.log('Round154 speed: ' + JSON.stringify(speed));
    await oldPage.goto('file://' + oldHyperFig);
    await oldPage.waitForFunction(() => window.HyperFig?.state);
    await installRightTriangle(oldPage);
    for (const model of ['disk', 'halfplane', 'band', 'klein']) {
      await oldPage.evaluate((model) => {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        makeRightTriangle(false);
        setModel(model);
        render();
      }, model);
      await screenshot(oldPage, '154-right-before-' + model);
      await page.evaluate((model) => {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        makeRightTriangle(false);
        state.theme = 'light';
        setModel(model);
        render();
      }, model);
      await screenshot(page, '154d-right-' + model);
    }
    const beforeTex = await oldPage.evaluate(() => makeTikZSources({ output: 'standalone', macros: 'inline', size: 'natural', boundary: true }).tex),
      afterTex = await page.evaluate(() => makeTikZSources({ output: 'standalone', macros: 'inline', size: 'natural', boundary: true }).tex);
    await compileNatural('154-right-before-natural', beforeTex);
    await compileNatural('154-right-after-natural', afterTex);
    await oldPage.goto('file://' + oldHyperTrig);
    await oldPage.waitForFunction(() => window.GTRIPage);
    await setHyperTrigIII(oldPage);
    await screenshot(oldPage, '154-hypertrig-iii-before');
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.waitForFunction(() => window.GTRIPage);
    await setHyperTrigIII(page);
    await screenshot(page, '154-hypertrig-iii-after');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await oldPage.close();
    await browser.close();
  }
});

test('154.5 HyperTrig angle boxes clear both adjacent sides including right angles', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    for (const testCase of [
      { values: ['pi/3', 'pi/4', 'pi/6', null, null, null], name: 'iii' },
      { values: [null, null, 'pi/2', 'acosh(2)', 'log(2)', null], name: 'right' },
      { values: [0, 0.8, null, 0.9, null, null], name: 'ideal' },
      { values: ['acosh(2)', 'log(2)', 1.1, null, null, null], name: 'ultraparallel' },
    ]) {
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(() => window.GTRIPage);
      await page.click(`[data-pattern="${testCase.name === 'ultraparallel' ? 'UUU' : 'III'}"]`);
      await page.evaluate(() => clearInputs());
      for (const [i, value] of testCase.values.entries())
        if (value !== null) await page.evaluate(({ i, value }) => GTRIPage.set(i, value), { i, value });
      await page.evaluate(() => GTRIPage.solve());
      const report = await page.evaluate(() => {
        const f = currentFigure, rows = [];
        for (let k = 0; k < 3; k++) {
          if (f.pattern[k] !== 'I') continue;
          const at = angleLabelPoint(f, k, 'poincare', .0625, { scale: 151.1811, fontSize: 10.6667 }),
            text = String(displayFigureTexts(f)[vertexNames[k]]),
            width = (text.length * 10.6667 * .38 + 4) / 151.1811,
            height = 10.6667 * 1.35 / 151.1811,
            box = { x0: at.x - width / 2, x1: at.x + width / 2, y0: at.y - height / 2, y1: at.y + height / 2 },
            hits = [];
          for (const side of f.sides) {
            const ends = [side.a, side.b], end = ends.findIndex((q) => q && Math.hypot(q.x - f.points[k].x, q.y - f.points[k].y) < 1e-8);
            if (end < 0) continue;
            const path = geoSamples(f.geodesics[side.line], side.a, side.b, 64);
            for (let i = 1; i < path.length; i++) if (GTRIDiagram.boxSegmentDistance(box, path[i - 1], path[i]) <= 1e-9) hits.push(side.line);
          }
          rows.push({ k, hits });
        }
        return rows;
      });
      assert(report.every((row) => !row.hits.length), testCase.name + ': ' + JSON.stringify(report));
      if (testCase.name === 'iii' || testCase.name === 'right')
        await compileNatural('154-hypertrig-' + testCase.name, await page.evaluate(() => tikz(currentFigure, 0)));
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

async function clickCanvasPoint154b(page, z) {
  const at = await page.evaluate((z) => {
    const p = toScreen(z), r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, z);
  await page.mouse.click(at.x, at.y);
}
async function clickNearPoint154b(page, id) {
  const at = await page.evaluate((id) => {
    const p = toScreen(resolve(id).point), r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y - 5 };
  }, id);
  await page.mouse.click(at.x, at.y);
}

test('154b.6 at-distance ghosts use visible on-axis names or generic arrows', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    for (const alternativeSide of [1, -1, 0]) {
      const ids = await page.evaluate((alternativeSide) => {
        state.objects = [];
        state.nextId = 1;
        steps = [];
        renderCache.clear();
        setModel('disk');
        const a = newObject('point', { staticPoint: H.C(0.1, 0), label: 'A' }),
          q = newObject('point', { staticPoint: H.C(0.6, 0), label: '', visible: false }),
          r = alternativeSide && newObject('point', { staticPoint: H.C(0.4 * alternativeSide, 0), label: 'R' }),
          line = newObject('geodesic', { parents: [a.id, q.id] });
        setTool('select');
        fitView();
        render();
        return { a: a.id, q: q.id, r: r?.id, line: line.id };
      }, alternativeSide);
      await page.click('[data-tool="atDistance"]');
      await page.locator('#quantity').fill('0.4');
      await clickNearPoint154b(page, ids.a);
      await clickCanvasPoint154b(page, H.C(0.3, 0));
      await page.locator('[data-direction-ghosts]').waitFor({ state: 'visible' });
      const expectedLabels = alternativeSide
          ? alternativeSide > 0
            ? ['Towards R', 'Other way']
            : ['This way', 'Towards R']
          : ['This way', 'Other way'],
        labels = await page.locator('.direction-ghost-label').allTextContents();
      assert(
        JSON.stringify(labels) === JSON.stringify(expectedLabels),
        'visible alternative or generic names: ' + JSON.stringify(labels)
      );
      const evidence = await page.evaluate(() => ({
        names: atDistanceChoice.directionNames,
        instruction: document.getElementById('toolInstruction').textContent,
        arrows: [1, -1].map((sign) => document.querySelectorAll(`.direction-ghost[data-sign="${sign}"] .direction-ghost-arrow`).length),
        rotations: [1, -1].map((sign) => document.querySelector(`.direction-ghost[data-sign="${sign}"] .direction-ghost-arrow path`)?.getAttribute('transform') || null),
      }));
      assert(
        evidence.names[1] === (alternativeSide > 0 ? 'R' : null) &&
          evidence.names[-1] === (alternativeSide < 0 ? 'R' : null),
        JSON.stringify(evidence)
      );
      assert(
        evidence.instruction.includes(expectedLabels.join(' or ')),
        'status uses the same naming rule: ' + evidence.instruction
      );
      const expectedArrows = alternativeSide ? (alternativeSide > 0 ? [0, 1] : [1, 0]) : [1, 1];
      assert(
        JSON.stringify(evidence.arrows) === JSON.stringify(expectedArrows),
        'each generic ghost has a tangent arrow: ' + JSON.stringify(evidence.arrows)
      );
      for (const sign of [1, -1]) {
        if (evidence.names[sign]) continue;
        const transform = evidence.rotations[sign > 0 ? 0 : 1],
          match = /^rotate\((-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\)$/i.exec(transform || '');
        assert(match, 'generic arrow has a numeric rotation: ' + transform);
        const expected = sign > 0 ? 0 : 180,
          error = Math.abs((((Number(match[1]) - expected) % 360) + 540) % 360 - 180);
        assert(error < 1e-8, `sign ${sign} arrow rotation ${match[1]} should be ${expected}`);
      }
      await page.keyboard.press('Escape');
      await waitForInteraction(page);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154b.7 Reset restores the same valid automatic placement', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  await installRightTriangle(page);
  try {
    await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      makeRightTriangle(false);
    });
    const before = await page.evaluate(() => objectById('o11').labelPlacement);
    await settleView(page);
    const selector = '[data-measure-label="o11"]',
      box = await page.locator(selector).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 70, box.y + 30, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction(() => objectById('o11').labelOffset && !objectById('o11').labelPlacement);
    await page.locator(selector).dblclick();
    await waitForInteraction(page);
    const after = await page.evaluate(() => objectById('o11').labelPlacement);
    assert(JSON.stringify(after) === JSON.stringify(before), 'valid automatic placement is reused exactly');
    assert(!('refined' in after) && !('viewScale' in after), 'refinement metadata is not serialized');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
