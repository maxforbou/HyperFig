import { C, H, ISO, assert, close, fs, geo, path, round104SettleView, test, testFile, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { round107Launch } from './45-105-one-tiling-button.test.mjs';
import { round118Place } from './45-116-reflex-labels-sector.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 118b Letter F has a vertical stem and a shorter interior horizontal crossbar', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await round118Place(page, 'letterF');
    const result = await page.evaluate(() => {
      const g = state.objects.find((o) => o.figureKind === 'letterF'),
        pairs = g.parents
          .map(objectById)
          .filter((o) => o.type === 'segment')
          .map((o) => ({ from: resolve(o.parents[0]).point, to: resolve(o.parents[1]).point }));
      const [stem, top, middle] = pairs,
        onStem =
          H.dist(stem.from, middle.from) +
          H.dist(middle.from, stem.to) -
          H.dist(stem.from, stem.to);
      return {
        count: pairs.length,
        onStem,
        fromEnd: H.dist(stem.from, middle.from),
        toEnd: H.dist(middle.from, stem.to),
        length: H.dist(stem.from, stem.to),
        middle: H.dist(middle.from, middle.to),
        top: H.dist(top.from, top.to),
        topAtStemTop: H.dist(top.from, stem.to),
        topNearHorizontal:
          top.to.x > top.from.x &&
          Math.abs((top.to.y - top.from.y) / (top.to.x - top.from.x)) < 0.2,
        middleNearHorizontal:
          middle.to.x > middle.from.x &&
          Math.abs((middle.to.y - middle.from.y) / (middle.to.x - middle.from.x)) < 0.2,
      };
    });
    close(result.onStem, 0, 1e-10);
    assert(result.count === 3, 'a stem and two horizontal bars remain ordinary segments');
    assert(
      result.fromEnd > 1e-6 &&
        result.toEnd > 1e-6 &&
        result.fromEnd + result.toEnd > result.length - 1e-10,
      'the crossbar starts strictly within the stem'
    );
    close(result.topAtStemTop, 0, 1e-12);
    assert(result.middle < result.top, 'middle bar is shorter than the top bar');
    assert(
      result.topNearHorizontal && result.middleNearHorizontal,
      'both bars project horizontally at the default placement'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round119CanvasPoint(page, z) {
  return page.evaluate((z) => {
    const p = toScreen(z),
      r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, z);
}

export async function round119ClickCanvasPoint(page, z) {
  const p = await round119CanvasPoint(page, z);
  await page.mouse.click(p.x, p.y);
  await waitForInteraction(page);
}

export async function round119ObjectPoint(page, id, pointIndex = 0) {
  return page.evaluate(
    ({ id, pointIndex }) => {
      const r = resolve(id),
        branch = r.point ? [r.point] : samplesFor(r)[0],
        z = branch[Math.min(pointIndex, branch.length - 1)],
        p = toScreen(z),
        rect = document.getElementById('canvas').getBoundingClientRect();
      return { x: rect.left + p.x, y: rect.top + p.y };
    },
    { id, pointIndex }
  );
}

test('Round 119 Objects uses remaining panel height with 30 objects', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await round104SettleView(page);
    await page.click('button.tool[data-tool="point"]');
    const canvas = await page.locator('#canvas').boundingBox();
    for (let i = 0; i < 30; i++) {
      await page.mouse.click(
        canvas.x + canvas.width * (0.25 + (i % 6) * 0.065),
        canvas.y + canvas.height * (0.27 + Math.floor(i / 6) * 0.095)
      );
      await waitForInteraction(page);
    }
    assert(
      (await page.evaluate(() => state.objects.length)) === 30,
      '30 real Point clicks create 30 objects'
    );
    await page.click('#tab-objects');
    const layout = await page.evaluate(() => {
      const panel = document.getElementById('panel-objects'),
        list = document.getElementById('objectList'),
        p = panel.getBoundingClientRect(),
        r = list.getBoundingClientRect();
      return {
        rows: list.children.length,
        client: list.clientHeight,
        scroll: list.scrollHeight,
        freeBelow: p.bottom - r.bottom,
        within: r.bottom <= p.bottom + 1,
      };
    });
    assert(layout.rows === 30 && layout.within, JSON.stringify(layout));
    assert(
      layout.client > 500,
      'the list uses substantially more than the old 190px: ' + JSON.stringify(layout)
    );
    assert(
      layout.scroll <= layout.client + 1,
      '30 rows need no inner scrollbar: ' + JSON.stringify(layout)
    );
    fs.mkdirSync(testFile('round119'), { recursive: true });
    await page.locator('#side').screenshot({
      path: testFile('round119', 'objects-full-height.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 119 frozen circle centre and segment endpoint stay native and undoable', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await round104SettleView(page);
    await page.click('[data-model="disk"]');
    await page.click('button.tool[data-tool="circle"]');
    await round119ClickCanvasPoint(page, H.C(-0.2, 0.15));
    await round119ClickCanvasPoint(page, H.C(0.1, 0.15));
    await page.click('button.tool[data-tool="select"]');
    const ids = await page.evaluate(() => ({
      centre: state.objects.find((o) => o.type === 'point').id,
      circle: state.objects.find((o) => o.type === 'circle').id,
    }));
    const before = await page.evaluate((id) => {
      const r = resolve(id);
      return { centre: { ...r.center }, radius: r.radius, history: history.length };
    }, ids.circle);
    let p = await round119CanvasPoint(page, before.centre);
    await page.mouse.click(p.x, p.y, { button: 'right' });
    await page.locator('[data-ctx="delete-point-keep"]').click();
    await waitForInteraction(page);
    const frozen = await page.evaluate((id) => {
      const o = objectById(id),
        r = resolve(id);
      return {
        o,
        centre: r.center,
        radius: r.radius,
        history: history.length,
        circle: exportItems().find((x) => x.id === id)?.kind,
        centrePresent: !!objectById(o.parents[0]),
      };
    }, ids.circle);
    close(frozen.centre.x, before.centre.x, 1e-12);
    close(frozen.centre.y, before.centre.y, 1e-12);
    close(frozen.radius, before.radius, 1e-12);
    assert(
      frozen.o.type === 'circle' && frozen.circle === 'circle',
      'still an ordinary exportable circle'
    );
    assert(
      frozen.o.staticPoints[0] && !frozen.centrePresent,
      'centre position is stored on the circle'
    );
    assert(frozen.history === before.history + 1, 'keep-dependents deletion is one undo step');
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (ids) =>
          !!objectById(ids.centre) &&
          objectById(ids.circle).parents[0] === ids.centre &&
          !objectById(ids.circle).staticPoints,
        ids
      ),
      'one Undo restores the centre and link'
    );
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (id) => !objectById(objectById(id).parents[0]) && !!objectById(id).staticPoints[0],
        ids.circle
      ),
      'Redo restores frozen geometry'
    );
    fs.mkdirSync(testFile('round119'), { recursive: true });
    await page.screenshot({
      path: testFile('round119', 'circle-centre-deleted.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    p = await round119ObjectPoint(page, ids.circle, 30);
    const beforeDrag = await page.evaluate(
      (id) => ({
        centre: { ...resolve(id).center },
        radius: resolve(id).radius,
        history: history.length,
      }),
      ids.circle
    );

    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 42, p.y + 15, { steps: 8 });
    await page.mouse.up();
    await waitForInteraction(page);
    const dragged = await page.evaluate(
      (id) => ({
        centre: { ...resolve(id).center },
        radius: resolve(id).radius,
        history: history.length,
      }),
      ids.circle
    );
    assert(
      H.abs(H.sub(dragged.centre, beforeDrag.centre)) > 0.03,
      'real circle dragging moves its frozen centre'
    );
    close(dragged.radius, beforeDrag.radius, 1e-12);
    assert(dragged.history === beforeDrag.history + 1, 'a frozen-circle drag is one undo entry');
    const fixedX = page
      .locator('#inspector label')
      .filter({ hasText: 'Fixed centre x' })
      .locator('input');
    await fixedX.fill(String(dragged.centre.x + 0.015));
    await fixedX.press('Tab');
    await waitForInteraction(page);
    const fieldRead = await page.evaluate((id) => {
      const first = resolve(id),
        second = resolve(id),
        o = objectById(id);
      renderCache.clear();
      const third = resolve(id);
      return {
        first,
        second,
        third,
        o,
        stateSame: o === state.objects.find((x) => x.id === id),
        tool,
        selected: [...selected],
      };
    }, ids.circle);
    close(
      fieldRead.third.center.x,
      dragged.centre.x + 0.015,
      1e-10,
      'exact fixed-centre field edits the circle'
    );
    const radiusField = page
      .locator('#inspector label')
      .filter({ hasText: 'Exact hyperbolic radius' })
      .locator('input');
    await radiusField.fill(String(dragged.radius * 0.8));
    await radiusField.press('Tab');
    await waitForInteraction(page);
    const radiusRead = await page.evaluate((id) => resolve(id).radius, ids.circle);
    close(radiusRead, dragged.radius * 0.8, 1e-9, 'radius remains independently editable');
    await page.click('button.tool[data-tool="geodesic"]');
    await round119ClickCanvasPoint(page, H.C(-0.65, 0));
    await round119ClickCanvasPoint(page, H.C(0.65, 0));
    const axis = await page.evaluate(() => state.objects.find((o) => o.type === 'geodesic').id);
    await page.click('button.tool[data-tool="reflect"]');
    p = await round119ObjectPoint(page, ids.circle, 30);
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
    p = await round119ObjectPoint(page, axis, 20);
    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);
    const image = await page.evaluate((source) => {
      const sourceResult = resolve(source),
        o = state.objects.find((o) => o.type === 'image' && o.parents[0] === source),
        expectedCentre = transformFunction(o)(sourceResult.center),
        r = o && resolve(o.id),
        actual = r ? samplesFor(r)[0] : [];
      return (
        o && {
          kind: r.kind,
          type: o.type,
          error: Math.max(
            ...actual.map((z) => Math.abs(H.dist(z, expectedCentre) - sourceResult.radius))
          ),
        }
      );
    }, ids.circle);
    assert(
      image?.kind === 'circle' && image.type === 'image' && image.error < 1e-10,
      'the frozen circle keeps its exact hyperbolic circle geometry through an isometry: ' +
        JSON.stringify(image)
    );
    await page.click('button.tool[data-tool="segment"]');
    await round119ClickCanvasPoint(page, H.C(-0.5, -0.25));
    await round119ClickCanvasPoint(page, H.C(0.2, -0.4));
    const segment = await page.evaluate(() => {
      const s = state.objects.find((o) => o.type === 'segment');
      return { a: s.parents[0], b: s.parents[1], s: s.id };
    });
    const segmentBefore = await page.evaluate(
      (id) => ({
        from: { ...resolve(id).from },
        to: { ...resolve(id).to },
        history: history.length,
      }),
      segment.s
    );
    p = await round119CanvasPoint(page, segmentBefore.from);
    await page.mouse.click(p.x, p.y, { button: 'right' });
    await page.locator('[data-ctx="delete-point-keep"]').click();
    await waitForInteraction(page);
    const segmentFrozen = await page.evaluate(
      (id) => ({ from: resolve(id).from, to: resolve(id).to, history: history.length }),
      segment.s
    );
    close(segmentFrozen.from.x, segmentBefore.from.x, 1e-12);
    close(segmentFrozen.from.y, segmentBefore.from.y, 1e-12);
    close(segmentFrozen.to.x, segmentBefore.to.x, 1e-12);
    close(segmentFrozen.to.y, segmentBefore.to.y, 1e-12);
    assert(
      segmentFrozen.history === segmentBefore.history + 1,
      'segment endpoint deletion is one step'
    );
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        (segment) => !!objectById(segment.a) && objectById(segment.s).parents[0] === segment.a,
        segment
      ),
      'Undo restores the segment endpoint link'
    );
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    const circleExpected = await page.evaluate(
      (id) => ({ centre: { ...resolve(id).center }, radius: resolve(id).radius }),
      ids.circle
    );
    const roundTrip = await page.evaluate(
      (ids) => {
        const saved = saveText(),
          svg = exportSVG(),
          tex = tikzDocument(exportItems(), 'disk', clonePreset('plain'));
        loadScene(saved);
        return {
          circle: resolve(ids.circle),
          segment: resolve(ids.segment),
          circleObject: objectById(ids.circle),
          segmentObject: objectById(ids.segment),
          svg,
          tex,
          saved2: saveText(),
        };
      },
      { circle: ids.circle, segment: segment.s }
    );
    close(roundTrip.circle.center.x, circleExpected.centre.x, 1e-12);
    close(roundTrip.circle.center.y, circleExpected.centre.y, 1e-12);
    close(roundTrip.circle.radius, circleExpected.radius, 1e-12);
    close(roundTrip.segment.from.x, segmentFrozen.from.x, 1e-12);
    assert(
      roundTrip.circleObject.type === 'circle' && roundTrip.circleObject.staticPoints[0],
      'JSON keeps the native circle and frozen data'
    );
    assert(
      roundTrip.segmentObject.type === 'segment' && roundTrip.segmentObject.staticPoints[0],
      'JSON keeps the native segment endpoint'
    );
    assert(
      roundTrip.svg.includes(ids.circle) && roundTrip.svg.includes(segment.s),
      'SVG includes both frozen constructions'
    );
    assert(
      roundTrip.tex.includes(ids.circle) && roundTrip.tex.includes(segment.s),
      'TikZ includes both frozen constructions'
    );
    assert(roundTrip.saved2.includes('staticPoints'), 'frozen data survives a second JSON save');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 119 frozen geodesic and polygon data survive point deletion', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    const result = await page.evaluate(() => {
      const a = HyperFig.constructPoint(H.C(-0.5, -0.2)),
        b = HyperFig.constructPoint(H.C(0.3, -0.4)),
        c = HyperFig.constructPoint(H.C(0.1, 0.35)),
        geodesic = newObject('geodesic', { parents: [a.id, b.id] }),
        polygon = newObject('polygon', { parents: [a.id, b.id, c.id] }),
        measure = newObject('measure', { parents: [a.id, b.id], show: true }),
        rotation = newObject('isometry', { parents: [a.id], mode: 'rotate', angle: H.Num(0.73) }),
        probe = H.C(0.17, 0.13),
        before = {
          geo: JSON.parse(JSON.stringify(resolve(geodesic.id))),
          polygon: JSON.parse(JSON.stringify(resolve(polygon.id))),
          measure: resolve(measure.id).data.value,
          rotation: ISO.apply(resolve(rotation.id).transform, probe),
        },
        snapshotBefore = snapshot(),
        deleted = deletePointKeepDependents(a.id),
        after = {
          geo: JSON.parse(JSON.stringify(resolve(geodesic.id))),
          polygon: JSON.parse(JSON.stringify(resolve(polygon.id))),
          measure: resolve(measure.id).data.value,
          rotation: ISO.apply(resolve(rotation.id).transform, probe),
        };
      undo();
      return {
        deleted,
        sameGeo: JSON.stringify(before.geo) === JSON.stringify(after.geo),
        samePolygon: JSON.stringify(before.polygon) === JSON.stringify(after.polygon),
        sameMeasure: Math.abs(before.measure - after.measure),
        sameRotation: H.abs(H.sub(before.rotation, after.rotation)),
        restored:
          JSON.parse(snapshotBefore).objects.length === state.objects.length &&
          geodesic.parents[0] === a.id &&
          polygon.parents[0] === a.id,
      };
    });
    assert(
      result.deleted && result.sameGeo && result.samePolygon,
      'geodesic and polygon retain exactly the same fixed endpoints and vertices: ' +
        JSON.stringify(result)
    );
    assert(
      result.sameMeasure < 1e-12 && result.sameRotation < 1e-12,
      'frozen parents retain the measured distance and point-defined isometry: ' +
        JSON.stringify(result)
    );
    assert(result.restored, 'one Undo restores the shared point and every polygon/geodesic link');
    const extended = await page.evaluate(() => {
      const a = HyperFig.constructPoint(H.C(-0.55, 0.2)),
        b = HyperFig.constructPoint(H.C(-0.2, 0.3)),
        segment = newObject('segment', { parents: [a.id, b.id] }),
        expected = { ...resolve(segment.id).from };
      deletePointKeepDependents(a.id);
      const extended = extendObjectToGeodesic(segment.id),
        result = resolve(extended.id);
      return { from: result.from, expected };
    });
    close(
      extended.from.x,
      extended.expected.x,
      1e-12,
      'a frozen segment extends to a geodesic with its fixed endpoint intact'
    );
    close(extended.from.y, extended.expected.y, 1e-12);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 119 real stick-figure point editing has hidden exports and exact reflections', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await round104SettleView(page);
    await round118Place(page, 'stick');
    const setup = await page.evaluate(() => {
      const g = state.objects.find((o) => o.figureKind === 'stick'),
        points = g.parents.map(objectById).filter((o) => o.type === 'point'),
        spine = g.parents.map(objectById).find((o) => o.type === 'segment'),
        head = g.parents.map(objectById).find((o) => o.type === 'circle');
      return {
        group: g.id,
        fingers: g.figureOrientation[0],
        points: points.length,
        spine: spine.id,
        head: head.id,
      };
    });
    const original = await page.evaluate((id) => ({ ...resolve(id).point }), setup.fingers);
    let p = await round119ObjectPoint(page, setup.spine, 20);
    await page.mouse.dblclick(p.x, p.y);
    await waitForInteraction(page);
    await waitForState(
      page,
      (setup) =>
        figureEditingGroup === setup.group &&
        document.querySelectorAll('[data-edit-handle]').length >= setup.points &&
        setup.points > 8,
      setup,
      'double-click reveals every defining point as a canvas-only handle',
      (setup) => ({
        figureEditingGroup,
        handles: document.querySelectorAll('[data-edit-handle]').length,
        required: setup.points,
      })
    );
    assert(
      await page.evaluate(
        (group) =>
          [...groupDescendants(group)]
            .map(objectById)
            .filter((o) => o.type === 'point')
            .every((o) => !o.visible),
        setup.group
      ),
      'stored defining points remain hidden'
    );
    const activeExport = await page.evaluate(() => ({
      svg: exportSVG(),
      tex: tikzDocument(exportItems(), 'disk', clonePreset('plain')),
    }));
    assert(
      !activeExport.svg.includes('data-edit-handle') && !activeExport.tex.includes('edit-handle'),
      'exports omit handles even while point-edit mode is active'
    );
    fs.mkdirSync(testFile('round119'), { recursive: true });
    await page.screenshot({
      path: testFile('round119', 'stick-edit-mode.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    const headBefore = await page.evaluate(
      (id) => ({
        point: { ...resolve(id).center },
        radius: resolve(id).radius,
        history: history.length,
      }),
      setup.head
    );
    // Use the head's defining handle, not an arc sample next to the raised arm.
    const headHandle = await page.evaluate((id) => objectById(id).parents[0], setup.head);
    p = await round119ObjectPoint(page, headHandle);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 20, p.y - 10, { steps: 8 });
    await page.mouse.up();
    await waitForInteraction(page);
    const headMoved = await page.evaluate(
      (id) => ({
        point: { ...resolve(id).center },
        radius: resolve(id).radius,
        history: history.length,
      }),
      setup.head
    );
    assert(
      H.abs(H.sub(headMoved.point, headBefore.point)) > 0.01,
      'dragging the head circle moves its hidden centre point'
    );
    close(headMoved.radius, headBefore.radius, 1e-12);
    assert(
      headMoved.history === headBefore.history + 1,
      'the head-circle drag is one history entry'
    );
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    close(await page.evaluate((id) => resolve(id).center.x, setup.head), headBefore.point.x, 1e-12);
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    const historyBeforeDrag = await page.evaluate(() => history.length);
    p = await round119ObjectPoint(page, setup.fingers);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    // Move the hand outward from the head, rather than into a neighbouring handle.
    const dx = await page.evaluate(
      ({ fingers, head }) => (resolve(fingers).point.x >= resolve(head).center.x ? 45 : -45),
      { fingers: setup.fingers, head: setup.head }
    );
    await page.mouse.move(p.x + dx, p.y + 20, { steps: 8 });
    await page.mouse.up();
    await waitForInteraction(page);
    const moved = await page.evaluate(
      (id) => ({ point: { ...resolve(id).point }, history: history.length }),
      setup.fingers
    );
    assert(H.abs(H.sub(moved.point, original)) > 0.02, 'the hand joint follows a real drag');
    assert(moved.history === historyBeforeDrag + 1, 'joint drag is one history entry');
    const attached = await page.evaluate((id) => {
      const limb = state.objects.find((o) => o.type === 'segment' && o.parents.includes(id));
      return limb && { id: limb.id, from: resolve(limb.id).from, to: resolve(limb.id).to };
    }, setup.fingers);
    assert(
      attached &&
        (H.abs(H.sub(attached.from, moved.point)) < 1e-12 ||
          H.abs(H.sub(attached.to, moved.point)) < 1e-12),
      'the attached limb follows live hyperbolic geometry'
    );
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    close(await page.evaluate((id) => resolve(id).point.x, setup.fingers), original.x, 1e-12);
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    close(await page.evaluate((id) => resolve(id).point.x, setup.fingers), moved.point.x, 1e-12);
    p = await round119ObjectPoint(page, setup.fingers);

    await page.mouse.click(p.x, p.y);
    await waitForInteraction(page);

    const historyBeforeDelete = await page.evaluate(() => history.length);
    await page.keyboard.press('Delete');
    await waitForInteraction(page);
    const deletion = await page.evaluate(
      (setup) => ({
        fingerPresent: !!objectById(setup.fingers),
        groupPresent: !!objectById(setup.group),
        limbs: state.objects
          .filter((o) => o.type === 'segment' && o.parents.includes(setup.fingers))
          .map((o) => o.id),
        editGroup: figureEditingGroup,
        selected: [...selected],
        groupExists: !!objectById(setup.group),
        objects: state.objects
          .filter((o) => o.type === 'group')
          .map((o) => ({ id: o.id, parents: o.parents.length })),
      }),
      setup
    );
    assert(
      deletion.fingerPresent === false && deletion.groupPresent && deletion.limbs.length === 0,
      'Delete removes only the selected joint and its attached limb: ' + JSON.stringify(deletion)
    );
    assert(
      (await page.evaluate(() => history.length)) === historyBeforeDelete + 1,
      'joint delete is one history entry'
    );
    await page.keyboard.press('Control+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate((id) => !!objectById(id), setup.fingers),
      'Undo restores the deleted joint'
    );
    await page.keyboard.press('Control+Shift+z');
    await waitForInteraction(page);
    assert(
      await page.evaluate((id) => !objectById(id), setup.fingers),
      'Redo removes the joint again'
    );
    await page.keyboard.press('Escape');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        () => !figureEditingGroup && !document.querySelector('[data-edit-handle]'),
        'Escape hides every canvas handle'
      )
    );
    await page.screenshot({
      path: testFile('round119', 'stick-after-edit.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    const exported = await page.evaluate((group) => {
      const svg = exportSVG(),
        tex = tikzDocument(exportItems(), 'disk', clonePreset('plain'));
      return {
        svg,
        tex,
        points: [...groupDescendants(group)]
          .map(objectById)
          .filter((o) => o.type === 'point')
          .map((o) => ({ id: o.id, visible: o.visible })),
        texNoHandles: !tex.includes('edit-handle'),
      };
    }, setup.group);
    assert(
      !exported.svg.includes('data-edit-handle') && exported.texNoHandles,
      'SVG and TikZ exclude edit handles'
    );
    assert(
      exported.points.every((p) => !p.visible),
      'the stored point visibility is unchanged'
    );
    await page.click('button.tool[data-tool="geodesic"]');
    await round119ClickCanvasPoint(page, H.C(-0.65, 0));
    await round119ClickCanvasPoint(page, H.C(0.65, 0));
    const axis = await page.evaluate(() => state.objects.find((o) => o.type === 'geodesic').id);
    const reflectionResult = await page.evaluate(
      ({ axis, group }) => {
        const reflection = newObject('isometry', { parents: [axis], mode: 'reflect', label: 'r' });
        return { id: reflection.id, images: applySelection([group], reflection.id, 'copy').length };
      },
      { axis, group: setup.group }
    );
    assert(
      reflectionResult.images > 10,
      'the grouped isometry copies the complete edited figure through the ordinary core operation'
    );
    await waitForInteraction(page);
    const reflected = await page.evaluate((group) => {
      const sources = [...groupDescendants(group)]
          .map(objectById)
          .filter((o) => o.type === 'point'),
        pairs = sources.map((o) => {
          const im = state.objects.find((im) => im.type === 'image' && im.parents[0] === o.id),
            target = im && resolve(im.id).point;
          return {
            source: o.id,
            error:
              target && H.abs(H.sub(target, H.C(resolve(o.id).point.x, -resolve(o.id).point.y))),
          };
        });
      return {
        pairs,
        originalGroup: objectById(group)?.figureKind === 'stick',
        figurePoints: sources.length,
      };
    }, setup.group);
    assert(
      reflected.originalGroup,
      'the original edited figure remains one group after applying the isometry'
    );
    assert(
      reflected.pairs.length && reflected.pairs.every((p) => p.error !== null && p.error < 1e-10),
      'every edited defining point matches its exact reflected counterpart: ' +
        JSON.stringify(reflected.pairs)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round120Launch() {
  const result = await round107Launch();
  const helperSetting = await result.page.evaluate(() => appSettings.helperPoints);
  assert(
    helperSetting === 'hidden',
    'fresh scenes default to hidden helpers, got ' + helperSetting
  );
  return result;
}

export async function round120NewScene(page) {
  page.once('dialog', (dialog) => dialog.accept());
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  await waitForInteraction(page);
}

export async function round120CanvasPoint(page, z) {
  return page.evaluate((z) => {
    const p = toScreen(z),
      r = document.getElementById('canvas').getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, z);
}

export async function round120ClickModel(page, z) {
  const p = await round120CanvasPoint(page, z);
  await page.mouse.click(p.x, p.y);
  await waitForInteraction(page);
}

export async function round120ObjectPoint(page, id, index = 24) {
  return page.evaluate(
    ({ id, index }) => {
      const r = resolve(id),
        z = r.point || samplesFor(r)[0][index],
        p = toScreen(z),
        rect = document.getElementById('canvas').getBoundingClientRect();
      return { x: rect.left + p.x, y: rect.top + p.y };
    },
    { id, index }
  );
}

export async function round120Shot(page, name, target = '#canvasWrap') {
  fs.mkdirSync(testFile('round120'), { recursive: true });
  await page.locator(target).screenshot({
    path: testFile('round120', name + '.jpg'),
    type: 'jpeg',
    quality: 80,
  });
}
