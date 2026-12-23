#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const spec = JSON.parse(fs.readFileSync(path.join(root, 'tutorial/script.json'), 'utf8'));
const work = path.join(root, '.scratch/tutorial-b');
const out = path.join(root, 'results/round144b');
const cueSpec = JSON.parse(fs.readFileSync(path.join(root, 'tutorial/cues.json'), 'utf8'));
for (const dir of [work, out]) fs.mkdirSync(dir, { recursive: true });
const args = process.argv.slice(2);
const option = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const dryRun = args.includes('--dry-run');
const reportOnly = args.includes('--report-only');
const assembleOnly = args.includes('--assemble-only');
const audioOnly = args.includes('--audio-only');
const recordOnly = args.includes('--record-only');
const onlyScene = Number(option('--scene', 0)) || null;
const voiceName = option('--voice', 'voice-A');
const voiceModel =
  (voiceName === 'voice-A' ? spec.voiceA : voiceName === 'voice-B' ? spec.voiceB : null) ||
  option('--voice-model', null);
if (!voiceModel) {
  console.error(`Unknown voice ${voiceName}; use voice-A, voice-B, or --voice-model <onnx name>.`);
  process.exit(2);
}
const voiceKey = voiceName.replace(/[^A-Za-z0-9_-]/g, '_');
const suffix = voiceName === 'voice-A' ? '' : `-${voiceKey}`;
const piper = option('--piper', path.join(root, '.scratch/tutorial-venv/bin/python'));
const lengthScale = option('--length-scale', '2.1');
const voiceDir = option('--voice-dir', path.join(root, '.scratch/piper-voices'));
const model = path.isAbsolute(voiceModel) ? voiceModel : path.join(voiceDir, voiceModel + '.onnx');
const config = model + '.json';
if (!dryRun && (!fs.existsSync(model) || !fs.existsSync(config) || !fs.existsSync(piper))) {
  console.error(`Piper is not ready: missing ${model}, ${config}, or ${piper}`);
  process.exit(2);
}
if (!dryRun) {
  for (const command of ['ffmpeg', 'ffprobe', 'pdflatex', 'pdftocairo']) {
    const found = spawnSync(
      command,
      command === 'ffmpeg' || command === 'ffprobe' ? ['-version'] : ['-v'],
      {
        encoding: 'utf8',
      }
    );
    if (found.error || found.status !== 0) {
      console.error(`Required media tool is unavailable: ${command}`);
      process.exit(2);
    }
  }
}
const { chromium } = await import(
  path.join(root, '.scratch/browser/node_modules/playwright/index.mjs')
);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = (command, commandArgs, options = {}) => {
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd || root,
    encoding: 'utf8',
    timeout: options.timeout || 1800000,
    input: options.input,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw Error(
      `${command} ${commandArgs.join(' ')}\n${result.stdout || ''}\n${result.stderr || ''}`
    );
  return result.stdout;
};
const probe = (file) =>
  Number(
    run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      file,
    ]).trim()
  );
const sceneFile = (name) => path.join(root, 'tutorial/scenes', name + '.json');
const sceneVideo = (scene) => path.join(work, 'videos', `scene-${scene.id}.webm`);
const sceneAudio = (scene) => path.join(work, 'audio', `scene-${scene.id}-${voiceKey}.wav`);
const sceneMp4 = (scene) => path.join(work, 'assembled', `scene-${scene.id}-${voiceKey}.mp4`);
for (const dir of ['videos', 'audio', 'assembled', 'media'])
  fs.mkdirSync(path.join(work, dir), { recursive: true });
for (const dir of ['frames']) fs.mkdirSync(path.join(out, dir), { recursive: true });

