import { C, H, assert, close, context, geo, launchPage, settleView, spawnSync, test, testFile, waitAutosave } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 90/92 trim replaces geodesics and arcs, hides dependent carriers and undoes once', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          C = fr.constructPoint(H.C(0.15, 0)),
          D = fr.constructPoint(H.C(0.2, 0.3));
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, C: C.id, D: D.id };
      });
      const open = (ids) =>
        page.evaluate((ids) => {
          HyperFig.selected = new Set(ids);
          openContextMenu(innerWidth / 2, 180, ids);
        }, ids);
      await open([ids.g, ids.C]);
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'geodesic plus a point on it offers Trim'
      );
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      let first = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return {
          type: o.type,
          parents: o.parents,
          full: !!objectById('o3'),
          exports: HyperFig.exportItems().filter((i) => i.id === 'o3').length,
        };
      });
      assert(
        first.type === 'segment' &&
          first.parents.join(',') === `${ids.A},${ids.C}` &&
          !first.full &&
          first.exports === 0,
        'trim removes the residual independent geodesic: ' + JSON.stringify(first)
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          (id) => !!objectById(id) && !HyperFig.state.objects.some((o) => o.type === 'segment'),
          ids.g
        ),
        'one undo restores the original geodesic and removes the segment'
      );
      await open([ids.g, ids.C]);
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-1"]').click();
      const second = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, kind: r.kind, parents: o.parents, from: r.from, to: r.to };
      });
      assert(
        second.type === 'segment' &&
          second.kind === 'segment' &&
          second.parents.join(',') === `${ids.B},${ids.C}`,
        'second defining endpoint also trims to the selected point: ' + JSON.stringify(second)
      );
      await page.evaluate(() => HyperFig.undo());
      await open([ids.g, ids.D]);
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 0,
        'off-geodesic point does not offer Trim'
      );
      const dependent = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const C = fr.constructPoint(H.C(-0.4, 0)),
          D = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [C.id, D.id] }),
          A = fr.constructPoint(H.C(0, -0.4)),
          B = fr.constructPoint(H.C(0, 0.4)),
          h = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          E = fr.newObject('point', {
            parents: [g.id, h.id],
            mode: 'intersection',
            x: H.Num(0),
            y: H.Num(0),
          });
        fr.selected = new Set([g.id, E.id]);
        openContextMenu(innerWidth / 2, 180, [g.id, E.id]);
        return { C: C.id, E: E.id, g: g.id };
      });
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      const hidden = await page.evaluate((ids) => {
        const s = HyperFig.state.objects.at(-1);
        return {
          carrierVisible: objectById(ids.g).visible,
          dependent: resolve(ids.E).point,
          exports: HyperFig.exportItems().filter((i) => i.id === ids.g).length,
          parents: s.parents,
        };
      }, dependent);
      assert(
        hidden.carrierVisible === false &&
          hidden.dependent.x === 0 &&
          hidden.dependent.y === 0 &&
          hidden.exports === 0 &&
          hidden.parents.join(',') === `${dependent.C},${dependent.E}`,
        'dependent geodesic remains only as a hidden carrier: ' + JSON.stringify(hidden)
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate((id) => objectById(id).visible, dependent.g),
        'dependent-carrier trim is also one undo step'
      );
      const arc = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          carrier = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          arc = fr.newObject('arc', { parents: [carrier.id, A.id, B.id] }),
          C = fr.constructPoint(H.C(0.15, 0));
        fr.selected = new Set([arc.id, C.id]);
        openContextMenu(innerWidth / 2, 180, [arc.id, C.id]);
        return { A: A.id, B: B.id, C: C.id, carrier: carrier.id, arc: arc.id };
      });
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'geodesic-backed arc offers Trim'
      );
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      const cutArc = await page.evaluate((ids) => {
        const s = HyperFig.state.objects.at(-1);
        return {
          arcPresent: !!objectById(ids.arc),
          carrierVisible: objectById(ids.carrier).visible,
          parents: s.parents,
          type: s.type,
        };
      }, arc);
      assert(
        !cutArc.arcPresent &&
          cutArc.carrierVisible &&
          cutArc.parents.join(',') === `${arc.A},${arc.C}` &&
          cutArc.type === 'segment',
        'arc is replaced by its segment while its independent carrier remains: ' +
          JSON.stringify(cutArc)
      );
      await page.evaluate(() => HyperFig.undo());
      const arcDependent = await page.evaluate((ids) => {
        const h0 = HyperFig.constructPoint(H.C(0.15, -0.3)),
          h1 = HyperFig.constructPoint(H.C(0.15, 0.3)),
          h = HyperFig.newObject('geodesic', { parents: [h0.id, h1.id] }),
          E = HyperFig.newObject('point', {
            parents: [ids.arc, h.id],
            mode: 'intersection',
            x: H.Num(0.15),
            y: H.Num(0),
          });
        HyperFig.selected = new Set([ids.arc, E.id]);
        openContextMenu(innerWidth / 2, 180, [ids.arc, E.id]);
        return E.id;
      }, arc);
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-1"]').click();
      const hiddenArc = await page.evaluate(
        ({ arcId, eId }) => {
          const a = objectById(arcId);
          return {
            exists: !!a,
            visible: a?.visible,
            dependent: !!resolve(eId).point,
            exports: HyperFig.exportItems().filter((i) => i.id === arcId).length,
          };
        },
        { arcId: arc.arc, eId: arcDependent }
      );
      assert(
        hiddenArc.exists &&
          hiddenArc.visible === false &&
          hiddenArc.dependent &&
          hiddenArc.exports === 0,
        'dependent arc remains hidden and its intersection resolves: ' + JSON.stringify(hiddenArc)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 89 angled rays respect CCW direction, clicked side and changes of base object', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          O = fr.constructPoint(H.C());
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, O: O.id };
      });
      await page.click('[data-tool="ray"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#quantity', '90deg');
      const at = async (z) =>
        page.evaluate((z) => {
          const q = toScreen(z),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: q.x + r.left, y: q.y + r.top };
        }, z);
      for (const x of [0.25, -0.25]) {
        const origin = await at({ x: 0, y: 0 });
        await page.mouse.click(origin.x, origin.y);
        const carrier = await at({ x, y: 0 });
        await page.mouse.click(carrier.x, carrier.y);
        await page.waitForFunction(() => HyperFig.state.objects.at(-1).type === 'ray');
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects.at(-1),
            r = resolve(o.id);
          return {
            mode: o.mode,
            direction: o.direction,
            from: r.from,
            to: r.to,
            angle: val(o.angle),
            carrier: o.parents[1],
            origin: o.parents[0],
          };
        });
        assert(
          got.mode === 'angleFrom' &&
            got.carrier === setup.g &&
            got.origin === 'o4' &&
            got.direction === Math.sign(x),
          'angle-defined ray retains carrier, origin and clicked orientation: ' +
            JSON.stringify(got)
        );
        close(got.from.x, 0, 1e-12, 'angled ray starts at origin');
        close(got.from.y, 0, 1e-12, 'angled ray origin y');
        close(got.to.x, 0, 1e-10, 'CCW 90 degrees is vertical');
        close(got.to.y, Math.sign(x), 1e-10, 'clicked side controls CCW direction');
        close(got.angle, Math.PI / 2, 1e-12, 'degree input stays exact');
      }
      const ray = await page.evaluate(() => {
        const base = HyperFig.state.objects.filter((o) => o.type === 'ray').at(-2),
          o = HyperFig.newObject('ray', {
            parents: [base.parents[0], base.id],
            mode: 'angleFrom',
            angle: parseAngleExpr('90deg'),
            direction: 1,
          }),
          r = resolve(o.id);
        HyperFig.commit();
        return {
          base: base.id,
          id: o.id,
          from: r.from,
          to: r.to,
          mode: o.mode,
          carrier: o.parents[1],
        };
      });
      assert(
        ray.mode === 'angleFrom' &&
          ray.carrier === ray.base &&
          Math.abs(ray.to.x + 1) < 1e-10 &&
          Math.abs(ray.to.y) < 1e-10,
        'another 90 degrees from an upward ray points left: ' + JSON.stringify(ray)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 89 context menus offer Extend and only relevant actions', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        localStorage.removeItem('hyperfig.clipboard.v1');
        const A = fr.constructPoint(H.C(-0.3, -0.1)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          s = fr.newObject('segment', { parents: [A.id, B.id] }),
          r = fr.newObject('ray', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, s: s.id, r: r.id };
      });
      const menu = async (id) =>
        page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          openContextMenu(innerWidth / 2, 180, [id]);
          return [...document.querySelectorAll('#contextMenu .ctx-item')].map((e) => e.dataset.ctx);
        }, id);
      let items = await menu(ids.A);
      for (const expected of ['points'])
        assert(items.includes(expected), 'point has its relevant ' + expected + ' menu');
      for (const absent of [
        'fill',
        'extend',
        'group-selection',
        'ungroup-selection',
        'apply-isometry',
        'paste-selection',
      ])
        assert(
          !items.includes(absent),
          'point does not show ' + absent + ': ' + JSON.stringify(items)
        );
      await page.evaluate(() => closeContextMenu());
      items = await menu(ids.s);
      assert(items.includes('extend'), 'segment offers Extend');
      assert(!items.includes('points'), 'segment does not offer Points');
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const segmentGeo = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        segmentGeo.type === 'geodesic' &&
          segmentGeo.kind === 'geodesic' &&
          segmentGeo.parents.join(',') === `${ids.A},${ids.B}`,
        'Extend creates a linked complete geodesic: ' + JSON.stringify(segmentGeo)
      );
      items = await menu(ids.r);
      assert(items.includes('extend'), 'ray also offers Extend');
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const rayGeo = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        rayGeo.type === 'geodesic' &&
          rayGeo.kind === 'geodesic' &&
          rayGeo.parents.join(',') === `${ids.A},${ids.B}`,
        'ray extends to the same complete geodesic'
      );
      const multi = await page.evaluate(() => {
        HyperFig.selected = new Set(['o1', 'o2']);
        openContextMenu(innerWidth / 2, 180, ['o1', 'o2']);
        return [...document.querySelectorAll('#contextMenu .ctx-item')].map((e) => e.dataset.ctx);
      });
      assert(
        multi.includes('group-selection') &&
          !multi.includes('ungroup-selection') &&
          multi.includes('points'),
        'multi-selection exposes Group only when applicable: ' + JSON.stringify(multi)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Builder 2 Objects rows select and render the inspector without an exception', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => {
        HyperFig.state.theme = 'dark';
        HyperFig.syncUI();
      });
      await page.click('[data-tool="point"]');
      await page.click('#canvas', { position: { x: 450, y: 350 } });
      await page.click('#tab-objects');
      await page.locator('#objectList .obj[data-id="o1"]').click();
      await page.waitForFunction(
        () => document.querySelector('.tab[aria-selected="true"]')?.dataset.tab === 'selection'
      );
      const got = await page.evaluate(() => ({
        selected: [...HyperFig.selected],
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        controls: document.querySelectorAll('#inspector input, #inspector select').length,
      }));
      assert(
        got.selected.length === 1 &&
          got.selected[0] === 'o1' &&
          got.tab === 'selection' &&
          got.controls > 0,
        'ungrouped row opens a populated Selection inspector: ' + JSON.stringify(got)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Builder 2 wrapped length labels avoid collisions and have an independent show switch', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const d = fr.newObject('fundamental', { preset: 'bolza', kind: 'surface', layers: 1 }),
          a = createAxisObject(d.id, 'd'),
          b = createAxisObject(d.id, 'd C b A');
        fr.selected = new Set([b.id]);
        fr.updateInspector();
        fr.commit();
        fr.render();
        return { a: a.id, b: b.id };
      });
      const before = await page.evaluate((ids) => {
        const a = objectById(ids.a),
          b = objectById(ids.b),
          pa = wrappedLengthLabelPoint(a, resolve(a.id)),
          pb = wrappedLengthLabelPoint(b, resolve(b.id)),
          items = HyperFig.exportItems().filter((i) => i.id.endsWith('-length')),
          tex = HyperFig.exportTikZ(),
          svg = ((window.confirm = () => true), HyperFig.exportSVG());
        return {
          pa,
          pb,
          items,
          tex,
          svg,
          scale: HyperFig.state.view.scale,
          control: !!document.getElementById('wrappedShowLength'),
        };
      }, ids);
      assert(
        before.control &&
          before.pa.y > before.pb.y &&
          (before.pa.y - before.pb.y) * before.scale >= 17,
        'canvas labels are one line apart: ' + JSON.stringify([before.pa, before.pb])
      );
      assert(
        before.items.length === 2 &&
          before.items[0].point.y > before.items[1].point.y &&
          Math.abs(before.items[0].point.y - before.items[1].point.y) > 0.15,
        'TikZ anchors are staggered: ' + JSON.stringify(before.items.map((i) => i.point))
      );
      assert(
        before.tex.includes('L = 3.06') &&
          before.tex.includes('L = 4.90') &&
          before.svg.includes('3.06') &&
          before.svg.includes('4.90'),
        'both original lengths are exported'
      );
      if (latexCheck.status === 0) compileTikZ('builder2-wrapped-labels', before.tex, true);
      await page.click('[data-tab="group"]');
      await page.click('#wrappedShowLength');
      const hidden = await page.evaluate(() =>
        HyperFig.exportItems()
          .filter((i) => i.id.endsWith('-length'))
          .map((i) => i.id)
      );
      assert(
        hidden.length === 1 && hidden[0] === ids.a + '-length',
        'Show length hides only the selected wrapped label: ' + JSON.stringify(hidden)
      );
      await page.click('#wrappedShowLength');
      assert(
        await page.evaluate(
          () => HyperFig.exportItems().filter((i) => i.id.endsWith('-length')).length === 2
        ),
        'second click restores the length'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 88 Abandon and close preserve new drawing while clearing the old autosave', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      for (const control of ['startNewAutosave', 'closeAutosaveBanner']) {
        await page.evaluate(() => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.selected = new Set();
          renderCache.clear();
          fr.constructPoint(H.C(0.12, 0.08));
          fr.commit();
        });
        await waitAutosave(page, (r) => r && JSON.parse(r.scene).objects.length === 1);
        await page.reload();
        await page.waitForSelector('#autosaveBanner', { state: 'visible' });
        assert(
          (await page.locator('#startNewAutosave').textContent()) === 'Abandon',
          'old Start new action is renamed'
        );
        await page.click('[data-tool="point"]');
        await page.click('#canvas', { position: { x: 430, y: 390 } });
        const before = await page.evaluate(() => saveText());
        assert(
          JSON.parse(before).objects.length === 1,
          'a new point exists before dismissing the recovery offer'
        );
        await page.click('#' + control);
        assert(
          await page.evaluate(() => HyperFig.state.objects.length === 1),
          'drawing is preserved by ' + control
        );
        assert(
          await page.evaluate((before) => saveText() === before, before),
          'scene JSON is unchanged by ' + control
        );
        assert(await page.locator('#autosaveBanner').isHidden(), 'banner closes after ' + control);
        await waitAutosave(page, (r) => !r);
      }
      const close = await page
        .locator('#closeAutosaveBanner')
        .evaluate((e) => ({ label: e.getAttribute('aria-label'), text: e.textContent }));
      assert(
        close.label === 'Abandon autosave and close' && close.text === '×',
        'small close control has an explicit accessible action name: ' + JSON.stringify(close)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 75 preset tilings are group-invariant and alignment repairs a misaligned stored scene', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          p: 7,
          q: 3,
          n: 14,
          angle: Math.PI / 7,
          misalign: Math.PI / 14,
          alignedRotation: 0,
        },
        {
          preset: 'bolza',
          p: 8,
          q: 3,
          n: 8,
          angle: Math.PI / 8,
          misalign: 0,
          alignedRotation: Math.PI / 8,
        },
      ]) {
        await page.evaluate(
          ({ preset, p, q }) => {
            renderCache.clear();
            history = [];
            future = [];
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            HyperFig.state.view.motion = null;
            HyperFig.selected = new Set();
            const domain = HyperFig.newObject('fundamental', {
                preset,
                kind: 'surface',
                layers: 1,
                sideLabels: 'numbers',
              }),
              tiling = HyperFig.newObject('tessellation', {
                p,
                q,
                layers: 2,
                clipId: domain.id,
                fillDomain: true,
              });
            HyperFig.selected = new Set([tiling.id]);
            HyperFig.commit();
            HyperFig.render();
          },
          { preset: cfg.preset, p: cfg.p, q: cfg.q }
        );
        const initial = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            d = resolve(o.clipId),
            r = resolve(o.id),
            check = tilingGroupCheck(o),
            vertices = r.tessellation.polygons[0],
            direction = (z) => Math.atan2(z.y, z.x),
            separation = Math.max(
              ...vertices.map((z) =>
                Math.min(
                  ...d.domain.map((v) => {
                    const a = direction(z) - direction(v);
                    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
                  })
                )
              )
            );
          return {
            check,
            warning: document.getElementById('tilingGroupWarning')?.textContent || '',
            separation,
            count: r.tessellation.polygons.length,
            rotation: tilingRotation(o, d.domain).angle,
          };
        });
        assert(
          initial.check.applicable && initial.check.valid && initial.check.error < 1e-9,
          cfg.preset + ' default invariance: ' + JSON.stringify(initial)
        );
        assert(
          initial.separation < 1e-10,
          cfg.preset + ' tile vertices do not point at domain vertices: ' + initial.separation
        );
        assert(!initial.warning, cfg.preset + ' default must not warn');
        assert(
          Math.abs(Math.abs(initial.rotation) - cfg.angle) < 1e-12,
          cfg.preset + ' preset rotation'
        );
        await page.evaluate((misalign) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            before = HyperFig.snapshot();
          o.rotation = misalign;
          HyperFig.commit(before);
          HyperFig.render();
        }, cfg.misalign);
        await page.waitForFunction(() => !!document.getElementById('tilingGroupWarning'));
        const bad = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation');
          return {
            check: tilingGroupCheck(o),
            warning: document.getElementById('tilingGroupWarning').textContent,
            button: document.getElementById('alignTilingGroup')?.textContent,
          };
        });
        assert(
          !bad.check.valid &&
            bad.check.error > 1e-9 &&
            /the tiling is not invariant under side pairing \d+: tiles will not match across glued sides/.test(
              bad.warning
            ) &&
            bad.button === 'Align tiling to the group',
          cfg.preset + ' misalignment warning: ' + JSON.stringify(bad)
        );
        await page.click('[data-tab="group"]');
        await page.click('#alignTilingGroup');
        await page.waitForFunction(() => !document.getElementById('tilingGroupWarning'));
        const aligned = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            saved = saveText(),
            check = tilingGroupCheck(o);
          loadScene(saved);
          const loaded = HyperFig.state.objects.find((o) => o.type === 'tessellation');
          return {
            check,
            reloaded: tilingGroupCheck(loaded),
            rotation: loaded.rotation,
            centre: loaded.rotationCentre,
          };
        });
        assert(
          aligned.check.valid &&
            aligned.check.error < 1e-9 &&
            aligned.reloaded.valid &&
            aligned.reloaded.error < 1e-9 &&
            Math.abs(aligned.rotation - cfg.alignedRotation) < 1e-12,
          cfg.preset + ' alignment and persistence: ' + JSON.stringify(aligned)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 74 paper side numbering is editable without changing pairings and survives scene JSON', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        { preset: 'klein', numbers: [5, 3, 6, 4, 7, 5, 1, 6, 2, 7, 3, 1, 4, 2] },
        { preset: 'bolza', numbers: [3, 4, 1, 2, 3, 4, 1, 2] },
      ]) {
        await page.evaluate((cfg) => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          setToolOptionsOpen(true);
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset: cfg.preset,
            kind: 'surface',
            layers: 1,
            sideLabels: 'numbers',
            sideNumbers: HyperDomain.preset(cfg.preset).sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, cfg);
        await page.waitForFunction(() =>
          HyperFig.state.objects.some((o) => o.type === 'fundamental')
        );
        const initial = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            labels = domainSideLabelData(o, r)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            pairs = r.pairs.map((p) => ({
              source: p.source,
              target: p.target,
              reflected: p.reflected,
              map: p.map,
            }));
          return {
            stored: o.sideNumbers,
            resolved: r.sideNumbers,
            labels,
            pairs: JSON.stringify(pairs),
          };
        });
        assert(
          JSON.stringify(initial.stored) === JSON.stringify(cfg.numbers) &&
            JSON.stringify(initial.resolved) === JSON.stringify(cfg.numbers) &&
            JSON.stringify(initial.labels) === JSON.stringify(cfg.numbers.map(String)),
          cfg.preset + ' paper numbering: ' + JSON.stringify(initial)
        );
        await page.click('[data-tab="group"]');
        await settleView(page);
        await page.selectOption('#domainPanelLabels', 'letters');
        await page.waitForFunction((expected) => {
          const o = HyperFig.state.objects[0];
          return (
            domainSideLabelData(o, resolve(o.id)).filter((x) => x.text.includes('⁻¹')).length ===
            expected
          );
        }, cfg.numbers.length / 2);
        const letters = await page.evaluate(() => {
          const o = HyperFig.state.objects[0];
          return domainSideLabelData(o, resolve(o.id))
            .sort((a, b) => a.side - b.side)
            .map((x) => x.text);
        });
        assert(
          letters.filter((x) => x.includes('⁻¹')).length === cfg.numbers.length / 2,
          cfg.preset + ' inverse labels before numbering edit'
        );
        const custom = cfg.numbers.map((_, i) => i + 11);
        await page.selectOption('#domainPanelLabels', 'numbers');
        await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'numbers');
        await page.fill('#domainPanelNumbers', custom.join(', '));
        await page.waitForFunction((expected) => {
          const input = document.getElementById('domainPanelNumbers');
          return document.activeElement === input && input.value === expected;
        }, custom.join(', '));
        await page.evaluate(() => blurPanelEditors());
        await page.waitForFunction(
          (expected) =>
            JSON.stringify(HyperFig.state.objects[0].sideNumbers) === JSON.stringify(expected),
          custom
        );
        await page.selectOption('#domainPanelLabels', 'letters');
        const editedLetters = await page.evaluate(() => {
          const o = HyperFig.state.objects[0];
          return domainSideLabelData(o, resolve(o.id))
            .sort((a, b) => a.side - b.side)
            .map((x) => x.text);
        });
        assert(
          JSON.stringify(editedLetters) === JSON.stringify(letters),
          cfg.preset + ' numbering edit changed generator or inverse labels'
        );
        await page.selectOption('#domainPanelLabels', 'numbers');
        const edited = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            pairs = r.pairs.map((p) => ({
              source: p.source,
              target: p.target,
              reflected: p.reflected,
              map: p.map,
            }));
          return {
            pairs: JSON.stringify(pairs),
            labels: domainSideLabelData(o, r)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            saved: saveText(),
          };
        });
        assert(
          edited.pairs === initial.pairs,
          cfg.preset + ' numbering edit changed a side-pairing matrix'
        );
        assert(
          JSON.stringify(edited.labels) === JSON.stringify(custom.map(String)),
          cfg.preset + ' custom labels'
        );
        const loaded = await page.evaluate((saved) => {
          loadScene(saved);
          const o = HyperFig.state.objects[0];
          HyperFig.selected = new Set([o.id]);
          HyperFig.updateInspector();
          return {
            stored: o.sideNumbers,
            resolved: resolve(o.id).sideNumbers,
            field: document.getElementById('domainPanelNumbers').value,
          };
        }, edited.saved);
        assert(
          JSON.stringify(loaded.stored) === JSON.stringify(custom) &&
            JSON.stringify(loaded.resolved) === JSON.stringify(custom) &&
            loaded.field === custom.join(', '),
          cfg.preset + ' numbering save/load: ' + JSON.stringify(loaded)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 93 custom LaTeX packages and macros reach every TikZ route and compile', () => {
    const latex = {
      preamble: '\\usepackage{amssymb}',
      macros: '\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}',
    };
    const items = [
        {
          id: 'label',
          kind: 'label',
          point: C(),
          text: '$\\Lsys\\in\\mathbb{S}$',
          comment: 'custom macro',
        },
      ],
      tex = context.tikzExportSources(items, 'disk', 'paper', {
        output: 'standalone',
        macros: 'inline',
        size: 'natural',
        latex,
      }).tex;
    assert(
      tex.includes('\\usepackage{amssymb}') &&
        tex.includes('\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}') &&
        tex.includes('$\\Lsys\\in\\mathbb{S}$'),
      'standalone carries package, macro definition and use'
    );
    const pkg = context.tikzExportSources(items, 'disk', 'paper', {
      output: 'standalone',
      macros: 'sty',
      size: 'natural',
      latex,
    });
    assert(
      pkg.sty.includes('\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}') &&
        pkg.tex.includes('\\usepackage{amssymb}'),
      'separate hyperfig.sty retains macros and document packages'
    );
    if (latexCheck.status === 0) {
      compileTikZ('round93-custom-latex', tex, true);
      const text = spawnSync('pdftotext', [testFile('round93-custom-latex.pdf'), '-'], {
        encoding: 'utf8',
      });
      assert(
        text.status === 0 && /Lsys|L\s*sys/.test(text.stdout),
        'compiled PDF contains the expanded macro value: ' + text.stdout
      );
    }
  });
