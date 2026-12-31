import { answerDialog, assert, clickModel, H, launchPage, path, root, settleView, test, waitAutosave, waitForInteraction } from '../lib/harness.mjs';

async function newScene(page) {
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  await waitForInteraction(page);
}

async function replacePointCoordinate(page, axis, value) {
  const input = page.locator('#inspector label').filter({ hasText: `${axis} (disk formula)` }).locator('input');
  await input.click();
  await input.press('Control+a');
  await input.press('Backspace');
  await input.pressSequentially(String(value));
  await input.press('Tab');
  await waitForInteraction(page);
}

async function distanceFixture(page) {
  await newScene(page);
  await page.click('[data-tool="point"]');
  for (const z of [H.C(0.1, 0.2), H.C(-0.5, 0.1)]) {
    await clickModel(page, H.C());
    await replacePointCoordinate(page, 'x', z.x);
    await replacePointCoordinate(page, 'y', z.y);
  }
  await page.click('[data-tool="geodesic"]');
  await clickModel(page, H.C(0.1, 0.2));
  await clickModel(page, H.C(-0.5, 0.1));
  await page.click('[data-tool="measure"]');
  await page.selectOption('#measureMode', 'auto');
  await clickModel(page, H.C(0.1, 0.2));
  await clickModel(page, H.C(-0.5, 0.1));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => state.objects.some((o) => o.type === 'measure' && o.labelPlacement));
  if ((await page.locator('#toolOptionsFold').getAttribute('aria-expanded')) === 'true')
    await page.click('#toolOptionsFold');
  await page.click('[data-tool="select"]');
  await page.mouse.move(500, 400);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 1);
  await page.keyboard.up('Control');
  await settleView(page);
  return page.evaluate(() => state.objects.find((o) => o.type === 'measure').id);
}