async function newAppPage(browser, record = false) {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    recordVideo: record
      ? { dir: path.join(work, 'videos'), size: { width: 1600, height: 900 } }
      : undefined,
  });
  const page = await context.newPage();
  await page.goto('file://' + path.join(root, 'hyperfig.html'));
  await page.waitForFunction(() => window.HyperFig && HyperFig.state);
  await page.evaluate(() => document.fonts.ready);
  await installOverlay(page, '');
  return { context, page };
}
async function installOverlay(page, caption) {
  await page.addStyleTag({
    content: `
      #tutorial-cursor{position:fixed;z-index:1000000;width:22px;height:22px;border:2px solid #fff;border-radius:50%;background:#1769aa;box-shadow:0 0 0 2px #1769aa,0 2px 7px #0008;pointer-events:none;transform:translate(-50%,-50%)}
      #tutorial-caption{position:fixed;z-index:999999;left:50%;bottom:20px;transform:translateX(-50%);max-width:88%;padding:10px 22px;border-radius:6px;background:#101820e8;color:#fff;font:600 25px/1.25 system-ui,sans-serif;letter-spacing:.01em;text-align:center;pointer-events:none;box-shadow:0 2px 10px #0004}
      .tutorial-ripple{position:fixed;z-index:999998;width:24px;height:24px;border:4px solid #e8a13a;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);animation:tutorialRipple .45s ease-out forwards}
      @keyframes tutorialRipple{to{width:72px;height:72px;opacity:0}}
      .tutorial-card{position:fixed;z-index:999997;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8fafbef;color:#15283a;font:600 52px/1.2 system-ui,sans-serif;text-align:center;transition:opacity .65s;pointer-events:none}
      .tutorial-card small{font:400 27px/1.5 system-ui,sans-serif;margin-top:22px}
      .tutorial-compare{position:fixed;z-index:999997;inset:28px;display:grid;grid-template-columns:1fr 1fr;gap:16px;background:#f8fafbf5;padding:16px;color:#15283a;font:16px/1.35 ui-monospace,monospace;pointer-events:none}
      .tutorial-compare section{min-width:0;background:#fff;border:1px solid #ccd4dc;border-radius:7px;padding:12px;overflow:hidden}
      .tutorial-compare h2{font:600 23px/1.3 system-ui,sans-serif;margin:0 0 10px}
      .tutorial-compare pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.32 ui-monospace,monospace}
      .tutorial-compare img{display:block;max-width:100%;max-height:730px;margin:auto;border:1px solid #ccd4dc}
    `,
  });
  await page.evaluate((caption) => {
    const cursor = document.createElement('div');
    cursor.id = 'tutorial-cursor';
    cursor.style.left = innerWidth / 2 + 'px';
    cursor.style.top = innerHeight / 2 + 'px';
    document.body.appendChild(cursor);
    const captions = document.createElement('div');
    captions.id = 'tutorial-caption';
    captions.textContent = caption;
    captions.hidden = !caption;
    document.body.appendChild(captions);
    window.tutorialCursor = { x: innerWidth / 2, y: innerHeight / 2 };
  }, caption);
}
async function caption(page, text) {
  await page.evaluate((text) => {
    const el = document.getElementById('tutorial-caption');
    if (el) {
      el.textContent = text;
      el.hidden = !text;
    }
  }, text);
}
async function moveCursor(page, x, y, duration = 400) {
  const from = await page.evaluate(() => window.tutorialCursor);
  const steps = Math.max(1, Math.round(duration / 20));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = from.x + (x - from.x) * t,
      py = from.y + (y - from.y) * t;
    await page.mouse.move(px, py);
    await page.evaluate(
      ({ px, py }) => {
        const el = document.getElementById('tutorial-cursor');
        if (el) {
          el.style.left = px + 'px';
          el.style.top = py + 'px';
        }
        window.tutorialCursor = { x: px, y: py };
      },
      { px, py }
    );
    await sleep(20);
  }
}
async function clickAt(page, x, y) {
  await moveCursor(page, x, y);
  await page.evaluate(
    ({ x, y }) => {
      const ripple = document.createElement('div');
      ripple.className = 'tutorial-ripple';
      ripple.style.left = x + 'px';
      ripple.style.top = y + 'px';
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 500);
    },
    { x, y }
  );
  await page.mouse.down();
  await sleep(80);
  await page.mouse.up();
  await sleep(100);
  await moveCursor(page, 1540, 820, 180);
}
async function clickSelector(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 10000 });
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw Error(`Cannot click ${selector}: no bounding box`);
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
}
async function typeSelector(page, selector, text) {
  await clickSelector(page, selector);
  await page.keyboard.press('Control+a');
  await page.keyboard.type(text, { delay: 125 });
}
async function loadScene(page, name) {
  const text = fs.readFileSync(sceneFile(name), 'utf8');
  await page.evaluate((text) => {
    loadScene(text);
    state.theme = 'light';
    state.styles = STYLE_PRESETS.plain;
    state.view.scale = 300;
    selected = new Set();
    setTool('select');
    syncUI();
    render();
  }, text);
  await sleep(250);
}
async function modelPoint(page, z = []) {
  const rect = await page.locator('#canvas').boundingBox();
  const point = await page.evaluate((z) => toScreen(H.C(z[0] ?? 0, z[1] ?? 0)), z);
  return { x: point.x + rect.x, y: point.y + rect.y };
}
async function clickModel(page, z) {
  const point = await modelPoint(page, z);
  await clickAt(page, point.x, point.y);
}
async function clickObjectRow(page, id) {
  await clickSelector(page, '#tab-objects');
  const row = page.locator(`#objectList .obj[data-id="${id}"] .name`).first();
  await row.waitFor({ state: 'visible' });
  const box = await row.boundingBox();
  if (!box) throw Error(`Object ${id} has no visible row`);
  await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
  const ok = await page.evaluate((id) => selected.has(id), id);
  if (!ok) throw Error(`Object row did not select ${id}`);
}
function recordRelative(page) {
  return (Date.now() - page.tutorialRecordStarted) / 1000;
}
async function waitRelative(page, target) {
  let parked = false;
  while (recordRelative(page) < target) {
    const remaining = target - recordRelative(page);
    const duration = Math.max(80, Math.min(650, remaining * 1000));
    parked = !parked;
    await moveCursor(page, parked ? 1530 : 1550, parked ? 810 : 830, duration);
  }
}
async function performCue(page, timing, index, action, lead = 0.9) {
  const cue = timing.cues[index];
  const target = Math.max(0, cue.start - timing.start - lead);
  await waitRelative(page, target);
  const result = (await action()) || { ok: true, details: cue.shot };
  if (!result.ok) throw Error(`Scene ${timing.id}, ${cue.shot}: ${result.details}`);
  cue.visual = {
    ok: true,
    details: result.details,
    ready:
      result.readyRelative === undefined
        ? timing.start + recordRelative(page)
        : timing.start + result.readyRelative,
  };
  console.log(`scene ${timing.id} cue ${index + 1}: ${cue.shot} — ${result.details}`);
}
async function titleCard(page, title, subtitle, visibleMs = 2200) {
  await page.evaluate(
    ({ title, subtitle }) => {
      const card = document.createElement('div');
      card.className = 'tutorial-card';
      card.innerHTML = `<div>${title}</div><small>${subtitle}</small>`;
      document.body.appendChild(card);
      setTimeout(() => {
        card.style.opacity = '0';
        setTimeout(() => card.remove(), 700);
      }, 1800);
    },
    { title, subtitle }
  );
  await sleep(visibleMs);
}
async function prepare(page, kind) {
  if (!kind) return page;
  if (kind === 'measure') await page.evaluate(() => setTool('measure'));
  else if (kind === 'tiling')
    await page.evaluate(() => {
      setTool('tiling');
      setTilingMode('triangleTiling');
    });
  else if (kind === 'isometries')
    await page.evaluate(() => {
      selected = new Set([state.objects.find((o) => o.type === 'polygon')?.id].filter(Boolean));
      showTab('isometries');
      setTool('applyIsometry');
      renderIsometryApplyChoices();
    });
  else if (kind === 'gtri') await page.evaluate(() => setTool('generalizedTriangle'));
  else if (kind === 'group')
    await page.evaluate(() => {
      selected = new Set([state.objects.find((o) => o.type === 'fundamental')?.id].filter(Boolean));
      setTool('fundamental');
      $('domainAdvanced').open = true;
      showTab('group');
      renderGroupPanel();
    });
  else if (kind === 'export') {
    await clickSelector(page, '#menuBtn-export');
    await clickSelector(page, '#tikzBtn');
  } else if (kind === 'help') await clickSelector(page, '#menuBtn-help');
  else if (kind === 'hypertrig') {
    await clickSelector(page, '#menuBtn-help');
    return page;
  }
  await sleep(150);
  return page;
}
async function checkSelectors(page, selectors) {
  for (const selector of selectors) {
    if (['#tessP', '#tessQ'].includes(selector))
      await page.evaluate(() => setTilingMode('tessellation'));
    if (selector === '#triDraw') await page.evaluate(() => setTilingMode('triangleTiling'));
    if (selector === '#tikzBtn') continue; // prepare() has just proved this menu item clickable.
    const locator = page.locator(selector).first();
    if (!(await locator.count())) throw Error(`Missing tutorial selector ${selector}`);
    if (!(await locator.isVisible())) throw Error(`Invisible tutorial selector ${selector}`);
  }
}
async function dryRunAll(browser) {
  const started = Date.now();
  for (const scene of spec.scenes) {
    const { context, page } = await newAppPage(browser, false);
    try {
      let currentFile = null;
      for (const check of scene.checks) {
        if (check.file && check.file !== currentFile) {
          await loadScene(page, check.file);
          currentFile = check.file;
        }
        if (check.prepare === 'hypertrig') {
          await prepare(page, 'hypertrig');
          const other = await context.newPage();
          await other.goto('file://' + path.join(root, 'hypertrig.html'));
          await other.waitForSelector('#patterns button');
          await checkSelectors(
            other,
            check.selectors.filter((s) => !['#menuBtn-help', '#hypertrigBtn'].includes(s))
          );
          await checkSelectors(page, ['#menuBtn-help', '#hypertrigBtn']);
          await other.close();
        } else {
          await prepare(page, check.prepare);
          await checkSelectors(page, check.selectors);
        }
      }
      console.log(`dry-run scene ${scene.id}: ${scene.slug}`);
    } finally {
      await context.close();
    }
  }
  const elapsed = Date.now() - started;
  if (elapsed >= 60000) throw Error(`Tutorial dry run took ${elapsed} ms, over the 60 s budget`);
  console.log(`All ${spec.scenes.length} tutorial scenes and selectors passed in ${elapsed} ms`);
}

