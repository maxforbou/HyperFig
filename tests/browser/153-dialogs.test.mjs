import { H, answerDialog, assert, clickModel, close, fs, launchPage, path, root, test, waitForInteraction } from '../lib/harness.mjs';

async function screenshot(page, name) {
  const directory = path.join(root, '.scratch', 'round153', 'screenshots');
  fs.mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, name + '.jpg'), type: 'jpeg', quality: 72 });
}

async function clickCanvasPoint(page, point) {
  const at = await page.evaluate((z) => {
    const p = toScreen(z),
      r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, point);
  await page.mouse.click(at.x, at.y);
}

async function clickNearPoint(page, id) {
  const at = await page.evaluate((id) => {
    const p = toScreen(resolve(id).point),
      r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y - 5 };
  }, id);
  await page.mouse.click(at.x, at.y);
}

test('153.1 shared label editor previews, validates, blocks input and returns focus', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const id = await page.evaluate(() => {
      const point = constructPoint(H.C(0.91, 0));
      point.label = 'C';
      selected = new Set([point.id]);
      commit(snapshot());
      render();
      return point.id;
    });
    await clickModel(page, id, { button: 'right' });
    await page.click('[data-ctx="label"]');
    const panel = page.locator('#appPopover');
    await panel.waitFor({ state: 'visible' });
    const box = await panel.boundingBox();
    assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1024 && box.y + box.height <= 768, 'edge popover stays on screen: ' + JSON.stringify(box));
    assert(await page.evaluate(() => document.activeElement === document.querySelector('[data-dialog-input]')), 'text field receives focus');
    await page.locator('[data-dialog-input]').fill('$\\alpha_1$');
    assert((await panel.locator('[data-dialog-preview] .katex').count()) === 1, 'live KaTeX preview');
    await screenshot(page, '153-label-light');
    await page.locator('[data-dialog-input]').fill('$\\frac{$');
    assert((await panel.locator('[data-dialog-error]').textContent()).length > 0, 'invalid LaTeX is explained');
    assert(await panel.locator('[data-dialog-choice="apply"]').isDisabled(), 'invalid LaTeX disables Apply');
    const before = await page.evaluate(() => ({ count: state.objects.length, label: objectById(state.objects[0].id).label }));
    await clickCanvasPoint(page, H.C(0, 0));
    assert(await page.evaluate(() => state.objects.length) === before.count, 'canvas click does nothing while open');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert(await page.evaluate((id) => objectById(id).label, id) === before.label, 'Escape preserves label');
    assert(await page.evaluate(() => document.activeElement === document.getElementById('canvas')), 'Escape returns focus to canvas');

    await page.click('[data-tool="label"]');
    await clickModel(page, id);
    await answerDialog(page, '$\\beta_2$');
    assert(await page.evaluate((id) => objectById(id).label, id) === '$\\beta_2$', 'Label tool applies the shared editor');
    await page.click('#tab-selection');
    await page.locator('[data-label-editor]').click();
    await answerDialog(page, '$\\gamma_3$');
    assert(await page.evaluate((id) => objectById(id).label, id) === '$\\gamma_3$', 'inspector uses the same editor');
    await page.click('#themeBtn');
    await page.locator('[data-label-editor]').click();
    await page.locator('[data-dialog-input]').fill('$\\gamma_3$');
    await screenshot(page, '153-label-dark');
    await page.keyboard.press('Escape');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('153.2 colour swatches and layer naming use the shared text popover', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const id = await page.evaluate(() => {
      const point = constructPoint(H.C(0.2, 0.1));
      selected = new Set([point.id]);
      commit(snapshot());
      render();
      return point.id;
    });
    await clickModel(page, id, { button: 'right' });
    await page.hover('[data-ctx="colour"]');
    await page.click('[data-ctx="custom"]');
    const panel = page.locator('#appPopover');
    await panel.waitFor({ state: 'visible' });
    assert((await panel.locator('[data-colour]').count()) >= 8, 'palette swatches are offered');
    await panel.locator('[data-colour="red"]').click();
    assert((await panel.locator('[data-dialog-input]').inputValue()) === 'red', 'swatch fills the field');
    assert((await panel.locator('[data-colour-preview]').evaluate((chip) => chip.style.background)) === 'rgb(255, 0, 0)', 'colour preview chip');
    await page.locator('[data-dialog-input]').fill('not-a-colour');
    assert(await panel.locator('[data-dialog-choice="apply"]').isDisabled(), 'colour parser rejects invalid input');
    await answerDialog(page, 'red!70!black');
    assert(await page.evaluate((id) => objectById(id).override.color, id) === 'red!70!black', 'xcolor expression is applied');
    await page.click('#tab-layers');
    await page.click('#addLayer');
    await answerDialog(page, 'Diagram notes');
    assert((await page.locator('#layers').textContent()).includes('Diagram notes'), 'layer name applies on Enter');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('153.3 at-distance ghosts click, arrow, Enter and Escape without temporary scene objects', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const ids = await page.evaluate(() => {
      const p = newObject('point', { staticPoint: H.C(0, 0), label: 'P' }),
        q = newObject('point', { staticPoint: H.C(0.5, 0), label: 'Q' }),
        line = newObject('geodesic', { parents: [p.id, q.id] });
      commit();
      render();
      return { p: p.id, q: q.id, line: line.id };
    });
    const begin = async () => {
      const countBefore = await page.evaluate(() => state.objects.length);
      await page.click('[data-tool="atDistance"]');
      if ((await page.locator('#quantity').inputValue()) !== '0.4') await page.locator('#quantity').fill('0.4');
      await clickNearPoint(page, ids.p);
      await waitForInteraction(page);
      await clickCanvasPoint(page, H.C(0.25, 0));
      await page.locator('[data-direction-ghosts]').waitFor({ state: 'visible' });
      assert(
        (await page.evaluate(() => state.objects.length)) === countBefore,
        'ghosts are not scene objects: ' +
          (await page.evaluate(() =>
            JSON.stringify({ origin: atDistanceChoice?.originId, objects: state.objects.map((o) => ({ id: o.id, type: o.type, mode: o.mode, parents: o.parents })) })
          ))
      );
      assert(await page.evaluate(() => !saveText().includes('direction-ghost') && !exportSVG().includes('direction-ghost')), 'ghosts do not save or export');
    };
    await begin();
    assert((await page.locator('[data-direction-choice="1"]').count()) === 2, 'point and button both commit towards Q');
    assert((await page.locator('.direction-ghost-label').allTextContents()).join('|') === 'Towards Q|Other way', 'named visible direction and generic opposite direction');
    await screenshot(page, '153-direction-light');
    await page.locator('.direction-ghost-label[data-direction-choice="-1"]').click();
    await page.waitForFunction(() => state.objects.length === 4);
    assert(await page.evaluate(() => val(state.objects.at(-1).distance)) === -0.4, 'click chooses away from Q');
    assert((await page.locator('#quantity').inputValue()) === '0.4', 'exact quantity survives construction');
    await begin();
    await page.keyboard.press('ArrowRight');
    assert((await page.locator('.direction-ghost.active').getAttribute('data-sign')) === '-1', 'arrow highlights away ghost');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.length === 5);
    assert(await page.evaluate(() => val(state.objects.at(-1).distance)) === 0.4, 'Enter commits highlighted towards ghost');
    await begin();
    await page.keyboard.press('Escape');
    await page.locator('[data-direction-ghosts]').waitFor({ state: 'detached' });
    assert(await page.evaluate(() => state.objects.length) === 5, 'Escape creates no partial point');
    await page.click('[data-tool="atDistance"]');
    await page.locator('#quantity').fill('0.4');
    await clickNearPoint(page, ids.p);
    await clickCanvasPoint(page, H.C(0.25, 0));
    await page.locator('[data-direction-ghosts]').waitFor({ state: 'visible' });
    await page.click('#themeBtn');
    await screenshot(page, '153-direction-dark');
    await page.keyboard.press('Escape');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('153.4 scene confirmations are safe by default and block canvas input', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const emptyScene = await page.evaluate(() => {
      const text = saveText();
      window.__emptyScene = text;
      return text;
    });
    await page.click('[data-tool="point"]');
    await clickCanvasPoint(page, H.C(0.1, 0.1));
    assert(await page.evaluate(() => state.objects.length) === 1, 'seed point');
    await page.keyboard.press('Alt+N');
    await page.locator('#appPopover').waitFor({ state: 'visible' });
    await screenshot(page, '153-confirm-light');
    await clickCanvasPoint(page, H.C(0.4, 0.4));
    assert(await page.evaluate(() => state.objects.length) === 1, 'confirmation blocks canvas creation');
    await page.keyboard.press('Escape');
    assert(await page.evaluate(() => state.objects.length) === 1, 'Escape keeps scene');
    assert(await page.evaluate(() => document.activeElement === document.getElementById('canvas')), 'confirmation returns canvas focus');
    await page.keyboard.press('Alt+N');
    await answerDialog(page, 'discard');
    assert(await page.evaluate(() => state.objects.length) === 0, 'explicit Discard scene starts new');

    await page.evaluate(() => {
      const before = snapshot();
      newObject('point', { staticPoint: H.C(0.2, 0) });
      commit(before);
      window.__openResult = null;
      openSceneText(window.__emptyScene, 'empty.json').then((value) => (window.__openResult = value));
    });
    await answerDialog(page, 'keep');
    assert(await page.evaluate(() => state.objects.length) === 1, 'Open safe choice keeps current scene');
    await page.evaluate(() => {
      window.__openResult = null;
      openSceneText(window.__emptyScene, 'empty.json').then((value) => (window.__openResult = value));
    });
    await answerDialog(page, 'discard');
    assert(await page.evaluate(() => state.objects.length) === 0, 'Open discard loads selected scene');

    await page.evaluate(async (empty) => {
      const before = snapshot();
      newObject('point', { staticPoint: H.C(0.2, 0) });
      commit(before);
      const encoded = base64url(await transformDeflate(new TextEncoder().encode(empty)));
      location.hash = '#scene=' + encoded;
      window.__sharedResult = null;
      openSharedScene().then((value) => (window.__sharedResult = value));
    }, emptyScene);
    await answerDialog(page, 'keep');
    assert(await page.evaluate(() => state.objects.length) === 1, 'linked figure safe choice keeps scene');
    await page.evaluate(() => {
      window.__sharedResult = null;
      openSharedScene().then((value) => (window.__sharedResult = value));
    });
    await answerDialog(page, 'replace');
    await page.waitForFunction(() => state.objects.length === 0, undefined, { timeout: 10000 });
    assert(await page.evaluate(() => state.objects.length) === 0, 'linked figure replacement applies explicitly');

    await page.click('[data-tool="point"]');
    await clickCanvasPoint(page, H.C(-0.2, 0.1));
    await page.click('#themeBtn');
    await page.keyboard.press('Alt+N');
    await page.locator('#appPopover').waitFor({ state: 'visible' });
    await screenshot(page, '153-confirm-dark');
    await page.keyboard.press('Escape');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('153.5 pasted and duplicated points receive fresh distinct letters including groups', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.evaluate(() => {
      const before = snapshot(),
        point = constructPoint(H.C(0.2, 0));
      point.label = 'C';
      selected = new Set([point.id]);
      commit(before);
      render();
    });
    await page.keyboard.press('Control+C');
    await page.keyboard.press('Control+V');
    await clickCanvasPoint(page, H.C(-0.2, 0));
    await page.keyboard.press('Control+Shift+V');
    await page.keyboard.press('Control+D');
    const labels = await page.evaluate(() => state.objects.filter((o) => o.type === 'point').map((o) => o.label));
    assert(labels.length === 4 && labels[0] === 'C', JSON.stringify(labels));
    assert(new Set(labels.slice(1)).size === 3 && !labels.slice(1).includes('C'), 'three fresh distinct letters: ' + JSON.stringify(labels));
    const readings = await page.evaluate(() => {
      const points = state.objects.filter((o) => o.type === 'point'),
        values = [];
      for (let i = 1; i < points.length; i++) {
        const measure = newObject('measure', { parents: [points[i - 1].id, points[i].id], mode: 'distance' });
        values.push(measureData(measure).labels.join('–'));
      }
      return values;
    });
    assert(new Set(readings).size === 3 && readings.every((text) => !text.includes('C–C')), 'measurement names are unambiguous: ' + JSON.stringify(readings));
    const groupLabels = await page.evaluate(() => {
      const points = state.objects.filter((o) => o.type === 'point').slice(0, 2);
      selected = new Set(points.map((o) => o.id));
      const group = makeSelectionGroup([...selected]);
      selected = new Set([group.id]);
      const packet = clipboardPacket([group.id]);
      pasteClipboard(packet);
      return state.objects.filter((o) => o.type === 'point').map((o) => o.label);
    });
    assert(new Set(groupLabels).size === groupLabels.length, 'group members also receive fresh names: ' + JSON.stringify(groupLabels));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});


test('153b.1 direction ghost centres and clicks match candidates in all four models', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    for (const model of ['disk', 'halfplane', 'band', 'klein'])
      for (const sign of [1, -1]) {
        const ids = await page.evaluate((model) => {
          state.objects = [];
          state.nextId = 1;
          steps = [];
          renderCache.clear();
          setModel(model);
          const a = newObject('point', { staticPoint: H.C(-0.216, 0.011), label: 'A' }),
            b = newObject('point', { staticPoint: H.C(0.39, 0.239), label: 'B' }),
            line = newObject('geodesic', { parents: [a.id, b.id] });
          setTool('select');
          fitView();
          render();
          return { a: a.id, b: b.id, line: line.id };
        }, model);
        await waitForInteraction(page);
        await page.click('[data-tool="atDistance"]');
        await page.locator('#quantity').fill('0.5');
        await clickNearPoint(page, ids.a);
        await clickCanvasPoint(
          page,
          await page.evaluate((ids) => H.lerp(resolve(ids.a).point, resolve(ids.b).point, 0.5), ids)
        );
        const ghost = page.locator(`.direction-ghost-point[data-direction-choice="${sign}"]`);
        await ghost.waitFor({ state: 'visible' });
        const evidence = await page.evaluate((sign) => {
          const origin = resolve(atDistanceChoice.originId).point,
            carrier = resolve(atDistanceChoice.geodesicId),
            frame = H.canonical(carrier.directedGeo || carrier.geo),
            foot = H.pointToGeodesic(origin, carrier.geo).foot,
            t = Math.tanh(H.artanh(frame.phi(foot).x) + (sign * 0.5) / 2),
            candidate = frame.inv(H.C(t, 0)),
            expected = toScreen(candidate),
            wrap = document.getElementById('canvasWrap').getBoundingClientRect(),
            dot = document.querySelector(`.direction-ghost-point[data-direction-choice="${sign}"]`).getBoundingClientRect(),
            label = document.querySelector(`.direction-ghost[data-sign="${sign}"] .direction-ghost-label`).getBoundingClientRect();
          return {
            candidate,
            expected,
            actual: {
              x: dot.left + dot.width / 2 - wrap.left,
              y: dot.top + dot.height / 2 - wrap.top,
            },
            labelInside:
              label.left >= wrap.left &&
              label.top >= wrap.top &&
              label.right <= wrap.right &&
              label.bottom <= wrap.bottom,
          };
        }, sign);
        close(evidence.actual.x, evidence.expected.x, 1, `${model} sign ${sign} ghost x`);
        close(evidence.actual.y, evidence.expected.y, 1, `${model} sign ${sign} ghost y`);
        assert(evidence.labelInside, `${model} sign ${sign} label stays inside canvas`);
        await waitForInteraction(page);
        const box = await ghost.boundingBox();
        assert(box, `${model} sign ${sign} ghost has a stable box`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForFunction(() => state.objects.length === 4);
        const committed = await page.evaluate(() => resolve(state.objects.at(-1).id).point);
        close(committed.x, evidence.candidate.x, 1e-9, `${model} sign ${sign} committed x`);
        close(committed.y, evidence.candidate.y, 1e-9, `${model} sign ${sign} committed y`);
      }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
