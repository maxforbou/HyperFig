import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testPages, testContext, pageFailureDetails } from './harness.mjs';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

export async function throttleBrowserPage(page) {
  const rate = Math.max(1, Number(process.env.HF_CPU_THROTTLE) || 1);
  if (rate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  }
}

export async function waitForInteraction(page) {
  await page.waitForFunction(
    () =>
      (typeof renderQueued === 'undefined' || !renderQueued) &&
      (typeof renderDirty === 'undefined' || !renderDirty) &&
      (typeof centreAnimation === 'undefined' || !centreAnimation)
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
}

export async function waitForState(page, fn, arg, message, observed = fn, timeout = 10000) {
  try {
    return await page.waitForFunction(fn, arg, { timeout });
  } catch (error) {
    let last;
    try {
      last = await page.evaluate(observed, arg);
    } catch (observationError) {
      last = { observationError: observationError.message };
    }
    throw Error(`${message}: last observed ${JSON.stringify(last)}`, { cause: error });
  }
}

export async function waitForRender(page) {
  await page.waitForFunction(
    () =>
      (typeof renderQueued === 'undefined' || !renderQueued) &&
      (typeof renderDirty === 'undefined' || !renderDirty) &&
      (typeof centreAnimation === 'undefined' || !centreAnimation)
  );
}

export async function settleView(page) {
  await page.waitForFunction(() => document.readyState === 'complete');
  if (!(await page.locator('#canvas').count())) return;
  for (let attempt = 0; attempt < 8; attempt++) {
    await waitForRender(page);
    const before = await page.evaluate(() => {
      const rect = document.getElementById('canvas').getBoundingClientRect();
      return JSON.stringify([state.view, rect.x, rect.y, rect.width, rect.height]);
    });
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    await waitForRender(page);
    const after = await page.evaluate(() => {
      const rect = document.getElementById('canvas').getBoundingClientRect();
      return JSON.stringify([state.view, rect.x, rect.y, rect.width, rect.height]);
    });
    if (before === after) return;
  }
  throw Error('view did not settle across animation and ResizeObserver callbacks');
}

export async function answerDialog(page, answer) {
  const panel = page.locator('#appPopover');
  await panel.waitFor({ state: 'visible' });
  const element = await panel.elementHandle();
  if (answer === null) {
    await page.keyboard.press('Escape');
  } else {
    const kind = await panel.getAttribute('data-dialog');
    if (kind === 'choice') {
      const choice = typeof answer === 'object' ? answer.choice : answer;
      await panel.locator(`[data-dialog-choice="${choice}"]`).click();
    } else {
      const text = typeof answer === 'object' ? answer.text : answer;
      await panel.locator('[data-dialog-input]').fill(String(text));
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForFunction((node) => !node.isConnected, element);
}

export async function finishSceneOpen(page, opening) {
  let settled = false;
  opening.then(
    () => (settled = true),
    () => (settled = true)
  );
  while (!settled) {
    await Promise.race([page.locator('#appPopover').waitFor({ state: 'visible' }), opening]);
    if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  }
  await opening;
}

export async function editInspectorLabel(page, text) {
  const field = page.locator('#inspector [data-label-editor]');
  await field.click();
  await answerDialog(page, text);
}

export async function waitForPrompt(page, expected) {
  await page.waitForFunction(
    (text) =>
      document.getElementById('toolInstruction')?.textContent.includes(text) ||
      document.getElementById('status')?.textContent.includes(text),
    expected
  );
}

export async function waitAutosave(page, predicate) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const record = await page.evaluate(() => readAutosave());
    if (await predicate(record)) return record;
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
  throw Error('timed out waiting for autosave');
}

export let chromium;
let launch;
export const playwright =
  fs.existsSync(path.join(root, '.scratch', 'node', 'bin', 'node')) &&
  fs.existsSync(path.join(root, '.scratch', 'browser', 'node_modules', 'playwright'))
    ? path.join(root, '.scratch', 'browser', 'node_modules', 'playwright', 'index.mjs')
    : null;

if (!process.env.PLAYWRIGHT_BROWSERS_PATH)
    process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve(root, '.scratch', 'pw-browsers');

if (!process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)
    process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = 'ubuntu24.04-x64';

try {
    ({ chromium } = await import(playwright));
    const executable = chromium.executablePath();
    if (!fs.existsSync(executable)) throw Error('Chromium executable is missing: ' + executable);
  } catch (error) {
    throw Error(
      'Playwright/Chromium setup failed. Install Chromium or set PLAYWRIGHT_BROWSERS_PATH before running the suite: ' +
        error.message,
      { cause: error }
    );
  }

launch = async ({ viewport = { width: 800, height: 600 }, throttle = 0, helpers = 'shown' } = {}) => {
    // Each test owns a browser, not just a context: background pages can blur,
    // close menus, throttle rendering and change computed styles in a shared browser.
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
      const context = await browser.newContext({ viewport }),
        page = await context.newPage(),
        errors = [];
      testPages.set(testContext.getStore(), page);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await throttleBrowserPage(page);
      if (throttle > 1) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      }
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForFunction(() => window.HyperFig && HyperFig.state);
      await page.evaluate(() => HyperFig.syncUI());
      await page.evaluate(() => document.fonts.ready);
      // Earlier browser tests assert pre-Round-120 visibility and labels. Opt those fixtures
      // into Shown; tests for the new default start with hidden helpers explicitly.
      await page.evaluate(
        (mode) => {
          appSettings.helperPoints = mode;
          HyperFig.syncUI();
        },
        helpers
      );
      await settleView(page);
      if (process.env.HF_TEST_DIAGNOSTICS === '1') {
        const close = browser.close.bind(browser),
          key = testContext.getStore();
        browser.close = async () => {
          testPages.set(key, await pageFailureDetails(page));
          return close();
        };
      }
      return { browser, page, errors };
    } catch (error) {
      await browser.close();
      throw error;
    }
  };

export async function clickModel(page, z, { button = 'left', hover = false, settle = true } = {}) {
  if (settle) await waitForInteraction(page);
  const at = await page.evaluate(({ z, hover }) => {
    const point = typeof z === 'string' ? resolve(z).point : Array.isArray(z) ? H.C(...z) : z,
      p = toScreen(point),
      r = document.getElementById('canvas').getBoundingClientRect();
    return hover === 'read' ? p : { x: r.left + p.x, y: r.top + p.y };
  }, { z, hover });
  if (hover) await page.mouse.move(at.x, at.y);
  else await page.mouse.click(at.x, at.y, { button });
  if (settle) await waitForInteraction(page);
  if (button && !hover && typeof z === 'string')
    await page.waitForFunction((id) => selected.size === 1 && selected.has(id), z);
  return at;
}

export async function useCoronas(page, triangle = false) {
  const prefix = triangle ? 'tri' : 'tess';
  await page.evaluate(() => setToolOptionsOpen(true));
  await page.locator('#' + prefix + 'Extent').waitFor({ state: 'visible' });
  if ((await page.locator('#' + prefix + 'Extent').inputValue()) !== 'coronas')
    await page.selectOption('#' + prefix + 'Extent', 'coronas');
  await waitForInteraction(page);
}

export { launch, launch as launchPage };
