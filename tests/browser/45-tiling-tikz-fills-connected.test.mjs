import { useCoronas } from '../lib/harness.mjs';
import { C, H, assert, close, geo, launchPage, root, spawnSync, test, testDirectory, testFile, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('tiling TikZ fills use connected paths and both custom colours in source, SVG and rendered PDF', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.newObject('triangleTiling', {
          p: 2,
          q: 3,
          r: 7,
          layers: 2,
          colouring: 'checkerboard',
          draw: 'triangles',
          override: {
            color: '#123456',
            fill: 'light',
            fillColor: '#1769aa',
            fillOpacity: 0.16,
            secondFill: '#e08a1e',
            secondFillOpacity: 0.24,
          },
        });
        fr.commit();
        fr.render();
        window.confirm = () => false;
        const items = fr.exportItems();
        return {
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          fills: items
            .filter((x) => x.kind === 'tilePolygon' && x.filled)
            .map((x) => ({ role: x.tilingFill, colour: x.fillColor, opacity: x.fillOpacity })),
        };
      });
      assert(
        out.fills.length === 112 &&
          out.fills.filter(
            (x) => x.role === 'first' && x.colour === '#1769aa' && x.opacity === 0.16
          ).length === 56 &&
          out.fills.filter(
            (x) => x.role === 'second' && x.colour === '#e08a1e' && x.opacity === 0.24
          ).length === 56,
        'both fill items are exported'
      );
      const fills = [...out.tex.matchAll(/\\fill\[[^\n]*\]([\s\S]*?-- cycle;)/g)];
      assert(fills.length === 112, 'one fill command per triangle');
      for (const m of fills) {
        assert(m[0].trimEnd().endsWith('-- cycle;'), 'tile is closed');
        assert(
          (m[0].match(/\\(?:fill|draw)\[/g) || []).length === 1,
          'each fill is one connected path: ' + m[0]
        );
      }
      assert(
        (
          out.tex.match(
            /\\definecolor\{hypLn\}\{RGB\}\{23,105,170\}\n(?:[ \t]*%[^\n]*\n)?[ \t]*\\fill\[hypLn,fill opacity=0\.16\]/g
          ) || []
        ).length === 56,
        'first fill colour is defined immediately before each filled path'
      );
      assert(
        (
          out.tex.match(
            /\\definecolor\{hypLn\}\{RGB\}\{224,138,30\}\n(?:[ \t]*%[^\n]*\n)?[ \t]*\\fill\[hypLn,fill opacity=0\.24\]/g
          ) || []
        ).length === 56,
        'second fill colour is defined immediately before each filled path'
      );
      assert(
        (out.svg.match(/fill="#1769aa" fill-opacity="0\.16"/g) || []).length === 1,
        'first SVG fill colour is preserved on the batched path'
      );
      assert(
        (out.svg.match(/fill="#e08a1e" fill-opacity="0\.24"/g) || []).length === 1,
        'second SVG fill colour is preserved on the batched path'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-r43-two-fills', out.tex);
        const raster = spawnSync(
          'pdftoppm',
          [
            '-r',
            '108',
            '-singlefile',
            '-png',
            'hyperfig-r43-two-fills.pdf',
            'hyperfig-r43-two-fills',
          ],
          { cwd: testDirectory(), encoding: 'utf8' }
        );
        assert(raster.status === 0, 'render filled PDF to PNG: ' + raster.stderr);
        const sampled = spawnSync(
          'python3',
          [
            '-c',
            `from PIL import Image\nfrom collections import Counter\nimport json\nim=Image.open(${JSON.stringify(testFile('hyperfig-r43-two-fills.png'))}).convert('RGB');h=Counter(im.getdata());print(json.dumps({'blue':h[(218,231,241)],'orange':h[(248,227,201)],'stroke':h[(18,52,86)]}))`,
          ],
          { cwd: root, encoding: 'utf8' }
        );
        assert(sampled.status === 0, sampled.stderr);
        const counts = JSON.parse(sampled.stdout);
        assert(
          counts.blue > 100 && counts.orange > 100 && counts.stroke > 0,
          'rendered PDF contains both fill colours and independent stroke: ' + sampled.stdout
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('triangle tilings use two independent fills in inspector, canvas, SVG, compiled TikZ, swap and legacy JSON', async () => {
    const { browser, page, errors } = await launchPage();
    const change = async (id, value) =>
      page.locator('#' + id).evaluate((el, value) => {
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    try {
      const defaults = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.newObject('triangleTiling', {
            p: 2,
            q: 4,
            r: 5,
            layers: 2,
            colouring: 'checkerboard',
            draw: 'triangles',
          });
        fr.selected = new Set([o.id]);
        fr.commit();
        fr.render();
        fr.updateInspector();
        return {
          legacy: saveText(),
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
        };
      });
      assert(
        defaults.tiles.length === 2 &&
          defaults.tiles.every((t) =>
            t.role === 'first'
              ? t.fill === '#000000' && t.opacity === '0.16'
              : t.role === 'second' && t.fill === 'none'
          ),
        'legacy checkerboard appearance: ' + JSON.stringify(defaults.tiles.slice(0, 4))
      );
      for (const id of [
        'ovFill',
        'ovFillColor',
        'ovFillOpacity',
        'ovSecondFill',
        'ovSecondFillColor',
        'ovSecondFillOpacity',
      ])
        assert((await page.locator('#' + id).count()) === 1, 'tiling inspector control ' + id);
      await page.selectOption('#ovFill', 'light');
      await change('ovFillColor', '#ff0000');
      await change('ovFillOpacity', '0.25');
      await page.selectOption('#ovSecondFill', 'light');
      await change('ovSecondFillColor', '#0000ff');
      await change('ovSecondFillOpacity', '0.40');
      await change('ovColor', '#102030');
      const custom = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        fr.render();
        fr.updateInspector();
        window.confirm = () => false;
        const items = fr.exportItems();
        return {
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
          strokes: [...document.querySelectorAll('.tiling-edge')].map((e) =>
            e.getAttribute('stroke')
          ),
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          saved: saveText(),
          fills: items
            .filter((x) => x.kind === 'tilePolygon' && x.filled)
            .map((x) => ({ role: x.tilingFill, colour: x.fillColor, opacity: x.fillOpacity })),
          controls: Object.fromEntries(
            ['ovFillColor', 'ovFillOpacity', 'ovSecondFillColor', 'ovSecondFillOpacity'].map(
              (id) => [id, document.getElementById(id).value]
            )
          ),
        };
      });
      assert(
        custom.controls.ovFillColor === '#ff0000' &&
          custom.controls.ovFillOpacity === '0.25' &&
          custom.controls.ovSecondFillColor === '#0000ff' &&
          custom.controls.ovSecondFillOpacity === '0.40',
        'inspector values: ' + JSON.stringify(custom.controls)
      );
      assert(
        custom.fills.length === 110,
        'all triangle halves have a fill with two colours enabled'
      );
      for (const [role, colour, opacity] of [
        ['first', '#ff0000', 0.25],
        ['second', '#0000ff', 0.4],
      ]) {
        assert(
          custom.tiles.filter((t) => t.role === role).length === 1 &&
            custom.tiles
              .filter((t) => t.role === role)
              .every((t) => t.fill === colour && t.opacity === String(opacity)),
          role + ' canvas fill'
        );
        assert(
          custom.fills.filter((t) => t.role === role).length === 55 &&
            custom.fills
              .filter((t) => t.role === role)
              .every((t) => t.colour === colour && t.opacity === opacity),
          role + ' export-item fill'
        );
        assert(
          (custom.svg.match(new RegExp(`fill="${colour}" fill-opacity="${opacity}"`, 'g')) || [])
            .length === 1,
          role + ' SVG fill colour and opacity on the batched path'
        );
      }
      assert(
        custom.strokes.length > 0 && custom.strokes.every((c) => c === '#102030'),
        'stroke colour is independent of both fills'
      );
      assert(
        (custom.tex.match(/\\fill\[red,fill opacity=0\.25\]/g) || []).length === 55,
        'TikZ first fill colour and opacity'
      );
      assert(
        (custom.tex.match(/\\fill\[blue,fill opacity=0\.4\]/g) || []).length === 55,
        'TikZ second fill colour and opacity'
      );
      assert(
        (custom.tex.match(/\\definecolor\{hypLn\}\{RGB\}\{16,32,48\}/g) || []).length > 0,
        'TikZ keeps the independent stroke colour'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-tiling-two-fills', custom.tex);
      const swapped = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.shadeABC = true;
        fr.render();
        window.confirm = () => false;
        return {
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
          svg: fr.exportSVG(),
        };
      });
      for (let i = 0; i < custom.tiles.length; i++) {
        const expected =
          custom.tiles[i].role === 'first'
            ? ['#0000ff', '0.4', 'second']
            : ['#ff0000', '0.25', 'first'];
        assert(
          [swapped.tiles[i].fill, swapped.tiles[i].opacity, swapped.tiles[i].role].join('|') ===
            expected.join('|'),
          'shade ABC swaps halves at tile ' + i
        );
      }
      assert(
        swapped.svg.includes('data-tiling-fill="first"') &&
          swapped.svg.includes('data-tiling-fill="second"'),
        'SVG retains swapped fill roles'
      );
      const none = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.colouring = 'outline';
        fr.render();
        return {
          fills: [...document.querySelectorAll('.tiling-tile')].map((e) => e.getAttribute('fill')),
          exported: fr.exportItems().filter((x) => x.kind === 'tilePolygon' && x.filled).length,
        };
      });
      assert(
        none.fills.every((x) => x === 'none') && none.exported === 0,
        'Colouring none removes both fills on canvas and in exports'
      );
      const polygons = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.colouring = 'checkerboard';
        o.shadeABC = false;
        o.draw = 'polygons';
        fr.render();
        const r = fr.resolve(o.id),
          first = {
            roles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
              kind: e.dataset.tileKind,
              role: e.dataset.tilingFill,
              fill: e.getAttribute('fill'),
            })),
            edges: document.querySelectorAll('.tiling-edge').length,
            bipartite:
              HyperGeometry.bipartiteTileColours(r.tiling.polygons.map((x) => x.points)) !== null,
          };
        o.draw = 'both';
        fr.render();
        return { ...first, bothEdges: document.querySelectorAll('.tiling-edge').length };
      });
      assert(
        polygons.bipartite &&
          polygons.roles.some(
            (x) => x.kind === 'polygon' && x.role === 'first' && x.fill === '#ff0000'
          ) &&
          polygons.roles.some(
            (x) => x.kind === 'polygon' && x.role === 'second' && x.fill === '#0000ff'
          ),
        'bipartite r-polygons alternate both fills'
      );
      assert(
        polygons.edges > 0 && polygons.bothEdges > polygons.edges,
        'r-polygon outlines remain in polygon-only and both modes'
      );
      const odd = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.p = 2;
        o.q = 3;
        o.r = 7;
        o.draw = 'polygons';
        fr.render();
        const r = fr.resolve(o.id);
        return {
          bipartite: HyperGeometry.bipartiteTileColours(r.tiling.polygons.map((x) => x.points)),
          fills: [...document.querySelectorAll('.tiling-tile')].map((e) => e.getAttribute('fill')),
          edges: document.querySelectorAll('.tiling-edge').length,
        };
      });
      assert(
        odd.bipartite === null &&
          odd.fills.length > 0 &&
          odd.fills.every((x) => x === 'none') &&
          odd.edges > 0,
        'non-bipartite polygons keep outlines and have no fills'
      );
      const roundtrip = await page.evaluate(
        ({ saved, legacy }) => {
          const fr = window.HyperFig;
          HyperFigApp.loadScene(saved);
          fr.render();
          const o = fr.state.objects[0],
            savedOverride = { ...o.override };
          HyperFigApp.loadScene(legacy);
          fr.render();
          return {
            savedOverride,
            oldOverride: fr.state.objects[0].override || null,
            oldTiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
              fill: e.getAttribute('fill'),
              opacity: e.getAttribute('fill-opacity'),
              role: e.dataset.tilingFill,
            })),
          };
        },
        { saved: custom.saved, legacy: defaults.legacy }
      );
      assert(
        roundtrip.savedOverride.fillColor === '#ff0000' &&
          roundtrip.savedOverride.secondFill === '#0000ff' &&
          roundtrip.savedOverride.secondFillOpacity === 0.4,
        'both custom fills survive scene JSON'
      );
      assert(
        roundtrip.oldOverride === null &&
          roundtrip.oldTiles.every((t) =>
            t.role === 'first'
              ? t.fill === '#000000' && t.opacity === '0.16'
              : t.role === 'second' && t.fill === 'none'
          ),
        'old JSON loads with line-colour first fill and no second fill'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('tiling tool preserves input order and R, rejects invalid input without placing an object, and loads legacy depth', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        window.prompt = () => {
          throw Error('prompt() must not be used');
        };
      });
      await page.click('[data-tool="tiling"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('#tilingTrianglesMode');
      await page.fill('#triP', '2');
      await page.fill('#triQ', '3');
      await page.fill('#triR', '6');
      await useCoronas(page, true);
      await page.fill('#triLayers', '1');
      assert(
        (await page.textContent('#triCount')).includes('1/p'),
        '(2,3,6) is rejected inline by exact integer validation'
      );
      await page.mouse.click(400, 300);
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () =>
            window.HyperFig.state.objects.filter((x) => x.type === 'triangleTiling').length === 0
        ),
        'rejected canvas construction placed an object'
      );
      await page.fill('#triP', '2');
      await page.fill('#triQ', '5');
      await page.fill('#triR', '4');
      assert(
        (await page.textContent('#triCount')).startsWith('8 triangles'),
        'initial 2R triangle count follows entered R'
      );
      await page.mouse.click(400, 300);
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'triangleTiling')
      );
      let obj = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'triangleTiling'),
          t = fr.resolve(o.id).tiling;
        return { ...o, vertices: t.polygons[0].points.length, resolvedR: t.r };
      });
      assert(
        H.evalExpr(obj.p) === 2 &&
          H.evalExpr(obj.q) === 5 &&
          H.evalExpr(obj.r) === 4 &&
          H.evalExpr(obj.layers) === 1 &&
          obj.resolvedR === 4 &&
          obj.vertices === 4,
        'canvas construction preserves p,q,r and requested polygon family: ' + JSON.stringify(obj)
      );
      assert(
        (await page.inputValue('#triP')) === '2' &&
          (await page.inputValue('#triQ')) === '5' &&
          (await page.inputValue('#triR')) === '4',
        'inputs are not sorted after construction'
      );
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTrianglesMode');
      await page.fill('#triP', '3');
      await page.fill('#triQ', '3');
      await page.fill('#triR', '3');
      assert(
        (await page.textContent('#triCount')).includes('1/p'),
        'non-hyperbolic triangle rejected inline'
      );
      await page.fill('#triP', '5');
      await page.fill('#triQ', '5');
      await page.fill('#triR', '5');
      await page.fill('#triLayers', '5');
      assert(
        (await page.textContent('#triCount')).includes('200,000'),
        'triangle cap shown inline'
      );
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTessellationMode');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#tessP', '3');
      await page.fill('#tessQ', '7');
      await useCoronas(page);
      await page.fill('#tessLayers', '4');
      assert(
        (await page.textContent('#tessCount')).startsWith('181 polygons'),
        'q>p geometric BFS polygon count'
      );
      const legacy = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.newObject('tessellation', { p: 7, q: 3, depth: 0 });
        fr.commit();
        return {
          depth: o.depth,
          layers: o.layers ?? null,
          count: fr.resolve(o.id).tessellation.polygons.length,
        };
      });
      assert(
        legacy.depth === 0 && legacy.layers === null && legacy.count === 1,
        'old depth object uses old renderer: ' + JSON.stringify(legacy)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('the context menu does not move the app layout', async () => {
    const { browser, page } = await launchPage();
    try {
      const boxes = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#app > *')]
            .filter((e) => e.id !== 'contextMenu')
            .map((e) => {
              const r = e.getBoundingClientRect();
              return [
                e.id || e.tagName,
                Math.round(r.width),
                Math.round(r.height),
                Math.round(r.left),
                Math.round(r.top),
              ].join(':');
            })
        );
      const before = await boxes();
      const ids = await scene(page);
      await page.evaluate(({ ids }) => window.HyperFig.openContextMenu(300, 200, [ids.geodesic]), {
        ids,
      });
      const after = await boxes();
      assert(JSON.stringify(before) === JSON.stringify(after), JSON.stringify({ before, after }));
    } finally {
      await browser.close();
    }
  });

