import { C, H, assert, close, geo, test, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 145 exact geodesic angle tangents and drawn sectors', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const clickModel = async (z, options = {}) => {
    const point = await page.evaluate((z) => {
      const rect = document.getElementById('canvas').getBoundingClientRect(),
        p = toScreen(H.C(z[0], z[1]));
      return { x: rect.left + p.x, y: rect.top + p.y };
    }, z);
    if (options.double) await page.mouse.dblclick(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    await waitForInteraction(page);
  };

  const cosineAngle = (at, p, q) => {
    const a = H.dist(at, p),
      b = H.dist(at, q),
      c = H.dist(p, q);
    return Math.acos((Math.cosh(a) * Math.cosh(b) - Math.cosh(c)) / (Math.sinh(a) * Math.sinh(b)));
  };
  const exactValue = (g, h, at, first, second) => {
    const u = H.tangentAt(g, at, first),
      v = H.tangentAt(h, at, second),
      angle = Math.acos(Math.max(-1, Math.min(1, H.dot(u, v) / (H.abs(u) * H.abs(v)))));
    return Math.min(angle, Math.PI - angle);
  };
  const assertArc = (d, expected, rounded) => {
    assert(Math.abs(d.value - expected) < 1e-12, `angle ${d.value} != ${expected}`);
    assert(Number(d.value.toFixed(4)) === rounded, `rounded angle ${d.value} != ${rounded}`);
    const [u, v] = d.tangents,
      sign = H.cross(u, v),
      arc = d.arc[0];
    for (const q of arc) {
      const delta = H.sub(q, d.at);
      assert(H.cross(u, delta) * sign >= -1e-10, 'arc leaves the first drawn side');
      assert(H.cross(v, delta) * sign <= 1e-10, 'arc leaves the second drawn side');
    }
    const closePoint = (a, b) => H.abs(H.sub(a, b)) < 1e-10;
    assert(closePoint(arc[0], H.add(d.at, H.scale(u, d.arcRadius))), 'arc starts on first tangent');
    assert(
      closePoint(arc.at(-1), H.add(d.at, H.scale(v, d.arcRadius))),
      'arc ends on second tangent'
    );
  };
  const measure = async (id, expected, rounded) => {
    const data = await page.evaluate((id) => {
      const d = measureData(objectById(id));
      return { value: d.value, at: d.at, arc: d.arc, arcRadius: d.arcRadius, tangents: d.tangents };
    }, id);
    assertArc(data, expected, rounded);
    return data;
  };
  try {
    const A = [-0.36, -0.12],
      B = [0.34, -0.04],
      C = [-0.08, 0.39];
    const triangleScene = {
      version: 1,
      orientedGeodesics: true,
      name: 'Untitled',
      objects: [
        {
          id: 'o1',
          type: 'point',
          label: 'A',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: -0.36 },
          y: { k: 'num', v: -0.12 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o2',
          type: 'point',
          label: 'B',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: 0.34 },
          y: { k: 'num', v: -0.04 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o3',
          type: 'point',
          label: 'C',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: -0.08 },
          y: { k: 'num', v: 0.39 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o4',
          type: 'segment',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o1', 'o2'],
        },
        {
          id: 'o5',
          type: 'segment',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o2', 'o3'],
        },
        {
          id: 'o6',
          type: 'segment',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o3', 'o1'],
        },
        {
          id: 'o7',
          type: 'polygon',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o1', 'o2', 'o3'],
        },
        {
          id: 'o8',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o4', 'o6'],
          mode: 'angle',
          show: true,
        },
        {
          id: 'o9',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o4', 'o5'],
          mode: 'angle',
          show: true,
        },
        {
          id: 'o10',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o4'],
          mode: 'auto',
          show: true,
        },
        {
          id: 'o11',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o7'],
          mode: 'area',
          show: true,
        },
      ],
      parameters: [],
      nextId: 12,
      activeLayer: 'Layer 1',
      layers: [{ name: 'Layer 1', visible: true, locked: false }],
      styles: {
        label: 'Plain',
        bg: '#ffffff',
        palette: ['black', 'red', 'blue', 'green!60!black', 'orange', 'violet', 'gray', 'white'],
        styles: {
          main: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.12,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          construction: {
            color: 'black',
            width: 0.4,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 11,
            labelVisible: true,
          },
          accent: {
            color: 'black',
            width: 0.8,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          measure: {
            color: 'black',
            width: 0.4,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 11,
            labelVisible: true,
          },
          measurement: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.08,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 12,
            labelVisible: true,
            arcRadius: 6,
          },
        },
      },
      view: { model: 'disk', cx: 0, cy: 0, scale: 300 },
      grid: 'none',
      snap: true,
      angleSnap: 0,
      decimals: 2,
      angleUnit: 'radians',
      theme: 'light',
      valueLabels: 'exact',
      latex: { preamble: '', macros: '' },
      dirty: false,
      format: 'HyperFig',
    };
    await page.evaluate((scene) => {
      loadScene(JSON.stringify(scene));
      state.view.scale = 300;
      selected = new Set();
      syncUI();
      render();
    }, triangleScene);
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        () =>
          objectById('o8').parents.join(',') === 'o4,o6' &&
          objectById('o9').parents.join(',') === 'o4,o5'
      )
    );
    const expectedA = cosineAngle(H.C(...A), H.C(...B), H.C(...C)),
      expectedB = cosineAngle(H.C(...B), H.C(...A), H.C(...C));
    await measure('o8', expectedA, 0.7593);
    await measure('o9', expectedB, 0.7381);
    await page.evaluate(() => {
      selected = new Set(['o7']);
      openContextMenu(400, 400, ['o7']);
    });
    await page
      .locator('#contextMenu .ctx-item')
      .filter({ hasText: 'Show all interior angles' })
      .click();
    assert(
      await page.evaluate(
        () =>
          state.objects.filter((o) => o.type === 'measure' && measureData(o).kind === 'angle')
            .length === 5
      )
    );
    const polygonAngles = await page.evaluate(() =>
      state.objects
        .filter((o) => o.type === 'measure' && measureData(o).kind === 'angle')
        .map((o) => Number(measureData(o).value.toFixed(2)))
    );
    assert(polygonAngles.includes(0.76) && polygonAngles.includes(0.74));

    const beforeMove = await page.evaluate(() => measureData(objectById('o8')).arc[0]);
    const rect = await page.locator('#canvas').boundingBox();
    await page.keyboard.down('Alt');
    await page.mouse.move(rect.x + rect.width * 0.65, rect.y + rect.height * 0.65);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width * 0.65 + 40, rect.y + rect.height * 0.65 + 25, {
      steps: 8,
    });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await waitForInteraction(page);
    assert(await page.evaluate(() => !!state.view.motion), 'Alt-drag really moved the plane');
    await measure('o8', expectedA, 0.7593);
    await measure('o9', expectedB, 0.7381);
    for (const model of ['disk', 'klein', 'halfplane']) {
      await page.evaluate((model) => setModel(model), model);
      await waitForInteraction(page);
      const comparison = await page.evaluate((beforeMove) => {
        const d = measureData(objectById('o8')),
          ratio = (3 * 96) / 2.54 / state.view.scale,
          expected = beforeMove.map((z) => modelPoint(H.add(d.at, H.scale(H.sub(z, d.at), ratio)))),
          actual = annotationItems(objectById('o8'), state.view.model, false).find(
            (item) => item.kind === 'angleArc'
          ).points;
        return { expected, actual, value: d.value };
      }, beforeMove);
      assert(
        Math.abs(comparison.value - expectedA) < 1e-12,
        model + ' changed the intrinsic angle'
      );
      comparison.actual.forEach((q, i) => {
        const p = comparison.expected[i];
        assert(Math.hypot(q.x - p.x, q.y - p.y) < 1e-9, model + ' export arc disagrees at ' + i);
      });
    }
    await page.evaluate(() => setModel('disk'));

    const crossingScene = {
      version: 1,
      orientedGeodesics: true,
      name: 'Untitled',
      objects: [
        {
          id: 'o1',
          type: 'point',
          label: 'A',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: -0.4 },
          y: { k: 'num', v: -0.2 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o2',
          type: 'point',
          label: 'B',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: 0.4 },
          y: { k: 'num', v: 0.2 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o3',
          type: 'point',
          label: 'C',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: -0.3 },
          y: { k: 'num', v: 0.4 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o4',
          type: 'point',
          label: 'D',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: 0.3 },
          y: { k: 'num', v: -0.4 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o5',
          type: 'geodesic',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o1', 'o2'],
          directedPtoQ: true,
        },
        {
          id: 'o6',
          type: 'geodesic',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o3', 'o4'],
          directedPtoQ: true,
        },
        {
          id: 'o7',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o5', 'o6'],
          mode: 'angle',
          show: true,
        },
      ],
      parameters: [],
      nextId: 8,
      activeLayer: 'Layer 1',
      layers: [{ name: 'Layer 1', visible: true, locked: false }],
      styles: {
        preset: 'plain',
        label: 'Plain',
        palette: ['black', 'red', 'blue', 'green!60!black', 'orange', 'violet', 'gray', 'white'],
        styles: {
          main: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.12,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          construction: {
            color: 'black',
            width: 0.4,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 11,
            labelVisible: true,
          },
          accent: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          measure: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          measurement: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.08,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 12,
            labelVisible: true,
            arcRadius: 6,
          },
        },
      },
      view: { model: 'disk', cx: 0, cy: 0, scale: 300 },
      grid: 'none',
      snap: true,
      angleSnap: 0,
      decimals: 2,
      angleUnit: 'radians',
      theme: 'light',
      valueLabels: 'exact',
      latex: { preamble: '', macros: '' },
      dirty: true,
      format: 'HyperFig',
    };
    await page.evaluate((scene) => loadScene(JSON.stringify(scene)), crossingScene);
    await waitForInteraction(page);
    const crossing = await page.evaluate(() => {
      const g = resolve('o5').geo,
        h = resolve('o6').geo,
        at = H.geodesicIntersection(g, h);
      return { g, h, at };
    });
    crossing.expected = exactValue(
      crossing.g,
      crossing.h,
      crossing.at,
      crossing.g.endpoints[1],
      crossing.h.endpoints[1]
    );
    assert(await page.evaluate(() => objectById('o7').parents.join(',') === 'o5,o6'));
    await measure('o7', crossing.expected, Number(crossing.expected.toFixed(4)));
    assert(crossing.expected <= Math.PI / 2 + 1e-12);

    const rayScene = {
      version: 1,
      orientedGeodesics: true,
      name: 'Untitled',
      objects: [
        {
          id: 'o1',
          type: 'point',
          label: 'A',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: 0 },
          y: { k: 'num', v: 0 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o2',
          type: 'point',
          label: 'B',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: 0.4 },
          y: { k: 'num', v: 0 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o3',
          type: 'point',
          label: 'C',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: [],
          x: { k: 'num', v: -0.2 },
          y: { k: 'num', v: 0.3 },
          ideal: false,
          labelOffset: { angle: -0.7853981633974483, dist: 14 },
        },
        {
          id: 'o4',
          type: 'segment',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o1', 'o2'],
        },
        {
          id: 'o5',
          type: 'ray',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'main',
          parents: ['o1', 'o3'],
        },
        {
          id: 'o6',
          type: 'measure',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'measure',
          parents: ['o4', 'o5'],
          mode: 'angle',
          show: true,
        },
      ],
      parameters: [],
      nextId: 7,
      activeLayer: 'Layer 1',
      layers: [{ name: 'Layer 1', visible: true, locked: false }],
      styles: {
        preset: 'plain',
        label: 'Plain',
        palette: ['black', 'red', 'blue', 'green!60!black', 'orange', 'violet', 'gray', 'white'],
        styles: {
          main: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.12,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          construction: {
            color: 'black',
            width: 0.4,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 11,
            labelVisible: true,
          },
          accent: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          measure: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.1,
            pointSize: 2.5,
            pointShape: 'disk',
            labelSize: 13,
            labelVisible: true,
          },
          measurement: {
            color: 'black',
            width: 0.6,
            dash: '',
            fill: 'none',
            fillOpacity: 0.08,
            pointSize: 2,
            pointShape: 'disk',
            labelSize: 12,
            labelVisible: true,
            arcRadius: 6,
          },
        },
      },
      view: { model: 'disk', cx: 0, cy: 0, scale: 300 },
      grid: 'none',
      snap: true,
      angleSnap: 0,
      decimals: 2,
      angleUnit: 'radians',
      theme: 'light',
      valueLabels: 'exact',
      latex: { preamble: '', macros: '' },
      dirty: true,
      format: 'HyperFig',
    };
    await page.evaluate((scene) => loadScene(JSON.stringify(scene)), rayScene);
    await waitForInteraction(page);
    const rayParts = await page.evaluate(() => ({
      segment: resolve('o4'),
      ray: resolve('o5'),
      at: resolve('o1').point,
    }));
    const u = H.tangentAt(rayParts.segment.geo, rayParts.at, rayParts.segment.to),
      v = H.tangentAt(rayParts.ray.geo, rayParts.at, rayParts.ray.through),
      rayExpected = Math.acos(Math.max(-1, Math.min(1, H.dot(u, v) / (H.abs(u) * H.abs(v)))));
    assert(await page.evaluate(() => objectById('o6').parents.join(',') === 'o4,o5'));
    await measure('o6', rayExpected, Number(rayExpected.toFixed(4)));
    assert(
      rayExpected > Math.PI / 2,
      'shared endpoints must not force the acute crossing convention'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 600000);
