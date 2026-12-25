import { C, H, assert, close, context, fs, geo, path, root, settleView, test, testDirectory, testFile, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { canvasPointForFigure, clickModel, objectPointForFigure, launchWithHiddenPointsCheck, newScene, objectPointForPreview, captureScreenshot } from './45-118b-letter-f-has.test.mjs';
import { placeFigure } from './45-116-reflex-labels-sector.test.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 120 helper geodesics select, hover, drag, reveal and respect shown', async () => {
  const { browser, page, errors } = await launchWithHiddenPointsCheck();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await settleView(page);
    await page.click('button.tool[data-tool="point"]');
    const A = H.C(-0.72, 0.45),
      B = H.C(-0.5, 0.45);
    await clickModel(page, A);
    await clickModel(page, B);
    const explicit = await page.evaluate(() =>
      state.objects.map((o) => ({ id: o.id, label: o.label, visible: o.visible }))
    );
    assert(
      JSON.stringify(explicit.map((o) => o.label)) === JSON.stringify(['A', 'B']),
      'the intentional points use A and B: ' + JSON.stringify(explicit)
    );
    await page.click('button.tool[data-tool="geodesic"]');
    await clickModel(page, A);
    await clickModel(page, B);
    const reused = await page.evaluate(() => {
      const g = state.objects.find((o) => o.type === 'geodesic');
      return {
        parents: g.parents,
        points: g.parents.map(objectById).map((o) => ({ label: o.label, visible: o.visible })),
      };
    });
    assert(
      reused.points.every((o) => o.visible),
      'clicked intentional points remain visible'
    );
    assert(
      JSON.stringify(reused.points.map((o) => o.label)) === JSON.stringify(['A', 'B']),
      'clicked points keep their names'
    );
    const reusedIds = reused.parents;
    await clickModel(page, H.C(0.08, -0.4));
    assert(
      await page.evaluate(
        () =>
          steps.length === 1 &&
          document.querySelector(`[data-helper-handle="${steps[0]}"]`)?.dataset.helperHandle ===
            steps[0]
      ),
      'a pending construction helper remains visible as a faint handle'
    );
    await clickModel(page, H.C(0.4, -0.2));
    const setup = await page.evaluate((reusedIds) => {
      const g = state.objects.filter((o) => o.type === 'geodesic').at(-1);
      selected = new Set([g.id]);
      render();
      return {
        id: g.id,
        reused: g.parents.every((id, i) => id === reusedIds[i]),
        helpers: g.parents.map((id) => ({
          id,
          ...(() => {
            const o = objectById(id);
            return { label: o.label, visible: o.visible, helper: !!o.helperPoint };
          })(),
        })),
        handles: document.querySelectorAll('[data-helper-handle]').length,
        labels: document.querySelectorAll('#labelLayer .tex-object-label').length,
      };
    }, reusedIds);
    assert(!setup.reused, 'empty clicks create a new geodesic rather than reusing its parallels');
    assert(
      setup.helpers.length === 2 && setup.helpers.every((o) => o.helper && !o.visible && !o.label),
      'empty-click endpoints are hidden unlabelled helpers: ' + JSON.stringify(setup.helpers)
    );
    assert(setup.handles === 2, 'selected geodesic shows its two defining handles');
    assert(
      await page
        .locator('[data-helper-handle]')
        .evaluateAll((els) => els.every((el) => getComputedStyle(el).pointerEvents === 'none')),
      'temporary handles augment geometry rather than masking existing SVG hit targets'
    );
    const exports = await page.evaluate(
      (ids) => ({
        svg: exportSVG(),
        editable: exportEditableSVG(),
        items: exportItems().filter((item) => ids.includes(item.id)),
        helpersInExports: document.querySelectorAll('[data-helper-handle]').length,
      }),
      setup.helpers.map((o) => o.id)
    );
    assert(exports.items.length === 0, 'hidden helper objects do not become exported point items');
    assert(
      !exports.svg.includes('data-helper-handle') &&
        !exports.editable.includes('data-helper-handle'),
      'SVG and editable SVG contain no transient handles'
    );
    await page.click('button.tool[data-tool="select"]');
    const empty = await page.locator('#canvas').boundingBox();
    await page.mouse.click(empty.x + empty.width * 0.9, empty.y + empty.height * 0.84);
    await waitForInteraction(page);
    assert(
      (await page.locator('[data-helper-handle]').count()) === 0,
      'deselecting the line hides temporary handles'
    );
    await captureScreenshot(page, 'geodesic-unselected');
    let p = await objectPointForPreview(page, setup.id, 24);
    await page.mouse.move(p.x, p.y);
    await waitForInteraction(page);
    assert(
      (await page.locator('[data-helper-handle]').count()) === 2,
      'hovering a line also reveals its helper handles'
    );
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
    assert(
      (await page.locator('[data-helper-handle]').count()) === 2,
      'clicking the line reselects both helpers'
    );
    const beforeDrag = await page.evaluate(
      (id) => ({ point: { ...resolve(id).point }, history: history.length }),
      setup.helpers[0].id
    );
    p = await objectPointForPreview(page, setup.helpers[0].id);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 24, p.y - 12, { steps: 7 });
    const duringDragHandles = await page.locator('[data-helper-handle]').count();
    await page.mouse.up();
    await waitForInteraction(page);
    const afterDrag = await page.evaluate(
      ({ geo, point }) => ({
        point: { ...resolve(point).point },
        history: history.length,
      }),
      { geo: setup.id, point: setup.helpers[0].id }
    );
    assert(
      H.abs(H.sub(afterDrag.point, beforeDrag.point)) > 0.03,
      'a real helper drag changes the defining point'
    );
    assert(
      duringDragHandles === 2,
      'both helper handles remain available during the defining-point drag, got ' +
        duringDragHandles
    );
    assert(afterDrag.history === beforeDrag.history + 1, 'the helper drag is one undo step');
    await captureScreenshot(page, 'geodesic-selected');
    await page.click('button.tool[data-tool="segment"]');
    p = await objectPointForPreview(page, setup.helpers[0].id);
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
    assert(
      await page.evaluate((helper) => steps.includes(helper), setup.helpers[0].id),
      'another tool reuses the active hidden helper'
    );
    await clickModel(page, H.C(0.15, 0.25));
    const extraPoints = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'point').length
    );
    assert(
      extraPoints === 5,
      'reusing a hidden helper does not create an additional point; only the second endpoint is new'
    );
    await page.click('button.tool[data-tool="select"]');
    p = await objectPointForPreview(page, setup.helpers[0].id);
    await page.mouse.click(p.x, p.y, { button: 'right' });
    await page.locator('[data-ctx="show-point"]').click();
    await waitForInteraction(page);
    const shown = await page.evaluate((id) => {
      const o = objectById(id);
      return { label: o.label, visible: o.visible, history: history.length };
    }, setup.helpers[0].id);
    assert(
      shown.label === 'C' && shown.visible,
      'Show point gives the next free letter after A and B: ' + JSON.stringify(shown)
    );
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (id) => !objectById(id).visible && objectById(id).label === '',
        setup.helpers[0].id
      ),
      'Undo restores the helper hidden and unlabelled'
    );
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (id) => objectById(id).visible && objectById(id).label === 'C',
        setup.helpers[0].id
      ),
      'Redo restores the revealed point and C'
    );
    await page.click('button.tool[data-tool="point"]');
    await clickModel(page, H.C(-0.65, -0.15));
    assert(
      await page.evaluate(
        () => state.objects.filter((o) => o.type === 'point').at(-1).label === 'D'
      ),
      'the next intentional point is D'
    );
    await page.click('#tab-settings');
    await page.locator('#prefHelperPoints').selectOption('shown');
    assert(
      await page.evaluate(() => appSettings.helperPoints === 'shown'),
      'Settings changes the default for new helpers'
    );
    await captureScreenshot(page, 'helper-setting', '#panel-settings');
    await newScene(page);
    await page.click('button.tool[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.2, -0.1));
    await clickModel(page, H.C(0.3, 0.2));
    const oldBehaviour = await page.evaluate(() => {
      const g = state.objects.find((o) => o.type === 'geodesic');
      return g.parents.map(objectById).map((o) => ({ label: o.label, visible: o.visible }));
    });
    assert(
      JSON.stringify(oldBehaviour) ===
        JSON.stringify([
          { label: 'A', visible: true },
          { label: 'B', visible: true },
        ]),
      'shown reproduces the previous visible labels: ' + JSON.stringify(oldBehaviour)
    );
    const file = await page.evaluate(() => {
      const data = JSON.parse(saveText());
      data.objects = data.objects.filter((o) => o.type === 'point');
      data.objects.push({ ...data.objects[1], id: 'o3', label: 'C', visible: false });
      data.nextId = 4;
      return {
        json: JSON.stringify(data),
        points: data.objects.map((o) => ({ id: o.id, label: o.label, visible: o.visible })),
      };
    });
    const loaded = await page.evaluate((json) => {
      loadScene(json);
      return state.objects.map((o) => ({ id: o.id, label: o.label, visible: o.visible }));
    }, file.json);
    assert(
      JSON.stringify(loaded) === JSON.stringify(file.points),
      'an older file keeps all visibility and labels byte-equivalently'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 120 circle helpers are hidden until selection and export cleanly', async () => {
  const { browser, page, errors } = await launchWithHiddenPointsCheck();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await settleView(page);
    await page.click('button.tool[data-tool="circle"]');
    await clickModel(page, H.C(-0.08, 0.1));
    await clickModel(page, H.C(0.25, 0.1));
    const data = await page.evaluate(() => {
      const c = state.objects.find((o) => o.type === 'circle');
      return {
        id: c.id,
        centre: c.parents[0],
        points: state.objects
          .filter((o) => o.type === 'point')
          .map((o) => ({ id: o.id, label: o.label, visible: o.visible, helper: !!o.helperPoint })),
        handles: [...document.querySelectorAll('[data-helper-handle]')].map(
          (e) => e.dataset.helperHandle
        ),
      };
    });
    assert(
      data.points.length === 2 && data.points.every((o) => o.helper && !o.visible && !o.label),
      'both circle input clicks create hidden helpers: ' + JSON.stringify(data.points)
    );
    assert(
      JSON.stringify(data.handles) === JSON.stringify([data.centre]),
      'the selected circle exposes its centre handle only'
    );
    await captureScreenshot(page, 'circle-selected');
    const exported = await page.evaluate(
      (ids) => {
        const saved = saveText();
        const svg = exportSVG();
        return {
          pointItems: exportItems().filter((item) => ids.includes(item.id)),
          svg,
          handleFree: !svg.includes('data-helper-handle'),
          saved,
        };
      },
      data.points.map((o) => o.id)
    );
    assert(
      exported.pointItems.length === 0 && exported.handleFree,
      'circle export includes neither helpers nor selected handles'
    );
    await page.click('#tab-objects');
    const objectKinds = await page.locator('#objectList .kind').allTextContents();
    assert(
      objectKinds.filter((text) => text.includes('helper, hidden')).length === 2,
      'Objects marks both hidden helpers explicitly: ' + JSON.stringify(objectKinds)
    );
    await page.click('button.tool[data-tool="select"]');
    const empty = await page.locator('#canvas').boundingBox();
    await page.mouse.click(empty.x + empty.width * 0.9, empty.y + empty.height * 0.84);
    await waitForInteraction(page);
    assert(
      (await page.locator('[data-helper-handle]').count()) === 0,
      'an unselected circle has no visible helper handles'
    );
    await captureScreenshot(page, 'circle-unselected');
    await page.locator(`[data-object-id="${data.centre}"][data-icon-action="visibility"]`).click();
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (id) => objectById(id).visible && objectById(id).label === 'A',
        data.centre
      ),
      'the Objects eye reveals the centre as a normal labelled point'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function objectPointAtIndex(page, id, index = 0) {
  return objectPointForFigure(page, id, index);
}

export async function clickObjectAtIndex(page, id, index = 0) {
  if (
    await page.evaluate(
      (id) =>
        ['point', 'geodesic'].includes(objectById(id)?.type) ||
        objectById(id)?.sourceType === 'point',
      id
    )
  ) {
    const p = await objectPointAtIndex(page, id, index || 32);
    await page.mouse.click(p.x, p.y);
  } else {
    await waitForInteraction(page);
    const target = await page.evaluate((id) => {
      const rect = document.getElementById('canvas').getBoundingClientRect();
      for (const branch of samplesFor(resolve(id))) {
        for (const fraction of [0.15, 0.85, 0.5, 0.32, 0.68, 0, 1]) {
          const z = branch[Math.round((branch.length - 1) * fraction)],
            p = toScreen(z),
            x = rect.left + p.x,
            y = rect.top + p.y,
            hit = Number.isFinite(x) && Number.isFinite(y) && document.elementFromPoint(x, y);
          if (hit?.dataset.id === id) return { x, y };
        }
      }
      return null;
    }, id);
    if (target) await page.mouse.click(target.x, target.y);
    else await page.locator(`#sceneLayer path.hit[data-id="${id}"]`).first().click({ force: true });
  }
  await waitForInteraction(page);
}

export async function hoverObjectAtIndex(page, id, index = 0) {
  if (await page.evaluate((id) => objectById(id)?.type === 'point', id)) {
    const p = await objectPointAtIndex(page, id);
    await page.mouse.move(p.x, p.y);
  } else {
    // Transparent SVG hit paths are zero-opacity, not an invalid test selector.
    // Their bounding box is the real pick target; force bypasses Playwright's visibility check.
    await waitForInteraction(page);
    await page.locator(`#sceneLayer path.hit[data-id="${id}"]`).first().hover({ force: true });
  }
  await waitForInteraction(page);
}

export { clickModel } from '../lib/harness.mjs';

export async function figureAndGroupFixture(page, kind, model) {
  const launched = await launchPage({ viewport: { width: 1440, height: 900 } }),
    browser = launched.browser;
  page = launched.page;
  await page.evaluate((model) => {
    appSettings.helperPoints = 'hidden';
    if (state.view.model !== model) setModel(model);
  }, model);
  await settleView(page);
  if (kind === 'ordinary') {
    await page.click('button.tool[data-tool="point"]');
    await clickModel(page, H.C(-0.2, 0.1));
    await clickModel(page, H.C(0.25, 0.15));
    await page.click('button.tool[data-tool="select"]');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+g');
  } else {
    await page.click('[data-model="disk"]');
    await settleView(page);
    await placeFigure(page, kind, 'disk');
    await page.click(`[data-model="${model}"]`);
    await settleView(page);
  }
  await page.click('button.tool[data-tool="point"]');
  await clickModel(page, H.C(0, 0));
  await page.click('button.tool[data-tool="geodesic"]');
  await clickModel(page, H.C(0, -0.65));
  await clickModel(page, H.C(0, 0.65));
  await page.click('button.tool[data-tool="newIsometry"]');
  const setup = await page.evaluate((kind) => {
    const group = state.objects.find(
      (o) => o.type === 'group' && (kind === 'ordinary' ? !o.figureKind : o.figureKind === kind)
    );
    return {
      source: group.id,
      member:
        kind === 'ordinary'
          ? group.parents[0]
          : group.parents.find((id) => !['point', 'group'].includes(objectById(id).type)),
      axis: state.objects.find((o) => o.type === 'geodesic').id,
      centre: state.objects.find((o) => o.type === 'point' && H.abs(resolve(o.id).point) < 1e-12)
        .id,
    };
  }, kind);
  await clickObjectAtIndex(page, setup.centre);
  const endpoint = await page.evaluate((id) => objectById(id).parents[0], setup.axis);
  await clickObjectAtIndex(page, endpoint);
  await page.click('#isoCreatorSave');
  try {
    await page.waitForFunction(() =>
      document.getElementById('toolInstruction').textContent.startsWith('Saved ')
    );
  } catch (error) {
    console.error(
      'ROUND122 CREATOR ' +
        kind +
        ' ' +
        model +
        ' ' +
        JSON.stringify({
          setup,
          state: await page.evaluate(() => ({
            tool,
            steps,
            refs: isoCreator?.refs,
            pick: hoverCandidate,
            instruction: document.getElementById('toolInstruction').textContent,
            geodesics: state.objects.filter((o) => o.type === 'geodesic').map((o) => o.id),
          })),
        })
    );
    throw error;
  }
  return {
    page,
    browser,
    ...setup,
    iso: await page.evaluate(() => state.objects.find((o) => o.type === 'isometry').id),
    saved: await page.evaluate(() => saveText()),
  };
}

export async function transformAndCheck(page, fixture, mode) {
  await page.evaluate((saved) => loadScene(saved), fixture.saved);
  await waitForInteraction(page);
  const baseline = await page.evaluate(() => ({
    history: history.length,
    objects: JSON.stringify(state.objects),
  }));
  await page.click(`button.tool[data-tool="${mode === 'apply' ? 'applyIsometry' : mode}"]`);
  if (mode === 'rotate' || mode === 'translate') {
    await page.fill('#quantity', mode === 'rotate' ? 'pi/3' : '0.4');
    await page.locator('#quantity').press('Tab');
  }
  if (mode === 'apply') await page.click(`[data-iso-apply-id="${fixture.iso}"]`);
  if (mode === 'apply') {
    const p = await objectPointAtIndex(page, fixture.member, 20);
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
  } else await clickObjectAtIndex(page, fixture.member, 20);
  if (mode === 'reflect' || mode === 'translate') await clickObjectAtIndex(page, fixture.axis, 20);
  else if (mode === 'rotate') await clickObjectAtIndex(page, fixture.centre);
  await waitForInteraction(page);
  const report = await page.evaluate(
    ({ fixture, mode }) => {
      const group = state.objects.find(
          (o) => o.type === 'group' && o.sourceGroup === fixture.source
        ),
        images = state.objects.filter((o) => o.type === 'image'),
        leaves = [...groupDescendants(fixture.source)]
          .map(objectById)
          .filter((o) => o?.type !== 'group');
      const expected = (z) => {
        if (mode === 'rotate') return H.rotatePoint(z, resolve(fixture.centre).point, Math.PI / 3);
        if (mode === 'translate') return H.translatePoint(z, resolve(fixture.axis).geo, 0.4);
        return H.C(-z.x, z.y);
      };
      const errors = leaves.map((src) => {
        const r = resolve(src.id),
          point = r.point || r.from || r.center || r.points?.[0] || r.geo?.endpoints[0],
          image = images.find((o) => o.parents[0] === src.id);
        if (!point || !image) return { id: src.id, missing: true };
        const actual = resolve(image.id),
          target =
            actual.point ||
            actual.from ||
            actual.center ||
            actual.points?.[0] ||
            actual.geo?.endpoints[0];
        const orientedExpected =
          mode === 'translate' && resolve(image.parents[1])?.geo
            ? H.translatePoint(
                point,
                resolve(image.parents[1]).directedGeo || resolve(image.parents[1]).geo,
                0.4
              )
            : expected(point);
        return { id: src.id, error: H.abs(H.sub(target, orientedExpected)) };
      });
      return {
        groupCount: state.objects.filter((o) => o.sourceGroup === fixture.source).length,
        parentCount: group?.parents.length,
        allGrouped: images.every((o) => group?.parents.includes(o.id)),
        count: images.length,
        leaves: leaves.length,
        errors,
        metadata: {
          figureKind: group?.figureKind,
          centre: group?.figureCentre,
          orientation: group?.figureOrientation?.map((id) => resolve(id)?.point),
        },
        history: history.length,
        model: state.view.model,
        created: images.map((o) => ({ id: o.id, parents: o.parents, sourceType: o.sourceType })),
        group: group?.id,
        serialized: saveText(),
      };
    },
    { fixture, mode }
  );
  assert(
    report.count === report.leaves &&
      report.groupCount === 1 &&
      report.parentCount === report.leaves &&
      report.allGrouped &&
      report.errors.every((e) => e.error < 1e-9),
    `${mode} ${fixture.source}: ${JSON.stringify({ ...report, serialized: undefined })}`
  );
  assert(report.history === baseline.history + 1, mode + ' is one undo entry');
  if (mode === 'reflect') {
    const afterFirstCopy = await page.evaluate(() => JSON.stringify(state.objects));
    await page.click('button.tool[data-tool="reflect"]');
    const secondMember = await page.evaluate(
      (id) =>
        objectById(id).parents.find(
          (id) =>
            !['point', 'group'].includes(
              objectById(id).type === 'image' ? objectById(id).sourceType : objectById(id).type
            )
        ) || objectById(id).parents[0],
      report.group
    );
    await clickObjectAtIndex(page, secondMember, 20);
    await clickObjectAtIndex(page, fixture.axis, 20);
    const groups = await page.evaluate(() => state.objects.filter((o) => o.sourceGroup).length);
    assert(
      groups === 2,
      'a second transform targets the new grouped image, not its individual limb'
    );
    await page.keyboard.press('Control+z');
    assert(
      (await page.evaluate(() => JSON.stringify(state.objects))) === afterFirstCopy,
      'the second Undo removes only the second grouped image'
    );
  }
  await page.keyboard.press('Control+z');
  await waitForInteraction(page);
  const restored = await page.evaluate(() => ({
    objects: JSON.stringify(state.objects),
    history: history.length,
  }));
  const prior = new Map(JSON.parse(baseline.objects).map((o) => [o.id, o]));
  const delta = {
    baselineHistory: baseline.history,
    restoredHistory: restored.history,
    added: JSON.parse(restored.objects)
      .filter((o) => !prior.has(o.id))
      .map((o) => o.id),
    removed: [...prior.keys()].filter(
      (id) => !JSON.parse(restored.objects).some((o) => o.id === id)
    ),
    changed: JSON.parse(restored.objects)
      .filter((o) => prior.has(o.id) && JSON.stringify(prior.get(o.id)) !== JSON.stringify(o))
      .map((o) => o.id),
  };
  assert(
    restored.objects === baseline.objects && restored.history === baseline.history,
    mode + ' must remove every copied member and its group in one Undo: ' + JSON.stringify(delta)
  );
  await page.evaluate((saved) => loadScene(saved), report.serialized);
  await waitForInteraction(page);
  assert(
    await page.evaluate((id) => !!objectById(id) && groupDescendants(id).size > 0, report.group),
    mode + ' and its group survive save/load'
  );
  if (
    report.metadata.figureKind === 'stick' &&
    report.model === 'disk' &&
    ['reflect', 'rotate'].includes(mode)
  ) {
    fs.mkdirSync(testDirectory('round122-print'), { recursive: true });
    await page.locator('#canvasWrap').screenshot({
      path: testFile(
        'round122',
        (mode === 'reflect' ? 'reflected' : 'rotated') + '-stick-figure.jpeg'
      ),
      type: 'jpeg',
      quality: 82,
    });
  }
  return report;
}

for (const model of ['disk', 'klein'])
  test(`Round 122 all figure and ordinary-group transforms retain every member in ${model}`, async () => {
    const { browser: initialBrowser, page: firstPage, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
    let browser = initialBrowser,
      page = firstPage;
    try {
      for (const kind of ['stick', 'flag', 'letterF', 'arrow', 'ordinary']) {
        const fixture = await figureAndGroupFixture(page, kind, model);
        await browser.close();
        browser = fixture.browser;
        page = fixture.page;
        delete fixture.page;
        delete fixture.browser;
        for (const mode of ['reflect', 'rotate', 'translate', 'apply'])
          await transformAndCheck(page, fixture, mode);
      }
      const fixture = await figureAndGroupFixture(page, 'stick', model);
      await browser.close();
      browser = fixture.browser;
      page = fixture.page;
      delete fixture.page;
      delete fixture.browser;
      const p = await objectPointAtIndex(page, fixture.member, 20);
      await page.mouse.dblclick(p.x, p.y);
      await waitForInteraction(page);
      await waitForState(
        page,
        (id) => figureEditingGroup === id,
        fixture.source,
        'point-edit mode is active',
        () => ({ figureEditingGroup })
      );
      await page.click('button.tool[data-tool="reflect"]');
      await clickObjectAtIndex(page, fixture.member, 20);
      await clickObjectAtIndex(page, fixture.axis, 20);
      const local = await page.evaluate(
        (id) => ({
          editing: figureEditingGroup === id,
          groups: state.objects.filter((o) => o.sourceGroup === id).length,
          images: state.objects.filter((o) => o.type === 'image').map((o) => o.parents[0]),
        }),
        fixture.source
      );
      assert(
        local.editing &&
          local.groups === 0 &&
          local.images.length === 1 &&
          local.images[0] === fixture.member,
        'point editing still reflects only its chosen member: ' + JSON.stringify(local)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export async function previewCheck(page, name, before) {
  await waitForInteraction(page);
  await waitForState(
    page,
    () => document.querySelectorAll('[data-preview]').length > 0,
    null,
    name + ' has a live ghost',
    () => ({ count: document.querySelectorAll('[data-preview]').length })
  );
  await waitForState(
    page,
    (name) => document.querySelectorAll(`[data-preview="${name}"]`).length > 0,
    name,
    name + ' uses its own preview',
    (name) => ({ count: document.querySelectorAll(`[data-preview="${name}"]`).length })
  );
  const after = await page.evaluate(() => ({
    objects: state.objects.length,
    history: history.length,
  }));
  assert(
    after.objects === before.objects && after.history === before.history,
    name + ' never creates scene objects or history: ' + JSON.stringify({ before, after })
  );
  return after;
}

export async function assertNoPreview(page) {
  await waitForInteraction(page);
  assert(
    (await page.evaluate(() => document.querySelectorAll('[data-preview]').length)) === 0,
    'every construction ghost is cleared'
  );
}

test('Round 122 midpoint, Reflect, Rotate, Translate and Point at distance previews stay ephemeral', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
    });
    await page.click('button.tool[data-tool="point"]');
    await clickModel(page, H.C(0.2, 0.15));
    const point = await page.evaluate(() => state.objects.find((o) => o.type === 'point').id);
    await page.click('button.tool[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.65, 0));
    await clickModel(page, H.C(0.65, 0));
    const setup = await page.evaluate(() => ({
      axis: state.objects.find((o) => o.type === 'geodesic').id,
      scene: saveText(),
    }));
    let before = await page.evaluate(() => ({
      objects: state.objects.length,
      history: history.length,
    }));
    await page.click('button.tool[data-tool="midpoint"]');
    await clickObjectAtIndex(page, point);
    await page.mouse.move(...Object.values(await canvasPointForFigure(page, H.C(0.3, 0.2))));
    await previewCheck(page, 'midpoint', before);
    await page.keyboard.press('Escape');
    await assertNoPreview(page);
    assert(
      (await page.evaluate(() => ({ objects: state.objects.length, history: history.length })))
        .objects === before.objects
    );

    await page.click('button.tool[data-tool="reflect"]');
    await clickObjectAtIndex(page, point);
    await hoverObjectAtIndex(page, setup.axis, 24);
    before = await previewCheck(page, 'reflect', before);
    await page.click('button.tool[data-tool="rotate"]');
    await assertNoPreview(page);
    await page.fill('#quantity', 'pi/3');
    await clickObjectAtIndex(page, point);
    const origin = await canvasPointForFigure(page, H.C(0, 0));
    await page.mouse.move(origin.x, origin.y);
    before = await previewCheck(page, 'rotate', before);
    await page.keyboard.press('Control+z');
    await assertNoPreview(page);

    await page.evaluate((scene) => loadScene(scene), setup.scene);
    before = await page.evaluate(() => ({
      objects: state.objects.length,
      history: history.length,
    }));
    await page.click('button.tool[data-tool="translate"]');
    await page.fill('#quantity', '0.4');
    await page.locator('#quantity').press('Tab');
    await clickObjectAtIndex(page, point);
    await hoverObjectAtIndex(page, setup.axis, 24);
    before = await previewCheck(page, 'translate', before);
    await page.click('[data-model="klein"]');
    await settleView(page);
    await assertNoPreview(page);
    assert(
      (await page.evaluate(() => history.length)) === before.history,
      'model switching clears ghosts without a history entry'
    );

    await page.evaluate((scene) => loadScene(scene), setup.scene);
    before = await page.evaluate(() => ({
      objects: state.objects.length,
      history: history.length,
    }));
    await page.click('button.tool[data-tool="atDistance"]');
    await page.fill('#quantity', '0.5');
    await page.locator('#quantity').press('Tab');
    await clickObjectAtIndex(page, point);
    await hoverObjectAtIndex(page, setup.axis, 24);
    before = await previewCheck(page, 'atDistance', before);
    await page.keyboard.press('Escape');
    await assertNoPreview(page);
    await page.click('[data-model="disk"]');
    await settleView(page);
    await placeFigure(page, 'stick');
    await page.click('button.tool[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.65, 0));
    await clickModel(page, H.C(0.65, 0));
    const grouped = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        member: group.parents.find((id) => objectById(id).type === 'segment'),
        axis: state.objects.filter((o) => o.type === 'geodesic').at(-1).id,
        visibleGeometry: group.parents.filter((id) => objectById(id).visible).length,
      };
    });
    before = await page.evaluate(() => ({
      objects: state.objects.length,
      history: history.length,
    }));
    await page.click('button.tool[data-tool="reflect"]');
    await clickObjectAtIndex(page, grouped.member, 20);
    await hoverObjectAtIndex(page, grouped.axis, 24);
    await waitForInteraction(page);
    await waitForState(
      page,
      (minimum) => document.querySelectorAll('[data-preview="reflect"]').length >= minimum,
      grouped.visibleGeometry,
      'a grouped Reflection preview mirrors each drawable member',
      () => ({ count: document.querySelectorAll('[data-preview="reflect"]').length })
    );
    await previewCheck(page, 'reflect', before);
    await page.keyboard.press('Escape');
    await assertNoPreview(page);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 122 Reflect creator accepts all four reported HFR.11 axis routes', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
    });
    await settleView(page);
    await page.click('button.tool[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.35, 0));
    await clickModel(page, H.C(0.35, 0));
    const geo = await page.evaluate(() => state.objects.find((o) => o.type === 'geodesic').id);
    const saved = async (n) => {
      await page.click('#isoCreatorSave');
      await page.waitForFunction(() =>
        document.getElementById('toolInstruction').textContent.startsWith('Saved ')
      );
      assert(
        (await page.evaluate(() => state.objects.filter((o) => o.type === 'isometry').length)) ===
          n,
        'reflection is saved after the click'
      );
    };
    await page.click('button.tool[data-tool="newIsometry"]');
    await clickModel(page, H.C(0, 0));
    await saved(1);
    await page.click('button.tool[data-tool="newIsometry"]');
    await clickObjectAtIndex(page, geo, 48);
    await saved(2);
    await page.click('button.tool[data-tool="select"]');
    await clickObjectAtIndex(page, geo, 32);
    await page.click('button.tool[data-tool="newIsometry"]');
    await clickObjectAtIndex(page, geo, 48);
    await saved(3);
    await page.click('button.tool[data-tool="point"]');
    await clickModel(page, H.C(-0.25, -0.25));
    await clickModel(page, H.C(0.25, -0.25));
    const points = await page.evaluate(() =>
      state.objects.filter((o) => o.type === 'point' && o.visible).map((o) => o.id)
    );
    await page.click('button.tool[data-tool="newIsometry"]');
    await clickObjectAtIndex(page, points.at(-2));
    assert(
      (await page.evaluate(() => document.getElementById('toolInstruction').textContent)).includes(
        'second axis point'
      )
    );
    await clickObjectAtIndex(page, points.at(-1));
    await saved(4);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
