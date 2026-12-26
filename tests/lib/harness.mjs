import fs from 'node:fs';

import vm from 'node:vm';

import path from 'node:path';

import os from 'node:os';

import { createHash } from 'node:crypto';

import { pathToFileURL } from 'node:url';

import { spawnSync } from 'node:child_process';

import { fileURLToPath } from 'node:url';

import { AsyncLocalStorage } from 'node:async_hooks';

import { findInvalidInlineMath } from '../../scripts/docs-math.mjs';

export const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export const testArtifactRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hyperfig-tests-'));

export function testDirectory(...parts) {
  const target = path.join(testArtifactRoot, ...parts);
  fs.mkdirSync(target, { recursive: true });
  return target;
}

export function testFile(...parts) {
  const target = path.join(testArtifactRoot, ...parts);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  return target;
}

process.on('exit', () => fs.rmSync(testArtifactRoot, { recursive: true, force: true }));

export const html = fs.readFileSync(path.join(root, 'hyperfig.html'), 'utf8');

export function extract(begin, end) {
  if (!html.includes(begin) || !html.includes(end)) throw Error(`Missing block ${begin}`);
  return html.split(begin)[1].split(end)[0];
}

export const context = { console };

vm.createContext(context);

vm.runInContext(
  extract('// ==== GEOMETRY (pure, Node-testable) ====', '// ==== END GEOMETRY ===='),
  context,
  { filename: 'hyperfig.html#geometry' }
);

vm.runInContext(
  extract('// ==== EXPORT (pure, Node-testable) ====', '// ==== END EXPORT ===='),
  context,
  { filename: 'hyperfig.html#export' }
);

export const H = context.HyperGeometry,
  C = H.C;

export const P = (key) => vm.runInContext(key, context);

export const PRESETS = P('STYLE_PRESETS'),
  KEYS = P('STYLE_KEYS'),
  OPTIONS = P('tikzStyleOptions'),
  PAINT = P('svgPaintFor'),
  PREAMBLE = P('tikzPreamble');

