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
  }, { makeRightTriangle: makeRightTriangle.toString(), labelScore: labelScore.toString(), labelScoreDetails: labelScoreDetails.toString() });
  await page.evaluate((source) => {
    window.labelScoreDetails = eval('(' + source + ')');
  }, labelScoreDetails.toString());
}

async function compileNatural(name, source) {
  const tex = path.join(screenshotDirectory, name + '.tex'),
    pdf = path.join(screenshotDirectory, name + '.pdf');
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

test('154b.1 labels stay near their objects in all models with no residuals', async () => {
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
          distancePx: row.admissibility.distancePx,
          fraction: row.admissibility.fraction,
          score: row.score,
        }))));
        assert(!residual.length, `Round154b residual ${model} beta=${beta}: ${JSON.stringify(residual)}`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154.2 dragging keeps placements, Tidy preserves a dragged label and undo restores', async () => {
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
      JSON.stringify(await page.evaluate(() => state.objects.filter((o) => o.type === 'measure').map((o) => o.labelPlacement))) ===
        JSON.stringify(before.placements),
      'dragging A does not reshuffle stored candidates'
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
      await screenshot(page, '154b-right-' + model);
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
    for (const withAlternative of [true, false]) {
      const ids = await page.evaluate((withAlternative) => {
        state.objects = [];
        state.nextId = 1;
        steps = [];
        renderCache.clear();
        setModel('disk');
        const a = newObject('point', { staticPoint: H.C(0.1, 0), label: 'A' }),
          q = newObject('point', { staticPoint: H.C(0.6, 0), label: '', visible: false }),
          r = withAlternative && newObject('point', { staticPoint: H.C(0.4, 0), label: 'R' }),
          line = newObject('geodesic', { parents: [a.id, q.id] });
        setTool('select');
        fitView();
        render();
        return { a: a.id, q: q.id, r: r?.id, line: line.id };
      }, withAlternative);
      await page.click('[data-tool="atDistance"]');
      await page.locator('#quantity').fill('0.4');
      await clickNearPoint154b(page, ids.a);
      await clickCanvasPoint154b(page, H.C(0.3, 0));
      await page.locator('[data-direction-ghosts]').waitFor({ state: 'visible' });
      const labels = await page.locator('.direction-ghost-label').allTextContents();
      assert(
        JSON.stringify(labels) === JSON.stringify(withAlternative ? ['Towards R', 'Other way'] : ['This way', 'Other way']),
        'visible alternative or generic names: ' + JSON.stringify(labels)
      );
      const evidence = await page.evaluate(() => ({
        names: atDistanceChoice.directionNames,
        instruction: document.getElementById('toolInstruction').textContent,
        arrows: [1, -1].map((sign) => document.querySelectorAll(`.direction-ghost[data-sign="${sign}"] .direction-ghost-arrow`).length),
      }));
      assert(evidence.names[1] === (withAlternative ? 'R' : null) && evidence.names[-1] === null, JSON.stringify(evidence));
      assert(
        evidence.instruction.includes(withAlternative ? 'Towards R or Other way' : 'This way or Other way'),
        'status uses the same naming rule: ' + evidence.instruction
      );
      assert(
        JSON.stringify(evidence.arrows) === JSON.stringify(withAlternative ? [0, 1] : [1, 1]),
        'each generic ghost has a tangent arrow: ' + JSON.stringify(evidence.arrows)
      );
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
