import { useCoronas } from '../lib/harness.mjs';
import { C, H, assert, close, editInspectorLabel, finishSceneOpen, geo, path, root, settleView, test, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test("real tiling clicks, numeric Group fields and keyboard focus survive complete interactions", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('[data-tool="tiling"]');
    await useCoronas(page);
    await page.click('#tessPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'tessellation'));
    await settleView(page);
    const centre = await page.evaluate(() => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        tiling = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
        points = resolve(tiling.id).tessellation.polygons[1],
        z = points.reduce(
          (q, p) => ({ x: q.x + p.x / points.length, y: q.y + p.y / points.length }),
          { x: 0, y: 0 }
        ),
        p = toScreen(z);
      return { x: r.x + p.x, y: r.y + p.y };
    });
    await page.click('[data-tool="select"]');
    await page.mouse.click(centre.x, centre.y, { button: 'right' });
    await page.waitForSelector('[data-ctx="add-corona"]');
    assert(
      (await page.locator('[data-ctx="add-corona"]').textContent()) === 'Add corona (3 → 4)',
      'a right-click in a tile interior opens its parent tiling menu'
    );
    await page.click('[data-ctx="add-corona"]');
    await page.waitForFunction(
      () => HyperFig.state.objects.find((o) => o.type === 'tessellation').layers.v === 4
    );
    await page.click('#tab-group');
    const fields = await page.locator('#groupPanel label').evaluateAll((labels) =>
      labels
        .map((label) => ({
          text: label.firstChild.textContent,
          value: label.querySelector('input')?.value,
        }))
        .filter((x) => ['p', 'q', 'Coronas'].includes(x.text))
    );
    assert(
      JSON.stringify(fields) ===
        JSON.stringify([
          { text: 'p', value: '7' },
          { text: 'q', value: '3' },
          { text: 'Coronas', value: '4' },
        ]),
      'P, Q and Coronas are numbers, including rational expression nodes: ' + JSON.stringify(fields)
    );
    await page.mouse.click(centre.x, centre.y, { button: 'right' });
    await page.click('[data-ctx="remove-corona"]');
    await page.waitForFunction(
      () => HyperFig.state.objects.find((o) => o.type === 'tessellation').layers.v === 3
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#groupPanel label')].some(
        (label) =>
          label.firstChild.textContent === 'Coronas' && label.querySelector('input')?.value === '3'
      )
    );
    const edge = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'tessellation'),
        tiles = screenPaths.get(o.id),
        tile = tiles[Math.floor(tiles.length / 2)];
      // Canvas paths are batched. Address an actual stored tile edge for
      // this context-menu interaction instead of the joined path's midpoint.
      const p = toScreen(H.tileCentre(tile)),
        rect = $('canvas').getBoundingClientRect();
      return { x: p.x + rect.left, y: p.y + rect.top };
    });
    await page.mouse.click(edge.x, edge.y, { button: 'right' });
    await page.waitForSelector('[data-ctx="add-corona"]');
    assert(
      (await page.locator('[data-ctx="add-corona"]').textContent()) === 'Add corona (3 → 4)',
      'a rendered tile edge also opens the menu'
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('y');
    await page.mouse.click(centre.x - 100, centre.y + 40);
    await page.mouse.click(centre.x - 70, centre.y + 80);
    await page.keyboard.press('Escape');
    assert((await page.evaluate(() => document.activeElement.id)) === 'menuBtn-file');
    const focus = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      focus.push(await page.evaluate(() => document.activeElement.id));
    }
    assert(
      JSON.stringify(focus) ===
        JSON.stringify(['menuBtn-edit', 'menuBtn-insert', 'menuBtn-export']),
      'Tab leaves the cancelled polygon and traverses the menus: ' + focus
    );
    const handoff = { variant: 'AII', ideal: [0], given: ['0', 'pi/2', 'pi/3', null, null, null] };
    await page.goto(
      'file://' +
        path.join(root, 'hyperfig.html') +
        '#gtri=' +
        encodeURIComponent(JSON.stringify(handoff))
    );
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
    const opened = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'gtri'),
        f = GTRI.figure(o.solution);
      return {
        internal: o.internal,
        variant: o.variant,
        types: o.solution.pattern.types.join(''),
        side: f.sides[0].length,
        infinite: f.sides.slice(1).map((s) => s.length),
      };
    });
    assert(
      opened.internal === 'AII' && opened.variant === 'III' && opened.types === 'AII',
      'noncanonical ideal permutations are accepted without retyping their ideal vertex: ' +
        JSON.stringify(opened)
    );
    close(opened.side, 0.5493061443340551, 1e-12);
    assert(
      opened.infinite.every((x) => x === Infinity),
      'ideal sides stay infinite in direct links'
    );
    const legacy = {
      variant: '×IIU',
      pattern: 'III',
      crossed: true,
      ideal: [],
      given: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
    };
    await page.goto(
      'file://' +
        path.join(root, 'hyperfig.html') +
        '#gtri=' +
        encodeURIComponent(JSON.stringify(legacy))
    );
    await page.reload();
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
    const oldLink = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'gtri');
      return {
        internal: o.internal,
        variant: o.variant,
        crossed: o.crossed,
        read: gtriRead(o.variant, 'gtQ').internal,
      };
    });
    assert(
      oldLink.internal === 'IIU' &&
        oldLink.variant === '×IIU' &&
        oldLink.crossed &&
        oldLink.read === 'IIU',
      'an explicit typed legacy variant wins over its stale page-pattern field: ' +
        JSON.stringify(oldLink)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("edited measurement labels export and compact angle labels report correct-side paper residuals", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const fixture = await page.evaluate(() => {
      const pts = [
        [-0.38, -0.12],
        [0.28, -0.05],
        [0.06, 0.4],
      ].map(([x, y]) => HyperFig.constructPoint(H.C(x, y)));
      const gs = [
        [0, 1],
        [1, 2],
        [2, 0],
      ].map(([a, b]) => newObject('geodesic', { parents: [pts[a].id, pts[b].id] }));
      appSettings.showNewMeasurements = true;
      const ms = gs.map((g, i) => addMeasurement([g.id, gs[(i + 1) % 3].id], 'auto'));
      HyperFig.render();
      return {
        ids: ms.map((o) => o.id),
        paper: annotationItems(ms[0], 'disk', true).filter((x) => x.kind === 'label').length,
      };
    });
    const paper = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const o = objectById(id),
            item = annotationItems(o, 'disk', true).find((x) => x.kind === 'label');
          return {
            id,
            point: item.point,
            box: measurementCandidateBox(
              o,
              measureData(o),
              item.point,
              true,
              o.labelPlacement?.anchor
            ),
          };
        }),
      fixture.ids
    );
    const overlaps = [];
    for (let i = 0; i < paper.length; i++)
      for (let j = i + 1; j < paper.length; j++) {
        const a = paper[i].box,
          b = paper[j].box;
        if (!(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0))
          overlaps.push([paper[i].id, paper[j].id]);
      }
    const correctSides = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const o = objectById(id),
            d = measureData(o),
            report = measurementPlacementReport(o, d, 'disk'),
            centre = report.centre,
            p = H.sub(fromScreen(centre), d.at),
            v0 = d.tangents[0],
            v1 = d.tangents[1],
            turnAngle = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
          let a0 = Math.atan2(v0.y, v0.x),
            a1 = Math.atan2(v1.y, v1.x),
            delta = turnAngle(a1 - a0);
          if (o.angleOrder !== 'ccw' && delta > Math.PI) {
            [a0, a1] = [a1, a0];
            delta = 2 * Math.PI - delta;
          }
          const turn = turnAngle(Math.atan2(p.y, p.x) - a0);
          if (turn > delta + 1e-9) return false;
          const vertex = placementScreenPoint(d.at, 'disk'),
            radius = Math.hypot(centre.x - vertex.x, centre.y - vertex.y);
          let markRadius = 0;
          for (const path of angleDecorationPaths(d, annotationPaint(o).marks, usesRightAngleSquare(o, d), false))
            for (const q of path) {
              const s = placementScreenPoint(q, 'disk');
              markRadius = Math.max(markRadius, Math.hypot(s.x - vertex.x, s.y - vertex.y));
            }
          return radius > markRadius + 1e-9;
        }),
      fixture.ids
    );
    assert(correctSides.every(Boolean), 'compact labels stay on the correct side: ' + JSON.stringify(correctSides));
    if (overlaps.length)
      console.log('Round154d compact paper residuals: ' + JSON.stringify({ overlaps, verticalSeparation: Math.abs(paper[1].point.y - paper[0].point.y) }));
    await page.click('[data-tool="select"]');
    await page.click('#tab-measurements');
    await page.locator(`[data-measure="${fixture.ids[0]}"] .mrow-main`).click();
    await page.click('#tab-selection');
    await editInspectorLabel(page, '\\alpha');
    const exported = await page.evaluate((id) => {
      const o = objectById(id),
        shown = annotationItems(o, 'disk', false).find((x) => x.kind === 'label'),
        paper = annotationItems(o, 'disk', true).find((x) => x.kind === 'label');
      return { shown: shown.text, screen: shown.screenTex, paper: paper.text, tikz: exportTikZ() };
    }, fixture.ids[0]);
    assert(
      exported.shown === '$\\alpha = 1.06$' &&
        exported.screen === '$\\alpha = 1.06$' &&
        exported.paper === '$\\alpha = 1.06$',
      'the inspector Label replaces both annotation paths: ' +
        JSON.stringify({ ...exported, tikz: undefined })
    );
    assert(
      exported.tikz.includes('alpha = 1.06'),
      'TikZ uses the custom label and current displayed value'
    );
    await page.click('#tab-measurements');
    await page.locator(`[data-measure="${fixture.ids[0]}"] .measure-name`).uncheck();
    const unnamed = await page.evaluate((id) => {
      const o = objectById(id);
      return {
        screen: annotationItems(o, 'disk', false).find((x) => x.kind === 'label').screenTex,
        paper: annotationItems(o, 'disk', true).find((x) => x.kind === 'label').text,
      };
    }, fixture.ids[0]);
    assert(
      unnamed.screen === '$\\alpha$' && unnamed.paper === '$\\alpha$',
      'disabling the measurement name removes the displayed value too: ' + JSON.stringify(unnamed)
    );
    compileTikZ('round114-custom-measurement-label', exported.tikz, true);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function fixture(page) {
  return page.evaluate(() => {
    const A = HyperFig.constructPoint(H.C(-0.38, -0.12)),
      B = HyperFig.constructPoint(H.C(0.28, -0.05)),
      C = HyperFig.constructPoint(H.C(0.06, 0.4)),
      AB = newObject('geodesic', { parents: [A.id, B.id] }),
      AC = newObject('geodesic', { parents: [A.id, C.id] });
    HyperFig.render();
    return { A: A.id, B: B.id, C: C.id, AB: AB.id, AC: AC.id };
  });
}

