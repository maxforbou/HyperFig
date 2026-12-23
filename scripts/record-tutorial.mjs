#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const spec = JSON.parse(fs.readFileSync(path.join(root, 'tutorial/script.json'), 'utf8'));
const work = path.join(root, '.scratch/tutorial');
const out = path.join(root, 'results/round144');
for (const dir of [work, out]) fs.mkdirSync(dir, { recursive: true });
const args = process.argv.slice(2);
const option = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const dryRun = args.includes('--dry-run');
const reportOnly = args.includes('--report-only');
const assembleOnly = args.includes('--assemble-only');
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
}
async function clickSelector(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: 'visible', timeout: 10000 });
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
    syncUI();
    render();
  }, text);
  await sleep(250);
}
async function clickModel(page, z) {
  const point = await page.evaluate((z) => toScreen(H.C(z[0], z[1])), z);
  await clickAt(page, point.x, point.y);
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

async function scene1(page) {
  await loadScene(page, 'tiling-237');
  await caption(page, 'maxforbou.github.io/HyperFig');
  await titleCard(page, 'HyperFig', 'Figures in the hyperbolic plane', 2500);
  await loadScene(page, 'blank');
}
async function scene2(page) {
  await loadScene(page, 'blank');
  await caption(page, 'Point (P) · Segment (J) · Measure');
  const A = [-0.36, -0.12],
    B = [0.34, -0.04],
    C = [-0.08, 0.39];
  await clickSelector(page, '[data-tool="point"]');
  for (const z of [A, B, C]) await clickModel(page, z);
  await clickSelector(page, '[data-tool="segment"]');
  for (const [a, b] of [
    [A, B],
    [B, C],
    [C, A],
  ]) {
    await clickModel(page, a);
    await clickModel(page, b);
  }
  await clickSelector(page, '[data-tool="polygon"]');
  for (const z of [A, B, C]) await clickModel(page, z);
  await clickModel(page, C);
  await clickModel(page, C);
  await clickSelector(page, '[data-tool="measure"]');
  await clickSelector(page, '#measureMode');
  await page.selectOption('#measureMode', 'angle');
  await clickModel(page, [-0.01, -0.08]);
  await clickModel(page, [-0.22, 0.135]);
  await clickModel(page, [-0.01, -0.08]);
  await clickModel(page, [0.13, 0.175]);
  await page.selectOption('#measureMode', 'auto');
  await clickModel(page, [-0.01, -0.08]);
  await page.selectOption('#measureMode', 'area');
  await clickModel(page, [-0.05, 0.07]);
  const from = await page.evaluate(() => toScreen(H.C(-0.36, -0.12)));
  const to = await page.evaluate(() => toScreen(H.C(-0.43, -0.015)));
  await moveCursor(page, from.x, from.y);
  await page.mouse.down();
  await moveCursor(page, to.x, to.y, 650);
  await page.mouse.up();
}
async function scene3(page) {
  await loadScene(page, 'triangle');
  await caption(page, 'Disk · Half-plane · Band · Klein');
  for (const selector of ['#modelHalf', '#modelBand', '#modelKlein', '#modelDisk'])
    await clickSelector(page, selector);
}
async function scene4(page) {
  await loadScene(page, 'constructions');
  await caption(page, 'Isometries make linked copies');
  await clickModel(page, [-0.05, 0.07]);
  await clickSelector(page, '#tab-isometries');
  await clickSelector(page, '[data-tool="applyIsometry"]');
  await typeSelector(page, '#isoApplyCopies', '3');
  await clickSelector(page, '#isoApplyNow');
  const from = await page.evaluate(() => toScreen(H.C(0.05, 0.05)));
  const to = await page.evaluate(() => toScreen(H.C(0.22, 0.12)));
  await page.keyboard.down('Alt');
  await moveCursor(page, from.x, from.y);
  await page.mouse.down();
  await moveCursor(page, to.x, to.y, 500);
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await clickSelector(page, '#centreSelectionBtn');
}
async function scene5(page, context) {
  await loadScene(page, 'gtri-III');
  await caption(page, 'types I and U · crossed · HyperTrig');
  await clickSelector(page, '[data-tool="generalizedTriangle"]');
  await clickSelector(page, '#gtSolve');
  await loadScene(page, 'gtri-IIU');
  await sleep(450);
  await loadScene(page, 'gtri-UUU');
  await clickSelector(page, '[data-gt-mode-vertex="0"]');
  await clickSelector(page, '[data-gt-mode-vertex="0"]');
  await loadScene(page, 'gtri-crossed-IIU');
  await clickSelector(page, '#gtCrossed');
  await clickSelector(page, '#gtCrossed');
  await clickSelector(page, '#menuBtn-help');
  const [hyper] = await Promise.all([
    context.waitForEvent('page'),
    clickSelector(page, '#hypertrigBtn'),
  ]);
  await hyper.setViewportSize({ width: 1600, height: 900 });
  await hyper.waitForSelector('#patterns button');
  await hyper.evaluate(() => document.fonts.ready);
  await installOverlay(hyper, 'types I and U · crossed · HyperTrig');
  await clickSelector(hyper, '[data-pattern="III"]');
  await typeSelector(hyper, '#q0', '0.7');
  await typeSelector(hyper, '#q1', '0.8');
  await typeSelector(hyper, '#q2', '0.9');
  await clickSelector(hyper, '#solveBtn');
  await clickSelector(hyper, '#identityDetails');
  await sleep(800);
  await hyper.close();
}
async function scene6(page) {
  await loadScene(page, 'tiling-237');
  await caption(page, '(p,q,r) and {P,Q} tilings');
  await clickSelector(page, '[data-tool="tiling"]');
  await clickSelector(page, '#tilingTrianglesMode');
  await clickSelector(page, '#triPlaceCentre');
  await clickSelector(page, '[data-tool="tiling"]');
  await clickSelector(page, '#tilingTrianglesMode');
  await typeSelector(page, '#triRadius', '2.5');
  await page.selectOption('#triDraw', 'polygons');
  await clickSelector(page, '#tilingTessellationMode');
  await typeSelector(page, '#tessP', '5');
  await typeSelector(page, '#tessQ', '4');
  await clickSelector(page, '#tessPlaceCentre');
}
async function scene7(page) {
  await loadScene(page, 'bolza');
  await caption(page, 'Bolza surface · 12 systoles');
  await page.evaluate(() => {
    selected = new Set([state.objects.find((o) => o.type === 'fundamental').id]);
    renderGroupPanel();
  });
  await clickSelector(page, '#tab-group');
  await clickSelector(page, '#showAllSystoles');
  await page.waitForFunction(
    () => state.objects.filter((o) => o.type === 'wrappedGeodesic').length >= 12
  );
  await loadScene(page, 'custom-octagon');
}
async function scene8(page, _context, exportCode) {
  await loadScene(page, 'gtri-III');
  await caption(page, 'TikZ · SVG · JSON');
  await clickSelector(page, '#menuBtn-export');
  await clickSelector(page, '#tikzBtn');
  await sleep(700);
  await clickSelector(page, '#tikzCancel');
  const exportPng = path.join(work, 'media/export.png');
  await page.evaluate(
    ({ exportCode, exportPng }) => {
      const card = document.createElement('div');
      card.className = 'tutorial-compare';
      card.innerHTML = `<section><h2>TikZ export</h2><pre>${exportCode}</pre></section><section><h2>Compiled PDF</h2><img src="file://${exportPng}"></section>`;
      document.body.appendChild(card);
    },
    { exportCode, exportPng }
  );
  await sleep(3000);
  await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
  const cheatPng = path.join(work, 'media/cheatsheet-page1.png');
  await page.evaluate((cheatPng) => {
    const card = document.createElement('div');
    card.className = 'tutorial-compare';
    card.innerHTML = `<section><h2>Generalized-triangle cheat sheet</h2><img src="file://${cheatPng}"></section>`;
    document.body.appendChild(card);
  }, cheatPng);
  await sleep(1800);
  await page.evaluate(() => document.querySelector('.tutorial-compare')?.remove());
}
async function scene9(page) {
  await loadScene(page, 'bolza-systoles');
  await caption(page, 'github.com/maxforbou/HyperFig');
  await page.evaluate(() => {
    state.view.scale = 180;
    render();
  });
  await titleCard(
    page,
    'HyperFig',
    'App · HyperTrig · Documentation · github.com/maxforbou/HyperFig',
    2600
  );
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
    await sceneFunctions[scene.id](page, context, globalThis.tutorialExportCode);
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
  1: 'Title card over the {7,3} radius-3.75 tiling, then the empty Poincaré disk.',
  2: 'Three points, geodesic segments, polygon, measurements and a live vertex drag.',
  3: 'The same triangle in Half-plane, Band, Klein, then back to Disk.',
  4: 'Perpendicular bisector, circle, horocycle, three linked 2π/7 copies, Alt-drag and centre on selection.',
  5: 'III, IIU, UUU, crossed IIU, then Help → HyperTrig with typed III inputs and identities.',
  6: '(2,3,7) checkerboard at radius 3.75, radius 2.5, then {5,4} r-polygons.',
  7: 'Bolza side pairings, all twelve systoles, and a custom octagon with its first side pair.',
  8: 'The real TikZ dialog, exact export code beside its compiled PDF, and cheat-sheet page one.',
  9: 'Bolza zoomed out and the closing links.',
};
async function exportMedia(browser) {
  const { context, page } = await newAppPage(browser, false);
  await loadScene(page, 'gtri-III');
  const tex = await page.evaluate(() => makeTikZSources(tikzOptions()).tex);
  await context.close();
  const texFile = path.join(work, 'media/export.tex');
  fs.writeFileSync(texFile, tex);
  run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'export.tex'], {
    cwd: path.join(work, 'media'),
  });
  run('pdftocairo', ['-png', '-r', '110', '-singlefile', 'export.pdf', 'export'], {
    cwd: path.join(work, 'media'),
  });
  run(
    'pdftocairo',
    [
      '-png',
      '-r',
      '110',
      '-f',
      '1',
      '-l',
      '1',
      '-singlefile',
      path.join(root, 'cheatsheet/generalized-triangles.pdf'),
      'cheatsheet-page1',
    ],
    {
      cwd: path.join(work, 'media'),
    }
  );
  const lines = tex.split('\n');
  return lines
    .slice(0, 48)
    .join('\n')
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
async function produce() {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    if (dryRun) return await dryRunAll(browser);
    if (assembleOnly) {
      for (const scene of spec.scenes) {
        for (const file of [sceneVideo(scene), sceneAudio(scene)])
          if (!fs.existsSync(file)) throw Error(`Cannot assemble without ${file}`);
      }
    }
    const exportCode = reportOnly || assembleOnly ? null : await exportMedia(browser);
    if (exportCode) {
      // Kept outside the application: this is only the recording overlay.
      await newAppPage(browser, false).then(async ({ context, page }) => {
        await page.evaluate((code) => {
          window.tutorialExportCode = code;
        }, exportCode);
        await context.close();
      });
      globalThis.tutorialExportCode = exportCode;
    }
    const timing = [];
    let start = 0;
    for (const scene of spec.scenes) {
      const mustRecord = onlyScene === scene.id || !fs.existsSync(sceneVideo(scene));
      if (mustRecord && !reportOnly && !assembleOnly) {
        console.log(`recording scene ${scene.id}: ${scene.slug}`);
        await recordScene(browser, scene);
      }
      if (!reportOnly && !assembleOnly) {
        run(
          piper,
          [
            '-m',
            'piper',
            '-m',
            model,
            '-c',
            config,
            '--length-scale',
            lengthScale,
            '-f',
            sceneAudio(scene),
          ],
          {
            input: scene.narration.join('\n'),
          }
        );
      }
      const audioDuration = probe(sceneAudio(scene));
      const duration = audioDuration + 0.4;
      if (!reportOnly) {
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
      timing.push({
        id: scene.id,
        slug: scene.slug,
        start,
        end: start + duration,
        audioDuration,
        description: descriptions[scene.id],
      });
      start += duration;
    }
    if (reportOnly) return writeReport(timing);
    const concat = path.join(work, 'assembled/concat.txt');
    fs.writeFileSync(
      concat,
      timing.map((scene) => `file '${sceneMp4(scene).replaceAll("'", "'\\''")}'`).join('\n')
    );
    const mp4 = path.join(out, `tutorial${suffix}.mp4`);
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
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      webm,
    ]);
    for (const [sample, modelName] of [
      ['voice-A', spec.voiceA],
      ['voice-B', spec.voiceB],
    ]) {
      const wav = path.join(work, `audio/${sample}.wav`);
      run(
        piper,
        [
          '-m',
          'piper',
          '-m',
          path.join(voiceDir, modelName + '.onnx'),
          '-c',
          path.join(voiceDir, modelName + '.onnx.json'),
          '-f',
          wav,
        ],
        {
          input: spec.scenes[0].narration.join('\n'),
        }
      );
      run('ffmpeg', [
        '-y',
        '-i',
        wav,
        '-codec:a',
        'libmp3lame',
        '-b:a',
        '128k',
        path.join(out, sample + '.mp3'),
      ]);
    }
    const srt = [];
    let line = 1;
    for (const scene of timing) {
      for (const text of spec.scenes.find((s) => s.id === scene.id).narration) {
        srt.push(
          `${line++}\n${srtTime(scene.start)} --> ${srtTime(scene.start + scene.audioDuration)}\n${text}\n`
        );
      }
    }
    fs.writeFileSync(path.join(out, 'tutorial.srt'), srt.join('\n'));
    for (const file of fs.readdirSync(path.join(out, 'frames')))
      fs.unlinkSync(path.join(out, 'frames', file));
    run('ffmpeg', [
      '-y',
      '-i',
      mp4,
      '-vf',
      'fps=1,scale=960:-1',
      path.join(out, 'frames/t-%03d.png'),
    ]);
    fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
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
  const mp4 = files?.mp4 || path.join(out, `tutorial${suffix}.mp4`),
    webm = files?.webm || path.join(out, `tutorial${suffix}.webm`);
  const expectedTotal = timing.at(-1)?.end || 0,
    total = fs.existsSync(mp4) ? probe(mp4) : expectedTotal,
    size = (file) => (fs.existsSync(file) ? fs.statSync(file).size : 0);
  const lines = [
    '# Round 144 tutorial report',
    '',
    `Commit: ${commit}`,
    `CI run: ${ci}`,
    `Voice used for the full video: ${voiceName} (${voiceModel})`,
    `Total length: ${total.toFixed(3)} seconds (${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, '0')})`,
    `tutorial${suffix}.mp4: ${size(mp4)} bytes`,
    `tutorial${suffix}.webm: ${size(webm)} bytes`,
    'Frame rate and format: 1600×900 recorded, 1920×1080, 30 fps, H.264/AAC; WebM/Opus.',
    '',
    '## Scenes',
    '',
    '| Scene | Start | End | Shown |',
    '| --- | ---: | ---: | --- |',
    ...timing.map(
      (scene) =>
        `| ${scene.id} | ${scene.start.toFixed(3)} s | ${scene.end.toFixed(3)} s | ${scene.description} |`
    ),
    '',
    '## Departures from the storyboard',
    '',
    '- Scene 3 follows the new model order: Half-plane, Band, Klein, then Disk, with the corrected narration.',
    '- Scene 5 opens HyperTrig through Help and types III with angles 0.7, 0.8 and 0.9; there is no send-to-HyperTrig button.',
    '- Scene 8 retains the real crop-margin option. The app has no code-preview pane, so the recording overlay places the exact exported TikZ beside the PDF compiled from that same source.',
    '- Scenes 1 and 6 use the default radius 3.75. The title tiling and checkerboard are actual app geometry.',
    '- Construction examples in Scene 4 begin from a reproducible scene file; the three linked copies are made with Isometries → Copy.',
    '- The custom-octagon step shows the first completed side pair rather than attempting an entire gluing demonstration.',
    '',
    'No application source or behaviour was changed.',
  ];
  fs.writeFileSync(path.join(out, 'report.md'), lines.join('\n') + '\n');
  console.log(
    JSON.stringify(
      { commit, totalSeconds: total, mp4Bytes: size(mp4), webmBytes: size(webm), ci },
      null,
      2
    )
  );
}
await produce();
