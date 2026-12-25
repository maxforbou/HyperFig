import { C, DOMAIN, H, P, assert, close, geo, launch, path, round104SettleView, round104WaitForRender, test, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 83 neutral centred scrollbars, right-panel collapse and final toolbar arrangement', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const style = await page
        .locator('#viewScrollXInput')
        .evaluate((e) => getComputedStyle(e).accentColor);
      assert(
        style === 'var(--muted)' || style === 'neutral' || style === 'rgb(109, 116, 128)',
        'scrollbars use neutral styling, not accent colour: ' + style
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
        'the six view controls have Dark mode last'
      );
      assert(
        (await page.locator('#tools>.toolgroup [aria-label="View"]').count()) === 0,
        'View no longer consumes a left tool group'
      );
      const history = await page.locator('#tools').evaluate((e) => ({
        first: e.firstElementChild.id,
        buttons: [...e.firstElementChild.querySelectorAll('button')].map((b) => b.id),
        captions: e.firstElementChild.querySelectorAll('.caption').length,
      }));
      assert(
        history.first === 'leftHistory' &&
          JSON.stringify(history.buttons) === '["undoBtn","redoBtn"]' &&
          history.captions === 0,
        'Undo/Redo at the left top, without a group name: ' + JSON.stringify(history)
      );
      const groups = await page.locator('#tools>.toolgroup').evaluateAll((list) =>
        list.map((e) => ({
          name: e.getAttribute('aria-label'),
          buttons: [...e.querySelectorAll('.tool')].map((b) => b.dataset.tool),
        }))
      );
      assert(
        groups.at(-1).name === 'Edit' &&
          JSON.stringify(groups.at(-1).buttons) ===
            JSON.stringify(['text', 'label', 'measure', 'delete']),
        'Edit contains the four controls: ' + JSON.stringify(groups.at(-1))
      );
      assert(
        !groups.some((g) => ['Text', 'Measure', 'Delete'].includes(g)),
        'there are no leftover Text/Measure/Delete groups'
      );
      for (const model of ['disk', 'band']) {
        await page.evaluate((model) => {
          HyperFig.state.view.model = model;
          HyperFig.state.view.cx = 0.45;
          HyperFig.state.view.cy = -0.32;
          renderCache.clear();
          HyperFig.render();
        }, model);
        await page.locator('#viewScrollXInput').fill('500');
        await page.locator('#viewScrollYInput').fill('500');
        close(
          await page.evaluate(() => HyperFig.state.view.cx),
          0,
          1e-12,
          model + ' centred horizontal origin'
        );
        close(
          await page.evaluate(() => HyperFig.state.view.cy),
          0,
          1e-12,
          model + ' centred vertical origin'
        );
        await page.waitForFunction(
          () =>
            document.getElementById('viewScrollXInput').value === '500' &&
            document.getElementById('viewScrollYInput').value === '500'
        );
        assert(
          (await page.locator('#viewScrollXInput').inputValue()) === '500' &&
            (await page.locator('#viewScrollYInput').inputValue()) === '500',
          model + ' thumbs are centred'
        );
      }
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'false',
        'right panel starts expanded'
      );
      await page.click('#sideCollapse');
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'true' &&
          (await page.locator('#side .tabpanels').isHidden()) &&
          (await page.locator('#sideCollapse').isVisible()),
        'right panel collapses but its attached tab remains visible'
      );
      assert(
        (await page.locator('#sideCollapse').getAttribute('aria-expanded')) === 'false',
        'collapsed button updates its state'
      );
      await page.hover('#sideCollapse');
      await page.waitForTimeout(450);
      assert(
        (await page.locator('#toolTip').textContent()).includes('Show right panel'),
        'visible tooltip follows the collapsed state'
      );
      await page.click('#sideCollapse');
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'false' &&
          (await page.locator('#side .tabpanels').isVisible()),
        'right panel expands again'
      );
      assert(
        (await page.locator('#sideCollapse').getAttribute('aria-expanded')) === 'true',
        'expanded button updates its state'
      );
      await page.mouse.move(500, 400);
      await page.hover('#sideCollapse');
      await page.waitForTimeout(450);
      assert(
        (await page.locator('#toolTip').isVisible()) &&
          (await page.locator('#toolTip').textContent()).includes('Hide right panel'),
        'visible tooltip follows the expanded state'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 84 circle-geodesic intersections win on-curve snaps in disk and half-plane', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      for (const model of ['disk', 'halfplane']) {
        const made = await page.evaluate((model) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.selected = new Set();
          fr.state.view.model = model;
          fr.state.view.motion = null;
          fr.state.snap = true;
          steps = [];
          renderCache.clear();
          autoFit = true;
          fitView();
          const A = fr.constructPoint(H.C(-0.4, 0)),
            B = fr.constructPoint(H.C(0.4, 0)),
            O = fr.constructPoint(H.C()),
            g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
            circle = fr.newObject('circle', { parents: [O.id], radius: H.Num(0.5) });
          fr.commit();
          fr.render();
          const target = H.C(Math.tanh(0.25), 0),
            p = toScreen(target),
            box = document.getElementById('canvas').getBoundingClientRect().toJSON();
          return {
            target,
            g: g.id,
            circle: circle.id,
            x: p.x + box.left + 2,
            y: p.y + box.top + 2,
          };
        }, model);
        await page.click('[data-tool="point"]');
        await page.mouse.move(made.x, made.y);
        await page.waitForFunction(() => snapPreview?.hint?.includes('intersection of'));
        await page.mouse.click(made.x, made.y);
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects.at(-1),
            q = resolve(o.id).point,
            saved = saveText();
          loadScene(saved);
          const loaded = HyperFig.state.objects.at(-1),
            restored = resolve(loaded.id).point;
          return {
            q,
            restored,
            mode: o.mode,
            parents: o.parents,
            loadedMode: loaded.mode,
            loadedParents: loaded.parents,
          };
        });
        close(got.q.x, made.target.x, 1e-12, model + ' exact intersection x');
        close(got.q.y, made.target.y, 1e-12, model + ' exact intersection y');
        close(got.restored.x, made.target.x, 1e-12, model + ' restored intersection x');
        close(got.restored.y, made.target.y, 1e-12, model + ' restored intersection y');
        assert(
          got.mode === 'intersection' &&
            got.loadedMode === 'intersection' &&
            JSON.stringify([...got.parents].sort()) ===
              JSON.stringify([made.g, made.circle].sort()) &&
            JSON.stringify(got.parents) === JSON.stringify(got.loadedParents),
          model + ' circle and geodesic both remain parents: ' + JSON.stringify(got)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 84 disk and half-plane strokes and TikZ use exact circular arcs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.selected = new Set();
        fr.state.view.motion = null;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, -0.1)),
          B = fr.constructPoint(H.C(0.3, 0.4)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.35) }),
          xi = fr.constructPoint(H.C(0, 1), true),
          P = fr.constructPoint(H.C(0.1, 0.15)),
          horo = fr.newObject('horocycle', { parents: [xi.id, P.id] }),
          circle = fr.newObject('circle', { parents: [P.id], radius: H.Num(0.3) }),
          Q = fr.constructPoint(H.C(-0.3, -0.25)),
          R = fr.constructPoint(H.C(0.25, -0.2)),
          S = fr.constructPoint(H.C(0.1, 0.25)),
          polygon = fr.newObject('polygon', { parents: [Q.id, R.id, S.id] });
        fr.commit();
        fr.render();
        window.confirm = () => true;
        return { g: g.id, hc: hc.id, horo: horo.id, circle: circle.id, polygon: polygon.id };
      });
      for (const model of ['disk', 'halfplane']) {
        const out = await page.evaluate(
          ({ model, ids }) => {
            state.view.model = model;
            autoFit = true;
            fitView();
            renderCache.clear();
            HyperFig.render();
            const paths = {};
            for (const id of [ids.g, ids.hc, ids.horo, ids.circle])
              paths[id] = [
                ...document.querySelectorAll(`#sceneLayer g[data-id="${id}"] path.object`),
              ].map((e) => e.getAttribute('d'));
            const polygon = document
                .querySelector(`#sceneLayer g[data-id="${ids.polygon}"] path.object`)
                .getAttribute('d'),
              fill = document
                .querySelector(`#sceneLayer g[data-id="${ids.polygon}"] path.poly-fill`)
                .getAttribute('d');
            return {
              paths,
              polygon,
              fill,
              items: HyperFig.exportItems()
                .filter((i) => [ids.g, ids.hc, ids.horo, ids.circle].includes(i.id))
                .map((i) => ({ id: i.id, kind: i.kind })),
              tex: HyperFig.exportTikZ(),
              svg: HyperFig.exportSVG(),
            };
          },
          { model, ids }
        );
        for (const [id, branches] of Object.entries(out.paths)) {
          assert(
            branches.length && branches.every((d) => d.includes(' A') && !d.includes(' L')),
            model + ' exact arc strokes for ' + id + ': ' + JSON.stringify(branches)
          );
        }
        for (const id of [ids.horo, ids.circle])
          assert(
            out.paths[id].length === 1 && (out.paths[id][0].match(/ A/g) || []).length === 2,
            model + ' full circle uses two SVG arcs: ' + out.paths[id][0]
          );
        assert(
          out.polygon.includes(' A') && !out.polygon.includes(' L') && out.polygon === out.fill,
          model + ' polygon geodesic edges and fill use the same exact arcs'
        );
        if (model === 'halfplane') {
          assert(
            out.items.every((i) => i.kind === 'tileArc'),
            'half-plane TikZ items carry exact arcs: ' + JSON.stringify(out.items)
          );
          assert(
            (out.tex.match(/arc\[radius=/g) || []).length >= 5,
            'half-plane TikZ contains all five curve arcs'
          );
          if (latexCheck.status === 0) compileTikZ('round84-halfplane-arcs', out.tex, true);
        }
        assert(out.svg.includes(' A'), model + ' exported SVG retains arc commands');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 85 independent Unsnap, attached inspector tab and disk centre icon', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const initial = await page.locator('#snapToggle').evaluate((e) => ({
        name: e.dataset.tip,
        label: e.getAttribute('aria-label'),
        pressed: e.getAttribute('aria-pressed'),
        paths: e.querySelectorAll('svg path').length,
        circles: e.querySelectorAll('svg circle').length,
      }));
      assert(
        initial.name === 'Unsnap' &&
          initial.label === 'Unsnap' &&
          initial.pressed === 'false' &&
          initial.paths === 2 &&
          initial.circles === 1,
        'Unsnap renders the owner-provided disconnected-point icon: ' + JSON.stringify(initial)
      );
      await page.click('[data-tool="point"]');
      await page.click('#snapToggle');
      assert(
        await page.evaluate(() => HyperFig.state.snap === false),
        'Unsnap turns snapping off with one click'
      );
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#snapToggle').evaluate((e) => e.classList.contains('active'))),
        'Unsnap stays independently selected'
      );
      await page.click('[data-tool="geodesic"]');
      assert(
        (await page.locator('button[data-tool="geodesic"]').getAttribute('aria-pressed')) ===
          'true' &&
          (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#snapToggle').evaluate((e) => e.classList.contains('active'))) &&
          (await page.evaluate(() => HyperFig.state.snap === false)),
        'choosing another tool preserves both selected states'
      );
      await page.click('#snapToggle');
      assert(
        await page.evaluate(() => HyperFig.state.snap === true),
        'snapping returns with one click'
      );
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.locator('button[data-tool="geodesic"]').getAttribute('aria-pressed')) ===
            'true',
        'Unsnap releases without changing the construction tool'
      );
      await page.click('[data-tool="polygon"]');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.locator('button[data-tool="polygon"]').getAttribute('aria-pressed')) ===
            'true',
        'enabled snapping survives further tool changes'
      );
      const centre = await page.locator('#centreSelectionBtn svg').evaluate((e) => ({
        outlines: e.querySelectorAll('path.st.thin').length,
        arrows: e.querySelectorAll('path.st.result').length,
        centres: e.querySelectorAll('circle.sf').length,
      }));
      assert(
        centre.outlines === 2 && centre.arrows === 2 && centre.centres === 1,
        'Centre icon renders the owner-provided disk path and arrow: ' + JSON.stringify(centre)
      );
      const tabPosition = () =>
        page.locator('#sideCollapse').evaluate((e) => {
          const t = e.getBoundingClientRect(),
            s = document.getElementById('side').getBoundingClientRect();
          return {
            parent: e.parentElement.id,
            visible: !!(t.width && t.height),
            gap: s.left - t.right,
            top: t.top - s.top,
            inside: t.left >= 0 && t.right <= innerWidth,
          };
        });
      let tab = await tabPosition();
      assert(
        tab.parent === 'side' &&
          tab.visible &&
          Math.abs(tab.gap) < 2 &&
          tab.top >= 0 &&
          tab.top < 30 &&
          tab.inside,
        'expanded panel tab sticks out at its top left: ' + JSON.stringify(tab)
      );
      await page.click('#sideCollapse');
      tab = await tabPosition();
      assert(
        tab.visible &&
          Math.abs(tab.gap) < 2 &&
          tab.inside &&
          (await page.locator('#side .tabpanels').isHidden()),
        'collapsed panel keeps the same accessible attached tab: ' + JSON.stringify(tab)
      );
      await page.click('#sideCollapse');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 86 ideal boundary point marks are not clipped in any model', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.click('[data-tool="point"]');
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const at = await page.evaluate((model) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.selected = new Set();
          fr.state.view.model = model;
          fr.state.view.motion = null;
          steps = [];
          renderCache.clear();
          autoFit = true;
          fitView();
          setTool('point');
          fr.render();
          const z = model === 'band' ? H.C(0, 1) : H.C(-1, 0),
            q = toScreen(z),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: q.x + r.left, y: q.y + r.top };
        }, model);
        await page.mouse.click(at.x, at.y);
        await page.waitForFunction(() => HyperFig.state.objects.length === 1);
        await page.waitForFunction(() => !!document.querySelector('#overlayLayer .point[data-id]'));
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            mark = document.querySelector(`#overlayLayer .point[data-id="${o.id}"]`),
            box = mark.getBoundingClientRect();
          return {
            ideal: o.ideal,
            abs: H.abs(r.point),
            parent: mark.parentElement.id,
            clip: mark.closest('[clip-path]')?.getAttribute('clip-path') || null,
            stroke: mark.getAttribute('stroke'),
            width: box.width,
            height: box.height,
          };
        });
        assert(
          got.ideal &&
            Math.abs(got.abs - 1) < 1e-9 &&
            got.parent === 'overlayLayer' &&
            got.clip === null &&
            got.stroke &&
            got.stroke !== 'none' &&
            got.width > 0 &&
            got.height > 0,
          model + ' full ideal point mark: ' + JSON.stringify(got)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 86 point at distance accepts a nearby geodesic pick and preserves exact distance', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, g: g.id };
      });
      await page.click('[data-tool="atDistance"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#quantity', '0.5');
      const origin = await page.evaluate(() => {
        const q = toScreen(H.C(-0.2, 0)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: q.x + r.left, y: q.y + r.top };
      });
      await page.mouse.click(origin.x, origin.y);
      assert(await page.evaluate(() => steps.length === 1), 'origin enters the construction');
      const near = await page.evaluate(() => {
        const q = toScreen(H.C(0.1, 0)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: q.x + r.left, y: q.y + r.top + 5 };
      });
      page.once('dialog', (d) => d.accept());
      await page.mouse.click(near.x, near.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.mode === 'atDistance'));
      const got = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          q = resolve(o.id).point,
          A = HyperFig.state.objects[0],
          g = HyperFig.state.objects.find((x) => x.type === 'geodesic');
        return {
          mode: o.mode,
          parents: o.parents,
          distance: H.dist(A ? resolve(A.id).point : H.C(), q),
          on: H.pointToGeodesic(q, resolve(g.id).geo).distance,
          A: o.parents[0],
          g: o.parents[1],
        };
      });
      assert(
        got.mode === 'atDistance' && got.A === made.A && got.g === made.g,
        'nearby geodesic click completes the construction: ' + JSON.stringify(got)
      );
      close(got.distance, 0.5, 1e-10, 'exact hyperbolic distance');
      close(got.on, 0, 1e-10, 'constructed point is on the chosen geodesic');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 86 Backspace and Delete remove the selection with dependent objects and single undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.25, 0)),
          B = fr.constructPoint(H.C(0.3, 0.1)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.selected = new Set([g.id]);
        setTool('select');
        fr.commit();
        return { A: A.id, B: B.id, g: g.id };
      });
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(
          ({ A, B, g }) => !objectById(g) && !!objectById(A) && !!objectById(B),
          ids
        ),
        'Backspace deletes the selected geodesic but not its unselected endpoints'
      );
      const second = await page.evaluate(({ A, B }) => {
        const g = HyperFig.newObject('geodesic', { parents: [A, B] });
        HyperFig.selected = new Set([A]);
        HyperFig.commit();
        return g.id;
      }, ids);
      await page.keyboard.press('Delete');
      assert(
        (await page.evaluate(({ A, B }) => !objectById(A) && !!objectById(B), ids)) &&
          (await page.evaluate((id) => !objectById(id), second)),
        'Delete removes the selected point and its dependent geodesic'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        (await page.evaluate(({ A }) => !!objectById(A), ids)) &&
          (await page.evaluate((id) => !!objectById(id), second)),
        'one undo restores the point and dependent'
      );
      await page.evaluate(({ B }) => {
        HyperFig.selected = new Set([B]);
        document.getElementById('sceneName').focus();
      }, ids);
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(({ B }) => !!objectById(B), ids),
        'Backspace in a text field never deletes scene objects'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 87 curves default to black and filtered full circles stay round', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.3, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.4) }),
          xi = fr.constructPoint(H.C(0, 1), true),
          P = fr.constructPoint(H.C(0.1, 0.1)),
          horo = fr.newObject('horocycle', { parents: [xi.id, P.id] });
        return { hc: hc.id, horo: horo.id };
      });
      const colours = await page.evaluate((ids) => {
        const r = HyperFig.resolve(ids.hc),
          hr = HyperFig.resolve(ids.horo);
        return HyperFig.exportItems()
          .filter((i) => [ids.hc, ids.horo].includes(i.id))
          .map((i) => ({
            id: i.id,
            style: i.styleName,
            defaultStyle: objectById(i.id).style,
            paint: objectPaint(objectById(i.id)).stroke,
          }));
      }, made);
      assert(
        colours.length === 2 &&
          colours.every(
            (x) => x.style === 'main' && x.defaultStyle === 'main' && x.paint === '#000000'
          ),
        'new hypercycles and horocycles are black main-style curves: ' + JSON.stringify(colours)
      );
      const round = await page.evaluate(() => {
        const fr = HyperFig,
          c = fr.constructPoint(H.C(0.55 * Math.cos(0.6), 0.55 * Math.sin(0.6))),
          circle = fr.newObject('circle', { parents: [c.id], radius: H.Num(4) });
        state.view.model = 'halfplane';
        autoFit = true;
        fitView();
        fr.selected = new Set();
        fr.render();
        const path = document.querySelector(`#sceneLayer path.object[data-id="${circle.id}"]`),
          side = circularSideFromScreenSamples(
            H.sampleCircle(resolve(circle.id).circle.center, resolve(circle.id).circle.radius, 180)
          ),
          expected = H.sub(side.c, H.sub(side.a, side.c)),
          centre = screenFromModel(side.c),
          radius = side.radius * state.view.scale,
          L = path.getTotalLength();
        let worst = 0;
        for (let i = 0; i <= 80; i++) {
          const q = path.getPointAtLength((L * i) / 80);
          worst = Math.max(worst, Math.abs(Math.hypot(q.x - centre.x, q.y - centre.y) - radius));
        }
        return {
          antipodal: H.abs(H.sub(side.mid, expected)),
          worst,
          d: path.getAttribute('d'),
          arcs: (path.getAttribute('d').match(/ A/g) || []).length,
        };
      });
      close(round.antipodal, 0, 1e-9, 'SVG midpoint is antipodal');
      assert(
        round.arcs === 2 && round.worst < 0.11,
        'every rendered point stays on the fitted circle: ' + JSON.stringify(round)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export const round104FreshEditorScene = async (page, kind) => {
    const ids = await page.evaluate((kind) => {
      const data = HyperFigApp.getScene();
      data.objects = [];
      data.nextId = 1;
      data.dirty = false;
      HyperFigApp.loadScene(JSON.stringify(data));
      if (kind === 'point') HyperFig.constructPoint(H.C(-0.5, 0));
      if (kind === 'domain') {
        const domain = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
          sideLabels: 'numbers',
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        HyperFig.selected = new Set([domain.id]);
      }
      if (kind === 'isometry') {
        const iso = HyperFig.newObject('isometry', {
          mode: 'matrix',
          label: 'Original map',
          matrix: [
            [H.Num(1), H.Num(0)],
            [H.Num(0), H.Num(1)],
          ],
          reflected: false,
        });
        HyperFig.selected = new Set([iso.id]);
      }
      const B = HyperFig.constructPoint(H.C(0.5, 0));
      HyperFig.render();
      return { target: HyperFig.state.objects[0].id, B: B.id };
    }, kind);
    await round104SettleView(page);
    return ids;
  };

export const round104ClickCanvasPoint = async (page, id) => {
    await round104SettleView(page);
    const point = await page.evaluate((id) => {
      const box = document.getElementById('canvas').getBoundingClientRect(),
        q = toScreen(resolve(id).point);
      return { x: box.left + q.x, y: box.top + q.y };
    }, id);
    await page.mouse.click(point.x, point.y);
    await page.waitForFunction((id) => selected.size === 1 && selected.has(id), id);
  };

export const round104WaitForPointInspector = async (page, id) => {
    await page.waitForFunction((id) => {
      const input = document.querySelector('#inspector > label:first-child input');
      return (
        selected.size === 1 &&
        selected.has(id) &&
        input &&
        input.value === objectById(id).label &&
        document.activeElement !== input
      );
    }, id);
  };

test('Round 104 point-label editors commit before canvas selection and menu undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const label of ['A', 'Renamed A']) {
        const ids = await round104FreshEditorScene(page, 'point');
        await round104ClickCanvasPoint(page, ids.target);
        const field = page.locator('#inspector > label:first-child input');
        await field.waitFor({ state: 'visible' });
        if (label === 'A') await field.focus();
        else await field.fill(label);
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        assert(
          await page.evaluate(
            ([id, expected]) => objectById(id).label === expected,
            [ids.target, label]
          ),
          label === 'A'
            ? 'an untouched label remains unchanged after selecting another point'
            : 'a typed label commits to its original point before selecting another'
        );
      }
      const ids = await round104FreshEditorScene(page, 'point');
      await round104ClickCanvasPoint(page, ids.target);
      await page.locator('#inspector > label:first-child input').fill('Undo this label');
      await page.click('#menuBtn-edit');
      await page.waitForFunction(() => !document.getElementById('menuList-edit').hidden);
      await page.keyboard.press('Control+z');
      await page.waitForFunction(
        ([id]) => objectById(id).label === 'A' && selected.size === 0,
        [ids.target]
      );
      await round104WaitForRender(page);
      assert(
        /Nothing selected/.test(await page.textContent('#inspector')) &&
          !/\$?Undo this label\$?/.test(await page.textContent('#inspector')),
        'Ctrl+Z after opening Edit restores both the object and the inspector'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 104 side-number editors commit before canvas selection', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await round104FreshEditorScene(page, 'domain'),
        initial = DOMAIN.preset('bolza').sideNumbers,
        custom = initial.map((_, i) => i + 11);
      for (const expected of [initial, custom]) {
        await page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          showTab('group');
          renderGroupPanel();
          schedule();
        }, ids.target);
        const field = page.locator('#domainPanelNumbers');
        if (expected === initial) await field.focus();
        else await field.fill(expected.join(', '));
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        const edited = await page.evaluate((id) => objectById(id).sideNumbers, ids.target);
        assert(
          JSON.stringify(edited) === JSON.stringify(expected),
          'side-number focus or editing commits to the domain, never to the clicked point'
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 104 isometry-name editors commit before canvas selection', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await round104FreshEditorScene(page, 'isometry');
      for (const label of ['Original map', 'Renamed map']) {
        await page.click('[data-tab="isometries"]');
        await waitForInteraction(page);
        const field = page.locator(`[data-isometry-id="${ids.target}"] .isometry-name`);
        if (label === 'Original map') await field.focus();
        else await field.fill(label);
        await page.waitForFunction(
          ({ id, expected }) => {
            const input = document.querySelector(`[data-isometry-id="${id}"] .isometry-name`);
            return input && input.isConnected && input.value === expected;
          },
          { id: ids.target, expected: label }
        );
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        await page.waitForFunction(
          ([id, expected]) => objectById(id).label === expected,
          [ids.target, label]
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 104 context menus survive unchanged resize and close on a real viewport change', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const A = HyperFig.constructPoint(H.C(-0.4, 0)),
          B = HyperFig.constructPoint(H.C(0.4, 0)),
          g = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
          point = HyperFig.constructPoint(H.C(0.15, 0));
        HyperFig.selected = new Set([g.id, point.id]);
        openContextMenu(innerWidth / 2, 180, [g.id, point.id]);
        return { g: g.id, point: point.id };
      });
      await page.waitForSelector('#contextMenu [data-ctx="trim"]');
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'an unchanged viewport does not dismiss a freshly opened menu'
      );
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForFunction(() => !contextMenu);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 90 geodesic arcs extend to complete geodesics', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, -0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          arc = fr.newObject('arc', { parents: [g.id, A.id, B.id] }),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.5) }),
          otherArc = fr.newObject('arc', { parents: [circle.id, A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, arc: arc.id, other: otherArc.id };
      });
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        openContextMenu(innerWidth / 2, 180, [id]);
      }, ids.arc);
      assert(
        (await page.locator('#contextMenu [data-ctx="extend"]').count()) === 1,
        'geodesic-backed arc offers Extend'
      );
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const full = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        full.type === 'geodesic' &&
          full.kind === 'geodesic' &&
          full.parents.join(',') === `${ids.A},${ids.B}`,
        'arc extends along its complete carrier: ' + JSON.stringify(full)
      );
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        openContextMenu(innerWidth / 2, 180, [id]);
      }, ids.other);
      assert(
        (await page.locator('#contextMenu [data-ctx="extend"]').count()) === 0,
        'arc on another kind of circle does not Extend to a geodesic'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
