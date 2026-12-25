import { C, H, assert, close, fs, path, root, round104SettleView, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { round107Launch } from './45-105-one-tiling-button.test.mjs';
import { round111ClickModel } from './45-109-backspace-removes-a.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

export async function round111Reset(page, model = 'disk') {
  await page.evaluate((model) => {
    closeContextMenu();
    state.objects = [];
    state.nextId = 1;
    state.view.model = model;
    state.view.motion = null;
    state.view.cx = state.view.cy = 0;
    selected = new Set();
    steps = [];
    polygonCreatedPoints = [];
    polygonUndoContext = null;
    setPolygonMode('vertices');
    setTool('polygon');
    fitView();
    renderCache.clear();
    HyperFig.render();
  }, model);
  await round104SettleView(page);
}

export function round111GeodesicPixelDistance(point, g, a, b) {
  const samples = H.geodesicSegmentSamples(g, a, b, 512).map(toScreen);
  let best = Infinity;
  for (let i = 1; i < samples.length; i++) {
    const start = samples[i - 1],
      end = samples[i],
      dx = end.x - start.x,
      dy = end.y - start.y,
      length2 = dx * dx + dy * dy,
      t = length2
        ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / length2))
        : 0;
    best = Math.min(best, Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy));
  }
  return best;
}

export async function round111PreviewGeometry(page) {
  // setModel schedules a new SVG frame. Do not sample the preceding model's paths.
  await page.waitForFunction(() => {
    const path = document.querySelector('[data-preview="poly-side"]');
    if (!path || !path.getTotalLength()) return false;
    const rendered = path.getPointAtLength(0),
      expected = toScreen(resolve(steps[0]).point);
    return Math.hypot(rendered.x - expected.x, rendered.y - expected.y) < 0.05;
  });
  return page.evaluate(() => {
    const kinds = ['poly-side', 'poly-rubber', 'poly-close'],
      paths = kinds.flatMap((kind) => [...document.querySelectorAll(`[data-preview="${kind}"]`)]),
      points = steps.map((id) => resolve(id).point),
      cursor = snapPreview?.point || (lastPointer ? fromScreen(lastPointer) : polyCursor),
      pairs = [
        ...points.slice(1).map((p, i) => [points[i], p]),
        [points.at(-1), cursor],
        [cursor, points[0]],
      ];
    let worst = 0;
    const errors = [];
    for (let j = 0; j < paths.length; j++) {
      const path = paths[j],
        [a, b] = pairs[j],
        g = H.geodesicFromPoints(a, b),
        length = path.getTotalLength();
      let local = 0;
      for (let i = 1; i < 40; i++) {
        const s = path.getPointAtLength((length * i) / 40),
          error = round111GeodesicPixelDistance(s, g, a, b);
        local = Math.max(local, error);
      }
      worst = Math.max(worst, local);
      errors.push({ kind: paths[j].dataset.preview, error: local });
    }
    return { model: state.view.model, view: state.view, cursor, worst, errors };
  });
}

export async function round111RightOnObject(page, id) {
  const p = await page.evaluate((id) => {
    const r = resolve(id);
    let z;
    if (r.tessellation) z = r.tessellation.polygons[0][0];
    else if (r.tiling) z = r.tiling.polygons[0].points?.[0] || r.tiling.polygons[0][0];
    else if (r.point) z = r.point;
    else {
      const branch = samplesFor(r)[0];
      z = branch[Math.floor(branch.length * 0.47)];
    }
    const s = toScreen(z),
      rect = $('canvas').getBoundingClientRect();
    return { x: s.x + rect.left, y: s.y + rect.top };
  }, id);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForSelector('#contextMenu');
}

test('Round 111 free polygon previews follow true geodesics and never export', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    // This pure measurement helper belongs to the page, not the Node-side test harness.
    await page.addScriptTag({ content: round111GeodesicPixelDistance.toString() });
    await page.setViewportSize({ width: 1024, height: 768 });
    await round111Reset(page);
    assert(
      (await page.locator('[data-preview="poly-side"]').count()) === 0,
      'no vertices means no construction sides'
    );
    for (const z of [
      [-0.4, -0.2],
      [0.3, -0.25],
      [0.05, 0.3],
    ])
      await round111ClickModel(page, z, 'left');
    await round111ClickModel(page, [0.55, 0.15]);
    await page.waitForFunction(
      () =>
        document.querySelectorAll('[data-preview="poly-side"]').length === 2 &&
        document.querySelectorAll('[data-preview="poly-rubber"]').length === 1 &&
        document.querySelectorAll('[data-preview="poly-close"]').length === 1
    );
    const previews = [];
    for (const kind of ['poly-side', 'poly-rubber', 'poly-close']) {
      const parts = await page.evaluate(
        (kind) =>
          [...document.querySelectorAll(`[data-preview="${kind}"]`)].map((e) => ({
            kind,
            tag: e.tagName,
            dash: e.getAttribute('stroke-dasharray'),
            width: e.getAttribute('stroke-width'),
            opacity: Number(e.getAttribute('opacity')),
            d: e.getAttribute('d'),
          })),
        kind
      );
      previews.push(...parts);
    }
    assert(
      previews.length === 4 &&
        previews.every((p) => p.tag === 'path' && p.dash === '5 4' && p.width === '1.4'),
      'two side previews, one rubber band and one closing preview are dashed SVG paths'
    );
    assert(
      previews.filter((p) => p.kind === 'poly-close').every((p) => p.opacity > 0 && p.opacity < 1),
      'the closing hint is fainter than the actual sides'
    );
    for (const model of ['disk', 'halfplane']) {
      if (model === 'halfplane') await page.click('[data-model="halfplane"]');
      const geometry = await round111PreviewGeometry(page);
      assert(
        geometry.worst < 0.5,
        model + ' preview paths follow geodesics: ' + JSON.stringify(geometry)
      );
    }
    const exported = await page.evaluate(() => ({
      svg: HyperFig.exportSVG(),
      tex: HyperFig.exportTikZ(),
      scene: saveText(),
    }));
    for (const source of [exported.svg, exported.tex, exported.scene])
      assert(!/poly-(?:side|rubber|close)/.test(source), 'previews never leave the overlay');
    await page.screenshot({
      path: testFile('round111-polygon-preview.jpeg'),
      type: 'jpeg',
      quality: 88,
    });
    await page.click('[data-model="disk"]');
    const sourceSteps = await page.evaluate(() => [...steps]);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () =>
        state.objects.some((o) => o.type === 'polygon') &&
        !document.querySelector('[data-preview^="poly-"]')
    );
    await round104SettleView(page);
    await page.waitForFunction(() => {
      const polygon = state.objects.find((o) => o.type === 'polygon'),
        outline =
          polygon && document.querySelector(`#sceneLayer path.object[data-id="${polygon.id}"]`);
      if (!outline || !outline.getTotalLength()) return false;
      const start = outline.getPointAtLength(0),
        expected = toScreen(resolve(polygon.parents[0]).point);
      return Math.hypot(start.x - expected.x, start.y - expected.y) < 0.05;
    });
    const covered = await page.evaluate((sourceSteps) => {
      const polygon = state.objects.find((o) => o.type === 'polygon'),
        outline = document.querySelector(`#sceneLayer path.object[data-id="${polygon.id}"]`),
        vertices = polygon.parents.map((id) => resolve(id).point),
        geodesics = vertices.map((a, i) =>
          H.geodesicFromPoints(a, vertices[(i + 1) % vertices.length])
        ),
        total = outline.getTotalLength();
      let worst = 0;
      for (let i = 0; i <= 400; i++) {
        const q = outline.getPointAtLength((total * i) / 400);
        let error = Infinity;
        for (let j = 0; j < geodesics.length; j++)
          error = Math.min(
            error,
            round111GeodesicPixelDistance(
              q,
              geodesics[j],
              vertices[j],
              vertices[(j + 1) % vertices.length]
            )
          );
        worst = Math.max(worst, error);
      }
      return {
        sameVertices: JSON.stringify(polygon.parents) === JSON.stringify(sourceSteps),
        worst,
      };
    }, sourceSteps);
    assert(
      covered.sameVertices && covered.worst < 0.5,
      'closed polygon covers the placed previews: ' + JSON.stringify(covered)
    );

    await round111Reset(page, 'halfplane');
    for (const z of [
      [-0.4, -0.2],
      [0.3, -0.25],
      [0.05, 0.3],
    ])
      await round111ClickModel(page, z, 'left');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-preview="poly-side"]').length === 1
    );
    assert(
      (await round111PreviewGeometry(page)).worst < 0.5,
      'Backspace removes only the last side'
    );
    await page.click('#zoomInBtn');
    await round111ClickModel(page, [0.55, 0.15]);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    const recentred = await round111PreviewGeometry(page);
    assert(
      recentred.worst < 0.5,
      'recentring and zoom update the preview: ' + JSON.stringify(recentred)
    );
    const beforePlane = await page.evaluate(() => JSON.stringify(state.view));
    await page.click('#movePlaneBtn');
    const start = await round111ClickModel(page, [0.2, 0.1]);
    await page.mouse.down();
    await page.mouse.move(start.x + 18, start.y - 12, { steps: 3 });
    await page.mouse.up();
    await waitForInteraction(page);
    assert(
      (await page.evaluate((before) => JSON.stringify(state.view) !== before, beforePlane)) &&
        (await round111PreviewGeometry(page)).worst < 0.5,
      'Move plane updates the preview without adding it to the scene'
    );

    await round111Reset(page);
    await round111ClickModel(page, [-0.35, -0.15], 'left');
    await round111ClickModel(page, [1, 0], 'left');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-preview="poly-side"]').length === 1
    );
    const idealDistance = await page.evaluate(() => {
      const path = document.querySelector('[data-preview="poly-side"]'),
        end = path.getPointAtLength(path.getTotalLength());
      return Math.abs(H.abs(fromScreen(end)) - 1) * state.view.scale;
    });
    assert(idealDistance < 0.5, 'an ideal vertex side reaches the boundary: ' + idealDistance);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round111ClearState(page) {
  await page.evaluate(() => {
    closeContextMenu();
    state.objects = [];
    state.nextId = 1;
    history = [];
    future = [];
    steps = [];
    selected = new Set();
    setTool('select');
    fitView();
    renderCache.clear();
  });
}

