import { C, H, ISO, assert, close, launch, round104SettleView, test, waitForInteraction } from '../lib/harness.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 63 composition, inverse, matrices and pair mismatch validation', async () => {
    const { browser, page, errors } = await launch();
    const clickId = async (id) => {
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      await page.mouse.click(q.x, q.y);
      await waitForInteraction(page);
    };
    const mode = async (name) => {
      if ((await page.getAttribute('#toolStrip', 'data-tool')) !== 'newIsometry')
        await page.click('[data-tool="newIsometry"]');
      await page.click(`[data-iso-mode="${name}"]`);
    };
    const defs = () =>
      page.evaluate(() =>
        HyperFig.state.objects
          .filter((o) => o.type === 'isometry')
          .map((o) => ({ id: o.id, mode: o.mode }))
      );
    const latest = async () => {
      if (await page.locator('#isoCreatorSave').isVisible()) await page.click('#isoCreatorSave');
      return page.evaluate(
        () => HyperFig.state.objects.filter((o) => o.type === 'isometry').at(-1)?.id
      );
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const base = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const c = HyperFig.constructPoint(H.C()),
          iso = HyperFig.newObject('isometry', {
            mode: 'rotate',
            parents: [c.id],
            angle: H.Num(0.6),
          });
        HyperFig.render();
        return { c: c.id, iso: iso.id };
      });
      await mode('inverse');
      await page.click(`[data-iso-reference="${base.iso}"]`);
      await page.click('#isoCreatorSave');
      let all = await defs();
      assert(
        await page.evaluate(
          ([a, b]) => ISO.same(resolve(a).transform, ISO.inverse(resolve(b).transform)),
          [all[1].id, all[0].id]
        ),
        'inverse matches the engine'
      );
      await mode('compose');
      await page.click(`[data-iso-reference="${all[0].id}"]`);
      await page.click(`[data-iso-reference="${all[1].id}"]`);
      await page.click('#isoCreatorSave');
      let id = await latest();
      assert(
        await page.evaluate(
          ([iso, a, b]) =>
            ISO.same(
              resolve(iso).transform,
              ISO.compose(resolve(b).transform, resolve(a).transform)
            ),
          [id, all[0].id, all[1].id]
        ),
        'ordered composition matches the engine'
      );

      await mode('matrix');
      for (const [i, v] of [
        ['0', 'exp(0.2)'],
        ['1', '0'],
        ['2', '0'],
        ['3', 'exp(-0.2)'],
      ])
        await page.fill('#isoCreatorM' + i, v);
      await page.click('#isoCreatorSave');
      id = await latest();
      assert(
        await page.evaluate(
          (id) =>
            ISO.same(
              resolve(id).transform,
              ISO.fromUhpMatrix([
                [Math.exp(0.2), 0],
                [0, Math.exp(-0.2)],
              ])
            ),
          id
        ),
        'half-plane real matrix'
      );
      await mode('matrix');
      await page.selectOption('#isoMatrixChart', 'disk');
      for (const [i, v] of [
        ['0', '0.8'],
        ['1', '0.6'],
        ['2', '0'],
        ['3', '0'],
      ])
        await page.fill('#isoCreatorM' + i, v);
      await page.click('#isoCreatorSave');
      id = await latest();
      assert(
        await page.evaluate(
          (id) => ISO.same(resolve(id).transform, ISO.make(H.C(0.8, 0.6), H.C())),
          id
        ),
        'disk PSL(2,C) matrix'
      );
      await mode('matrix');
      await page.fill('#isoCreatorM0', '0');
      let count = (await defs()).length;
      await page.click('#isoCreatorSave');
      assert(
        (await defs()).length === count &&
          /invertible/.test(await page.textContent('#toolInstruction')),
        'singular matrix does not save'
      );
      await page.click('#isoCreatorCancel');

      const ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C()),
          B = HyperFig.constructPoint(H.C(0.2, 0)),
          Ap = HyperFig.constructPoint(H.C(0.1, 0.1)),
          Bp = HyperFig.constructPoint(H.C(0.4, 0.2));
        HyperFig.render();
        return { A: A.id, B: B.id, Ap: Ap.id, Bp: Bp.id };
      });
      count = (await defs()).length;
      await mode('pair');
      for (const k of ['A', 'B', 'Ap', 'Bp']) await clickId(ids[k]);
      await page.click('#isoCreatorSave');
      assert(
        (await defs()).length === count &&
          (await page.textContent('#toolInstruction')).includes('Distance mismatch'),
        'pair mismatch warns on Save without saving'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 63 legacy names, row edit, duplicate and one-step detach/delete undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const legacy = await page.evaluate(() => {
        const data = HyperFigApp.getScene();
        data.objects = [
          {
            id: 'old',
            type: 'isometry',
            label: '',
            visible: true,
            layer: 'Layer 1',
            style: 'main',
            parents: [],
            mode: 'matrix',
            matrix: [
              [H.Num(1), H.Num(0)],
              [H.Num(0), H.Num(1)],
            ],
            reflected: false,
          },
          {
            id: 'named',
            type: 'isometry',
            label: 'Keep me',
            visible: true,
            layer: 'Layer 1',
            style: 'main',
            parents: [],
            mode: 'matrix',
            matrix: [
              [H.Num(1), H.Num(0)],
              [H.Num(0), H.Num(1)],
            ],
            reflected: false,
          },
        ];
        HyperFigApp.loadScene(JSON.stringify(data));
        showTab('isometries');
        HyperFig.render();
        return [...document.querySelectorAll('.isometry-name')].map((x) => x.value);
      });
      assert(
        legacy[0] && legacy[1] === 'Keep me',
        'unnamed legacy definitions are named, meaningful labels survive: ' + JSON.stringify(legacy)
      );
      await page.locator('.isometry-row').first().locator('[data-iso-action="edit"]').click();
      await page.fill('#isoCreatorName', 'Edited map');
      await page.fill('#isoCreatorM0', '2');
      await page.fill('#isoCreatorM3', '0.5');
      await page.click('#isoCreatorSave');
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.id === 'old');
          return (
            o.label === 'Edited map' && val(o.matrix[0][0]) === 2 && val(o.matrix[1][1]) === 0.5
          );
        }),
        'row Edit preserves ID and changes matrix data'
      );
      await round104SettleView(page);
      await page.waitForFunction(() => {
        const input = document.querySelector('[data-isometry-id="old"] .isometry-name');
        return (
          input &&
          input.value === objectById('old').label &&
          input.getBoundingClientRect().width > 0
        );
      });
      await page.locator('.isometry-row').first().locator('.isometry-name').fill('Renamed');
      await page
        .locator('.isometry-row')
        .first()
        .locator('.isometry-name')
        .evaluate(() => blurPanelEditors());
      assert(await page.evaluate(() => objectById('old').label === 'Renamed'), 'inline name edit');
      await page.locator('.isometry-row').first().locator('[data-iso-action="duplicate"]').click();
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'isometry').length === 3
        ),
        'Duplicate makes a saved definition'
      );
      await page.evaluate(() => {
        const iso = objectById('old'),
          p = HyperFig.constructPoint(H.C(0.1, 0.1));
        applySelection([p.id], iso.id, 'copy', 1);
        window.confirm = () => false;
        HyperFig.render();
        showTab('isometries');
      });
      await page.locator('[data-isometry-id="old"] [data-iso-action="delete"]').click();
      assert(
        await page.evaluate(() => !!objectById('old')),
        'Cancel keeps the isometry and linked images'
      );
      await page.evaluate(() => {
        window.confirm = () => true;
      });
      await page.locator('[data-isometry-id="old"] [data-iso-action="delete"]').click();
      let deletion = await page.evaluate(() => ({
        old: !!objectById('old'),
        images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
        detached: HyperFig.state.objects.filter((o) => o.staticPoint).length,
      }));
      assert(
        !deletion.old && deletion.images === 0 && deletion.detached === 1,
        'Detach and Delete: ' + JSON.stringify(deletion)
      );
      await page.evaluate(() => HyperFig.undo());
      deletion = await page.evaluate(() => ({
        old: !!objectById('old'),
        images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
        detached: HyperFig.state.objects.filter((o) => o.staticPoint).length,
      }));
      assert(
        deletion.old && deletion.images === 1 && deletion.detached === 0,
        'one Undo restores the whole deletion: ' + JSON.stringify(deletion)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 69 Edit menu duplicates nested groups, hides their members and ungroups one level', async () => {
    const { browser, page, errors } = await launch();
    const clickEdit = async (id) => {
      await page.click('#menuBtn-edit');
      await page.click('#' + id);
      await waitForInteraction(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        const A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.3, 0.1)),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.4) });
        fr.selected = new Set([B.id, circle.id]);
        fr.render();
        return { A: A.id, B: B.id, circle: circle.id };
      });
      await clickEdit('groupBtn');
      const grouped = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return {
          id: g.id,
          parents: g.parents,
          selected: [...HyperFig.selected],
          rows: [...document.querySelectorAll('#objectList .obj[data-id]')].map(
            (x) => x.dataset.id
          ),
        };
      });
      assert(
        grouped.parents.length === 2 &&
          grouped.parents.includes(ids.B) &&
          grouped.parents.includes(ids.circle),
        'Group uses the selected objects: ' + JSON.stringify(grouped)
      );
      assert(
        !grouped.selected.includes(grouped.id) && grouped.selected.length === 2,
        'selection contains group members, not the structural group record'
      );
      assert(
        new Set(grouped.rows).size === grouped.rows.length && grouped.rows.length === 3,
        'Objects panel shows each ordinary object exactly once'
      );

      await clickEdit('duplicateBtn');
      const duplicated = await page.evaluate((original) => {
        const all = HyperFig.state.objects,
          g = all.find((o) => o.id === original),
          copy = all.find((o) => o.type === 'group' && o.id !== original),
          members = [...groupDescendants(copy.id)].filter((id) => id !== copy.id),
          circle = all.find((o) => o.type === 'circle' && members.includes(o.id));
        return {
          original,
          copy: copy.id,
          parents: copy.parents,
          members,
          circleParents: circle.parents,
          selected: [...HyperFig.selected],
          groups: all.filter((o) => o.type === 'group').length,
          center: resolve(circle.id).center,
        };
      }, grouped.id);
      assert(
        duplicated.groups === 2 && duplicated.members.every((id) => !grouped.rows.includes(id)),
        'Duplicate remaps every group member to a new object'
      );
      assert(
        duplicated.parents.every((id) => duplicated.members.includes(id)) &&
          !duplicated.circleParents.includes(ids.A),
        'Duplicate preserves internal links and materializes the external centre'
      );
      assert(
        duplicated.selected.length === duplicated.members.length &&
          duplicated.selected.every((id) => duplicated.members.includes(id)),
        'the pasted group is selected as one ordinary-object unit'
      );
      close(duplicated.center.x, -0.2, 1e-12, 'duplicated circle centre x');
      close(duplicated.center.y, 0, 1e-12, 'duplicated circle centre y');

      await clickEdit('groupBtn');
      const outer = await page.evaluate((inner) => {
        const o = HyperFig.state.objects.find(
          (g) => g.type === 'group' && g.parents.includes(inner)
        );
        return { id: o.id, parents: o.parents };
      }, duplicated.copy);
      assert(
        outer.parents.length === 1 && outer.parents[0] === duplicated.copy,
        'nesting references the existing group once: ' + JSON.stringify(outer)
      );
      await page.keyboard.press('Control+Shift+g');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          ([outer, inner]) => !objectById(outer) && !!objectById(inner),
          [outer.id, duplicated.copy]
        ),
        'Ctrl+Shift+G removes only the outer group'
      );

      await page.click('#tab-objects');
      const eye = `#objectList details[data-group-id="${duplicated.copy}"] > summary > button`;
      await page.click(eye);
      assert(
        await page.evaluate(
          (id) => [...groupDescendants(id)].every((x) => !objectById(x).visible),
          duplicated.copy
        ),
        'group eye hides the group and all members'
      );
      await page.click(eye);
      assert(
        await page.evaluate(
          (id) => [...groupDescendants(id)].every((x) => objectById(x).visible),
          duplicated.copy
        ),
        'second group eye restores the group and all members'
      );
      const beforeCut = await page.evaluate((id) => {
        HyperFig.selected = new Set(selectionUnits([id]));
        return snapshot();
      }, duplicated.copy);
      await clickEdit('cutBtn');
      assert(
        await page.evaluate((id) => !objectById(id), duplicated.copy),
        'Cut removes the selected group'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        (await page.evaluate(() => snapshot())) === beforeCut,
        'one Undo restores Cut exactly'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 69 clipboard round-trips nested structure, external geometry and exact parameters into a fresh scene', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const source = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.parameters = [
          {
            name: 'r',
            value: H.Num(0.4),
            min: 0,
            max: 1,
            step: 0.01,
            unit: 'length',
            mode: 'bounce',
            speed: 1,
          },
        ];
        const A = fr.constructPoint(H.C(0.12, -0.08)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.parseExpr('r') });
        fr.selected = new Set([B.id, circle.id]);
        const inner = makeSelectionGroup(),
          outer = makeSelectionGroup();
        fr.selected = new Set(selectionUnits([outer.id]));
        writeClipboard([outer.id]);
        const packet = readClipboard(),
          center = fr.resolve(circle.id).center,
          radius = fr.resolve(circle.id).radius;
        return { inner: inner.id, outer: outer.id, packet, center, radius };
      });
      assert(
        source.packet.objects.some((o) => o.id === source.inner) &&
          source.packet.objects.some((o) => o.id === source.outer),
        'clipboard includes both nested group records'
      );
      assert(
        source.packet.objects.some(
          (o) => o.staticPoint && Math.abs(o.staticPoint.x - 0.12) < 1e-12
        ),
        'unselected defining point is materialized at its exact current position'
      );
      const empty = await page.evaluate(() => {
        const scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        scene.parameters = [];
        scene.dirty = false;
        return scene;
      });
      await page.evaluate((scene) => HyperFigApp.loadScene(JSON.stringify(scene)), empty);
      await page.keyboard.press('Control+v');
      await waitForInteraction(page);
      const pasted = await page.evaluate(() => {
        const all = HyperFig.state.objects,
          groups = all.filter((o) => o.type === 'group'),
          outer = groups.find((g) => !groupAncestry(g.id).length),
          inner = groups.find((g) => g.id !== outer.id),
          circle = all.find((o) => o.type === 'circle'),
          r = resolve(circle.id);
        return {
          groups: groups.length,
          outerParents: outer.parents,
          inner: inner.id,
          circleParents: circle.parents,
          objects: all.map((o) => ({ id: o.id, type: o.type, parents: o.parents })),
          parameters: HyperFig.state.parameters.map((p) => ({
            name: p.name,
            value: H.pretty(p.value),
          })),
          center: r.center,
          radius: r.radius,
          radiusExpr: H.pretty(circle.radius),
          selected: [...HyperFig.selected],
        };
      });
      assert(
        pasted.groups === 2 &&
          pasted.outerParents.length === 1 &&
          pasted.outerParents[0] === pasted.inner,
        'paste restores the nested hierarchy: ' + JSON.stringify(pasted.objects)
      );
      assert(
        pasted.objects.every((o) =>
          o.parents.every((id) => pasted.objects.some((p) => p.id === id))
        ),
        'every pasted parent reference is remapped inside the packet'
      );
      assert(
        pasted.parameters.length === 1 &&
          pasted.parameters[0].name === 'r' &&
          pasted.radiusExpr === 'r',
        'exact parameter and symbolic radius survive'
      );
      close(pasted.center.x, source.center.x, 1e-12, 'pasted centre x');
      close(pasted.center.y, source.center.y, 1e-12, 'pasted centre y');
      close(pasted.radius, source.radius, 1e-12, 'pasted radius');
      assert(
        pasted.selected.length === 2 &&
          pasted.selected.every((id) => pasted.objects.find((o) => o.id === id)?.type !== 'group'),
        'fresh-scene paste selects the two grouped objects, not their external materialized centre'
      );
      await page.keyboard.press('Control+d');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'group').length === 4
        ),
        'Ctrl+D duplicates both levels of the nested group'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 69 pasted text pins to a materialized local target, not the old scene', async () => {
    const { browser, page, errors } = await launch();
    try {
      const source = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.2, 0.1)),
          text = fr.newObject('text', {
            x: H.Num(0.4),
            y: H.Num(0.2),
            text: 'Pinned',
            math: false,
            pin: { kind: 'point', target: A.id, offset: { x: 0.03, y: -0.02 } },
          });
        fr.selected = new Set([text.id]);
        writeClipboard([text.id]);
        return { point: fr.resolve(text.id).point, target: A.id };
      });
      const empty = await page.evaluate(() => {
        const scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        scene.parameters = [];
        scene.dirty = false;
        return scene;
      });
      await page.evaluate((scene) => HyperFigApp.loadScene(JSON.stringify(scene)), empty);
      const pasted = await page.evaluate(() => {
        const result = pasteStoredClipboard(),
          text = HyperFig.state.objects.find((o) => o.type === 'text'),
          target = objectById(text.pin.target);
        return {
          overlapping: result.overlapping,
          count: HyperFig.state.objects.length,
          target: target.id,
          targetType: target.type,
          staticPoint: target.staticPoint,
          point: resolve(text.id).point,
          missing: resolve(text.id).missing,
          pin: text.pin,
        };
      });
      assert(
        pasted.count === 2 && pasted.targetType === 'point' && pasted.staticPoint,
        'pin target is a new materialized point: ' + JSON.stringify(pasted)
      );
      assert(
        !pasted.missing && !pasted.overlapping,
        'fresh-scene paste resolves and does not report an overlap'
      );
      close(pasted.point.x, source.point.x, 1e-12, 'pasted pinned text x');
      close(pasted.point.y, source.point.y, 1e-12, 'pasted pinned text y');
      assert(
        Math.abs(pasted.staticPoint.x - 0.2) < 1e-12 &&
          Math.abs(pasted.staticPoint.y - 0.1) < 1e-12,
        'pin geometry is materialized exactly'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 70 ray and midpoint tools construct linked geometry, infinite length and ideal validation', async () => {
    const { browser, page, errors } = await launch();
    const clickRaw = async (z) => {
      const q = await page.evaluate((z) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(H.C(...z));
        return { x: p.x + r.left, y: p.y + r.top };
      }, z);
      await page.mouse.click(q.x, q.y);
      await round104SettleView(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await round104SettleView(page);
      await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.model = 'disk';
        HyperFig.state.view.motion = null;
        HyperFig.render();
      });
      await page.click('[data-tool="ray"]');
      await round104SettleView(page);
      await clickRaw([-0.2, 0]);
      await clickRaw([0.4, 0]);
      const made = await page.evaluate(() => {
        const ray = HyperFig.state.objects.find((o) => o.type === 'ray'),
          r = resolve(ray.id);
        return {
          ray: ray.id,
          parents: ray.parents,
          from: r.from,
          to: r.to,
          points: r.points,
          objects: HyperFig.state.objects.map((o) => ({ id: o.id, type: o.type, label: o.label })),
          icons: [
            ...document.querySelectorAll(
              '#tools [data-tool="ray"] > svg.icon, #tools [data-tool="midpoint"] > svg.icon'
            ),
          ].map((x) => x.innerHTML),
        };
      });
      assert(
        made.objects.length === 3 && made.objects.map((o) => o.label).join(',') === 'A,B,',
        'ray blank clicks create A and B before the linked ray'
      );
      assert(
        Math.abs(made.from.x + 0.2) < 1e-6 &&
          Math.abs(made.to.x - 1) < 1e-10 &&
          made.points.length > 10,
        'ray runs from A through B to the ideal boundary'
      );
      assert(
        made.icons.every((x) => x.includes('path') || x.includes('circle')),
        'provided Ray and Midpoint icons are rendered'
      );
      await page.click('[data-tool="midpoint"]');
      await clickRaw([-0.2, 0]);
      await clickRaw([0.4, 0]);
      const mid = await page.evaluate(
        (rayInfo) => {
          const o = HyperFig.state.objects.filter((x) => x.type === 'point').at(-1),
            r = resolve(o.id),
            seg = HyperFig.newObject('segment', { parents: rayInfo.parents }),
            side = HyperFig.newObject('point', { parents: [seg.id], mode: 'midpoint' }),
            measure = HyperFig.newObject('measure', { parents: [rayInfo.ray], mode: 'length' });
          return {
            id: o.id,
            label: o.label,
            p: r.point,
            parents: o.parents,
            side: resolve(side.id).point,
            infinite: measureData(measure).value === Infinity,
            text: annotationText(null, 'length', measureData(measure).value, 2).text,
            ray: rayInfo.ray,
          };
        },
        { ray: made.ray, parents: made.parents }
      );
      const expected = await page.evaluate(
        (ids) =>
          H.geodesicMidpoint(
            H.geodesicFromPoints(H.C(-0.2, 0), H.C(0.4, 0)),
            H.C(-0.2, 0),
            H.C(0.4, 0)
          ),
        made.parents
      );
      close(mid.p.x, expected.x, 1e-6, 'hyperbolic midpoint x');
      close(mid.p.y, expected.y, 1e-6, 'hyperbolic midpoint y');
      close(mid.side.x, expected.x, 1e-6, 'segment-parent midpoint');
      assert(
        mid.label === 'C' && mid.parents.length === 2,
        'Midpoint is a linked point with the next free letter'
      );
      assert(
        mid.infinite && mid.text === '∞',
        'ray length is displayed as infinity, not an error: ' + JSON.stringify(mid)
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(1, 0), true));
      const count = await page.evaluate(() => HyperFig.state.objects.length);
      await page.click('[data-tool="midpoint"]');
      await clickRaw([-0.2, 0]);
      await clickRaw([1, 0]);
      assert(
        (await page.evaluate(() => HyperFig.state.objects.length)) === count,
        'ideal midpoint attempt creates no object'
      );
      assert(
        /No hyperbolic midpoint/.test(await page.textContent('#toolInstruction')),
        'ideal midpoint explains why it cannot exist'
      );
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const end = await page.evaluate(
          ([ray, model]) => {
            HyperFig.state.view.model = model;
            renderCache.clear();
            HyperFig.render();
            const item = HyperFig.exportItems().find((x) => x.id === ray),
              actual = item.kind === 'path' ? item.points.at(-1) : item.b;
            return { actual, expected: modelPoint(resolve(ray).to) };
          },
          [made.ray, model]
        );
        assert(
          Number.isFinite(end.actual.x) && Number.isFinite(end.actual.y),
          'export endpoint remains finite in ' + model
        );
        if (model === 'klein')
          assert(
            end.actual.x < 1 && end.actual.x > 0.99,
            'Klein export approaches but does not emit the ideal point'
          );
        else if (model === 'halfplane')
          assert(
            end.actual.x > 0 && end.actual.y >= 0,
            'half-plane export stays in the upper half-plane'
          );
        else
          assert(
            Math.abs(end.actual.y) < 0.01,
            'disk/band ray approaches the horizontal ideal boundary'
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
