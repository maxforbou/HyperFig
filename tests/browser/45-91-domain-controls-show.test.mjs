import { C, H, assert, close, fs, geo, launchPage, path, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 91 Domain controls show only relevant fields and retain current legacy presets', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      assert(
        (await page.locator('#domainPreset').inputValue()) === 'custom',
        'Selected polygon is the new-tool default'
      );
      const compact = await page.evaluate(() => {
        const tools = document.getElementById('tools'),
          captions = [...tools.querySelectorAll('.caption')],
          rows = [...document.querySelectorAll('#domainToolOptions>.domain-options-row')];
        return {
          client: tools.clientHeight,
          scroll: tools.scrollHeight,
          captions: captions.every((e) => e.scrollWidth <= e.clientWidth + 1),
          rows: rows.length,
          strip: document.getElementById('toolStrip').getBoundingClientRect().height,
        };
      });
      assert(
        compact.client === compact.scroll &&
          compact.captions &&
          compact.rows <= 2 &&
          compact.strip < 130,
        '1280x800 tools fit, captions do not clip and Domain uses at most two rows: ' +
          JSON.stringify(compact)
      );
      await page.evaluate(() => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pq',
          kind: 'reflection',
          layers: 1,
          p: 7,
          q: 3,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      });
      assert(
        await page.evaluate(
          () =>
            document.getElementById('domainKind').value === 'reflection' &&
            document.getElementById('domainKind').disabled &&
            !document.getElementById('domainRLabel') &&
            document.getElementById('domainCustomGuide').hidden
        ),
        'Reflection {P,Q} fixes generators and hides R and side labels'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).kind === 'tessellation'),
        '{P,Q} actual canvas construction'
      );
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected = new Set();
        renderCache.clear();
        syncDomainOptions();
        HyperFig.render();
      });
      await page.evaluate(() => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pqr',
          kind: 'reflection',
          layers: 1,
          p: 2,
          q: 3,
          r: 7,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      });
      assert(
        await page.evaluate(
          () =>
            document.getElementById('domainKind').value === 'reflection' &&
            !document.getElementById('domainRLabel')
        ),
        'Reflection (p,q,r) shows r'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).kind === 'triangleTiling'),
        '(p,q,r) actual canvas construction'
      );
      for (const [preset, genus] of [
        ['bolza', 2],
        ['wiman1', 3],
        ['klein', 2],
      ]) {
        const current = await page.evaluate(
          ({ preset, genus }) => {
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            renderCache.clear();
            const o = HyperFig.newObject('fundamental', {
              parents: [],
              preset,
              genus,
              kind: 'surface',
              layers: 1,
              sideNumbers: HyperDomain.preset(preset, genus)?.sideNumbers,
            });
            HyperFig.selected = new Set([o.id]);
            syncDomainOptions(o);
            HyperFig.render();
            HyperFig.updateInspector();
            const panel = document.getElementById('domainPreset'),
              tool = document.getElementById('domainPreset');
            return {
              panel: panel.value,
              panelText: panel.selectedOptions[0].textContent,
              panelCount: panel.options.length,
              tool: tool.value,
              valid: resolve(o.id).validation.valid,
            };
          },
          { preset, genus }
        );
        assert(
          current.panel === preset &&
            current.tool === preset &&
            current.panelText.startsWith('Current:') &&
            current.panelCount === 3 &&
            current.valid,
          preset + ' legacy value and geometry remain explicit: ' + JSON.stringify(current)
        );
      }
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected = new Set();
        renderCache.clear();
        syncDomainOptions();
        HyperFig.render();
      });
      await page.selectOption('#domainPreset', 'known');
      fs.mkdirSync(testFile('round91'), { recursive: true });
      await page.screenshot({
        path: testFile('round91', 'options-1440-light.png'),
      });
      await page.click('#themeBtn');
      await page.screenshot({
        path: testFile('round91', 'options-1440-dark.png'),
      });
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.screenshot({
        path: testFile('round91', 'options-1024-dark.png'),
      });
      await page.click('#themeBtn');
      await page.screenshot({
        path: testFile('round91', 'options-1024-light.png'),
      });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 92/93 Polygon preset retains standard 4g-gons and Wiman only at genus 8', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'regularPolygon');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('regularPolygonPreset').value === 'standard' &&
            document.getElementById('domainKind').value === 'surface' &&
            document.getElementById('domainKind').disabled &&
            document.getElementById('domainGenus').max === '6'
        ),
        'Polygon preset defaults to the standard commutator domain'
      );
      assert(
        (await page.locator('#regularPolygonNote').textContent()).includes(
          'no triangle-surface entry'
        ),
        'standard 4g-gon is labelled as outside the embedded triangle list'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      let result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id);
        return {
          preset: o.preset,
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          area: HyperGeometry.polygonArea(r.points),
        };
      });
      assert(
        result.preset === 'regularPolygon' &&
          result.type === 'standard' &&
          result.genus === 2 &&
          result.n === 8 &&
          result.valid,
        'standard 4g-gon is available for new constructions: ' + JSON.stringify(result)
      );
      close(result.area, 4 * Math.PI, 1e-8, 'standard 4g area');
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'regularPolygon');
      await page.fill('#domainGenus', '6');
      await page.locator('#domainGenus').press('Tab');
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).points.length === 24),
        'standard genus 6 has 24 sides'
      );
      await page.selectOption('#regularPolygonPreset', 'wiman1');
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id);
        return {
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          note: document.getElementById('regularPolygonNote').textContent,
        };
      });
      assert(
        result.type === 'wiman1' &&
          result.genus === 8 &&
          result.n === 34 &&
          result.valid &&
          result.note.includes('beyond the embedded'),
        'Wiman I is offered separately only at genus 8: ' + JSON.stringify(result)
      );
      await page.selectOption('#regularPolygonPreset', 'wiman2');
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id),
          saved = saveText();
        loadScene(saved);
        const t = HyperFig.state.objects[0];
        return {
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          savedType: t.regularPreset,
          savedGenus: t.genus,
          savedValid: resolve(t.id).validation.valid,
        };
      });
      assert(
        result.type === 'wiman2' &&
          result.genus === 8 &&
          result.n === 32 &&
          result.valid &&
          result.savedType === 'wiman2' &&
          result.savedGenus === 8 &&
          result.savedValid,
        'Wiman II genus 8 is valid and persists: ' + JSON.stringify(result)
      );
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        HyperFig.selected = new Set([o.id]);
        HyperFig.updateInspector();
      });
      assert(
        (await page.locator('#regularPolygonPreset').inputValue()) === 'wiman2' &&
          (await page.locator('#domainGenus').inputValue()) === '8',
        'Selection shows the bounded Wiman preset explicitly'
      );
      await page.screenshot({ path: testFile('round93-polygon-preset.png') });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 79/91 aliases draw their own centred domains and complete kernel tilings', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const d = HyperFig.newObject('fundamental', {
          preset: 'triangleSurface',
          kind: 'surface',
          layers: 1,
          triangleId: 'T3.6',
        });
        HyperFig.selected = new Set([d.id]);
        HyperFig.render();
      });
      await page.click('[data-tab="group"]');
      const choices = await page
        .locator('#triangleActionPicker option')
        .evaluateAll((options) => options.map((o) => o.value));
      assert(
        JSON.stringify(choices) === JSON.stringify(['T3.6', 'T3.11', 'T3.19', 'T3.22']),
        'picker lists every alias of Accola–Maclachlan genus 3'
      );
      const results = [];
      for (const [alias, n, p, q, r] of [
        ['T3.19', 20, 4, 4, 4],
        ['T3.22', 16, 4, 8, 8],
      ]) {
        await page.evaluate(() => {
          HyperFig.selected = new Set([
            HyperFig.state.objects.find((o) => o.type === 'fundamental').id,
          ]);
          HyperFig.render();
        });
        await page.selectOption('#triangleActionPicker', alias);
        await page.click('[data-tab="group"]');
        await page.click('#drawTriangleSurfaceTiling');
        await page.waitForFunction(
          (alias) =>
            HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            ),
          alias
        );
        const result = await page.evaluate((alias) => {
          const t = HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            ),
            d = resolve(t.clipId),
            r = resolve(t.id),
            saved = saveText();
          HyperFig.render();
          return {
            t: t.id,
            domain: resolve(t.clipId),
            valid: d.validation.valid,
            sides: d.points.length,
            area: HyperGeometry.polygonArea(d.points),
            signature: [t.p, t.q, t.r],
            triangles: r.tiling.triangles.length,
            canvasClip: !!document.querySelector('#domainClip-' + t.id),
            svg: HyperFig.exportSVG(),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            saved,
          };
        }, alias);
        assert(
          result.valid &&
            Math.abs(result.area - 8 * Math.PI) < 1e-8 &&
            result.sides === n &&
            result.signature.join(',') === [p, q, r].join(',') &&
            result.triangles > 0,
          alias + ' domain, signature and tiling: ' + JSON.stringify(result)
        );
        assert(
          !result.canvasClip &&
            !result.svg.includes('domainClip-' + result.t) &&
            !result.tex.includes('\\clip plot coordinates') &&
            result.svg.includes('data-generator="HyperFig 1.1.0"') &&
            result.tex.includes('draw[hypArcStyle'),
          alias + ' complete kernel canvas, SVG and TikZ'
        );
        if (latexCheck.status === 0) compileTikZ('round79-' + alias, result.tex, true);
        const persisted = await page.evaluate(
          ({ saved, alias }) => {
            loadScene(saved);
            const t = HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            );
            return {
              action: t.triangleActionId,
              valid: resolve(t.clipId).validation.valid,
              triangles: resolve(t.id).tiling.triangles.length,
            };
          },
          { saved: result.saved, alias }
        );
        assert(
          persisted.action === alias && persisted.valid && persisted.triangles === result.triangles,
          alias + ' scene persistence'
        );
        results.push(result);
      }
      assert(
        results[0].sides !== results[1].sides &&
          results[0].signature.join(',') !== results[1].signature.join(','),
        'distinct presentations retain distinct domains and signatures'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 81 left View controls, click-only menus, accessible scrollbars and construction highlights', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      assert(
        (await page.locator('#menuBtn-view').count()) === 0,
        'the former top View menu is gone'
      );
      const groups = await page
        .locator('#tools>.toolgroup')
        .evaluateAll((list) => list.map((e) => e.getAttribute('aria-label')));
      assert(
        groups[0] === 'Select' && groups[1] === 'Points',
        'construction groups follow Select: ' + JSON.stringify(groups)
      );
      assert(
        JSON.stringify(
          await page
            .locator('#topViewGroup>button')
            .evaluateAll((buttons) => buttons.map((b) => b.id))
        ) ===
          JSON.stringify([
            'fitBtn',
            'movePlaneBtn',
            'centreSelectionBtn',
            'zoomInBtn',
            'zoomOutBtn',
            'themeBtn',
          ]),
        'Dark mode is the final control after the other view controls'
      );
      assert(
        (await page.locator('#modelSwitch').evaluate((e) => e.nextElementSibling.id)) ===
          'topViewGroup',
        'View controls follow the model selector directly'
      );
      for (const id of ['fitBtn', 'themeBtn', 'centreSelectionBtn', 'zoomInBtn', 'zoomOutBtn'])
        assert(
          (await page.locator('#' + id).evaluate((e) => e.closest('#topViewGroup') !== null)) ===
            true,
          id + ' is in top View controls'
        );
      assert(
        (await page.locator('#leftHistory').count()) === 1 &&
          (await page.locator('#leftHistory .tool-group-title, #leftHistory .caption').count()) ===
            0,
        'Undo and redo sit directly above the left groups with no caption'
      );
      assert(
        groups.includes('Edit') && groups.at(-1) === 'Edit',
        'Text, label, Measure and Delete share the Edit group'
      );
      await page.hover('#menuBtn-help');
      await page.waitForTimeout(250);
      assert(
        await page.locator('#menuList-help').isHidden(),
        'hover alone never unrolls a top menu'
      );
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isVisible(), 'click opens Help');
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isHidden(), 'click toggles Help closed');
      const before = await page.evaluate(() => ({
        scale: HyperFig.state.view.scale,
        theme: HyperFig.state.theme,
      }));
      await page.click('#zoomInBtn');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale * 1.25,
        1e-9,
        '+ zooms in'
      );
      await page.click('#zoomOutBtn');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale,
        1e-9,
        '− zooms out'
      );
      await page.click('#themeBtn');
      assert(
        (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
        'Dark mode is in View'
      );
      await page.click('#themeBtn');
      assert(
        (await page.evaluate(() => HyperFig.state.theme)) === before.theme,
        'theme toggles back'
      );
      const geometry = await page.evaluate(() => {
        const canvas = document.getElementById('canvas').getBoundingClientRect(),
          x = document.getElementById('viewScrollXInput').getBoundingClientRect(),
          y = document.getElementById('viewScrollYInput').getBoundingClientRect(),
          roles = ['viewScrollXInput', 'viewScrollYInput'].map((id) => ({
            role: document.getElementById(id).getAttribute('role'),
            aria: document.getElementById(id).getAttribute('aria-orientation'),
          }));
        return {
          canvasBottom: canvas.bottom,
          xTop: x.top,
          yLeft: y.left,
          canvasRight: canvas.right,
          roles,
        };
      });
      assert(
        Math.abs(geometry.xTop - geometry.canvasBottom) < 1.01 &&
          Math.abs(geometry.yLeft - geometry.canvasRight) < 1.01 &&
          geometry.roles[0].aria === 'horizontal' &&
          geometry.roles[1].aria === 'vertical',
        'bars sit at bottom and right without covering the SVG: ' + JSON.stringify(geometry)
      );
      const pan0 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.locator('#viewScrollXInput').fill('700');
      const pan1 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        pan1.cx > pan0.cx && pan1.scale === pan0.scale,
        'horizontal scrollbar changes pan, not scale'
      );
      await waitForInteraction(page);
      const thumb = Number(await page.locator('#viewScrollXInput').inputValue());
      const expectedThumb = await page.evaluate(() => {
        const [min, max] = viewScrollLimits('x');
        return (1000 * (HyperFig.state.view.cx - min)) / (max - min);
      });
      close(thumb, expectedThumb, 2, 'thumb tracks the clamped model position');
      await page.locator('#viewScrollYInput').fill('700');
      const pan2 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        pan2.cy > pan1.cy && pan2.scale === pan1.scale,
        'vertical scrollbar pans in model coordinates'
      );
      await page.locator('#viewScrollYInput').focus();
      const value0 = Number(await page.locator('#viewScrollYInput').inputValue());
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(
        (value) => document.getElementById('viewScrollYInput').value === String(value),
        value0 - 1
      );
      await page.keyboard.press('Home');
      await page.waitForFunction(() => document.getElementById('viewScrollYInput').value === '0');
      await page.keyboard.press('End');
      await waitForInteraction(page);
      const endThumb = Number(await page.locator('#viewScrollYInput').inputValue());
      const expectedEndThumb = await page.evaluate(() => {
        const [min, max] = viewScrollLimits('y');
        return (1000 * (HyperFig.state.view.cy - min)) / (max - min);
      });
      close(
        endThumb,
        expectedEndThumb,
        2,
        'End reaches the allowed pan limit rather than an empty scene'
      );
      await page.click('#fitBtn');
      await page.keyboard.press('+');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale * 1.25,
        1e-9,
        '+ works without the toolbar'
      );
      await page.keyboard.press('-');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale,
        1e-9,
        '− works without the toolbar'
      );
      const centre = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0.4, 0.2));
        HyperFig.selected = new Set([o.id]);
        return o.id;
      });
      await page.click('#centreSelectionBtn');
      await page.waitForFunction(
        () => document.getElementById('message').textContent === 'Centred on selection.'
      );
      assert(
        await page.evaluate(() => !!HyperFig.state.view.motion),
        'Centre on selection is in View'
      );
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected.clear();
        renderCache.clear();
        HyperFig.constructPoint(H.C(-0.25, 0));
        HyperFig.constructPoint(H.C(0.25, 0));
        HyperFig.commit();
      });
      await page.click('[data-tool="bisector"]');
      const A = await page.evaluate(() => {
        const A = HyperFig.state.objects[0],
          p = toScreen(resolve(A.id).point);
        return {
          id: A.id,
          p,
          box: document.getElementById('canvas').getBoundingClientRect().toJSON(),
        };
      });
      await page.mouse.click(A.p.x + A.box.left, A.p.y + A.box.top);
      await page.waitForFunction(
        (id) =>
          [...document.querySelectorAll('[data-highlight-for]')].some(
            (e) => e.dataset.highlightFor === id && e.dataset.selectionRole === 'primary'
          ),
        A.id
      );
      const highlight = await page.evaluate(() =>
        [...document.querySelectorAll('[data-highlight-for]')].map((e) => ({
          id: e.dataset.highlightFor,
          role: e.dataset.selectionRole,
        }))
      );
      assert(
        highlight.some((x) => x.id === A.id && x.role === 'primary'),
        'first construction object remains selected with primary highlight: ' +
          JSON.stringify(highlight)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 82 Select Snap toggle, curve-intersection point and single submenu arrow', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      assert((await page.locator('#snapToggle').count()) === 1, 'one Unsnap control');
      assert(
        await page
          .locator('#snapToggle')
          .evaluate(
            (e) =>
              e.getAttribute('role') === 'switch' &&
              e.getAttribute('aria-checked') === 'false' &&
              e.getAttribute('aria-pressed') === 'false'
          ),
        'Unsnap starts unselected because snapping is enabled'
      );
      assert(
        (await page
          .locator('#snapToggle')
          .evaluate((e) => e.closest('.toolgroup').getAttribute('aria-label'))) === 'Select',
        'Unsnap belongs to the left Select group'
      );
      await page.click('#tab-settings');
      assert(
        (await page.locator('label[for="snapToggle"]').count()) === 0,
        'Snap is removed from Settings'
      );
      const made = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.selected.clear();
        HyperFig.state.view.motion = null;
        HyperFig.state.snap = true;
        const A = HyperFig.constructPoint(H.C(-0.4, 0)),
          B = HyperFig.constructPoint(H.C(0.4, 0)),
          C = HyperFig.constructPoint(H.C(0, -0.4)),
          D = HyperFig.constructPoint(H.C(0, 0.4)),
          g1 = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
          g2 = HyperFig.newObject('geodesic', { parents: [C.id, D.id] });
        HyperFig.selected = new Set();
        renderCache.clear();
        HyperFig.commit();
        HyperFig.render();
        const p = toScreen(H.C());
        return {
          p,
          box: document.getElementById('canvas').getBoundingClientRect().toJSON(),
          g1: g1.id,
          g2: g2.id,
        };
      });
      await page.click('[data-tool="point"]');
      await page.mouse.move(made.p.x + made.box.left + 2, made.p.y + made.box.top + 2);
      await page.waitForFunction(() => snapPreview?.hint?.includes('intersection of'));
      await page.mouse.click(made.p.x + made.box.left + 2, made.p.y + made.box.top + 2);
      const precise = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { ...r.point, parents: o.parents, mode: o.mode };
      });
      close(precise.x, 0, 1e-12, 'intersection x');
      close(precise.y, 0, 1e-12, 'intersection y');
      assert(
        precise.parents.length === 2 &&
          JSON.stringify([...precise.parents].sort()) ===
            JSON.stringify([made.g1, made.g2].sort()) &&
          precise.mode === 'intersection',
        'intersection point keeps both curve parents: ' + JSON.stringify(precise)
      );
      const live = await page.evaluate(() => {
        const g1 = HyperFig.state.objects.find((o) => o.type === 'geodesic'),
          g2 = HyperFig.state.objects.filter((o) => o.type === 'geodesic')[1],
          D = objectById(g2.parents[1]);
        D.x = H.Num(0.1);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.render();
        const p = HyperFig.state.objects.at(-1),
          q = resolve(p.id).point,
          expected = H.geodesicIntersection(resolve(g1.id).geo, resolve(g2.id).geo);
        return {
          q,
          expected,
          d1: H.pointToGeodesic(q, resolve(g1.id).geo).distance,
          d2: H.pointToGeodesic(q, resolve(g2.id).geo).distance,
        };
      });
      close(live.q.x, live.expected.x, 1e-12, 'intersection follows an edited curve');
      close(live.q.y, live.expected.y, 1e-12, 'intersection edited y');
      close(live.d1, 0, 1e-10, 'intersection remains on first curve');
      close(live.d2, 0, 1e-10, 'intersection remains on second curve');
      await page.click('#snapToggle');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.evaluate(() => HyperFig.state.snap === false)),
        'one click selects Unsnap'
      );
      const offset = await page.evaluate(() => {
        const p = toScreen(H.C());
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: p.x + r.left + 60, y: p.y + r.top + 40 };
      });
      await page.mouse.click(offset.x, offset.y);
      const near = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { ...resolve(o.id).point, parents: o.parents };
      });
      assert(
        Math.abs(near.x) > 1e-4 && Math.abs(near.y) > 1e-4 && !near.parents.length,
        'off-button click creates an unsnapped native point: ' + JSON.stringify(near)
      );
      await page.click('#snapToggle');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.evaluate(() => HyperFig.state.snap === true)),
        'one further click restores snapping'
      );
      await page.click('[data-tool="select"]');
      const gid = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'geodesic');
        HyperFig.selected = new Set([g.id]);
        HyperFig.render();
        openContextMenu(innerWidth / 2, 180, [g.id]);
        return g.id;
      });
      assert(
        (await page.locator('#objectStyle').count()) === 0,
        'both default-style dropdowns are removed from Selection'
      );
      const arrows = await page
        .locator('#contextMenu [aria-haspopup="menu"] .ctx-more')
        .evaluateAll((list) => list.map((e) => e.textContent));
      assert(
        arrows.length > 0 && arrows.every((x) => x === ''),
        'the extra small black arrow is absent from submenu buttons: ' + JSON.stringify(arrows)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