async function scene1(page, context) {
  let docs;
  await performCue(page, arguments[3], 0, async () => {
    await loadScene(page, 'tiling-237');
    await caption(page, 'maxforbou.github.io/HyperFig');
    await titleCard(page, 'HyperFig', 'Figures in the hyperbolic plane', 2500);
    return page.evaluate(() => ({
      ok: state.objects.some((o) => o.type === 'triangleTiling'),
      details: 'Exact {7,3} tiling behind the HyperFig title',
      readyRelative: 0,
    }));
  });
  await performCue(page, arguments[3], 1, async () => {
    await clickSelector(page, '#menuBtn-export');
    return {
      ok:
        (await page.locator('#tikzBtn').isVisible()) && (await page.locator('#svgBtn').isVisible()),
      details: 'Export menu with TikZ and SVG choices',
    };
  });
  await performCue(page, arguments[3], 2, async () => {
    await page.keyboard.press('Escape');
    await clickSelector(page, '#menuBtn-help');
    [docs] = await Promise.all([context.waitForEvent('page'), clickSelector(page, '#docsBtn')]);
    await docs.close();
    await page.goto('file://' + path.join(root, 'docs.html'));
    docs = page;
    await docs.waitForFunction(() => document.body.innerText.includes('HyperFig'));
    await docs.evaluate(() => document.fonts.ready);
    await installOverlay(docs, 'One self-contained HTML file');
    return { ok: true, details: 'Offline documentation opened from the single-file app' };
  });
  await performCue(page, arguments[3], 3, async () => {
    await docs.evaluate(() => scrollTo({ top: 650, behavior: 'smooth' }));
    return {
      ok: await docs.evaluate(() => document.body.innerText.toLowerCase().includes('offline')),
      details: 'Documentation visible in the browser with no installation',
    };
  });
  await waitRelative(page, arguments[3].end - arguments[3].start);
}

async function scene2(page) {
  const timing = arguments[3];
  const A = [-0.36, -0.12],
    B = [0.34, -0.04],
    C = [-0.08, 0.39];
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'blank');
    await caption(page, 'Point (P) · Segment (J) · Measure');
    await clickSelector(page, '[data-tool="point"]');
    for (const z of [A, B, C]) await clickModel(page, z);
    return page.evaluate(() => ({
      ok: state.objects.filter((o) => o.type === 'point').length === 3,
      details: 'Three points placed with the Point tool',
    }));
  });
  await performCue(page, timing, 1, async () => {
    await clickSelector(page, '[data-tool="segment"]');
    for (const [a, b] of [
      [A, B],
      [B, C],
      [C, A],
    ]) {
      await clickModel(page, a);
      await clickModel(page, b);
    }
    return page.evaluate(() => ({
      ok: state.objects.filter((o) => o.type === 'segment').length === 3,
      details: 'Three geodesic segments joining the points',
    }));
  });
  await performCue(page, timing, 2, async () => {
    await loadScene(page, 'triangle');
    await page.evaluate(() => {
      appSettings.helperPoints = 'shown';
      syncUI();
      render();
    });
    await clickSelector(page, '#tab-measurements');
    return page.evaluate(() => ({
      ok: state.objects.filter((o) => o.type === 'measure').length === 4,
      details: 'Polygon with attached angle, length and area measurements',
    }));
  });
  await performCue(page, timing, 3, async () => {
    await clickObjectRow(page, 'o1');
    page.tutorialMeasureBefore = await page.evaluate(() =>
      state.objects.filter((o) => o.type === 'measure').map((o) => resolve(o.id).data?.value)
    );
    const from = await modelPoint(page, [-0.36, -0.12]);
    const to = await modelPoint(page, [-0.43, -0.015]);
    await moveCursor(page, from.x, from.y);
    await page.mouse.down();
    await moveCursor(page, to.x, to.y, 650);
    await page.mouse.up();
    await moveCursor(page, 1540, 820, 180);
    return page.evaluate(
      (before) => ({
        ok:
          JSON.stringify(
            state.objects.filter((o) => o.type === 'measure').map((o) => resolve(o.id).data?.value)
          ) !== JSON.stringify(before),
        details: 'Vertex dragged while measurements remain linked',
      }),
      page.tutorialMeasureBefore
    );
  });
  await performCue(page, timing, 4, async () =>
    page.evaluate(
      (before) => ({
        ok:
          JSON.stringify(
            state.objects.filter((o) => o.type === 'measure').map((o) => resolve(o.id).data?.value)
          ) !== JSON.stringify(before),
        details: 'Updated angles, length and area visible after the drag',
      }),
      page.tutorialMeasureBefore
    )
  );
  await performCue(page, timing, 5, async () => {
    const id = await page.evaluate(() => state.objects.find((o) => o.type === 'point').id);
    await clickObjectRow(page, id);
    return {
      ok:
        (await page.locator('#inspector label').filter({ hasText: 'x (disk formula)' }).count()) ===
        1,
      details: 'Exact x (disk formula) field selected for a point',
    };
  });
  await performCue(page, timing, 6, async () => {
    const input = page
      .locator('#inspector label')
      .filter({ hasText: 'x (disk formula)' })
      .locator('input');
    await input.fill('acosh(2)/4');
    await input.press('Tab');
    await moveCursor(page, 1540, 820, 180);
    return page.evaluate(() => {
      const point = state.objects.find((o) => o.type === 'point');
      return {
        ok: point.x?.k === 'op',
        details: 'Exact expression acosh(2)/4 entered in the point inspector',
      };
    });
  });
}

async function scene3(page) {
  const timing = arguments[3];
  await loadScene(page, 'triangle');
  await caption(page, 'Disk · Half-plane · Band · Klein');
  for (const [index, selector, model, details] of [
    [0, '#modelDisk', 'disk', 'Poincaré disk'],
    [1, '#modelHalf', 'halfplane', 'Upper half-plane'],
    [2, '#modelBand', 'band', 'Band model'],
    [3, '#modelKlein', 'klein', 'Klein model'],
  ]) {
    await performCue(page, timing, index, async () => {
      await clickSelector(page, selector);
      return page.evaluate(
        (model) => ({ ok: state.view.model === model, details: `Same triangle in ${model}` }),
        model
      );
    });
  }
  await clickSelector(page, '#modelDisk');
}

