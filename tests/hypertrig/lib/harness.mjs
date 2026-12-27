import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateGtriLatex } from '../../../scripts/evaluate-gtri-latex.mjs';
import { regions } from '../../../scripts/build-hypertrig.mjs';
import { source as readSharedSource } from '../../../scripts/katex-inline.mjs';

const regionSource = (index) => regions[index][0].map(readSharedSource).join('');
const testArtifactRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hypertrig-tests-'));
function testDirectory() {
  fs.mkdirSync(testArtifactRoot, { recursive: true });
  return testArtifactRoot;
}
function testFile(name) {
  const target = path.join(testArtifactRoot, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  return target;
}
process.on('exit', () => fs.rmSync(testArtifactRoot, { recursive: true, force: true }));
const html = fs.readFileSync(new URL('../../../hypertrig.html', import.meta.url), 'utf8');
const source = html.match(
  /\/\/ ==== GTRI ENGINE \(pure\) ====([\s\S]*?)\/\/ ==== END GTRI ENGINE ====/
);
assert(source, 'engine block markers');
const context = { Math, console };
vm.createContext(context);
vm.runInContext(source[1] + '\nthis.GTRI=GTRI;', context);
const G = context.GTRI;
const symbolicSource = regionSource(2);
assert(html.includes(symbolicSource), 'HyperTrig embeds the exact shared symbolic sources');
vm.runInContext(symbolicSource + '\nthis.GTRISymbolic=GTRISymbolic;', context);
const SF = context.GTRISymbolic;

let passed = 0,
  failed = 0;
const pendingTests = [];
function test(name, fn) {
  const run = (async () => {
    try {
      await fn();
      passed++;
      console.log('ok', name);
    } catch (e) {
      failed++;
      console.error('not ok', name, '\n ', e.stack);
    }
  })();
  pendingTests.push(run);
  return run;
}
function close(a, b, tol = 1e-8) {
  assert(Number.isFinite(a) && Number.isFinite(b), `${a}, ${b}`);
  assert(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${a} != ${b}`);
}
let seed = 0x41c6ce57;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
const pairs = [
  [1, 2],
  [0, 2],
  [0, 1],
];
function randomVertices(p, crossed = false) {
  let v;
  for (let n = 0; n < 100000; n++) {
    v = p.types.map((t) =>
      t === 'I' ? 0.08 + 0.84 * Math.PI * random() : t === 'U' ? 0.08 + 2.5 * random() : 0
    );
    if (
      G.realizable(p, crossed, v) &&
      G.det(G.gram(p, crossed, v)) < -0.00001 &&
      (p.name !== 'III' || v[0] + v[1] + v[2] < Math.PI) &&
      (p.name !== 'IIA' || v[0] + v[1] < Math.PI - 1e-12)
    )
      return v;
  }
  throw Error('cannot generate ' + p.name);
}
const diagram = regionSource(1);
const pageSource = html.slice(html.indexOf('// ==== END GTRI ENGINE ===='));
const pageSource2 = html.slice(html.indexOf('// ==== END GTRI ENGINE ===='));
const kleinSource = html
  .split('const LK=')[1]
  .split('// Draws one construction in the Klein model')[0];
const kleinContext = { GTRI: G, Math, console };
vm.createContext(kleinContext);
vm.runInContext(
  'const LK=' +
    kleinSource +
    '\nthis.polygonDisk=polygonDisk;this.kleinConstruction=kleinConstruction;',
  kleinContext
);
const kleinOf = (q) => {
  const r2 = q.x * q.x + q.y * q.y;
  return { x: (2 * q.x) / (1 + r2), y: (2 * q.y) / (1 + r2) };
};
const polygonArea = (P) => {
  let a = 0;
  for (let i = 0; i < P.length; i++) {
    const A = P[i],
      B = P[(i + 1) % P.length];
    a += A.x * B.y - B.x * A.y;
  }
  return Math.abs(a / 2);
};
const ICON_DATA = {
  III: [0.7, 0.8, 0.9],
  IIA: [1.2, 1.0, 0],
  IAA: [1.2, 0, 0],
  AAA: [0, 0, 0],
  IIU: [1.2, 1.2, 0.6],
  IAU: [1.3, 0, 0.7],
  AAU: [0, 0, 0.8],
  IUU: [1.3, 0.7, 0.8],
  AUU: [0, 0.9, 0.9],
  UUU: [0.9, 0.9, 0.9],
};
function randomFigure(p, crossed) {
  const gc = p.types.includes('I') ? false : crossed;
  for (let n = 0; n < 200000; n++) {
    const v = randomVertices(p, gc),
      c = G.classify(p, gc, v);
    if (c.type === 'invalid' || (c.type === 'crossed') !== crossed) continue;
    if (c.signed.some((x) => Number.isFinite(x) && Math.abs(x) < 0.03)) continue;
    const q = c.figureVertices.concat(
      p.name === 'UUU' && crossed
        ? G.lawData(p, true, v).signed
        : c.signed.map((x) => (Number.isFinite(x) ? Math.abs(x) : x))
    );
    return { v, c, q, gc };
  }
  throw Error('no ' + p.name + (crossed ? ' crossed' : '') + ' figure');
}

function symbolicInputs(pattern, positions, numbers = null) {
  return Array.from({ length: 6 }, (_, i) =>
    positions.includes(i)
      ? numbers
        ? { kind: 'symbol', name: ['alpha', 'beta', 'gamma', 'a', 'b', 'c'][i], value: numbers[i] }
        : { kind: 'symbol', name: ['alpha', 'beta', 'gamma', 'a', 'b', 'c'][i] }
      : null
  );
}

const ROUND97_PLAIN = {
  III: [0.7, 0.8, 0.9],
  IIA: [1.2, 1, 0],
  IAA: [1.2, 0, 0],
  AAA: [0, 0, 0],
  IIU: [1.2, 1.2, 0.6],
  IAU: [1.3, 0, 0.7],
  AAU: [0, 0, 0.8],
  IUU: [1.3, 0.7, 0.8],
  AUU: [0, 0.9, 0.9],
  UUU: [0.9, 0.9, 0.9],
};
const ROUND97_CROSSED = {
  IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
  IAU: [0.484069476317821, 0, 2.695460885514089],
  AAU: [0, 0, 0.5599247615495088],
  IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
  AUU: [0, 2.8894272916609123, 0.9785840445634558],
  UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
};
function status0() {
  return false;
}

async function waitForInteraction(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
}
const pwPath = fs.existsSync(
  new URL('../../../.scratch/browser/node_modules/playwright/index.mjs', import.meta.url)
)
  ? new URL('../../../.scratch/browser/node_modules/playwright/index.mjs', import.meta.url).href
  : null;
async function withPage(fn) {
  // The browser path and the platform override must be in place before Playwright is loaded.
  if (!process.env.PLAYWRIGHT_BROWSERS_PATH)
    process.env.PLAYWRIGHT_BROWSERS_PATH = new URL(
      '../../../.scratch/pw-browsers',
      import.meta.url
    ).pathname;
  if (!process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)
    process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = 'ubuntu24.04-x64';
  const { chromium } = await import(pwPath);
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 820, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  if (Number(process.env.HF_CPU_THROTTLE || 1) > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.HF_CPU_THROTTLE) });
  }
  await page.goto(new URL('../../../hypertrig.html', import.meta.url).href);
  await page.waitForFunction(() => window.GTRIPage && document.getElementById('q0'));
  try {
    return await fn(page, errors);
  } finally {
    await browser.close();
  }
}
if (!pwPath) console.log('ok - spec 3e browser check skipped (no Playwright in .scratch)');

export {
  assert,
  close,
  diagram,
  evaluateGtriLatex,
  failed,
  fs,
  G,
  html,
  ICON_DATA,
  kleinContext,
  kleinOf,
  pageSource,
  pageSource2,
  randomFigure,
  symbolicInputs,
  symbolicSource,
  ROUND97_PLAIN,
  ROUND97_CROSSED,
  status0,
  pairs,
  passed,
  path,
  pathToFileURL,
  pendingTests,
  polygonArea,
  pwPath,
  random,
  randomVertices,
  regionSource,
  SF,
  source,
  spawnSync,
  test,
  testDirectory,
  testFile,
  vm,
  waitForInteraction,
  withPage,
};
