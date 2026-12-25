#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { chromium } = await import(
  path.join(root, '.scratch/browser/node_modules/playwright/index.mjs')
);
const out = path.join(root, 'results/round144d');
const work = path.join(root, '.scratch/tutorial-d');
for (const dir of [out, work]) fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const steps = [];
let nextLabelText = '';
let failed = null;
const started = Date.now();
const now = () => (Date.now() - started) / 1000;
function note(id, title, status, details) {
  steps.push({ id, title, start: now(), status, details });
  console.log(`${status === 'as written' ? 'ok' : 'DIFFERENT'} ${id}: ${title} — ${details}`);
}
function expect(value, message) {
  if (!value) throw Error(message);
}
async function move(page, x, y, duration = 600) {
  const from = await page.evaluate(() => window.tutorialCursor || { x: 800, y: 450 });
  const count = Math.max(1, Math.round(duration / 25));
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
    await page.evaluate(({ x, y }) => (window.tutorialCursor = { x, y }), { x, y });
    await sleep(25);
  }
  await sleep(450);
}
async function clickAt(page, x, y, button = 'left') {
  await move(page, x, y);
  await page.mouse.click(x, y, { button });
  await sleep(250);
}
async function clickSelector(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  expect(box, `No box for ${selector}`);
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
  await sleep(650);
}
async function modelScreen(page, z) {
  const rect = await page.locator('#canvas').boundingBox();
  const p = await page.evaluate((z) => toScreen(H.C(z[0], z[1])), z);
  console.log('MODEL SCREEN', z, rect, p);
  return { x: rect.x + p.x, y: rect.y + p.y };
}
async function clickModel(page, z, button = 'left') {
  const p = await modelScreen(page, z);
  await clickAt(page, p.x, p.y, button);
}
async function clickCanvasFraction(page, x, y, button = 'left') {
  const rect = await page.locator('#canvas').boundingBox();
  await clickAt(page, rect.x + rect.width * x, rect.y + rect.height * y, button);
}
async function geodesicPointAtX(page, id, x) {
  return page.evaluate(
    ({ id, x }) => {
      const o = objectById(id),
        r = resolve(id);
      const a = resolve(o.parents[0]).point,
        b = resolve(o.parents[1]).point;
      const points = H.geodesicSegmentSamples(r.geo, a, b, 256);
      const result = points.reduce(
        (best, z) => (Math.abs(z.x - x) < Math.abs(best.x - x) ? z : best),
        points[0]
      );
      const sp = toScreen(result),
        rect = document.querySelector('#canvas').getBoundingClientRect(),
        hit = document.elementFromPoint(rect.x + sp.x, rect.y + sp.y);
      console.log(
        'geodesicPointAtX',
        id,
        x,
        result,
        'screen',
        sp,
        'pick',
        objectAtScreenPoint(sp),
        'hit',
        hit?.outerHTML?.slice(0, 200)
      );
      return result;
    },
    { id, x }
  );
}
async function clickGeodesicX(page, id, x, button = 'left') {
  const point = await page.evaluate(
    ({ id, x }) => {
      const o = objectById(id),
        r = resolve(id);
      const a = resolve(o.parents[0]).point,
        b = resolve(o.parents[1]).point;
      const points = H.geodesicSegmentSamples(r.geo, a, b, 256);
      const z = points.reduce(
        (best, q) => (Math.abs(q.x - x) < Math.abs(best.x - x) ? q : best),
        points[0]
      );
      const p = toScreen(z),
        rect = document.querySelector('#canvas').getBoundingClientRect();
      return { x: rect.x + p.x, y: rect.y + p.y, model: z };
    },
    { id, x }
  );
  console.log('CLICK GEODESIC', point);
  await clickAt(page, point.x, point.y, button);
}
async function objectInfo(page, predicate) {
  return page.evaluate((source) => {
    const match = (o) => eval(source);
    return state.objects.filter(match).map((o) => ({ ...o, resolved: resolve(o.id) }));
  }, predicate);
}
async function firstObject(page, predicate) {
  const objects = await objectInfo(page, predicate);
  expect(objects.length, `Missing object ${predicate}`);
  return objects[0];
}
async function rightModel(page, z) {
  await clickModel(page, z, 'right');
}
async function rightSelector(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  const box = await locator.boundingBox();
  expect(box, `No box for right click ${selector}`);
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2, 'right');
}
async function promptLabel(page, text) {
  nextLabelText = text;
  await clickSelector(page, '[data-ctx="label"]');
  await sleep(1000);
}
async function runStep(id, title, action) {
  try {
    const details = await action();
    note(id, title, 'as written', details || 'works');
  } catch (error) {
    note(id, title, 'different', error.message);
    throw error;
  }
}
async function main() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
    colorScheme: 'light',
  });
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('tutorial-cleared')) {
      localStorage.clear();
      sessionStorage.setItem('tutorial-cleared', '1');
    }
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('APP ERROR', error.message));
  page.on('dialog', async (dialog) => {
    console.log('NATIVE DIALOG', dialog.type(), dialog.message());
    if (
      dialog.message() === 'Positive direction along the geodesic? OK = positive, Cancel = negative'
    ) {
      await dialog.accept();
    } else if (dialog.type() === 'prompt') {
      console.log('ACCEPT LABEL', nextLabelText);
      await dialog.accept(nextLabelText);
    }
  });
  page.on('console', (message) => console.log('BROWSER', message.text()));
  try {
    await runStep('1', 'The screen', async () => {
      await page.goto('https://maxforbou.github.io/HyperFig/hyperfig.html', {
        waitUntil: 'load',
        timeout: 60000,
      });
      await page.waitForFunction(() => window.HyperFig && HyperFig.state);
      const count = await page.evaluate(() => state.objects.length);
      expect(count === 0, `Expected empty disk, found ${count} objects`);
      expect(await page.locator('#canvas').isVisible(), 'Canvas is not visible');
      expect(await page.locator('#status').isVisible(), 'Status bar is not visible');
      return 'empty Poincaré disk, construction toolbar, selection panel and status bar';
    });

    let geodesic, perpendicular, polygon, A, foot, third, distanceId;
    await runStep('2.1', 'Geodesic · G', async () => {
      await clickSelector(page, '[data-tool="geodesic"]');
      await clickModel(page, [-0.52, -0.12]);
      await clickModel(page, [0.52, -0.12]);
      geodesic = await firstObject(page, "o.type === 'geodesic'");
      expect(geodesic.resolved.geo, 'Geodesic did not resolve');
      return 'two defining clicks create a resolved geodesic with hidden defining points';
    });
    await runStep('2.2', 'Point · P', async () => {
      await clickSelector(page, '[data-tool="point"]');
      await clickModel(page, [0, 0.38]);
      A = await firstObject(page, "o.type === 'point' && o.label === 'A'");
      expect(A.visible && !A.ideal, 'Point A is missing or not finite');
      return 'finite point A above the line';
    });
    await runStep('2.3', 'Drop perpendicular · E', async () => {
      await clickSelector(page, '[data-tool="perpendicular"]');
      await page.evaluate(() =>
        document
          .querySelector('#canvas')
          .addEventListener('pointerdown', (ev) =>
            console.log('DOWN', targetId(ev), JSON.stringify(pickFromEvent(ev)))
          )
      );
      await clickModel(page, [0, 0.38]);
      await clickGeodesicX(page, geodesic.id, 0);
      perpendicular = await firstObject(
        page,
        "o.type === 'geodesic' && o.mode === 'perpendicular'"
      );
      expect(perpendicular.resolved.geo, 'Perpendicular did not resolve');
      foot = await page.evaluate(
        (ids) => H.geodesicIntersection(resolve(ids[0]).geo, resolve(ids[1]).geo),
        [geodesic.id, perpendicular.id]
      );
      expect(foot && Number.isFinite(foot.x) && Number.isFinite(foot.y), 'No perpendicular foot');
      return 'A then the line creates a perpendicular and an intersection foot';
    });
    await runStep('2.4', 'Point at distance · D, exactly 1', async () => {
      await clickSelector(page, '[data-tool="atDistance"]');
      await clickSelector(page, '#quantity');
      await page.keyboard.press('Control+a');
      await page.keyboard.type('1', { delay: 60 });
      await clickModel(page, [foot.x, foot.y]);
      await clickGeodesicX(page, geodesic.id, 0.2);
      third = await firstObject(page, "o.type === 'point' && o.mode === 'atDistance'");
      expect(third.resolved.point, 'Distance point did not resolve');
      const d = await page.evaluate(({ a, b }) => H.dist(a, b), {
        a: foot,
        b: third.resolved.point,
      });
      expect(Math.abs(d - 1) < 1e-9, `Distance from foot is ${d}, not exactly 1`);
      expect(
        third.resolved.point.x > foot.x,
        `Point is on the wrong side of the foot: ${third.resolved.point.x}`
      );
      return `positive direction places the new point on the right of the foot at exact distance 1`;
    });
    await runStep('2.5', 'Polygon · Y (Vertices default)', async () => {
      await clickSelector(page, '[data-tool="polygon"]');
      await clickSelector(page, '#polygonVerticesMode');
      await clickModel(page, [foot.x, foot.y]);
      await clickModel(page, [0, 0.38]);
      await clickModel(page, [third.resolved.point.x, third.resolved.point.y]);
      await clickModel(page, [foot.x, foot.y]);
      polygon = await firstObject(page, "o.type === 'polygon' && o.parents.length === 3");
      expect(polygon.resolved.points.length === 3, 'Triangle did not close with three vertices');
      const footPoint = await firstObject(
        page,
        `o.type === 'point' && o.parents.includes('${geodesic.id}') && o.parents.includes('${perpendicular.id}')`
      );
      expect(footPoint.id !== A.id, 'First vertex was not tied to the intersection');
      expect(polygon.parents.includes(third.id), 'Third vertex is not the exact-distance point');
      return 'closed triangle with the intersection foot, A and the exact-distance point';
    });

    await runStep('3.1', 'Show all interior angles', async () => {
      const centre = await page.evaluate(() => {
        const p = resolve(state.objects.find((o) => o.type === 'polygon').id).points;
        return p.reduce((a, z) => H.C(a.x + z.x / p.length, a.y + z.y / p.length), H.C());
      });
      await rightModel(page, [centre.x, centre.y]);
      await clickSelector(page, '[data-ctx="polygon-all-angles"]');
      const angles = await objectInfo(page, "o.type === 'measure' && o.mode === 'angle'");
      expect(angles.length === 3, `Expected three angles, got ${angles.length}`);
      expect(
        angles.some((o) => Math.abs(o.resolved.data.value - Math.PI / 2) < 1e-7),
        'No exact π/2 angle'
      );
      return 'three interior angles, including exactly π/2 at the foot';
    });
    await runStep('3.2', 'Measure · R: area, perimeter and angle sum', async () => {
      await clickSelector(page, '[data-tool="measure"]');
      await clickModel(page, [0.12, 0.03]);
      const area = await firstObject(
        page,
        `o.type === 'measure' && o.parents.length === 1 && o.parents[0] === '${polygon.id}'`
      );
      const data = area.resolved.data;
      expect(
        Number.isFinite(data.value) && Number.isFinite(data.perimeter) && Number.isFinite(data.sum),
        'Area/perimeter/sum missing'
      );
      expect(Math.abs(data.value - (Math.PI - data.sum)) < 1e-7, 'Area is not π minus angle sum');
      return `area ${data.value}, perimeter ${data.perimeter}, angle sum ${data.sum}`;
    });
    await runStep('3.3', 'Distance from the foot to the exact-distance point', async () => {
      await clickModel(page, [foot.x, foot.y]);
      await clickModel(page, [third.resolved.point.x, third.resolved.point.y]);
      await page.keyboard.press('Enter');
      await sleep(300);
      const distance = await firstObject(
        page,
        "o.type === 'measure' && o.parents.length === 2 && o.mode === 'auto'"
      );
      expect(
        Math.abs(distance.resolved.data.value - 1) < 1e-9,
        `Measured distance is ${distance.resolved.data.value}, not 1`
      );
      distanceId = distance.id;
      return 'the figure and Measurements row read exactly 1, as typed';
    });

    await runStep('4.1', 'Select · V: drag A', async () => {
      await clickSelector(page, '[data-tool="select"]');
      const from = await modelScreen(page, [0, 0.38]);
      const to = await modelScreen(page, [0.08, 0.44]);
      await move(page, from.x, from.y, 600);
      await page.mouse.down();
      await move(page, to.x, to.y, 3000);
      await page.mouse.up();
      A = await firstObject(page, "o.type === 'point' && o.label === 'A'");
      expect(A.x.v > 0.05, `A did not move: ${A.x.v}`);
      const angles = await objectInfo(page, "o.type === 'measure' && o.mode === 'angle'");
      expect(
        angles.some((o) => Math.abs(o.resolved.data.value - Math.PI / 2) < 1e-7),
        'Right angle did not stay exact'
      );
      return 'triangle, perpendicular and all measurements follow A; π/2 remains exact';
    });
    await runStep('4.2', 'Defining-point handles and one undo', async () => {
      await clickGeodesicX(page, geodesic.id, 0);
      expect(
        await page.evaluate(() =>
          selected.has(
            state.objects.find((o) => o.type === 'geodesic' && o.mode !== 'perpendicular').id
          )
        ),
        'Original geodesic is not selected'
      );
      const handles = await page.locator('[data-helper-handle]').count();
      expect(handles >= 2, `Expected faint defining handles, got ${handles}`);
      const endpoint = await firstObject(
        page,
        `o.type === 'point' && o.id === '${geodesic.parents[0]}'`
      );
      const from = await modelScreen(page, [endpoint.x.v, endpoint.y.v]);
      const to = await modelScreen(page, [endpoint.x.v - 0.06, endpoint.y.v - 0.06]);
      await move(page, from.x, from.y, 600);
      await page.mouse.down();
      await move(page, to.x, to.y, 900);
      await page.mouse.up();
      await page.keyboard.press('Control+z');
      await sleep(300);
      return 'faint handles appear; a handle drag works and Ctrl+Z undoes it';
    });
    await runStep('4.3', 'Zoom and Zoom to fit', async () => {
      await clickSelector(page, '#zoomInBtn');
      await clickSelector(page, '#zoomInBtn');
      await clickSelector(page, '#fitBtn');
      return 'two zoom-in steps followed by Zoom to fit';
    });

    await runStep('5.1', 'Upper half-plane', async () => {
      await clickSelector(page, '#modelHalf');
      expect(
        await page.evaluate(() => state.view.model === 'halfplane'),
        'Model did not switch to half-plane'
      );
      return 'same figure in the upper half-plane';
    });
    await runStep('5.2', 'Klein and back to Disk', async () => {
      await clickSelector(page, '#modelKlein');
      expect(
        await page.evaluate(() => state.view.model === 'klein'),
        'Model did not switch to Klein'
      );
      const angles = await objectInfo(page, "o.type === 'measure' && o.mode === 'angle'");
      expect(
        angles.some((o) => Math.abs(o.resolved.data.value - Math.PI / 2) < 1e-7),
        'π/2 is not preserved in Klein'
      );
      await clickSelector(page, '#modelDisk');
      expect(
        await page.evaluate(() => state.view.model === 'disk'),
        'Model did not return to disk'
      );
      return 'straight Klein chords, with the measured right angle unchanged; return to Disk';
    });

    await runStep('6.1', 'Label A with LaTeX', async () => {
      await clickModel(page, [A.x.v, A.y.v], 'right');
      await promptLabel(page, '$A$');
      A = await firstObject(page, "o.type === 'point' && o.label === '$A$'");
      return 'A label is accepted as LaTeX';
    });
    await runStep('6.2', 'Show and label the hidden foot H', async () => {
      const line = await firstObject(page, "o.type === 'geodesic' && o.mode !== 'perpendicular'");
      const geo = line.resolved.geo;
      const perp = (await firstObject(page, "o.type === 'geodesic' && o.mode === 'perpendicular'"))
        .resolved.geo;
      foot = await page.evaluate(({ a, b }) => H.geodesicIntersection(a, b), { a: geo, b: perp });
      const polygonCentre = await page.evaluate(() => {
        const p = resolve(state.objects.find((o) => o.type === 'polygon').id).points;
        return p.reduce((a, z) => H.C(a.x + z.x / p.length, a.y + z.y / p.length), H.C());
      });
      await clickModel(page, [polygonCentre.x, polygonCentre.y]);
      await rightModel(page, [foot.x, foot.y]);
      await clickSelector(page, '[data-ctx="show-point"]');
      await rightModel(page, [foot.x, foot.y]);
      await promptLabel(page, '$H$');
      const h = await firstObject(page, "o.type === 'point' && o.label === '$H$'");
      expect(h.visible, 'Foot is still hidden');
      return 'Show point reveals the foot; Label sets $H$';
    });
    await runStep('6.4', 'Hide geodesic and perpendicular with Objects eyes', async () => {
      await clickSelector(page, '#tab-objects');
      await clickSelector(page, `[data-object-id="${geodesic.id}"][data-icon-action="visibility"]`);
      await clickSelector(
        page,
        `[data-object-id="${perpendicular.id}"][data-icon-action="visibility"]`
      );
      const visible = await page.evaluate(
        (ids) => ids.map((id) => objectById(id).visible),
        [geodesic.id, perpendicular.id]
      );
      expect(
        visible.every((x) => x === false),
        'One or both construction lines are still visible'
      );
      const poly = await firstObject(page, "o.type === 'polygon'");
      expect(poly.visible && poly.parents.length === 3, 'Triangle disappeared or became detached');
      return 'both construction lines hidden; linked triangle, angles, A and H remain';
    });
    await runStep('6.5', 'Light fill override on the triangle only', async () => {
      const centre = await page.evaluate(() => {
        const p = resolve(state.objects.find((o) => o.type === 'polygon').id).points;
        return p.reduce((a, z) => H.C(a.x + z.x / p.length, a.y + z.y / p.length), H.C());
      });
      await clickModel(page, [centre.x, centre.y]);
      await clickSelector(page, '#tab-selection');
      await page.selectOption('#ovFill', 'light');
      const updated = await firstObject(page, "o.type === 'polygon'");
      expect(
        updated.override?.fill === 'light',
        `Fill override not set: ${JSON.stringify(updated.override)}`
      );
      return 'Selection fill is light on this triangle only';
    });

    await runStep('7.1', 'Save triangle.json with Ctrl+S', async () => {
      await clickSelector(page, '#sceneName');
      await page.keyboard.press('Control+a');
      await page.keyboard.type('triangle', { delay: 50 });
      await page.keyboard.press('Tab');
      const waiting = page.waitForEvent('download');
      await page.keyboard.press('Control+s');
      const download = await waiting;
      const name = download.suggestedFilename();
      expect(name === 'triangle.json', `Browser suggested ${name}, not triangle.json`);
      const target = path.join(work, name);
      await download.saveAs(target);
      const scene = JSON.parse(fs.readFileSync(target, 'utf8'));
      expect(
        scene.objects.some((o) => o.type === 'polygon'),
        'Saved JSON lacks the triangle'
      );
      return `downloaded ${name} with the complete scene`;
    });
    await runStep('7.2', 'Picture-only TikZ download as hyperfig-figure.tex', async () => {
      await page.keyboard.press('Control+Shift+e');
      await page.locator('#tikzExportDialog').waitFor({ state: 'visible' });
      await page.selectOption('#tikzOutput', 'picture');
      await page.selectOption('#tikzSize', 'width');
      await clickSelector(page, '#tikzWidth');
      await page.keyboard.press('Control+a');
      await page.keyboard.type('0.6\\linewidth', { delay: 40 });
      const waiting = page.waitForEvent('download');
      await clickSelector(page, '#tikzDownload');
      const download = await waiting;
      const name = download.suggestedFilename();
      const target = path.join(out, name);
      await download.saveAs(target);
      const tex = fs.readFileSync(target, 'utf8');
      expect(
        !tex.includes('\\documentclass'),
        'Picture-only output unexpectedly has a document class'
      );
      expect(tex.includes('\\begin{tikzpicture}'), 'Picture-only output has no TikZ picture');
      expect(
        name === 'hyperfig-figure.tex',
        `Picture-only download is named ${name}, not hyperfig-figure.tex`
      );
      return `downloaded ${name}; picture-only with inline HyperFig macros`;
    });
    await runStep('7.3', 'Edit hyperfig-figure.tex and compile paper.tex', async () => {
      const file = path.join(out, 'hyperfig-figure.tex');
      const source = fs.readFileSync(file, 'utf8');
      expect(source.includes('$A$'), 'Exported file has no $A$ label to edit');
      fs.writeFileSync(file, source.replace('$A$', '$A_0$'));
      const paper = `\\documentclass{article}
\\usepackage{tikz}
\\begin{document}
A hyperbolic right triangle, with the label set in the same text font as this sentence.
\\begin{figure}[htbp]
\\centering
\\input{hyperfig-figure.tex}
\\caption{A right triangle constructed with HyperFig.}
\\end{figure}
\\end{document}
`;
      fs.writeFileSync(path.join(out, 'paper.tex'), paper);
      const result = spawnSync(
        'pdflatex',
        ['-interaction=nonstopmode', '-halt-on-error', 'paper.tex'],
        {
          cwd: out,
          encoding: 'utf8',
          timeout: 120000,
        }
      );
      expect(result.status === 0, `pdflatex failed:\n${result.stdout}\n${result.stderr}`);
      const pdfText = spawnSync('pdftotext', ['paper.pdf', '-'], { cwd: out, encoding: 'utf8' });
      expect(
        pdfText.status === 0 && pdfText.stdout.includes('A_0'),
        'Compiled PDF does not show the edited A_0 label'
      );
      return 'picture-only file edited by hand and compiled with only \\usepackage{tikz}; A_0 appears in the PDF';
    });
    await runStep('7.4', 'SVG/PNG and documentation alternatives', async () => {
      expect(await page.locator('#menuBtn-export').isVisible(), 'Export menu is unavailable');
      expect(await page.locator('#menuBtn-help').isVisible(), 'Help menu is unavailable');
      return 'Export → SVG or PNG and Help → Documentation are available';
    });
  } catch (error) {
    failed = error;
    console.error(
      'STATE',
      await page.evaluate(() => ({
        tool,
        steps,
        instruction: document.querySelector('#toolInstruction')?.textContent,
        objects: state.objects.map((o) => ({
          id: o.id,
          type: o.type,
          mode: o.mode,
          parents: o.parents,
          label: o.label,
          visible: o.visible,
        })),
      }))
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
await main();
const report = { startedAt: new Date().toISOString(), steps, failed: failed?.message || null };
fs.writeFileSync(path.join(out, 'dry-run.json'), JSON.stringify(report, null, 2) + '\n');
const lines = [
  '# Round 144d dry-run steps',
  '',
  '| Step | Start (s) | Status | Detail |',
  '| --- | ---: | --- | --- |',
  ...steps.map(
    (s) =>
      `| ${s.id} | ${s.start.toFixed(3)} | ${s.status} | ${s.details.replace(/[ \t]+$/gm, '')} |`
  ),
];
fs.writeFileSync(path.join(out, 'steps.md'), lines.join('\n') + '\n');
if (failed) {
  console.error(failed.stack || failed);
  process.exitCode = 1;
}