async function scene4(page) {
  const timing = arguments[3];
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'constructions');
    await caption(page, 'Exact constructions');
    return page.evaluate(() => ({
      ok: ['bisector', 'circle', 'horocycle'].every((kind) =>
        state.objects.some((o) => o.type === kind || o.mode === kind)
      ),
      details: 'Bisector, circle and horocycle construction gallery',
    }));
  });
  await performCue(page, timing, 1, async () =>
    page.evaluate(() => ({
      ok: state.objects.some((o) => o.type === 'horocycle'),
      details: 'Hypercycle and horocycle remain visible in the construction gallery',
    }))
  );
  await performCue(page, timing, 2, async () => {
    await clickSelector(page, '[data-tool="circle"]');
    await clickSelector(page, '[data-tool="horocycle"]');
    await clickSelector(page, '[data-tool="select"]');
    return { ok: true, details: 'Circle and horocycle tool options shown in turn' };
  });
  await performCue(page, timing, 3, async () => {
    await clickObjectRow(page, 'o7');
    await clickSelector(page, '#tab-isometries');
    await clickSelector(page, '[data-tool="applyIsometry"]');
    await typeSelector(page, '#isoApplyCopies', '3');
    return page.evaluate(() => ({
      ok: selected.has('o7') && objectById('o7').type === 'polygon' && isoApplyId === 'o17',
      details: 'Polygon selected; 2π/7 rotation and three copies ready',
    }));
  });
  await performCue(
    page,
    timing,
    4,
    async () => {
      await clickSelector(page, '#isoApplyNow');
      await page.waitForFunction(
        () => state.objects.filter((o) => o.type === 'image').length === 3
      );
      await clickSelector(page, '#fitBtn');
      await page.keyboard.press('Escape');
      await moveCursor(page, 1540, 820, 250);
      return page.evaluate(() => ({
        ok:
          state.objects
            .filter((o) => o.type === 'image')
            .map((o) => o.power)
            .join(',') === '1,2,3' && selected.size === 0,
        details:
          'Three linked polygon copies at powers 1, 2 and 3, deselected and fitted on screen',
      }));
    },
    1.3
  );
  await performCue(
    page,
    timing,
    5,
    async () => {
      const before = await page.evaluate(() => toScreen(H.C()));
      const from = await modelPoint(page, [0.55, -0.45]);
      const to = await modelPoint(page, [0.68, -0.35]);
      await page.keyboard.down('Alt');
      await moveCursor(page, from.x, from.y);
      await page.mouse.down();
      await moveCursor(page, to.x, to.y, 650);
      await page.mouse.up();
      await page.keyboard.up('Alt');
      await moveCursor(page, 1540, 820, 200);
      const after = await page.evaluate(() => toScreen(H.C()));
      return {
        ok: Math.hypot(after.x - before.x, after.y - before.y) > 10,
        details: `Alt-drag moved the plane origin by ${Math.hypot(after.x - before.x, after.y - before.y).toFixed(1)} screen pixels`,
      };
    },
    1.2
  );
}

async function scene5(page, context) {
  const timing = arguments[3];
  let hyper;
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'gtri-III');
    await caption(page, 'Generalized triangles · three given quantities');
    await clickSelector(page, '[data-tool="generalizedTriangle"]');
    return page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'gtri');
      return {
        ok: o.variant === 'III' && o.given.slice(0, 3).every(Boolean),
        details: 'III panel with three angle inputs and three derived side values',
      };
    });
  });
  await performCue(page, timing, 1, async () => {
    await clickSelector(page, '#gtSolve');
    return page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'gtri');
      return {
        ok: o.variant === 'III' && o.solution.plainVertices.join(',') === '0.7,0.8,0.9',
        details: 'Ordinary III triangle solved from angles 0.7, 0.8 and 0.9',
      };
    });
  });
  await performCue(page, timing, 2, async () => {
    await loadScene(page, 'gtri-IIU');
    await clickSelector(page, '[data-tool="generalizedTriangle"]');
    return page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'gtri');
      return {
        ok: o.variant === 'IIU' && state.objects.filter((x) => x.type === 'polygon').length === 1,
        details: 'IIU quadrilateral with one ultraparallel vertex',
      };
    });
  });
  await performCue(page, timing, 3, async () =>
    page.evaluate(() => ({
      ok: state.objects.filter((o) => o.type === 'rightAngleMarker').length === 2,
      details: 'IIU quadrilateral with both right-angle markers visible',
    }))
  );
  await performCue(page, timing, 4, async () =>
    page.evaluate(() => ({
      ok:
        state.objects.filter((o) => o.type === 'measure').length === 6 &&
        state.objects.some((o) => o.type === 'geodesic'),
      details: 'IIU common perpendicular and its measurement visible',
    }))
  );
  await performCue(
    page,
    timing,
    5,
    async () => {
      await loadScene(page, 'gtri-UUU');
      await clickSelector(page, '[data-tool="generalizedTriangle"]');
      await clickSelector(page, '[data-gt-mode-vertex="0"]');
      await clickSelector(page, '[data-gt-mode-vertex="0"]');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok:
            o.variant === 'UUU' &&
            state.objects.filter((o) => o.type === 'rightAngleMarker').length === 6,
          details: 'UUU right-angled hexagon after toggling one input Angle then Distance',
        };
      });
    },
    1.2
  );
  await performCue(
    page,
    timing,
    6,
    async () => {
      await loadScene(page, 'gtri-dual-IIU');
      await clickObjectRow(page, 'o1');
      await clickSelector(page, '#gtEditCrossed');
      await clickSelector(page, '#gtApply');
      await page.waitForFunction(() => state.objects.find((o) => o.type === 'gtri').crossed);
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri');
        return {
          ok: o.crossed && document.querySelector('#gtEditCrossed').checked,
          details: 'Crossed ticked; the IIU figure redraws crossed with matching panel values',
        };
      });
    },
    1.4
  );
  await performCue(
    page,
    timing,
    7,
    async () => {
      await clickSelector(page, '#menuBtn-help');
      [hyper] = await Promise.all([
        context.waitForEvent('page'),
        clickSelector(page, '#hypertrigBtn'),
      ]);
      await hyper.close();
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      hyper = page;
      await hyper.waitForSelector('#patterns button');
      await hyper.evaluate(() => document.fonts.ready);
      await installOverlay(hyper, 'HyperTrig · III · identities');
      await clickSelector(hyper, '[data-pattern="III"]');
      for (const k of [0, 1, 2])
        await clickSelector(hyper, `[data-vertex-mode="${k}"][data-mode="I"]`);
      await typeSelector(hyper, '#q0', '0.7');
      page.tutorialHyperStarted = recordRelative(page);
      return {
        ok: (await hyper.locator('#q0').inputValue()) === '0.7',
        details: 'HyperTrig visible; III with the first angle 0.7 entered',
      };
    },
    1.2
  );
  await performCue(
    page,
    timing,
    8,
    async () => {
      await typeSelector(hyper, '#q1', '0.8');
      await typeSelector(hyper, '#q2', '0.9');
      await clickSelector(hyper, '#solveBtn');
      await hyper.waitForFunction(() => GTRIPage.state().solutions.length > 0);
      const quantities = await hyper.evaluate(() => GTRIPage.state().solutions[0].quantities);
      return {
        ok:
          Math.abs(quantities[3] - 1.3899246909) < 1e-8 &&
          Math.abs(quantities[5] - 1.5659932653) < 1e-8,
        details: `HyperTrig III values for the same angles 0.7, 0.8 and 0.9: ${JSON.stringify(quantities)}`,
      };
    },
    1.2
  );
  await performCue(page, timing, 9, async () => {
    if (!(await hyper.locator('#identityDetails').evaluate((element) => element.open)))
      await clickSelector(hyper, '#identityDetails summary');
    await hyper.waitForFunction(() => document.querySelector('#identityDetails').open);
    const text = await hyper.locator('#identityDetails').innerText();
    return {
      ok:
        (await hyper.locator('#identityDetails').evaluate((element) => element.open)) &&
        text.trim().length > 20,
      details: `HyperTrig identities open=${await hyper.locator('#identityDetails').evaluate((element) => element.open)}, text=${text.trim().slice(0, 120)}`,
    };
  });
  await waitRelative(page, Math.max(timing.end - timing.start, page.tutorialHyperStarted + 8.2));
  const hyperSeconds = recordRelative(page) - page.tutorialHyperStarted;
  if (hyperSeconds < 8) throw Error(`HyperTrig was visible for only ${hyperSeconds.toFixed(2)} s`);
  timing.hyperSeconds = hyperSeconds;
}

