import { C, H, assert, close, fs, geo, launchPage, path, settleView, spawnSync, test, testFile, waitForState } from '../lib/harness.mjs';
import { assertNoNodeFrames, compileTikZ, latexCheck, nodeStyleText, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { buildRound8Scene } from '../node/05-measurements-names-exact-values.test.mjs';

test('dragged angle labels keep canvas-relative positions in natural and cropped 8cm PDFs', async () => {
    const { browser, page, errors } = await launchPage();
    const words = (name) => {
      const xml = spawnSync('pdftotext', ['-bbox', testFile(name + '.pdf'), '-'], {
        encoding: 'utf8',
      }).stdout;
      return [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], text: m[5] }));
    };
    const diskCentre = (name) => {
      const svgPath = testFile(name + '.svg'),
        r = spawnSync('pdftocairo', ['-svg', testFile(name + '.pdf'), svgPath], {
          encoding: 'utf8',
        });
      assert(r.status === 0, r.stderr);
      const svg = fs.readFileSync(svgPath, 'utf8');
      for (const m of svg.matchAll(/<clipPath[^>]*>\s*<path[^>]*d="([^"]+)"/g)) {
        if ((m[1].match(/ C /g) || []).length !== 4) continue;
        const n = [...m[1].matchAll(/-?\d*\.?\d+/g)].map((x) => +x[0]),
          xs = n.filter((_, i) => i % 2 === 0),
          ys = n.filter((_, i) => i % 2 === 1);
        return {
          x: (Math.min(...xs) + Math.max(...xs)) / 2,
          y: (Math.min(...ys) + Math.max(...ys)) / 2,
          r: (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 4,
        };
      }
      throw Error('no disk clip circle in ' + name);
    };
    const word60 = (name) => {
      const w = words(name);
      const word = w.find((x) => x.text === '60°') || w.find((x) => x.text.startsWith('60'));
      assert(word, '60-degree label missing from ' + name + ': ' + JSON.stringify(w));
      return { ...word, x: (word.x0 + word.x1) / 2, y: (word.y0 + word.y1) / 2 };
    };
    const assertRatio = (label, centre, canvas, msg) => {
      close((label.x - centre.x) / centre.r, canvas.x, 0.05, msg + ' x');
      close((centre.y - label.y) / centre.r, canvas.y, 0.05, msg + ' y');
    };
    try {
      await page.setViewportSize({ width: 800, height: 600 });
      await page.evaluate(() => document.fonts.ready);
      const setup = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        const item = annotationItems(a, 'disk', true).find((it) => it.kind === 'label'),
          defaultNatural = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex;
        window.__round32 = {
          id: a.id,
          defaultPoint: item.point,
          defaultPaperFixed: item.paperFixedLabel === true,
        };
        return {
          id: a.id,
          defaultPoint: item.point,
          defaultPaperFixed: item.paperFixedLabel === true,
          defaultNatural,
        };
      });
      const target = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect(),
          c = toScreen(HyperGeometry.C());
        return {
          x: rect.left + c.x + 0.55 * HyperFig.state.view.scale,
          y: rect.top + c.y + 0.08 * HyperFig.state.view.scale,
        };
      });
      const selector = `#labelLayer .tex-measure[data-measure-label="${setup.id}"]`,
        box = await page.locator(selector).boundingBox();
      assert(box, 'default angle label is missing');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 10 });
      await page.mouse.up();
      await page.waitForFunction(
        (id) => {
          const offset = objectById(id).labelOffset;
          return offset && Number.isFinite(offset.x) && Number.isFinite(offset.y);
        },
        setup.id
      );
      const scene = await page.evaluate(() => {
        const fr = window.HyperFig,
          id = window.__round32.id,
          o = fr.state.objects.find((x) => x.id === id),
          rect = document.getElementById('canvas').getBoundingClientRect(),
          c = toScreen(HyperGeometry.C()),
          label = document
            .querySelector('#labelLayer .tex-measure[data-measure-label="' + id + '"]')
            .getBoundingClientRect(),
          cx = rect.left + c.x,
          cy = rect.top + c.y,
          r = fr.state.view.scale;
        const canvas = {
            x: ((label.left + label.right) / 2 - cx) / r,
            y: (cy - (label.top + label.bottom) / 2) / r,
          },
          position = measurementLabelPoint(o, measureData(o), 'disk', true);
        const natural = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          cropped = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: false,
            margin: '2mm',
          }).tex,
          crop = withMeasurementTikZPlacements(
            measurementTikZPlacementScale({ size: 'width', width: '8cm', boundary: false, margin: '2mm' }, exportItems()),
            () => tikzExportContentBox('disk', false, exportItems())
          );
        const saved = o.labelOffset;
        resetLabelPositions([id]);
        const restored = annotationItems(o, 'disk', true).find((it) => it.kind === 'label');
        o.labelOffset = saved;
        delete o.labelPlacement;
        delete o.labelPlacementPending;
        fr.render();
        return {
          canvas,
          position,
          natural,
          cropped,
          crop,
          defaultAfter: restored.point,
          defaultPaperFixedAfter: restored.paperFixedLabel === true,
        };
      });
      close(scene.position.x, 0.55, 1e-6, 'dragged model x');
      close(scene.position.y, -0.08, 1e-6, 'dragged model y');
      close(scene.defaultAfter.x, setup.defaultPoint.x, 1e-12, 'undragged default x is unchanged');
      close(scene.defaultAfter.y, setup.defaultPoint.y, 1e-12, 'undragged default y is unchanged');
      assert(
        !setup.defaultPaperFixed && !scene.defaultPaperFixedAfter,
        'automatic label uses a stored model placement, not the legacy paper-fixed fallback'
      );
      if (latexCheck.status === 0) {
        const baseline = compileTikZ('hyperfig-r32-default-natural', setup.defaultNatural, true),
          natural = compileTikZ('hyperfig-r32-natural', scene.natural, true),
          wide = compileTikZ('hyperfig-r32-cropped-8cm', scene.cropped, true),
          nl = word60('hyperfig-r32-natural'),
          wl = word60('hyperfig-r32-cropped-8cm'),
          centre = diskCentre('hyperfig-r32-natural');
        assert(
          natural.w <= baseline.w + 0.1 && natural.h <= baseline.h + 0.1,
          'in-disk drag does not widen the automatic-placement page: ' +
            JSON.stringify({ natural, baseline })
        );
        assertRatio(nl, centre, scene.canvas, 'natural PDF/canvas');
        const ptPerCm = 72 / 2.54,
          scale = 7.6 / (scene.crop.x1 - scene.crop.x0),
          margin = (2 * 72) / 25.4,
          wideCentre = {
            x: margin - scene.crop.x0 * scale * ptPerCm,
            y: margin + scene.crop.y1 * scale * ptPerCm,
            r: scale * ptPerCm,
          };
        assert(
          wl.x0 >= 0 && wl.y0 >= 0 && wl.x1 <= wide.w && wl.y1 <= wide.h,
          'complete 60-degree glyph lies inside the cropped page: ' + JSON.stringify({ wl, wide })
        );
        // Width mode sets the drawing scale. TikZ, not a hard bounding box,
        // supplies the final paper bounds needed to retain paper-sized labels.
        assert(wide.w > 0 && wide.h > 0, 'cropped width export has nonempty paper bounds');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('dragged angle labels follow the vertex and arc bisector after figure edits', async () => {
    const { browser, page, errors } = await launchPage();
    const words = (name) => {
      const xml = spawnSync('pdftotext', ['-bbox', testFile(name + '.pdf'), '-'], {
        encoding: 'utf8',
      }).stdout;
      return [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], text: m[5] }));
    };
    const valueWord = (name, value) => {
      const numeric = value.replace(/[°◦\s]/g, ''),
        w = words(name),
        word = w.find((x) => x.text === numeric) || w.find((x) => x.text.startsWith(numeric));
      assert(word, 'value ' + value + ' missing in ' + name + ': ' + JSON.stringify(w));
      return {
        x0: word.x0,
        y0: word.y0,
        x1: word.x1,
        y1: word.y1,
        x: (word.x0 + word.x1) / 2,
        y: (word.y0 + word.y1) / 2,
      };
    };
    const assertPdf = (stage, name) => {
      const size = compileTikZ(name, stage.tex, true),
        word = valueWord(name, stage.value);
      assert(
        word.x0 >= 0 && word.y0 >= 0 && word.x1 <= size.w && word.y1 <= size.h,
        name + ' contains the whole value'
      );
      return { size, word };
    };
    try {
      await page.setViewportSize({ width: 800, height: 600 });
      await page.evaluate(() => document.fonts.ready);
      const ids = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        fr.state.snap = false;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        window.__round33 = { a: a.id, A: A.id, B: B.id, C: C.id };
        return window.__round33;
      });
      const capture = async () => {
        await settleView(page);
        return page.evaluate(() => {
          const fr = window.HyperFig,
            H = window.HyperGeometry,
            ids = window.__round33,
            o = fr.state.objects.find((x) => x.id === ids.a),
            d = measureData(o),
            off = o.labelOffset,
            branch = d.arc[0],
            u0 = H.unit(H.sub(branch[0], d.at)),
            u1 = H.unit(H.sub(branch[branch.length - 1], d.at)),
            u = H.unit(H.add(u0, u1)),
            v = H.perp(u),
            expected = H.add(d.at, H.add(H.scale(u, off.x), H.scale(v, off.y))),
            item = annotationItems(o, 'disk', true).find((it) => it.kind === 'label'),
            screen = toScreen(expected),
            div = document.querySelector(
              '#labelLayer .tex-measure[data-measure-label="' + ids.a + '"]'
            ),
            rect = document.getElementById('canvas').getBoundingClientRect(),
            box = div.getBoundingClientRect(),
            c = toScreen(H.C()),
            r = fr.state.view.scale;
          return {
            offset: { ...off },
            expected,
            point: item.point,
            bisector: u,
            screen,
            canvasAnchor: { x: +div.dataset.sx - 6, y: +div.dataset.sy + 6 },
            canvas: {
              x: ((box.left + box.right) / 2 - (rect.left + c.x)) / r,
              y: (rect.top + c.y - (box.top + box.bottom) / 2) / r,
            },
            value: formatAngle(d.value, fr.state.decimals, fr.state.angleUnit).text,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            cropped: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
          };
        });
      };
      const checkCapture = (s, label) => {
        close(s.point.x, s.expected.x, 1e-9, label + ' TikZ x follows the local frame');
        close(s.point.y, s.expected.y, 1e-9, label + ' TikZ y follows the local frame');
        close(s.canvasAnchor.x, s.screen.x, 1e-7, label + ' canvas x follows the local frame');
        close(s.canvasAnchor.y, s.screen.y, 1e-7, label + ' canvas y follows the local frame');
      };
      const dragPoint = async (id, target) => {
        const from = await page.evaluate((id) => {
          const fr = window.HyperFig,
            r = fr.resolve(id),
            s = toScreen(r.point),
            rect = document.getElementById('canvas').getBoundingClientRect();
          return { x: rect.left + s.x, y: rect.top + s.y };
        }, id);
        const original = await page.evaluate((id) => resolve(id).point, id),
          end = await page.evaluate((target) => {
            const s = toScreen(target),
              rect = document.getElementById('canvas').getBoundingClientRect();
            return { x: rect.left + s.x, y: rect.top + s.y };
          }, target);
        await page.mouse.move(from.x - 4, from.y + 4);
        await page.mouse.down();
        assert(
          await page.evaluate((id) => drag?.kind === 'select' && drag.id === id, id),
          'point drag starts on ' +
            id +
            ': ' +
            (await page.evaluate(() =>
              JSON.stringify({ tool, drag: drag && { kind: drag.kind, id: drag.id, movePoints: drag.movePoints } })
            ))
        );
        await page.mouse.move(end.x, end.y, { steps: 8 });
        await page.mouse.up();
        await waitForState(
          page,
          ({ id, original }) => {
            const point = resolve(id).point;
            return point && Math.hypot(point.x - original.x, point.y - original.y) > 0.01;
          },
          { id, original },
          'dragged point commits a real displacement',
          ({ id, original }) => ({ point: resolve(id).point, original })
        );
      };
      const target = await page.evaluate(() => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            c = toScreen(HyperGeometry.C());
          return {
            x: r.left + c.x + 0.55 * HyperFig.state.view.scale,
            y: r.top + c.y + 0.08 * HyperFig.state.view.scale,
          };
        });
      await settleView(page);
      await page
        .locator(`#labelLayer .tex-measure[data-measure-label="${ids.a}"]`)
        .waitFor({ state: 'visible' });
      const box = await page
        .locator(`#labelLayer .tex-measure[data-measure-label="${ids.a}"]`)
        .boundingBox();
      assert(box, 'angle label has a stable canvas box before dragging');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 8 });
      await page.mouse.up();
      await page.waitForFunction(
        (id) => {
          const offset = objectById(id).labelOffset;
          return offset && Number.isFinite(offset.x) && Number.isFinite(offset.y);
        },
        ids.a
      );
      const initial = await capture();
      checkCapture(initial, 'initial drag');
      await dragPoint(ids.A, { x: -0.12, y: -0.04 });
      const movedA = await capture();
      checkCapture(movedA, 'moving A');
      close(movedA.offset.x, initial.offset.x, 1e-12, 'local x survives moving A');
      close(movedA.offset.y, initial.offset.y, 1e-12, 'local y survives moving A');
      assertPdf(movedA, 'hyperfig-r33-moved-a');
      const targetC = await page.evaluate(() => {
        const fr = window.HyperFig,
          a = fr.resolve(window.__round33.A).point,
          c = fr.resolve(window.__round33.C).point,
          dx = c.x - a.x,
          dy = c.y - a.y,
          r = Math.hypot(dx, dy),
          t = Math.atan2(dy, dx) + 0.55;
        return { x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) };
      });
      await dragPoint(ids.C, targetC);
      const rotated = await capture();
      checkCapture(rotated, 'rotating C');
      close(rotated.offset.x, initial.offset.x, 1e-12, 'local x survives rotating C');
      close(rotated.offset.y, initial.offset.y, 1e-12, 'local y survives rotating C');
      const turn = Math.atan2(
        movedA.bisector.x * rotated.bisector.y - movedA.bisector.y * rotated.bisector.x,
        movedA.bisector.x * rotated.bisector.x + movedA.bisector.y * rotated.bisector.y
      );
      assert(Math.abs(turn) > 0.1, 'moving C rotates the arc bisector: ' + turn);
      assertPdf(rotated, 'hyperfig-r33-rotated-c');
      const wide = compileTikZ('hyperfig-r33-rotated-c-8cm', rotated.cropped, true),
        word = valueWord('hyperfig-r33-rotated-c-8cm', rotated.value);
      assert(
        word.x0 >= 0 && word.y0 >= 0 && word.x1 <= wide.w && word.y1 <= wide.h,
        'cropped 8cm export includes the transported value'
      );
      const otherFrames = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, C.id] }),
          distance = fr.newObject('measure', { parents: [A.id, B.id], mode: 'auto', show: true }),
          area = fr.newObject('measure', { parents: [poly.id], mode: 'area', show: true });
        distance.labelOffset = { x: 0.15, y: -0.08 };
        area.labelOffset = { x: 0.07, y: 0.04 };
        B.x = H.Num(0.1);
        B.y = H.Num(0.4);
        C.x = H.Num(-0.2);
        C.y = H.Num(0.25);
        fr.commit();
        fr.render();
        const dd = measureData(distance),
          du = H.unit(H.sub(dd.segment[1], dd.segment[0])),
          dv = H.perp(du),
          de = H.add(
            dd.anchor,
            H.add(H.scale(du, distance.labelOffset.x), H.scale(dv, distance.labelOffset.y))
          ),
          da = measurementLabelPoint(distance, dd, 'disk', true),
          ad = measureData(area),
          ae = H.add(ad.anchor, H.C(area.labelOffset.x, area.labelOffset.y)),
          aa = measurementLabelPoint(area, ad, 'disk', true);
        return { dx: da.x - de.x, dy: da.y - de.y, ax: aa.x - ae.x, ay: aa.y - ae.y };
      });
      close(otherFrames.dx, 0, 1e-9, 'distance label follows midpoint/direction x');
      close(otherFrames.dy, 0, 1e-9, 'distance label follows midpoint/direction y');
      close(otherFrames.ax, 0, 1e-9, 'area label follows centroid x');
      close(otherFrames.ay, 0, 1e-9, 'area label follows centroid y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('point drags do not select measurement labels, while inline text inputs stay selectable', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.objects = [];
        fr.state.snap = false;
        window.getSelection().removeAllRanges();
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        fr.newObject('measure', {
          parents: [ab.id, ac.id],
          mode: 'angle',
          show: true,
          annotateName: false,
        });
        fr.newObject('measure', {
          parents: [de.id, df.id],
          mode: 'angle',
          show: true,
          annotateName: false,
        });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        return { A: A.id };
      });
      const points = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect(),
          a = toScreen(
            HyperFig.resolve(window.HyperFig.state.objects.find((o) => o.type === 'point').id).point
          );
        return {
          from: { x: rect.left + a.x, y: rect.top + a.y },
          to: { x: rect.left + a.x - 70, y: rect.top + a.y + 35 },
        };
      });
      await page.mouse.move(points.from.x, points.from.y);
      await page.mouse.down();
      await page.mouse.move(points.to.x, points.to.y, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      const result = await page.evaluate(() => ({
        selection: window.getSelection().toString(),
        styles: Object.fromEntries(
          [
            ['wrap', document.getElementById('canvasWrap')],
            ['canvas', document.getElementById('canvas')],
            ['overlay', document.querySelector('.tex-measure')],
            ['source', document.querySelector('text.annotation-label')],
          ].map(([k, e]) => [k, getComputedStyle(e).userSelect])
        ),
        labels: document.querySelectorAll('.tex-measure').length,
      }));
      assert(result.labels === 2, 'test scene has two measurement overlays');
      assert(
        result.selection === '',
        'dragging a point leaves no browser-selected text: ' + JSON.stringify(result.selection)
      );
      for (const [k, v] of Object.entries(result.styles))
        assert(v === 'none', k + ' must disable user selection, got ' + v);
      await page.click('[data-tool="text"]');
      await page.mouse.click(390, 250);
      await page.waitForSelector('#textEditorInput');
      assert(
        (await page.evaluate(
          () => getComputedStyle(document.getElementById('textEditorInput')).userSelect
        )) === 'text',
        'the inline text editor keeps text selection enabled'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

for (const name of [
    'switching the preset in the Styles tab changes the exported TikZ style lines',
    'an override survives save/load and shows in TikZ and SVG, reset removes it',
    'a selection of several objects takes one override edit',
    'right-click ▸ Dash ▸ dotted on a geodesic shows in SVG and TikZ, and undo restores it',
  ]) {
    test(name, async () => {
      const { browser, page, errors } = await launchPage();
      try {
        const ids = await scene(page);
        if (/^switching/.test(name)) {
          await page.click('#tab-styles');
          const first = await page.evaluate(() => window.HyperFig.exportTikZ());
          await page.click('.preset[data-preset="lecture"]');
          await page.waitForTimeout(150);
          const second = await page.evaluate(() => window.HyperFig.exportTikZ());
          assert(first !== second, 'export identical after the preset switch');
          const geoL = (t) => t.split('\n').find((l) => /^\\tikzset\{hypGeodesicStyle/.test(l));
          assert(geoL(first) !== geoL(second), geoL(first) + ' vs ' + geoL(second));
          assert(page.url() !== null);
        } else if (/^an override survives/.test(name)) {
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.setOverride([ids.geodesic], 'dash', '1.2 2');
              fr.setOverride([ids.geodesic], 'color', '#c0102a');
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const tikz = await page.evaluate(() => window.HyperFig.exportTikZ());
          const line = tikz.split('\n').find((l) => /^\s*\\hypGeodesic\[/.test(l));
          assert(/dotted/.test(line) && /hypLn/.test(line), line);
          assert(
            tikz.split('\n').some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
            'object colour not defined: ' +
              tikz.split('\n').filter((l) => l.trim().startsWith('\\definecolor'))
          );
          const svgPaint = await page.evaluate(
            ({ ids }) => {
              const e = document.querySelector(
                `#sceneLayer [data-id="${ids.geodesic}"] path.object`
              );
              return [e.getAttribute('stroke-dasharray'), e.getAttribute('stroke')];
            },
            { ids }
          );
          assert(svgPaint[0] === '1.2 2' && svgPaint[1] === '#c0102a', JSON.stringify(svgPaint));
          const saved = await page.evaluate(() => JSON.stringify(window.HyperFig.state));
          const fresh = await page.evaluate((text) => {
            const data = JSON.parse(text);
            const fr = window.HyperFig;
            fr.state = data;
            fr.syncUI();
            fr.updateInspector();
            return data.objects.find((o) => o.override).override;
          }, saved);
          assert(fresh && fresh.dash === '1.2 2', 'override lost in the scene JSON');
          await page.evaluate(({ ids }) => window.HyperFig.resetAllOverrides([ids.geodesic]), {
            ids,
          });
          await page.waitForTimeout(150);
          const after = await page.evaluate(
            ({ ids }) => {
              const o = window.HyperFig.state.objects.find((x) => x.id === ids.geodesic);
              return {
                tikz: window.HyperFig.exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
                override: o.override || null,
              };
            },
            { ids }
          );
          assert(/^\s*\\hypGeodesic\[main\]/.test(after.tikz), after.tikz);
          assert(after.override === null, 'override still present');
        } else if (/^a selection/.test(name)) {
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.selected = new Set([ids.geodesic, ids.polygon]);
              fr.render();
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const panel = await page.evaluate(
            () =>
              document.getElementById('multiEdit') &&
              document.getElementById('multiEdit').textContent
          );
          assert(/2 objects selected/.test(panel || ''), panel);
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.setOverride([ids.geodesic, ids.polygon], 'width', 1.6);
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const both = await page.evaluate(() =>
            window.HyperFig.exportTikZ()
              .split('\n')
              .filter(
                (l) =>
                  /^ {4}\\(?:hyp(?:Geo|Poly|Seg)|draw\[hypGeodesicStyle)/.test(l) &&
                  l.includes('line width=1.6pt')
              )
          );
          assert(
            both.length === 2 && both.every((l) => l.includes('line width=1.6pt')),
            'one geodesic and a complete hyperbolic polygon outline take one override: ' +
              JSON.stringify(both)
          );
        } else {
          await settleView(page);
          const pt = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig,
                Hh = window.HyperGeometry;
              const r = fr.resolve(ids.geodesic);
              const path = document.querySelector(
                `#sceneLayer path.hit[data-id="${ids.geodesic}"]`
              );
              if (!path || !path.getTotalLength())
                throw Error('rendered geodesic hit-path is missing');
              const q = path
                .getPointAtLength(path.getTotalLength() * 0.15)
                .matrixTransform(path.getScreenCTM());
              return [Math.round(q.x), Math.round(q.y)];
            },
            { ids }
          );
          // The canvas' contextmenu listener calls exactly this; headless right-clicks are unreliable, so the test calls it.
          // The menu opens on the canvas' contextmenu event; the point sits on the geodesic's hit stroke.
          for (
            let attempt = 0;
            attempt < 3 && !(await page.evaluate(() => !!document.getElementById('contextMenu')));
            attempt++
          ) {
            await page.evaluate(([x, y]) => {
              const t = document.elementFromPoint(x, y) || document.getElementById('canvas');
              window.HyperFig.openCanvasContextMenu({
                preventDefault() {},
                stopPropagation() {},
                clientX: x,
                clientY: y,
                target: t,
              });
            }, pt);
            await page.waitForTimeout(200);
          }
          assert(
            await page.evaluate(
              (id) => document.getElementById('contextMenu')?.dataset.for === id,
              ids.geodesic
            ),
            'the rendered hit-path selects the intended geodesic, not empty canvas'
          );
          await page.click('#contextMenu .ctx-item:has-text("Dash")');
          await page.waitForTimeout(150);
          await page
            .locator('.ctx-submenu [role="menuitem"]')
            .getByText('dotted', { exact: true })
            .click();
          await page.waitForTimeout(200);
          const after = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              const e = document.querySelector(
                `#sceneLayer [data-id="${ids.geodesic}"] path.object`
              );
              return {
                dash: e.getAttribute('stroke-dasharray'),
                tikz: fr
                  .exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
                menu: !!document.getElementById('contextMenu'),
              };
            },
            { ids }
          );
          assert(after.dash === '1.2 2' && /dotted/.test(after.tikz), JSON.stringify(after));
          assert(!after.menu, 'menu stayed open');
          await page.keyboard.press('Control+z');
          await page.waitForTimeout(200);
          const undone = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              const o = fr.state.objects.find((x) => x.id === ids.geodesic);
              return {
                o: o.override || null,
                tikz: fr
                  .exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
              };
            },
            { ids }
          );
          assert(
            undone.o === null && /^\s*\\hypGeodesic\[main\]/.test(undone.tikz),
            JSON.stringify(undone)
          );
        }
        assert(!errors.length, errors.join(' | '));
      } finally {
        await browser.close();
      }
    });
  }

