import { answerDialog, assert, launchPage, settleView, test, waitForInteraction } from '../lib/harness.mjs';

async function newScene(page) {
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  await waitForInteraction(page);
}

async function triangleTilingAtCentre(page, p, q, r, radius) {
  await page.click('[data-tool="tiling"]');
  await page.click('#tilingTrianglesMode');
  await page.selectOption('#triExtent', 'radius');
  for (const [id, value] of [['triP', p], ['triQ', q], ['triR', r], ['triRadius', radius]]) {
    const field = page.locator('#' + id);
    await field.click();
    await field.press('Control+a');
    await field.pressSequentially(String(value));
  }
  await page.click('#triPlaceCentre');
  await page.waitForFunction(() => {
    const o = state.objects.find((x) => x.type === 'triangleTiling');
    return o && tool === 'select' && selected.has(o.id);
  });
  return page.evaluate(() => state.objects.find((x) => x.type === 'triangleTiling').id);
}

async function dragTriangleTilingBody(page, id, dx, dy) {
  const at = await page.evaluate((id) => {
    const r = resolve(id), points = r.tiling.polygons[0].points;
    return toScreen(points.reduce((sum, p) => H.add(sum, H.scale(p, 1 / points.length)), H.C()));
  }, id);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 5 });
  await page.mouse.up();
  await waitForInteraction(page);
}

test('157.1 half-plane triangle tilings survive repeated body drags and isolated draw failures', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [p, q, r, radius] of [[2, 3, 7, 3.4], [2, 3, 7, 3.75], [2, 3, 7, 5], [2, 5, 5, 3.75]]) {
      await newScene(page);
      await page.click('[data-model="halfplane"]');
      await settleView(page);
      const id = await triangleTilingAtCentre(page, p, q, r, radius);
      for (let i = 0; i < 20; i++) {
        const before = errors.length;
        await dragTriangleTilingBody(page, id, i % 2 ? 34 : -34, i % 2 ? 8 : -8);
        assert(errors.length === before, `${p},${q},${r} radius ${radius} drag ${i + 1}: ${errors.slice(before).join(' | ')}`);
        assert(await page.evaluate((id) => {
          const o = objectById(id);
          return o && resolve(id).kind === 'triangleTiling' && screenPaths.has(id) && document.querySelectorAll('#sceneLayer .object').length > 0;
        }, id), `${p},${q},${r} radius ${radius} remains drawn after drag ${i + 1}`);
      }
    }
    await newScene(page);
    await page.click('[data-tool="point"]');
    await page.mouse.click(700, 450);
    await page.mouse.click(800, 450);
    const isolated = await page.evaluate(() => {
      const points = state.objects.filter((o) => o.type === 'point'), id = points[0].id, other = points[1].id;
      const original = addLabel;
      window.__round157RestoreDraw = () => { addLabel = original; };
      addLabel = (o, ...args) => {
        if (o.id === id) throw Error('Points are collinear');
        return original(o, ...args);
      };
      render();
      render();
      return { id, other, status: document.getElementById('message').textContent, point: !!document.querySelector(`[data-id="${other}"]`) };
    });
    assert(isolated.point, 'another object still draws when one object throws');
    assert((isolated.status.match(/Points are collinear/g) || []).length === 1, isolated.status);
    await page.evaluate(() => window.__round157RestoreDraw());
  } finally {
    await browser.close();
  }
}, { timeoutMs: 900000, exclusive: true });