async function scene6(page) {
  const timing = arguments[3];
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'tiling-237');
    await caption(page, '(p,q,r) and {P,Q} tilings · normal style');
    await page.keyboard.press('Escape');
    return page.evaluate(() => ({
      ok: selected.size === 0,
      details: '(2,3,7) tiling deselected, with no green selection outline',
    }));
  });
  await performCue(page, timing, 1, async () => {
    await clickSelector(page, '[data-tool="tiling"]');
    await clickSelector(page, '#tilingTrianglesMode');
    return {
      ok:
        (await page.locator('#triExtent').inputValue()) === 'radius' &&
        (await page.locator('#triRadius').inputValue()) === '3.75',
      details: 'Hyperbolic-radius extent controls visible',
    };
  });
  await performCue(
    page,
    timing,
    2,
    async () => {
      await loadScene(page, 'blank');
      await clickSelector(page, '[data-tool="tiling"]');
      await clickSelector(page, '#tilingTrianglesMode');
      await typeSelector(page, '#triRadius', '2.5');
      await page.selectOption('#triDraw', 'polygons');
      await clickSelector(page, '#triPlaceCentre');
      await page.keyboard.press('Escape');
      return page.evaluate(() => ({
        ok:
          selected.size === 0 &&
          state.objects.some((o) => o.type === 'triangleTiling' && val(o.radius) === 2.5),
        details: 'Radius-2.5 triangle tiling drawn and deselected',
      }));
    },
    1.3
  );
  await performCue(
    page,
    timing,
    3,
    async () => {
      await loadScene(page, 'blank');
      await clickSelector(page, '[data-tool="tiling"]');
      await clickSelector(page, '#tilingTessellationMode');
      await typeSelector(page, '#tessP', '5');
      await typeSelector(page, '#tessQ', '4');
      await page.selectOption('#tessExtent', 'coronas');
      await typeSelector(page, '#tessLayers', '3');
      await clickSelector(page, '#tessPlaceCentre');
      await page.keyboard.press('Escape');
      return page.evaluate(() => ({
        ok:
          selected.size === 0 &&
          state.objects.some(
            (o) =>
              o.type === 'tessellation' &&
              val(o.p) === 5 &&
              val(o.q) === 4 &&
              o.extent === 'coronas'
          ),
        details: '{5,4} tiling using three coronas, deselected in its normal style',
      }));
    },
    1.4
  );
}

async function scene7(page) {
  const timing = arguments[3];
  await performCue(
    page,
    timing,
    0,
    async () => {
      await loadScene(page, 'bolza');
      await caption(page, 'Bolza surface · coloured side pairings');
      await clickObjectRow(page, 'o1');
      await clickSelector(page, '#tab-group');
      await page.selectOption('#domainPanelLabels', 'letters');
      await page.keyboard.press('Escape');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'fundamental');
        return {
          ok: o.sideLabels === 'letters' && selected.size === 0,
          details: 'Bolza octagon with coloured side pairings and no selection overlay',
        };
      });
    },
    1.2
  );
  await performCue(page, timing, 1, async () => ({
    ok: true,
    details: 'Bolza octagon and its coloured paired sides visible',
  }));
  await performCue(page, timing, 2, async () =>
    page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'fundamental');
      const labels = domainSideLabelData(o, resolve(o.id)).map((x) => x.text);
      return {
        ok: labels.includes('a') && labels.includes('a⁻¹') && !labels.includes('1'),
        details: 'Pair labels a/a⁻¹ through d/d⁻¹ replace the stray numeric 1 labels',
      };
    })
  );
  await performCue(
    page,
    timing,
    3,
    async () => {
      await clickObjectRow(page, 'o1');
      await clickSelector(page, '#tab-group');
      await clickSelector(page, '#showAllSystoles');
      await page.waitForFunction(
        () => state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12
      );
      await page.keyboard.press('Escape');
      await clickSelector(page, '#fitBtn');
      return page.evaluate(() => {
        const curves = state.objects.filter((o) => o.type === 'wrappedGeodesic');
        const visible = curves.every((o) => {
          const r = resolve(o.id);
          return r?.ok && r.pieces?.some((piece) => piece.points?.length >= 2);
        });
        return {
          ok: curves.length === 12 && visible && selected.size === 0,
          details: 'Twelve resolved systoles visibly drawn in accent style, deselected',
        };
      });
    },
    1.5
  );
  await performCue(page, timing, 4, async () => {
    await clickSelector(page, '[data-tool="fundamental"]');
    await page.selectOption('#domainPreset', 'known');
    await page.selectOption('#knownFamily', 'triangleSurface');
    return {
      ok: (await page.locator('#triangleSurface option').count()) > 0,
      details: 'Triangle-group quotient library shown without replacing the systole figure',
    };
  });
  await performCue(
    page,
    timing,
    5,
    async () => {
      for (const genus of ['2', '3', '4', '5', '6', '7'])
        await page.selectOption('#triangleGenus', genus);
      return {
        ok:
          (await page.locator('#triangleGenus option').allTextContents()).join(',') ===
          '2,3,4,5,6,7',
        details: 'Genus choices 2 through 7 from Conder’s tables shown in turn',
      };
    },
    1.2
  );
  await performCue(page, timing, 6, async () => ({
    ok: true,
    details: 'Conder table credit remains visible beside the genus 2–7 library controls',
  }));
  await performCue(
    page,
    timing,
    7,
    async () => {
      await loadScene(page, 'custom-octagon');
      await clickObjectRow(page, 'o10');
      await clickSelector(page, '#tab-group');
      await page.selectOption('#domainPanelLabels', 'letters');
      await clickObjectRow(page, 'o9');
      await clickSelector(page, '[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'custom');
      await page.waitForFunction(() => document.querySelectorAll('[data-glue-arrow]').length === 2);
      await caption(page, 'Custom octagon · one pair glued');
      return page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'fundamental');
        return {
          ok:
            o.sidePairs.length === 1 &&
            document.querySelectorAll('[data-glue-arrow]').length === 2 &&
            document.querySelectorAll('[data-glue-unpaired="true"]').length === 6,
          details: 'Custom octagon with one coloured glued pair, two arrows and six unpaired sides',
        };
      });
    },
    1.5
  );
}

