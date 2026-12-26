import { C, H, answerDialog, assert, close, context, geo, launchPage, path, root, settleView, test, waitAutosave, waitForInteraction, waitForPrompt } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test("geometry: ideal boundaries, reused vertices, stable diameters, valid constructions", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      const at = async (z) =>
        page.evaluate((z) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            q = toScreen(z);
          return { x: r.left + q.x, y: r.top + q.y };
        }, z);
      await page.click('[data-tool="point"]');
      let q = await at(H.C(0, 1));
      await page.mouse.click(q.x, q.y);
      let result = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { ideal: o.ideal, abs: H.abs(HyperFig.resolve(o.id).point) };
      });
      assert(
        result.ideal && Math.abs(result.abs - 1) < 1e-12,
        'Point tool creates an ideal point on the exact disk top: ' + JSON.stringify(result)
      );
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(-0.35, -0.15)),
          B = fr.constructPoint(H.C(0.35, 0.1)),
          C = fr.constructPoint(H.C(0.05, 0.45)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, C: C.id, ab: ab.id, ac: ac.id };
      });
      await page.click('[data-tool="polygon"]');
      for (const id of [made.A, made.B, made.C]) {
        q = await page.evaluate((id) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            p = toScreen(HyperFig.resolve(id).point);
          return { x: r.left + p.x, y: r.top + p.y };
        }, id);
        await page.mouse.click(q.x, q.y);
      }
      await page.keyboard.press('Enter');
      const polygon = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        return {
          parents: poly.parents,
          points: HyperFig.state.objects.filter((o) => o.type === 'point').length,
        };
      });
      assert(
        JSON.stringify(polygon.parents) === JSON.stringify([made.A, made.B, made.C]) &&
          polygon.points === 3,
        'Polygon reuses A,B,C under geodesics without duplicating vertices: ' +
          JSON.stringify(polygon)
      );
      await page.evaluate(() => setModel('halfplane'));
      await page.click('[data-tool="point"]');
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { id: o.id, ideal: o.ideal, abs: H.abs(HyperFig.resolve(o.id).point) };
      });
      assert(
        result.ideal && Math.abs(result.abs - 1) < 1e-12,
        'Half-plane real-axis click also creates an ideal point'
      );
      await page.click('[data-tool="horocycle"]');
      await waitForInteraction(page);
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      const zero = await at(H.C());
      await page.mouse.click(zero.x, zero.y);
      const halfHoro = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          h = HyperFig.resolve(o.id).horocycle;
        return {
          type: o.type,
          finite:
            Number.isFinite(h.center.x) && Number.isFinite(h.center.y) && Number.isFinite(h.radius),
        };
      });
      assert(
        halfHoro.type === 'horocycle' && halfHoro.finite,
        'the same Half-plane ideal point starts a real horocycle'
      );
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#gridMode', 'horocyclic');
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      const q2 = await at(H.C());
      await page.mouse.click(q2.x, q2.y);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const halfGrid = await page.evaluate(() => {
        const r = HyperFig.resolve(
            HyperFig.state.objects.find((o) => o.type === 'coordinateGrid').id
          ),
          finite = (z) => z && Number.isFinite(z.x) && Number.isFinite(z.y),
          horos = r.items.filter((i) => i.kind === 'horocycle'),
          geos = r.items.filter((i) => i.kind === 'geodesic');
        return {
          horos: horos.length,
          geos: geos.length,
          finite:
            horos.every((i) => finite(i.horocycle.center) && Number.isFinite(i.horocycle.radius)) &&
            geos.every((i) => i.geo.endpoints.every(finite)),
        };
      });
      assert(
        halfGrid.horos > 0 && halfGrid.geos > 0 && halfGrid.finite,
        'two Half-plane boundary clicks construct a finite horocyclic grid: ' +
          JSON.stringify(halfGrid)
      );
      const diameter = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.view.model = 'disk';
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(-0.5, 0.001)),
          B = fr.constructPoint(H.C(0.5, 0.0015)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { id: g.id, r: fr.resolve(g.id).geo.r, tex: fr.exportTikZ() };
      });
      assert(
        diameter.r > 50 &&
          diameter.tex.includes(String.fromCharCode(92) + 'hypDiameter[main]') &&
          /\\hypDiameter\[main\]\{p\d+\}\{p\d+\}/.test(diameter.tex) &&
          !diameter.tex.includes(String.fromCharCode(10, 92) + 'hypGeodesic[main]'),
        'near-diameter uses a stable diameter, not a singular arc macro: ' + diameter.r
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-r56-near-diameter', diameter.tex, true);
      await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] });
        fr.commit();
        fr.render();
        window.__angleCase = { A: A.id, ab: ab.id, ac: ac.id };
      });
      await page.click('[data-tool="measure"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#measureMode', 'angle');
      for (const [kind, id, prompt] of [
        ['point', 'A', 'Choose the vertex, then'],
        ['geo', 'ab', 'Choose the second curve through the vertex'],
        ['geo', 'ac', 'Angle measured.'],
      ]) {
        await settleView(page);
        q = await page.evaluate(
          ({ kind, id }) => {
            const R = window.__angleCase,
              r = document.getElementById('canvas').getBoundingClientRect(),
              z =
                kind === 'point'
                  ? HyperFig.resolve(R[id]).point
                  : H.lerp(HyperFig.resolve(R[id]).from, HyperFig.resolve(R[id]).to, 0.5),
              p = toScreen(z);
            return { x: r.left + p.x, y: r.top + p.y };
          },
          { kind, id }
        );
        await page.mouse.click(q.x, q.y);
        await waitForPrompt(page, prompt);
      }
      const angle = await page.evaluate(() => {
        const m = HyperFig.state.objects.find((o) => o.type === 'measure');
        return m && { mode: m.mode, parents: m.parents, value: measureData(m).value };
      });
      assert(
        angle &&
          angle.mode === 'angle' &&
          angle.parents.length === 3 &&
          Number.isFinite(angle.value),
        'explicit angle mode accepts vertex, first curve, second curve: ' + JSON.stringify(angle)
      );
      const invalid = await page.evaluate(() => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'geodesic').length,
          first = HyperFig.state.objects.find((o) => o.type === 'point');
        setTool('geodesic');
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(HyperFig.resolve(first.id).point),
          ev = {
            clientX: r.left + p.x,
            clientY: r.top + p.y,
            target: document.querySelector(`[data-id="${first.id}"]`),
            altKey: false,
            shiftKey: false,
          };
        constructionClick(ev);
        constructionClick(ev);
        return {
          before,
          after: HyperFig.state.objects.filter((o) => o.type === 'geodesic').length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        invalid.after === invalid.before &&
          /coincident|distinct|same|Invalid/i.test(invalid.message),
        'repeated endpoint leaves no invalid geodesic: ' + JSON.stringify(invalid)
      );
      const noCp = await page.evaluate(() => {
        setTool('commonPerp');
        for (const id of [window.__angleCase.ab, window.__angleCase.ac]) {
          constructionClick({ target: document.querySelector(`[data-id="${id}"]`) });
        }
        return {
          count: HyperFig.state.objects.filter((o) => o.type === 'commonPerp').length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        noCp.count === 0 && /No common perpendicular/.test(noCp.message),
        'intersecting inputs produce a report without a stranded common-perpendicular object'
      );
      await page.evaluate(() => {
        const fr = HyperFig;
        setTool('circle');
        $('circleMode').value = 'three';
        const A = fr.constructPoint(H.C(0.1, 0)),
          B = fr.constructPoint(H.C(0.2, 0)),
          C = fr.constructPoint(H.C(0.3, 0));
        fr.commit();
        for (const o of [A, B, C])
          constructionClick({ target: document.querySelector(`[data-id="${o.id}"]`) });
        window.__collinear = { before: fr.state.objects.filter((o) => o.type === 'circle').length };
      });
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'circle').length === 0 &&
            !!window.__collinear
        ),
        'collinear circle-through-three leaves no invalid circle'
      );
      const collisions = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          m1 = fr.newObject('measure', { parents: [A.id, B.id], show: true }),
          m2 = fr.newObject('measure', { parents: [A.id, B.id], show: true });
        fr.commit();
        fr.render();
        const cv = document.getElementById('canvas').getBoundingClientRect(),
          rect = (id) => {
            const e = document
              .querySelector(`[data-measure-label="${id}"]`)
              .getBoundingClientRect();
            return {
              x0: e.left - cv.left,
              x1: e.right - cv.left,
              y0: e.top - cv.top,
              y1: e.bottom - cv.top,
            };
          },
          a = rect(m1.id),
          b = rect(m2.id),
          label1 = annotationItems(m1, 'disk', true).at(-1),
          label2 = annotationItems(m2, 'disk', true).at(-1);
        return {
          overlap: a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0,
          p1: label1.point,
          p2: label2.point,
          anchor1: label1.anchor,
          anchor2: label2.anchor,
        };
      });
      assert(
        !collisions.overlap &&
          (collisions.p1.x !== collisions.p2.x ||
            collisions.p1.y !== collisions.p2.y ||
            collisions.anchor1 !== collisions.anchor2),
        'later default annotation labels avoid identical measured-value boxes in canvas and export: ' +
          JSON.stringify(collisions)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("editing: Shift selection, ordinary label reset, live layers and single HyperFig handoff", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.2, 0));
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const q = toScreen(fr.resolve(id).point);
            return { x: r.left + q.x, y: r.top + q.y };
          };
        return { A: A.id, B: B.id, a: at(A.id), b: at(B.id) };
      });
      await page.click('[data-tool="select"]');
      await page.waitForTimeout(400);
      for (const key of ['a', 'b']) {
        const id = key === 'a' ? ids.A : ids.B,
          pos = await page.evaluate((id) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(HyperFig.resolve(id).point);
            return { x: r.left + p.x, y: r.top + p.y };
          }, id);
        ids[key] = pos;
        if (key === 'a') await page.mouse.click(pos.x, pos.y);
        else {
          await page.keyboard.down('Shift');
          await page.mouse.click(pos.x, pos.y);
          await page.keyboard.up('Shift');
        }
      }
      await page.mouse.click(ids.a.x, ids.a.y);
      await page.keyboard.down('Shift');
      await page.mouse.click(ids.b.x, ids.b.y);
      await page.keyboard.up('Shift');
      assert(
        await page.evaluate(
          ({ A, B }) =>
            HyperFig.selected.has(A) && HyperFig.selected.has(B) && HyperFig.selected.size === 2,
          ids
        ),
        'Shift-click keeps both points selected'
      );
      await page.mouse.click(ids.a.x, ids.a.y);
      await page.waitForSelector(`#labelLayer .tex-object-label[data-id="${ids.A}"]`, {
        state: 'visible',
      });
      await settleView(page);
      await page.evaluate(() => (autoFit = false));
      const handle = await page
        .locator(`#labelLayer .tex-object-label[data-id="${ids.A}"]`)
        .evaluate((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y + handle.height / 2 + 12, {
        steps: 4,
      });
      await page.mouse.up();
      await waitForInteraction(page);
      await page.waitForFunction(
        (id) => objectById(id).labelOffset && Math.abs(objectById(id).labelOffset.dist - 14) > 1,
        ids.A
      );
      await page.click('#tab-selection');
      await page.waitForSelector('#resetLabelPosition', { state: 'visible' });
      await page.click('#resetLabelPosition');
      assert(
        await page.evaluate((id) => objectById(id).labelOffset === undefined, ids.A),
        'Reset restores the ordinary point label default offset'
      );
      await page.click('#tab-layers');
      await page.click('#addLayer');
      await answerDialog(page, 'Layer 2');
      assert(
        (await page.locator('#layers').textContent()).includes('Layer 2'),
        'Add layer refreshes the panel immediately'
      );
      const layerButtons = page.locator('#layers .row').last().locator('.iconbtn');
      await layerButtons.nth(0).click();
      assert(
        (await layerButtons.nth(0).textContent()) === '○',
        'visibility eye updates immediately'
      );
      await layerButtons.nth(1).click();
      assert((await layerButtons.nth(1).textContent()) === '🔒', 'lock icon updates immediately');
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(() => GTRIPage.state().solutions.length > 0);
      const popupPromise = page.context().waitForEvent('page');
      await page.click('#openHyperFig');
      const popup = await popupPromise;
      await popup.waitForLoadState();
      await popup.waitForFunction(() => window.HyperFig && HyperFig.state.objects.length > 0);
      const handoff = {
        source: page.url(),
        popup: popup.url(),
        count: await popup.evaluate(() => HyperFig.state.objects.length),
        pages: page.context().pages().length,
      };
      assert(
        handoff.source.endsWith('hypertrig.html') &&
          handoff.popup.includes('hyperfig.html#gtri=') &&
          handoff.count > 0 &&
          handoff.pages === 2,
        'Open in HyperFig creates one new tab and leaves HyperTrig in place: ' +
          JSON.stringify(handoff)
      );
      await popup.close();
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("autosave restores exactly, abandons only the stored backup, unloads dirty state and handles quotas", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      assert(
        await page.evaluate(() => window.onbeforeunload === null),
        'a clean initial file has no beforeunload warning'
      );
      const expected = await page.evaluate(() => {
        HyperFig.state.name = 'Autosave demo';
        HyperFig.constructPoint(H.C(0.12, 0.08));
        return JSON.parse(saveText());
      });
      assert(
        await page.evaluate(() => typeof window.onbeforeunload === 'function'),
        'dirty edits install the unload warning'
      );
      const first = await waitAutosave(
        page,
        (r) =>
          r &&
          JSON.parse(r.scene).objects.length === 1 &&
          JSON.parse(r.scene).name === 'Autosave demo'
      );
      assert(
        first.fileName === null && first.timestamp > 0,
        'autosave writes scene JSON, timestamp and filename metadata'
      );
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.click('#restoreAutosave');
      const restored = await page.evaluate(() => JSON.parse(saveText()));
      assert(
        JSON.stringify(restored) === JSON.stringify(expected),
        'restore reproduces the exact edited scene'
      );
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.evaluate(() => readAutosave());
      await page.click('#startNewAutosave');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Abandon leaves the initially blank scene blank'
      );
      await waitAutosave(page, (r) => !r);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'Abandon clears only the stored autosave'
      );
      await page.reload();
      await settleView(page);
      assert(
        (await page.evaluate(async () => !(await readAutosave()))) &&
          (await page.locator('#autosaveBanner').isHidden()),
        'reload does not offer the abandoned backup'
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(-0.18, 0.11)));
      await waitAutosave(page, (r) => r && JSON.parse(r.scene).objects.length === 1);
      await page.evaluate(() => document.getElementById('saveBtn').click());
      assert(
        await page.evaluate(() => window.onbeforeunload === null),
        'File Save clears both dirty state and the unload warning'
      );
      await waitAutosave(page, (r) => !!r?.fileName);
      assert(
        (await page.evaluate(() => readAutosave())).fileName === 'Untitled.json',
        'saved filename travels with the autosave'
      );
      const fallback = await page.evaluate(async () => {
        indexedDB.open = () => {
          throw new Error('IDB disabled');
        };
        return flushAutosave();
      });
      assert(fallback === true, 'IndexedDB failure falls back to localStorage');
      const local = await page.evaluate(() => autosaveLocalRead());
      assert(
        local && JSON.parse(local.scene).objects.length === 1,
        'localStorage fallback contains the complete scene'
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(0.03, 0.04)));
      const quota = await page.evaluate(async () => {
        autosaveErrorReported = false;
        indexedDB.open = () => {
          throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('full', 'QuotaExceededError');
        };
        return flushAutosave();
      });
      assert(quota === false, 'quota failures are reported rather than crashing');
      assert(
        (await page.textContent('#toolInstruction')).includes('Autosave could not write'),
        'quota warning tells the user to save to a file'
      );
      await page.evaluate(() => HyperFig.undo());
      const link = await page.evaluate(async () => {
        const json = saveText(),
          encoded = base64url(await transformDeflate(new TextEncoder().encode(json)));
        return location.href.split('#')[0] + '#scene=' + encoded;
      });
      await page.goto(link);
      await settleView(page);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'a shared link takes priority over the autosave offer'
      );
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 1),
        'shared scene still loads normally'
      );
      const gtri = {
        variant: 'UUU',
        pattern: 'UUU',
        crossed: false,
        ideal: [],
        given: ['acosh(2)', 'acosh(2)', 'acosh(2)'],
      };
      await page.goto(
        'file://' +
          path.join(root, 'hyperfig.html') +
          '#gtri=' +
          encodeURIComponent(JSON.stringify(gtri))
      );
      await page.waitForFunction(() => HyperFig.state.objects.length > 0);
      await page.waitForTimeout(1100);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'HyperTrig handoff also takes priority over autosave restore'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("context submenus and keyboard edges without automatically opening top menus", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.hover('#menuBtn-help');
      await page.waitForTimeout(230);
      assert(await page.locator('#menuList-help').isHidden(), 'Help stays closed on hover');
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isVisible(), 'Help opens only on click');
      await page.click('#menuBtn-export');
      assert(
        (await page.locator('#menuList-export').isVisible()) &&
          (await page.locator('#menuList-help').isHidden()),
        'clicking another top-level menu switches it'
      );
      const id = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0, 0));
        HyperFig.selected = new Set([o.id]);
        openContextMenu(innerWidth - 105, 180, [o.id]);
        return o.id;
      });
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Stroke colour' }).hover();
      await page.waitForTimeout(250);
      let submenu = page.locator('.ctx-submenu');
      assert((await submenu.count()) === 1, 'right-click colour submenu opens on hover');
      let geometry = await page.evaluate(() => {
        const r = document.querySelector('.ctx-submenu').getBoundingClientRect(),
          p = document.querySelector('#contextMenu').getBoundingClientRect();
        return { left: r.left, right: r.right, parentLeft: p.left, viewport: innerWidth };
      });
      assert(
        geometry.left >= 0 &&
          geometry.right <= geometry.viewport &&
          geometry.left < geometry.parentLeft,
        'right-edge submenu flips left and stays inside the window: ' + JSON.stringify(geometry)
      );
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Thickness' }).hover();
      await page.waitForTimeout(250);
      assert(
        (await page.locator('.ctx-submenu').count()) === 1 &&
          (await page
            .locator('#contextMenu .ctx-item')
            .filter({ hasText: 'Thickness' })
            .getAttribute('aria-expanded')) === 'true',
        'another hovered item replaces the submenu'
      );
      await page.keyboard.press('ArrowLeft');
      assert((await page.locator('.ctx-submenu').count()) === 0, 'Left closes the submenu');
      assert(
        (await page.evaluate(() => document.activeElement.textContent)).includes('Thickness'),
        'closing restores focus to its parent item'
      );
      await page.keyboard.press('ArrowRight');
      assert((await page.locator('.ctx-submenu').count()) === 1, 'Right opens the focused submenu');
      assert(
        await page.evaluate(() => document.activeElement.closest('.ctx-submenu') !== null),
        'keyboard focus moves into the submenu'
      );
      await page.keyboard.press('Escape');
      assert((await page.locator('.ctx-submenu').count()) === 0, 'Escape closes the submenu');
      await page.mouse.move(40, 140);
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Thickness' }).hover();
      await page.waitForTimeout(230);
      const target = await page.locator('.ctx-submenu .ctx-item').first().boundingBox(),
        parent = await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: 'Thickness' })
          .boundingBox();
      await page.mouse.move(parent.x + parent.width / 2, parent.y + parent.height / 2);
      for (let i = 1; i <= 8; i++) {
        await page.mouse.move(
          parent.x +
            parent.width / 2 +
            ((target.x + target.width / 2 - parent.x - parent.width / 2) * i) / 8,
          parent.y + parent.height / 2 + ((target.y - parent.y - parent.height / 2) * i) / 8
        );
        await waitForInteraction(page);
      }
      assert(
        (await page.locator('.ctx-submenu').count()) === 1,
        'submenu survives diagonal pointer travel toward it'
      );
      await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
      assert(
        (await page.locator('#contextMenu').count()) === 0,
        'clicking a submenu item retains its action'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("wheel direction and step, named palette and parameter layout", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      await waitForInteraction(page);
      const canvas = await page.locator('#canvas').boundingBox();
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      await settleView(page);
      const before = await page.evaluate(() => ({
        ...HyperFig.state.view,
        screenY: toScreen(H.C()).y,
      }));
      await page.mouse.wheel(0, 100);
      await settleView(page);
      const moved = await page.evaluate(() => ({
        ...HyperFig.state.view,
        screenY: toScreen(H.C()).y,
      }));
      close(
        moved.cy,
        before.cy - 56 / before.scale,
        1e-10,
        'wheel-down moves the view centre by 56 px per notch'
      );
      close(moved.screenY, before.screenY - 56, 1e-8, 'wheel-down moves the disk up, not down');
      assert(moved.scale === before.scale, 'wheel still pans rather than zooming');
      const trackBefore = moved.cy;
      await page.mouse.wheel(0, 7);
      await waitForInteraction(page);
      close(
        await page.evaluate(() => HyperFig.state.view.cy),
        trackBefore - 7 / before.scale,
        1e-10,
        'small trackpad deltas remain 1:1'
      );
      await page.evaluate(() => {
        document
          .getElementById('canvas')
          .dispatchEvent(
            new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true })
          );
      });
      close(
        await page.evaluate(() => HyperFig.state.view.cy),
        trackBefore - (7 + 48) / before.scale,
        1e-10,
        'line deltas are capped at the same small per-event step'
      );
      await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C());
        HyperFig.selected = new Set([o.id]);
        openContextMenu(350, 180, [o.id]);
      });
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Stroke colour' }).hover();
      await page.waitForTimeout(220);
      const swatches = await page.locator('.ctx-submenu .ctx-item').evaluateAll((items) =>
        items
          .filter((item) => item.querySelector('.sw'))
          .map((item) => ({
            label: item.textContent,
            background: item.querySelector('.sw').style.background,
          }))
      );
      const expected = [
        'black',
        'red',
        'blue',
        'green!60!black',
        'orange',
        'violet',
        'gray',
        'white',
      ];
      assert(
        JSON.stringify(swatches.slice(0, 8).map((x) => x.label)) === JSON.stringify(expected),
        'submenu uses the exact xcolor names: ' + JSON.stringify(swatches)
      );
      const inspector = await page.evaluate(() =>
        HyperFig.state.styles.palette.map((c) => {
          const probe = document.createElement('span');
          probe.style.color = resolveColourHex(c, preset());
          document.body.appendChild(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        })
      );
      assert(
        swatches.slice(0, 8).every((x, i) => x.background === inspector[i]),
        'submenu and inspector resolve identical swatches, including violet: ' +
          JSON.stringify({ swatches, inspector })
      );
      await page.evaluate(() => {
        closeContextMenu();
      });
      await page.click('#tab-settings');
      await page.click('#addParameter');
      await page.fill('#paramValue0', 'acosh(2)+t');
      await page.locator('#paramValue0').press('Tab');
      const layout = await page.evaluate(() => {
        const panel = document.getElementById('panel-settings'),
          card = document.querySelector('.parameter-card'),
          v = document.getElementById('paramValue0').getBoundingClientRect(),
          m = document.getElementById('paramMin0').getBoundingClientRect(),
          s = document.getElementById('paramSlider0').getBoundingClientRect(),
          play = document.getElementById('paramPlay0').getBoundingClientRect(),
          c = card.getBoundingClientRect();
        return {
          panelWidth: panel.clientWidth,
          scrollWidth: panel.scrollWidth,
          cardLeft: c.left,
          cardRight: c.right,
          valueWidth: v.width,
          valueRight: v.right,
          minTop: m.top,
          sliderTop: s.top,
          playTop: play.top,
        };
      });
      assert(
        layout.scrollWidth <= layout.panelWidth + 1,
        'parameter panel has no horizontal scrolling: ' + JSON.stringify(layout)
      );
      assert(
        layout.valueWidth >= 75 && layout.valueRight <= layout.cardRight,
        'exact value gets a usable first-line field: ' + JSON.stringify(layout)
      );
      assert(
        layout.sliderTop > layout.minTop && layout.playTop > layout.sliderTop,
        'min/max row, slider and play controls occupy separate lines'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("object labels drag without a visible handle and reset cleanly", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const id = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(-0.18, 0.06));
        return o.id;
      });
      assert(
        (await page.locator('.label-handle').count()) === 0,
        'a selected labelled point has no label-handle circle'
      );
      const selector = `#labelLayer .tex-object-label[data-id="${id}"]`;
      await page.waitForFunction((id) => {
        const element = document.querySelector(`#labelLayer .tex-object-label[data-id="${id}"]`),
          style = element && getComputedStyle(element).pointerEvents;
        return style && element.getBoundingClientRect().width > 0;
      }, id);
      await page.evaluate(() => (autoFit = false));
      await settleView(page);
      const style = await page.locator(selector).evaluate((e) => ({
        events: getComputedStyle(e).pointerEvents,
        cursor: getComputedStyle(e).cursor,
      }));
      assert(
        style.events === 'auto' && style.cursor === 'move',
        'the object label itself is draggable: ' + JSON.stringify(style)
      );
      const box = await page.locator(selector).boundingBox();
      assert(box && box.width > 0, 'label glyph box is visible');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 52, box.y + box.height / 2 + 23, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(
        (id) => objectById(id).labelOffset && Math.abs(objectById(id).labelOffset.dist - 14) > 1,
        id
      );
      const changed = await page.evaluate(
        (id) => ({
          selected: [...HyperFig.selected],
          offset: objectById(id).labelOffset,
          handles: document.querySelectorAll('.label-handle').length,
          svg: exportSVG().includes('label-handle'),
        }),
        id
      );
      assert(
        changed.selected.length === 1 &&
          changed.selected[0] === id &&
          !changed.svg &&
          !changed.handles,
        'label drag selects the object, changes its offset and exports no handle: ' +
          JSON.stringify(changed)
      );
      await page.click('#tab-selection');
      await page.waitForSelector('#resetLabelPosition', { state: 'visible' });
      await page.click('#resetLabelPosition');
      assert(
        await page.evaluate((id) => objectById(id).labelOffset === undefined, id),
        'Reset label position still restores the default'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
