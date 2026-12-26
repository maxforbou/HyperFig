import { C, H, assert, close, fs, geo, launchPage, path, root, spawnSync, test, testDirectory, testFile, waitForInteraction } from '../lib/harness.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('fig-purple UI passes contrast checks, keeps scene JSON stable and exports deterministically', async () => {
    const hex = (s) => /^#[0-9a-f]{6}$/i.test(s.trim()),
      channel = (h) => parseInt(h, 16) / 255,
      lum = (h) => {
        const c = [channel(h.slice(1, 3)), channel(h.slice(3, 5)), channel(h.slice(5, 7))].map(
          (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
        );
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      },
      ratio = (a, b) => {
        const x = lum(a),
          y = lum(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      };
    const { browser, page, errors } = await launchPage();
    try {
      for (const file of ['hyperfig.html', 'hypertrig.html', 'docs.html']) {
        await page.goto('file://' + path.join(root, file));
        for (const theme of ['light', 'dark']) {
          const values = await page.evaluate((theme) => {
            if (window.HyperFig) {
              HyperFig.state.theme = theme;
              HyperFig.syncUI();
            } else document.documentElement.dataset.theme = theme;
            const css = getComputedStyle(document.documentElement);
            const read = (k) => css.getPropertyValue(k).trim();
            return {
              accent: read('--accent'),
              sel: read('--sel'),
              primaryBg: read('--primary-bg'),
              primaryInk: read('--primary-ink'),
              selection: read('--selection'),
              styleAccent: read('--style-accent'),
              drawAccent: read('--draw-accent'),
            };
          }, theme);
          for (const key of ['accent', 'sel', 'primaryBg', 'primaryInk'])
            assert(hex(values[key]), `${file} ${theme} invalid ${key}: ${values[key]}`);
          assert(
            values.accent === (theme === 'light' ? '#6B2D5C' : '#E1A6D0'),
            `${file} ${theme} accent`
          );
          assert(
            ratio(values.accent, values.sel) >= 4.5 &&
              ratio(values.primaryInk, values.primaryBg) >= 4.5,
            `${file} ${theme} contrast: ${JSON.stringify(values)}`
          );
          if (file === 'hyperfig.html')
            assert(
              ratio(values.selection, theme === 'light' ? '#ffffff' : '#20242a') >= 4.5 &&
                values.styleAccent === (theme === 'light' ? '#1769aa' : '#67b7ed'),
              'selection and drawing accent unchanged'
            );
          if (file === 'hypertrig.html')
            assert(
              values.drawAccent === (theme === 'light' ? '#1769aa' : '#67b7ed'),
              'HyperTrig drawings do not inherit the UI accent'
            );
        }
      }
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      const old = spawnSync('git', ['show', 'af15b00:index.html'], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 2 * 1024 * 1024,
      });
      assert(old.status === 0, old.stderr);
      fs.mkdirSync(testDirectory(), { recursive: true });
      const baseline = testFile('round48-before-hyperfig.html');
      fs.writeFileSync(baseline, old.stdout);
      const draw = async (file) => {
        await page.goto('file://' + file);
        await page.waitForFunction(() => window.HyperFig);
        return page.evaluate(() => {
          document.getElementById('canvasWrap').style.cssText =
            'position:fixed;left:-10000px;top:0;width:458px;height:495.453125px;visibility:hidden;pointer-events:none;';
          const fr = window.HyperFig,
            A = fr.constructPoint(H.C(-0.25, 0.2)),
            B = fr.constructPoint(H.C(0.4, -0.1)),
            g = fr.newObject('geodesic', { parents: [A.id, B.id] });
          fr.newObject('circle', {
            parents: [A.id],
            mode: 'radius',
            radius: H.parseExpr('log(2)'),
          });
          fr.newObject('polygon', { parents: [A.id, B.id, fr.constructPoint(H.C(0.1, 0.45)).id] });
          for (const [k, c] of Object.entries({
            main: '#20242a',
            construction: '#7a828c',
            accent: '#1769aa',
            measure: '#a33a16',
            measurement: '#a33a16',
          }))
            fr.state.styles.styles[k].color = c;
          fr.state.view.model = 'disk';
          fr.render();
          fitView();
          window.confirm = () => false;
          const state = saveText(),
            scene = () => {
              HyperFigApp.loadScene(state);
              fr.state.view.model = 'disk';
              fr.render();
              return { tikz: fr.exportTikZ(), svg: fr.exportSVG(), state: saveText() };
            };
          return [scene(), scene()];
        });
      };
      const before = await draw(baseline),
        after = await draw(path.join(root, 'hyperfig.html')),
        stableScene = (text) => {
          const scene = JSON.parse(text);
          delete scene.grid;
          delete scene.gridStep;
          delete scene.styles;
          delete scene.parameters;
          delete scene.valueLabels;
          delete scene.latex;
          delete scene.orientedGeodesics;
          for (const object of scene.objects || []) delete object.directedPtoQ;
          return JSON.stringify(scene);
        };
      assert(
        stableScene(after[0].state) === stableScene(before[0].state),
        'core scene JSON changed beyond the established newer defaults'
      );
      assert(
        after[0].tikz === after[1].tikz && after[0].svg === after[1].svg,
        'repeated exports remain deterministic'
      );
      assert(
        after[0].svg.includes(' A') && after[0].tikz.includes('arc[radius='),
        'Round 84 intentionally replaces polygonal strokes with exact arcs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('measurement sources never paint and generalized-triangle arcs stay inside plain and crossed figures', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const variant of ['IUU', '×IUU']) {
        const out = await page.evaluate((variant) => {
          renderCache.clear();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.theme = 'dark';
          gtriPlace(
            {
              variant,
              base: 'IUU',
              crossed: variant.startsWith('×'),
              ideal: [],
              internal: 'IUU',
              given: gtriDefault(variant),
              solutionIndex: 0,
            },
            { x: 0, y: 0 }
          );
          fr.selected = new Set([fr.state.objects.find((o) => o.type === 'gtri').id]);
          fr.render();
          const angle = fr.state.objects.find((o) => o.partKey === 'angle0'),
            d = measureData(angle),
            at = d.at,
            mid = d.arc[0][Math.floor(d.arc[0].length / 2)],
            area = fr.state.objects.find((o) => o.partKey === 'area'),
            points = area ? resolve(area.id).points : [],
            center = points.reduce((q, z) => H.add(q, H.scale(z, 1 / points.length)), H.C()),
            labels = [...document.querySelectorAll('.measure-label')].map((e) => {
              const s = getComputedStyle(e);
              return { visibility: s.visibility, stroke: s.stroke };
            });
          window.confirm = () => false;
          const svg = fr.exportSVG();
          return {
            dot: H.dot(H.sub(mid, at), H.sub(center, at)),
            labels,
            svg,
            hidden: [
              ...new DOMParser()
                .parseFromString(svg, 'image/svg+xml')
                .querySelectorAll('.measure-label'),
            ].every((e) => e.style.visibility === 'hidden' && e.style.stroke === 'none'),
            u: H.unit(H.sub(center, at)),
            value: d.value,
            expected: angle.gtriValue,
          };
        }, variant);
        assert(
          out.dot > 0,
          `${variant}: angle arc goes outside the figure: ${JSON.stringify(out)}`
        );
        assert(
          out.labels.length > 0 &&
            out.labels.every((x) => x.visibility === 'hidden' && x.stroke === 'none'),
          'hidden source labels do not paint a halo: ' + JSON.stringify(out.labels)
        );
        assert(out.hidden, 'hidden source is also disabled in SVG export');
        close(out.value, out.expected, 1e-12, variant + ' measurement value');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Ctrl+A selects visible unlocked objects, Escape clears, and text-input selection is unchanged', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          C = fr.constructPoint(H.C(0.5, 0.1)),
          D = fr.constructPoint(H.C(-0.3, -0.2));
        A.label = 'A';
        A.visible = false;
        B.layer = 'Locked';
        C.layer = 'Layer 1';
        D.layer = 'Layer 1';
        fr.state.layers.push({ name: 'Locked', visible: true, locked: true });
        fr.state.objects.find((o) => o.id === B.id).layer = 'Locked';
        window.__selectionIds = { A: A.id, B: B.id, C: C.id, D: D.id };
        document.activeElement.blur();
      });
      await page.keyboard.press('Control+a');
      const selected = await page.evaluate(() => ({
        ids: [...HyperFig.selected],
        native: document.getSelection().toString(),
      }));
      assert(
        selected.ids.length === 2 &&
          selected.ids.includes(await page.evaluate(() => window.__selectionIds.C)) &&
          selected.ids.includes(await page.evaluate(() => window.__selectionIds.D)) &&
          !selected.ids.includes(await page.evaluate(() => window.__selectionIds.A)) &&
          !selected.ids.includes(await page.evaluate(() => window.__selectionIds.B)),
        'Ctrl+A includes visible unlocked objects only: ' + JSON.stringify(selected)
      );
      assert(selected.native === '', 'browser select-all is prevented on the scene');
      await page.keyboard.press('Escape');
      assert(await page.evaluate(() => HyperFig.selected.size === 0), 'Escape clears selection');
      await page.focus('#sceneName');
      await page.keyboard.press('Control+a');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('sceneName').selectionStart === 0 &&
            document.getElementById('sceneName').selectionEnd ===
              document.getElementById('sceneName').value.length
        ),
        'Ctrl+A in a text field retains native behaviour'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('isometry rows preview safely and the selector and context submenu use saved definitions', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const ids = await page.evaluate(() => {
        const fr = window.HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.Num(0.4),
            label: 'T saved',
          });
        fr.selected = new Set([A.id]);
        fr.render();
        showTab('isometries');
        window.confirm = () => false;
        return { A: A.id, g: g.id, iso: iso.id };
      });
      assert(
        (await page.locator('.isometry-description').textContent()).includes(
          'geodesic through A and B'
        ),
        'row uses human reference names'
      );
      await page.locator('.isometry-row').hover();
      assert(
        (await page.locator('#selectionLayer [data-isometry-preview]').count()) > 0,
        'hover draws a transform preview'
      );
      assert(
        await page.evaluate(() => !exportSVG().includes('data-isometry-preview')),
        'selection-only preview does not export'
      );
      await page.mouse.move(500, 100);
      await page.keyboard.press('i');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
      );
      await page.click(`[data-iso-apply-id="${ids.iso}"]`);
      await page.click('#isoApplyNow');
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'image').length === 1
        ),
        'apply from selector'
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set();
        setTool('applyIsometry');
      });
      await page.click(`[data-iso-apply-id="${ids.iso}"]`);
      const pt = await page.evaluate((id) => {
        const p = toScreen(resolve(id).point),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: p.x + r.left, y: p.y + r.top };
      }, ids.A);
      await page.mouse.click(pt.x, pt.y);
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'image').length === 2 &&
            HyperFig.selected.size === 0 &&
            document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
        ),
        'no-selection mode applies one clicked object and stays ready'
      );
      await page.evaluate((id) => {
        setTool('select');
        HyperFig.selected = new Set([id]);
        openContextMenu(350, 180, [id]);
      }, ids.A);
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Apply isometry' }).hover();
      await page.waitForTimeout(230);
      const entries = await page.locator('.ctx-submenu .ctx-item').allTextContents();
      assert(
        entries.some((x) => x.includes('T saved')) && entries.includes('New isometry'),
        'context menu lists saved isometries and New isometry: ' + JSON.stringify(entries)
      );
      await page
        .locator('.ctx-submenu .ctx-item')
        .getByText('New isometry', { exact: true })
        .click();
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'newIsometry',
        'context New isometry opens the step creator'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('generated toolbar icons are actually rendered and model glyphs stay geometrically distinct', async () => {
    const generated = spawnSync(process.execPath, ['scripts/generate-icons.mjs', '--check'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120000,
    });
    assert(generated.status === 0, generated.stderr || generated.stdout);
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const canonical = (body) =>
          new DOMParser().parseFromString(
            `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`,
            'image/svg+xml'
          ).documentElement.innerHTML;
        const mismatches = Object.entries(GENERATED_ICONS)
          .filter(([key, body]) => {
            if (!TOOLS.some(([id]) => id === key)) return false;
            const icon = document.querySelector(`[data-tool="${key}"] svg`);
            return !icon || canonical(icon.innerHTML) !== canonical(body);
          })
          .map(([key]) => key);
        const read = (id) =>
          [...document.querySelectorAll(`#${id} path.st`)].map((e) => e.getAttribute('d'));
        return {
          mismatches,
          disk: read('modelDisk'),
          klein: read('modelKlein'),
          half: [...document.querySelectorAll('#modelHalf path')]
            .filter((e) => !e.getAttribute('d').includes('h12.4'))
            .map((e) => e.getAttribute('d')),
        };
      });
      assert(
        !out.mismatches.length,
        'rendered icons differ from their generated definitions: ' + out.mismatches.join(', ')
      );
      const coords = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0])),
        pairs = (d) => {
          const n = coords(d),
            out = [];
          for (let i = 0; i < n.length; i += 2) out.push([n[i], n[i + 1]]);
          return out;
        };
      const deviation = (d, chord = false) => {
        const p = pairs(d),
          a = p[0],
          b = p.at(-1),
          dx = b[0] - a[0],
          dy = b[1] - a[1];
        return Math.max(
          ...p.map((q) => Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / Math.hypot(dx, dy))
        );
      };
      for (const d of out.disk)
        assert(deviation(d) > 0.3, 'Disk geodesic must be visibly curved at 18 px: ' + d);
      for (const d of out.klein)
        assert(deviation(d) < 0.02, 'Klein icon is not a straight chord: ' + d);
      assert(
        out.half.length === 2 &&
          out.half.every((d) => !d.includes('Infinity') && !d.includes('NaN')),
        'finite half-plane glyphs'
      );
      for (const d of out.half) {
        const p = pairs(d);
        assert(
          p.some(([x, y]) => Math.abs(y - 12) < 0.11),
          'half-plane arc meets the drawn axis: ' + d
        );
        assert(
          new Set(p.map(([x]) => x.toFixed(2))).size > 3 && Math.min(...p.map(([x, y]) => y)) < 11,
          'half-plane geodesic is a visible semicircle, not a vertical ray: ' + d
        );
      }
      await page.goto('file://' + path.join(root, 'docs.html'));
      const review = await page.evaluate(() => ({
        cards: [...document.querySelectorAll('#tools-icons .icon-card')].every((card) => {
          const icons = card.querySelectorAll('.tool-icon');
          return (
            icons.length === 2 &&
            icons[0].getBoundingClientRect().width === 18 &&
            icons[1].getBoundingClientRect().width === 64
          );
        }),
        models: [...document.querySelectorAll('.model-icon-compare svg')].map((svg) => ({
          width: svg.getBoundingClientRect().width,
          main: [...svg.querySelectorAll('path.st:not(.thin)')].map(
            (path) => getComputedStyle(path).strokeWidth
          ),
        })),
      }));
      assert(review.cards, 'docs review sheet pairs 18 px and 64 px icons');
      assert(
        review.models.length === 4 &&
          review.models.every(
            (m) =>
              m.width === 18 && m.main.length === 2 && m.main.every((w) => parseFloat(w) >= 1.3)
          ),
        'all four model icons have two main-weight strokes at 18 px: ' +
          JSON.stringify(review.models)
      );
      const bounded = await page
        .locator('#tools-icons svg.tool-icon:not(.large-icon)')
        .evaluateAll((svgs) =>
          svgs.flatMap((svg) => {
            const width = svg.getBoundingClientRect().width;
            return [...svg.children].flatMap((child) => {
              const b = child.getBBox(),
                style = getComputedStyle(child),
                padding = style.stroke === 'none' ? 0 : (parseFloat(style.strokeWidth) || 0) / 2;
              if (width !== 18) return [['bad-width', width]];
              if (child.getBoundingClientRect().width === 0) return [];
              return b.x - padding >= 0.4 &&
                b.y - padding >= 0.4 &&
                b.x + b.width + padding <= 15.6 &&
                b.y + b.height + padding <= 15.6
                ? []
                : [
                    [
                      svg.closest('.icon-card').textContent,
                      child.outerHTML,
                      b.x - padding,
                      b.y - padding,
                      b.x + b.width + padding,
                      b.y + b.height + padding,
                    ],
                  ];
            });
          })
        );
      assert(
        !bounded.length,
        'every icon stroke has padding at the real 18 px size: ' + JSON.stringify(bounded)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('ideal-point tools snap to the boundary and horocyclic defaults use the disk centre', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const canvasPoint = async (z, inset = 0) =>
        page.evaluate(
          ([z, inset]) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(H.C(...z));
            return { x: r.left + p.x - inset, y: r.top + p.y };
          },
          [z, inset]
        );
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => {
        setToolOptionsOpen(true);
        fitView();
      });
      await page.selectOption('#gridMode', 'horocyclic');
      await waitForInteraction(page);
      let pt = await canvasPoint([1, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => steps.length === 1 && objectById(steps[0])?.ideal);
      const first = await page.evaluate(() => ({
        ideal: objectById(steps[0]).ideal,
        abs: H.abs(resolve(steps[0]).point),
        hint: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        first.ideal && Math.abs(first.abs - 1) < 1e-10,
        'exact boundary click creates an ideal point: ' + JSON.stringify(first)
      );
      assert(
        first.hint ===
          'Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.',
        'next-click instruction: ' + first.hint
      );
      pt = await canvasPoint([1, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const grid = await page.evaluate(() => {
        const fr = window.HyperFig,
          g = fr.state.objects.find((o) => o.type === 'coordinateGrid'),
          p = objectById(g.parents[0]),
          r = resolve(g.id),
          finite = (z) => z && Number.isFinite(z.x) && Number.isFinite(z.y);
        return {
          parents: g.parents,
          ideal: p.ideal,
          base: r.level,
          horocycles: r.items.filter((item) => item.kind === 'horocycle').length,
          geodesics: r.items.filter((item) => item.kind === 'geodesic').length,
          finite: r.items.every((item) =>
            item.kind === 'horocycle'
              ? finite(item.horocycle.center) && Number.isFinite(item.horocycle.radius)
              : item.kind === 'geodesic'
                ? item.geo.endpoints.every(finite)
                : true
          ),
        };
      });
      assert(
        grid.parents.length === 1 &&
          grid.ideal &&
          grid.finite &&
          grid.horocycles > 0 &&
          grid.geodesics > 0,
        'two exact right-edge clicks produce finite horocycles and geodesics through the centre: ' +
          JSON.stringify(grid)
      );
      await page.evaluate(() => {
        setTool('horocycle');
        fitView();
      });
      await waitForInteraction(page);
      pt = await canvasPoint([1, 0], 3);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => steps.length === 1 && objectById(steps[0])?.ideal);
      pt = await canvasPoint([0, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'horocycle'));
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'horocycle'),
            h = resolve(o.id).horocycle;
          return (
            objectById(o.parents[0]).ideal &&
            Number.isFinite(h.center.x) &&
            Number.isFinite(h.center.y) &&
            Number.isFinite(h.radius)
          );
        }),
        'plain horocycle also accepts the nearby ideal point and a finite base point'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('HyperFig globals preserve HyperDraw aliases, old JSON tags load, and new saves and SVG exports say HyperFig', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const result = await page.evaluate(() => {
        if (window.HyperDraw !== window.HyperFig || window.HyperDrawApp !== window.HyperFigApp)
          throw Error('legacy JS globals are not aliases');
        HyperFig.constructPoint({ x: 0, y: 0 }, false, true);
        const legacy = window.HyperFigApp.getScene();
        legacy.format = 'HyperDraw';
        legacy.app = 'HyperDraw';
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        legacy.format = 'HyperFig';
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const saved = JSON.parse(saveText());
        return {
          savedFormat: saved.format,
          savedApp: saved.app,
          svg: window.HyperFig.exportSVG(),
          tex: window.HyperFig.exportTikZ(),
          title: document.title,
          header: document.querySelector('.brand').textContent,
        };
      });
      assert(
        result.savedFormat === 'HyperFig' && result.savedApp === 'HyperFig',
        'new scene tags: ' + result.savedFormat + ' / ' + result.savedApp
      );
      assert(
        result.title.includes('HyperFig') && result.header === 'HyperFig',
        'renamed browser title/header'
      );
      assert(
        result.svg.includes('data-generator="HyperFig 1.1.0"') &&
          result.svg.includes('<metadata>Generated by HyperFig 1.1.0</metadata>'),
        'SVG application metadata missing'
      );
      assert(
        result.tex.includes('% HyperFig') &&
          (result.tex.includes('\\newcommand{\\hypPoint}') ||
            result.tex.includes('\\providecommand{\\hypPoint}')),
        'HyperFig export keeps hyp macros'
      );
      for (const output of [result.svg, result.tex])
        assert(!/HyperDraw|hyperdraw/i.test(output), 'legacy name leaked into an export');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('old HyperDraw localStorage keys migrate once to theme, boundary, margin, and TikZ choices', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        localStorage.removeItem('hyperfig.theme');
        localStorage.removeItem('hyperfig.exportOptions');
        localStorage.removeItem('hyperfig.tikzExport');
        localStorage.setItem('hyperdraw.theme', 'dark');
        localStorage.setItem(
          'hyperdraw.exportOptions',
          JSON.stringify({ boundary: false, margin: '3mm', svgMarginPx: 31 })
        );
        localStorage.setItem(
          'hyperdraw.tikzExport',
          JSON.stringify({ output: 'picture', macros: 'sty', size: 'width', width: '9cm' })
        );
      });
      await page.reload();
      await page.waitForTimeout(400);
      const migrated = await page.evaluate(() => ({
        oldKeys: ['hyperdraw.theme', 'hyperdraw.exportOptions', 'hyperdraw.tikzExport'].map((k) =>
          localStorage.getItem(k)
        ),
        theme: localStorage.getItem('hyperfig.theme'),
        exportOptions: JSON.parse(localStorage.getItem('hyperfig.exportOptions')),
        tikz: JSON.parse(localStorage.getItem('hyperfig.tikzExport')),
        stateTheme: window.HyperFig.state.theme,
      }));
      assert(
        migrated.oldKeys.every((v) => v === null),
        'legacy keys were not removed: ' + JSON.stringify(migrated.oldKeys)
      );
      assert(
        migrated.theme === 'dark' && migrated.stateTheme === 'dark',
        'old theme survived and applies'
      );
      assert(
        migrated.exportOptions.boundary === false &&
          migrated.exportOptions.margin === '3mm' &&
          migrated.exportOptions.svgMarginPx === 31,
        'boundary or margin migration failed'
      );
      await page.click('#menuBtn-export');
      await page.click('#tikzBtn');
      const options = await page.evaluate(() => ({
        output: tikzOutput.value,
        macros: tikzMacros.value,
        size: tikzSize.value,
        width: tikzWidth.value,
        boundary: tikzBoundary.checked,
        margin: tikzMargin.value,
      }));
      assert(
        options.output === 'picture' &&
          options.macros === 'sty' &&
          options.size === 'width' &&
          options.width === '9cm' &&
          !options.boundary &&
          options.margin === '3mm',
        'remembered export choices: ' + JSON.stringify(options)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('angle marks keep default and per-angle paper radii in SVG, natural and 8cm TikZ', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const scene = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          D = fr.constructPoint(H.C(0, 0.4)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          m = fr.newObject('measure', {
            parents: [g.id, h.id],
            mode: 'angle',
            show: true,
            rightAngleMark: 'arc',
          });
        fr.commit();
        fr.render();
        const capture = () => {
          const ann = annotationItems(m, 'disk', false).find((it) => it.kind === 'angleArc'),
            p = ann.points[0],
            v = ann.vertex,
            lp = annotationItems(m, 'disk', true).find((it) => it.kind === 'label').point;
          return {
            svgRadius: Math.hypot(p.x - v.x, p.y - v.y) * fr.state.view.scale,
            labelRadius: Math.hypot(lp.x - v.x, lp.y - v.y),
            placementRadius: m.labelPlacement?.radius,
            placementArcRadius: m.labelPlacement?.arcRadius,
            arcRadius: measureData(m).arcRadius,
            admissibility: measurementPlacementReport(m, measureData(m), 'disk'),
            natural: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            wide: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: true,
            }).tex,
          };
        };
        const initial = capture();
        m.arcRadius = 12;
        fr.commit();
        fr.render();
        return {
          initial,
          custom: capture(),
          saved: JSON.parse(saveText()).objects.find((o) => o.id === m.id).arcRadius,
        };
      });
      close(
        scene.initial.svgRadius,
        (0.2 * 3 * 96) / 2.54,
        1e-8,
        'default SVG radius is 6mm in CSS pixels'
      );
      close(
        scene.initial.labelRadius,
        scene.initial.placementRadius + scene.initial.arcRadius - scene.initial.placementArcRadius,
        1e-10,
        'default label uses its stored placement radius'
      );
      assert(
        scene.initial.admissibility?.admissible,
        'default label stays on-canvas within 25 px of the 6mm arc'
      );
      close(
        scene.custom.svgRadius,
        (0.4 * 3 * 96) / 2.54,
        1e-8,
        'custom SVG radius is 12mm in CSS pixels'
      );
      close(
        scene.custom.labelRadius,
        scene.custom.placementRadius + scene.custom.arcRadius - scene.custom.placementArcRadius,
        1e-10,
        'custom label uses its replaced placement radius'
      );
      assert(
        scene.custom.admissibility?.admissible,
        'custom label is re-placed on-canvas within 25 px of the 12mm arc'
      );
      assert(scene.saved === 12, 'arcRadius is saved on the angle measurement');
      if (latexCheck.status === 0) {
        for (const [size, mm] of [
          ['default', 6],
          ['custom', 12],
        ]) {
          const src = size === 'default' ? scene.initial : scene.custom;
          compileTikZ('hyperfig-angle-' + size + '-natural', src.natural, true);
          compileTikZ('hyperfig-angle-' + size + '-width', src.wide, true);
        }
        const radius = (name) => {
          const pdf = testFile(name + '.pdf'),
            svgPath = testFile(name + '.svg'),
            r = spawnSync('pdftocairo', ['-svg', pdf, svgPath], { encoding: 'utf8' });
          assert(r.status === 0, r.stderr);
          const svg = fs.readFileSync(svgPath, 'utf8'),
            paths = [...svg.matchAll(/<path\b[^>]*>/g)]
              .map((m) => m[0])
              .filter(
                (t) =>
                  t.includes('transform="matrix(') &&
                  t.includes(' d="') &&
                  !t.includes('clip-rule') &&
                  t.includes('stroke-linecap="round"')
              );
          assert(paths.length >= 2, name + ': angle path missing');
          const tag = paths.at(-1),
            m = /matrix\(([^)]+)\)/.exec(tag),
            nums = m[1].split(/[, ]+/).filter(Boolean).map(Number),
            p = /\sd="M ([\d.-]+) ([\d.-]+)/.exec(tag);
          assert(p, tag);
          return Math.hypot(
            nums[0] * Number(p[1]) + nums[2] * Number(p[2]),
            nums[1] * Number(p[1]) + nums[3] * Number(p[2])
          );
        };
        for (const [size, mm] of [
          ['default', 6],
          ['custom', 12],
        ]) {
          const a = radius('hyperfig-angle-' + size + '-natural'),
            b = radius('hyperfig-angle-' + size + '-width');
          close(a, (mm * 72) / 25.4, 0.15, size + ' natural paper radius in pt');
          close(b, a, a * 0.03, size + ' 8cm paper radius in pt');
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