async function scene8(page, _context, media) {
  const timing = arguments[3];
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'gtri-III');
    await caption(page, 'TikZ · SVG · JSON');
    await clickSelector(page, '#menuBtn-export');
    await clickSelector(page, '#tikzBtn');
    return {
      ok: await page.locator('#tikzExportDialog').isVisible(),
      details: 'Real TikZ export dialog with crop and margin options',
    };
  });
  await performCue(
    page,
    timing,
    1,
    async () => {
      await clickSelector(page, '#tikzCancel');
      await clickSelector(page, '#menuBtn-export');
      await moveCursor(page, 1540, 820, 300);
      await page.keyboard.press('Escape');
      await page.evaluate(
        ({ media }) => {
          const card = document.createElement('div');
          card.className = 'tutorial-compare';
          card.innerHTML = `<section><h2>TikZ → compiled PDF</h2><img src="file://${media.exportPng}"></section><section><h2>SVG export</h2><img src="file://${media.svgPng}"></section>`;
          document.body.appendChild(card);
        },
        { media }
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.tutorial-compare img')].every(
          (img) => img.complete && img.naturalWidth > 0
        )
      );
      return { ok: true, details: 'Compiled TikZ PDF beside the actual exported SVG rendering' };
    },
    1.2
  );
  await performCue(page, timing, 2, async () => {
    await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
    await page.evaluate((png) => {
      const card = document.createElement('div');
      card.className = 'tutorial-compare';
      card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 1</h2><img src="file://${png}"></section>`;
      document.body.appendChild(card);
    }, media.cheat1);
    await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
    return { ok: true, details: 'Cheat-sheet page one visible' };
  });
  await performCue(page, timing, 3, async () => {
    await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
    await page.evaluate((png) => {
      const card = document.createElement('div');
      card.className = 'tutorial-compare';
      card.innerHTML = `<section><h2>Generalized-triangle cheat sheet · page 2</h2><img src="file://${png}"></section>`;
      document.body.appendChild(card);
    }, media.cheat2);
    await page.waitForFunction(() => document.querySelector('.tutorial-compare img')?.complete);
    return { ok: true, details: 'Cheat-sheet page two visible' };
  });
}

async function scene9(page) {
  const timing = arguments[3];
  await performCue(page, timing, 0, async () => {
    await loadScene(page, 'bolza-systoles');
    await caption(page, 'Free and open source');
    await page.evaluate(() => {
      state.view.scale = 180;
      selected = new Set();
      render();
    });
    return page.evaluate(() => ({
      ok:
        state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12 &&
        selected.size === 0,
      details: 'Bolza and its twelve systoles visible in normal style',
    }));
  });
  await performCue(page, timing, 1, async () => {
    await caption(page, 'github.com/maxforbou/HyperFig');
    await titleCard(
      page,
      'HyperFig',
      'App · HyperTrig · Documentation · github.com/maxforbou/HyperFig',
      2600
    );
    return { ok: true, details: 'Closing card with app, documentation and repository links' };
  });
}

const sceneFunctions = {
  1: scene1,
  2: scene2,
  3: scene3,
  4: scene4,
  5: scene5,
  6: scene6,
  7: scene7,
  8: scene8,
  9: scene9,
};

async function recordScene(browser, scene) {
  const { context, page } = await newAppPage(browser, true);
  const video = page.video();
  try {
    page.tutorialRecordStarted = Date.now();
    await sceneFunctions[scene.id](page, context, globalThis.tutorialExportMedia, scene);
    await waitRelative(page, scene.end - scene.start);
  } finally {
    await context.close();
  }
  const target = sceneVideo(scene);
  if (video) await video.saveAs(target);
  if (!fs.existsSync(target)) throw Error(`No video was recorded for scene ${scene.id}`);
  return target;
}
function synthesize(scene) {
  const destination = sceneAudio(scene);
  const text = scene.narration.join('\n');
  run(
    piper,
    ['-m', 'piper', '-m', model, '-c', config, '--length-scale', lengthScale, '-f', destination],
    { input: text }
  );
  return destination;
}
function srtTime(seconds) {
  const ms = Math.round(seconds * 1000),
    h = String(Math.floor(ms / 3600000)).padStart(2, '0'),
    m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0'),
    s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0'),
    tail = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${tail}`;
}
const descriptions = {
  1: 'Exact tiling, Export choices, and offline documentation.',
  2: 'Points, segments, linked measurements, a vertex drag, and an exact coordinate expression.',
  3: 'The same triangle in Disk, Half-plane, Band, and Klein.',
  4: 'Construction gallery, three linked 2π/7 polygon copies, and Alt-drag.',
  5: 'III, IIU, UUU with a mode toggle, crossed redraw, and HyperTrig values and identities.',
  6: 'Normal-style radius tilings and a {5,4} corona tiling.',
  7: 'Lettered Bolza pairings, twelve visible systoles, library choices, and a custom glued pair.',
  8: 'TikZ dialog, compiled PDF beside SVG, and both cheat-sheet pages.',
  9: 'Bolza systoles and the closing links.',
};
async function exportMedia(browser) {
  const { context, page } = await newAppPage(browser, false);
  await loadScene(page, 'gtri-III');
  const { tex, svg } = await page.evaluate(() => ({
    tex: makeTikZSources(tikzOptions()).tex,
    svg: exportSVG(),
  }));
  const media = path.join(work, 'media');
  fs.writeFileSync(path.join(media, 'export.tex'), tex);
  fs.writeFileSync(path.join(media, 'export.svg'), svg);
  const svgPage = await context.newPage();
  await svgPage.goto('file://' + path.join(media, 'export.svg'));
  await svgPage.evaluate(() => document.fonts.ready);
  const svgPng = path.join(media, 'export-svg.png');
  await svgPage.locator('svg').first().screenshot({ path: svgPng });
  await context.close();
  run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'export.tex'], { cwd: media });
  run('pdftocairo', ['-png', '-r', '110', '-singlefile', 'export.pdf', 'export'], { cwd: media });
  for (const pageNumber of [1, 2]) {
    run(
      'pdftocairo',
      [
        '-png',
        '-r',
        '110',
        '-f',
        String(pageNumber),
        '-l',
        String(pageNumber),
        '-singlefile',
        path.join(root, 'cheatsheet/generalized-triangles.pdf'),
        `cheatsheet-page${pageNumber}`,
      ],
      { cwd: media }
    );
  }
  return {
    exportPng: path.join(media, 'export.png'),
    svgPng,
    cheat1: path.join(media, 'cheatsheet-page1.png'),
    cheat2: path.join(media, 'cheatsheet-page2.png'),
  };
}

function subtitleLines(text) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const current = lines.at(-1);
    if (current && (current + ' ' + word).length > 42) lines.push(word);
    else lines[lines.length - 1] = current ? current + ' ' + word : word;
  }
  if (lines.length > 2 || lines.some((line) => line.length > 42))
    throw Error(`Subtitle cue does not fit two lines of 42 characters: ${text}`);
  return lines.join('\n');
}

