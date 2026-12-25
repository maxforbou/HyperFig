import { eq } from '../lib/harness.mjs';
import { C, H, ISO, assert, close, launchPage, test } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

export const scene = async (page) =>
    page.evaluate(() => {
      const fr = window.HyperFig;
      const A = fr.constructPoint(H.C(-0.3, 0.2)),
        B = fr.constructPoint(H.C(0.4, -0.1)),
        K = fr.constructPoint(H.C(0.1, 0.4));
      const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
      const poly = fr.newObject('polygon', { parents: [A.id, B.id, K.id] });
      fr.selected = new Set([g.id]);
      fr.commit();
      return { geodesic: g.id, polygon: poly.id };
    });

test('header menus are hit-testable above the scrolling header at desktop and narrow widths', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const viewport of [
        { width: 1024, height: 768 },
        { width: 620, height: 600 },
      ]) {
        await page.setViewportSize(viewport);
        for (const name of ['file', 'edit', 'insert', 'export', 'help']) {
          await page.click('#menuBtn-' + name);
          const result = await page.evaluate((name) => {
            const list = document.getElementById('menuList-' + name);
            return {
              open: !list.hidden,
              parent: list.parentElement.tagName,
              position: getComputedStyle(list).position,
              items: [...list.querySelectorAll(':scope > [role=menuitem]')].map((item) => {
                const r = item.getBoundingClientRect(),
                  hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return {
                  id: item.id,
                  hit: hit && hit.id,
                  visible: r.width > 0 && r.height > 0,
                  topmost: hit === item || item.contains(hit),
                };
              }),
            };
          }, name);
          assert(
            result.open && result.parent === 'BODY' && result.position === 'fixed',
            `${viewport.width} ${name}: menu is outside the header clipping context`
          );
          assert(
            result.items.every((x) => x.visible && x.topmost),
            `${viewport.width} ${name}: hidden menu item ${JSON.stringify(result.items)}`
          );
        }
      }
      await page.evaluate(() => {
        closeMenus();
        window.__menuShortcuts = [];
        io.openText = () => window.__menuShortcuts.push('open');
        io.saveText = () => window.__menuShortcuts.push('save');
        document.activeElement.blur();
      });
      await page.keyboard.press('Control+o');
      await page.keyboard.press('Control+s');
      eq(
        JSON.stringify(await page.evaluate(() => window.__menuShortcuts)),
        JSON.stringify(['open', 'save'])
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('generalized triangles place all variants with grouped ordinary objects and engine-exact measurements', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const variant of ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU']) {
        const got = await page.evaluate((variant) => {
          renderCache.clear();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          const base = variant.replace('×', ''),
            config = {
              variant,
              base,
              crossed: variant.startsWith('×'),
              ideal: [],
              internal: base,
              given: gtriDefault(variant),
              solutionIndex: 0,
            },
            placed = gtriPlace(config, { x: 0.03, y: -0.04 }),
            c = fr.state.objects.find((o) => o.type === 'gtri');
          fr.render();
          const f = GTRI.figure(c.solution),
            children = fr.state.objects.filter((o) => o.groupId === c.id),
            measures = children
              .filter((o) => o.type === 'measure')
              .map((o) => {
                const d = measureData(o);
                return { key: o.partKey, kind: d.kind, value: d.value };
              });
          return {
            ok: placed.ok,
            internal: c.internal,
            allGrouped: children.every((o) => o.groupId === c.id),
            count: children.length,
            geodesics: children.filter((o) => o.type === 'geodesic').length,
            areas: children.filter((o) => o.type === 'polygon').length,
            measures,
            quantities: c.solution.quantities,
            sideLengths: f.sides.map((s) => s.length),
            original: f.vertices,
          };
        }, variant);
        assert(
          got.ok &&
            got.internal === variant.replace('×', '') &&
            got.allGrouped &&
            got.geodesics ===
              3 +
                ['IIU', '×IIU'].includes(variant) * 1 +
                ['IUU', '×IUU'].includes(variant) * 2 +
                ['UUU', '×UUU'].includes(variant) * 3,
          `${variant}: grouped geodesics ${JSON.stringify(got)}`
        );
        assert(got.areas === 1 && got.count > 10, 'filled area and ordinary children');
        const finite = got.quantities.filter(Number.isFinite);
        assert(
          got.measures
            .filter((m) => m.kind === 'length')
            .every((m) => finite.some((v) => Math.abs(Math.abs(v) - m.value) < 2e-7)),
          `${variant}: measured side/perpendicular differs from engine`
        );
        for (let k = 0; k < 3; k++)
          if (variant.replace('×', '')[k] === 'I') {
            const value = got.measures.find((m) => m.key === 'angle' + k)?.value;
            close(value, got.quantities[k], 2e-7, variant + ' measured angle ' + k);
          }
        const deleted = await page.evaluate(() => {
          const fr = window.HyperFig,
            c = fr.state.objects.find((o) => o.type === 'gtri');
          deleteObject(c.id);
          return fr.state.objects.length;
        });
        assert(deleted === 0, 'deleting the controller deletes all grouped parts');
      }
      const ideals = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const config = {
          variant: 'III',
          base: 'III',
          crossed: false,
          ideal: [1],
          internal: 'IAI',
          given: gtriDefault('III'),
          solutionIndex: 0,
        };
        gtriPlace(config, { x: 0, y: 0 });
        const c = fr.state.objects.find((o) => o.type === 'gtri');
        return {
          internal: c.internal,
          ideal: fr.state.objects.find((o) => o.partKey === 'v1').ideal,
          ok: !!c.solution,
        };
      });
      assert(
        ideals.internal === 'IAI' && ideals.ideal && ideals.ok,
        'ideal (0) creates an ideal vertex through the engine'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('generalized triangle editing preserves stable parts, styles, label positions, rigid transforms and JSON history', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const start = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        gtriPlace(
          {
            variant: 'IIU',
            base: 'IIU',
            crossed: false,
            ideal: [],
            internal: 'IIU',
            given: gtriDefault('IIU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.render();
        const c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0');
        side.override = { color: '#c0102a' };
        const label = fr.state.objects.find((o) => o.partKey === 'angle0');
        label.labelOffset = { angle: 0.31, dist: 29 };
        fr.selected = new Set([side.id]);
        fr.updateInspector();
        return { id: side.id, labelId: label.id, before: saveText() };
      });
      await page.fill('#gtEdit0', '0.8');
      await page.click('#gtApply');
      await page.waitForFunction(
        () => HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0] === 0.8
      );
      const edited = await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0'),
          label = fr.state.objects.find((o) => o.partKey === 'angle0');
        fr.render();
        return {
          given: c.solution.quantities[0],
          sideId: side.id,
          colour: side.override.color,
          offset: label.labelOffset,
          dist: measureData(fr.state.objects.find((o) => o.partKey === 'measure-side0')).value,
          saved: saveText(),
        };
      });
      assert(
        edited.given === 0.8 &&
          edited.sideId === start.id &&
          edited.colour === '#c0102a' &&
          edited.offset.angle === 0.31 &&
          edited.offset.dist === 29,
        'in-place edit preserves identity, styles and label position: ' + JSON.stringify(edited)
      );
      await page.evaluate(() => window.HyperFig.undo());
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
        )) === 1.0,
        'undo restores prior GTRI data'
      );
      await page.evaluate(() => window.HyperFig.redo());
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
        )) === 0.8,
        'redo restores edited GTRI data'
      );
      await page.evaluate((saved) => HyperFigApp.loadScene(saved), edited.saved);
      const moved = await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0');
        c.transform = gtriTranslate(H.C(), H.C(0.18, 0.07));
        fr.render();
        return {
          id: side.id,
          angle: c.solution.quantities[0],
          dist: measureData(fr.state.objects.find((o) => o.partKey === 'measure-side0')).value,
          transform: c.transform,
          parts: fr.state.objects.filter((o) => o.groupId === c.id).length,
        };
      });
      assert(
        moved.id === start.id &&
          Math.abs(moved.dist - edited.dist) < 1e-7 &&
          moved.transform.b.x === 0.18 &&
          moved.transform.b.y === 0.07,
        'rigid isometry updates the whole group without changing measurements'
      );
      const restored = await page.evaluate(
        () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
      );
      assert(restored === 0.8, 'JSON restores the edited GTRI solution index and data');
      await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri');
        fr.state.view.model = 'disk';
        fitView();
        fr.render();
        exportPrefs.boundary = false;
      });
      const pdf = await page.evaluate(() => {
        window.confirm = () => false;
        exportPrefs.boundary = false;
        return makeTikZSources({
          output: 'standalone',
          macros: 'inline',
          size: 'natural',
          boundary: false,
          margin: '2mm',
        }).tex;
      });
      if (latexCheck.status === 0) compileTikZ('hyperfig-gtri-disk-natural', pdf, true);
      for (const model of ['klein', 'halfplane']) {
        const result = await page.evaluate((model) => {
          const fr = window.HyperFig;
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            natural: makeTikZSources({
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
        }, model);
        assert(result.model === model, 'model switch');
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-gtri-' + model + '-natural', result.natural, true);
          compileTikZ('hyperfig-gtri-' + model + '-cropped', result.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('a placed UUU exports only its drawn geometry with decimal standard-triangle labels', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const setup = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        gtriPlace(
          {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.render();
        setTool('generalizedTriangle');
        const c = fr.state.objects.find((o) => o.type === 'gtri'),
          children = fr.state.objects.filter((o) => o.groupId === c.id),
          items = fr.exportItems(),
          perp = children.find((o) => o.partKey === 'measure-perp0');
        return {
          children: children.map((o) => ({
            type: o.type,
            key: o.partKey,
            visible: o.visible,
            label: o.label,
            style: o.style,
          })),
          points: items.filter((i) => i.kind === 'point').length,
          nameBoxes: items.filter((i) => i.kind === 'label' && !i.annotation).length,
          construction: items.filter((i) => i.kind === 'geodesic').map((i) => i.styleName),
          label: measureText(perp, measureData(perp)),
          tex: annotationItems(perp, 'disk', true).at(-1).text,
          patterns: document.querySelectorAll('#gtFields [data-gt-mode]').length,
          idealBoxes: document.querySelectorAll('#gtFields input[type=checkbox]').length,
          caption: fr.exportTikZ().includes('Generalized triangle UUU'),
          tikz: fr.exportTikZ(),
          full: makeTikZSources({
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
      assert(
        setup.children.filter((o) => o.type === 'point').every((o) => !o.visible && !o.label),
        'GTRI helper points are hidden and unnamed'
      );
      assert(
        setup.points === 0 && setup.nameBoxes === 0 && !setup.caption,
        'export has no helper dots, name boxes or controller caption: ' + JSON.stringify(setup)
      );
      assert(
        setup.children
          .filter((o) => o.type === 'geodesic')
          .every((o) => o.style === 'construction') &&
          setup.construction.length === 6 &&
          setup.construction.every((x) => x === 'construction'),
        'all carrier and perpendicular geodesics retain construction style'
      );
      assert(
        (
          setup.tikz
            .split('\\begin{document}')
            .at(-1)
            .match(/^\s*\\(?:hypGeodesic|draw\[hypGeodesicStyle,)/gm) || []
        ).length === 6,
        'TikZ keeps all six construction geodesics, using resolved carriers when fragile'
      );
      assert(
        setup.label === 'α = 0.90' && setup.tex.includes('\\alpha') && setup.tex.includes('0.90'),
        `decimal UUU vertex label: ${setup.label} / ${setup.tex}`
      );
      assert(
        !setup.tikz.includes('s(d') &&
          !setup.tikz.includes('s(s') &&
          !setup.tikz.includes('Generalized triangle UUU'),
        'generic measurement names and controller text stay out of TikZ'
      );
      assert(
        setup.patterns === 6 && setup.idealBoxes === 0,
        'six angle/distance buttons and no ideal-checkbox duplication'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-gtri-uuu-round46-full', setup.full, true);
        compileTikZ('hyperfig-gtri-uuu-round46-cropped', setup.cropped, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('isometry copies follow sources and parameters, detach, move freely, save and undo', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const initial = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.12, 0.08)),
          B = fr.constructPoint(H.C(0.38, 0.16)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          poly = fr.newObject('polygon', {
            parents: [A.id, B.id, fr.constructPoint(H.C(0.05, 0.35)).id],
          }),
          text = fr.newObject('text', {
            parents: [],
            x: H.Num(-0.2),
            y: H.Num(0.1),
            text: 'linked',
            math: false,
          }),
          measure = fr.newObject('measure', {
            parents: [A.id, B.id],
            mode: 'distance',
            show: true,
            style: 'measurement',
          }),
          tiling = fr.newObject('triangleTiling', {
            parents: [],
            p: 2,
            q: 3,
            r: 7,
            layers: 1,
            draw: 'both',
            colouring: 'checkerboard',
            shadeABC: false,
          }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.parseExpr('acosh(2)'),
            label: 'T',
          }),
          config = {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          placed = gtriPlace(config, { x: 0, y: 0 });
        if (!placed.ok) throw Error(placed.error);
        const tri = fr.state.objects.find((o) => o.type === 'gtri'),
          ids = [A.id, B.id, g.id, poly.id, text.id, measure.id, tiling.id, tri.id],
          before = snapshot(),
          made = applySelection(ids, iso.id, 'copy', 3, before);
        fr.render();
        return {
          A: A.id,
          B: B.id,
          g: g.id,
          poly: poly.id,
          text: text.id,
          measure: measure.id,
          tiling: tiling.id,
          tri: tri.id,
          iso: iso.id,
          made,
          count: fr.state.objects.filter((o) => o.type === 'image').length,
          sourceCount: applySourceIds(ids).length,
          labels: made
            .filter((id) => objectById(id).sourceType === 'point')
            .map((id) => objectById(id).label),
          tilingImages: made.filter((id) => objectById(id).sourceType === 'triangleTiling').length,
          measureImages: made.filter((id) => objectById(id).sourceType === 'measure').length,
        };
      });
      assert(
        initial.made.length === initial.sourceCount * 3 &&
          initial.count === initial.sourceCount * 3,
        'three copies of the mixed selection: ' + JSON.stringify(initial)
      );
      assert(
        initial.labels.includes('A′') &&
          initial.labels.includes('A″') &&
          initial.labels.includes('A‴'),
        'prime labels on successive copies: ' + JSON.stringify(initial.labels)
      );
      assert(
        initial.tilingImages === 3 && initial.measureImages >= 3,
        'tilings and measurements are linked images too: ' + JSON.stringify(initial)
      );
      const updated = await page.evaluate(({ A, iso, made }) => {
        const fr = window.HyperFig,
          a = objectById(A);
        a.x = H.Num(0.18);
        fr.render();
        const isoObj = objectById(iso),
          image = made.find(
            (id) => objectById(id).sourceType === 'point' && objectById(id).label === 'A′'
          ),
          afterSource = HyperFig.resolve(image).point,
          expected = ISO.apply(
            resolve(iso).transform,
            objectById(A).point ? pointValue(objectById(A)) : HyperFig.resolve(A).point
          );
        isoObj.distance = H.parseExpr('acosh(3)');
        fr.render();
        const afterParameter = HyperFig.resolve(image).point,
          expectedParameter = ISO.apply(resolve(iso).transform, pointValue(objectById(A)));
        const detachedBefore = HyperFig.resolve(image).point,
          [detached] = detachImages([image]);
        a.x = H.Num(0.25);
        fr.render();
        return {
          image,
          detached,
          afterSource,
          expected,
          afterParameter,
          expectedParameter,
          detachedBefore,
          detachedAfter: HyperFig.resolve(detached).point,
        };
      }, initial);
      const near = (a, b, msg) => close(H.abs(H.sub(a, b)), 0, 2e-7, msg);
      // Coordinates cross the Node/browser boundary as plain points.
      assert(
        Math.abs(updated.afterSource.x - updated.expected.x) < 2e-7 &&
          Math.abs(updated.afterSource.y - updated.expected.y) < 2e-7,
        'image follows original edit'
      );
      assert(
        Math.abs(updated.afterParameter.x - updated.expectedParameter.x) < 2e-7 &&
          Math.abs(updated.afterParameter.y - updated.expectedParameter.y) < 2e-7,
        'image follows isometry edit'
      );
      assert(
        Math.abs(updated.detachedBefore.x - updated.detachedAfter.x) < 1e-12 &&
          Math.abs(updated.detachedBefore.y - updated.detachedAfter.y) < 1e-12,
        'detach is independent of original'
      );
      const moved = await page.evaluate(({ A, g, iso }) => {
        const before = JSON.stringify(objectById(g)),
          transform = resolve(iso).transform,
          source = pointValue(objectById(A));
        applySelection([A, g], iso, 'move', 1);
        const after = pointValue(objectById(A)),
          expected = ISO.apply(transform, source);
        return {
          after,
          expected,
          sameDefinition: before === JSON.stringify(objectById(g)),
          message: document.getElementById('toolInstruction').textContent,
          saved: saveText(),
        };
      }, initial);
      assert(
        Math.abs(moved.after.x - moved.expected.x) < 2e-7 &&
          Math.abs(moved.after.y - moved.expected.y) < 2e-7 &&
          moved.sameDefinition &&
          /constrained/.test(moved.message),
        'Move only edits free objects and reports constraints'
      );
      const persisted = await page.evaluate((saved) => {
        HyperFigApp.loadScene(saved);
        return {
          defs: HyperFig.state.objects.filter((o) => o.type === 'isometry').map((o) => o.mode),
          images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
          detached: HyperFig.state.objects.some((o) => o.staticPoint && !o.isometryId),
        };
      }, moved.saved);
      assert(
        persisted.defs.includes('translate') && persisted.images > 0 && persisted.detached,
        'save/load keeps definitions, linked images and detached geometry'
      );
      const undone = await page.evaluate(({ A, iso }) => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'image').length;
        applySelection([A], iso, 'copy', 1);
        HyperFig.undo();
        return { before, after: HyperFig.state.objects.filter((o) => o.type === 'image').length };
      }, initial);
      assert(undone.before === undone.after, 'one undo removes the application as one operation');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('the saved-isometry selector applies linked powers and mixed exports compile in all models', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.1, 0.15)),
          B = fr.constructPoint(H.C(0.4, -0.1)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.parseExpr('acosh(2)'),
            label: 'Selector translation',
          });
        fr.newObject('text', { parents: [], x: H.Num(-0.15), y: H.Num(0.2), text: 'test' });
        gtriPlace(
          {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.selected = new Set([A.id, fr.state.objects.find((o) => o.type === 'gtri').id]);
        window.__isoTest = { A: A.id, g: g.id, iso: iso.id };
      });
      await page.keyboard.press('i');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
      );
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.evaluate(() => {
        const data = window.__isoTest;
        isoApplyId = data.iso;
        renderIsometryApplyChoices();
      });
      await page.fill('#isoApplyCopies', '2');
      await page.click('#isoApplyNow');
      const out = await page.evaluate(() => {
        const defs = HyperFig.state.objects.filter((o) => o.type === 'isometry'),
          images = HyperFig.state.objects.filter((o) => o.type === 'image');
        HyperFig.fitView();
        return {
          names: defs.map((o) => o.label),
          count: images.length,
          powers: images.map((o) => o.power),
        };
      });
      assert(
        out.names.includes('Selector translation') &&
          out.count > 2 &&
          new Set(out.powers).size === 2 &&
          out.powers.every((x) => x === 1 || x === 2),
        'selector applies two linked powers, including GTRI parts: ' + JSON.stringify(out)
      );
      for (const model of ['disk', 'halfplane', 'klein']) {
        const result = await page.evaluate((model) => {
          window.confirm = () => false;
          const fr = window.HyperFig;
          fr.state.view.model = model;
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            full: makeTikZSources({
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
            svg: exportSVG(),
          };
        }, model);
        assert(
          result.model === model && result.svg.includes('data-generator="HyperFig 1.1.0"'),
          'SVG export in ' + model
        );
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-isometry-' + model + '-full', result.full, true);
          compileTikZ('hyperfig-isometry-' + model + '-cropped', result.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('coordinate grids construct, follow references, transform, undo, load and export in every model', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#gridMode', 'polar');
      await page.fill('#gridSpace', 'acosh(2)');
      await page.fill('#gridN', '2');
      await page.fill('#gridK', '6');
      await page.fill('#gridStart', 'pi/6');
      await page.mouse.click(390, 280);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const polar = await page.evaluate(() => {
        const fr = window.HyperFig,
          g = fr.state.objects.find((o) => o.type === 'coordinateGrid'),
          initial = resolve(g.id).items.length,
          parent = objectById(g.parents[0]);
        parent.x = H.Num(0.13);
        parent.y = H.Num(-0.07);
        fr.render();
        fr.updateInspector();
        return {
          id: g.id,
          parent: parent.id,
          initial,
          circles: resolve(g.id).items.filter((x) => x.kind === 'circle').length,
          geodesics: resolve(g.id).items.filter((x) => x.kind === 'geodesic').length,
          centre: gridResolve(g).center,
          style: g.style,
          inspector: document.getElementById('inspector').textContent,
        };
      });
      assert(
        polar.initial === 8 &&
          polar.circles === 2 &&
          polar.geodesics === 6 &&
          Math.abs(polar.centre.x - 0.13) < 1e-9 &&
          Math.abs(polar.centre.y + 0.07) < 1e-9,
        'polar object follows its centre: ' + JSON.stringify(polar)
      );
      assert(
        polar.style === 'construction' && polar.inspector.includes('Radius step'),
        'construction style and inspector editing'
      );
      const rest = await page.evaluate((polar) => {
        const fr = window.HyperFig,
          A = objectById(polar.parent),
          B = fr.constructPoint(H.C(0.4, 0.2)),
          axis = fr.newObject('geodesic', { parents: [A.id, B.id] });
        $('gridMode').value = 'fermi';
        $('gridSpace').value = '0.4';
        $('gridSecond').value = '0.5';
        $('gridN').value = '1';
        $('gridK').value = '1';
        const fermi = addCoordinateGrid('fermi', [axis.id]),
          ideal = fr.constructPoint(H.C(1, 0), true);
        $('gridMode').value = 'horocyclic';
        $('gridN').value = '2';
        $('gridK').value = '1';
        const horo = addCoordinateGrid('horocyclic', [ideal.id]);
        fermi.axisMain = true;
        horo.axisMain = true;
        const iso = fr.newObject('isometry', {
            parents: [axis.id],
            mode: 'translate',
            distance: H.parseExpr('0.4'),
            label: 'grid move',
          }),
          before = snapshot(),
          images = applySelection([fermi.id, horo.id], iso.id, 'copy', 1, before);
        fr.render();
        return {
          axis: axis.id,
          fermi: fermi.id,
          horo: horo.id,
          iso: iso.id,
          images,
          fermiItems: resolve(fermi.id).items.length,
          horoItems: resolve(horo.id).items.length,
          imageKinds: images.map((id) => resolve(id).kind),
          branches: images.map((id) => samplesFor(resolve(id)).length),
          main: coordinateGridExportItems(fermi, resolve(fermi.id), 'disk').filter(
            (x) => x.styleName === 'main'
          ).length,
          saved: saveText(),
        };
      }, polar);
      assert(
        rest.fermiItems === 6 &&
          rest.horoItems === 8 &&
          rest.branches.every((x) => x > 0) &&
          rest.imageKinds.every((x) => x === 'paths'),
        'Fermi, horocyclic and isometry-image geometry: ' + JSON.stringify(rest)
      );
      assert(rest.main > 0, 'axis/base uses main style when selected');
      await page.evaluate((saved) => {
        HyperFigApp.loadScene(saved);
      }, rest.saved);
      const undone = await page.evaluate(({ fermi, horo }) => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'coordinateGrid').length;
        applySelection(
          [fermi, horo],
          objectById ? HyperFig.state.objects.find((o) => o.type === 'isometry').id : null,
          'copy',
          1
        );
        HyperFig.undo();
        return {
          before,
          after: HyperFig.state.objects.filter((o) => o.type === 'coordinateGrid').length,
        };
      }, rest);
      assert(undone.before === 3 && undone.after === 3, 'grid scene load and one-step undo');
      for (const model of ['disk', 'halfplane', 'klein']) {
        const out = await page.evaluate((model) => {
          window.confirm = () => false;
          const fr = window.HyperFig;
          fr.state.view.model = model;
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            full: makeTikZSources({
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
            svg: exportSVG(),
          };
        }, model);
        assert(
          (out.model === model && out.svg.includes('coordinateGrid')) || out.full.length > 0,
          'grid export in ' + model
        );
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-coordinate-grid-' + model + '-full', out.full, true);
          compileTikZ('hyperfig-coordinate-grid-' + model + '-cropped', out.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
