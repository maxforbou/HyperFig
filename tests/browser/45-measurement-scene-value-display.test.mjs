import { C, H, assert, close, geo, launchPage, path, root, settleView, test, waitForInteraction } from '../lib/harness.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('measurement and scene value display modes render exact or decimal values in every export', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(Math.tanh(Math.acosh(2) / 2), 0)),
          m = fr.newObject('measure', { parents: [A.id, B.id], mode: 'distance', show: true });
        fr.commit();
        fr.render();
        window.confirm = () => true;
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG();
        fr.selected = new Set([m.id]);
        fr.updateInspector();
        return { id: m.id, tex, svg };
      });
      const exactLabel = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(exactLabel === '$\\mathop{\\mathrm{arccosh}}\\nolimits 2$', exactLabel);
      assert(setup.tex.includes('\\mathop{\\mathrm{arccosh}}\\nolimits 2'), 'TikZ arccosh export');
      assert(setup.svg.includes('arccosh'), 'SVG arccosh rendering');
      await page.selectOption('#valueDisplay', 'decimal');
      await page.waitForFunction((id) => objectById(id).valueDisplay === 'decimal', setup.id);
      const decimal = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(decimal === '$1.32$', decimal);
      await page.click('#tab-settings');
      await page.selectOption('#valueLabels', 'decimal');
      await page.waitForFunction(() => HyperFig.state.valueLabels === 'decimal');
      const globalDecimal = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(globalDecimal === '$1.32$', globalDecimal);
      await page.click('#tab-selection');
      await waitForInteraction(page);
      await page.waitForFunction(
        (id) =>
          activeTab === 'selection' &&
          objectById(id)?.valueDisplay === 'decimal' &&
          document.getElementById('valueDisplay')?.value === 'decimal',
        setup.id
      );
      await page.selectOption('#valueDisplay', 'exact');
      await page.waitForFunction((id) => objectById(id).valueDisplay === 'exact', setup.id);
      const specific = await page.evaluate(
        (id) => ({
          text: annotationItems(objectById(id), 'disk', true).at(-1).text,
          scene: JSON.parse(saveText()),
        }),
        setup.id
      );
      assert(specific.text === '$\\mathop{\\mathrm{arccosh}}\\nolimits 2$', specific.text);
      assert(
        specific.scene.objects[2].valueDisplay === 'exact' &&
          specific.scene.valueLabels === 'decimal',
        'per-measurement override is saved independently of the global default'
      );
      const roundtrip = await page.evaluate((scene) => {
        HyperFigApp.loadScene(JSON.stringify(scene));
        return {
          mode: HyperFig.state.valueLabels,
          obj: HyperFig.state.objects[2].valueDisplay,
          text: annotationItems(HyperFig.state.objects[2], 'disk', true).at(-1).text,
        };
      }, specific.scene);
      assert(
        roundtrip.mode === 'decimal' &&
          roundtrip.obj === 'exact' &&
          roundtrip.text === '$\\mathop{\\mathrm{arccosh}}\\nolimits 2$',
        'save/load preserves both value display settings'
      );
      const angle = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          m = fr.newObject('measure', {
            parents: [A.id, B.id, C.id],
            mode: 'angle',
            show: true,
            valueDisplay: 'decimal',
          });
        fr.commit();
        fr.render();
        return {
          text: annotationItems(m, 'disk', true).at(-1).text,
          expected: measureData(m).value.toFixed(2),
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
        };
      });
      assert(angle.text === '$' + angle.expected + '$', 'decimal angle label: ' + angle.text);
      assert(
        angle.tex.includes(angle.expected) && !angle.tex.includes('\\frac{\\pi}{2}'),
        'TikZ honours decimal angle display'
      );
      assert(angle.svg.includes(angle.expected), 'SVG honours decimal angle display');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("tooltips avoid controls and Ipe selection stays visible behind objects", async () => {
    const { browser, page, errors } = await launchPage();
    const clickAt = async (q, opts = {}) => page.mouse.click(q.x, q.y, opts);
    try {
      const delayed = await page.evaluate(() => {
        const el = document.querySelector('[data-tool="commonPerp"]');
        el.dispatchEvent(
          new PointerEvent('pointerout', {
            bubbles: true,
            relatedTarget: document.getElementById('canvas'),
          })
        );
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        return getComputedStyle(document.getElementById('toolTip')).display;
      });
      assert(delayed === 'none', 'toolbar tooltip has a short delay');
      await page.hover('[data-tool="commonPerp"]');
      await page.waitForTimeout(460);
      let r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          bar = document.getElementById('tools').getBoundingClientRect(),
          b = document.querySelector('[data-tool="commonPerp"]').getBoundingClientRect();
        return {
          display: getComputedStyle(document.getElementById('toolTip')).display,
          left: t.left,
          right: t.right,
          top: t.top,
          bottom: t.bottom,
          barRight: bar.right,
          button: { left: b.left, right: b.right, top: b.top, bottom: b.bottom },
        };
      });
      assert(
        r.display === 'block' && r.left >= r.barRight && r.left >= r.button.right,
        'toolbar tooltip sits outside the toolbar and never covers its button: ' + JSON.stringify(r)
      );
      await page.hover('[data-tool="geodesic"]');
      assert(
        (await page.locator('#toolTip').evaluate((e) => getComputedStyle(e).display)) === 'block',
        'moving between buttons has no second delay'
      );
      await page.hover('#fitBtn');
      r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          b = document.getElementById('fitBtn').getBoundingClientRect();
        return {
          w: innerWidth,
          h: innerHeight,
          top: t.top,
          bottom: b.bottom,
          left: t.left,
          right: t.right,
        };
      });
      assert(
        r.top >= 0 && r.left >= 0 && r.right <= r.w && r.bottom <= r.h,
        'View tooltip stays within the viewport'
      );
      await page.hover('#tab-layers');
      await page.waitForTimeout(450);
      r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          side = document.getElementById('side').getBoundingClientRect(),
          b = document.getElementById('tab-layers').getBoundingClientRect();
        return {
          right: t.right,
          left: side.left,
          top: t.top,
          bottom: t.bottom,
          buttonTop: b.top,
          buttonBottom: b.bottom,
        };
      });
      assert(
        r.right <= r.left + 1,
        'side tooltip stays outside the panel and therefore off every panel control: ' +
          JSON.stringify(r)
      );
      await page.hover('#canvas');
      const scene = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.18, -0.08)),
          B = fr.constructPoint(H.C(0.18, -0.08)),
          C = fr.constructPoint(H.C(0, 0.35)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const q = toScreen(fr.resolve(id).point);
            return { x: r.left + q.x, y: r.top + q.y };
          },
          mid = H.lerp(fr.resolve(A.id).point, fr.resolve(B.id).point, 0.5),
          m = toScreen(mid);
        return {
          A: A.id,
          B: B.id,
          C: C.id,
          g: g.id,
          a: at(A.id),
          b: at(B.id),
          c: at(C.id),
          gpoint: { x: r.left + m.x, y: r.top + m.y },
        };
      });
      await page.click('[data-tool="select"]');
      await page.waitForTimeout(150);
      Object.assign(
        scene,
        await page.evaluate((scene) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            at = (id) => {
              const q = toScreen(HyperFig.resolve(id).point);
              return { x: r.left + q.x, y: r.top + q.y };
            },
            mid = H.lerp(HyperFig.resolve(scene.A).point, HyperFig.resolve(scene.B).point, 0.5),
            m = toScreen(mid);
          return {
            a: at(scene.A),
            b: at(scene.B),
            c: at(scene.C),
            gpoint: { x: r.left + m.x, y: r.top + m.y },
          };
        }, scene)
      );
      await clickAt(
        await page.evaluate((id) => {
          const s = toScreen(HyperFig.resolve(id).point),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        }, scene.A)
      );
      await page.keyboard.down('Shift');
      await clickAt(
        await page.evaluate((id) => {
          const s = toScreen(HyperFig.resolve(id).point),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        }, scene.B)
      );
      await page.keyboard.up('Shift');
      await waitForInteraction(page);
      let selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.length === 2 && selected.includes(scene.A) && selected.includes(scene.B),
        'Shift-click adds rather than replaces: ' + JSON.stringify(selected)
      );
      await waitForInteraction(page);
      const marks = await page.evaluate(
        ({ A, B }) => {
          const q = (id) => ({
            dot: !!document.querySelector(`#sceneLayer g[data-id="${id}"] .point`),
            role: document.querySelector(`#selectionLayer > g[data-highlight-for="${id}"]`)?.dataset
              .selectionRole,
            halo: !!document.querySelector(
              `#selectionLayer > g[data-highlight-for="${id}"] [data-highlight-kind="point-halo"]`
            ),
          });
          return {
            A: q(A),
            B: q(B),
            order:
              document
                .getElementById('selectionLayer')
                .compareDocumentPosition(document.getElementById('sceneLayer')) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          };
        },
        { A: scene.A, B: scene.B }
      );
      assert(
        marks.A.dot &&
          marks.B.dot &&
          marks.A.halo &&
          marks.B.halo &&
          marks.A.role === 'secondary' &&
          marks.B.role === 'primary' &&
          marks.order,
        'selected dots stay rendered over primary/secondary halos: ' + JSON.stringify(marks)
      );
      await clickAt(scene.gpoint);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"] path[data-highlight-kind="shape"]`
          ),
        scene.g
      );
      const gh = await page.evaluate(
        (id) => ({
          selected: [...HyperFig.selected],
          path: !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"] path[data-highlight-kind="shape"]`
          ),
          exported: exportSVG().includes('data-selection-highlight'),
        }),
        scene.g
      );
      assert(
        gh.selected.length === 1 && gh.selected[0] === scene.g && gh.path && !gh.exported,
        'selected geodesic has a behind-shape highlight that never exports: ' + JSON.stringify(gh)
      );
      await page.keyboard.press('Escape');
      await page.mouse.move(scene.a.x, scene.a.y);
      await waitForInteraction(page);
      const first = await page.evaluate(() => hoverCandidate);
      await page.keyboard.press('Space');
      await waitForInteraction(page);
      const second = await page.evaluate(() => hoverCandidate);
      assert(
        first && second && first !== second,
        'Space cycles overlapping point and geodesic candidates: ' +
          JSON.stringify({ first, second })
      );
      const x0 = Math.min(scene.a.x, scene.b.x) - 24,
        x1 = Math.max(scene.a.x, scene.b.x) + 24,
        y0 = scene.a.y - 24,
        y1 = scene.a.y + 24;
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      await page.mouse.move(x1, y1, { steps: 8 });
      await page.mouse.up();
      await waitForInteraction(page);
      selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.includes(scene.A) &&
          selected.includes(scene.B) &&
          !selected.includes(scene.g) &&
          !selected.includes(scene.C),
        'marquee selects fully enclosed objects, not a geodesic extending outside it: ' +
          JSON.stringify(selected)
      );
      await page.keyboard.press('Escape');
      await page.keyboard.down('Alt');
      await page.mouse.move(scene.gpoint.x - 3, scene.gpoint.y - 3);
      await page.mouse.down();
      await page.mouse.move(scene.gpoint.x + 3, scene.gpoint.y + 3, { steps: 3 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.includes(scene.g) && !selected.includes(scene.A) && !selected.includes(scene.B),
        'Alt-marquee includes touching curves without enclosing their points: ' +
          JSON.stringify(selected)
      );
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      const hyperDelayed = await page.evaluate(() => {
        const el = document.getElementById('saveBtn');
        el.dispatchEvent(
          new PointerEvent('pointerout', {
            bubbles: true,
            relatedTarget: document.getElementById('view'),
          })
        );
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        return getComputedStyle(document.getElementById('hyperTrigTooltip')).display;
      });
      assert(hyperDelayed === 'none', 'HyperTrig tooltip also waits');
      await page.hover('#saveBtn');
      await page.waitForTimeout(450);
      r = await page.evaluate(() => {
        const t = document.getElementById('hyperTrigTooltip').getBoundingClientRect(),
          b = document.getElementById('saveBtn').getBoundingClientRect();
        return {
          display: getComputedStyle(document.getElementById('hyperTrigTooltip')).display,
          top: t.top,
          bottom: b.bottom,
        };
      });
      assert(
        r.display === 'block' && r.top >= r.bottom,
        'HyperTrig top-bar tooltip appears below the bar'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("wheel scroll pans, Ctrl zooms at the cursor, and Recentre recovers clamped views", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      await page.waitForTimeout(200);
      const canvas = await page.locator('#canvas').boundingBox(),
        x = canvas.x + canvas.width * 0.63,
        y = canvas.y + canvas.height * 0.43;
      await page.mouse.move(x, y);
      const before = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.mouse.wheel(0, 120);
      await waitForInteraction(page);
      let after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.scale === before.scale && after.cy !== before.cy,
        'plain wheel pans without changing scale: ' + JSON.stringify({ before, after })
      );
      const horizontalBefore = after;
      await page.keyboard.down('Shift');
      await page.mouse.wheel(0, 80);
      await page.keyboard.up('Shift');
      after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.cx !== horizontalBefore.cx &&
          after.cy === horizontalBefore.cy &&
          after.scale === horizontalBefore.scale,
        'Shift+wheel pans horizontally only'
      );
      const zoomBefore = await page.evaluate(
        ([px, py]) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            v = HyperFig.state.view,
            w = r.width,
            h = r.height;
          return {
            view: { ...v },
            world: {
              x: (px - r.left - w / 2) / v.scale + v.cx,
              y: (h / 2 - (py - r.top)) / v.scale + v.cy,
            },
          };
        },
        [x, y]
      );
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -80);
      await page.keyboard.up('Control');
      await waitForInteraction(page);
      after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.scale > zoomBefore.view.scale && after.scale < zoomBefore.view.scale * 1.1,
        'Ctrl+wheel zooms in a small smooth step'
      );
      const anchored = await page.evaluate(
        ([px, py]) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            v = HyperFig.state.view,
            w = r.width,
            h = r.height;
          return {
            x: (px - r.left - w / 2) / v.scale + v.cx,
            y: (h / 2 - (py - r.top)) / v.scale + v.cy,
          };
        },
        [x, y]
      );
      close(
        anchored.x,
        zoomBefore.world.x,
        1e-3,
        'cursor x remains anchored within pointer-pixel precision'
      );
      close(
        anchored.y,
        zoomBefore.world.y,
        1e-3,
        'cursor y remains anchored within pointer-pixel precision'
      );
      await page.evaluate(() => {
        document.getElementById('canvas').dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: -120,
            deltaMode: 1,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          })
        );
      });
      const lineZoom = await page.evaluate(() => HyperFig.state.view.scale);
      assert(
        Number.isFinite(lineZoom) && lineZoom > 0,
        'line-mode wheel events are normalized without a page-scale jump'
      );
      await page.mouse.wheel(0, 1e9);
      await waitForInteraction(page);
      const overlap = await page.evaluate(() => {
        const { w, h } = size(),
          c = toScreen(H.C()),
          r = HyperFig.state.view.scale;
        return {
          visible: c.x + r > 0 && c.x - r < w && c.y + r > 0 && c.y - r < h,
          cx: c.x,
          cy: c.y,
          r,
          w,
          h,
        };
      });
      assert(
        overlap.visible,
        'extreme pan leaves the disk overlapping the viewport: ' + JSON.stringify(overlap)
      );
      assert(
        await page.locator('#recentreBtn').isVisible(),
        'Recentre appears after moving away from fit'
      );
      await page.click('#recentreBtn');
      await waitForInteraction(page);
      const fitted = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        fit: { ...fittedView },
        hidden: document.getElementById('recentreBtn').hidden,
      }));
      assert(
        JSON.stringify(fitted.view) === JSON.stringify(fitted.fit) && fitted.hidden,
        'Recentre restores the exact fitted view and hides itself'
      );
      await page.mouse.wheel(0, 140);
      await page.keyboard.press('Home');
      const homed = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        fit: { ...fittedView },
      }));
      assert(JSON.stringify(homed.view) === JSON.stringify(homed.fit), 'Home also restores fit');
      const panBefore = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.keyboard.down('Space');
      await page.mouse.down();
      await page.mouse.move(x + 65, y + 25, { steps: 4 });
      await page.mouse.up();
      await page.keyboard.up('Space');
      const spacePan = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        marquee: !!document.querySelector('[data-marquee]'),
      }));
      assert(
        spacePan.view.scale === panBefore.scale &&
          (spacePan.view.cx !== panBefore.cx || spacePan.view.cy !== panBefore.cy) &&
          !spacePan.marquee,
        'Space+drag pans rather than making a selection rectangle'
      );
      await page.evaluate(() => fitView());
      await page.keyboard.press('Home');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("construction hover is tool-filtered and snapped points stay constrained", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const refresh = async () => {
        await page.waitForTimeout(150);
        return Object.assign(
          scene,
          await page.evaluate((scene) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              at = (z) => {
                const p = toScreen(z);
                return { x: r.left + p.x, y: r.top + p.y };
              };
            return {
              c: at(HyperFig.resolve(scene.C).point),
              mid: at(
                H.lerp(HyperFig.resolve(scene.A).point, HyperFig.resolve(scene.B).point, 0.5)
              ),
            };
          }, scene)
        );
      };

      const scene = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(-0.2, 0.3)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (z) => {
            const p = toScreen(z);
            return { x: r.left + p.x, y: r.top + p.y };
          };
        return {
          A: A.id,
          B: B.id,
          C: C.id,
          g: g.id,
          c: at(fr.resolve(C.id).point),
          mid: at(H.lerp(fr.resolve(A.id).point, fr.resolve(B.id).point, 0.5)),
        };
      });
      await page.click('[data-tool="circle"]');
      await refresh();
      await page.mouse.move(scene.c.x, scene.c.y);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"][data-selection-role="hover"]`
          ),
        scene.C
      );
      assert(
        await page.evaluate((id) => hoverCandidate === id, scene.C),
        'Circle tool pre-highlights its centre point'
      );
      await page.click('[data-tool="reflect"]');
      await refresh();
      await page.mouse.click(scene.c.x, scene.c.y);
      await page.mouse.move(scene.mid.x, scene.mid.y);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"][data-selection-role="hover"]`
          ),
        scene.g
      );
      const mirror = await page.evaluate(
        ({ C, g }) => ({
          hover: hoverCandidate,
          geodesic: g,
          point: C,
          pointHighlighted: !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${C}"][data-selection-role="hover"]`
          ),
        }),
        { C: scene.C, g: scene.g }
      );
      assert(
        mirror.hover === mirror.geodesic && !mirror.pointHighlighted,
        'Reflect mirror step highlights the geodesic, not nearby points: ' + JSON.stringify(mirror)
      );
      await page.click('[data-tool="geodesic"]');
      await refresh();
      await page.mouse.move(scene.mid.x, scene.mid.y);
      await page.waitForFunction(() => document.querySelectorAll('[data-snap-marker]').length >= 2);
      const preview = await page.evaluate(
        (id) => ({
          attachments: [...snapAttachments],
          hint: document.getElementById('toolInstruction').textContent,
          markers: document.querySelectorAll('[data-snap-marker]').length,
        }),
        scene.g
      );
      assert(
        preview.attachments.includes(scene.g) && preview.hint.includes('Click the first point'),
        'snap attachment is recorded without changing the next construction step: ' +
          JSON.stringify(preview)
      );
      await page.mouse.click(scene.mid.x, scene.mid.y);
      const snapped = await page.evaluate(() => {
        const p = HyperFig.state.objects.at(-1);
        return { id: p.id, parents: p.parents, mode: p.mode, point: HyperFig.resolve(p.id).point };
      });
      assert(
        snapped.parents.length === 1 &&
          snapped.parents[0] === scene.g &&
          snapped.mode === 'onObject',
        'geodesic blank click creates a constrained point: ' + JSON.stringify(snapped)
      );
      const distance = await page.evaluate(
        (id) =>
          H.pointToGeodesic(
            HyperFig.resolve(id).point,
            HyperFig.resolve(HyperFig.state.objects.find((o) => o.type === 'geodesic').id).geo
          ).distance,
        snapped.id
      );
      close(distance, 0, 1e-8, 'new point resolves on its parent geodesic');
      await page.mouse.move(scene.mid.x, scene.mid.y + 2);
      await page.keyboard.down('Alt');
      await page.mouse.move(scene.mid.x + 2, scene.mid.y);
      await waitForInteraction(page);
      assert(
        (await page.locator('[data-snap-marker]').count()) === 0,
        'Alt temporarily suppresses the snap marker'
      );
      await page.mouse.click(scene.mid.x + 2, scene.mid.y);
      await page.keyboard.up('Alt');
      const free = await page.evaluate(() => {
        const o = objectById(HyperFig.state.objects.at(-1).parents[1]);
        return {
          parents: o.parents,
          mode: o.mode,
          exported: exportSVG().includes('data-snap-marker'),
        };
      });
      assert(
        free.parents.length === 0 && free.mode !== 'onObject' && !free.exported,
        'Alt creates a free point and no snap furniture exports: ' + JSON.stringify(free)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("measurement picks reset on tool, mode and scene changes", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const setup = await page.evaluate(() => {
        setTool('measure');
        $('measureMode').value = 'angle';
        $('measureMode').dispatchEvent(new Event('change', { bubbles: true }));
        const fr = HyperFig,
          a = fr.constructPoint(H.C()),
          b = fr.constructPoint(H.C(0.4, 0)),
          c = fr.constructPoint(H.C(0, 0.4)),
          polygon = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
        keepPolygonForNextAngle(polygon.id);
        steps = ['removed'];
        pendingSegment = 'removed';
        fr.state.objects = [];
        const nextA = fr.constructPoint(H.C()),
          nextB = fr.constructPoint(H.C(0.4, 0)),
          nextC = fr.constructPoint(H.C(0, 0.4));
        fr.newObject('geodesic', { parents: [nextA.id, nextB.id] });
        fr.newObject('geodesic', { parents: [nextA.id, nextC.id] });
        fitView();
        fr.render();
        const p = toScreen(nextA.point ? nextA.point : resolve(nextA.id).point),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { id: nextA.id, x: r.left + p.x, y: r.top + p.y };
      });
      await settleView(page);
      await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        measureClick({ clientX: r.left + p.x, clientY: r.top + p.y });
      }, setup.id);
      await page.waitForFunction(
        (id) => steps.length === 1 && steps[0] === id && measureAnglePolygonId === null,
        setup.id
      );
      assert(
        await page.evaluate(() => pendingSegment === null),
        'a deleted pending segment is discarded with the other stale picks'
      );
      for (const action of ['tool', 'mode', 'scene']) {
        await page.evaluate((action) => {
          steps = ['stale'];
          pendingSegment = 'stale';
          measureAnglePolygonId = 'stale';
          if (action === 'tool') setTool('measure');
          if (action === 'mode') {
            $('measureMode').value = 'area';
            $('measureMode').dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (action === 'scene') HyperFigApp.loadScene(saveText());
        }, action);
        assert(
          await page.evaluate(
            () => steps.length === 0 && pendingSegment === null && measureAnglePolygonId === null
          ),
          `${action} change clears all pending measurement state`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
