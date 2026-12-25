import { C, H, assert, close, geo, launch, path, root, round104SettleView, test, waitAutosave, waitForInteraction } from '../lib/harness.mjs';
import { round96At, round96PolygonAngle } from './45-93-persistent-defaults-export.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 96 polygon + vertex angle uses the true polygon angle and construction ghosts stay ephemeral', async () => {
    const { browser, page, errors } = await launch();
    try {
      const angle = await round96PolygonAngle(page);
      assert(
        angle.mode === 'angle' && Math.abs(angle.value - angle.expected) < 1e-10,
        'polygon + vertex matches polygonAngles exactly: ' + JSON.stringify(angle)
      );
      for (const [tool, first, second, name] of [
        ['geodesic', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['segment', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['ray', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['circle', [0, 0], [0.3, 0.2], 'circle'],
        ['bisector', [-0.4, 0.2], [0.35, -0.25], 'perpendicular-bisector'],
        ['angleBisector', [-0.4, 0.2], [0.35, 0.25], 'angle-bisector-arm'],
      ]) {
        if (await page.evaluate((name) => tool !== name, tool))
          await page.click(`[data-tool="${tool}"]`);
        await round96At(page, H.C(...first));
        await round96At(page, H.C(...second), true);
        assert(
          (await page.locator(`[data-preview="${name}"]`).count()) > 0,
          tool + ' shows a useful ghost: ' + name
        );
      }
      await page.click('[data-tool="angleBisector"]');
      await round96At(page, H.C(-0.4, 0.2));
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0, 0.4), true);
      assert(
        (await page.locator('[data-preview="angle-bisector"]').count()) === 1,
        'the third-click angle bisector is previewed'
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await page.click('[data-tool="geodesic"]');
      await round96At(page, H.C(-0.4, 0));
      await round96At(page, H.C(0.4, 0));
      await page.click('[data-tool="hypercycle"]');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0, 0.25), true);
      assert(
        (await page.locator('[data-preview="hypercycle"]').count()) === 2,
        'both hypercycle branches are previewed'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 96 options grow without scrolling or clipping, footer stays visible and HyperFig stays bounded', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      for (const [width, height] of [
        [1024, 768],
        [1280, 800],
        [1440, 900],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height });
        await waitForInteraction(page);
        await page.click('[data-tool="fundamental"]');
        await page.click('[data-tab="group"]');
        for (const source of ['known', 'custom']) {
          await page.selectOption('#domainPreset', source);
          await waitForInteraction(page);
          const q = await page.evaluate(() => {
            const strip = document.getElementById('toolStrip'),
              footer = document.getElementById('status').getBoundingClientRect();
            return {
              overflow:
                strip.scrollWidth > strip.clientWidth ||
                strip.scrollHeight > strip.clientHeight + 1,
              overflowY: getComputedStyle(strip).overflowY,
              footer:
                document.getElementById('status').parentElement.id === 'app' &&
                footer.bottom <= innerHeight + 0.5,
              body: document.body.scrollHeight === innerHeight,
              clipped: [...strip.querySelectorAll('input,select')]
                .filter((e) => e.getBoundingClientRect().width && e.scrollWidth > e.clientWidth + 2)
                .map((e) => e.id),
            };
          });
          assert(
            !q.overflow && q.overflowY === 'visible' && q.footer && q.body && !q.clipped.length,
            `${source} at ${width}: ${JSON.stringify(q)}`
          );
        }
      }
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.click('[data-tool="generalizedTriangle"]');
      const gt = await page.evaluate(() => ({
        h: document.getElementById('toolStrip').getBoundingClientRect().height,
        diagram: document.getElementById('gtDiagram').getBoundingClientRect().width,
        overflow:
          document.getElementById('toolStrip').scrollWidth >
          document.getElementById('toolStrip').clientWidth,
        solve: document.getElementById('gtSolve').getBoundingClientRect().width,
        place: document.getElementById('gtPlaceCentre').getBoundingClientRect().width,
      }));
      assert(
        gt.h < 270 &&
          gt.diagram >= 148 &&
          gt.diagram <= 152 &&
          !gt.overflow &&
          gt.solve > 0 &&
          gt.place > 0,
        'compact generalized-triangle strip keeps Solve/Place visible: ' + JSON.stringify(gt)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export const round96bClick = async (page, coords) => {
    const q = await page.evaluate((coords) => {
      const p = toScreen(H.C(...coords)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, coords);
    await page.mouse.click(q.x, q.y);
    await page.waitForTimeout(110);
  };

export const round96bClickFor = {
    select: [-0.4, 0],
    point: [-0.22, 0.22],
    geodesic: [0.2, 0.15],
    segment: [0.2, 0.15],
    ray: [0.2, 0.15],
    bisector: [0.2, 0.15],
    angleBisector: [0.2, 0.15],
    perpendicular: [0.2, 0.15],
    atDistance: [0.2, 0.15],
    midpoint: [0.2, 0.15],
    circle: [0, 0],
    arc: [0, 0],
    polygon: [-0.3, 0.2],
    regularPolygon: [-0.3, 0.2],
    hypercycle: [0, 0],
    horocycle: [1, 0],
    commonPerp: [0, 0],
    reflect: [-0.4, 0],
    rotate: [-0.4, 0],
    translate: [-0.4, 0],
    newIsometry: [-0.4, 0],
    applyIsometry: [-0.4, 0],
    measure: [-0.4, 0],
    tiling: [0.1, 0.1],
    generalizedTriangle: [0.1, 0.1],
    coordinateGrid: [0.1, 0.1],
    fundamental: [0.1, 0.1],
    text: [0.1, 0.1],
    label: [-0.4, 0],
    delete: [0.4, 0],
  };

export async function round96bSeed(page) {
    await page.evaluate(() => {
      setToolOptionsOpen(true);
      const A = HyperFig.constructPoint(H.C(-0.4, 0)),
        B = HyperFig.constructPoint(H.C(0.4, 0)),
        C = HyperFig.constructPoint(H.C(0, -0.4)),
        D = HyperFig.constructPoint(H.C(0, 0.4)),
        K = HyperFig.constructPoint(H.C(-0.2, 0.3)),
        g1 = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
        g2 = HyperFig.newObject('geodesic', { parents: [C.id, D.id] });
      HyperFig.newObject('polygon', { parents: [A.id, B.id, K.id] });
      HyperFig.newObject('isometry', { parents: [g1.id], mode: 'reflect', label: 'R' });
      window.prompt = () => 'renamed';
      HyperFig.commit();
    });
  }

test('Round 96b every tool has one shared top prompt that changes after a real click at 1024x768', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const tool of await page.evaluate(() => TOOLS.map((t) => t[0]))) {
        await page.goto('file://' + path.join(root, 'hyperfig.html'));
        await page.waitForTimeout(500);
        await round96bSeed(page);
        if (await page.evaluate((name) => tool !== name, tool))
          await page.click(`[data-tool="${tool}"]`);
        if (tool === 'generalizedTriangle')
          for (const [i, v] of [
            ['gtQ0', '4'],
            ['gtQ1', '0.8'],
            ['gtQ2', '0.9'],
          ])
            await page.fill('#' + i, v);
        const before = await page
          .locator('#toolInstruction')
          .evaluate((e) => ({ text: e.textContent, error: e.dataset.error }));
        assert(before.text.trim(), tool + ' has an initial instruction');
        await round96bClick(page, round96bClickFor[tool]);
        const out = await page.evaluate(() => {
          const e = document.getElementById('toolInstruction'),
            r = e.getBoundingClientRect();
          return {
            text: e.textContent,
            x: r.x,
            y: r.y,
            right: r.right,
            bottom: r.bottom,
            footer: document.getElementById('message').textContent,
          };
        });
        assert(
          out.text.trim() && (out.text !== before.text || out.error !== before.error),
          tool + ' advances its shared instruction: ' + JSON.stringify(out)
        );
        assert(
          out.x >= 0 && out.y >= 0 && out.right <= 1024 && out.bottom <= 768,
          tool + ' instruction stays in the viewport: ' + JSON.stringify(out)
        );
        assert(
          !out.text.toLowerCase().includes('error:'),
          tool + ' does not emit an undefined error'
        );
        assert(
          out.x ===
            (await page
              .locator('#toolStrip')
              .evaluate((e) => e.firstElementChild.getBoundingClientRect().x)),
          'first strip line is the shared prompt for ' + tool
        );
        assert(
          (await page
            .locator(
              '#gtStatus:not([hidden]),#domainStatus:not([hidden]),#isoCreatorPrompt:not([hidden]),#isoCreatorError:not([hidden]),#isoApplyPrompt:not([hidden])'
            )
            .count()) === 0,
          'no duplicate legacy instruction is visible for ' + tool
        );
      }
      // An intermediate on-object point is still step one of a geodesic, not completion.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await round96bSeed(page);
      await page.click('[data-tool="geodesic"]');
      await round96bClick(page, [0.2, 0.15]);
      assert(
        /^Direction is from .+ to Q: choose the second point\.$/.test(
          await page.locator('#toolInstruction').textContent()
        ),
        'intermediate snapping retains the directed next-point instruction'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 96b errors stay at the top until the next action; the footer keeps only passive results', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => {
        HyperFig.constructPoint(H.C(0, 0));
        HyperFig.commit();
      });
      await page.click('[data-tool="geodesic"]');
      for (let i = 0; i < 2; i++) await round96bClick(page, [0, 0]);
      let out = await page.evaluate(() => ({
        text: document.getElementById('toolInstruction').textContent,
        error: document.getElementById('toolInstruction').dataset.error,
        footer: document.getElementById('message').textContent,
      }));
      assert(
        out.error === 'true' && /distinct points/.test(out.text) && !out.footer,
        'current error is a coloured top-line warning without a footer duplicate: ' +
          JSON.stringify(out)
      );
      await round96bClick(page, [0.3, 0.1]);
      assert(
        (await page.locator('#toolInstruction').getAttribute('data-error')) === 'false' &&
          (await page.locator('#toolInstruction').textContent()).includes('second point'),
        'the next action clears the error and restores the next instruction'
      );
      await page.click('[data-model="klein"]');
      assert(
        (await page.locator('#message').textContent()) === 'Klein (projective) model' &&
          !(await page.locator('#toolInstruction').textContent()).includes('Klein (projective)'),
        'model information is only in the passive footer'
      );
      const before = await page.locator('#toolInstruction').textContent();
      await page.evaluate(() => copySVGToClipboard());
      assert(
        (await page.locator('#message').textContent()) === 'Copied SVG.' &&
          (await page.locator('#toolInstruction').textContent()) === before &&
          !(await page.locator('#toolInstruction').textContent()).includes('Copied SVG'),
        'short clipboard confirmation is footer-only'
      );
      const footer = await page.evaluate(() => {
        const e = document.getElementById('status'),
          r = e.getBoundingClientRect();
        return { parent: e.parentElement.id, bottom: r.bottom, viewport: innerHeight };
      });
      assert(
        footer.parent === 'app' && footer.bottom === footer.viewport,
        'the bottom bar remains anchored to the viewport bottom: ' + JSON.stringify(footer)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export async function pilot1ClickScreen(page, q) {
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  }

export async function pilot1ClickModel(page, z) {
    const q = await page.evaluate((z) => {
      const p = toScreen(H.C(z[0], z[1])),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await pilot1ClickScreen(page, q);
  }

export async function pilot1ClickPointId(page, id) {
    const q = await page.evaluate((id) => {
      const p = toScreen(resolve(id).point),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, id);
    await pilot1ClickScreen(page, q);
  }

export async function pilot1Point(page, z) {
    const count = await page.evaluate(() => HyperFig.state.objects.length);
    await page.click('[data-tool="point"]');
    await pilot1ClickModel(page, z);
    await page.waitForFunction((n) => HyperFig.state.objects.length > n, count);
    return page.evaluate(() => HyperFig.state.objects.at(-1).id);
  }

export async function pilot1Polygon(page, ids) {
    const count = await page.evaluate(
      () => HyperFig.state.objects.filter((o) => o.type === 'polygon').length
    );
    await page.click('[data-tool="polygon"]');
    for (const id of ids) await pilot1ClickPointId(page, id);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (n) => HyperFig.state.objects.filter((o) => o.type === 'polygon').length > n,
      count
    );
    return page.evaluate(
      () => HyperFig.state.objects.filter((o) => o.type === 'polygon').at(-1).id
    );
  }

export async function pilot1StackingScene(page) {
    const coords = [
        [-0.55, -0.35],
        [0.05, -0.35],
        [-0.25, 0.25],
        [-0.25, -0.2],
        [0.4, -0.2],
        [0.05, 0.4],
        [-0.55, 0.25],
        [0.05, 0.25],
        [-0.25, 0.65],
      ],
      points = [];
    for (const z of coords) points.push(await pilot1Point(page, z));
    return [
      await pilot1Polygon(page, points.slice(0, 3)),
      await pilot1Polygon(page, points.slice(3, 6)),
      await pilot1Polygon(page, points.slice(6, 9)),
    ];
  }

export async function pilot1NudgeScene(page) {
    const A = await pilot1Point(page, [-0.4, -0.15]),
      B = await pilot1Point(page, [0.35, 0.2]);
    await page.click('[data-tool="geodesic"]');
    await pilot1ClickPointId(page, A);
    await pilot1ClickPointId(page, B);
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'geodesic'));
    const g = await page.evaluate(
      () => HyperFig.state.objects.find((o) => o.type === 'geodesic').id
    );
    await page.click('[data-tool="midpoint"]');
    await pilot1ClickPointId(page, A);
    await pilot1ClickPointId(page, B);
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.mode === 'midpoint'));
    const mid = await page.evaluate(
      () => HyperFig.state.objects.find((o) => o.mode === 'midpoint').id
    );
    const count = await page.evaluate(() => HyperFig.state.objects.length),
      z = await page.evaluate((g) => {
        const r = resolve(g);
        return H.geodesicSegmentSamples(r.geo, r.from, r.to, 4)[1];
      }, g);
    await page.click('[data-tool="point"]');
    await pilot1ClickModel(page, [z.x, z.y]);
    await page.waitForFunction((n) => HyperFig.state.objects.length > n, count);
    const C = await page.evaluate(() => HyperFig.state.objects.at(-1).id);
    return { A, B, g, mid, C };
  }

export async function pilot1ScreenPoint(page, id) {
    await round104SettleView(page);
    return page.evaluate((id) => toScreen(pointValue(objectById(id))), id);
  }

export async function pilot1Select(page, ids) {
    await page.evaluate((ids) => {
      HyperFig.selected = new Set(ids);
      setTool('select');
      HyperFig.render();
      document.activeElement?.blur();
    }, ids);
  }

test('Pilot 1 stacking menus and shortcuts preserve multi-order, history, persistence, SVG and TikZ', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const [p1, p2, p3] = await pilot1StackingScene(page),
        selected = [p1, p2],
        polygons = () =>
          page.evaluate(() =>
            HyperFig.state.objects.filter((o) => o.type === 'polygon').map((o) => o.id)
          );
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'UI creates three polygons in draw order'
      );
      await pilot1Select(page, selected);
      for (const [key, expected, label] of [
        ['Control+]', [p3, p1, p2], 'forward'],
        ['Control+Shift+[', [p1, p2, p3], 'back'],
        ['Control+Shift+]', [p3, p1, p2], 'front'],
        ['Control+[', [p1, p2, p3], 'backward'],
      ]) {
        await page.keyboard.press(key);
        assert(
          JSON.stringify(await polygons()) === JSON.stringify(expected),
          key + ' moves the selection ' + label
        );
      }
      await pilot1Select(page, selected);
      await page.evaluate((ids) => openContextMenu(430, 170, ids), selected);
      for (const id of ['bring-front', 'bring-forward', 'send-backward', 'send-back'])
        assert(
          (await page.locator('#contextMenu [data-ctx="' + id + '"]').count()) === 1,
          'right-click offers ' + id
        );
      await page.click('#contextMenu [data-ctx="bring-forward"]');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'one-step forward preserves selected relative order'
      );
      await page.click('#menuBtn-edit');
      assert(
        await page.locator('#bringFrontBtn').isDisabled(),
        'front is disabled at a no-op extreme'
      );
      await page.click('#sendBackBtn');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'Edit sends the complete multi-selection to the back'
      );
      await page.keyboard.press('Control+Shift+]');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'Ctrl+Shift+] brings the selection to front'
      );
      const noOp = await page.evaluate(() => ({
        history: history.length,
        order: HyperFig.state.objects.map((o) => o.id),
      }));
      await page.keyboard.press('Control+Shift+]');
      assert(
        (await page.evaluate((n) => history.length === n, noOp.history)) &&
          JSON.stringify(await page.evaluate(() => HyperFig.state.objects.map((o) => o.id))) ===
            JSON.stringify(noOp.order),
        'a no-op extreme creates neither an edit nor history'
      );
      await page.keyboard.press('Control+z');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'undo restores the previous stacking'
      );
      await page.keyboard.press('Control+y');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'redo restores the new stacking'
      );
      const frontJson = await page.evaluate(() => saveText());
      await waitAutosave(
        page,
        (r) =>
          r &&
          JSON.stringify(
            JSON.parse(r.scene)
              .objects.filter((o) => o.type === 'polygon')
              .map((o) => o.id)
          ) === JSON.stringify([p3, p1, p2])
      );
      await page.evaluate(() => HyperFig.render());
      const exported = await page.evaluate(
        (ids) => {
          window.confirm = () => true;
          const svg = HyperFig.exportSVG(),
            doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
            order = [...doc.querySelectorAll('#sceneLayer > g > g.object')]
              .map((g) => g.dataset.id)
              .filter((id) => ids.includes(id)),
            tex = HyperFig.exportTikZ(),
            items = HyperFig.exportItems()
              .filter((i) => i.kind === 'polygon' && ids.includes(i.id))
              .map((i) => i.id);
          return {
            svg: order,
            items,
            texAt: [ids[2], ids[0], ids[1]].map((id) => tex.indexOf('(' + id + ')')),
          };
        },
        [p1, p2, p3]
      );
      assert(
        JSON.stringify(exported.svg) === JSON.stringify([p3, p1, p2]) &&
          JSON.stringify(exported.items) === JSON.stringify([p3, p1, p2]),
        'SVG and TikZ items follow canvas stacking: ' + JSON.stringify(exported)
      );
      assert(
        exported.texAt.every((x, i, a) => x >= 0 && (!i || x > a[i - 1])),
        'TikZ source emits fills in the new order: ' + exported.texAt
      );
      await page.evaluate((text) => HyperFigApp.loadScene(text), frontJson);
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'scene JSON load preserves stacking'
      );
      const layer = await page.evaluate(
        ({ p1, p2, p3 }) => {
          HyperFig.state.layers.push({ name: 'Layer 2', visible: true, locked: false });
          objectById(p3).layer = 'Layer 2';
          HyperFig.selected = new Set([p1, p2]);
          const before = HyperFig.state.objects.map((o) => o.id),
            h = history.length,
            changed = stackingOrder('front');
          HyperFig.render();
          return {
            changed,
            same:
              JSON.stringify(before) === JSON.stringify(HyperFig.state.objects.map((o) => o.id)),
            history: h === history.length,
            other: objectById(p3).layer,
            visual: [...document.querySelectorAll('#sceneLayer > g > g.object')]
              .map((g) => g.dataset.id)
              .filter((id) => [p1, p2, p3].includes(id)),
          };
        },
        { p1, p2, p3 }
      );
      assert(
        !layer.changed &&
          layer.same &&
          layer.history &&
          layer.other === 'Layer 2' &&
          JSON.stringify(layer.visual) === JSON.stringify([p1, p2, p3]),
        'stacking respects authoritative layer order and no-op extremes'
      );
      await pilot1Select(page, [p1, p2]);
      await page.keyboard.press('Control+g');
      const group = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return { id: g.id, parents: g.parents.slice() };
      });
      await page.keyboard.press('Control+[');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'a selected group moves backward as one unit'
      );
      const intact = await page.evaluate((id) => {
        const g = objectById(id);
        return {
          parents: g.parents.slice(),
          polygons: HyperFig.state.objects.filter((o) => o.type === 'polygon').map((o) => o.id),
        };
      }, group.id);
      assert(
        JSON.stringify(intact.parents) === JSON.stringify(group.parents) &&
          JSON.stringify(intact.polygons.slice(0, 2)) === JSON.stringify([p1, p2]),
        'group definitions and member relative order stay intact'
      );
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate(
          ({ id, parents }) => JSON.stringify(objectById(id).parents) === JSON.stringify(parents),
          group
        ),
        'group definition survives stacking undo'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Pilot 1 arrow nudges are screen-exact across zooms and models and constraints stay linked', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const ids = await pilot1NudgeScene(page);
      await pilot1Select(page, [ids.g, ids.mid, ids.C]);
      const cases = [
        ['disk', null, 'ArrowRight', 1, 0],
        ['disk', null, 'Shift+ArrowDown', 0, 10],
        ['disk', '#zoomInBtn', 'ArrowUp', 0, -1],
        ['disk', null, 'Shift+ArrowLeft', -10, 0],
        ['klein', '[data-model="klein"]', 'ArrowRight', 1, 0],
        ['klein', null, 'Shift+ArrowUp', 0, -10],
        ['halfplane', '[data-model="halfplane"]', 'ArrowDown', 0, 1],
        ['halfplane', null, 'Shift+ArrowRight', 10, 0],
        ['band', '[data-model="band"]', 'ArrowLeft', -1, 0],
        ['band', null, 'Shift+ArrowDown', 0, 10],
      ];
      for (const [model, control, key, dx, dy] of cases) {
        if (control) await page.click(control);
        await page.evaluate(() => document.activeElement?.blur());
        const before = await pilot1ScreenPoint(page, ids.A);
        const viewBefore = await page.evaluate(() => JSON.stringify(state.view));
        await page.keyboard.press(key);
        await page.waitForFunction(
          ({ id, before, view, dx, dy }) => {
            if (JSON.stringify(state.view) !== view) return false;
            const p = toScreen(pointValue(objectById(id)));
            return Math.abs(p.x - before.x - dx) < 1e-7 && Math.abs(p.y - before.y - dy) < 1e-7;
          },
          { id: ids.A, before, view: viewBefore, dx, dy }
        );
        const after = await pilot1ScreenPoint(page, ids.A);
        const viewAfter = await page.evaluate(() => JSON.stringify(state.view));
        assert(
          viewAfter === viewBefore,
          `${model} ${key} keeps the view unchanged: ${viewBefore} -> ${viewAfter}`
        );
        close(after.x - before.x, dx, 1e-7, model + ' ' + key + ' x');
        close(after.y - before.y, dy, 1e-7, model + ' ' + key + ' y');
        const linked = await page.evaluate((ids) => {
          const c = objectById(ids.C),
            m = objectById(ids.mid);
          return {
            cMode: c.mode,
            cParents: c.parents.slice(),
            mMode: m.mode,
            mParents: m.parents.slice(),
            cPoint: resolve(ids.C).point,
            mPoint: resolve(ids.mid).point,
          };
        }, ids);
        assert(
          linked.cMode === 'onObject' &&
            JSON.stringify(linked.cParents) === JSON.stringify([ids.g]) &&
            linked.mMode === 'midpoint' &&
            JSON.stringify(linked.mParents) === JSON.stringify([ids.A, ids.B]) &&
            linked.cPoint &&
            linked.mPoint,
          'dependents update without making constrained points free'
        );
      }
      await page.click('#tab-layers');
      await page.locator('#layers .row').first().locator('.iconbtn').nth(1).click();
      const lockedBefore = await page.evaluate(() => HyperFig.snapshot());
      await page.keyboard.press('ArrowRight');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, lockedBefore),
        'locked-layer selections do not nudge or gain history'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Pilot 1 nudge bursts coalesce undo/redo and editable targets and modified arrows are guarded', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1100, height: 800 });
      const A = await pilot1Point(page, [0.05, 0.05]);
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        autoFit = false;
        history = [];
        future = [];
      });
      const originalScene = await page.evaluate(() => HyperFig.snapshot()),
        origin = await pilot1ScreenPoint(page, A);
      await page.evaluate(() => {
        for (const [key, repeat] of [
          ['ArrowRight', false],
          ['ArrowDown', true],
        ]) {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true })
          );
          window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
        }
      });
      await page.waitForFunction(() => history.length === 1 && !nudgeBurst);
      assert(
        await page.evaluate(() => history.length === 1),
        'rapid mixed and auto-repeat arrows produce one undo entry'
      );
      const firstScene = await page.evaluate(() => HyperFig.snapshot()),
        first = await pilot1ScreenPoint(page, A);
      close(first.x - origin.x, 1, 1e-8);
      close(first.y - origin.y, 1, 1e-8);
      await page.evaluate(() => {
        for (const [key, shiftKey] of [
          ['ArrowLeft', true],
          ['ArrowUp', false],
        ]) {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
          );
          window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
        }
      });
      await page.waitForFunction(() => history.length === 2 && !nudgeBurst);
      assert(
        await page.evaluate(() => history.length === 2),
        'a later quiet-separated burst produces a second undo entry'
      );
      const secondScene = await page.evaluate(() => HyperFig.snapshot()),
        second = await pilot1ScreenPoint(page, A);
      close(second.x - origin.x, -9, 1e-8);
      close(second.y - origin.y, 0, 1e-8);
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, firstScene),
        'first undo restores the exact scene after burst one'
      );
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, originalScene),
        'second undo restores the exact original scene'
      );
      await page.keyboard.press('Control+y');
      await page.keyboard.press('Control+y');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, secondScene),
        'redo reaches the exact final scene after burst two'
      );
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'pilotEditableFields';
        host.innerHTML =
          '<input id="pilotInput"><textarea id="pilotTextarea"></textarea><select id="pilotSelect"><option>a</option></select><div id="pilotContent" contenteditable="true" tabindex="0">text</div>';
        document.body.appendChild(host);
      });
      for (const id of ['pilotInput', 'pilotTextarea', 'pilotSelect', 'pilotContent']) {
        const before = await page.evaluate(() => HyperFig.snapshot());
        await page.focus('#' + id);
        await page.keyboard.press('ArrowRight');
        assert(
          await page.evaluate((before) => HyperFig.snapshot() === before, before),
          id + ' does not nudge'
        );
      }
      await page.click('#menuBtn-edit');
      const menuBefore = await page.evaluate(() => HyperFig.snapshot());
      await page.keyboard.press('ArrowDown');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, menuBefore),
        'menu arrow navigation never nudges'
      );
      await page.keyboard.press('Escape');
      await pilot1Select(page, [A]);
      for (const key of ['Control+ArrowRight', 'Meta+ArrowRight', 'Alt+ArrowRight']) {
        const before = await page.evaluate(() => HyperFig.snapshot());
        await page.keyboard.press(key);
        assert(
          await page.evaluate((before) => HyperFig.snapshot() === before, before),
          key + ' is not hijacked'
        );
      }
      const flush = await page.evaluate(() => {
        history = [];
        future = [];
        HyperFig.selected = new Set([HyperFig.state.objects[0].id]);
        setTool('select');
        document.activeElement?.blur();
        return true;
      });
      assert(flush);
      await page.keyboard.press('ArrowRight');
      await page.click('[data-tool="point"]');
      assert(
        await page.evaluate(() => history.length === 1),
        'a tool change flushes the pending burst before the next edit'
      );
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        history = [];
        future = [];
      });
      await page.keyboard.press('ArrowRight');
      const saved = await page.evaluate(() => {
        const text = saveText();
        return {
          history: history.length,
          pending: !!nudgeBurst,
          objects: JSON.parse(text).objects.length,
          text,
        };
      });
      assert(
        saved.history === 0 && saved.pending && saved.objects === 1,
        'passive serialization preserves the pending burst and captures its current objects'
      );
      await page.evaluate(() => {
        window.__pilotExplicitSave = null;
        io.saveText = (name, text) => {
          window.__pilotExplicitSave = { name, text };
        };
      });
      await page.keyboard.press('Control+s');
      const explicit = await page.evaluate(() => ({
        history: history.length,
        pending: !!nudgeBurst,
        download: window.__pilotExplicitSave,
        current: saveText(),
      }));
      assert(
        explicit.history === 1 &&
          !explicit.pending &&
          explicit.download &&
          explicit.download.text === explicit.current,
        'an explicit save still flushes exactly one pending burst before downloading the current scene'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
