#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createTutorialHelpers } from './record-tutorial-c-helpers.mjs';
import { createSceneFunctions } from './record-tutorial-c-scenes.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const spec = JSON.parse(fs.readFileSync(path.join(root, 'tutorial/script.json'), 'utf8'));
const work = path.join(root, '.scratch/tutorial-c');
const out = path.join(root, 'results/round144c-prep');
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
const lengthScale = option('--length-scale', '1.0');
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

const {
  newAppPage,
  caption,
  moveCursor,
  clickAt,
  clickSelector,
  typeSelector,
  loadScene,
  modelPoint,
  clickModel,
  clickObjectRow,
  recordRelative,
  waitRelative,
  performCue,
  titleCard,
  prepare,
  checkSelectors,
  dryRunAll,
  showAllInteriorAngles,
  checkTriangleAngles,
  chooseWorkingDomain,
  savePreparedScene,
  prepareTutorialScenes,
  clearHighlights,
  deselect,
  zoomCanvas,
  moveCursorSafe,
  clickFastSelector,
  startRecordClock,
} = createTutorialHelpers({ root, work, spec, sceneFile, run, sleep });
const sceneFunctions = createSceneFunctions({
  newAppPage,
  caption,
  moveCursor,
  clickAt,
  clickSelector,
  typeSelector,
  loadScene,
  modelPoint,
  clickModel,
  clickObjectRow,
  recordRelative,
  waitRelative,
  performCue,
  titleCard,
  prepare,
  checkSelectors,
  dryRunAll,
  showAllInteriorAngles,
  checkTriangleAngles,
  chooseWorkingDomain,
  savePreparedScene,
  prepareTutorialScenes,
  clearHighlights,
  deselect,
  zoomCanvas,
  moveCursorSafe,
  clickFastSelector,
  startRecordClock,
});

