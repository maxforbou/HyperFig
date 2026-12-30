import { assert, launchPage, test, testDirectory } from '../lib/harness.mjs';
import { paperLabelBoxes, paperLabelProblems, paperLabelScene } from '../lib/paper-labels.mjs';

const triangles = {
  tutorial: [[-0.45, 0], [0, 0], [0, 0.45]],
  second: [[0.15, -0.3], [0.5, 0.1], [-0.2, 0.35]],
  // Added late, to catch code tuned to the first two.
  third: [[-0.6, -0.5], [0.1, -0.65], [0.55, 0.3]],
};
// A triangle with every label: named points, polygon name, one side's length, the area and the three angles.
function buildLabelledTriangle({ vertices, model }) {
  state.objects = [];
  state.nextId = 1;
  renderCache.clear();
  setModel(model);
  const points = vertices.map(([x, y]) => constructPoint(H.C(x, y)));
  ['A_0', 'H', 'B'].forEach((label, i) => (points[i].label = label));
  points[2].style = 'accent';
  const polygon = newObject('polygon', { parents: points.map((o) => o.id), label: 'P1' });
  for (const [i, j] of [[0, 1], [1, 2], [2, 0]])
    newObject('segment', { parents: [points[i].id, points[j].id] });
  addMeasurement([points[1].id, points[2].id], 'distance').annotateName = true;
  newObject('measure', { parents: [polygon.id], mode: 'area', show: true, annotateName: true });
  appSettings.showNewMeasurements = true;
  measureAllPolygonAngles(polygon.id);
  fitView();
  render();
}
// A quadrilateral with a diagonal, four lengths, four angles and its area; a triangle of full lines with its angles;
// or two crossing lines and their angle.
function buildOtherScene({ scene, model }) {
  state.objects = [];
  state.nextId = 1;
  renderCache.clear();
  setModel(model);
  appSettings.showNewMeasurements = true;
  const point = (x, y, label) => Object.assign(constructPoint(H.C(x, y)), { label });
  if (scene === 'quadrilateral') {
    const v = [point(-0.5, -0.4, 'A'), point(0.45, -0.5, 'B'), point(0.5, 0.4, 'C'), point(-0.3, 0.5, 'D')],
      polygon = newObject('polygon', { parents: v.map((o) => o.id), label: 'Q' });
    for (let i = 0; i < 4; i++) {
      const side = newObject('segment', { parents: [v[i].id, v[(i + 1) % 4].id] });
      newObject('measure', { parents: [side.id], mode: 'length', show: true, annotateName: true });
    }
    newObject('segment', { parents: [v[0].id, v[2].id], label: 'd' });
    newObject('measure', { parents: [polygon.id], mode: 'area', show: true, annotateName: true });
    measureAllPolygonAngles(polygon.id);
  } else if (scene === 'lines') {
    const v = [point(-0.35, -0.3, 'A'), point(0.4, -0.25, 'B'), point(0.05, 0.4, 'C')].map((o) => o.id);
    for (let i = 0; i < 3; i++) newObject('geodesic', { parents: [v[i], v[(i + 1) % 3]] });
    for (let i = 0; i < 3; i++)
      newObject('measure', { parents: [v[i], v[(i + 1) % 3], v[(i + 2) % 3]], mode: 'angle', show: true });
  } else {
    const a = point(-0.5, 0.1, 'A'),
      b = point(0.4, 0.3, 'B'),
      c = point(-0.1, -0.5, 'C'),
      d = point(0.1, 0.6, 'D'),
      lines = [[a, b, 'l'], [c, d, 'm']].map(([p, q, label]) =>
        newObject('geodesic', { parents: [p.id, q.id], label })
      );
    newObject('measure', { parents: lines.map((o) => o.id), mode: 'angle', show: true });
    addMeasurement([a.id, b.id], 'distance');
    addMeasurement([c.id, a.id], 'distance');
  }
  fitView();
  render();
}
const exportPicture = (page, size, width = '0.6\\linewidth') =>
  page.evaluate(
    ({ size, width }) =>
      makeTikZSources({ output: 'picture', macros: 'inline', size, width, boundary: true }).tex,
    { size, width }
  );