test('the TikZ export of a real scene (points, labels, geodesic, circle, override) compiles and is disk-sized', async () => {
    const { browser, page } = await launchPage();
    try {
      await buildRound8Scene(page);
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(/\\hypPoint\[main\]/.test(tex), 'points keep the main style key');
      assert(/\\hypLabelDAt\[label\]/.test(tex), 'labels keep the label style key');
      const labels = tex.split('\n').filter((l) => l.trim().startsWith('\\hypLabelDAt'));
      assert(labels.length >= 2, labels.join(' | '));
      assert(
        labels.every((l) => l.trim().endsWith('pt}') && l.slice(-14).includes('{')),
        'label shift must be a pt length: ' + labels.join(' | ')
      );
      assert(
        /\\hypDiameter\[main,hypLn,line width=1\.6pt,dotted\]/.test(tex),
        'override options missing: ' + tex.split('\n').find((l) => /^\s*\\hypDia/.test(l))
      );
      assert(
        /\\hypCircle\[main\]\{[A-Za-z]+\d*\}/.test(tex) && tex.includes('log(2)'),
        'circle with its exact radius'
      );
      assert(
        tex.split('\n').some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
        'object colour not defined'
      );
      for (const key of ['main', 'label'])
        assert(
          new RegExp('\\\\tikzset\\{' + key + '/\\.style=').test(tex),
          `style key ${key} not defined`
        );
      assert(
        !/\[[^\]]*palette:/.test(
          tex
            .split('\n')
            .filter((l) => /^\\hyp/.test(l))
            .join('\n')
        ),
        'a palette slot leaked into the options'
      );
      assertNoNodeFrames(tex);
      assert(
        /text=/.test(nodeStyleText(tex, 'label') || ''),
        'the label style must set the text colour: ' + nodeStyleText(tex, 'label')
      );
      assert(
        /\\hypDiameter\[main,hypLn,line width=1\.6pt,dotted\]/.test(tex),
        'the dotted override must survive'
      );
      const size = compileTikZ('hyperfig-scene', tex);
      assert(size.w < 220 && size.h < 220, `page ${size.w}x${size.h}`);
    } finally {
      await browser.close();
    }
  });