export function hasNonfiniteExportText(source) {
  // Embedded font data is base64 and can contain these words by chance.
  return /NaN|Infinity/.test(source.replace(/data:[^"'()\s]+/g, ''));
}

export let passed = 0,
  failed = 0;

export const pendingTests = [],
  testConcurrency =
    process.env.HF_TEST_CONCURRENCY === undefined
      ? process.env.GITHUB_ACTIONS
        ? 1
        : 2
      : Math.max(0, Number(process.env.HF_TEST_CONCURRENCY) || 0),
  testContext = new AsyncLocalStorage(),
  testPages = new Map();

export async function pageFailureDetails(page) {
  if (!page) return null;
  if (typeof page.isClosed !== 'function') return page;
  if (page.isClosed()) return null;
  return page
    .evaluate(() => ({
      tool,
      activeTab,
      selected: [...selected],
      objects: HyperFig.state.objects.map((o) => ({
        id: o.id,
        type: o.type,
        preset: o.preset,
        sideLabels: o.sideLabels,
        sideNumbers: o.sideNumbers,
        style: o.style,
        visible: o.visible,
      })),
      view: state.view,
      menu: document.getElementById('contextMenu')?.textContent,
      inspector: document.getElementById('inspector').textContent.slice(0, 700),
      group: document.getElementById('groupDomainWorkspace')?.textContent.slice(0, 700),
      instruction: document.getElementById('toolInstruction').textContent,
      labels: document.querySelectorAll('.tex-object-label').length,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      activeControl:
        document.activeElement && document.activeElement !== document.body
          ? { id: document.activeElement.id, value: document.activeElement.value || '' }
          : null,
      scheduled: { renderQueued, renderDirty, centreAnimation },
    }))
    .catch(() => null);
}

export function githubTestAnnotation(kind, title, message) {
  if (!process.env.GITHUB_ACTIONS) return;
  const escape = (value) =>
    String(value).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  const line = `::${kind} title=${escape(title)}::${escape(message)}`;
  if (kind === 'error') console.error(line);
  else console.log(line);
}

export function test(name, fn, options = {}) {
  if (process.env.HF_TEST_FILTER && !name.includes(process.env.HF_TEST_FILTER)) return;
  const timeoutMs = typeof options === 'number' ? options : (options.timeoutMs ?? 300000),
    exclusive = typeof options === 'object' && options.exclusive === true;
  const run = () =>
    (async () => {
      let timer, watchdog;
      try {
        await Promise.race([
          testContext.run(name, fn),
          new Promise((_, rej) => {
            timer = setTimeout(() => {
              watchdog = true;
              const page = testPages.get(name);
              if (page && !page.isClosed()) page.close().catch(() => {});
              rej(Error(`test "${name}" timed out after ${timeoutMs / 1000} s`));
            }, timeoutMs);
          }),
        ]);
        passed++;
        console.log(`ok ${passed} - ${name}`);
      } catch (e) {
        failed++;
        console.error(`not ok - ${name}\\n  ${e.stack || e}`);
        githubTestAnnotation('error', name, String(e.stack || e).slice(0, 800));
        const details = watchdog ? null : await pageFailureDetails(testPages.get(name));
        if (details) console.error('   failure state: ' + JSON.stringify(details));
      } finally {
        clearTimeout(timer);
      }
    })();
  if (exclusive)
    pendingTests.push(async () => {
      await Promise.all(pendingTests.splice(0).map((task) => task()));
      return run();
    });
  else if (testConcurrency) pendingTests.push(run);
  else pendingTests.push(run());
}

export function close(actual, expected, eps = 1e-8, msg = '') {
  if (!(Math.abs(actual - expected) <= eps))
    throw Error(
      `${msg} expected ${expected}, got ${actual} (error ${Math.abs(actual - expected)})`
    );
}

export function assert(v, msg = 'assertion failed') {
  if (!v) throw Error(msg);
}

vm.runInContext(
  'const H=HyperGeometry;\n' +
    extract('// ==== ISOMETRY (pure, Node-testable) ====', '// ==== END ISOMETRY ===='),
  context,
  { filename: 'hyperfig.html#isometry' }
);

vm.runInContext(
  extract(
    '// ==== COORDINATE GRIDS (pure, Node-testable) ====',
    '// ==== END COORDINATE GRIDS ===='
  ),
  context,
  { filename: 'hyperfig.html#coordinate-grids' }
);

vm.runInContext(
  extract(
    '// ==== TRIANGLE SURFACES (pure, Node-testable) ====',
    '// ==== END TRIANGLE SURFACES ===='
  ),
  context,
  { filename: 'hyperfig.html#triangle-surfaces' }
);

vm.runInContext(
  extract('// ==== GROUP DOMAIN (pure, Node-testable) ====', '// ==== END GROUP DOMAIN ===='),
  context,
  { filename: 'hyperfig.html#group-domain' }
);

vm.runInContext(
  extract('// ==== GROUP ACTION (pure, Node-testable) ====', '// ==== END GROUP ACTION ===='),
  context,
  { filename: 'hyperfig.html#group-action' }
);

export const ISO = P('ISO'),
  GRID = P('GRID'),
  DOMAIN = P('HyperDomain'),
  TRIANGLE = P('HyperTriangle'),
  TRIANGLE_DATA = P('TRIANGLE_SURFACE_DATA');

export const geo = (a, b) => H.geodesicFromPoints(C(...a), C(...b));

export const iconData = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'icons.json'), 'utf8'));

for (const id of [
  'fitBtn',
  'themeBtn',
  'undoBtn',
  'redoBtn',
  'movePlaneBtn',
  'centreSelectionBtn',
  'snapToggle',
])
  assert(
    html.includes(`<!-- GENERATED BUTTON ICON ${id} -->`) &&
      html.includes(`<!-- END GENERATED BUTTON ICON ${id} -->`),
    'generated marker for ' + id
  );

for (const [id, body] of Object.entries(iconData.buttons))
  assert(
    html.includes(
      `<!-- GENERATED BUTTON ICON ${id} -->${body}<!-- END GENERATED BUTTON ICON ${id} -->`
    ),
    'current supplied button icon reached ' + id
  );

export { fs, vm, path, os, createHash, pathToFileURL, spawnSync, fileURLToPath, AsyncLocalStorage, findInvalidInlineMath };
export { assertSameLayers, assertUniqueTiles, assertVertexTouch, coronaOracle, eq, lorentzDot, lorentzEdgeNormal, lorentzLift, pilot2RegularCheck, sideMidpoint } from './oracles.mjs';
export { chromium, clickModel, launch, launchPage, playwright, useCoronas, settleView, waitForRender, throttleBrowserPage, waitAutosave, waitForInteraction, waitForPrompt, waitForState, answerDialog, editInspectorLabel, finishSceneOpen } from './browser.mjs';