test('tool and header icons keep visible outlines and descriptive tooltips in both themes', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const theme of ['light', 'dark']) {
        const result = await page.evaluate((theme) => {
          const fr = window.HyperFig;
          fr.state.theme = theme;
          fr.syncUI();
          const failures = [];
          for (const b of document.querySelectorAll('#tools [data-tool]')) {
            b.focus();
            const id = b.dataset.tool,
              text = document.getElementById('toolTip').textContent,
              key = SHORTCUTS[id];
            if (!text.includes(b.dataset.toolName) || !text.includes(HINTS[id]))
              failures.push(`${id}: ${text}`);
            if (key && !document.getElementById('toolTip').querySelector('kbd'))
              failures.push(`${id}: shortcut hidden`);
          }
          for (const b of document.querySelectorAll('.iconact[data-description]')) {
            b.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
            const text = document.getElementById('toolTip').textContent;
            if (!text.includes(b.dataset.tip) || !text.includes(b.dataset.description))
              failures.push(`${b.id}: ${text}`);
          }
          const paint = [...document.querySelectorAll('#tools svg.icon,header svg.icon')].every(
            (svg) => {
              const outlines = [...svg.querySelectorAll('.st')].every((e) => {
                const s = getComputedStyle(e);
                return s.fill === 'none' && s.stroke !== 'none' && parseFloat(s.strokeWidth) > 0;
              });
              const fills = [...svg.querySelectorAll('.sf')].every((e) => {
                const s = getComputedStyle(e);
                return s.fill !== 'none' && s.stroke === 'none';
              });
              return outlines && fills;
            }
          );
          return {
            failures,
            paint,
            colour: getComputedStyle(document.querySelector('#tools .tool')).color,
          };
        }, theme);
        assert(result.paint, `${theme}: an icon falls back to a filled or unstroked path`);
        assert(!result.failures.length, `${theme}: ${result.failures.join(' | ')}`);
      }
      for (const [key, id] of [
        ['b', 'bisector'],
        ['e', 'perpendicular'],
        ['f', 'reflect'],
        ['s', 'translate'],
      ]) {
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press(key);
        await page.waitForFunction(
          (id) => document.getElementById('toolStrip').dataset.tool === id,
          id
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('tool options have no horizontal overflow at 1280x800 for any tool', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const tools = await page
        .locator('#tools [data-tool]')
        .evaluateAll((buttons) => buttons.map((b) => b.dataset.tool));
      for (const id of tools) {
        await page.click(`[data-tool="${id}"]`);
        await page.waitForFunction(
          (id) => document.getElementById('toolStrip').dataset.tool === id,
          id
        );
        const result = await page.evaluate(() => {
          const strip = document.getElementById('toolStrip'),
            rect = strip.getBoundingClientRect(),
            controls = [...strip.querySelectorAll('input,select,.tilecount')].filter(
              (e) => e.getClientRects().length && !e.closest('[hidden]')
            ),
            bounds = controls.map((e) => {
              const r = e.getBoundingClientRect();
              return { tag: e.id || e.tagName, left: r.left, right: r.right };
            });
          return {
            client: strip.clientWidth,
            scroll: strip.scrollWidth,
            rect: [rect.left, rect.right],
            bounds,
          };
        });
        assert(
          result.scroll <= result.client + 1,
          `${id}: strip overflows (${result.scroll} > ${result.client}): ${JSON.stringify(result)}`
        );
        for (const b of result.bounds)
          assert(
            b.left >= result.rect[0] - 1 && b.right <= result.rect[1] + 1,
            `${id}: control ${b.tag} is cut off: ${JSON.stringify(b)}`
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('R activates Measure, T activates Text, and M still cycles models', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.keyboard.press('r');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'measure'
      );
      assert(
        (await page.getAttribute('[data-tool="measure"]', 'aria-pressed')) === 'true',
        'R did not activate Measure'
      );
      await page.keyboard.press('t');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'text'
      );
      assert(
        (await page.getAttribute('[data-tool="text"]', 'aria-pressed')) === 'true',
        'T did not activate Text'
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Click anywhere to place text'),
        'Text status hint'
      );
      await page.keyboard.press('m');
      await page.waitForFunction(() => window.HyperFig.state.view.model === 'halfplane');
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'text',
        'M must not change the active tool'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('boundary-off crop covers every exported point and label anchor, and compiled PDFs keep A, B, C', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      await page.evaluate(() => document.fonts.ready);
      for (const model of ['disk', 'halfplane', 'klein']) {
        const result = await page.evaluate((model) => {
          fitView();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.styles = clonePreset('paper');
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          const A = fr.constructPoint(HyperGeometry.C(-0.007, 0.274)),
            B = fr.constructPoint(HyperGeometry.C(-0.245, -0.262)),
            D = fr.constructPoint(HyperGeometry.C(0.249, -0.262));
          for (const [o, l] of [
            [A, 'A'],
            [B, 'B'],
            [D, 'C'],
          ])
            o.label = l;
          fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
          fr.commit();
          fr.render();
          exportPrefs.boundary = false;
          exportPrefs.svgMarginPx = (96 / 25.4) * 2;
          const coords = [];
          for (const it of fr.exportItems()) {
            if (it.point) coords.push(it.point);
            if (it.points) coords.push(...it.points);
            if (it.geo) coords.push(...it.geo.endpoints);
          }
          return {
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '2mm',
            }).tex,
            svg: exportSVG(),
            coords,
            screenCoords: coords.map(screenFromModel),
          };
        }, model);
        const corners = (result.tex.match(/-?\d+(?:\.\d+)?(?=\*3)/g) || []).map(
          (x) => Number(x) * 3
        );
        assert(corners.length === 4, model + ': crop coordinates not found');
        const [x0, y0, x1, y1] = corners;
        assert(result.coords.length > 2, 'coordinate samples available in ' + model);
        for (const p of result.coords)
          assert(
            p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1,
            `${model}: ${JSON.stringify(p)} outside crop ${corners}`
          );
        const view = (result.svg.match(/viewBox="([^"]+)"/) || [])[1].split(/\s+/).map(Number);
        for (const p of result.screenCoords)
          assert(
            p.x >= view[0] &&
              p.x <= view[0] + view[2] &&
              p.y >= view[1] &&
              p.y <= view[1] + view[3],
            `${model}: screen point ${JSON.stringify(p)} outside viewBox ${view}`
          );
        if (latexCheck.status === 0) {
          const pdf = compileTikZ('hyperfig-crop-placement-' + model, result.tex, true).pdf || null;
          const text = spawnSync(
            'pdftotext',
            [testFile('hyperfig-crop-placement-' + model + '.pdf'), '-'],
            { encoding: 'utf8' }
          ).stdout;
          for (const label of ['A', 'B', 'C'])
            assert(
              new RegExp('\\b' + label + '\\b').test(text),
              `${model}: label ${label} missing from PDF text`
            );
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('boundary-off SVG and TikZ crops use the full given margin in all three models', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      for (const model of ['disk', 'halfplane', 'klein']) {
        const result = await page.evaluate((model) => {
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.styles = clonePreset('paper');
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          const A = fr.constructPoint(HyperGeometry.C(-0.1, -0.1)),
            B = fr.constructPoint(HyperGeometry.C(0.15, -0.06)),
            D = fr.constructPoint(HyperGeometry.C(0.03, 0.17));
          A.label = 'A';
          fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
          fr.commit();
          fr.render();
          window.confirm = () => false;
          exportPrefs.boundary = false;
          saveExportPrefs();
          exportPrefs.svgMarginPx = (96 / 25.4) * 2;
          const box = exportContentBox(),
            ptPerModelUnit = (3 * 72) / 25.4,
            marginPt = (4 * 72) / 25.4;
          return {
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '2mm',
            }).tex,
            tex4mm: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '4mm',
            }).tex,
            svg: exportSVG(),
            box,
            ptPerModelUnit,
            marginPt,
            marginPx: exportPrefs.svgMarginPx,
          };
        }, model);
        const viewBox = (result.svg.match(/viewBox="([^"]+)"/) || [])[1] || '';
        const view = viewBox.split(/\s+/).map(Number);
        assert(
          view.length === 4 && view.every((non) => Number.isFinite(non)),
          'crop viewBox is numeric ' + model
        );
        assert(
          Math.abs(view[2] - (result.box.x1 - result.box.x0 + 2 * result.marginPx)) < 1e-7,
          'SVG crop width in ' + model
        );
        assert(
          Math.abs(view[3] - (result.box.y1 - result.box.y0 + 2 * result.marginPx)) < 1e-7,
          'SVG crop height in ' + model
        );
        assert(!result.tex.includes('/3\\relax'), model + ': margin was divided by the TikZ scale');
        if (latexCheck.status === 0) {
          const small = compileTikZ('hyperfig-crop-2mm-' + model, result.tex, true),
            large = compileTikZ('hyperfig-crop-4mm-' + model, result.tex4mm, true),
            increase = (4 * 72) / 25.4;
          assert(
            Math.abs(large.w - small.w - increase) < 0.5,
            `${model}: 2mm→4mm width margin grew by ${large.w - small.w} instead of ${increase}`
          );
          assert(
            Math.abs(large.h - small.h - increase) < 0.5,
            `${model}: 2mm→4mm height margin grew by ${large.h - small.h} instead of ${increase}`
          );
        }
        assert(
          result.tex.includes('\\pgfresetboundingbox') &&
            !result.tex.includes('\\draw[gray!55,line width=.4pt] (0,0) circle[radius=1]'),
          'no model-boundary path in TikZ'
        );
        const on = await page.evaluate(() => {
          exportPrefs.boundary = true;
          return {
            svg: exportSVG(),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            viewBox: '0 0 ' + size().w + ' ' + size().h,
          };
        });
        assert(
          (model === 'halfplane' ||
            on.tex.includes('\\draw[gray!55,line width=.4pt] (0,0) circle[radius=1]')) &&
            !on.tex.includes('\\pgfresetboundingbox'),
          'boundary-on TikZ is unchanged'
        );
        assert(
          on.svg.includes('viewBox="' + on.viewBox + '"') && on.svg.includes('data-boundary="1"'),
          'boundary-on SVG keeps original view and boundary'
        );
        // The next model creates its crop with the same boundary-off preference.
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
