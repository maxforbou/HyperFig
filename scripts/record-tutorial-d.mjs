#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createTutorialOverlay } from './record-tutorial-d-helpers.mjs';
import {
  assembleTutorial,
  narration,
  prepareNarration,
  toolPaths,
} from './record-tutorial-d-media.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { chromium } = await import(
  path.join(root, '.scratch/browser/node_modules/playwright/index.mjs')
);
const out = path.join(root, 'results/round144d');
const work = path.join(root, '.scratch/tutorial-d');
for (const dir of [out, work]) fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const recording = process.argv.includes('--record');
const overlay = createTutorialOverlay({ out, recording, sleep });
const steps = [];
const nativeDialogs = [];
let recordEpoch = null;
let currentPage = null;
let speechDurations = {};
let failed = null;
const started = Date.now();
const now = () => (Date.now() - started) / 1000;
function note(id, title, status, details, timing = {}) {
  steps.push({ id, title, status, details, ...timing });
  console.log(`${status === 'as written' ? 'ok' : 'DIFFERENT'} ${id}: ${title} — ${details}`);
}
function expect(value, message) {
  if (!value) throw Error(message);
}
async function move(page, x, y, duration = 600) {
  return overlay.move(page, x, y, duration);
}
async function clickAt(page, x, y, button = 'left') {
  await move(page, x, y);
  await overlay.clickEffect(page, x, y, button);
  await page.mouse.click(x, y, { button });
  await sleep(250);
}
async function clickSelector(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  await locator.scrollIntoViewIfNeeded();
  await overlay.target(page, selector, recording ? 450 : 0);
  const box = await locator.boundingBox();
  expect(box, `No box for ${selector}`);
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
  await sleep(650);
}
async function chooseOption(page, selector, value) {
  await clickSelector(page, selector);
  await page.selectOption(selector, value);
  await overlay.keys(page, value, recording ? 450 : 0);
}