export async function round111RegularFixture(page, p, q, layers, clip = false) {
  await round111ClearState(page);
  return page.evaluate(
    ({ p, q, layers, clip }) => {
      let domainId = null;
      if (clip)
        domainId = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
        }).id;
      const o = HyperFig.newObject('tessellation', {
        parents: [],
        p: H.Num(p),
        q: H.Num(q),
        layers: H.Num(layers),
        clipId: domainId,
        fillDomain: !clip,
        style: 'accent',
        override: { color: '#ff0000' },
      });
      selected = new Set([o.id]);
      fitView();
      HyperFig.render();
      return { id: o.id, domainId, style: o.style, override: o.override, clipId: o.clipId };
    },
    { p, q, layers, clip }
  );
}

export async function round111PolygonTilingFixture(page, addRegular = false) {
  await round111ClearState(page);
  return page.evaluate((addRegular) => {
    const triangle = HyperFig.newObject('triangleTiling', {
      parents: [],
      p: H.Num(2),
      q: H.Num(3),
      r: H.Num(7),
      layers: H.Num(1),
    });
    const regular = addRegular
      ? HyperFig.newObject('tessellation', {
          parents: [],
          p: H.Num(7),
          q: H.Num(3),
          layers: H.Num(1),
          style: 'accent',
        })
      : null;
    selected = new Set([triangle.id, regular?.id].filter(Boolean));
    fitView();
    HyperFig.render();
    return { triangle: triangle.id, regular: regular?.id };
  }, addRegular);
}

test('Round 111 corona menus add and remove linked tilings in one undo', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    const source = await round111RegularFixture(page, 7, 3, 1, true);
    const before = await page.evaluate(
      (id) => ({
        history: history.length,
        tiles: resolve(id).tessellation.polygons.length,
      }),
      source.id
    );
    await round111RightOnObject(page, source.id);
    assert(
      (await page.locator('[data-ctx="add-corona"]').textContent()) === 'Add corona (1 → 2)',
      'the command describes its current and next corona'
    );
    assert(
      await page.locator('[data-ctx="remove-corona"]').isDisabled(),
      'Remove corona is disabled at the first corona'
    );
    await page.click('[data-ctx="add-corona"]');
    await page.waitForFunction(
      (id) => objectById(id).layers.v === 2 && !renderDirty && !renderQueued,
      source.id
    );
    const added = await page.evaluate(
      (id) => ({
        id,
        history: history.length,
        layers: objectById(id).layers.v,
        tiles: resolve(id).tessellation.polygons.length,
        style: objectById(id).style,
        override: objectById(id).override,
        clipId: objectById(id).clipId,
      }),
      source.id
    );
    assert(
      added.id === source.id &&
        added.history === before.history + 1 &&
        added.layers === 2 &&
        added.tiles > before.tiles &&
        added.style === source.style &&
        JSON.stringify(added.override) === JSON.stringify(source.override) &&
        added.clipId === source.domainId,
      'adding preserves ID, style and clipping: ' + JSON.stringify({ added, before })
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id).layers.v === 1, source.id);
    assert(
      (await page.evaluate(() => history.length)) === before.history &&
        (await page.evaluate((id) => objectById(id).style, source.id)) === source.style,
      'one undo restores the source corona and style'
    );

    const triangle = await round111PolygonTilingFixture(page, true);
    await round111RightOnObject(page, triangle.regular);
    await page.click('[data-ctx="add-corona"]');
    await page.waitForFunction(
      ({ triangle, regular }) =>
        objectById(triangle).layers.v === 2 &&
        objectById(regular).layers.v === 2 &&
        !renderDirty &&
        !renderQueued,
      triangle
    );
    assert(
      (await page.evaluate((id) => resolve(id).tiling.triangles.length, triangle.triangle)) > 14,
      '(p,q,r) and regular tilings both gain a corona in a multi-selection'
    );

    const orbit = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      const a = HyperFig.constructPoint(H.C(-0.3, -0.2)),
        b = HyperFig.constructPoint(H.C(0.2, 0.15)),
        source = HyperFig.newObject('geodesic', {
          parents: [a.id, b.id],
          style: 'accent',
        }),
        domain = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
        }),
        controller = createOrbit(source.id, domain.id, {
          depth: 2,
          mode: 'corona',
          clipMode: 'domain',
        });
      selected = new Set([controller.id]);
      fitView();
      HyperFig.render();
      return {
        id: controller.id,
        source: source.id,
        domain: domain.id,
        history: history.length,
        child: state.objects.find((o) => o.orbitId === controller.id && o.word?.length).id,
        retained: state.objects.filter((o) => o.orbitId === controller.id).map((o) => o.id),
      };
    });
    const oldSource = await page.evaluate((id) => JSON.stringify(objectById(id)), orbit.source);
    await round111RightOnObject(page, orbit.child);
    assert(
      (await page.locator('[data-ctx="add-corona"]').textContent()) === 'Add corona (2 → 3)',
      'right-clicking an orbit image reaches its corona controller'
    );
    await page.click('[data-ctx="add-corona"]');
    await page.waitForFunction((id) => objectById(id).depth === 3, orbit.id);
    const orbitAfter = await page.evaluate(
      ({ id, domain, source }) => ({
        depth: objectById(id).depth,
        children: state.objects.filter((o) => o.orbitId === id).map((o) => o.id),
        clipped: state.objects.filter((o) => o.orbitId === id).every((o) => o.clipId === domain),
        sourceUnchanged: JSON.stringify(objectById(source)),
        correctParents: state.objects
          .filter((o) => o.orbitId === id)
          .every((o) => o.parents[1] === domain && o.parents.at(-1) === id),
        history: history.length,
      }),
      orbit
    );
    assert(
      orbitAfter.depth === 3 &&
        orbitAfter.clipped &&
        orbitAfter.correctParents &&
        orbitAfter.sourceUnchanged === oldSource &&
        orbitAfter.history === orbit.history + 1 &&
        orbit.retained.every((id) => orbitAfter.children.includes(id)),
      'orbit children are retained, linked and extended with the controller and source unchanged: ' +
        JSON.stringify(orbitAfter)
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id).depth === 2, orbit.id);
    assert(
      (await page.evaluate(() => history.length)) === orbit.history,
      'the orbit extension is one undo'
    );

    await page.evaluate(() => {
      const p = HyperFig.constructPoint(H.C(0.05, 0.1));
      selected = new Set([p.id]);
      fitView();
      HyperFig.render();
      window.round111OrdinaryPoint = p.id;
    });
    await round111RightOnObject(page, await page.evaluate(() => round111OrdinaryPoint));
    assert(
      (await page.locator('[data-ctx="add-corona"]').count()) === 0 &&
        (await page.locator('[data-ctx="remove-corona"]').count()) === 0,
      'corona controls are hidden for objects without coronas'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 111 corona limits and JSON terminology remain stable', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    for (const fixture of [
      {
        p: 3,
        q: 7,
        layers: 8,
        limit: 'More than 20,000 polygons or 200,000 triangles; reduce Coronas.',
      },
      {
        p: 7,
        q: 3,
        layers: 9,
        limit: 'More than 20,000 polygons or 200,000 triangles; reduce Coronas.',
      },
    ]) {
      const source = await round111RegularFixture(page, fixture.p, fixture.q, fixture.layers);
      const before = await page.evaluate(() => history.length);
      await round111RightOnObject(page, source.id);
      const add = page.locator('[data-ctx="add-corona"]');
      assert(await add.isDisabled(), 'an over-cap corona is disabled: ' + fixture.limit);
      const title = await add.getAttribute('title');
      assert(title === fixture.limit, `tooltip ${title}; expected ${fixture.limit}`);
      assert((await page.evaluate(() => history.length)) === before, 'the cap makes no history');
      await page.keyboard.press('Escape');
    }
    const source = await round111RegularFixture(page, 7, 3, 1);
    const oldScene = await page.evaluate(() => saveText());
    await page.evaluate((text) => {
      HyperFigApp.loadScene(text);
      const o = state.objects.find((o) => o.type === 'tessellation');
      selected = new Set([o.id]);
      HyperFig.render();
    }, oldScene);
    assert(
      (await page.evaluate(() =>
        objectNumber(state.objects.find((o) => o.type === 'tessellation').layers)
      )) === 1,
      'the legacy layers property is read without renaming it'
    );
    await page.click('#tab-group');
    await page.waitForFunction(() => $('groupPanel').textContent.includes('Coronas'));
    assert(
      (await page.locator('#groupPanel').textContent()).includes('Coronas'),
      'the old scene displays the new corona label'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 111 corona terminology leaves drawing layers alone', () => {
  const forbidden = [
    'Layers (vertex coronas)',
    'Layers (nonempty kernel)',
    'vertex-corona layers',
    'reduce Layers',
    'Layers a positive integer',
    'Layers must be a positive integer',
    'set P, Q and Layers',
    'plus Layers',
    'Use the Group tab for layers',
    'Layer 1 is one polygon',
    'manual Layers result',
    'Show lifts in domain layers',
    'linked copies through layer',
    'kernel tiling layers',
  ];
  for (const file of ['hyperfig.html', 'docs.html']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const phrase of forbidden)
      assert(!source.includes(phrase), file + ' has legacy corona wording: ' + phrase);
    const required =
      file === 'hyperfig.html'
        ? ['Add layer', 'Layer 1', 'Layers']
        : ['Layers control visibility', 'stay within each layer'];
    for (const phrase of required)
      assert(source.includes(phrase), file + ' keeps its drawing-layer terminology: ' + phrase);
  }
});