async function labelState(page, id) {
  const state = await page.evaluate((id) => {
    const measure = objectById(id),
      point = state.objects.find((o) => o.type === 'point');
    return {
      placement: measure.labelPlacement,
      measureId: measure.id,
      pointId: point.id,
      fraction: measure.labelPlacement?.fraction,
      labelOffset: measure.labelOffset,
      labelPosition: measure.labelPosition,
      placementPoint: measurementPlacementPoint(measure, measureData(measure), state.view.model),
      annotationPoint: annotationItems(measure, state.view.model, false).find((item) => item.kind === 'label')?.point,
      screenLabelPoint: measurementLabelPoint(measure, measureData(measure), state.view.model, false, true),
      view: { ...state.view },
      canvas: size(),
      tool,
      toolOptionsOpen,
      activeTab,
      selected: [...selected],
      instruction: document.getElementById('toolInstruction').textContent,
    };
  }, id);
  const centre = async (selector) => {
    const box = await page.locator(selector).boundingBox();
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const measureElement = page.locator(`[data-measure-label="${state.measureId}"]`);
  return {
    placement: state.placement,
    fraction: state.fraction,
    labelOffset: state.labelOffset,
    labelPosition: state.labelPosition,
    placementPoint: state.placementPoint,
    annotationPoint: state.annotationPoint,
    screenLabelPoint: state.screenLabelPoint,
    view: state.view,
    canvas: state.canvas,
    tool: state.tool,
    toolOptionsOpen: state.toolOptionsOpen,
    activeTab: state.activeTab,
    selected: state.selected,
    instruction: state.instruction,
    measureText: await measureElement.textContent(),
    measureBox: await measureElement.boundingBox(),
    measureDataset: await measureElement.evaluate((element) => ({ ...element.dataset })),
    measure: await centre(`[data-measure-label="${state.measureId}"]`),
    point: await centre(`#labelLayer [data-id="${state.pointId}"]`),
  };
}

function assertSameLabels(actual, expected, route) {
  assert(JSON.stringify(actual.placement) === JSON.stringify(expected.placement), `${route}: stored placement changed ${JSON.stringify({ before: expected.placement, after: actual.placement })}`);
  for (const key of ['measure', 'point']) {
    const dx = actual[key].x - expected[key].x,
      dy = actual[key].y - expected[key].y;
    assert(Math.hypot(dx, dy) <= 1, `${route}: ${key} label moved ${JSON.stringify({ before: expected[key], after: actual[key], dx, dy, expectedPlacementPoint: expected.placementPoint, actualPlacementPoint: actual.placementPoint, expectedAnnotationPoint: expected.annotationPoint, actualAnnotationPoint: actual.annotationPoint, expectedView: expected.view, actualView: actual.view, expectedCanvas: expected.canvas, actualCanvas: actual.canvas, expectedTool: expected.tool, actualTool: actual.tool, expectedOptions: expected.toolOptionsOpen, actualOptions: actual.toolOptionsOpen, expectedSelected: expected.selected, actualSelected: actual.selected, expectedInstruction: expected.instruction, actualInstruction: actual.instruction, expectedScreenLabelPoint: expected.screenLabelPoint, actualScreenLabelPoint: actual.screenLabelPoint, expectedOffset: expected.labelOffset, actualOffset: actual.labelOffset, expectedPosition: expected.labelPosition, actualPosition: actual.labelPosition, expectedText: expected.measureText, actualText: actual.measureText, expectedBox: expected.measureBox, actualBox: actual.measureBox, expectedDataset: expected.measureDataset, actualDataset: actual.measureDataset })}`);
  }
}

for (const route of ['Open', 'scene link', 'autosave Restore', 'Undo+Redo']) {
  test(`157c.9 ${route} preserves automatic and point labels`, async () => {
    const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
    try {
      const id = await distanceFixture(page),
        before = await labelState(page, id);
      assert(before.fraction === 0.3, `fixture starts at fraction 0.3: ${JSON.stringify(before)}`);
      if (route === 'Open') {
        const scene = await page.evaluate(() => saveText()), chooser = page.waitForEvent('filechooser');
        await page.click('#menuBtn-file');
        await page.click('#openBtn');
        await (await chooser).setFiles({ name: 'round157c-9.json', mimeType: 'application/json', buffer: Buffer.from(scene) });
        await answerDialog(page, 'discard');
        await settleView(page);
        assertSameLabels(await labelState(page, id), before, route);
      } else if (route === 'scene link') {
        await page.evaluate(() => { copyText = async (text) => { window.__round157cShare = text; return true; }; });
        await page.click('#menuBtn-export');
        await page.click('#shareBtn');
        await page.waitForFunction(() => window.__round157cShare);
        const link = await page.evaluate(() => window.__round157cShare),
          linked = await browser.newPage({ viewport: { width: 1400, height: 900 } });
        try {
          await linked.goto(link);
          await linked.waitForFunction(() => window.HyperFig?.state.objects.some((o) => o.type === 'measure'));
          await settleView(linked);
          assertSameLabels(await labelState(linked, id), before, route);
        } finally {
          await linked.close();
        }
      } else if (route === 'autosave Restore') {
        const recovery = await page.evaluate(() => saveText());
        await waitAutosave(page, (record) => record && record.scene === recovery);
        await page.reload();
        await page.waitForSelector('#autosaveBanner', { state: 'visible' });
        await page.click('#restoreAutosave');
        await settleView(page);
        assertSameLabels(await labelState(page, id), before, route);
      } else {
        await page.click('[data-tool="point"]');
        await clickModel(page, H.C(0.6, 0.4));
        await page.click('[data-tool="select"]');
        await settleView(page);
        await page.click('#undoBtn');
        await page.click('[data-tool="select"]');
        await page.locator(`[data-measure-label="${id}"]`).click();
        await settleView(page);
        assertSameLabels(await labelState(page, id), before, 'Undo');
        await page.click('#redoBtn');
        await page.click('[data-tool="select"]');
        await page.locator(`[data-measure-label="${id}"]`).click();
        await settleView(page);
        assertSameLabels(await labelState(page, id), before, 'Redo');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  }, { timeoutMs: 300000, exclusive: true });
}

test('157c.19 crossed presets keep main figures and clear highlights on value or vertex-mode edits', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    for (const [variant, expected] of [
      ['×UUU', ['17/25', '203/100', '17/25']],
      ['×IIU', ['2/25', 'pi-151/50', '173/100']],
      ['×IUU', ['pi-3', '2/25', '173/100']],
    ]) {
      await page.click(`[data-pattern="${variant}"]`);
      const result = await page.evaluate(() => ({
        values: [...document.querySelectorAll('.quantity')].slice(0, 3).map((input) => input.value),
        crossed: currentFigure?.crossed,
        status: document.getElementById('status').textContent,
        active: document.querySelectorAll('.pattern.active').length,
      }));
      assert(JSON.stringify(result.values) === JSON.stringify(expected), `${variant}: exact preset values ${JSON.stringify(result)}`);
      assert(result.crossed === true && result.active === 1, `${variant}: preset was refused ${JSON.stringify(result)}`);
    }
    await page.click('[data-pattern="×IIU"]');
    await page.locator('[data-vertex-mode="0"][data-mode="U"]').click();
    const highlight = await page.evaluate(() => ({ active: document.querySelectorAll('.pattern.active').length, picker: window.currentPicker }));
    assert(highlight.active === 0 && highlight.picker === null, `vertex-mode change leaves stale highlight: ${JSON.stringify(highlight)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });
