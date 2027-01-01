import { answerDialog, assert, H, launchPage, path, root, settleView, test, waitForInteraction } from '../lib/harness.mjs';

async function newScene(page) {
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  await waitForInteraction(page);
}

for (const [width, height] of [[1440, 900], [1920, 1080]]) {
  test(`158.1 constructions keep the canvas still at ${width}x${height}`, async () => {
    const { browser, page, errors } = await launchPage({ viewport: { width, height } });
    try {
      for (const tool of ['select', 'point', 'geodesic', 'perpendicular', 'polygon', 'measure', 'circle', 'rotate', 'translate']) {
        await newScene(page);
        await page.click('[data-tool="point"]');
        await page.mouse.click(600, 400);
        if (tool !== 'select' && tool !== 'point') await page.mouse.click(700, 400);
        if (['perpendicular', 'translate'].includes(tool)) {
          await page.click('[data-tool="geodesic"]');
          await page.mouse.click(600, 400);
          await page.mouse.click(700, 400);
          await waitForInteraction(page);
        }
        if (tool === 'select') await page.mouse.click(600, 400);
        else await page.click(`[data-tool="${tool}"]`);
        await settleView(page);
        const before = await page.evaluate(() => ({
          top: document.getElementById('canvas').getBoundingClientRect().top,
          point: toScreen(state.objects[0].point || resolve(state.objects[0].id).point),
        }));
        if (tool === 'select') await page.mouse.click(600, 400);
        if (tool === 'point') await page.mouse.click(800, 500);
        if (tool === 'geodesic') {
          await page.mouse.click(600, 400);
          await page.mouse.click(700, 400);
        }
        if (tool === 'perpendicular') {
          await page.mouse.click(600, 400);
          const nine = await nineAbove(page);
          await page.mouse.click(nine.x, nine.y);
        }
        if (tool === 'polygon') {
          for (const [x, y] of [[600, 400], [700, 400], [600, 250], [600, 400]]) await page.mouse.click(x, y);
        }
        if (tool === 'measure') {
          await page.mouse.click(600, 400);
          await page.mouse.click(700, 400);
          await page.keyboard.press('Enter');
        }
        if (tool === 'circle' || tool === 'rotate') {
          await page.mouse.click(600, 400);
          await page.mouse.click(700, 400);
        }
        if (tool === 'translate') {
          await page.mouse.click(600, 400);
          const nine = await nineAbove(page);
          await page.mouse.click(nine.x, nine.y);
        }
        await settleView(page);
        const after = await page.evaluate(() => ({
          top: document.getElementById('canvas').getBoundingClientRect().top,
          point: toScreen(state.objects[0].point || resolve(state.objects[0].id).point),
        }));
        assert(Math.abs(after.top - before.top) < 0.02, `${tool} moves the canvas during construction: ${JSON.stringify({ before, after })}`);
        assert(Math.hypot(after.point.x - before.point.x, after.point.y - before.point.y) < 0.02, `${tool} moves A during construction: ${JSON.stringify({ before, after })}`);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  }, { timeoutMs: 300000, exclusive: true });

  test(`158.1 fixed-screen point, perpendicular and polygon preserve A at ${width}x${height}`, async () => {
    const { browser, page, errors } = await launchPage({ viewport: { width, height } });
    try {
      await page.click('[data-tool="point"]');
      await page.mouse.click(600, 400);
      await page.mouse.click(700, 400);
      await waitForInteraction(page);
      await page.click('[data-tool="geodesic"]');
      await page.mouse.click(600, 400);
      await page.mouse.click(700, 400);
      await page.waitForFunction(() => state.objects.some((o) => o.type === 'geodesic'));
      await waitForInteraction(page);
      await page.click('[data-tool="perpendicular"]');
      await page.mouse.click(600, 400);
      const nine = await nineAbove(page);
      await page.mouse.click(nine.x, nine.y);
      await page.waitForFunction(() => state.objects.some((o) => o.type === 'geodesic' && o.mode === 'perpendicular'));
      await page.click('[data-tool="polygon"]');
      for (const [x, y] of [[600, 400], [700, 400], [600, 250], [600, 400]]) await page.mouse.click(x, y);
      await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
      const result = await page.evaluate(() => {
        const a = state.objects.find((o) => o.type === 'point'), polygon = state.objects.find((o) => o.type === 'polygon');
        return { parents: polygon.parents, a: a.id, error: H.dist(resolve(a.id).point, resolve(polygon.id).points[0]) };
      });
      assert(result.parents.includes(result.a) && result.error < 1e-6, `polygon does not use A: ${JSON.stringify(result)}`);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  }, { timeoutMs: 300000, exclusive: true });
}

test('158.1 empty and 200-letter instructions have the same strip height at 1440x900', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    for (const tool of ['atDistance', 'ray', 'circle', 'hypercycle', 'horocycle', 'polygon', 'fundamental', 'rotate', 'translate', 'applyIsometry', 'measure']) {
      await page.click(`[data-tool="${tool}"]`);
      const empty = await page.evaluate(() => {
        document.getElementById('toolInstruction').textContent = '';
        return document.getElementById('canvas').getBoundingClientRect().top;
      });
      const long = await page.evaluate(() => {
        document.getElementById('toolInstruction').textContent = 'X'.repeat(200);
        return document.getElementById('canvas').getBoundingClientRect().top;
      });
      assert(empty === long, `${tool}: instruction length changes canvas top: ${JSON.stringify({ empty, long })}`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function nineAbove(page, index = 0) {
  return page.evaluate((index) => {
    const path = document.querySelectorAll('#sceneLayer path.object')[index],
      point = path.getPointAtLength(path.getTotalLength() / 2),
      rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y - 9 };
  }, index);
}

async function baseGeodesic(page, y = 400) {
  await page.click('[data-tool="geodesic"]');
  await page.mouse.click(500, y);
  await page.mouse.click(700, y);
  await page.waitForFunction(() => state.objects.some((o) => o.type === 'geodesic'));
  await waitForInteraction(page);
}

test('158.2 all five tools accept a 9px click and Midpoint still uses segment endpoints', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    for (const kind of ['perpendicular', 'hypercycle', 'arc', 'commonPerp', 'reflect']) {
      await newScene(page);
      await baseGeodesic(page);
      if (kind === 'commonPerp') await baseGeodesic(page, 300);
      if (kind === 'perpendicular') {
        await page.click('[data-tool="point"]');
        await page.mouse.click(450, 300);
        await waitForInteraction(page);
      }
      await page.click(`[data-tool="${kind}"]`);
      if (kind === 'perpendicular') {
        await page.mouse.click(450, 300);
        await waitForInteraction(page);
      }
      if (kind === 'reflect') await page.mouse.click(600, 400);
      const nine = await nineAbove(page);
      await page.mouse.click(nine.x, nine.y);
      if (kind === 'hypercycle') await page.mouse.click(600, 300);
      if (kind === 'arc') {
        await page.mouse.click(500, 400);
        await page.mouse.click(700, 400);
      }
      if (kind === 'commonPerp') {
        const second = await nineAbove(page, 1);
        await page.mouse.click(second.x, second.y);
      }
      const accepted = await page.evaluate((kind) => {
        if (kind === 'perpendicular') return state.objects.some((o) => o.type === 'geodesic' && o.mode === 'perpendicular');
        if (kind === 'reflect') return state.objects.some((o) => o.type === 'image');
        return state.objects.some((o) => o.type === kind);
      }, kind);
      assert(accepted, `${kind}: 9px click was refused`);
    }
    await newScene(page);
    await page.click('[data-tool="segment"]');
    await page.mouse.click(500, 400);
    await page.mouse.click(700, 400);
    await page.click('[data-tool="midpoint"]');
    await page.mouse.click(500, 400);
    await page.mouse.click(700, 400);
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'point' && o.mode === 'midpoint'));
    const midpoint = await page.evaluate(() => {
      const endpoints = state.objects.filter((o) => o.type === 'point' && !o.mode),
        m = state.objects.find((o) => o.type === 'point' && o.mode === 'midpoint'),
        point = resolve(m.id).point;
      return { parents: m.parents, segment: state.objects.find((o) => o.type === 'segment').id, endpoints: endpoints.map((o) => o.id), distances: endpoints.map((o) => H.dist(point, resolve(o.id).point)) };
    });
    assert(midpoint.parents.includes(midpoint.segment) && Math.abs(midpoint.distances[0] - midpoint.distances[1]) < 1e-9, `midpoint does not use the segment and both endpoints: ${JSON.stringify(midpoint)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('158.3 Measure tab names the tool, place and key', async () => {
  const { browser, page, errors } = await launchPage();
  try {
    const hint = await page.locator('#measureHint').textContent();
    assert(hint === 'Choose the Measure tool (ruler, under Edit; key R) and click an object. Each measurement adds a row here. A row\'s switch puts the measurement on the figure.', hint);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });
