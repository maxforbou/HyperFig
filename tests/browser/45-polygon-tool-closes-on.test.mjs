import { settleView } from '../lib/harness.mjs';
import { C, H, P, assert, close, launchPage, path, root, test, waitForInteraction } from '../lib/harness.mjs';
import { M, compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('polygon tool: closes on the first vertex, double-click, Enter; Escape cancels; rubber band while drawing', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const sq = [
        [300, 250],
        [420, 250],
        [430, 360],
        [290, 350],
      ];
      const fresh = async () => {
        await page.evaluate(() => {
          window.HyperFig.state = window.HyperFig.state ? window.HyperFig.state : null;
        });
      };
      // (a) click the first vertex again (a few px off, inside the snap tolerance)
      await page.click('[data-tool="polygon"]');
      for (const [x, y] of sq) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.mouse.move(360, 300);
      await waitForInteraction(page);
      const band = await page.evaluate(() => ({
        rubber: !!document.querySelector('[data-preview="poly-rubber"]'),
        close: !!document.querySelector('[data-preview="poly-close"]'),
        first: !!document.querySelector('[data-preview="poly-first"]'),
      }));
      assert(
        band.rubber && band.close && band.first,
        'rubber band and closing edge: ' + JSON.stringify(band)
      );
      const n0 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      const closing = await page.evaluate(() => {
        const a = resolve(steps[0]).point,
          s = toScreen(a),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.x + s.x + 4, y: r.y + s.y - 3 };
      });
      await page.mouse.click(closing.x, closing.y);
      await page.waitForTimeout(150);
      const n1 = await page.evaluate(() => ({
        polys: window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length,
        points: window.HyperFig.state.objects.filter((o) => o.type === 'point').length,
        msg: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        n1.polys === n0 + 1,
        'clicking the first vertex must close the polygon: ' + JSON.stringify(n1)
      );
      assert(n1.points === 4, 'no extra vertex may be added: ' + JSON.stringify(n1));
      assert(
        !(await page.evaluate(() => document.querySelectorAll('[data-preview]').length)),
        'the band goes when the polygon closes'
      );
      // (b) double-click on the last vertex
      await page.click('[data-tool="polygon"]');
      const before2 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [320, 240],
        [440, 240],
        [400, 350],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.mouse.dblclick(400, 350);
      await page.waitForTimeout(150);
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
        )) ===
          before2 + 1,
        'double-click must finish the polygon'
      );
      // (c) Enter finishes
      await page.click('[data-tool="polygon"]');
      const before3 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [330, 260],
        [450, 260],
        [410, 370],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
        )) ===
          before3 + 1,
        'Enter must finish the polygon'
      );
      // (d) Escape cancels: no polygon, no preview left
      await page.click('[data-tool="polygon"]');
      const before4 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [340, 270],
        [460, 270],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const esc = await page.evaluate(() => ({
        polys: window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length,
        previews: document.querySelectorAll('[data-preview]').length,
      }));
      assert(
        esc.polys === before4 && esc.previews === 0,
        'Escape must cancel cleanly: ' + JSON.stringify(esc)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('measure tool, automatic: two points give their distance, a segment its length, a polygon its area, two geodesics angle or distance', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const build = async (src) => {
        await page.evaluate(src);
        await page.evaluate(() => window.HyperFig.render());
      };
      const texts = () =>
        page.evaluate(() =>
          window.HyperFig.state.objects
            .filter((o) => o.type === 'measure')
            .map((o) => {
              o.show = true;
              return o.id;
            })
            .map((id) => {
              const r = window.HyperFig.resolve(id);
              return (r && r.text) || '';
            })
        );
      const showAll = () =>
        page.evaluate(() => {
          for (const o of window.HyperFig.state.objects) if (o.type === 'measure') o.show = true;
          window.HyperFig.render();
        });
      const objects = () => page.evaluate(() => window.HyperFig.state.objects.map((o) => o.type));
      const pnt = async (type, index) => ({ pointType: type, index });
      const onPath = async (type, index, f) => ({ curveType: type, index, f });
      const measure = async (clicks) => {
        await page.click('[data-tool="measure"]');
        await waitForInteraction(page);
        for (const q of clicks) {
          const at = q.polygonInterior
            ? await page.evaluate(() => {
                const p = HyperFig.state.objects.find((o) => o.type === 'polygon'),
                  r = HyperFig.resolve(p.id),
                  cen = centroid(r.points),
                  s = toScreen(cen),
                  vb = document.getElementById('canvas').getBoundingClientRect();
                return { x: vb.left + s.x, y: vb.top + s.y };
              })
            : q.pointType
              ? await page.evaluate((q) => {
                  const fr = window.HyperFig,
                    o = fr.state.objects.filter((x) => x.type === q.pointType)[q.index],
                    r = fr.resolve(o.id),
                    s = toScreen(r.point),
                    vb = document.getElementById('canvas').getBoundingClientRect();
                  return { x: vb.left + s.x, y: vb.top + s.y };
                }, q)
              : q.curveType
                ? await page.evaluate((q) => {
                    const fr = window.HyperFig,
                      o = fr.state.objects.filter((x) => x.type === q.curveType)[q.index],
                      e = [...document.querySelectorAll('#sceneLayer path.hit')].filter(
                        (el) => el.dataset.id === o.id
                      )[0],
                      L = e.getTotalLength(),
                      s = e.getPointAtLength(L * q.f),
                      vb = document.getElementById('canvas').getBoundingClientRect();
                    return { x: vb.left + s.x, y: vb.top + s.y };
                  }, q)
                : q;
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(110);
        }
        await waitForInteraction(page);
      };
      // two points
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.constructPoint(H.C(-0.3, 0.2));
        fr.constructPoint(H.C(0.35, -0.1));
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      let t = await texts();
      assert(
        t.some(
          (x) => x.startsWith('d(A,B) = ') && Number.isFinite(Number(x.replace(/^d\(A,B\) = /, '')))
        ),
        'two points must give a distance, as d(A,B) = <number>: ' + JSON.stringify(t)
      );
      assert(!t.some((x) => /unsupported/.test(x)), 'no unsupported text');
      // Two points ON a geodesic (the reported bug): clicking A then B, where both lie on one geodesic, measures their
      // distance — a point within the pick tolerance beats the curve it lies on.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.4, 0.1)),
          B = fr.constructPoint(H.C(0.3, -0.15));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      t = await texts();
      assert(
        t.length === 1 && /^d\(A,B\) = [\d.]+$/.test(t[0]),
        'A and B on a geodesic must give their distance: ' + JSON.stringify(t)
      );
      // Two vertices of one polygon give their distance; one click inside the polygon measures it once.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const P = [
          fr.constructPoint(H.C(-0.45, 0.2)),
          fr.constructPoint(H.C(0.35, 0.25)),
          fr.constructPoint(H.C(0.1, -0.35)),
        ];
        fr.newObject('polygon', { parents: P.map((q) => q.id) });
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      t = await texts();
      assert(
        t.length === 1 && /^d\(A,B\) = [\d.]+$/.test(t[0]),
        'two polygon vertices must give their distance, not the polygon: ' + JSON.stringify(t)
      );
      const inside = await page.evaluate(() => {
        const r = document.querySelector('#sceneLayer .poly-fill').getBoundingClientRect();
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 };
      });
      await measure([inside]);
      await showAll();
      t = await texts();
      assert(
        t.length === 2 &&
          t.some((x) => /^area = /.test(x) && x.includes(' (perimeter ') && x.includes('∠sum ')),
        'one click inside the polygon measures it once: ' + JSON.stringify(t)
      );
      await measure([inside]);
      let n = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'measure').length
      );
      assert(n === 2, 'picking the same polygon again must not duplicate its measurement: ' + n);
      // a pick that cannot be measured: an empty spot -> status only, no object
      const nObj = await page.evaluate(() => window.HyperFig.state.objects.length);
      await page.mouse.click(60, 60);
      await page.waitForTimeout(120);
      assert(
        (await page.evaluate(() => window.HyperFig.state.objects.length)) === nObj,
        'an unmeasurable pick must not create an object'
      );
      // one segment -> its length (two clicks on the same segment: the automatic mode's own reading)
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const M = H.C(-0.35, 0.05),
          N = H.C(0.4, -0.1);
        const A = fr.constructPoint(H.lerp(M, H.unit(M), 0.25)),
          B = fr.constructPoint(H.lerp(N, H.unit(N), 0.25));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
      });
      const g = await onPath('geodesic', 0, 0.5);
      await measure([g, g]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.startsWith('s(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'a segment must give its length: ' + t.join(' | ')
      );
      // a polygon -> area, perimeter and angles
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.35, 0.25)),
          B = fr.constructPoint(H.C(0.35, 0.25)),
          C2 = fr.constructPoint(H.C(0.2, -0.35)),
          D = fr.constructPoint(H.C(-0.25, -0.3));
        fr.newObject('polygon', { parents: [A.id, B.id, C2.id, D.id] });
        fr.commit();
      });
      const edge = { polygonInterior: true };
      await measure([edge]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.includes('area = ') && x.includes('perimeter ') && x.includes('∠sum ')),
        'a polygon must give area/perimeter/angles: ' + t.join(' | ')
      );
      // two disjoint geodesics -> distance; two crossing -> angle
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.5, 0.45)),
          B = fr.constructPoint(H.C(0.5, 0.35)),
          C2 = fr.constructPoint(H.C(-0.5, -0.4)),
          D = fr.constructPoint(H.C(0.5, -0.45));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('geodesic', { parents: [C2.id, D.id] });
        fr.commit();
      });
      await measure([await onPath('geodesic', 0, 0.3), await onPath('geodesic', 1, 0.7)]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.startsWith('d(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'disjoint geodesics must give their distance: ' + t.join(' | ')
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await settleView(page);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.5, 0.4)),
          B = fr.constructPoint(H.C(0.5, -0.4)),
          C2 = fr.constructPoint(H.C(-0.5, -0.4)),
          D = fr.constructPoint(H.C(0.5, 0.4));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('geodesic', { parents: [C2.id, D.id] });
        fr.commit();
      });
      await measure([await onPath('geodesic', 0, 0.15), await onPath('geodesic', 1, 0.85)]);
      await showAll();
      t = await texts();
      const crossingDebug = await page.evaluate(() => ({
        objects: HyperFig.state.objects.map((o) => ({
          id: o.id,
          type: o.type,
          mode: o.mode,
          parents: o.parents,
        })),
        steps: [...steps],
        message: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        t.some((x) => x.startsWith('∠(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'crossing geodesics must give their angle: ' +
          t.join(' | ') +
          ' ' +
          JSON.stringify(crossingDebug)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('the Measurements tab: Enter makes a visible measurement, its switch toggles it, Delete removes it, JSON keeps the switches', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.constructPoint(H.C(-0.3, 0.2));
        fr.constructPoint(H.C(0.35, -0.1));
        fr.commit();
      });
      const pnt = async (i) =>
        page.evaluate((i) => {
          const fr = window.HyperFig,
            o = fr.state.objects.filter((x) => x.type === 'point')[i],
            r = fr.resolve(o.id),
            screen = toScreen(r.point),
            vb = document.getElementById('canvas').getBoundingClientRect();
          return { x: vb.left + screen.x, y: vb.top + screen.y };
        }, i);
      await page.click('[data-tool="measure"]');
      await waitForInteraction(page);
      const a = await pnt(0),
        b2 = await pnt(1);
      await page.mouse.click(a.x, a.y);
      await page.waitForTimeout(110);
      await page.mouse.click(b2.x, b2.y);
      await page.waitForTimeout(110);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      const made = await page.evaluate(() => ({
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        rows: document.querySelectorAll('.mrow').length,
        show:
          document.querySelector('.measure-show') &&
          document.querySelector('.measure-show').checked,
        selected: [...window.HyperFig.selected],
      }));
      assert(
        made.tab === 'measurements' && made.rows === 1,
        'the tool must add a row in the Measurements tab: ' + JSON.stringify(made)
      );
      assert(made.show === true, 'a new measurement starts on the figure by default');
      assert(made.selected.length === 1, 'and its row (object) is selected');
      // the switch removes it from the figure; turning it back on restores it
      await page.uncheck('.measure-show');
      await waitForInteraction(page);
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length === 0),
        'the switch must remove the annotation'
      );
      await page.check('.measure-show');
      await page.waitForTimeout(150);
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length > 0),
        'the switch must draw the annotation'
      );
      assert(
        /measurementLabel/.test(await page.evaluate(() => window.HyperFig.exportTikZ())),
        'and export it'
      );
      // JSON keeps the switch; a reload restores it
      const json = await page.evaluate(() => JSON.stringify(window.HyperFig.state));
      assert(/\"show\":true/.test(json), 'JSON must keep the switch');
      // Delete removes the measurement (and its annotation)
      await page.click('.measure-del');
      await page.waitForTimeout(150);
      const gone = await page.evaluate(() => ({
        n: window.HyperFig.state.objects.filter((o) => o.type === 'measure').length,
        dom: document.querySelectorAll('[data-annotation="1"]').length,
        rows: document.querySelectorAll('.mrow').length,
      }));
      assert(
        gone.n === 0 && gone.dom === 0 && gone.rows === 0,
        'Delete must remove the measurement: ' + JSON.stringify(gone)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('measurements: the panel lists live values, a shown measurement exports as an arc + label, a hidden one does not', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      // A scene whose values are exact (d = log 2, an angle of π/2), spread over the canvas: the default view fits the
      // drawing into the shorter side, so points at tanh(log 2 / 2) ≈ 0.33 of the radius would sit on the frame's edge.
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const r = Math.tanh(Math.log(2) / 2);
        const A = fr.constructPoint(H.C(0, 0));
        const B = fr.constructPoint(H.C(r, 0));
        const C2 = fr.constructPoint(H.C(0, -r));
        const D = fr.constructPoint(H.C(-r, 0));
        const g1 = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          g2 = fr.newObject('geodesic', { parents: [A.id, C2.id] }),
          g3 = fr.newObject('geodesic', { parents: [D.id, A.id] });
        const poly = fr.newObject('polygon', { parents: [A.id, B.id, C2.id] });
        window.__ids = { A: A.id, B: B.id, g1: g1.id, g2: g2.id, g3: g3.id, poly: poly.id };
        fr.commit();
        fr.render();
      });
      const md = async (src) => page.evaluate(src);
      // measurements made directly (the tool is covered in the round-14 test): distance A-B, angle g1/g2, area
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const id = window.__ids;
        for (const [k, parents] of [
          ['dist', [id.A, id.B]],
          ['angle', [id.g3, id.g2]],
          ['area', [id.poly]],
        ]) {
          const m = fr.newObject('measure', {
            parents,
            mode: k === 'area' ? 'area' : 'auto',
            rightAngleMark: k === 'angle' ? 'arc' : undefined,
            show: false,
            annotateName: true,
            style: 'measurement',
          });
          fr.commit();
          fr.render();
        }
      });
      await page.click('[data-tab="measurements"]');
      await page.waitForTimeout(150);
      // the rows are typeset (KaTeX): their source is in textContent, their look is in the DOM
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('.mrow')].map((r) => ({
          text: r.querySelector('.mrow-main').textContent,
          src: r.querySelector('.mval').textContent,
        }))
      );
      assert(
        rows.some((r) => r.text.startsWith('d(A,B) = log 2')),
        'the distance must read log 2 exactly: ' + JSON.stringify(rows)
      );
      assert(
        rows.some((r) => r.text.startsWith('∠(') && r.src.includes('π/2')),
        'the angle must read π/2 exactly: ' + JSON.stringify(rows)
      );
      assert(
        await page.evaluate(() => document.querySelectorAll('.mrow .mval .katex').length === 0),
        'panel values stay plain text (only annotations and TikZ use LaTeX)'
      );
      assert(
        rows.some((r) => r.text.startsWith('area(')),
        'an area row: ' + JSON.stringify(rows)
      );
      // hidden by default: nothing exported, nothing drawn
      const hidden = await page.evaluate(() => ({
        tikz: exportItems().filter((it) => it.annotation).length,
        dom: document.querySelectorAll('[data-annotation="1"]').length,
      }));
      assert(
        hidden.tikz === 0 && hidden.dom === 0,
        'a hidden measurement must not be drawn or exported: ' + JSON.stringify(hidden)
      );
      // show the angle: an arc and a label in TikZ, in the figure, and it compiles
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const m = fr.state.objects
          .filter((o) => o.type === 'measure')
          .find((o) => measureData(o).kind === 'angle');
        m.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(/plot\[smooth\] coordinates/.test(tex), 'a shown angle must export as an arc');
      assert(
        /hypLabelA?\[measurementLabel\].*\\angle/.test(tex),
        'and a label with the angle: ' +
          tex
            .split('\n')
            .filter((l) => /measurementLabel/.test(l))
            .join(' | ')
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-measurement', tex);
      assert(
        !/plot(\[smooth\])? coordinates \{\}/.test(tex),
        'no empty plot coordinates in the export: ' +
          tex
            .split('\n')
            .filter((l) => /coordinates \{\}/.test(l))
            .join(' | ')
      );
      // every shown measurement exports, each with its own label
      await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects
          .filter((o) => o.type === 'measure')
          .forEach((o) => {
            o.show = true;
          });
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      {
        const texAll = await page.evaluate(() => window.HyperFig.exportTikZ());
        const labels = texAll
          .split('\n')
          .filter((l) => /^\s*\\hypLabel/.test(l) && /\[measurementLabel\]/.test(l));
        assert(
          labels.length === 3,
          'three shown measurements, three labels: ' + labels.join(' | ')
        );
        const others = labels.filter((l) => !/\\log 2/.test(l) && !/\\angle/.test(l));
        assert(
          labels.some((l) => /log 2/.test(l)) &&
            labels.some((l) => /\\angle/.test(l)) &&
            others.length === 1 &&
            / = \d+\.\d+\$/.test(others[0]),
          'one per kind (exact distance, exact angle, decimal area): ' + labels.join(' | ')
        );
        if (latexCheck.status === 0) compileTikZ('hyperfig-measurement-all', texAll);
      }
      // the area: shown, it is a closed outline with the label inside, and it compiles
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const m = fr.state.objects
          .filter((o) => o.type === 'measure')
          .find((o) => measureData(o).kind === 'area');
        m.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      const tex2 = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(
        /\\draw\[hypPolygonStyle[^\]]*measurement[^\]]*\][\s\S]*?-- cycle;/.test(tex2),
        'a shown area must export as a closed outline: ' +
          tex2
            .split('\n')
            .filter((l) => /hypPolygonStyle/.test(l))
            .join(' | ')
      );
      assert(
        /measurementLabel[^\n]*area/.test(tex2),
        'and a label naming its area: ' +
          tex2
            .split('\n')
            .filter((l) => /hypLabelA?\[measurementLabel/.test(l))
            .join(' | ')
      );
      // the label's anchor is inside the figure (west anchor at the position), and it names the area (and its extent) in the panel
      const alabel = await page.evaluate(() => {
        const fr = window.HyperFig;
        const line =
          fr
            .exportTikZ()
            .split('\n')
            .filter((l) => /\[measurementLabel\]/.test(l))
            .filter((l) => !/\\log 2|\\angle/.test(l))[0] || '';
        const pts = fr.state.objects
          .filter((o) => o.type === 'point')
          .map((p) => fr.resolve(p.id).point);
        return { text: line, points: pts };
      });
      assert(
        /\[measurementLabel\]\{[^{}]*\}\{[^{}]*\}\{west\}/.test(alabel.text),
        'the area label is anchored west at its point: ' + alabel.text
      );
      {
        // its position is the centroid of the vertices, not one of them
        const m = /\[measurementLabel\]\{(-?[\d.]+)\}\{(-?[\d.]+)\}/.exec(alabel.text);
        assert(m, 'the area label has a position: ' + alabel.text);
        const at = C(+m[1], +m[2]),
          gap = Math.min(...alabel.points.map((p) => H.dist(at, C(p.x, p.y))));
        assert(gap > 0.02, 'the area label must not sit on a vertex: distance ' + gap);
      }
      // Plain-valued rows and LaTeX annotations are deliberately different paths now: the panel reads
      // `d(A,B) = log 2`, the annotation in the figure says `d(A,B) = \log 2`, with its name in maths.
      {
        const pair = await page.evaluate(() => ({
          rows: [...document.querySelectorAll('.mrow-main')].map((r) => r.textContent),
          labels: [...document.querySelectorAll('text.annotation-label')].map((t) => t.textContent),
        }));
        assert(pair.labels.length === 3, 'three labels on the figure: ' + JSON.stringify(pair));
        assert(
          pair.labels.some((l) => l.includes('\\operatorname{d}(A,B)') && l.includes('\\log 2')),
          'the distance annotation carries log 2 in LaTeX: ' + pair.labels.join(' | ')
        );
        assert(
          pair.labels.some((l) => l.includes('\\angle(g3,g2)') && l.includes('\\frac{\\pi}{2}')),
          'the angle annotation carries pi/2 in LaTeX: ' + pair.labels.join(' | ')
        );
        assert(
          pair.rows.some((r) => r === 'd(A,B) = log 2'),
          'and the row itself stays plain: ' + pair.rows.join(' | ')
        );
        assert(
          !/#\d/.test(pair.labels.join(' ')),
          'no placeholder names on the figure: ' + pair.labels.join(' | ')
        );
      }
      const areaRow = await page.evaluate(() =>
        [...document.querySelectorAll('.mrow-main')]
          .map((r) => r.textContent)
          .find((t) => t.startsWith('area('))
      );
      assert(
        /^area\(P1\) = [\d.]+ \(perimeter [\d.\u221e]+, \u2220sum [\d.\u221e]+\)$/.test(areaRow),
        'the area row carries its extent: ' + areaRow
      );
      assert(
        !/plot(\[smooth\])? coordinates \{\}/.test(tex2),
        'no empty plot coordinates for the area'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-measurement-area', tex2);
      // The shaded region is bounded by the geodesic sides, not by the chords between the vertices: a point between
      // one geodesic side and its chord is outside the shaded path.
      const outline = await page.evaluate(() => {
        const H = window.HyperGeometry;
        const A = H.C(0, 0),
          B = H.C(0.35, 0),
          C = H.C(0, 0.35),
          pts = [A, B, C];
        const g = H.geodesicFromPoints(B, C),
          arc = H.geodesicSegmentSamples(g, B, C, 24)[12],
          chord = H.lerp(B, C, 0.5),
          mid = H.lerp(chord, arc, 0.5);
        const out = polygonGeodesicOutline(pts, 'disk');
        return {
          between: mid,
          n: out.length,
          chordInside: pointInDrawnPolygon(mid, pts),
          arcInside: pointInDrawnPolygon(mid, out),
          arcVeryDiff: Math.hypot(chord.x - arc.x, chord.y - arc.y),
        };
      });
      assert(outline.n > 20, 'the area outline follows the geodesic sides: samples ' + outline.n);
      assert(outline.arcVeryDiff > 1e-3, 'the side is genuinely curved in these coordinates');
      assert(
        outline.chordInside && !outline.arcInside,
        'a point between the geodesic side and its chord is outside the shaded path: ' +
          JSON.stringify(outline)
      );
      const texOutline = await page.evaluate(() => {
        const H = window.HyperGeometry;
        const o = window.HyperFig.state.objects.find(
          (x) => x.type === 'measure' && measureData(x).kind === 'area' && x.show
        );
        return o
          ? annotationItems(o, 'disk', true).find((i) => i.kind === 'polygon').points.length
          : 0;
      });
      assert(
        texOutline > 20,
        'the exported area outline uses the same geodesic path: points ' + texOutline
      );
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length > 0),
        'the shown angle must be drawn on the figure'
      );
      // the panel's live values, as text
      const panelRows = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.mrow-main')].map((r) => r.textContent).join('§')
        );
      const before = await panelRows();
      assert(
        /d\(A,B\) = log 2§/.test(before) && before.split('§').length === 3,
        'three rows before the drag: ' + before
      );
      // Dragging a point with the panel open: press on empty canvas and move onto the point with the button down (in this
      // degenerate scene every vertex lies under one of the drawing paths, so that is how a drag on a crowded figure
      // starts); the panel must follow while the button is down, and lose the values again on one undo.
      await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.selected = new Set();
        for (const o of fr.state.objects) if (o.type === 'measure') o.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(120);
      // Only the angle stays on the figure: the area's fill covers the triangle (vertices included), and this is a test
      // of live values, not of polygon picking.
      await page.evaluate(() => {
        const fr = window.HyperFig;
        for (const o of fr.state.objects)
          if (o.type === 'measure' && measureData(o).kind === 'area') o.show = false;
        fr.commit();
        fr.render();
      });
      await waitForInteraction(page);
      // a shown measurement's mark takes no pointer: its own path is transparent to picking
      assert(
        await page.evaluate(() => {
          const a = document.querySelector('#sceneLayer path.annotation');
          return !!a && getComputedStyle(a).pointerEvents === 'none';
        }),
        "a shown measurement's mark must not intercept the pointer"
      );
      // The scene is degenerate (vertices on each other's edges), so pan it in steps until one point's marker is the top
      // target — then drag that one. A point is only draggable where nothing is drawn over its handle.
      const handles = () =>
        page.evaluate(() => {
          const svg = document.getElementById('canvas'),
            fr = window.HyperFig;
          return fr.state.objects
            .filter((o) => o.type === 'point')
            .map((o) => {
              const mark = [...svg.querySelectorAll('circle')].find(
                (c) => c.closest('[data-id]') && c.closest('[data-id]').dataset.id === o.id
              );
              const r = mark.getBoundingClientRect(),
                cx = r.left + r.width / 2,
                cy = r.top + r.height / 2;
              const hit = document.elementFromPoint(cx, cy);
              return {
                id: o.id,
                x: cx,
                y: cy,
                top: pickAtScreenPoint({
                  x: cx - document.getElementById('canvas').getBoundingClientRect().left,
                  y: cy - document.getElementById('canvas').getBoundingClientRect().top,
                }),
              };
            });
        });
      // Choose the central point by its id (its marker is the draggable handle); no exploratory pans, so coordinates
      // stay pinned to the figure we just built.
      const pointA = await page.evaluate(() => window.__ids.A);
      const pos = (await handles()).find((q) => q.id === pointA && q.top === q.id);
      assert(
        pos,
        'a point must be draggable somewhere on the figure: ' + JSON.stringify(await handles())
      );
      assert(/d\(A,B\) = log 2/.test(before), 'the exact value before any pan: ' + before);
      const before2 = await panelRows();
      await page.mouse.move(pos.x, pos.y);
      await page.mouse.down();
      await page.mouse.move(pos.x + 90, pos.y + 50, { steps: 8 });
      await waitForInteraction(page);
      const during = await panelRows();
      assert(
        during !== before2,
        'the panel must update while dragging, before the pointer is released: ' + during
      );
      await page.mouse.up();
      await page.waitForTimeout(250);
      assert(
        (await panelRows()) === during,
        'the released value is the dragging value: ' + (await panelRows())
      );
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(250);
      assert(
        (await panelRows()) === before2,
        'one undo restores every panel value: ' + (await panelRows())
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
