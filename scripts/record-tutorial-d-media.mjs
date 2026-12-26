import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const narration = {
  1: 'HyperFig builds precise hyperbolic figures, entirely in your browser.',
  2.1: 'Choose Geodesic, then click two points inside the disk.',
  2.2: 'The Point tool places A above the geodesic.',
  2.3: 'Drop a perpendicular from A to the original geodesic.',
  2.4: 'Pick a direction along the geodesic; the new point appears there.',
  2.5: 'Choose Polygon Vertices and close the triangle at its foot.',
  3.1: 'The polygon menu shows all three interior angles together.',
  3.2: 'Measure reports area, perimeter and angle sum, all linked.',
  3.3: 'Click two points, then Enter to measure their exact distance.',
  4.1: 'Drag A; the construction and measurements remain linked.',
  4.2: 'Defining handles edit the geodesic; Ctrl+Z restores it.',
  4.3: 'Zoom in twice, then choose Zoom to fit.',
  5.1: 'The same construction transfers to the upper half-plane.',
  5.2: 'Klein straightens geodesics; Disk restores the previous view.',
  6.1: 'The in-app label editor previews LaTeX before Enter applies.',
  6.2: 'Show the hidden foot, then preview and apply its label.',
  6.4: 'Objects-tab eyes hide construction lines without deleting dependencies.',
  6.5: 'Selection overrides give this triangle a light fill.',
  7.1: 'Name the scene, press Tab, then Ctrl+S downloads JSON.',
  7.2: 'Export picture-only TikZ at sixty percent of the line width.',
  7.3: 'Edit the visible label and compile using only TikZ.',
  7.4: 'SVG, PNG and offline documentation provide alternative outputs.',
};

export const toolPaths = {
  1: 'HyperFig',
  2.1: 'Construction → Geodesic (G)',
  2.2: 'Construction → Point (P)',
  2.3: 'Construction → Drop perpendicular (E)',
  2.4: 'Construction → Point at distance (D)',
  2.5: 'Construction → Polygon (Y) → Vertices',
  3.1: 'Polygon context menu → Show all interior angles',
  3.2: 'Measure (R) → automatic',
  3.3: 'Measure (R) → two points → Enter',
  4.1: 'Select (V) → drag A',
  4.2: 'Select geodesic → defining handles → Ctrl+Z',
  4.3: 'View → Zoom in → Zoom to fit',
  5.1: 'Model → Half-plane',
  5.2: 'Model → Klein → Disk',
  6.1: 'Point context menu → Label',
  6.2: 'Foot context menu → Show point → Label',
  6.4: 'Objects → visibility',
  6.5: 'Selection → Fill → light',
  7.1: 'Scene name → Tab → Ctrl+S',
  7.2: 'Export → TikZ → picture → width',
  7.3: 'hyperfig-figure.tex → paper.tex → pdflatex',
  7.4: 'Export → SVG or PNG / Help → Documentation',
};

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    input: options.input,
    encoding: 'utf8',
    timeout: options.timeout || 1800000,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw Error(`${command} ${args.join(' ')}\n${result.stdout || ''}\n${result.stderr || ''}`);
  return result.stdout;
}

function probe(file) {
  return Number(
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
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  return [
    String(Math.floor(ms / 3600000)).padStart(2, '0'),
    String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0'),
    String(Math.floor((ms % 60000) / 1000)).padStart(2, '0') +
      ',' +
      String(ms % 1000).padStart(3, '0'),
  ].join(':');
}

function subtitleLines(text) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const current = lines.at(-1);
    if (current && (current + ' ' + word).length > 42) lines.push(word);
    else lines[lines.length - 1] = current ? current + ' ' + word : word;
  }
  if (lines.length > 2) throw Error(`Subtitle needs more than two lines: ${text}`);
  return lines.join('\n');
}

export function prepareNarration(root, work) {
  const audio = path.join(work, 'audio');
  fs.mkdirSync(audio, { recursive: true });
  const plan = [
    {
      id: 1,
      cues: Object.entries(narration).map(([id, text]) => ({
        key: `step-${id}`,
        text,
        audio: path.join(audio, `step-${id}.wav`),
      })),
    },
  ];
  const planFile = path.join(work, 'narration-plan.json');
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2) + '\n');
  const model = path.join(root, '.scratch/piper-voices/en_US-lessac-medium.onnx');
  run(path.join(root, '.scratch/tutorial-venv/bin/python'), [
    path.join(root, 'scripts/tutorial-narration.py'),
    '--model',
    model,
    '--config',
    model + '.json',
    '--plan',
    planFile,
    '--length-scale',
    '1.0',
  ]);
  return JSON.parse(fs.readFileSync(path.join(work, 'durations.json'), 'utf8'));
}

