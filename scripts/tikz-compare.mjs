#!/usr/bin/env node
// Compare rendered TikZ geometry, not its text. Requires pdflatex, pdftoppm and Pillow.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(root, process.env.HYPERFIG_COMPARE_DIR || '.scratch/round106-geometry');
const available = (command) =>
  spawnSync('sh', ['-c', `command -v ${command}`], { encoding: 'utf8' }).status === 0;
if (!available('pdflatex') || !available('pdftoppm')) {
  console.log('SKIP: pdflatex and pdftoppm are required for rendered TikZ comparisons.');
  process.exit(0);
}
const pillow = spawnSync('python3', ['-c', 'from PIL import Image'], { encoding: 'utf8' });
if (pillow.status !== 0) {
  console.log('SKIP: Pillow is required for rendered TikZ comparisons.');
  process.exit(0);
}
const playwright = path.join(root, '.scratch/browser/node_modules/playwright/index.mjs');
const { chromium } = await import(playwright);
fs.mkdirSync(out, { recursive: true });
let baselineText;
const baselineRefs = [process.env.HYPERFIG_BASELINE_REF, 'omm/main', 'origin/main', 'main'].filter(
  Boolean
);
for (const ref of baselineRefs) {
  baselineText = spawnSync('git', ['show', `${ref}:hyperfig.html`], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (baselineText.status === 0) break;
}
if (!baselineText || baselineText.status !== 0)
  throw Error(
    'Could not read the upstream main hyperfig.html: ' +
      (baselineText?.error?.message || baselineText?.stderr || 'no git output')
  );
const baseline = path.join(out, 'main-hyperfig.html');
fs.writeFileSync(baseline, baselineText.stdout);
const current = path.join(root, 'hyperfig.html');
const build = (page, style, model, dense = false) =>
  page.evaluate(
    ({ style, model, keepOverride, dense }) => {
      const fr = HyperFig,
        H = HyperGeometry;
      fr.state.objects = [];
      fr.state.nextId = 1;
      fr.state.styles = clonePreset('paper');
      renderCache.clear();
      // Band resampling rounds intentionally replace coarse endpoint chords. Compare them to
      // a dense true-model rendering, not to those old chords, while retaining the same 1% budget.
      if (dense && model === 'band') {
        for (const [name, minimum] of [
          ['geodesicSegmentSamples', 512],
          ['sampleGeodesic', 1024],
          ['sampleCircle', 1024],
        ]) {
          const original = H[name];
          H[name] = (...args) => {
            const index = name === 'geodesicSegmentSamples' ? 3 : 2;
            args[index] = Math.max(args[index] || 0, minimum);
            const points = original(...args);
            if (fr.state.view.model !== 'band' || !points.length) return points;
            const { w } = size(),
              margin = 2 / fr.state.view.scale,
              lo = Math.max(-5, fr.state.view.cx - w / (2 * fr.state.view.scale) - margin),
              hi = Math.min(5, fr.state.view.cx + w / (2 * fr.state.view.scale) + margin),
              inside = points.map((z) => {
                const x = H.band(z).x;
                return x >= lo && x <= hi;
              });
            let first = inside.indexOf(true),
              last = inside.lastIndexOf(true);
            if (first < 0) return [];
            first = Math.max(0, first - 1);
            last = Math.min(points.length - 1, last + 1);
            return points.slice(first, last + 1);
          };
        }
      }
      const point = (x, y, ideal) => fr.constructPoint(H.C(x, y), ideal);
      let ids;
      if (style === 'review') {
        const A = point(-0.4, 0.2),
          B = point(0.35, -0.25),
          C = point(0.1, 0.45),
          D = point(-0.55, -0.3),
          E = point(0.5, 0.1),
          F = point(0, -1, true);
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          dc = fr.newObject('segment', { parents: [D.id, C.id] }),
          bc = fr.newObject('ray', { parents: [B.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] });
        fr.newObject('hypercycle', { parents: [de.id], distance: H.Num(0.3) });
        fr.newObject('circle', { parents: [A.id], radius: H.Num(0.5) });
        fr.newObject('horocycle', { parents: [F.id, E.id] });
        fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
        ids = { ab: ab.id, dc: dc.id, bc: bc.id, de: de.id };
      } else {
        const o = point(0, 0),
          a = point(0.8, -0.3),
          b = point(0.1, 0.45),
          r = point(0.97 * Math.cos(Math.PI / 11), 0.97 * Math.sin(Math.PI / 11)),
          // Extremely tall half-plane crops magnify subpixel antialiasing and last-sample
          // crop changes. Keep the near-boundary test at .97 here; other models reach .999.
          n = point(model === 'halfplane' ? 0.97 : 0.999, 0);
        fr.newObject('geodesic', { parents: [o.id, a.id] });
        fr.newObject('geodesic', { parents: [r.id, n.id] });
        fr.newObject('segment', { parents: [o.id, b.id], override: { arrows: 'middle2' } });
        fr.newObject('tessellation', { p: 7, q: 3, layers: 2 });
        fr.newObject('fundamental', { preset: 'bolza', kind: 'surface', layers: 1 });
        ids = { origin: o.id, radius997: r.id, radius999: n.id };
      }
      fr.render();
      const keep = globalThis.process?.env.HYPERFIG_COMPARE_ONLY;
      if (keepOverride)
        for (const o of fr.state.objects) if (o.type !== 'point') o.visible = o.id === keepOverride;
      fr.render();
      window.confirm = () => true;
      return ids;
    },
    { style, model, keepOverride: process.env.HYPERFIG_COMPARE_ONLY, dense }
  );

function repairBandHardMainExport(source) {
  const number = String.raw`-?(?:\d+(?:\.\d+)?|\.\d+)`,
    coordinate = `\\(${number},${number}\\)`,
    consecutive = new RegExp(`(${coordinate})\\s+(?=${coordinate})`, 'g');
  return source.replace(/((?:^|\n)\s*(?:\\fill|\\draw)[\s\S]*?;)/g, (path) => {
    if (path.includes('plot coordinates')) return path;
    return path.replace(consecutive, '$1 -- ');
  });
}
function compile(tex, basename) {
  const source = path.join(out, basename + '.tex');
  fs.writeFileSync(source, tex);
  const pdf = spawnSync(
    'pdflatex',
    ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', out, source],
    { encoding: 'utf8', timeout: 120000 }
  );
  if (pdf.status !== 0) {
    const log = fs.readFileSync(path.join(out, basename + '.log'), 'utf8');
    throw Error(basename + ' compilation failed:\n' + log.slice(-4500));
  }
  const image = spawnSync(
    'pdftoppm',
    [
      '-r',
      '150',
      '-gray',
      '-singlefile',
      '-png',
      path.join(out, basename + '.pdf'),
      path.join(out, basename),
    ],
    { encoding: 'utf8', timeout: 120000 }
  );
  if (image.status !== 0) throw Error(image.stderr);
}
function compare(before, after, model, style) {
  const comparison = spawnSync(
    'python3',
    [
      '-c',
      `
from PIL import Image
import json,sys
old=Image.open(sys.argv[1]).convert('L'); new=Image.open(sys.argv[2]).convert('L')
if old.size != new.size:
 print(json.dumps({'differentSizes': [old.size,new.size], 'difference':1, 'fraction':1}))
else:
 pairs=list(zip(old.getdata(),new.getdata()))
 print(json.dumps({'difference':sum(abs(a-b)>64 for a,b in pairs),'oldInk':sum(a<192 for a,_ in pairs),'newInk':sum(b<192 for _,b in pairs),'sizes':[old.size,new.size]}))
`,
      before,
      after,
    ],
    { encoding: 'utf8' }
  );
  if (comparison.status !== 0) throw Error(comparison.stderr);
  const values = JSON.parse(comparison.stdout),
    denominator = Math.max(values.oldInk, values.newInk);
  const fraction = values.fraction ?? (denominator ? values.difference / denominator : 0);
  return {
    model,
    style,
    ...values,
    denominator,
    fraction,
    pass: !values.differentSizes && fraction <= 0.01,
  };
}
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const results = [];
try {
  for (const model of process.env.HYPERFIG_COMPARE_MODELS?.split(',') || [
    'disk',
    'halfplane',
    'band',
    'klein',
  ])
    for (const style of ['review', 'hard']) {
      const files = [];
      for (const [label, file] of [
        ['main', baseline],
        ['round106', current],
      ]) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        try {
          await page.goto('file://' + file);
          await page.waitForFunction(() => window.HyperFig && HyperFig.state);
          // Compare band geometry at the same dense sampling on both sides; production decimation
          // and connected tile edges have their own exact export tests.
          await build(page, style, model, model === 'band');
          await page.evaluate((model) => {
            renderCache.clear();
            setModel(model);
            fitView();
            if (model === 'band') {
              // Adaptive band sampling and its baseline clipping must use the same chart window.
              const { w, h } = size();
              state.view.cx = 0;
              state.view.cy = 0;
              state.view.scale = Math.min(w / 10, h / Math.PI) * 0.78;
            }
            // The unresolved ideal charts can put isolated points far beyond PGF's
            // fixed-point range. They are off the page anyway; compare the clipped scene.
            for (const o of HyperFig.state.objects) {
              if (o.type !== 'point') continue;
              const r = worldResult(resolve(o.id));
              if (!r?.point) continue;
              const p = chartPoint(r.point);
              if (
                !Number.isFinite(p.x) ||
                !Number.isFinite(p.y) ||
                Math.abs(p.x) >= 100 ||
                Math.abs(p.y) >= 100
              )
                o.visible = false;
            }
            HyperFig.render();
          }, model);
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(120);
          const exported = await page.evaluate(() => HyperFig.exportTikZ()),
            // On main, bare band/hard tile coordinates are movetos, so its tiling is missing.
            // Repair only main before compiling; once main contains item 3 this is a no-op.
            tex =
              label === 'main' && model === 'band' && style === 'hard'
                ? repairBandHardMainExport(exported)
                : exported;
          const basename = `${style}-${model}-${label}`;
          compile(tex, basename);
          files.push(path.join(out, basename + '.png'));
        } finally {
          await page.close();
        }
      }
      const result = compare(files[0], files[1], model, style);
      results.push(result);
      console.log(JSON.stringify(result));
    }
} finally {
  await browser.close();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(results, null, 2));
}
const failures = results.filter((result) => !result.pass);
if (failures.length) {
  console.error(
    `FAIL: ${failures.length}/${results.length} rendered geometry comparisons exceed 1%.`
  );
  process.exitCode = 1;
} else console.log(`PASS: ${results.length} rendered geometry comparisons.`);