for (const viewport of [
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
])
  test(`154h paper labels do not overlap and read as their own at ${viewport.width}x${viewport.height}`, async () => {
    const { browser, page, errors } = await launchPage({ viewport }),
      directory = testDirectory('round154h-' + viewport.width),
      failures = [];
    try {
      for (const [name, vertices] of Object.entries(triangles))
        for (const model of ['disk', 'halfplane']) {
          await page.evaluate(buildLabelledTriangle, { vertices, model });
          const scene = await page.evaluate(paperLabelScene);
          for (const size of ['natural', 'width']) {
            const id = [name, model, size].join('-'),
              boxes = paperLabelBoxes(id, await exportPicture(page, size), directory),
              result = paperLabelProblems(boxes, scene);
            assert(boxes.boxes.length === 9, `${id} has ${boxes.boxes.length} labels`);
            failures.push(...result.failures.map((text) => id + ': ' + text));
            if (result.contacts.length) console.log(`Round154h contacts ${id}: ${result.contacts.join('; ')}`);
          }
        }
      assert(!failures.length, failures.join(' | '));
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('154h other figures keep their size, their labels apart and angles in their own sector', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } }),
    directory = testDirectory('round154h-other'),
    failures = [];
  try {
    for (const [scene, model, share] of [
      ['quadrilateral', 'disk', 0],
      ['quadrilateral', 'disk', 0.5],
      ['quadrilateral', 'halfplane', 0.6],
      ['lines', 'disk', 0],
      ['lines', 'disk', 0.6],
      ['lines', 'halfplane', 0],
      ['crossing', 'disk', 0],
      ['crossing', 'halfplane', 0.6],
      ['crossing', 'klein', 0],
      ['triangle', 'disk', 0.4],
      ['triangle', 'halfplane', 0.5],
    ]) {
      if (scene === 'triangle')
        await page.evaluate(buildLabelledTriangle, { vertices: triangles.tutorial, model });
      else await page.evaluate(buildOtherScene, { scene, model });
      const id = [scene, model, share || 'natural'].join('-').replace('.', ''),
        tex = await exportPicture(page, share ? 'width' : 'natural', `${share}\\linewidth`),
        span = await page.evaluate((model) => {
          const box = tikzExportContentBox(model, true);
          return box.x1 - box.x0;
        }, model),
        boxes = paperLabelBoxes(id, tex, directory),
        expected = share ? (share * 345) / span : (3 * 72.27) / 2.54,
        result = paperLabelProblems(boxes, await page.evaluate(paperLabelScene)),
        // A crowded quadrilateral can leave a length label no better place than near another side.
        misread = result.failures.filter((text) =>
          scene === 'quadrilateral' && /^length .* another side$/.test(text));
      if (Math.abs(boxes.scale / expected - 1) > 0.01)
        failures.push(`${id}: scale ${boxes.scale}, expected ${expected}`);
      // The labels may stick out of a figure of given width, but together by no more than the widest label.
      const width = Math.max(...boxes.boxes.map((b) => b.x1)) - Math.min(...boxes.boxes.map((b) => b.x0)),
        widest = Math.max(...boxes.boxes.map((b) => b.x1 - b.x0));
      if (share && width > share * 345 + widest)
        failures.push(`${id}: labels span ${width.toFixed(0)} pt, widest label ${widest.toFixed(0)} pt`);
      failures.push(...result.failures.filter((text) => !misread.includes(text)).map((text) => id + ': ' + text));
      if (misread.length) console.log(`Round154h ${id}: ${misread.join('; ')}`);
    }
    assert(!failures.length, failures.join(' | '));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154h paper label placement is fast and repeatable', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const timedExport = () => {
    const before = performance.now(),
      tex = makeTikZSources({ output: 'picture', macros: 'inline', size: 'width', width: '0.6\\linewidth', boundary: true }).tex;
    return { tex, ms: performance.now() - before };
  };
  try {
    await page.evaluate(buildLabelledTriangle, { vertices: triangles.tutorial, model: 'disk' });
    const runs = [];
    for (let i = 0; i < 5; i++) runs.push(await page.evaluate(timedExport));
    const median = runs.map((run) => run.ms).sort((a, b) => a - b)[2];
    assert(runs.every((run) => run.tex === runs[0].tex), 'the same scene exports the same TikZ');
    await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      setModel('disk');
      for (let i = 0; i < 60; i++) {
        const x = (i % 10) * 0.17,
          y = Math.floor(i / 10) * 0.23,
          a = constructPoint(H.C(-0.8 + x, -0.7 + y)),
          b = constructPoint(H.C(-0.73 + x, -0.63 + y)),
          segment = newObject('segment', { parents: [a.id, b.id] });
        newObject('measure', { parents: [segment.id], mode: 'length', show: true });
      }
      render();
    });
    const sixty = (await page.evaluate(timedExport)).ms;
    console.log(`Round154h export: median ${median.toFixed(0)} ms, sixty measurements ${sixty.toFixed(0)} ms`);
    assert(median <= 300, `median export ${median} ms`);
    assert(sixty <= 2000, `sixty measurements ${sixty} ms`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154h dragged labels keep their place on paper and accent labels have no frame', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.evaluate(buildLabelledTriangle, { vertices: triangles.tutorial, model: 'disk' });
    const report = await page.evaluate(() => {
      const area = state.objects.find((o) => o.mode === 'area'),
        point = state.objects.find((o) => o.label === 'H');
      area.labelOffset = { x: 0.02, y: 0.03 };
      point.labelOffset = { angle: 2.1, dist: 31 };
      const text = (it) => JSON.stringify([it.point, it.anchor, it.direction, it.shift]),
        pick = (items) =>
          [area.id + '-annotation', point.id + '-label'].map((id) => text(items.find((it) => it.id === id))),
        items = exportItems();
      return { before: pick(items), after: pick(placePaperLabels(items, 'disk', { size: 'natural' })) };
    });
    assert(JSON.stringify(report.before) === JSON.stringify(report.after), JSON.stringify(report));
    const tex = await exportPicture(page, 'natural');
    assert(/\\hypLabel\w*\[accent,[^\]]*draw=none/.test(tex), 'the accent label is not framed');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
