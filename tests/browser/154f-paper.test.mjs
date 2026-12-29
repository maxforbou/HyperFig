import { H, assert, fs, launchPage, path, root, spawnSync, test, waitForInteraction } from '../lib/harness.mjs';

const out = path.join(root, '.scratch', 'round154f', 'permanent');
const checker = path.join(root, 'tests', 'lib', 'pdf_label_geometry.py');
fs.mkdirSync(out, { recursive: true });

function buildScene(model) {
  state.objects = [];
  state.nextId = 1;
  renderCache.clear();
  setModel(model);
  const A = constructPoint(H.C(-0.45, 0)),
    H0 = constructPoint(H.C(0, 0)),
    B = constructPoint(H.C(0, 0.45));
  A.label = 'A_0';
  H0.label = 'H';
  B.label = 'B';
  B.style = 'accent';
  const poly = newObject('polygon', { parents: [A.id, H0.id, B.id], label: 'P1' });
  [[A, H0], [H0, B], [B, A]].map(([a, b]) => newObject('segment', { parents: [a.id, b.id] }));
  const distance = addMeasurement([H0.id, B.id], 'distance');
  distance.annotateName = true;
  newObject('measure', { parents: [poly.id], mode: 'area', show: true, annotateName: true });
  appSettings.showNewMeasurements = true;
  measureAllPolygonAngles(poly.id);
  fitView();
  render();
}

function canvasGeometry() {
  const canvas = document.getElementById('canvas').getBoundingClientRect(),
    local = (rect) => ({
      x0: rect.left - canvas.left,
      y0: rect.top - canvas.top,
      x1: rect.right - canvas.left,
      y1: rect.bottom - canvas.top,
    }),
    centre = (box) => ({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }),
    distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    rows = [];
  for (const o of state.objects.filter((o) => o.type === 'measure' && o.show)) {
    const d = measureData(o), element = document.querySelector(`[data-measure-label="${o.id}"]`);
    if (!element) throw Error(`${o.id} has no canvas label`);
    const box = local(element.getBoundingClientRect()), c = centre(box),
      own = d.at && placementScreenPoint(d.at, state.view.model),
      other = state.objects.filter((x) => x.type === 'point').map((x) => placementScreenPoint(resolve(x.id).point, state.view.model)),
      paths = d.kind === 'angle' ? angleDecorationPaths(d, annotationPaint(o).marks, usesRightAngleSquare(o, d), false).map((path) => path.map((z) => placementScreenPoint(z, state.view.model))) : [],
      obstacles = measurementScreenObstacles(o, false, state.view.model).paths;
    let arc = Infinity, contact = Infinity;
    for (const path of paths)
      for (let i = 1; i < path.length; i++) arc = Math.min(arc, GTRIDiagram.boxSegmentDistance(box, path[i - 1], path[i]));
    for (const path of obstacles)
      for (let i = 1; i < path.length; i++) contact = Math.min(contact, GTRIDiagram.boxSegmentDistance(box, path[i - 1], path[i]));
    rows.push({
      id: o.id,
      kind: d.kind,
      box,
      own: own ? distance(c, own) : null,
      nearestOther: own ? Math.min(...other.filter((q) => distance(q, own) > 1e-6).map((q) => distance(c, q))) : null,
      arc,
      height: box.y1 - box.y0,
      contact,
    });
  }
  const ordinary = state.objects.filter((o) => o.label && o.type !== 'measure').map((o) => {
    const element = document.querySelector(`#labelLayer .tex-object-label[data-id="${o.id}"]`);
    if (!element) throw Error(`${o.id} has no ordinary canvas label`);
    const box = local(element.getBoundingClientRect()), base = placementScreenPoint(labelPoint(worldResult(resolve(o.id))), state.view.model);
    return { id: o.id, type: o.type, box, pointOffset: distance(centre(box), base), height: box.y1 - box.y0 };
  });
  return { rows, ordinary, canvas: { w: canvas.width, h: canvas.height } };
}

