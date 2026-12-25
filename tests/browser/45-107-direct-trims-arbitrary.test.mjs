import { C, H, ISO, P, assert, close, fs, geo, path, settleView, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';

test('Round 107 direct trims use arbitrary curve points, retain styles and undo atomically', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const clickModel = async (z) => {
    const at = await page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(at.x, at.y);
  };
  const reset = async (withDependent = false) =>
    page.evaluate((withDependent) => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      fr.state.view.motion = null;
      history = [];
      future = [];
      steps = [];
      fr.state.view.model = 'disk';
      trimSession = null;
      selected = new Set();
      closeContextMenu();
      renderCache.clear();
      fitView();
      const a = fr.constructPoint(H.C(-0.5, 0)),
        b = fr.constructPoint(H.C(0.5, 0)),
        geo = fr.newObject('geodesic', {
          parents: [a.id, b.id],
          style: 'accent',
          override: { width: 1.6 },
        });
      selected = new Set([geo.id]);
      if (withDependent) fr.newObject('hypercycle', { parents: [geo.id], distance: H.Num(0.3) });
      fr.commit();
      fr.render();
      return { geo: geo.id };
    }, withDependent);
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    let ids = await reset(true);
    await page.evaluate((id) => beginTrim(id, true, []), ids.geo);
    await settleView(page);
    await clickModel([0.1, 0]);
    await clickModel([-0.15, 0]);
    let result = await page.evaluate(() => ({
      original: objectById('o3'),
      trimmed: state.objects
        .filter((o) => o.type === 'ray')
        .map((o) => ({
          id: o.id,
          points: o.parents.map((id) => resolve(id).point),
          width: o.override.width,
          style: o.style,
        })),
      history: history.length,
    }));
    assert(
      result.original && !result.original.visible,
      'dependent geodesic is hidden, not deleted'
    );
    assert(
      result.trimmed.length === 1 &&
        result.trimmed[0].width === 1.6 &&
        result.trimmed[0].style === 'accent'
    );
    assert(
      Math.abs(result.trimmed[0].points[0].x - 0.1) < 1e-3 &&
        Math.abs(result.trimmed[0].points[1].x + 0.15) < 1e-3
    );
    const historyBeforeUndo = result.history;
    await page.evaluate(() => HyperFig.undo());
    assert(result.history === historyBeforeUndo, 'the trim supplies its undo step');
    assert(
      await page.evaluate(
        () => objectById('o3')?.visible && !state.objects.some((o) => o.type === 'ray')
      ),
      'one undo restores the geodesic and removes the trimped points and ray'
    );

    await reset();
    await page.evaluate(() => {
      openContextMenu(400, 400, ['o3']);
    });
    await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Trim to segment…' }).click();
    await settleView(page);
    await clickModel([-0.25, 0]);
    await clickModel([0.05, 0]);
    assert(
      await page.evaluate(() => {
        const s = state.objects.find((o) => o.type === 'segment');
        return (
          s &&
          Math.abs(resolve(s.parents[0]).point.x + 0.25) < 1e-3 &&
          Math.abs(resolve(s.parents[1]).point.x - 0.05) < 1e-3
        );
      }),
      'menu trim to segment projects clicks onto the geodesic'
    );

    await reset();
    await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      const a = fr.constructPoint(H.C(-0.5, 0)),
        m = fr.constructPoint(H.C(0.1, 0)),
        f = fr.constructPoint(H.C(1, 0), true);
      fr.newObject('geodesic', { parents: [a.id, f.id], style: 'accent' });
      fr.selected = new Set();
      renderCache.clear();
      fitView();
      fr.render();
      beginTrim(state.objects.find((o) => o.type === 'geodesic').id, false, [m.id, f.id]);
      return a.id && m.id;
    });
    assert(
      await page.evaluate(() => {
        const s = state.objects.find((o) => o.type === 'segment');
        return s && s.parents.some((id) => Math.abs(H.abs(resolve(id).point) - 1) < 1e-3);
      }),
      'ideal endpoints can terminate a trimmed geodesic'
    );

    await reset();
    const beforeCancel = await page.evaluate(() => ({
      count: state.objects.length,
      history: history.length,
    }));
    await page.evaluate(() => beginTrim('o3'));
    await clickModel([-0.1, 0]);
    await page.keyboard.press('Escape');
    assert(
      await page.evaluate(
        (before) => state.objects.length === before.count && history.length === before.history,
        beforeCancel
      ),
      'Escape leaves no trim operation'
    );

    await reset();
    await page.evaluate(() => {
      const f = HyperFig.constructPoint(H.C(0.1, 0));
      selected = new Set(['o3', f.id]);
      openContextMenu(400, 400, ['o3', f.id]);
    });
    await page.locator('#contextMenu .ctx-item').filter({ hasText: /^Trim/ }).click();
    if (await page.locator('.ctx-submenu [data-ctx="trim-0"]').count())
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
    const stillTrimming = await page.evaluate(() => !!trimSession);
    if (stillTrimming) await clickModel([0, 0]);
    const shortcut = await page.evaluate((pending) => {
      const segment = state.objects.find((o) => o.type === 'segment');
      return {
        pending,
        points: segment ? segment.parents.map((id) => resolve(id).point.x) : [],
      };
    }, stillTrimming);
    assert(
      shortcut.points.length === 2 &&
        shortcut.points.some((x) => Math.abs(x - 0.1) < 1e-3) &&
        shortcut.points.some((x) => Math.abs(x - (shortcut.pending ? 0 : -0.5)) < 5e-3),
      'selected-point trim: ' + JSON.stringify(shortcut)
    );
    fs.mkdirSync(testFile('round107'), { recursive: true });
    await page.screenshot({
      path: testFile('round107', 'trim-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 trim accepts existing points in either order, including polygon vertices', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const clickModel = async (z) => {
    const at = await page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(at.x, at.y);
  };
  try {
    for (const mode of ['segment', 'ray'])
      for (const variant of ['existing-first', 'curve-first', 'both-existing', 'polygon']) {
        const ids = await page.evaluate((withPolygon) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.view.model = 'disk';
          fr.state.view.motion = null;
          history = [];
          future = [];
          steps = [];
          trimSession = null;
          selected = new Set();
          closeContextMenu();
          renderCache.clear();
          const a = fr.constructPoint(H.C(-0.5, 0.1)),
            b = fr.constructPoint(H.C(0.5, -0.1)),
            c = fr.constructPoint(H.C(0, 0.5)),
            middle = fr.constructPoint(H.C(0, 0)),
            geo = fr.newObject('geodesic', { parents: [a.id, b.id] });
          if (withPolygon) fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
          selected = new Set([geo.id]);
          fr.commit();
          fitView();
          fr.render();
          return { a: a.id, b: b.id, middle: middle.id, geo: geo.id };
        }, variant === 'polygon');
        const baseline = await page.evaluate(() => ({
          objects: JSON.stringify(state.objects),
          history: history.length,
        }));
        await page.evaluate((id) => openContextMenu(400, 400, [id]), ids.geo);
        await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: `Trim to ${mode}…` })
          .click();
        const expected =
          variant === 'polygon'
            ? [{ id: ids.a }, { id: ids.b }]
            : variant === 'both-existing'
              ? [{ id: ids.a }, { id: ids.middle }]
              : variant === 'existing-first'
                ? [{ id: ids.b }, { point: [0.25, -0.05] }]
                : [{ point: [0.25, -0.05] }, { id: ids.middle }];
        for (let i = 0; i < 2; i++) {
          const item = expected[i],
            z = item.id
              ? await page.evaluate((id) => {
                  const p = resolve(id).point;
                  return [p.x, p.y];
                }, item.id)
              : item.point;
          await clickModel(z);
          if (i === 0)
            assert(
              await page.evaluate(
                (expectedRay) =>
                  trimSession && trimSession.points.length === 1 && trimSession.ray === expectedRay,
                mode === 'ray'
              ),
              `${mode}/${variant}: the first click changes the endpoint, not the operation`
            );
        }
        const result = await page.evaluate(
          ({ type, expected }) => {
            const trimmed = state.objects.find((o) => o.type === type);
            return {
              trimmed: trimmed
                ? {
                    parents: trimmed.parents,
                    points: trimmed.parents.map((id) => resolve(id).point),
                  }
                : null,
              pending: !!trimSession,
              history: history.length,
              polygonIntact:
                !state.objects.some((o) => o.type === 'polygon') ||
                state.objects.filter((o) => o.type === 'polygon').every((o) => o.visible),
            };
          },
          { type: mode, expected }
        );
        assert(result.trimmed && !result.pending, `${mode}/${variant}: trim completes`);
        assert(
          result.trimmed.parents.length === 2 &&
            result.trimmed.points.every((p, i) =>
              expected[i].id
                ? result.trimmed.parents[i] === expected[i].id
                : Math.hypot(p.x - expected[i].point[0], p.y - expected[i].point[1]) < 0.005
            ),
          `${mode}/${variant}: existing IDs and projected points are preserved in click order`
        );
        assert(result.polygonIntact, `${mode}/${variant}: a shared polygon remains visible`);
        assert(
          result.history === baseline.history + 1,
          `${mode}/${variant}: the two-end trim commits exactly once`
        );
        await page.locator('#undoBtn').click();
        assert(
          await page.evaluate(
            (before) =>
              JSON.stringify(state.objects) === before.objects && history.length === before.history,
            baseline
          ),
          `${mode}/${variant}: one undo restores the complete original scene`
        );
      }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 repeated and bulk polygon interior angles work with one-step undo', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const clickVertex = async (index) => {
    const point = await page.evaluate((index) => {
      const polygon = HyperFig.state.objects.find((o) => o.type === 'polygon'),
        p = toScreen(resolve(polygon.parents[index]).point),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, index);
    await page.mouse.click(point.x, point.y);
    await waitForInteraction(page);
  };
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
      const fr = HyperFig,
        A = fr.constructPoint(H.C(-0.4, 0.2)),
        B = fr.constructPoint(H.C(0.4, -0.1)),
        P = fr.constructPoint(H.C(0.1, 0.4));
      fr.newObject('polygon', { parents: [A.id, B.id, P.id] });
      fr.commit();
      fr.render();
    });
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    await page
      .evaluate(() => {
        const p = HyperFig.state.objects.find((o) => o.type === 'polygon');
        const q = toScreen(centroid(resolve(p.id).points));
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      })
      .then((p) => page.mouse.click(p.x, p.y));
    await clickVertex(0);
    await clickVertex(1);
    const distinct = await page.evaluate(() => {
      const angles = state.objects.filter(
        (o) => o.type === 'measure' && measureData(o).kind === 'angle'
      );
      return {
        same:
          angles.length === 2 &&
          JSON.stringify(angles[0].parents) !== JSON.stringify(angles[1].parents),
        parents: angles.map((o) => o.parents),
      };
    });
    assert(
      distinct.same,
      'successive polygon vertices retain distinct measurement parents: ' +
        JSON.stringify(distinct.parents)
    );
    const previousAnglesCount = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'measure').length
    );
    await page.evaluate(() => {
      selected = new Set(['o4']);
      openContextMenu(400, 400, ['o4']);
    });
    await page
      .locator('#contextMenu .ctx-item')
      .filter({ hasText: 'Show all interior angles' })
      .click();
    assert(
      await page.evaluate(() => {
        const angles = state.objects.filter(
          (o) => o.type === 'measure' && measureData(o).kind === 'angle'
        );
        return angles.length === 5 && angles.every((o) => o.show);
      }),
      'bulk command adds one shown measurement at every vertex'
    );
    await page.screenshot({
      path: testFile('round107', 'polygon-angles-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    await page.evaluate(() => HyperFig.undo());
    assert(
      await page.evaluate(
        (count) => state.objects.filter((o) => o.type === 'measure').length === count,
        previousAnglesCount
      ),
      'one undo removes every angle from the bulk command'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 compact strips, SVG margin precision and list-icon accessibility', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    for (const model of ['disk', 'klein']) {
      await page.evaluate((model) => setModel(model), model);
      await page.click('[data-tool="fundamental"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      const height = await page.evaluate(
        () => document.getElementById('toolStrip').getBoundingClientRect().height
      );
      assert(height < 145, `${model} Group option strip is compact: ${height}`);
    }
    await page.click('[data-tool="generalizedTriangle"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.locator('#gtQ0').fill('acosh(2)+pi/7');
    const compact = await page.evaluate(() => ({
      height: document.getElementById('toolStrip').getBoundingClientRect().height,
      fields: [...document.querySelectorAll('#gtFields input')].map((e) => ({
        id: e.id,
        width: e.getBoundingClientRect().width,
        visible: e.clientWidth >= e.scrollWidth || e.id !== 'gtQ0',
      })),
      modes: [...document.querySelectorAll('#gtFields .gt-mode-toggle')].length,
    }));
    assert(compact.height <= 180, 'strip is at most approximately 170px: ' + compact.height);
    assert(
      compact.fields.every((f) => f.width > 140 && f.visible),
      'exact expression and two-row inputs are visible: ' + JSON.stringify(compact)
    );
    assert(compact.modes === 3, 'per-vertex mode choices stay linked to the three quantities');
    await page.screenshot({
      path: testFile('round107', 'group-triangle-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(
      await page
        .locator('#gtQ0')
        .evaluate((e) => e.clientWidth >= e.scrollWidth && e.getBoundingClientRect().width > 140),
      'exact expression also fits at 1440'
    );
    await page.click('[data-tab="settings"]');
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
      const d = HyperFig.newObject('fundamental', {
        parents: [],
        preset: 'bolza',
        kind: 'surface',
        layers: 1,
      });
      HyperFig.newObject('wrappedGeodesic', {
        parents: ['o5', d.id],
        word: 'a b A B',
        pieces: [],
        length: 0,
      });
      HyperFig.selected = new Set([d.id, HyperFig.state.objects.at(-1).id]);
      showTab('group');
    });
    const overflow = await page.evaluate(() => {
      const panel = document.getElementById('panel-group');
      return [...panel.querySelectorAll('input,select')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.id);
    });
    assert(
      !overflow.length,
      'Group fields fit at narrow inspector width: ' + JSON.stringify(overflow)
    );
    await page.click('[data-tool="tiling"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    assert(
      await page
        .locator('#tilingTessellationMode')
        .evaluate((e) => getComputedStyle(e).fontSize === '12px'),
      'tiling switch has 12px text'
    );
    assert(
      await page.evaluate(
        () => appSettings.export.svgMarginPx !== 7.56 && appSettings.export.svgMarginPx > 7.559
      )
    );
    assert(
      (await page.locator('#prefSvgMargin').inputValue()) === '7.56',
      'displayed SVG margin is rounded only for editing'
    );
    await page.waitForTimeout(150);
    await page.locator('#prefSvgMargin').focus();
    await page.locator('#prefSvgMargin').evaluate((input) => {
      input.value = '3.25';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // The exact value must survive the ordinary change event alone.
    assert(
      await page.evaluate(() => appSettings.export.svgMarginPx === 3.25),
      'typed SVG margin is stored exactly'
    );
    await page.evaluate(() => {
      HyperFig.constructPoint(H.C(0.1, 0.1));
      HyperFig.state.layers.push({ name: 'Layer 2', visible: true, locked: false });
      renderLayers();
    });
    const layerNames = await page
      .locator('#layers button.iconbtn')
      .evaluateAll((bs) =>
        bs.map((b) => [b.title, b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])
      );
    assert(layerNames.some((x) => x[0] === 'Hide Layer 2' && x[1] === x[0] && x[2] === 'true'));
    assert(layerNames.some((x) => x[0] === 'Lock Layer 2' && x[1] === x[0] && x[2] === 'false'));
    const objectButtons = await page.locator('#objectList [data-icon-action]').evaluateAll((bs) =>
      bs.map((b) => ({
        action: b.dataset.iconAction,
        title: b.title,
        pressed: b.getAttribute('aria-pressed'),
      }))
    );
    assert(
      objectButtons.some(
        (b) => b.action === 'visibility' && b.title === 'Hide A' && b.pressed === 'true'
      )
    );
    assert(
      objectButtons.some(
        (b) => b.action === 'lock' && b.title === 'Lock A' && b.pressed === 'false'
      )
    );
    await page.click('[data-tab="layers"]');
    await page.locator('#layers button[aria-label="Hide Layer 2"]').click();
    assert(
      (await page
        .locator('#layers button[aria-label="Show Layer 2"]')
        .getAttribute('aria-pressed')) === 'false'
    );
    await page.locator('#layers button[aria-label="Lock Layer 2"]').click();
    assert(
      (await page
        .locator('#layers button[aria-label="Unlock Layer 2"]')
        .getAttribute('aria-pressed')) === 'true'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 band/half-plane boundaries, wheel direction and move-plane fidelity', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const absolute = async (z) =>
    page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y, model: fromScreen(p) };
    }, z);
  const dragAndCheck = async (dx, dy, shift = false) => {
    const start = await absolute([0.24, 0.08]);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
    const end = await absolute([0.24, 0.08]);
    if (shift) await page.keyboard.up('Shift');
    await page.mouse.up();
    assert(
      Math.hypot(end.x - (start.x + dx), end.y - (start.y + dy)) <= 1.5,
      'grabbed point stays within 1.5px: ' + JSON.stringify({ start, end, dx, dy })
    );
    assert(
      Math.abs(end.model.x - start.model.x) < 1e-9 && Math.abs(end.model.y - start.model.y) < 1e-9,
      'grabbed model point is preserved'
    );
  };
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    const boundary = await page.evaluate(() => {
      const motion = ISO.compose(
        ISO.rotation(H.C(), 0.2),
        ISO.translation(H.geodesicFromPoints(H.C(), H.C(0.3, 0)), 0.35)
      );
      HyperFig.state.view.motion = motion;
      HyperFig.state.view.model = 'band';
      HyperFig.render();
      return [...document.querySelectorAll('[data-boundary]')].map((e) =>
        Number(e.getAttribute('y1'))
      );
    });
    const expected = await page.evaluate(() =>
      [-Math.PI / 2, Math.PI / 2].map((y) => screenFromModel(H.C(0, y)).y)
    );
    assert(
      boundary.length === 2 && expected.every((y, i) => Math.abs(boundary[i] - y) < 1e-8),
      'band bounds stay on their chart lines under rotation and translation: ' +
        JSON.stringify({ boundary, expected })
    );
    await page.evaluate(() => {
      HyperFig.state.view.model = 'halfplane';
      HyperFig.render();
    });
    const axis = await page.locator('[data-boundary="1"]').getAttribute('y1');
    close(
      Number(axis),
      await page.evaluate(() => screenFromModel(H.C(0, 0)).y),
      1e-8,
      'half-plane real axis'
    );
    await page.evaluate(() => {
      HyperFig.state.view.motion = null;
      HyperFig.state.view.model = 'disk';
      fitView();
      HyperFig.render();
    });
    const before = await page.evaluate(() => toScreen(H.C()).x);
    await page.evaluate(() =>
      document.getElementById('canvas').dispatchEvent(
        new WheelEvent('wheel', {
          deltaX: 40,
          clientX: 430,
          clientY: 350,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    close(
      await page.evaluate(() => toScreen(H.C()).x),
      before - 40,
      1e-8,
      'positive horizontal wheel delta'
    );
    const beforeY = await page.evaluate(() => toScreen(H.C()).y);
    await page.evaluate(() =>
      document.getElementById('canvas').dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: 40,
          clientX: 430,
          clientY: 350,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    close(
      await page.evaluate(() => toScreen(H.C()).y),
      beforeY - 40,
      1e-8,
      'positive vertical wheel delta'
    );
    await page.click('#movePlaneBtn');
    await dragAndCheck(110, -65);
    await dragAndCheck(-85, 52);
    await dragAndCheck(85, 80, true);
    await page.evaluate(() => {
      HyperFig.state.view.model = 'band';
      fitView();
      HyperFig.render();
    });
    await dragAndCheck(-120, 30);
    await dragAndCheck(75, -55);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 right-click places the last free-polygon vertex and closes', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const screen = async (z) =>
    page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        p = toScreen(H.C(...z));
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
  const clickModel = async (z, button = 'left') => {
    const q = await screen(z);
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  };
  const reset = async ({ existing = null, regular = false } = {}) => {
    await page.evaluate(
      ({ existing, regular }) => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        history = [];
        future = [];
        steps = [];
        selected = new Set();
        polyCursor = null;
        regularPolygonSession = null;
        closeContextMenu();
        renderCache.clear();
        setMovePlane(false);
        setPolygonMode(regular ? 'regular' : 'vertices');
        setTool('polygon');
        fitView();
        const point = existing ? fr.constructPoint(H.C(...existing)) : null;
        fr.render();
        return point?.id || null;
      },
      { existing, regular }
    );
    await waitForInteraction(page);
  };
  const triangle = [
    [-0.45, -0.25],
    [0.2, -0.3],
    [0.3, 0.25],
  ];
  const last = [-0.25, 0.05];
  const polygon = () =>
    page.evaluate(() => {
      const p = state.objects.find((o) => o.type === 'polygon');
      return p
        ? {
            parents: p.parents,
            points: p.parents.map((id) => ({
              id,
              point: resolve(id).point,
              ideal: !!objectById(id).ideal,
              abs: H.abs(resolve(id).point),
            })),
          }
        : null;
    });
  try {
    await reset();
    for (const z of triangle) await clickModel(z);
    const beforeCloseHistory = await page.evaluate(() => history.length);
    await clickModel(last, 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    let result = await polygon();
    assert(result.parents.length === 4, 'right-click creates a four-vertex polygon');
    const pixelError =
      Math.hypot(result.points.at(-1).point.x - last[0], result.points.at(-1).point.y - last[1]) *
      (await page.evaluate(() => state.view.scale));
    assert(
      pixelError <= Math.SQRT2,
      'the last vertex matches the right-click at screen-pixel precision: ' +
        JSON.stringify({ pixelError, result })
    );
    assert(
      await page.evaluate(
        () => !document.getElementById('contextMenu') && tool === 'polygon' && steps.length === 0
      ),
      'no menu opens and the tool is ready for a new polygon'
    );
    assert(
      (await page.evaluate(() => history.length)) === beforeCloseHistory + 2,
      'placing the last point and closing make two undo entries, as left-click plus Enter does'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => !state.objects.some((o) => o.type === 'polygon'));
    assert(
      (await page.evaluate(() => state.objects.length)) === 4,
      'one undo removes only the polygon and retains the final point, just like left-click plus Enter'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(
      (before) =>
        state.objects.length === 3 &&
        state.objects.every((o) => o.type === 'point') &&
        history.length === before,
      beforeCloseHistory
    );
    assert(true, 'the second undo removes the final point and retains the first three');

    const existingId = await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      steps = [];
      const p = fr.constructPoint(H.C(0.4, -0.25));
      fitView();
      fr.render();
      return p.id;
    });
    await waitForInteraction(page);
    for (const z of triangle) await clickModel(z);
    await clickModel([0.4, -0.25], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(result.parents.at(-1) === existingId, 'right-click reuses an existing point');
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'point').length)) === 4,
      'reusing the point creates no duplicate'
    );

    await reset();
    for (const z of triangle) await clickModel(z);
    const first = await screen(triangle[0]);
    await page.mouse.click(first.x + 4, first.y + 2, { button: 'right' });
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(result.parents.length === 3, 'near the first vertex only closes: no duplicate');

    await reset();
    for (const z of triangle) await clickModel(z);
    await clickModel([0, 1], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(
      result.parents.length === 4 &&
        result.points.at(-1).ideal &&
        Math.abs(result.points.at(-1).abs - 1) < 1e-7,
      'a right-click on the boundary creates an ideal last vertex: ' + JSON.stringify(result)
    );

    await reset();
    await clickModel(triangle[0]);
    await clickModel(triangle[1], 'right');
    await page.waitForFunction(
      () =>
        steps.length === 2 &&
        !state.objects.some((o) => o.type === 'polygon') &&
        document
          .getElementById('toolInstruction')
          .textContent.includes('A polygon needs at least three vertices')
    );
    assert(
      !(await page.locator('#contextMenu').count()),
      'insufficient right-click closes neither polygon nor progress, and opens no menu'
    );
    await clickModel(triangle[2]);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    assert(
      (await polygon()).parents.length === 3,
      'the in-progress two points survive until Enter'
    );

    await reset({ existing: [0.1, -0.25] });
    await clickModel([0.1, -0.25], 'right');
    await page.waitForSelector('#contextMenu');
    assert(
      (await page.evaluate(() => steps.length)) === 0,
      'right-click before any vertex opens the menu'
    );

    await reset({ regular: true });
    await clickModel([0, 0]);
    await clickModel([-0.3, 0.2], 'right');
    await page.waitForFunction(
      () =>
        regularPolygonSession &&
        steps.length === 1 &&
        document.querySelector('#contextMenu [data-ctx="insert-figure"]')
    );
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'polygon').length)) === 0,
      'regular-polygon right-click keeps its prior behaviour: no last vertex and no closure'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