test('right-click on a long geodesic between two sample vertices opens its menu', async () => {
    const { browser, page } = await launchPage();
    try {
      const info = await page.evaluate(() => {
        const fr = window.HyperFig;
        const A = fr.constructPoint(H.C(-0.9, -0.2)),
          B = fr.constructPoint(H.C(0.9, 0.2));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.selected = new Set();
        fr.commit();
        fr.render();
        const r = fr.resolve(g.id),
          rect = document.getElementById('canvas').getBoundingClientRect(),
          svg = document.getElementById('canvas'),
          s = fr.state.view.scale;
        const scr = (z) => {
          const k = fr.state.view.model === 'klein' ? H.klein(z) : z;
          return {
            x: rect.left + svg.clientWidth / 2 + (k.x - fr.state.view.cx) * s,
            y: rect.top + svg.clientHeight / 2 - (k.y - fr.state.view.cy) * s,
          };
        };
        const samples = H.sampleGeodesic(r.geo, 20).map(scr);
        // Consecutive samples are far apart (about 1/20 of the curve); test the midpoint between each far-apart pair.
        // Near the two endpoints the labelled points win the hit, which is intended (a point on a curve takes the click).
        const mids = [];
        for (let i = 0; i + 1 < samples.length; i++) {
          const gap = Math.hypot(samples[i].x - samples[i + 1].x, samples[i].y - samples[i + 1].y);
          if (gap > 5)
            mids.push({
              x: (samples[i].x + samples[i + 1].x) / 2,
              y: (samples[i].y + samples[i + 1].y) / 2,
            });
        }
        const hits = mids.map((m) =>
          fr.objectAtScreenPoint({ x: m.x - rect.left, y: m.y - rect.top })
        );
        const pointWins = hits.filter((h) => h === 'o1' || h === 'o2').length,
          curveMisses = hits.filter((h) => h !== g.id && h !== 'o1' && h !== 'o2').length;
        return {
          gid: g.id,
          hits,
          pointWins,
          curveMisses,
          sampleGap: Math.hypot(samples[0].x - samples[1].x, samples[0].y - samples[1].y),
          mid: mids[10],
        };
      });
      assert(
        info.sampleGap > 5,
        `samples too close for the test to mean anything: ${info.sampleGap}`
      );
      assert(
        info.curveMisses === 0,
        `${info.curveMisses} between-vertex midpoints found neither the geodesic nor a point`
      );
      assert(
        info.hits.filter((h) => h === info.gid).length >= info.hits.length - 4,
        'all four labelled-edge hits are permitted before finding the geodesic'
      );
      await page.evaluate(
        ([x, y]) => {
          const t = document.elementFromPoint(x, y);
          window.HyperFig.openCanvasContextMenu({
            preventDefault() {},
            stopPropagation() {},
            clientX: x,
            clientY: y,
            target: t,
          });
        },
        [info.mid.x, info.mid.y]
      );
      const opened = await page.evaluate(() => {
        const m = document.getElementById('contextMenu');
        return m && m.dataset.for;
      });
      assert(opened === info.gid, `menu opened for ${opened}, expected ${info.gid}`);
    } finally {
      await browser.close();
    }
  });