function checkCanvas(report, name) {
  const labels = [...report.rows, ...report.ordinary];
  for (const row of report.rows) {
    if (row.kind === 'angle') {
      assert(row.own < row.nearestOther, `${name} ${row.id} canvas ownership ${row.own} vs ${row.nearestOther}`);
      assert(row.arc <= row.height + 3, `${name} ${row.id} canvas arc gap ${row.arc}/${row.height}`);
    }
    assert(row.contact > 1e-6, `${name} ${row.id} canvas line contact ${row.contact}`);
  }
  for (const row of report.ordinary.filter((row) => row.type === 'point'))
    assert(row.pointOffset <= 1.5 * row.height + 1, `${name} ${row.id} canvas point offset ${row.pointOffset}/${row.height}`);
  for (let i = 0; i < labels.length; i++)
    for (let j = i + 1; j < labels.length; j++)
      assert(
        labels[i].box.x1 <= labels[j].box.x0 ||
          labels[j].box.x1 <= labels[i].box.x0 ||
          labels[i].box.y1 <= labels[j].box.y0 ||
          labels[j].box.y1 <= labels[i].box.y0,
        `${name} canvas overlap ${labels[i].id}/${labels[j].id}`
      );
}

function compileAndCheck(source, stem) {
  fs.writeFileSync(stem + '.picture.tex', source);
  fs.writeFileSync(stem + '.tex', '\\documentclass{article}\\usepackage{tikz,amsmath}\\begin{document}\n' + source + '\n\\end{document}\n');
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', out, stem + '.tex'], { encoding: 'utf8' });
  assert(latex.status === 0, (latex.stdout || latex.stderr).slice(-3000));
  const png = spawnSync('pdftocairo', ['-png', '-singlefile', '-r', '150', stem + '.pdf', stem], { encoding: 'utf8' });
  assert(png.status === 0, png.stderr);
  const checked = spawnSync('python3', [checker, stem + '.pdf'], { encoding: 'utf8' });
  if (checked.status !== 0) {
    const report = checked.stdout ? JSON.parse(checked.stdout)[0] : null;
    assert(false, `${stem}.pdf: ${report ? JSON.stringify({ failures: report.failures, overlaps: report.labelOverlaps }) : checked.stderr}`);
  }
  return JSON.parse(checked.stdout)[0];
}

function shortReport(report) {
  return Object.fromEntries(['o10', 'o11', 'o12'].map((id) => {
    const row = report.labels[id];
    return [id, { own: row.ownDistance, other: row.nearestOtherDistance, arc: row.arcDistance, contacts: row.lineContacts }];
  }));
}

for (const [w, h, model] of [[614, 652, 'disk'], [1440, 900, 'disk'], [614, 652, 'halfplane'], [1440, 900, 'halfplane']])
  test(`154f automatic labels fit canvas and compiled paper in ${model} at ${w}x${h}`, async () => {
    const { browser, page, errors } = await launchPage({ viewport: { width: w, height: h } });
    try {
      await page.evaluate(buildScene, model);
      await waitForInteraction(page);
      const name = `${model}-${w}x${h}`;
      checkCanvas(await page.evaluate(canvasGeometry), name);
      const before = await page.evaluate(() => ({ scene: saveText(), svg: exportSVG() }));
      if (w === 614)
        await page.locator('#canvas').screenshot({ path: path.join(out, `${name}-canvas.jpg`), type: 'jpeg', quality: 90 });
      const reports = [];
      for (const size of ['natural', 'width']) {
        const source = await page.evaluate((size) => makeTikZSources({ output: 'picture', macros: 'inline', size, width: '0.6\\linewidth', boundary: true }).tex, size);
        const stem = path.join(out, `${name}-${size}`), report = compileAndCheck(source, stem);
        reports.push(report);
        console.log(`Round154f ${name} ${size}: ${JSON.stringify(shortReport(report))}`);
        const after = await page.evaluate(() => ({ scene: saveText(), svg: exportSVG() }));
        assert(after.scene === before.scene, `${name} ${size} changes scene JSON`);
        assert(after.svg === before.svg, `${name} ${size} changes SVG`);
      }
      fs.writeFileSync(path.join(out, `metrics-${name}.json`), JSON.stringify(reports, null, 2));
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  }, { timeoutMs: 900000, exclusive: true });

test('154f dragged offsets and positions are byte-stable', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    await page.evaluate(buildScene, 'disk');
    await page.evaluate(() => {
      objectById('o2').labelOffset = { angle: 0.3, dist: 23 };
      objectById('o11').labelPosition = H.C(0.1, -0.1);
      render();
    });
    const sources = () => ({
      scene: saveText(),
      natural: makeTikZSources({ output: 'picture', macros: 'inline', size: 'natural', boundary: true }).tex,
      width: makeTikZSources({ output: 'picture', macros: 'inline', size: 'width', width: '0.6\\linewidth', boundary: true }).tex,
    });
    const before = await page.evaluate(sources), after = await page.evaluate(sources);
    assert(JSON.stringify(after) === JSON.stringify(before), 'dragged offsets and positions remain byte-stable');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 900000, exclusive: true });
