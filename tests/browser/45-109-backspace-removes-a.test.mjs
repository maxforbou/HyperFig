import { C, H, ISO, assert, close, geo, path, round104SettleView, test, waitForInteraction } from '../lib/harness.mjs';
import { round107Launch } from './45-105-one-tiling-button.test.mjs';

test('Round 109 Backspace removes a pending vertex without losing polygon history', async () => {
  const { browser, page, errors } = await round107Launch();
  const triangle = [
    [-0.45, -0.25],
    [0.2, -0.3],
    [0.3, 0.25],
  ];
  const clickModel = async (z, button = 'left') => {
    const p = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        s = toScreen(H.C(...z));
      return { x: r.left + s.x, y: r.top + s.y };
    }, z);
    await page.mouse.click(p.x, p.y, { button });
    await waitForInteraction(page);
  };
  const reset = async ({ existing = null, reuse = null } = {}) => {
    const ids = await page.evaluate(
      ({ existing, reuse }) => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        history = [];
        future = [];
        steps = [];
        polygonCreatedPoints = [];
        polygonUndoContext = null;
        selected = new Set();
        closeContextMenu();
        renderCache.clear();
        setPolygonMode('vertices');
        setTool('polygon');
        let original = null;
        if (existing) original = fr.constructPoint(H.C(...existing));
        const old = reuse ? fr.constructPoint(H.C(...reuse)) : null;
        if (original) selected = new Set([original.id]);
        fitView();
        fr.render();
        return { original: original?.id || null, old: old?.id || null };
      },
      { existing, reuse }
    );
    await waitForInteraction(page);
    return ids;
  };
  const pending = () =>
    page.evaluate(() => ({
      steps: [...steps],
      points: state.objects.filter((o) => o.type === 'point').map((o) => o.id),
      polygons: state.objects.filter((o) => o.type === 'polygon').length,
      history: history.length,
      future: future.length,
      missing: steps.filter((id) => !objectById(id)),
    }));
  try {
    await reset();
    await clickModel(triangle[0]);
    await clickModel(triangle[1]);
    const beforeThird = await page.evaluate(() => snapshot());
    await clickModel(triangle[2]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 2);
    assert(
      (await pending()).points.length === 2 && !(await page.evaluate(() => objectById('o3'))),
      'Backspace removes the third pending vertex and its newly created point'
    );
    assert(
      (await page.evaluate(() => snapshot())) === beforeThird,
      'Backspace restores the scene exactly as it was before that click'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => state.objects.filter((o) => o.type === 'point').length === 1);
    assert(
      (await pending()).steps.length === 1,
      'ordinary undo keeps only the valid first pending vertex'
    );
    await page.keyboard.press('Control+Shift+z');
    await page.waitForFunction(() => state.objects.filter((o) => o.type === 'point').length === 2);
    assert(
      (await pending()).missing.length === 0 && (await pending()).steps.length === 2,
      'undo and redo retain valid pending IDs without recreating orphan points'
    );
    await clickModel(triangle[2], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    assert(
      await page.evaluate(() => {
        const polygon = state.objects.find((o) => o.type === 'polygon');
        return (
          polygon.parents.length === 3 &&
          steps.length === 0 &&
          !document.getElementById('contextMenu')
        );
      }),
      'Backspace followed by right-click completion creates a correct triangle'
    );

    const reusable = await reset({ reuse: [0.4, -0.25] });
    for (const z of triangle) await clickModel(z);
    await clickModel([0.4, -0.25]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 3);
    assert(
      await page.evaluate((id) => !!objectById(id), reusable.old),
      'Backspace preserves a point which existed before the click'
    );

    await reset();
    await clickModel(triangle[0]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () =>
        steps.length === 0 &&
        state.objects.length === 0 &&
        document.getElementById('toolInstruction').textContent.includes('Polygon cancelled')
    );
    assert(!errors.length, errors.join(' | '));

    const selectedScene = await reset({ existing: null });
    await page.evaluate(() => {
      const fr = HyperFig,
        a = fr.constructPoint(H.C(-0.6, -0.1)),
        b = fr.constructPoint(H.C(0.6, -0.1)),
        geo = fr.newObject('geodesic', { parents: [a.id, b.id] });
      selected = new Set([geo.id]);
      fitView();
      fr.render();
      window.__protectedObject = geo.id;
    });
    for (const z of triangle) await clickModel(z);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 2);
    assert(
      await page.evaluate(() => !!objectById(window.__protectedObject)),
      'Backspace during a polygon does not delete the object selected beforehand'
    );

    const selectedId = await page.evaluate(() => {
      setTool('select');
      const p = HyperFig.constructPoint(H.C(0.1, 0.3));
      selected = new Set([p.id]);
      steps = [];
      HyperFig.render();
      return p.id;
    });
    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), selectedId);
    assert(true, 'with no polygon in progress, ordinary selection deletion is unchanged');

    await reset();
    await clickModel(triangle[0]);
    const compact = await page.evaluate(() => {
      const strip = document.getElementById('toolStrip');
      return {
        mentionsBackspace: nextToolInstruction().includes('Backspace removes last'),
        noOverflow: strip.scrollWidth <= strip.clientWidth,
        viewport: innerWidth,
      };
    });
    assert(
      compact.mentionsBackspace && compact.noOverflow && compact.viewport === 1024,
      JSON.stringify(compact)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 Backspace preserves committed edits after polygon vertices', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z, button = 'left') => {
    const p = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        s = toScreen(H.C(...z));
      return { x: r.left + s.x, y: r.top + s.y };
    }, z);
    await page.mouse.click(p.x, p.y, { button });
    await waitForInteraction(page);
  };
  try {
    await page.evaluate(() => {
      HyperFig.state.objects = [];
      HyperFig.state.nextId = 1;
      history = [];
      future = [];
      steps = [];
      polygonCreatedPoints = [];
      polygonUndoContext = null;
      setPolygonMode('vertices');
      setTool('polygon');
      fitView();
      HyperFig.render();
    });
    await waitForInteraction(page);
    for (const z of [
      [-0.4, -0.2],
      [0.35, -0.25],
    ])
      await clickModel(z);
    const ids = await page.evaluate(() => ({
      first: state.objects[0].id,
      second: state.objects[1].id,
    }));
    await page.evaluate((id) => {
      HyperFig.selected = new Set([id]);
      HyperFig.updateInspector();
    }, ids.first);
    await round104SettleView(page);
    const label = page.locator('#inspector > label:first-child input');
    await label.fill('Q');
    await page.waitForFunction(
      () => document.querySelector('#inspector > label:first-child input')?.value === 'Q'
    );
    await label.press('Tab');
    await page.waitForFunction((id) => objectById(id).label === 'Q', ids.first);
    assert((await page.evaluate(() => history.length)) === 3, 'the rename is a committed edit');

    const centreBefore = await page.evaluate(() => history.length);
    await page.locator('#centreSelectionBtn').click();
    await page.waitForFunction(
      (before) => history.length > before && !centreAnimation,
      centreBefore
    );
    assert(
      await page.evaluate(() => objectById(state.objects[0].id).label === 'Q'),
      'Centre on selection commits without altering the rename'
    );

    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), ids.second);
    assert(
      await page.evaluate(
        (id) => objectById(id).label === 'Q' && steps.length === 1 && future.length === 0,
        ids.first
      ),
      'the other edit survives and Backspace deletes the point without leaving an orphan'
    );
    const centro = await page.evaluate(() => ({ ...state.view.motion }));
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id) !== null, ids.second);
    assert(
      await page.evaluate(
        ({ first, second, motion }) => {
          const a = objectById(first);
          return (
            a.label === 'Q' &&
            steps.length === 2 &&
            steps[0] === first &&
            steps[1] === second &&
            state.objects.every((o) => o.type === 'point' || !o.parents.includes(second)) &&
            JSON.stringify(state.view.motion) === JSON.stringify(motion)
          );
        },
        { first: ids.first, second: ids.second, motion: centro }
      ),
      'undo restores the point and pending prefix while retaining the rename and view change'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 Backspace keeps edit identity when history is capped', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z) => {
    const q = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        p = toScreen(H.C(...z));
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  };
  try {
    await page.evaluate(() => {
      HyperFig.state.objects = [];
      HyperFig.state.nextId = 1;
      history = [];
      future = [];
      steps = [];
      polygonCreatedPoints = [];
      polygonUndoContext = null;
      setTool('point');
      fitView();
      HyperFig.render();
    });
    await clickModel([-0.45, 0.2]);
    await page.evaluate(() => {
      for (let i = 0; i < 110; i++) {
        const before = snapshot();
        state.objects[0].label = 'L' + i;
        commit(before);
      }
    });
    assert(
      (await page.evaluate(() => history.length)) === 100,
      'the fixture is at the 100-entry history cap'
    );
    await page.click('[data-tool="polygon"]');
    await waitForInteraction(page);
    const vertices = [
      [-0.4, -0.2],
      [0.35, -0.25],
    ];
    for (const z of vertices) await clickModel(z);
    const ids = await page.evaluate(() => ({
      original: state.objects.find((o) => o.label === 'L109').id,
      first: steps[0],
      second: steps[1],
    }));
    await page.evaluate((id) => {
      HyperFig.selected = new Set([id]);
      HyperFig.updateInspector();
    }, ids.original);
    const label = page.locator('#inspector > label:first-child input');
    await label.fill('Q');
    await label.press('Tab');
    await page.waitForFunction(
      (id) => objectById(id).label === 'Q' && history.length === 100,
      ids.original
    );
    await page.locator('#tab-selection').click();
    await page.waitForFunction(() => !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), ids.second);
    assert(
      await page.evaluate(
        ({ original, first, second }) =>
          objectById(original).label === 'Q' &&
          steps.length === 1 &&
          steps[0] === first &&
          !objectById(second) &&
          future.length === 0,
        ids
      ),
      'the cap does not make Backspace undo the rename or leave an orphan point'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id) !== null, ids.second);
    assert(
      await page.evaluate(
        ({ original, first, second }) =>
          objectById(original).label === 'Q' &&
          steps.length === 2 &&
          steps[0] === first &&
          steps[1] === second,
        ids
      ),
      'undo restores the deleted point and prefix while retaining the rename'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round110Screen(page, z, button = null) {
  const q = await page.evaluate((z) => {
    const r = document.getElementById('canvas').getBoundingClientRect(),
      p = toScreen(H.C(...z));
    return { x: r.left + p.x, y: r.top + p.y };
  }, z);
  await page.mouse.move(q.x, q.y);
  if (button) {
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  }
  return q;
}

export async function round110AtObject(page, id, button = null) {
  const q = await page.evaluate((id) => {
    const r = document.getElementById('canvas').getBoundingClientRect(),
      p = toScreen(worldResult(resolve(id)).point);
    return { x: r.left + p.x, y: r.top + p.y };
  }, id);
  await page.mouse.move(q.x, q.y);
  if (button) {
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  }
  return q;
}

export async function round110Reset(page, model = 'disk') {
  await page.evaluate((model) => {
    HyperFig.state.objects = [];
    HyperFig.state.nextId = 1;
    HyperFig.state.view.model = model;
    delete HyperFig.state.view.motion;
    history = [];
    future = [];
    steps = [];
    selected = new Set();
    polygonCreatedPoints = [];
    polygonUndoContext = null;
    pastePlacement = null;
    trimSession = null;
    closeContextMenu();
    renderCache.clear();
    setTool('select');
    fitView();
    HyperFig.render();
  }, model);
  await waitForInteraction(page);
}

export function round110Sources(page) {
  return page.evaluate(() => {
    const fr = HyperFig,
      a = fr.constructPoint(H.C(-0.35, -0.2)),
      b = fr.constructPoint(H.C(0.4, -0.15)),
      c = fr.constructPoint(H.C(0.05, 0.35)),
      p = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
    fr.selected = new Set([p.id]);
    fr.render();
    return {
      polygon: p.id,
      points: p.parents,
      coordinates: p.parents.map((id) => resolve(id).point),
      snapshot: snapshot(),
    };
  });
}

export async function round110CopyTriangle(page, target) {
  await page.keyboard.press('Control+c');
  await round110Screen(page, target);
  await page.keyboard.press('Control+v');
  await page.waitForFunction(() => !!pastePlacement);
}

export function round110Lengths(page, ids) {
  return page.evaluate(
    (ids) =>
      ids.map((id, i) => {
        const a = resolve(id).point,
          b = resolve(ids[(i + 1) % ids.length]).point;
        return H.dist(a, b);
      }),
    ids
  );
}

export function round110MappedPoints(page, coordinates) {
  return page.evaluate((coordinates) => {
    const t = diskTranslation(pastePlacement.reference, pastePlacement.cursor);
    return coordinates.map((z) => ISO.apply(t, z));
  }, coordinates);
}

export function round110PointError(page, ids, expected) {
  return page.evaluate(
    ({ ids, expected }) =>
      Math.max(
        ...ids.map((id, i) => {
          const p = resolve(id).point;
          return H.dist(p, expected[i]);
        })
      ),
    { ids, expected }
  );
}

test('Round 110 Shift+C recentres at the pointer and keeps construction state', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const point = await page.evaluate(() => HyperFig.constructPoint(H.C(-0.45, 0.1)).id);
    await round110Screen(page, [-0.45, 0.1]);
    const before = await page.evaluate(() => JSON.stringify(state.view.motion || null));
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    const centred = await page.evaluate((id) => {
      const s = toScreen(worldResult(resolve(id)).point),
        c = toScreen(H.C());
      return {
        distance: Math.hypot(s.x - c.x, s.y - c.y),
        history: history.length,
        message: document.getElementById('message').textContent,
      };
    }, point);
    assert(
      centred.distance < 1,
      'Shift+C places the point at the view centre: ' + JSON.stringify(centred)
    );
    assert(centred.message === 'Centred on the cursor.', 'Shift+C identifies its cursor target');
    assert(centred.history > 0, 'centring commits one undoable change');
    await page.keyboard.press('Control+z');
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion || null))) === before,
      'one undo restores the previous view motion'
    );

    await page.evaluate(() => {
      setPolygonMode('vertices');
      setTool('polygon');
    });
    for (const z of [
      [-0.45, -0.2],
      [0.4, -0.2],
    ])
      await round110Screen(page, z, 'left');
    await round110Screen(page, [0.05, -0.3], null);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    assert(
      (await page.evaluate(() => steps.length)) === 2,
      'two polygon vertices survive recentring'
    );
    await round110Screen(page, [0.05, 0.3], 'left');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    const third = await page.evaluate(() => {
      const p = state.objects.find((o) => o.type === 'polygon').parents[2];
      return resolve(p).point;
    });
    assert(
      Math.hypot(third.x - 0.05, third.y - 0.3) < 0.005,
      'the third vertex lands at the visible clicked spot'
    );

    await round110Reset(page);
    await round110Screen(page, [1, 0]);
    const boundaryBefore = await page.evaluate(() => JSON.stringify(state.view.motion || null));
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() =>
      document.getElementById('toolInstruction').textContent.includes('inside the boundary')
    );
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion || null))) === boundaryBefore,
      'a boundary pointer makes no view motion'
    );
    await round110Screen(page, [-0.3, 0]);
    await page.keyboard.press('c');
    await page.waitForFunction(() => tool === 'circle', 'plain C still selects Circle');
    const input = await page.evaluate(() => {
      const p = HyperFig.constructPoint(H.C(0.2, 0.1));
      HyperFig.selected = new Set([p.id]);
      HyperFig.updateInspector();
      return p.id;
    });
    await round104SettleView(page);
    const field = page.locator('#inspector > label:first-child input');
    await field.fill('ab');
    await page.waitForFunction(
      () => document.querySelector('#inspector > label:first-child input')?.value === 'ab'
    );
    await field.press('Shift+C');
    await page.waitForFunction(
      () => document.querySelector('#inspector > label:first-child input')?.value === 'abC'
    );
    assert((await field.inputValue()) === 'abC', 'Shift+C in a text field types C');

    for (const model of ['halfplane', 'band']) {
      await round110Reset(page, model);
      const id = await page.evaluate(() => HyperFig.constructPoint(H.C(-0.3, 0.2)).id);
      const base = await page.evaluate(() => sceneMotion());
      const target = await page.evaluate((id) => sceneMotionPoint(resolve(id).point), id);
      await round110AtObject(page, id);
      await page.keyboard.press('Shift+C');
      await page.waitForFunction(() => !centreAnimation);
      const expected = await page.evaluate(
        ({ base, target }) => ({ a: diskTranslation(target, H.C()), base }),
        { base, target }
      );
      const actual = await page.evaluate(() => state.view.motion);
      const matrixError = Math.max(
        Math.abs(actual.a.x - expected.a.a.x),
        Math.abs(actual.a.y - expected.a.a.y),
        Math.abs(actual.b.x - expected.a.b.x),
        Math.abs(actual.b.y - expected.a.b.y)
      );
      assert(matrixError < 0.001, `${model}: cursor recentring matches the selection centre`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 CTRL/Cmd+V places a ghost at the pointer and commits once', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const source = await round110Sources(page);
    const before = source;
    await page.keyboard.press('Control+Shift+C');
    assert(
      await page.evaluate((id) => readClipboard().selected.includes(id), before.polygon),
      'Ctrl/Cmd+Shift+C keeps its existing copy behaviour'
    );
    const original = await round110Lengths(page, before.points);
    await page.evaluate(() => setTool('point'));
    await round110CopyTriangle(page, [0.1, -0.1]);
    await round110Screen(page, [0.35, -0.25]);
    assert(
      (await page.evaluate(() => !!pastePlacement)) &&
        (await page.evaluate(() =>
          Math.hypot(pastePlacement.cursor.x - 0.35, pastePlacement.cursor.y + 0.25)
        )) < 1e-5,
      'the ghost follows the raw pointer without snapping'
    );
    const placedExpected = await round110MappedPoints(page, source.coordinates);
    await round110Screen(page, [0.35, -0.25], 'left');
    await page.waitForFunction(
      (sourceId) =>
        !pastePlacement && state.objects.some((o) => o.type === 'polygon' && o.id !== sourceId),
      before.polygon
    );
    const pasted = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return {
        id: p.id,
        points: p.parents,
        centre: centreTarget(p.parents),
        selected: [...selected],
        history: history.length,
        tool,
      };
    });
    const lengths = await round110Lengths(page, pasted.points);
    for (let i = 0; i < original.length; i++)
      assert(Math.abs(original[i] - lengths[i]) < 1e-9, `triangle side ${i} stays congruent`);
    assert(
      (await round110PointError(page, pasted.points, placedExpected)) < 1e-9,
      'the source reference centroid is carried to the pointer without distorting the copy'
    );
    assert(
      pasted.selected.includes(pasted.id) && pasted.tool === 'point',
      'the copy is selected and the previous tool is restored'
    );
    await page.keyboard.press('Control+z');
    assert(
      (await page.evaluate(() => snapshot())) === source.snapshot,
      'one undo removes the whole paste'
    );

    await round110CopyTriangle(page, [-0.15, -0.2]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot());
        const before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'Escape restores the scene objects and parameters'
    );

    await round110CopyTriangle(page, [-0.25, -0.2]);
    await round110Screen(page, [-0.25, -0.2], 'right');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot()),
          before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'right-click restores the original objects and parameters'
    );
    assert(!(await page.locator('#contextMenu').count()), 'right-click cancellation opens no menu');

    const baselineHistory = await page.evaluate(() => ({
      history: [...history],
      future: [...future],
      motion: JSON.stringify(state.view.motion || null),
    }));
    await round110CopyTriangle(page, [0.1, 0.1]);
    await page.click('[data-tool="circle"]');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot()),
          before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'a tool change restores the original objects and parameters'
    );
    const unchangedCancelState = await page.evaluate(() => ({
      history: [...history],
      future: [...future],
      motion: JSON.stringify(state.view.motion || null),
    }));
    assert(
      JSON.stringify(unchangedCancelState) === JSON.stringify(baselineHistory),
      'tool-change cancellation also preserves history and view motion'
    );

    await round110Reset(page);
    const inPlaceSource = await round110Sources(page);
    await page.keyboard.press('Control+Shift+C');
    await page.click('#menuBtn-edit');
    await page.click('#pastePlaceBtn');
    await page.waitForFunction(
      () => !pastePlacement && state.objects.filter((o) => o.type === 'polygon').length > 1
    );
    const inPlace = await page.evaluate((sourceId) => {
      const copy = state.objects.filter((o) => o.type === 'polygon' && o.id !== sourceId).at(-1);
      return { id: copy.id, points: copy.parents };
    }, inPlaceSource.polygon);
    assert(
      JSON.stringify(await round110Lengths(page, inPlace.points)) === JSON.stringify(original),
      'Paste in place retains the original triangle sides'
    );
    await page.click('#menuBtn-edit');
    await page.locator('#pasteBtn').click();
    await page.waitForFunction(() => !!pastePlacement);
    await page.mouse.click(550, 350);
    await page.waitForFunction(
      () => !pastePlacement && state.objects.filter((o) => o.type === 'polygon').length > 2
    );
    const menuPaste = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return { id: p.id, points: p.parents };
    });
    assert(
      (await round110Lengths(page, menuPaste.points)).every(
        (v, i) => Math.abs(v - original[i]) < 1e-9
      ),
      'menu Paste at cursor completes its ghost placement: ' +
        JSON.stringify({ source: original, pasted: await round110Lengths(page, menuPaste.points) })
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 paste respects view motion and ideal points', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const movedSource = await round110Sources(page);
    await round110Screen(page, [-0.35, -0.2]);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    await round110CopyTriangle(page, [-0.15, -0.05]);
    await round110Screen(page, [0.4, 0.2]);
    const movedExpected = await round110MappedPoints(page, movedSource.coordinates);
    await round110Screen(page, [0.4, 0.2], 'left');
    await page.waitForFunction(() => !pastePlacement);
    const moved = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return {
        points: p.parents,
        centre: centreTarget(p.parents),
        ideal: p.parents.map((id) => objectById(id).ideal),
      };
    });
    assert(
      (await round110PointError(page, moved.points, movedExpected)) < 1e-9,
      'the source reference centroid remains under the pointer after view motion'
    );

    await round110Reset(page);
    const ideal = await page.evaluate(() => {
      const fr = HyperFig,
        a = fr.constructPoint(H.C(-0.4, -0.2)),
        b = fr.constructPoint(H.C(0.35, -0.25)),
        c = fr.constructPoint(H.C(0, 1), true),
        p = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
      fr.selected = new Set([p.id]);
      fr.render();
      return c.id;
    });
    await round110CopyTriangle(page, [0.05, -0.15]);
    await round110Screen(page, [0.05, -0.15], 'left');
    await page.waitForFunction(() => !pastePlacement);
    const copiedIdeal = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'point' && o.ideal);
      return p.map((o) => ({ ideal: o.ideal, radius: H.abs(resolve(o.id).point) }));
    });
    assert(
      copiedIdeal.length > 0 && copiedIdeal.every((p) => p.ideal && Math.abs(p.radius - 1) < 1e-7),
      'ideal points remain ideal after placement'
    );

    await round110Reset(page);
    await round110Screen(page, [-0.4, 0]);
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => history.length === 0);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 Shift+C preserves Backspace history and view motion', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    await page.evaluate(() => {
      setPolygonMode('vertices');
      setTool('polygon');
    });
    for (const z of [
      [-0.4, -0.2],
      [0.35, -0.25],
    ])
      await round110Screen(page, z, 'left');
    await round110Screen(page, [0.0, 0.2]);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    const motion = await page.evaluate(() => JSON.stringify(state.view.motion));
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'point').length === 1 && steps.length === 1
    );
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion))) === motion,
      'Backspace removes the last vertex without undoing recentring'
    );
    assert(
      (await page.evaluate(() => steps.length)) === 1,
      'one pending vertex remains after Backspace'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 Move plane exits replace only their own status message', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    const turnOn = async () => {
      await page.click('#movePlaneBtn');
      await page.waitForFunction(
        () =>
          movePlaneActive &&
          document.getElementById('message').textContent.startsWith('Move plane is on.')
      );
    };
    const expectOff = async (path) => {
      await page.waitForFunction(() => !movePlaneActive);
      assert(
        !(await page.locator('#message').textContent()).includes('Move plane is on'),
        path + ' leaves no Move plane is on message'
      );
      assert(
        (await page.locator('#message').textContent()) === 'Move plane off.',
        path + ' writes a short off message'
      );
    };
    await turnOn();
    await page.click('#movePlaneBtn');
    await expectOff('the button');
    await turnOn();
    await page.keyboard.press('Escape');
    await expectOff('Escape');
    await turnOn();
    await page.click('[data-tool="point"]');
    await expectOff('choosing a tool');

    await round110Screen(page, [0.1, 0.1], 'left');
    await page.waitForFunction(() => history.length > 0);
    await turnOn();
    await page.keyboard.press('Control+z');
    await page.waitForFunction(
      () => document.getElementById('toolInstruction').textContent === 'Undo'
    );
    await page.click('#movePlaneBtn');
    await page.waitForFunction(() => !movePlaneActive);
    assert(
      (await page.locator('#message').textContent()) === 'Move plane off.' &&
        (await page.locator('#toolInstruction').textContent()) === 'Undo',
      'turning Move plane off preserves the newer Undo message'
    );
    await turnOn();
    await page.click('[data-model="klein"]');
    const newerFooter = 'Klein (projective) model';
    await page.waitForFunction(
      (text) => document.getElementById('message').textContent === text,
      newerFooter
    );
    await page.click('#movePlaneBtn');
    await page.waitForFunction(() => !movePlaneActive);
    assert(
      (await page.locator('#message').textContent()) === newerFooter,
      'turning Move plane off preserves a newer passive footer message'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round111ClickModel(page, z, button = null) {
  const p = await page.evaluate((z) => {
    const r = $('canvas').getBoundingClientRect(),
      s = toScreen(H.C(...z));
    return { x: s.x + r.left, y: s.y + r.top };
  }, z);
  if (button) await page.mouse.click(p.x, p.y, { button });
  else await page.mouse.move(p.x, p.y);
  if (button) await waitForInteraction(page);
  return p;
}