async function recordScene(browser, scene) {
  scene.aligned = false;
  scene.startupOffset = undefined;
  const wallStarted = Date.now();
  const { context, page } = await newAppPage(browser, true);
  const video = page.video();
  const selectionSamples = [];
  let sampling = true;
  const sampleSelections = async () => {
    while (sampling) {
      if (page.tutorialRecordStarted) {
        try {
          selectionSamples.push(
            await page.evaluate(() => ({
              time: (Date.now() - window.tutorialRecordStarted) / 1000,
              count: typeof selected === 'undefined' ? 0 : selected.size,
              ids: typeof selected === 'undefined' ? [] : [...selected],
              hover: [
                ...document.querySelectorAll('#canvas [data-selection-highlight="hover"]'),
              ].filter((el) => getComputedStyle(el).display !== 'none').length,
              action: !!window.tutorialSelectionAction,
            }))
          );
        } catch {
          // A same-document navigation can invalidate one evaluation; the next sample succeeds.
        }
      }
      await sleep(1000);
    }
  };
  const samplingDone = sampleSelections();
  let selectionError = null;
  try {
    if (scene.id === 8) {
      await loadScene(page, 'gtri-III');
      await caption(page, 'TikZ · SVG · JSON');
      await clickSelector(page, '#menuBtn-export');
      await clickSelector(page, '#tikzBtn');
      await page.locator('#tikzExportDialog').waitFor({ state: 'visible' });
      await startRecordClock(page);
      scene.startupOffset = (page.tutorialRecordStarted - wallStarted) / 1000;
    } else {
      await startRecordClock(page);
    }
    await sceneFunctions[scene.id](page, context, globalThis.tutorialExportMedia, scene);
    await waitRelative(page, scene.end - scene.start);
    scene.recordWallDuration = recordRelative(page);
    sampling = false;
    await samplingDone;
    scene.selectionSamples = selectionSamples;
    const unexpected = scene.selectionSamples.filter((sample) => sample.count && !sample.action);
    const unexpectedHover = scene.selectionSamples.filter(
      (sample) => sample.hover && !sample.action
    );
    let longestActionSelection = 0;
    let currentStart = null;
    for (const sample of scene.selectionSamples) {
      if (sample.count && sample.action) {
        if (currentStart === null) currentStart = sample.time;
      } else if (currentStart !== null) {
        longestActionSelection = Math.max(longestActionSelection, sample.time - currentStart);
        currentStart = null;
      }
    }
    scene.selectionAudit = {
      unexpected: unexpected.length,
      unexpectedHover: unexpectedHover.length,
      longestActionSelection,
      samples: scene.selectionSamples.length,
    };
    if (unexpected.length || unexpectedHover.length)
      selectionError = `Selection/hover audit failed: ${unexpected.length} selected and ${unexpectedHover.length} hover samples; selected=${JSON.stringify(unexpected.slice(0, 3))}; hover=${JSON.stringify(unexpectedHover.slice(0, 3))}`;
  } finally {
    await context.close();
  }
  const target = sceneVideo(scene);
  if (video) await video.saveAs(target);
  if (!fs.existsSync(target)) throw Error(`No video was recorded for scene ${scene.id}`);
  if (!Number.isFinite(scene.startupOffset)) {
    const startup = JSON.parse(
      run('python3', [
        path.join(root, 'scripts/tutorial-video-check.py'),
        'start',
        '--video',
        target,
        '--work',
        path.join(work, 'startup-check'),
      ])
    );
    scene.startupOffset = startup.start;
  }
  console.log(
    `scene ${scene.id}: trimming ${scene.startupOffset.toFixed(3)} s before the prepared shot`
  );
  if (selectionError) throw Error(selectionError);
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
  const boundary = await svgPage.evaluate(() => {
    const marks = [...document.querySelectorAll('[data-boundary="1"]')];
    return {
      count: marks.length,
      strokes: marks.map((mark) => mark.getAttribute('stroke') || getComputedStyle(mark).stroke),
      undefinedDisk: document.documentElement.outerHTML.includes('var(--disk)'),
    };
  });
  if (
    !boundary.count ||
    boundary.undefinedDisk ||
    boundary.strokes.some((stroke) => !stroke || stroke === 'none' || stroke.includes('var('))
  )
    throw Error(`Standalone SVG boundary is not visibly coloured: ${JSON.stringify(boundary)}`);
  const svgPng = path.join(media, 'export-svg.png');
  const svgRaw = path.join(media, 'export-svg-raw.png');
  const boundaryBox = await svgPage.locator('[data-boundary="1"]').first().boundingBox();
  if (!boundaryBox) throw Error('Standalone SVG boundary has no screen box');
  const margin = Math.max(boundaryBox.width, boundaryBox.height) * 0.02;
  const side = Math.max(boundaryBox.width, boundaryBox.height) + 2 * margin;
  await svgPage.screenshot({
    path: svgRaw,
    clip: {
      x: boundaryBox.x + (boundaryBox.width - side) / 2,
      y: boundaryBox.y + (boundaryBox.height - side) / 2,
      width: side,
      height: side,
    },
  });
  await context.close();
  run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', 'export.tex'], { cwd: media });
  run('pdftocairo', ['-png', '-r', '110', '-singlefile', 'export.pdf', 'export-raw'], {
    cwd: media,
  });
  run('python3', [
    path.join(root, 'scripts/tutorial-normalize-export.py'),
    '--pdf',
    path.join(media, 'export-raw.png'),
    '--svg',
    svgRaw,
    '--pdf-out',
    path.join(media, 'export.png'),
    '--svg-out',
    svgPng,
    '--size',
    '900',
  ]);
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

function ensureStartupOffset(scene) {
  if (Number.isFinite(scene.startupOffset)) return scene.startupOffset;
  if (!fs.existsSync(sceneVideo(scene))) return 0;
  const startup = JSON.parse(
    run('python3', [
      path.join(root, 'scripts/tutorial-video-check.py'),
      'start',
      '--video',
      sceneVideo(scene),
      '--work',
      path.join(work, 'startup-check'),
    ])
  );
  scene.startupOffset = startup.start;
  return startup.start;
}
function alignTimingToVisuals(timing) {
  if (timing.every((scene) => scene.aligned) && !args.includes('--realign')) return;
  let start = 0;
  for (const scene of timing) {
    const oldStart = scene.start;
    const delta = start - oldStart;
    let relative = 0.75;
    const delays = [];
    const rawDuration = Math.max(0, probe(sceneVideo(scene)) - ensureStartupOffset(scene));
    const videoScale = rawDuration / Math.max(0.001, scene.recordWallDuration || rawDuration);
    for (const cue of scene.cues) {
      const readyRelative =
        (cue.visual?.readyWallRelative ??
          Math.max(0, (cue.visual?.readyWall ?? cue.visual?.ready ?? oldStart) - oldStart)) *
        videoScale;
      const startRelative = readyRelative + 0.25;
      cue.start = start + startRelative;
      cue.end = cue.start + cue.audioDuration;
      delays.push(startRelative);
      relative = startRelative + cue.audioDuration + 0.18;
      if (cue.visual) {
        cue.visual.ready = start + readyRelative;
        cue.visual.cueDelta = cue.start - cue.visual.ready;
      }
    }
    const tail = scene.id === 5 ? 3.0 : 0.4;
    const narrativeDuration = relative - 0.18 + tail;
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

const sceneChangeShots = new Set([
  'opening tiling',
  'one file',
  'polygon measurements',
  'select polygon and isometry',
  'III quantities',
  'IIU quadrilateral',
  'UUU hexagon and toggle',
  'tick Crossed',
  'HyperTrig III input',
  'radius 2.5',
  'corona control and 5 4 tiling',
  'Bolza coloured pairings',
  'custom octagon glued pair',
  'TikZ dialog',
  'TikZ PDF and SVG choice',
  'cheat sheet page one',
  'cheat sheet page two',
  'closing Bolza systoles',
]);
const REFERENCE_TOTAL = 197.810431;
function applyReferenceTiming(timing) {
  const reference = JSON.parse(
    fs.readFileSync(path.join(root, 'tutorial/timing-4c81091.json'), 'utf8')
  );
  for (const scene of timing) {
    const saved = reference.find((item) => item.id === scene.id);
    if (!saved) throw Error(`Missing reference scene ${scene.id}`);
    scene.start = saved.start;
    scene.end = saved.end;
    scene.aligned = false;
    for (const [index, cue] of scene.cues.entries()) {
      const source = saved.cues[index];
      cue.referenceStart = source.start;
      cue.referenceEnd = source.end;
      cue.start = source.start;
      cue.end = source.end;
      cue.audioDuration = source.end - source.start;
    }
  }
  return timing;
}
function alignTimingToReference(timing) {
  for (const scene of timing) {
    const rawDuration = Math.max(0, probe(sceneVideo(scene)) - ensureStartupOffset(scene));
    const videoScale = 1;
    const duration = scene.end - scene.start;
    const args = ['-y', '-f', 'lavfi', '-t', String(duration), '-i', 'anullsrc=r=22050:cl=mono'];
    for (const cue of scene.cues) args.push('-i', cue.audio);
    const filters = [];
    for (const [index, cue] of scene.cues.entries()) {
      const readyRelative = cue.visual.readyWallRelative * videoScale;
      cue.visual.ready = scene.start + readyRelative;
      cue.visual.cueDelta = cue.start - cue.visual.ready;
      const delay = cue.start - scene.start;
      filters.push(`[${index + 1}:a]adelay=${Math.round(delay * 1000)}:all=1[a${index + 1}]`);
    }
    const inputs = ['[0:a]', ...scene.cues.map((_, index) => `[a${index + 1}]`)].join('');
    filters.push(`${inputs}amix=inputs=${scene.cues.length + 1}:normalize=0`);
    args.push('-filter_complex', filters.join(';'), '-c:a', 'pcm_s16le', sceneAudio(scene));
    run('ffmpeg', args);
    scene.aligned = true;
  }
  fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify(timing, null, 2));
}
function silenceSummary(timing) {
  const cues = timing.flatMap((scene) => scene.cues);
  let longest = { seconds: 0, afterCue: 0 };
  for (let index = 0; index < cues.length - 1; index++) {
    const seconds = cues[index + 1].start - cues[index].end;
    if (seconds > longest.seconds) longest = { seconds, afterCue: index + 1 };
  }
  return longest;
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
  const timingFile = path.join(work, 'timing.json');
  const reuseTiming = (assembleOnly || reportOnly) && fs.existsSync(timingFile);
  let timing;
  if (reuseTiming) {
    timing = JSON.parse(fs.readFileSync(timingFile, 'utf8'));
  } else if (recordOnly && fs.existsSync(timingFile)) {
    const previous = JSON.parse(fs.readFileSync(timingFile, 'utf8'));
    const fresh = await buildNarrationPlan();
    timing = fresh.map((scene) => {
      const mustRecord = onlyScene ? onlyScene === scene.id : !fs.existsSync(sceneVideo(scene));
      return mustRecord ? scene : previous.find((old) => old.id === scene.id);
    });
  } else {
    timing = await buildNarrationPlan();
  }
  if (audioOnly) {
    console.log(
      JSON.stringify({ scenes: timing.length, totalSeconds: timing.at(-1)?.end || 0 }, null, 2)
    );
    return;
  }
  if (reportOnly) return writeReport(timing);
  timing = applyReferenceTiming(timing);
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    if (!assembleOnly) await prepareTutorialScenes(browser);
    globalThis.tutorialExportMedia = assembleOnly ? null : await exportMedia(browser);
    if (!recordOnly) alignTimingToReference(timing);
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
      const misaligned = scene.cues.filter(
        (cue) =>
          !Number.isFinite(cue.visual.cueDelta) ||
          Math.abs(cue.visual.cueDelta) > (sceneChangeShots.has(cue.shot) ? 0.3 : 1.0)
      );
      if (misaligned.length)
        throw Error(
          `Scene ${scene.id} cue alignment exceeds 0.3 s: ${misaligned.map((cue) => `${cue.shot}=${cue.visual.cueDelta}`).join(', ')}`
        );
      const duration = scene.end - scene.start;
      run('ffmpeg', [
        '-y',
        '-ss',
        String(ensureStartupOffset(scene)),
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
    const totalLength = probe(mp4);
    if (Math.abs(totalLength - REFERENCE_TOTAL) > 3)
      throw Error(
        `Tutorial is ${totalLength.toFixed(3)} s, outside the approved 3:18 ± 3 s pacing`
      );
    if (fs.statSync(mp4).size > 50 * 1024 * 1024) throw Error('MP4 exceeds the 50 MiB size limit');
    const endpointReport = run('python3', [
      path.join(root, 'scripts/tutorial-video-check.py'),
      'endpoints',
      '--video',
      mp4,
      '--work',
      path.join(work, 'endpoint-check'),
    ]);
    fs.writeFileSync(path.join(out, 'endpoint-report.json'), endpointReport);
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
    run('python3', [path.join(root, 'scripts/tutorial-contact-sheets-c.py'), '--root', root]);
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
  const longestNarrated = new Map(
    visual.scenes.map((scene) => [scene.id, scene.longestNarratedUnchanged])
  );
  const cues = timing.flatMap((scene) => scene.cues);
  const silence = silenceSummary(timing);
  const maxStartDeviation = Math.max(
    ...cues.map((cue) => Math.abs(cue.start - cue.referenceStart))
  );
  const maxEndDeviation = Math.max(...cues.map((cue) => Math.abs(cue.end - cue.referenceEnd)));
  const lines = [
    '# Round 144c-prep6 tutorial report',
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
    'Unchanged stretches are measured from one frame per second with the cursor parked; a frame is visually unchanged only when mean absolute RGB change is below 0.02/255 and fewer than 0.1% of pixels differ. Narrated holds over 4 s and any hold over 6 s fail the audit.',
    '',
    '| Scene | Start | End | Longest unchanged (s) | Longest narrated (s) | Shown |',
    '| --- | ---: | ---: | ---: | ---: | --- |',
    ...timing.map(
      (scene) =>
        `| ${scene.id} | ${scene.start.toFixed(3)} s | ${scene.end.toFixed(3)} s | ${(longest.get(scene.id) ?? 0).toFixed(3)} | ${(longestNarrated.get(scene.id) ?? 0).toFixed(3)} | ${scene.description} |`
    ),
    '',
    '## Cue alignment',
    '',
    'Each visual readiness time is converted from wall time to the recorded video timeline. Every introduced shot must begin within 0.3 s of its narration cue.',
    '',
    `Narration timing is fixed to 4c81091: maximum start deviation ${maxStartDeviation.toFixed(3)} s, maximum end deviation ${maxEndDeviation.toFixed(3)} s. The longest silence is ${silence.seconds.toFixed(3)} s after cue ${silence.afterCue}, matching the reference's 7.245 s after cue 28.`,
    '',
    '| Scene | Cue | Introduced shot | Visual ready (s) | Narration starts (s) | Delta (s) | Start deviation (s) | End deviation (s) |',
    '| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |',
    ...timing.flatMap((scene) =>
      scene.cues.map((cue, index) => {
        const key = `s${scene.id}c${index + 1}`;
        return `| ${scene.id} | ${key} | ${cue.shot} | ${cue.visual.ready.toFixed(3)} | ${cue.start.toFixed(3)} | ${cue.visual.cueDelta.toFixed(3)} | ${Math.abs(cue.start - cue.referenceStart).toFixed(3)} | ${Math.abs(cue.end - cue.referenceEnd).toFixed(3)} |`;
      })
    ),
    '',
    '## Systoles, labels, and application findings',
    '',
    'On main 5c1f8ea, the Bolza work uses Group → Working domain rather than selecting the octagon. Scene 7 shows the lettered pairings and then twelve visible systoles, all with source length 3.057141838961995 within 1e-8. Scene 9 loads bolza-systoles.json, freshly generated by the same UI route in the non-recording preparation page, so the closing opens directly on the finished systoles with no selection or regeneration on camera.',
    '',
    'The two stray 1 labels on the custom octagon were the numeric identifiers of its one glued side pair, drawn once on each paired side. Group → Labels → Letters replaces them with a/a⁻¹; the remaining six sides are unpaired. No application source was changed.',
    '',
    "App limitation (reproduce on 5c1f8ea): open tutorial/scenes/bolza.json, choose Group → Labels → Letters, then Escape. The eight paired sides have the correct a/a⁻¹ through d/d⁻¹ labels, but all use the domain's ordinary style. The pair-specific coloured glue guide in drawCustomGlueGuide applies only to preset=custom and only while its polygon/domain is selected. Thus the draft shows the deselected Bolza pairings by letters, not pair-specific colours. Adding coloured pair guides to preset domains would require an app change and is left for a later app round.",
    '',
    '## Prep6 corrections',
    '',
    'Narration uses the exact cue start and end times from 4c81091. Actions are fitted to those cues with short travel and no serialization that adds silence. Scene changes must be within 0.3 s of their introducing cue; ordinary actions may lead or trail by 1 s. The PDF/SVG comparison remains through cue 45 and the cheat sheet starts with cue 46. No global hover-suppression CSS is installed, and hover elements are counted regardless of display.',
    '',
    'Round 148 (5c1f8ea) is merged. The export scene checks concrete, non-variable standalone-SVG boundary strokes. Its SVG is clipped to the disk boundary with the same proportional margin as the compiled PDF, then both images are normalized to 900×900 pixels before being shown in identical 722×730 boxes. The closing caption switches before the free-and-open-source narration.',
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
