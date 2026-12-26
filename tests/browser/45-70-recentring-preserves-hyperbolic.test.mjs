import { useCoronas } from '../lib/harness.mjs';
import { waitForState } from '../lib/harness.mjs';
import { C, H, ISO, assert, close, launchPage, settleView, waitForRender, spawnSync, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("recentring preserves hyperbolic relationships, supports gestures and exports every model", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.motion = null;
        const A = fr.constructPoint(H.C(0.3, 0.1)),
          B = fr.constructPoint(H.C(0.6, 0)),
          I = fr.constructPoint(H.C(1, 0), true);
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('circle', { parents: [A.id], radius: H.Num(0.4) });
        fr.newObject('horocycle', { parents: [I.id, A.id] });
        fr.render();
        return { A: A.id, B: B.id, I: I.id };
      });
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const centred = await page.evaluate(
          ([id, model]) => {
            HyperFigApp.loadScene(saveText());
            HyperFig.state.view.model = model;
            HyperFig.state.view.motion = null;
            centreOnIds([id], false);
            const exported = HyperFig.exportItems().find((x) => x.id === id && x.kind === 'point'),
              moved = sceneMotionPoint(resolve(id).point);
            return {
              moved,
              point: exported.point,
              expected: chartPoint(H.C()),
              history: history.length,
            };
          },
          [ids.A, model]
        );
        close(centred.moved.x, 0, 1e-10, model + ' centred raw x');
        close(centred.moved.y, 0, 1e-10, model + ' centred raw y');
        close(centred.point.x, centred.expected.x, 1e-10, model + ' exported centre x');
        close(centred.point.y, centred.expected.y, 1e-10, model + ' exported centre y');
      }
      await page.evaluate((id) => {
        HyperFig.state.view.model = 'disk';
        HyperFig.state.view.motion = null;
        HyperFig.selected = new Set([id]);
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        openCanvasContextMenu({
          clientX: r.left + p.x,
          clientY: r.top + p.y,
          preventDefault() {},
          stopPropagation() {},
        });
      }, ids.A);
      await page.click('[data-ctx="centre-here"]');
      await page.waitForFunction((id) => H.abs(sceneMotionPoint(resolve(id).point)) < 1e-9, ids.A, {
        timeout: 5000,
      });
      assert(
        await page.evaluate(() => state.view.motion && !state.view.motion.reflection),
        'Centre here completes without a reflection'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          () => !state.view.motion || ISO.same(state.view.motion, ISO.identity())
        ),
        'one Undo restores the view before animated recentring'
      );
      const count = await page.evaluate(() => HyperFig.state.objects.length);
      const start = await page.evaluate(() => {
        HyperFig.state.view.motion = null;
        setTool('point');
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          z = H.C(-0.55, -0.35),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top, z, objects: HyperFig.state.objects.length };
      });
      assert(start.objects === count);
      await page.keyboard.down('Alt');
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 80, start.y - 40, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      await waitForRender(page);
      const dragError = await page.evaluate(
        ({ x, y, z }) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            q = ISO.apply(
              ISO.inverse(sceneMotion()),
              rawFromScreen({ x: x - r.left, y: y - r.top })
            );
          return {
            error: H.abs(H.sub(q, z)),
            objects: HyperFig.state.objects.length,
            reflection: sceneMotion().reflection,
          };
        },
        { x: start.x + 80, y: start.y - 40, z: start.z }
      );
      // Validate the on-screen promise, not round-off from repeated matrix
      // inversion through a nonlinear chart (about 0.00004 px in this example).
      assert(
        dragError.error <= 0.001 / (await page.evaluate(() => state.view.scale)),
        'Alt+drag preserves the cursor position to one thousandth of a screen pixel: ' +
          JSON.stringify(dragError)
      );
      assert(
        dragError.objects === count && !dragError.reflection,
        'Alt+drag translates without constructing or reflecting'
      );
      const turn = await page.evaluate(() => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.render();
        const a = H.C(-0.55, -0.35),
          b = H.rot(a, Math.PI / 2),
          r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(a),
          q = toScreen(b);
        return { a, b, ax: p.x + r.left, ay: p.y + r.top, bx: q.x + r.left, by: q.y + r.top };
      });
      await page.keyboard.down('Alt');
      await page.keyboard.down('Shift');
      await page.mouse.move(turn.ax, turn.ay);
      await page.mouse.down();
      await page.mouse.move(turn.bx, turn.by, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await page.keyboard.up('Alt');
      await waitForRender(page);
      const screenEpsilon = await page.evaluate(() => 0.001 / state.view.scale),
        rotated = await page.evaluate(() => sceneMotionPoint(H.C(1, 0)));
      close(rotated.x, 0, screenEpsilon, 'Alt+Shift+drag rotation x');
      close(rotated.y, 1, screenEpsilon, 'Alt+Shift+drag rotation y');
      const restored = await page.evaluate(() => {
        const scene = saveText();
        HyperFigApp.loadScene(scene);
        return sceneMotionPoint(H.C(1, 0));
      });
      close(restored.x, 0, screenEpsilon, 'motion JSON rotation x');
      close(restored.y, 1, screenEpsilon, 'motion JSON rotation y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("arrows, ticks and angle marks reach Selection, named styles, SVG, PNG and compiled TikZ", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const source = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.motion = null;
        window.confirm = () => true;
        const plain = HyperFig.exportTikZ(),
          A = HyperFig.constructPoint(H.C(-0.35, -0.1)),
          B = HyperFig.constructPoint(H.C(0.35, -0.1)),
          C = HyperFig.constructPoint(H.C(0.05, 0.4));
        HyperFig.newObject('segment', {
          parents: [A.id, B.id],
          override: { arrows: 'both', ticks: 2 },
        });
        HyperFig.newObject('ray', { parents: [A.id, C.id], override: { arrows: 'middle2' } });
        const polygon = HyperFig.newObject('polygon', {
          parents: [A.id, B.id, C.id],
          override: { arrows: 'end', ticks: 3 },
        });
        HyperFig.newObject('circle', {
          parents: [A.id],
          radius: H.Num(0.4),
          override: { arrows: 'middle' },
        });
        const angle = HyperFig.newObject('measure', {
          parents: [A.id, B.id, C.id],
          mode: 'angle',
          show: true,
          override: { marks: 'arc3' },
        });
        polygon.override = { arrows: 'end' };
        const arrowOnly = HyperFig.exportTikZ();
        polygon.override = { arrows: 'end', ticks: 3 };
        HyperFig.selected = new Set([angle.id]);
        HyperFig.render();
        const tex = HyperFig.exportTikZ(),
          width = tikzExportSources(HyperFig.exportItems(), 'disk', HyperFig.state.styles, {
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: false,
            margin: '2mm',
          }).tex,
          svg = HyperFig.exportSVG();
        return {
          plain,
          tex,
          width,
          svg,
          arrowOnly,
          angle: angle.id,
          arrowCount: document.querySelectorAll('[data-decoration="arrow"]').length,
          tickCount: document.querySelectorAll('[data-decoration="tick"]').length,
          angleCount: document.querySelectorAll('.annotation.accent').length,
          styleMenu: CONTEXT_ITEMS.find((x) => x.id === 'style')
            .submenu()
            .map((x) => x.label),
        };
      });
      const arrowPicture = source.arrowOnly.split('\\begin{tikzpicture}')[1];
      assert(
        !source.plain.includes('decorations.markings') &&
          source.tex.includes('decorations.markings'),
        'decorations library is conditional'
      );
      assert(
        source.arrowCount === 8 && source.tickCount === 11,
        'canvas arrow/tick counts include every polygon side'
      );
      assert(
        source.angleCount === 3 && (source.tex.match(/angle arc3/g) || []).length === 3,
        'three angle arcs reach canvas and TikZ'
      );
      assert(
        (arrowPicture.match(/\\draw\[hypPolygonStyle/g) || []).length === 3,
        'arrow-only polygons decorate every side in TikZ'
      );
      assert(
        (source.svg.match(/data-decoration=/g) || []).length === 19,
        'SVG carries all curve decorations'
      );
      assert(
        ['arc3', 'tick2'].every((x) => source.styleMenu.includes(x)),
        'right-click Style keeps every relevant angle-mark option'
      );
      await page.locator('#ovAngleMarks').evaluate((select) => {
        select.value = 'tick2';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitForState(page, (id) => objectById(id).override.marks === 'tick2', source.angle, 'angle mark becomes tick2', (id) => ({ override: objectById(id).override, select: document.getElementById('ovAngleMarks')?.value }));
      assert(
        await page.evaluate(
          (id) =>
            angleDecorationPaths(measureData(objectById(id)), objectById(id).override.marks)
              .length === 2,
          source.angle
        ),
        'Selection emits two angle ticks'
      );
      const named = await page.evaluate(() => {
        const A = HyperFig.constructPoint(H.C(-0.2, -0.5)),
          B = HyperFig.constructPoint(H.C(0.2, -0.5)),
          g = HyperFig.newObject('geodesic', { parents: [A.id, B.id] });
        HyperFig.state.styles.styles.main.arrows = 'end';
        HyperFig.state.styles.styles.main.ticks = 1;
        renderCache.clear();
        HyperFig.render();
        const svg = HyperFig.exportSVG(),
          saved = saveText();
        HyperFigApp.loadScene(saved);
        return {
          svg,
          arrows: HyperFig.state.styles.styles.main.arrows,
          ticks: HyperFig.state.styles.styles.main.ticks,
        };
      });
      assert(
        named.arrows === 'end' &&
          named.ticks === 1 &&
          (named.svg.match(/data-decoration=/g) || []).length >= 2,
        'named-style marks apply and survive JSON'
      );
      const png = await page.evaluate(async () => {
        const r = await exportPNG(1, 'white');
        return { width: r.width, height: r.height, blob: r.blob.size };
      });
      assert(png.width > 0 && png.height > 0 && png.blob > 1000, 'PNG renders the decorated SVG');
      for (const [name, tex] of [
        ['natural', source.tex],
        ['width', source.width],
      ]) {
        const result = compileTikZ('round70-marks-' + name, tex, true);
        assert(result.w > 0 && result.h > 0, name + ' decorated TikZ compiles');
        assert(
          spawnSync('pdftotext', [testFile('round70-marks-' + name + '.pdf'), '-'], {
            encoding: 'utf8',
          }).status === 0,
          name + ' PDF is readable'
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("tiling placement reports numeric coronas without expression-object text", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        HyperFig.render();
      });
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTessellationMode');
      await page.fill('#tessP', '7');
      await page.fill('#tessQ', '3');
      await useCoronas(page);
      await page.fill('#tessLayers', '2');
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'tessellation')
      );
      const result = await page.evaluate(() => ({
        message: document.getElementById('toolInstruction').textContent,
        layers: val(HyperFig.state.objects.find((o) => o.type === 'tessellation').layers),
        polygons: resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id)
          .tessellation.polygons.length,
      }));
      assert(
        !result.message.includes('[object'),
        'status has no [object Object]: ' + result.message
      );
      assert(
        result.message === '8 polygons in 2 vertex coronas.' &&
          result.layers === 2 &&
          result.polygons === 8,
        'exact tiling placement status: ' + result.message
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("text editor hint and aria-label use an explicit maths example", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.click('[data-tool="text"]');
      await page.click('#canvas', { position: { x: 380, y: 290 } });
      const result = await page.evaluate(() => ({
        aria: document.getElementById('textEditorInput').getAttribute('aria-label'),
        hint: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        result.aria.includes('$x^2$ for maths') && result.hint.includes('$x^2$ for maths'),
        JSON.stringify(result)
      );
      assert(
        !result.aria.includes('$$ for maths') && !result.hint.includes('$$ for maths'),
        'ellipsis removal did not leave an empty math delimiter'
      );
      const sourceCleanliness = await page.evaluate(() => ({
        source: document.documentElement.outerHTML.includes('$$ for maths'),
        comma: document.documentElement.outerHTML.includes(', ,'),
      }));
      assert(
        !sourceCleanliness.source && !sourceCleanliness.comma,
        'no malformed text or stripped sequence remains'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("clicking one group member selects and duplicates the outermost group", async () => {
    const { browser, page, errors } = await launchPage();
    const clickMember = async (id, modifiers = []) => {
      // Derive the real click position after the viewport's pending render settles.
      await settleView(page);
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          v = resolve(id),
          p = toScreen(v.points[Math.floor(v.points.length / 2)]);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      for (const key of modifiers) await page.keyboard.down(key);
      await page.mouse.click(q.x, q.y);
      for (const key of modifiers.reverse()) await page.keyboard.up(key);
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
        const A = fr.constructPoint(H.C(-0.3, -0.15)),
          B = fr.constructPoint(H.C(0.3, -0.15)),
          C = fr.constructPoint(H.C(0.05, 0.3)),
          seg = fr.newObject('segment', { parents: [A.id, B.id] });
        fr.newObject('circle', { parents: [C.id], radius: H.Num(0.35) });
        fr.render();
        return { seg: seg.id };
      });
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+g');
      await page.keyboard.press('Escape');
      const grouped = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return { id: g.id, members: selectionUnits([g.id]) };
      });
      assert(grouped.members.length >= 4, 'fixture has a real multi-object group');
      await clickMember(ids.seg);
      const selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.length === grouped.members.length &&
          grouped.members.every((id) => selected.includes(id)),
        'ordinary member click selects every member of the outermost group: ' +
          JSON.stringify({ selected, grouped })
      );
      assert(
        /Alt\+click selects only that member/.test(await page.textContent('#toolInstruction')),
        'status explains member-only alternative'
      );
      await page.keyboard.press('Escape');
      await clickMember(ids.seg, ['Alt']);
      const bare = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        bare.length === 1 && bare[0] === ids.seg,
        'Alt+click leaves only the clicked member selected'
      );
      assert(
        /Selected only this member/.test(await page.textContent('#toolInstruction')),
        'status confirms member-only selection'
      );
      await clickMember(ids.seg);
      await page.keyboard.press('Control+d');
      await waitForInteraction(page);
      const duplicated = await page.evaluate((original) => {
        const copy = HyperFig.state.objects.find((o) => o.type === 'group' && o.id !== original),
          members = [...groupDescendants(copy.id)].filter((id) => id !== copy.id);
        return {
          original,
          copy: copy.id,
          members,
          parents: objectById(copy.id).parents,
          groups: HyperFig.state.objects.filter((o) => o.type === 'group').length,
          selected: [...HyperFig.selected],
        };
      }, grouped.id);
      assert(
        duplicated.groups === 2 && duplicated.members.length === grouped.members.length,
        'Ctrl+D duplicates the whole selected group: ' + JSON.stringify(duplicated)
      );
      assert(
        duplicated.parents.every((id) => duplicated.members.includes(id)) &&
          !duplicated.members.some((id) => grouped.members.includes(id)),
        'duplicate has fresh group links and fresh member IDs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("Centre here moves the rendered point while the model boundary stays fixed", async () => {
    const { browser, page, errors } = await launchPage();
    const centreClick = async () => {
      await page.click('[data-ctx="centre-here"]');
      await page.waitForFunction(
        () => document.getElementById('message').textContent === 'Centred on selection.'
      );
      await waitForInteraction(page);
    };
    const gesture = async (start, end, shift = false) => {
      await page.keyboard.down('Alt');
      if (shift) await page.keyboard.down('Shift');
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
      if (shift) await page.keyboard.up('Shift');
      await page.keyboard.up('Alt');
      await settleView(page);
    };
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.motion = null;
        const A = fr.constructPoint(H.C(-0.04, 0.02)),
          B = fr.constructPoint(H.C(0.116, 0.141));
        fr.newObject('ray', { parents: [A.id, B.id] });
        fr.render();
        return { A: A.id, B: B.id };
      });
      const canvasCentre = await page.evaluate(() => {
        const e = document.querySelector('[data-boundary]');
        return { x: Number(e.getAttribute('cx')), y: Number(e.getAttribute('cy')) };
      });
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        openCanvasContextMenu({
          clientX: r.left + p.x,
          clientY: r.top + p.y,
          preventDefault() {},
          stopPropagation() {},
        });
      }, ids.B);
      await centreClick();
      const centred = await page.evaluate((id) => {
        const p = document.querySelector('.point[data-id="' + id + '"]'),
          b = document.querySelector('[data-boundary]'),
          r = document.getElementById('canvas').getBoundingClientRect(),
          hit = objectAtScreenPoint({
            x: Number(p.getAttribute('cx')),
            y: Number(p.getAttribute('cy')),
          }),
          exportPoint = HyperFig.exportItems().find((x) => x.id === id && x.kind === 'point');
        return {
          x: Number(p.getAttribute('cx')),
          y: Number(p.getAttribute('cy')),
          bx: Number(b.getAttribute('cx')),
          by: Number(b.getAttribute('cy')),
          hit,
          exportPoint,
          undo: history.length,
        };
      }, ids.B);
      close(centred.x, centred.bx, 1e-10, 'centre here point x');
      close(centred.y, centred.by, 1e-10, 'centre here point y');
      close(centred.bx, canvasCentre.x, 1e-10, 'boundary x unchanged');
      close(centred.by, canvasCentre.y, 1e-10, 'boundary y unchanged');
      assert(centred.hit === ids.B, 'hit-testing finds B at its rendered centre');
      close(centred.exportPoint.point.x, 0, 1e-10, 'export centre x');
      close(centred.exportPoint.point.y, 0, 1e-10, 'export centre y');
      assert(centred.undo > 0, 'Centre here is undoable');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          () => !state.view.motion || ISO.same(state.view.motion, ISO.identity())
        ),
        'Centre here uses one undo step'
      );

      await page.evaluate((id) => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.selected = new Set([id]);
        HyperFig.render();
      }, ids.B);
      await page.click('#centreSelectionBtn');
      await page.waitForFunction((id) => {
        const z = sceneMotionPoint(HyperFig.resolve(id).point);
        return Math.hypot(z.x, z.y) < 1e-12;
      }, ids.B);
      await waitForInteraction(page);
      assert(
        await page.evaluate((id) => {
          const p = document.querySelector('.point[data-id="' + id + '"]'),
            b = document.querySelector('[data-boundary]');
          return (
            p.getAttribute('cx') === b.getAttribute('cx') &&
            p.getAttribute('cy') === b.getAttribute('cy')
          );
        }, ids.B),
        'Centre on selection moves the rendered point to the same boundary centre'
      );

      const start = await page.evaluate(() => {
        state.view.motion = null;
        setTool('point');
        renderCache.clear();
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          z = H.C(-0.55, -0.35),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top };
      });
      await gesture(start, { x: start.x + 80, y: start.y - 40 });
      const dragged = await page.evaluate((id) => {
        const p = document.querySelector('.point[data-id="' + id + '"]'),
          b = document.querySelector('[data-boundary]'),
          expected = toScreen(resolve(id).point);
        return {
          x: Number(p.getAttribute('cx')),
          y: Number(p.getAttribute('cy')),
          bx: Number(b.getAttribute('cx')),
          by: Number(b.getAttribute('cy')),
          expected,
        };
      }, ids.B);
      const frameCentre = await page.evaluate(() => boundaryOriginScreen());
      close(dragged.bx, frameCentre.x, 1e-10, 'Alt+drag boundary x in the current frame');
      close(dragged.by, frameCentre.y, 1e-10, 'Alt+drag boundary y in the current frame');
      close(dragged.x, dragged.expected.x, 1e-8, 'Alt+drag rendered x');
      close(dragged.y, dragged.expected.y, 1e-8, 'Alt+drag rendered y');

      const turn = await page.evaluate(() => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.render();
        const a = H.C(-0.55, -0.35),
          b = H.rot(a, Math.PI / 2),
          r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(a),
          q = toScreen(b);
        return { ax: p.x + r.left, ay: p.y + r.top, bx: q.x + r.left, by: q.y + r.top };
      });
      await gesture({ x: turn.ax, y: turn.ay }, { x: turn.bx, y: turn.by }, true);
      const rotated = await page.evaluate(() => ({
        point: sceneMotionPoint(H.C(1, 0)),
        boundary: (() => {
          const e = document.querySelector('[data-boundary]');
          return { x: Number(e.getAttribute('cx')), y: Number(e.getAttribute('cy')) };
        })(),
      }));
      close(rotated.point.x, 0, 1e-6, 'Alt+Shift+drag rotation x');
      close(rotated.point.y, 1, 1e-6, 'Alt+Shift+drag rotation y');
      const rotationFrameCentre = await page.evaluate(() => boundaryOriginScreen());
      close(rotated.boundary.x, rotationFrameCentre.x, 1e-10, 'rotation boundary x');
      close(rotated.boundary.y, rotationFrameCentre.y, 1e-10, 'rotation boundary y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("presets keep Tool options, render every tile and export inverse-aware side labels", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const [preset, expected, total, sides] of [
        ['bolza', [1, 48], 49, 8],
        ['g2', [1, 48], 49, 8],
        ['g3', [1, 120], 121, 12],
        ['klein', [1, 70], 71, 14],
      ]) {
        await page.evaluate(() => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.state.view.scale = 300;
          HyperFig.selected = new Set();
          setToolOptionsOpen(true);
          HyperFig.render();
        });
        await page.evaluate((preset) => {
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset,
            kind: 'surface',
            layers: 2,
            sideLabels: 'letters',
            sideNumbers: HyperDomain.preset(preset)?.sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, preset);
        await page.waitForFunction(() =>
          HyperFig.state.objects.some((o) => o.type === 'fundamental')
        );
        await page.waitForTimeout(160);
        const out = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
            r = resolve(o.id),
            labels = domainSideLabelData(o, r),
            items = HyperFig.exportItems();
          return {
            preset: o.preset,
            kind: r.kind,
            counts: r.levels.map((x) => x.length),
            polygons: r.polygons.length,
            paths: items.filter((it) => it.id === o.id && it.kind === 'path').length,
            labels: labels.map((x) => x.text),
            overlay: document.querySelectorAll('.tex-object-label').length,
            labelTex: items
              .filter((it) => it.kind === 'label' && it.id.startsWith(o.id + '-side-label-'))
              .map((it) => ({ text: it.text, style: it.styleName })),
            validation: r.validation.text,
            options: {
              preset: document.getElementById('domainPreset').value,
              layers: String(HyperFig.state.objects.find((x) => x.type === 'fundamental').layers),
              kind: document.getElementById('domainKind').value,
            },
          };
        });
        assert(
          out.preset === preset && out.kind === 'domain',
          preset + ' created the selected domain'
        );
        assert(
          JSON.stringify(out.counts) === JSON.stringify(expected),
          preset + ' layers: ' + JSON.stringify(out)
        );
        assert(
          out.polygons === total && out.paths === total,
          preset + ' must render and export every tile: ' + JSON.stringify(out)
        );
        assert(
          out.labels.length === sides &&
            out.labels.filter((x) => x.includes('⁻¹')).length === sides / 2 &&
            out.overlay === sides,
          preset + ' side labels and inverses'
        );
        assert(
          out.labelTex.length === sides && out.labelTex.every((x) => x.style === 'label'),
          preset + ' TikZ labels are frame-free'
        );
        assert(
          out.options.preset === preset &&
            out.options.layers === '2' &&
            out.options.kind === 'surface',
          'an option change reset later options: ' + JSON.stringify(out.options)
        );
        assert(out.validation.includes('genus'), out.validation);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("real polygon clicks append live custom side pairs and refuse duplicates", async () => {
    const { browser, page, errors } = await launchPage();
    const clickModel = async (z) => {
      const q = await page.evaluate((z) => {
        const box = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(z);
        return { x: box.left + p.x, y: box.top + p.y };
      }, z);
      await page.mouse.click(q.x, q.y);
      await settleView(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const pts = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        const d = HyperDomain.preset('bolza'),
          ids = d.points.map((z) => HyperFig.constructPoint(z, false, false).id);
        HyperFig.newObject('polygon', { parents: ids });
        HyperFig.render();
        // Pair clicks use a fixed view: adding layers changes the content-fit box.
        autoFit = false;
        return d.points;
      });
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'custom');
      await page.click('[data-tab="group"]');
      const midpoint = async (i) =>
        page.evaluate(
          ([i, pts]) => {
            const a = H.C(pts[i].x, pts[i].y),
              b = H.C(pts[(i + 1) % pts.length].x, pts[(i + 1) % pts.length].y);
            return H.geodesicMidpoint(H.geodesicFromPoints(a, b), a, b);
          },
          [i, pts]
        );
      for (const i of [0, 4, 2, 6]) await clickModel(await midpoint(i));
      await page.click('[data-tab="group"]');
      const customLayers = page
        .locator('#groupDomainWorkspace label')
        .filter({ hasText: 'Coronas' })
        .locator('input');
      await customLayers.fill('2');
      await customLayers.press('Tab');
      const made = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
          r = resolve(o.id);
        return {
          pairs: o.sidePairs.map((p) => [p.source, p.target]),
          counts: r.levels.map((x) => x.length),
          polygons: r.polygons.length,
        };
      });
      assert(
        JSON.stringify(made.pairs) ===
          JSON.stringify([
            [0, 4],
            [2, 6],
          ]) &&
          made.counts[1] === 4 &&
          made.polygons === 5,
        'appending pairs through actual side clicks: ' + JSON.stringify(made)
      );
      for (const i of [0, 4]) await clickModel(await midpoint(i));
      await waitForInteraction(page);
      const duplicate = await page.evaluate(() => ({
        pairs: HyperFig.state.objects.find((x) => x.type === 'fundamental').sidePairs.length,
        message: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        duplicate.pairs === 2 && /(reverse|direct) endpoints/.test(duplicate.message),
        'clicking a paired arrow flips it or rejects reuse without adding a pair: ' +
          JSON.stringify(duplicate)
      );
      const live = await page.evaluate(() => {
        const domain = HyperFig.state.objects.find((x) => x.type === 'fundamental');
        for (const id of domain.parents) {
          /* the polygon itself is the only parent */
        }
        const poly = objectById(domain.parents[0]);
        for (const id of poly.parents) {
          const o = objectById(id),
            z = H.rot(resolve(id).point, 0.17);
          o.x = numberExpr(z.x);
          o.y = numberExpr(z.y);
        }
        renderCache.clear();
        const r = resolve(domain.id),
          recipe = domain.sidePairs[0],
          expected = HyperDomain.pairingIsometric(
            resolve(poly.id).points,
            recipe.source,
            recipe.target,
            recipe.reflected
          );
        return ISO.same(r.pairs[0].map, expected.map);
      });
      assert(live, 'custom maps are recomputed after the source polygon changes');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