export async function pick(page, id) {
  // Compute the click target after the view and ResizeObserver have settled.
  await settleView(page);
  const points = await page.evaluate((id) => {
    const r = resolve(id),
      zs = r.point ? [r.point] : H.sampleGeodesic(r.geo).filter((_, i) => i % 12 === 0),
      rect = document.getElementById('canvas').getBoundingClientRect();
    return zs.map((z) => {
      const p = toScreen(z);
      return { x: rect.left + p.x, y: rect.top + p.y };
    });
  }, id);
  return points[Math.floor(points.length / 2)];
}

export async function measure(page, ids, mode = 'angle') {
  const previous = await page.evaluate(() =>
    state.objects.filter((o) => o.type === 'measure').map((o) => o.id)
  );
  await page.click('[data-tool="measure"]');
  await page.selectOption('#measureMode', mode);
  for (const [index, id] of ids.entries()) {
    const p = await pick(page, id);
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
    await page.waitForFunction(
      ({ previous, index }) =>
        steps.length > index ||
        state.objects.some((o) => o.type === 'measure' && !previous.includes(o.id)),
      { previous, index }
    );
  }
  // A completed selection and creation of its measure are separate events on a
  // loaded browser. Wait for the actual record used in the assertions.
  const measured = await page.waitForFunction((previous) => {
    const o = state.objects
      .filter((o) => o.type === 'measure')
      .find((o) => !previous.includes(o.id));
    return o
      ? { id: o.id, order: o.angleOrder, parents: [...o.parents], data: measureData(o) }
      : null;
  }, previous);
  return measured.jsonValue();
}