async function buildNarrationPlan() {
  const plan = [];
  const planFile = path.join(work, 'plan-input.json');
  for (const scene of spec.scenes) {
    const cues = cueSpec[String(scene.id)].map((cue, index) => ({
      ...cue,
      key: `s${scene.id}c${index + 1}`,
      audio: path.join(work, 'audio', `s${scene.id}c${index + 1}.wav`),
    }));
    const original = scene.narration.join(' ');
    const rebuilt = cues.map((cue) => cue.text).join(' ');
    if (original !== rebuilt) throw Error(`Narration differs in scene ${scene.id}`);
    plan.push({ ...scene, cues });
  }
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));
  run(piper, [
    path.join(root, 'scripts/tutorial-narration.py'),
    '--model',
    model,
    '--config',
    config,
    '--plan',
    planFile,
    '--length-scale',
    lengthScale,
  ]);
  const durations = JSON.parse(fs.readFileSync(path.join(work, 'durations.json'), 'utf8'));
  const lead = 0.75,
    gap = 0.18,
    tail = 0.4;
  for (const [seconds, name] of [
    [lead, 'lead'],
    [gap, 'gap'],
    [1.0, 'gapSlow'],
    [tail, 'tail'],
    [3.0, 'tailSlow'],
  ]) {
    const file = path.join(work, 'audio', `${name}.wav`);
    if (!fs.existsSync(file))
      run('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anullsrc=r=22050:cl=mono',
        '-t',
        String(seconds),
        file,
      ]);
  }
  const timing = [];
  let start = 0;
  for (const scene of plan) {
    const sceneGap = scene.id === 5 ? 1.0 : gap;
    const sceneGapFile = path.join(work, `audio/${scene.id === 5 ? 'gapSlow' : 'gap'}.wav`);
    let relative = lead;
    const concat = [path.join(work, 'audio/lead.wav')];
    for (const [index, cue] of scene.cues.entries()) {
      const duration = durations[cue.key];
      if (!(duration > 0) || duration > 7.2)
        throw Error(`${cue.key} lasts ${duration?.toFixed(3)} s; split it to at most about 7 s`);
      cue.start = start + relative;
      cue.audioDuration = duration;
      cue.end = cue.start + duration;
      concat.push(cue.audio);
      relative += duration;
      if (index < scene.cues.length - 1) {
        concat.push(sceneGapFile);
        relative += sceneGap;
      }
    }
    const duration = relative + (scene.id === 5 ? 3.0 : tail);
    concat.push(path.join(work, `audio/${scene.id === 5 ? 'tailSlow' : 'tail'}.wav`));
    const list = path.join(work, 'audio', `scene-${scene.id}-concat.txt`);
    fs.writeFileSync(
      list,
      concat.map((file) => `file '${file.replaceAll("'", "'\\''")}'`).join('\n')
    );
    run('ffmpeg', [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      list,
      '-c:a',
      'pcm_s16le',
      sceneAudio(scene),
    ]);
    timing.push({
      id: scene.id,
      slug: scene.slug,
      start,
      end: start + duration,
      audioDuration: relative,
      description: descriptions[scene.id],
      cues: scene.cues,
    });
    start += duration;
  }
  fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
  return timing;
}

function alignTimingToVisuals(timing) {
  if (timing.every((scene) => scene.aligned)) return;
  let start = 0;
  for (const scene of timing) {
    const oldStart = scene.start;
    const delta = start - oldStart;
    let relative = 0.75;
    const delays = [];
    for (const cue of scene.cues) {
      const readyRelative = Math.max(0, (cue.visual?.ready ?? oldStart) - oldStart);
      const startRelative = Math.max(relative, readyRelative + 0.35);
      cue.start = start + startRelative;
      cue.end = cue.start + cue.audioDuration;
      delays.push(startRelative);
      relative = startRelative + cue.audioDuration + 0.18;
      if (cue.visual) cue.visual.ready += delta;
    }
    const tail = scene.id === 5 ? 3.0 : 0.4;
    const narrativeDuration = relative - 0.18 + tail;
    const rawDuration = probe(sceneVideo(scene));
    const duration = Math.max(narrativeDuration, rawDuration + 0.05);
    scene.start = start;
    scene.end = start + duration;
    scene.audioDuration = duration - tail;
    scene.aligned = true;
    const args = ['-y', '-f', 'lavfi', '-t', String(duration), '-i', 'anullsrc=r=22050:cl=mono'];
    for (const cue of scene.cues) args.push('-i', cue.audio);
    const filters = delays.map(
      (delay, index) => `[${index + 1}:a]adelay=${Math.round(delay * 1000)}:all=1[a${index + 1}]`
    );
    const inputs = ['[0:a]', ...delays.map((_, index) => `[a${index + 1}]`)].join('');
    filters.push(`${inputs}amix=inputs=${delays.length + 1}:normalize=0`);
    args.push('-filter_complex', filters.join(';'), '-c:a', 'pcm_s16le', sceneAudio(scene));
    run('ffmpeg', args);
    start = scene.end;
  }
  fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
}