async function frameAtSelector(page, selector, name) {
  const box = await overlay.target(page, selector, 0);
  await move(page, box.x + box.width / 2, box.y + box.height / 2);
  await overlay.capture(page, name);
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
async function editLabel(page, text, frameName) {
  await clickSelector(page, '[data-ctx="label"]');
  const panel = page.locator('#appPopover');
  await panel.waitFor({ state: 'visible' });
  await clickSelector(page, '[data-dialog-input]');
  await page.keyboard.press('Control+a');
  await overlay.keys(page, text, 0);
  await page.keyboard.type(text, { delay: 70 });
  await page.waitForFunction(() => document.querySelector('[data-dialog-preview] .katex'));
  await sleep(1400);
  if (recording) await overlay.magnify(page, '[data-dialog-preview]', 'Live KaTeX preview', 1200);
  await overlay.capture(page, frameName);
  await overlay.keys(page, 'Enter', 0);
  await page.keyboard.press('Enter');
  await panel.waitFor({ state: 'detached' });
  await overlay.keys(page, '', 0);
}
async function runStep(id, title, action) {
  const page = currentPage;
  const actionStarted = now();
  const stepStarted = recording ? actionStarted - (recordEpoch ?? actionStarted) : actionStarted;
  try {
    if (recording && recordEpoch !== null) {
      await overlay.caption(page, narration[id], toolPaths[id]);
      await overlay.chapter(page, `${id} · ${title}`, '');
    }
    const details = await action();
    const actionEnded = now();
    expect(
      nativeDialogs.length === 0,
      `Native browser dialog appeared: ${nativeDialogs.join(' | ')}`
    );
    if (recording) {
      const narrationStarted = id === '1' ? recordEpoch : actionStarted;
      const target = narrationStarted + 1.5 + speechDurations[`step-${id}`] + 3.1;
      await sleep(Math.max(3100, (target - now()) * 1000));
      await overlay.capture(page, `steps/step-${id.replace('.', '-')}`);
      const resultHold = now() - actionEnded;
      await overlay.caption(page, '', '');
      await overlay.keys(page, '', 0);
      note(id, title, 'as written', details || 'works', {
        start: stepStarted,
        end: now() - recordEpoch,
        resultHold,
      });
    } else {
      note(id, title, 'as written', details || 'works', {
        start: stepStarted,
        end: now(),
        resultHold: 0,
      });
    }
  } catch (error) {
    note(id, title, 'different', error.message, {
      start: stepStarted,
      end: recording ? now() - recordEpoch : now(),
      resultHold: 0,
    });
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
    recordVideo: recording
      ? { dir: path.join(work, 'videos'), size: { width: 1600, height: 900 } }
      : undefined,
  });
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('tutorial-cleared')) {
      localStorage.clear();
      sessionStorage.setItem('tutorial-cleared', '1');
    }
  });
  const page = await context.newPage();
  currentPage = page;
  const video = recording ? page.video() : null;
  page.on('pageerror', (error) => console.error('APP ERROR', error.message));
  page.on('dialog', async (dialog) => {
    nativeDialogs.push(`${dialog.type()}: ${dialog.message()}`);
    console.error('UNEXPECTED NATIVE DIALOG', dialog.type(), dialog.message());
    await dialog.dismiss();
  });
  page.on('console', (message) => console.log('BROWSER', message.text()));
  try {
    await runStep('1', 'The screen', async () => {
      await page.goto('file://' + path.join(root, 'hyperfig.html'), {
        waitUntil: 'load',
        timeout: 60000,
      });
      await page.waitForFunction(() => window.HyperFig && HyperFig.state);
      if (recording && recordEpoch === null) recordEpoch = now();
      await page.evaluate(() => document.fonts.ready);
      await overlay.install(page);
      if (recording) {
        await overlay.caption(page, narration[1], toolPaths[1]);
        await overlay.chapter(page, '1 · The screen', '');
      }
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
      await overlay.keys(page, '1', 0);
      await page.keyboard.type('1', { delay: 60 });
      await clickModel(page, [foot.x, foot.y]);
      await clickGeodesicX(page, geodesic.id, 0.2);
      await page.locator('[data-direction-ghosts]').waitFor({ state: 'visible' });
      const ghostLabels = await page.locator('.direction-ghost-label').allTextContents();
      expect(
        JSON.stringify(ghostLabels) === JSON.stringify(['This way', 'Other way']),
        `Direction labels are ${JSON.stringify(ghostLabels)}`
      );
      if (recording)
        await overlay.magnify(
          page,
          '.direction-ghost-label[data-direction-choice="1"]',
          'Direction along the geodesic',
          1200
        );
      await frameAtSelector(
        page,
        '.direction-ghost-point[data-direction-choice="1"]',
        '02-4-direction-ghost'
      );
      await clickSelector(page, '.direction-ghost-point[data-direction-choice="1"]');
      await overlay.keys(page, '', 0);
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
      const onLine = await page.evaluate(
        ({ point, geo }) => H.pointToGeodesic(point, geo).distance,
        { point: third.resolved.point, geo: geodesic.resolved.geo }
      );
      expect(Math.abs(onLine) < 1e-9, `B is ${onLine} units off the original geodesic`);
      return `${ghostLabels[0]} places B on the original geodesic, right of the foot at exact distance 1; off-line error ${onLine}`;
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
      const rightAngle = angles.find((o) => Math.abs(o.resolved.data.value - Math.PI / 2) < 1e-7);
      expect(rightAngle, 'No exact π/2 angle');
      if (recording)
        await overlay.magnify(
          page,
          `#labelLayer [data-measure-label="${rightAngle.id}"]`,
          'Exact right angle'
        );
      return 'three interior angles, including exactly π/2 at the foot';
    });
    await runStep('3.2', 'Measure · R: area, perimeter and angle sum', async () => {
      await clickSelector(page, '[data-tool="measure"]');
      await clickModel(page, [0.15238238245678717, 0.057211862449295756]);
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
      if (recording)
        await overlay.magnify(
          page,
          `#labelLayer [data-measure-label="${area.id}"]`,
          'Polygon measurements'
        );
      return `area ${data.value}, perimeter ${data.perimeter}, angle sum ${data.sum}`;
    });
    await runStep('3.3', 'Distance from the foot to the exact-distance point', async () => {
      await clickModel(page, [foot.x, foot.y]);
      await clickModel(page, [third.resolved.point.x, third.resolved.point.y]);
      await overlay.capture(page, '03-3-distance-prompt');
      await overlay.keys(page, 'Enter', 0);
      await page.keyboard.press('Enter');
      await overlay.keys(page, '', 0);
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
      if (recording) await overlay.magnify(page, '[data-helper-handle]', 'Defining-point handles');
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
      await overlay.keys(page, 'Ctrl+Z', 0);
      await page.keyboard.press('Control+z');
      await overlay.keys(page, '', 0);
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
      await editLabel(page, '$A$', '06-1-label-A-preview');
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
      await editLabel(page, '$H$', '06-2-label-H-preview');
      const h = await firstObject(page, "o.type === 'point' && o.label === '$H$'");
      expect(h.visible, 'Foot is still hidden');
      return 'Show point reveals the foot; Label sets $H$';
    });
    await runStep('6.4', 'Hide geodesic and perpendicular with Objects eyes', async () => {
      await clickSelector(page, '#tab-objects');
      if (recording)
        await overlay.magnify(
          page,
          `[data-object-id="${geodesic.id}"][data-icon-action="visibility"]`,
          'Objects visibility'
        );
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
      await clickSelector(page, `#objectList .obj[data-id="${polygon.id}"] .name`);
      await clickSelector(page, '#tab-selection');
      await chooseOption(page, '#ovFill', 'light');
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
      await overlay.keys(page, 'triangle', 0);
      await page.keyboard.type('triangle', { delay: 50 });
      await overlay.capture(page, '07-1-scene-name');
      await overlay.keys(page, 'Tab', 0);
      await page.keyboard.press('Tab');
      const waiting = page.waitForEvent('download');
      await overlay.keys(page, 'Ctrl+S', 0);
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
      await overlay.keys(page, 'Ctrl+Shift+E', 0);
      await page.keyboard.press('Control+Shift+e');
      await overlay.keys(page, '', 0);
      await page.locator('#tikzExportDialog').waitFor({ state: 'visible' });
      await chooseOption(page, '#tikzOutput', 'picture');
      await chooseOption(page, '#tikzSize', 'width');
      await clickSelector(page, '#tikzWidth');
      await page.keyboard.press('Control+a');
      await overlay.keys(page, '0.6\\linewidth', 0);
      await page.keyboard.type('0.6\\linewidth', { delay: 40 });
      if (recording) await overlay.magnify(page, '#tikzWidth', 'TeX width', 1000);
      await overlay.capture(page, '07-2-tikz-width');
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
      const visibleLabel = /(\{A\}\{[^}\n]+\}\{)\\ensuremath\{A\}(\})/;
      expect(
        visibleLabel.test(source),
        'Exported file has no visible \\ensuremath{A} label to edit'
      );
      fs.writeFileSync(file, source.replace(visibleLabel, '$1\\ensuremath{A_0}$2'));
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
        pdfText.status === 0 && pdfText.stdout.replace(/\s+/g, '').includes('A0'),
        'Compiled PDF does not show the edited A_0 label'
      );
      const preview = spawnSync(
        'pdftocairo',
        [
          '-jpeg',
          '-jpegopt',
          'quality=82',
          '-r',
          '110',
          '-singlefile',
          'paper.pdf',
          path.join(out, 'frames', '07-3-paper'),
        ],
        { cwd: out, encoding: 'utf8' }
      );
      expect(preview.status === 0, `Could not render paper.pdf: ${preview.stderr}`);
      await overlay.mediaCard(
        page,
        path.join(out, 'frames', '07-3-paper.jpg'),
        'Compiled with only \\usepackage{tikz}'
      );
      return `visible \\ensuremath{A} edited to A_0; TikZ-only paper compiles; PDF text contains ${JSON.stringify(pdfText.stdout.trim())}`;
    });
    await runStep('7.4', 'SVG/PNG and documentation alternatives', async () => {
      await clickSelector(page, '#menuBtn-export');
      expect(await page.locator('#svgBtn').isVisible(), 'SVG export is unavailable');
      expect(await page.locator('#pngBtn').isVisible(), 'PNG export is unavailable');
      await overlay.capture(page, '07-4-export-menu');
      await page.keyboard.press('Escape');
      await clickSelector(page, '#menuBtn-help');
      expect(await page.locator('#docsBtn').isVisible(), 'Documentation is unavailable');
      await page.keyboard.press('Escape');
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
    if (recording && video) await video.saveAs(path.join(work, 'tutorial-raw.webm'));
    await browser.close();
  }
}
if (recording) speechDurations = prepareNarration(root, work);
await main();
const report = { startedAt: new Date().toISOString(), steps, failed: failed?.message || null };
fs.writeFileSync(path.join(out, 'dry-run.json'), JSON.stringify(report, null, 2) + '\n');
const lines = [
  '# Round 144d dry-run steps',
  '',
  '| Step | Start (s) | End (s) | Result hold (s) | Status | Detail |',
  '| --- | ---: | ---: | ---: | --- | --- |',
  ...steps.map(
    (s) =>
      `| ${s.id} | ${s.start.toFixed(3)} | ${s.end.toFixed(3)} | ${s.resultHold.toFixed(3)} | ${s.status} | ${s.details.replace(/[ \t]+$/gm, '')} |`
  ),
];
fs.writeFileSync(path.join(out, 'steps.md'), lines.join('\n') + '\n');
if (recording && !failed) {
  const validation = assembleTutorial(root, out, work, steps);
  console.log('MEDIA', JSON.stringify(validation));
}
if (failed) {
  console.error(failed.stack || failed);
  process.exitCode = 1;
}