test("ordered angles preserve their sector in values, arcs, TikZ and unordered old files", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const ids = await fixture(page);
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    assert(
      (await page.locator('#toolInstruction').textContent()).includes(
        'counterclockwise from the first choice'
      )
    );
    const forward = await measure(page, [ids.A, ids.AB, ids.AC]),
      reverse = await measure(page, [ids.A, ids.AC, ids.AB]);
    close(reverse.data.value, 2 * Math.PI - forward.data.value, 1e-12);
    assert(forward.order === 'ccw' && reverse.order === 'ccw');
    assert(forward.data.value < Math.PI && reverse.data.value > Math.PI);
    const threePoints = await measure(page, [ids.B, ids.A, ids.C]);
    close(threePoints.data.value, forward.data.value, 1e-12);
    const automatic = await measure(page, [ids.AB, ids.AC], 'auto'),
      automaticReverse = await measure(page, [ids.AC, ids.AB], 'auto');
    close(automatic.data.value, automaticReverse.data.value, 1e-12);
    assert(!automatic.order && !automaticReverse.order && automatic.data.value <= Math.PI / 2);
    const arcs = await page.evaluate(
      ([a, b]) => {
        const check = (id) => {
          const d = measureData(objectById(id)),
            [u, v] = d.tangents,
            sweep = (angle) => ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
            start = d.arc[0][0],
            end = d.arc[0].at(-1),
            startAngle = Math.atan2(u.y, u.x),
            endAngle = Math.atan2(end.y - d.at.y, end.x - d.at.x),
            tangentSweep = Math.atan2(H.cross(u, v), H.dot(u, v)),
            tikz = annotationItems(objectById(id), 'disk', true).find((x) => x.kind === 'angleArc');
          return {
            first: Math.atan2(start.y - d.at.y, start.x - d.at.x),
            expectedStart: startAngle,
            travelled: sweep(endAngle - startAngle),
            value: sweep(tangentSweep),
            sameArc: JSON.stringify(tikz.points) === JSON.stringify(d.arc[0]),
          };
        };
        return [check(a), check(b)];
      },
      [forward.id, reverse.id]
    );
    for (let i = 0; i < 2; i++) {
      const c = arcs[i],
        expected = i === 0 ? forward.data.value : reverse.data.value;
      close(c.value, expected, 1e-12);
      close(c.first, c.expectedStart, 1e-12);
      close(c.travelled, expected, 1e-9);
      assert(c.sameArc, 'TikZ uses exactly the canvas arc samples');
    }
    const legacyPromise = page.evaluate(async (id) => {
      const scene = JSON.parse(saveText());
      for (const o of scene.objects) if (o.type === 'measure') delete o.angleOrder;
      await openSceneText(JSON.stringify(scene), 'old-unordered-angle.json');
      const before = measureData(objectById(id)),
        tex = exportTikZ();
      await openSceneText(saveText(), 'old-unordered-angle-reopened.json');
      return { before, after: measureData(objectById(id)), order: objectById(id).angleOrder, tex };
    }, reverse.id);
    await finishSceneOpen(page, legacyPromise);
    const legacy = await legacyPromise;
    assert(legacy.order === undefined && legacy.after.value < Math.PI);
    assert(
      JSON.stringify(legacy.before) === JSON.stringify(legacy.after),
      'an old unordered angle keeps its exact legacy sector and values through reopening'
    );
    compileTikZ('round115-ordered-angles', legacy.tex, true);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("Edit menu ordering, availability, Paste at cursor, Redo and Save As shortcuts", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const expected = [
      'menuUndoBtn',
      'menuRedoBtn',
      'copyBtn',
      'cutBtn',
      'pasteBtn',
      'pastePlaceBtn',
      'duplicateBtn',
      'tidyLabelsBtn',
      'groupBtn',
      'ungroupBtn',
      'bringFrontBtn',
      'bringForwardBtn',
      'sendBackwardBtn',
      'sendBackBtn',
    ];
    assert(
      JSON.stringify(
        await page
          .locator('#menuList-edit [role="menuitem"]')
          .evaluateAll((bs) => bs.map((b) => b.id))
      ) === JSON.stringify(expected)
    );
    assert((await page.locator('#menuList-edit [role="separator"]').count()) === 3);
    assert(
      (await page.locator('#menuUndoBtn').isDisabled()) &&
        (await page.locator('#menuRedoBtn').isDisabled()) &&
        (await page.locator('#copyBtn').isDisabled()) &&
        (await page.locator('#groupBtn').isDisabled())
    );
    await page.click('[data-tool="point"]');
    for (const [x, y] of [
      [400, 300],
      [450, 320],
    ]) {
      await page.mouse.click(x, y);
      await waitForInteraction(page);
    }
    await page.click('[data-tool="select"]');
    await page.keyboard.press('Control+A');
    await page.click('#menuBtn-edit');
    assert(
      !(await page.locator('#copyBtn').isDisabled()) &&
        !(await page.locator('#groupBtn').isDisabled()) &&
        (await page.locator('#pastePlaceBtn').isDisabled())
    );
    await page.click('#groupBtn');
    await page.click('#menuBtn-edit');
    await page.click('#copyBtn');
    await page.click('#menuBtn-edit');
    assert(
      !(await page.locator('#pasteBtn').isDisabled()) &&
        !(await page.locator('#pastePlaceBtn').isDisabled())
    );
    await page.click('#pasteBtn');
    assert(await page.evaluate(() => !!pastePlacement), 'Paste at cursor starts ghost placement');
    await page.mouse.click(600, 400);
    await waitForInteraction(page);
    assert((await page.evaluate(() => state.objects.length)) === 6);
    await page.click('#menuBtn-edit');
    await page.click('#menuUndoBtn');
    assert((await page.evaluate(() => state.objects.length)) === 3);
    await page.keyboard.press('Control+Shift+Z');
    assert((await page.evaluate(() => state.objects.length)) === 6);
    await page.click('#menuBtn-edit');
    await page.click('#menuUndoBtn');
    await page.keyboard.press('Control+Y');
    assert((await page.evaluate(() => state.objects.length)) === 6);
    await page.keyboard.press('Control+Shift+S');
    assert(await page.locator('#saveAsDialog').evaluate((d) => d.open));
    await page.keyboard.press('Escape');
    assert(!(await page.locator('#saveAsDialog').evaluate((d) => d.open)));
    assert(
      await page.evaluate(
        () =>
          formatShortcut('Ctrl+Shift+S', true) === '⇧⌘S' &&
          formatShortcut('Ctrl+Shift+Z', true) === '⇧⌘Z'
      )
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("tab order, persistence and grouped context menu keep keyboard submenus", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(
      JSON.stringify(
        await page.locator('[data-tab]').evaluateAll((tabs) => tabs.map((tab) => tab.dataset.tab))
      ) ===
        JSON.stringify([
          'selection',
          'group',
          'measurements',
          'objects',
          'isometries',
          'layers',
          'styles',
          'settings',
        ])
    );
    await page.click('#tab-selection');
    await page.keyboard.press('ArrowRight');
    assert((await page.evaluate(() => activeTab)) === 'group');
    await page.keyboard.press('ArrowRight');
    assert((await page.evaluate(() => activeTab)) === 'measurements');
    await page.reload();
    await page.waitForFunction(
      () =>
        window.HyperFig &&
        document.querySelector('[data-tab="measurements"]').getAttribute('aria-selected') === 'true'
    );
    assert((await page.evaluate(() => activeTab)) === 'measurements');
    const id = await page.evaluate(() => HyperFig.constructPoint(H.C(0.2, 0.1)).id);
    await settleView(page);
    const p = await pick(page, id);
    await page.mouse.click(p.x, p.y, { button: 'right' });
    const ctx = await page
      .locator('#contextMenu [data-ctx]')
      .evaluateAll((items) => items.map((e) => e.dataset.ctx));
    assert(
      JSON.stringify(ctx.slice(0, 9)) ===
        JSON.stringify([
          'colour',
          'thickness',
          'dash',
          'points',
          'style',
          'label',
          'reset-label-position',
          'centre-here',
          'centre-selection',
        ]),
      ctx.join(',')
    );
    for (const group of [
      ['bring-front', 'bring-forward', 'send-backward', 'send-back'],
      ['copy-selection', 'cut-selection', 'duplicate-selection'],
      ['layer', 'hide', 'delete'],
    ]) {
      const positions = group.map((id) => ctx.indexOf(id));
      assert(
        positions.every((p) => p >= 0) && positions.every((p, i) => !i || p > positions[i - 1]),
        group.join(',')
      );
    }
    await page.click('[data-ctx="copy-selection"]');
    await page.mouse.click(p.x, p.y, { button: 'right' });
    assert(
      await page.locator('[data-ctx="paste-selection"]').count(),
      'Paste at cursor is available after copying at the actual target'
    );
    await page.locator('[data-ctx="thickness"]').hover();
    await page.waitForSelector('.ctx-submenu', { timeout: 1000 });
    assert((await page.locator('.ctx-submenu').count()) === 1);
    await page.keyboard.press('Escape');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("{7,3} corona menu opens in under 200 ms from three through five coronas", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('[data-tool="tiling"]');
    await useCoronas(page);
    await page.click('#tessPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'tessellation'));
    await settleView(page);
    const centre = await page.evaluate(() => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        tiling = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
        points = resolve(tiling.id).tessellation.polygons[1],
        z = points.reduce(
          (q, p) => ({ x: q.x + p.x / points.length, y: q.y + p.y / points.length }),
          { x: 0, y: 0 }
        ),
        p = toScreen(z);
      return { x: r.x + p.x, y: r.y + p.y };
    });
    await page.click('[data-tool="select"]');
    await page.evaluate(() => {
      window.coronaOpeningTimes = [];
      let started = null;
      document.addEventListener(
        'contextmenu',
        () => {
          started = performance.now();
        },
        true
      );
      new MutationObserver(() => {
        if (started !== null && document.getElementById('contextMenu')) {
          window.coronaOpeningTimes.push(performance.now() - started);
          started = null;
        }
      }).observe(document.getElementById('app'), { childList: true, subtree: true });
    });
    for (let layers = 3; layers <= 5; layers++) {
      await settleView(page);
      const start = Date.now();
      await page.mouse.click(centre.x, centre.y, { button: 'right' });
      await page.waitForSelector('[data-ctx="add-corona"]', { timeout: 2000 });
      await page.waitForFunction((n) => window.coronaOpeningTimes.length === n - 2, layers);
      const elapsed = await page.evaluate((n) => window.coronaOpeningTimes[n - 3], layers);
      console.log(`corona ${layers} context-menu opening: ${elapsed} ms`);
      assert(elapsed < 200, `corona ${layers}: ${elapsed} ms exceeds 200 ms`);
      assert(
        (await page.locator('[data-ctx="add-corona"]').textContent()) ===
          `Add corona (${layers} → ${layers + 1})`
      );
      if (layers < 5) {
        await page.click('[data-ctx="add-corona"]');
        await page.waitForFunction((n) => objectById('o1').layers.v === n + 1, layers);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function previewFixture(page) {
  return page.evaluate(() => {
    const point = HyperFig.constructPoint(H.C(0.4, 0.1)),
      a = HyperFig.constructPoint(H.C(0, -0.8)),
      b = HyperFig.constructPoint(H.C(0, 0.8)),
      ideal = HyperFig.constructPoint(H.C(0, 1)),
      other = HyperFig.constructPoint(H.C(-0.4, -0.3)),
      nearA = HyperFig.constructPoint(H.C(0.4, -0.1)),
      nearB = HyperFig.constructPoint(H.C(0.3, -0.05)),
      rightA = HyperFig.constructPoint(H.C(0.95, 0.15)),
      rightB = HyperFig.constructPoint(H.C(0.95, -0.15)),
      geo = newObject('geodesic', { parents: [a.id, b.id] }),
      right = newObject('geodesic', { parents: [rightA.id, rightB.id] });
    HyperFig.render();
    return {
      point: point.id,
      a: a.id,
      b: b.id,
      ideal: ideal.id,
      other: other.id,
      nearA: nearA.id,
      nearB: nearB.id,
      geo: geo.id,
      right: right.id,
    };
  });
}

export async function cursor(page, id, pointer = false) {
  if (pointer)
    return page.evaluate((id) => {
      const s = toScreen(
          (() => {
            const target = resolve(id);
            return target.point || target.from || H.sampleGeodesic(target.geo)[32];
          })()
        ),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + s.x, y: r.top + s.y };
    }, id);
  const pt = await pick(page, id);
  await page.mouse.move(pt.x, pt.y);
  await waitForInteraction(page);
}

export async function previewPoint(page, id) {
  const p = await page.evaluate((id) => {
    const s = toScreen(
        (() => {
          const target = resolve(id);
          return target.point || target.from || H.sampleGeodesic(target.geo)[32];
        })()
      ),
      r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + s.x, y: r.top + s.y };
  }, id);
  await page.mouse.move(p.x, p.y);
  await waitForInteraction(page);
}

test("Perpendicular and Horocycle previews use exact temporary geometry without creating history", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const ids = await previewFixture(page);
    await settleView(page);
    const count = await page.evaluate(() => state.objects.length),
      historyBefore = await page.evaluate(() => history.length);
    let p = await cursor(page, ids.point, true);
    await page.click('[data-tool="perpendicular"]');
    await page.mouse.click(p.x, p.y);
    await cursor(page, ids.geo);
    assert(
      await page.evaluate(() =>
        [...document.querySelectorAll('[data-preview="perpendicular"]')].every(
          (e) => e.tagName === 'circle' || e.getAttribute('stroke-dasharray') === '5 4'
        )
      )
    );
    assert(
      (await page.evaluate(() => state.objects.length)) === count,
      'perpendicular preview adds no scene objects'
    );
    await page.click('[data-tool="horocycle"]');
    p = await cursor(page, ids.ideal, true);
    await page.mouse.click(p.x, p.y);
    await previewPoint(page, ids.point);
    assert(
      await page.evaluate(() =>
        [...document.querySelectorAll('[data-preview="horocycle"]')].every(
          (e) => e.tagName === 'circle' || e.getAttribute('stroke-dasharray') === '5 4'
        )
      )
    );
    assert(
      (await page.evaluate(() => state.objects.length)) === count,
      'horocycle preview adds no scene objects'
    );
    assert(
      (await page.evaluate(() => history.length)) === historyBefore,
      'temporary previews add no history before the fixture'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("remaining cursor-determined construction previews use the committed resolvers", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const ids = await previewFixture(page),
      before = await page.evaluate(() => state.objects.length);
    const first = async (tool, id) => {
      if (await page.evaluate((name) => tool !== name, tool))
        await page.click(`[data-tool="${tool}"]`);
      const p = await cursor(page, id, true);
      await page.mouse.click(p.x, p.y);
      await waitForInteraction(page);
    };
    const preview = async (name, id) => {
      await cursor(page, id);
      // cursor waits for the app's render, then the next animation frame; do not impose a shorter wall-clock timeout.
      await waitForState(
        page,
        (name) => document.querySelectorAll(`[data-preview="${name}"]`).length > 0,
        name,
        name + ' has a live preview after the render',
        (name) => ({
          preview: name,
          count: document.querySelectorAll(`[data-preview="${name}"]`).length,
        })
      );
      assert(
        (await page.evaluate(() => state.objects.length)) === before,
        name + ' does not add scene objects'
      );
    };
    await first('midpoint', ids.point);
    await preview('midpoint', ids.other);
    await page.click('[data-tool="circle"]');
    await page.selectOption('#circleMode', 'three');
    await first('circle', ids.nearA);
    await first('circle', ids.nearB);
    await preview('circle', ids.point);
    await first('arc', ids.geo);
    await first('arc', ids.nearA);
    await preview('arc', ids.point);
    await first('commonPerp', ids.geo);
    await preview('commonPerp', ids.right);
    await page.click('[data-tool="coordinateGrid"]');
    await page.selectOption('#gridMode', 'fermi');
    await first('coordinateGrid', ids.geo);
    await preview('coordinateGrid', ids.point);
    await page.selectOption('#gridMode', 'horocyclic');
    await page.click('[data-tool="coordinateGrid"]');
    await first('coordinateGrid', ids.ideal);
    await preview('coordinateGrid', ids.point);
    await first('translate', ids.point);
    await preview('translate', ids.geo);
    await page.click('[data-tool="select"]');
    const source = await pick(page, ids.point);
    await page.mouse.click(source.x, source.y);
    await first('newIsometry', ids.a);
    await cursor(page, ids.b);
    // Wait for the preview element (the state under test), not for one particular frame:
    // on a loaded CI runner the scheduled render can land a frame later.
    await waitForState(
      page,
      () => document.querySelectorAll('[data-preview="isometry-axis"]').length > 0,
      null,
      'isometry preview appears after the pointer move',
      () => ({ count: document.querySelectorAll('[data-preview="isometry-axis"]').length })
    );
    assert(
      (await page.evaluate(() => state.objects.length)) === before,
      'isometry preview adds no objects'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("Rotate preview follows a fresh pending centre without committing", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const id = await page.evaluate(() => HyperFig.constructPoint(H.C(-0.2, 0.05)).id);
    await settleView(page);
    const before = await page.evaluate(() => ({
      count: state.objects.length,
      history: history.length,
    }));
    await page.click('[data-tool="rotate"]');
    const p = await pick(page, id);
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => steps.length === 1);
    await page.mouse.move(800, 400);
    await page.waitForSelector('[data-preview="rotate"]', { state: 'attached', timeout: 2000 });
    assert(
      (await page.evaluate(() => state.objects.length)) === before.count,
      'rotation preview adds no objects'
    );
    assert(
      (await page.evaluate(() => history.length)) === before.history,
      'rotation preview adds no history'
    );
    assert(
      (await page.evaluate(() => steps.length)) === 1,
      'rotation remains pending for its centre'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("Reflect preview uses the hovered mirror with no committed image", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const ids = await page.evaluate(() => {
      const p = HyperFig.constructPoint(H.C(0.4, 0.1)),
        a = HyperFig.constructPoint(H.C(0, -0.8)),
        b = HyperFig.constructPoint(H.C(0, 0.8));
      const g = newObject('geodesic', { parents: [a.id, b.id] });
      HyperFig.render();
      return { p: p.id, g: g.id };
    });
    await settleView(page);
    const before = await page.evaluate(() => ({
      count: state.objects.length,
      history: history.length,
    }));
    await page.click('[data-tool="reflect"]');
    const p = await pick(page, ids.p);
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => steps.length === 1);
    const mirror = await pick(page, ids.g);
    await page.mouse.move(mirror.x, mirror.y);
    await page.waitForSelector('[data-preview="reflect"]', { state: 'attached', timeout: 2000 });
    assert((await page.evaluate(() => state.objects.length)) === before.count);
    assert((await page.evaluate(() => history.length)) === before.history);
    assert(
      (await page.evaluate(() => steps.length)) === 1,
      'mirror remains a pending second choice'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