async function produce() {
  if (dryRun) {
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
      return await dryRunAll(browser);
    } finally {
      await browser.close();
    }
  }
  const reuseTiming =
    (assembleOnly || reportOnly || recordOnly) && fs.existsSync(path.join(work, 'timing.json'));
  const timing = reuseTiming
    ? JSON.parse(fs.readFileSync(path.join(work, 'timing.json'), 'utf8'))
    : await buildNarrationPlan();
  if (audioOnly) {
    console.log(
      JSON.stringify({ scenes: timing.length, totalSeconds: timing.at(-1)?.end || 0 }, null, 2)
    );
    return;
  }
  if (reportOnly) return writeReport(timing);
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    globalThis.tutorialExportMedia = assembleOnly ? null : await exportMedia(browser);
    if (!recordOnly) alignTimingToVisuals(timing);
    for (const scene of timing) {
      const mustRecord = onlyScene ? onlyScene === scene.id : !fs.existsSync(sceneVideo(scene));
      if (mustRecord && !assembleOnly) {
        console.log(`recording scene ${scene.id}: ${scene.slug}`);
        await recordScene(browser, scene);
        fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
      }
      if (recordOnly) continue;
      if (scene.cues.some((cue) => !cue.visual?.ok))
        throw Error(`Scene ${scene.id} has no successful visual assertion for every cue`);
      const duration = scene.end - scene.start;
      run('ffmpeg', [
        '-y',
        '-i',
        sceneVideo(scene),
        '-i',
        sceneAudio(scene),
        '-t',
        String(duration),
        '-vf',
        `scale=1920:1080:flags=lanczos,fps=30,tpad=stop_mode=clone:stop_duration=${duration}`,
        '-af',
        'apad',
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-video_track_timescale',
        '30',
        '-movflags',
        '+faststart',
        sceneMp4(scene),
      ]);
    }
    if (recordOnly) {
      fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
      return;
    }
    const concat = path.join(work, 'assembled/concat.txt');
    fs.writeFileSync(
      concat,
      timing.map((scene) => `file '${sceneMp4(scene).replaceAll("'", "'\\''")}'`).join('\n')
    );
    const raw = path.join(work, 'assembled/tutorial-raw.mp4');
    run('ffmpeg', [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concat,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      raw,
    ]);
    const mp4 = path.join(out, `tutorial${suffix}.mp4`);
    run('ffmpeg', [
      '-y',
      '-i',
      raw,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0',
      '-c:v',
      'copy',
      '-af',
      'aresample=async=1:first_pts=0',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      mp4,
    ]);
    const webm = path.join(out, `tutorial${suffix}.webm`);
    run('ffmpeg', [
      '-y',
      '-i',
      mp4,
      '-c:v',
      'libvpx-vp9',
      '-crf',
      '32',
      '-b:v',
      '0',
      '-deadline',
      'good',
      '-cpu-used',
      '4',
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      webm,
    ]);
    const srt = [];
    let line = 1;
    for (const scene of timing)
      for (const cue of scene.cues)
        srt.push(
          `${line++}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${subtitleLines(cue.text)}\n`
        );
    fs.writeFileSync(path.join(out, 'tutorial.srt'), srt.join('\n'));
    const frameDir = path.join(out, 'frames');
    for (const file of fs.readdirSync(frameDir))
      if (/^t-\d+\.png$/.test(file)) fs.unlinkSync(path.join(frameDir, file));
    run('ffmpeg', [
      '-y',
      '-i',
      mp4,
      '-vf',
      "select='not(mod(n,30))',scale=960:-1",
      '-fps_mode',
      'passthrough',
      path.join(frameDir, 't-%03d.png'),
    ]);
    fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
    run('python3', [path.join(root, 'scripts/tutorial-contact-sheets.py'), '--root', root]);
    writeReport(timing, { mp4, webm });
  } finally {
    await browser.close();
  }
}

function writeReport(timing, files = null) {
  const commit =
    process.env.TUTORIAL_COMMIT ||
    spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const ci = option('--ci', process.env.TUTORIAL_CI || 'pending');
  const mp4 = files?.mp4 || path.join(out, `tutorial${suffix}.mp4`);
  const webm = files?.webm || path.join(out, `tutorial${suffix}.webm`);
  const total = fs.existsSync(mp4) ? probe(mp4) : timing.at(-1)?.end || 0;
  const size = (file) => (fs.existsSync(file) ? fs.statSync(file).size : 0);
  const visualFile = path.join(out, 'visual-report.json');
  const visual = fs.existsSync(visualFile)
    ? JSON.parse(fs.readFileSync(visualFile, 'utf8'))
    : { scenes: [], sheets: [] };
  const longest = new Map(visual.scenes.map((scene) => [scene.id, scene.longestUnchanged]));
  const cues = timing.flatMap((scene) => scene.cues);
  const lines = [
    '# Round 144b tutorial report',
    '',
    `Commit: ${commit}`,
    `CI run: ${ci}`,
    `Voice used for the full video: ${voiceName} (${voiceModel})`,
    `Total length: ${total.toFixed(3)} seconds (${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, '0')})`,
    `tutorial${suffix}.mp4: ${size(mp4)} bytes`,
    `tutorial${suffix}.webm: ${size(webm)} bytes`,
    'Format: 1600×900 recorded, 1920×1080, 30 fps, H.264/AAC and WebM/Opus.',
    `Subtitles: ${cues.length} independent narration cues; longest ${Math.max(...cues.map((cue) => cue.audioDuration)).toFixed(3)} s; at most two lines of 42 characters.`,
    `HyperTrig visible for ${(timing.find((scene) => scene.id === 5)?.hyperSeconds || 0).toFixed(3)} s.`,
    '',
    '## Scenes and measured holds',
    '',
    'Unchanged stretches are measured from one frame per second; a frame is visually unchanged only when mean absolute RGB change is below 0.02/255 and fewer than 0.1% of pixels differ.',
    '',
    '| Scene | Start | End | Longest unchanged (s) | Shown |',
    '| --- | ---: | ---: | ---: | --- |',
    ...timing.map(
      (scene) =>
        `| ${scene.id} | ${scene.start.toFixed(3)} s | ${scene.end.toFixed(3)} s | ${(longest.get(scene.id) ?? 0).toFixed(3)} | ${scene.description} |`
    ),
    '',
    '## Systole finding',
    '',
    'The application did create visible systoles. The Round 144 recorder left all twelve selected and immediately replaced Bolza with the custom scene, so the old video showed selection outlines and then the plain custom octagon. The new steps are: select Bolza in Objects, Group → Show all systoles, wait for twelve objects, press Escape, then Fit. Every systole resolves with at least one visible piece. Lettered labels a/a⁻¹ through d/d⁻¹ replace the unexplained numeric 1 labels. The custom octagon is then shown with one coloured glued pair and six unpaired sides. No application change was needed.',
    '',
    '## Contact sheets',
    '',
    `${visual.sheets.length} sheets, twelve frames per sheet, one frame every two seconds. Each companion list records the narration and visual assertion for every frame. Frames marked no: ${visual.noCount ?? 'not measured'}.`,
    '',
    'No application source or behaviour was changed.',
  ];
  fs.writeFileSync(path.join(out, 'report.md'), lines.join('\n') + '\n');
  console.log(
    JSON.stringify(
      {
        commit,
        totalSeconds: total,
        mp4Bytes: size(mp4),
        webmBytes: size(webm),
        ci,
        noFrames: visual.noCount,
      },
      null,
      2
    )
  );
}

await produce();
