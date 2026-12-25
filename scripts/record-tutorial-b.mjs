#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createTutorialHelpers } from './record-tutorial-b-helpers.mjs';
import { createSceneFunctions } from './record-tutorial-b-scenes.mjs';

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
});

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