export function assembleTutorial(root, out, work, steps) {
  const durations = JSON.parse(fs.readFileSync(path.join(work, 'durations.json'), 'utf8'));
  const raw = path.join(work, 'tutorial-raw.webm');
  const startup = JSON.parse(
    run('python3', [
      path.join(root, 'scripts/tutorial-video-check.py'),
      'start',
      '--video',
      raw,
      '--work',
      path.join(work, 'startup-check'),
    ])
  );
  const total = Math.max(...steps.map((step) => step.end)) + 0.5;
  const silence = path.join(work, 'audio/silence.wav');
  run('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-t',
    String(total),
    '-i',
    'anullsrc=r=22050:cl=mono',
    silence,
  ]);
  const inputs = [];
  const filters = [];
  const cues = steps.map((step, index) => {
    const file = path.join(work, 'audio', `step-${step.id}.wav`);
    const start = step.start + 1.5;
    const end = start + durations[`step-${step.id}`];
    if (end + 2.9 > step.end)
      throw Error(`Narration/hold does not fit step ${step.id}: ${end} to ${step.end}`);
    inputs.push('-i', file);
    filters.push(`[${index + 1}:a]adelay=${Math.round(start * 1000)}:all=1[a${index}]`);
    return { id: step.id, text: narration[step.id], start, end };
  });
  filters.push(
    `[0:a]${cues.map((_, index) => `[a${index}]`).join('')}amix=inputs=${cues.length + 1}:normalize=0`
  );
  const audio = path.join(work, 'tutorial-audio.wav');
  run('ffmpeg', [
    '-y',
    '-i',
    silence,
    ...inputs,
    '-filter_complex',
    filters.join(';'),
    '-c:a',
    'pcm_s16le',
    audio,
  ]);
  const mp4 = path.join(out, 'tutorial.mp4');
  run('ffmpeg', [
    '-y',
    '-ss',
    String(startup.start),
    '-i',
    raw,
    '-i',
    audio,
    '-t',
    String(total),
    '-vf',
    `scale=1920:1080:flags=lanczos,fps=30,tpad=stop_mode=clone:stop_duration=${total}`,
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
    mp4,
  ]);
  const srt = cues.map(
    (cue, index) =>
      `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${subtitleLines(cue.text)}\n`
  );
  fs.writeFileSync(path.join(out, 'tutorial.srt'), srt.join('\n'));
  const sheets = path.join(out, 'sheets');
  fs.mkdirSync(sheets, { recursive: true });
  for (const file of fs.readdirSync(sheets)) {
    if (/^sheet-\d+\.jpg$/.test(file)) fs.unlinkSync(path.join(sheets, file));
  }
  run('ffmpeg', [
    '-y',
    '-i',
    mp4,
    '-vf',
    'fps=1/3,scale=480:270,tile=4x3',
    '-q:v',
    '3',
    '-fps_mode',
    'vfr',
    path.join(sheets, 'sheet-%02d.jpg'),
  ]);
  const sheetFiles = fs.readdirSync(sheets).filter((file) => /^sheet-\d+\.jpg$/.test(file));
  fs.writeFileSync(
    path.join(sheets, 'index.md'),
    [
      '# Round 144d contact sheets',
      '',
      'One checkpoint every three seconds, twelve checkpoints per sheet.',
      '',
      ...sheetFiles.map(
        (file, index) => `- \`${file}\`: ${index * 36}–${Math.min(total, index * 36 + 33)} s`
      ),
      '',
    ].join('\n')
  );
  run('ffmpeg', ['-v', 'error', '-i', mp4, '-f', 'null', '-']);
  const length = probe(mp4);
  const validation = {
    video: 'tutorial.mp4',
    seconds: length,
    resolution: '1920x1080',
    fps: 30,
    steps: steps.length,
    shortestResultHold: Math.min(...steps.map((step) => step.resultHold)),
    nativeDialogs: 0,
    narrationCues: cues.length,
    contactSheets: sheetFiles.length,
    fullDecode: 'passed',
  };
  fs.writeFileSync(
    path.join(out, 'media-validation.json'),
    JSON.stringify(validation, null, 2) + '\n'
  );
  fs.writeFileSync(path.join(out, 'narration-timing.json'), JSON.stringify(cues, null, 2) + '\n');
  return validation;
}