test('Round 111 context-menu opening never accelerates a right-button pan', async () => {
  const { browser, page, errors } = await round107Launch();
  const fire = async (type, x, y, button = 2) =>
    page.evaluate(
      ({ type, x, y, button }) => {
        const canvas = $('canvas'),
          EventType = type.startsWith('pointer') ? PointerEvent : MouseEvent;
        canvas.dispatchEvent(
          new EventType(type, {
            clientX: x,
            clientY: y,
            button,
            buttons: type === 'mouseup' || type === 'pointerup' ? 0 : 2,
            bubbles: true,
            cancelable: true,
            pointerId: 77,
          })
        );
      },
      { type, x, y, button }
    );
  try {
    await page.evaluate(() => {
      selected = new Set();
      steps = [];
      setTool('select');
      HyperFig.constructPoint(H.C(0.08, 0.13));
      fitView();
      HyperFig.render();
      const canvas = $('canvas');
      window.captured = null;
      window.released = null;
      canvas.setPointerCapture = (id) => (window.captured = id);
      canvas.releasePointerCapture = (id) => {
        window.released = id;
        window.captured = null;
      };
      canvas.hasPointerCapture = (id) => window.captured === id;
    });
    const p = await page.evaluate(() => {
      const r = $('canvas').getBoundingClientRect(),
        id = state.objects.find((o) => o.type === 'point').id,
        s = toScreen(resolve(id).point);
      return { x: s.x + r.left, y: s.y + r.top };
    });
    const before = await page.evaluate(() => JSON.stringify(state.view));
    await fire('pointerdown', p.x, p.y);
    await fire('mousedown', p.x, p.y);
    assert(
      await page.evaluate(() => drag?.kind === 'pan' && drag.button === 2 && captured === 77),
      'the original press begins a right pan and takes capture'
    );
    await fire('contextmenu', p.x, p.y);
    await page.waitForSelector('#contextMenu');
    assert(
      await page.evaluate(() => drag === null && captured === null && released === 77),
      'opening the menu cancels the pan and releases capture'
    );
    for (let i = 1; i <= 4; i++) await fire('pointermove', p.x + i * 12, p.y + i * 8, -1);
    await fire('pointerup', p.x + 48, p.y + 32);
    await fire('mouseup', p.x + 48, p.y + 32);
    await fire('auxclick', p.x + 48, p.y + 32);
    assert(
      (await page.locator('#contextMenu').count()) === 1 &&
        (await page.evaluate((before) => JSON.stringify(state.view) === before, before)),
      'the macOS-order menu stays open and its subsequent moves leave the view unchanged'
    );
    await page.keyboard.press('Escape');

    const windowsBefore = await page.evaluate(() => JSON.stringify(state.view));
    await fire('pointerdown', p.x, p.y);
    await fire('mousedown', p.x, p.y);
    for (let i = 1; i <= 4; i++) await fire('pointermove', p.x + i * 14, p.y + i * 8, -1);
    await fire('pointerup', p.x + 56, p.y + 32);
    await fire('mouseup', p.x + 56, p.y + 32);
    const panned = await page.evaluate((before) => {
      const prior = JSON.parse(before);
      const after = state.view;
      return {
        moved: JSON.stringify(after) !== before,
        correct:
          Math.abs(after.cx - (prior.cx - 56 / prior.scale)) < 1e-9 &&
          Math.abs(after.cy - (prior.cy + 32 / prior.scale)) < 1e-9 &&
          after.scale === prior.scale,
        drag,
        menu: !!$('contextMenu'),
      };
    }, windowsBefore);
    assert(
      panned.moved && panned.correct && !panned.drag && !panned.menu,
      'a Windows-order right-drag still pans: ' + JSON.stringify(panned)
    );
    await fire('contextmenu', p.x + 56, p.y + 32);
    await page.waitForSelector('#contextMenu');
    assert(
      (await page.locator('#contextMenu').count()) === 1,
      'the existing release-time menu still opens after a Windows right-drag'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 112 only the active tool options render and GT layout is unchanged', async () => {
  const expected = [
    {
      unit: [158, 123.734375, 196, 29.546875],
      input: [169.578125, 123.734375, 184.421875, 29.546875],
    },
    {
      unit: [366, 123.734375, 196, 29.546875],
      input: [377.296875, 123.734375, 184.703125, 29.546875],
    },
    {
      unit: [574, 123.734375, 196, 29.546875],
      input: [584.703125, 123.734375, 185.296875, 29.546875],
    },
    { unit: [158, 157.28125, 196, 29.546875], input: [174.96875, 157.28125, 179.03125, 29.546875] },
    {
      unit: [366, 157.28125, 196, 29.546875],
      input: [383.265625, 157.28125, 178.734375, 29.546875],
    },
    { unit: [574, 157.28125, 196, 29.546875], input: [590.15625, 157.28125, 179.84375, 29.546875] },
  ];
  const { browser, page, errors } = await round107Launch();
  const openOptions = async (name) => {
    await page.click(`[data-tool="${name}"]`);
    await page.waitForFunction((name) => tool === name, name);
    if ((await page.locator('#toolOptionsFold').getAttribute('aria-expanded')) !== 'true')
      await page.click('#toolOptionsFold');
    await round104SettleView(page);
  };
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    const tools = await page
      .locator('[data-tool]')
      .evaluateAll((buttons) => [...new Set(buttons.map((button) => button.dataset.tool))]);
    for (const name of tools) {
      await openOptions(name);
      const state = await page.evaluate((name) => {
        const visible = (element) => {
          const r = element.getBoundingClientRect();
          return r.width > 0.5 && r.height > 0.5;
        };
        return {
          name,
          visible: [...document.querySelectorAll('[data-options-for]')].flatMap((group) => {
            if (visible(group) || [...group.children].some(visible))
              return [group.dataset.optionsFor];
            return [];
          }),
          unexpectedGtInputs: [...document.querySelectorAll('[id^="gtQ"]')]
            .filter(visible)
            .map((e) => e.id),
        };
      }, name);
      if (name !== 'generalizedTriangle')
        assert(
          !state.unexpectedGtInputs.length,
          name + ' hides every generalized-triangle input: ' + JSON.stringify(state)
        );
      const expectedVisible = state.visible.filter((options) =>
        options.split(/\s+/).includes(name)
      );
      assert(
        JSON.stringify(state.visible) === JSON.stringify(expectedVisible),
        name + ' displays only its own option groups: ' + JSON.stringify(state.visible)
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await openOptions('tiling');
    const gtInputsAtLargeViewport = await page.evaluate(
      () =>
        [...document.querySelectorAll('[id^="gtQ"]')].filter((input) => {
          const box = input.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        }).length
    );
    assert(!gtInputsAtLargeViewport, 'generalized-triangle inputs are also hidden at 1440x900');
    await page.setViewportSize({ width: 1024, height: 768 });
    await openOptions('generalizedTriangle');
    const actual = await page.evaluate(() =>
      [...document.querySelectorAll('#gtFields .gt-unit')].map((e) => {
        const rect = (element) => {
          const r = element.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height];
        };
        return { unit: rect(e), input: rect(e.querySelector('input')) };
      })
    );
    assert(
      actual.length === expected.length &&
        actual.every((field, i) =>
          ['unit', 'input'].every((key) =>
            field[key].every((value, j) => Math.abs(value - expected[i][key][j]) < 0.000001)
          )
        ),
      'active generalized-triangle fields retain their pre-fix geometry at 1024x768: ' +
        JSON.stringify(actual)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
