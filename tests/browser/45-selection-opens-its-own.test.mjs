import { C, H, P, assert, close, fs, launchPage, test, waitForInteraction } from '../lib/harness.mjs';
import { M, compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('selection opens its own tab; the context strip shows the active tool only', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      // no active options with the select tool
      const start = await page.evaluate(() => ({
        empty: document.getElementById('toolStrip').classList.contains('empty'),
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        inspector: document.getElementById('inspector').textContent,
      }));
      assert(start.empty, 'the context strip is empty for the Select tool');
      assert(
        /Nothing selected/.test(start.inspector),
        'the Selection tab says so when nothing is selected'
      );
      // the strip shows the measure options alone when measuring, and the circle ones for the circle tool
      await page.click('[data-tool="measure"]');
      await page.waitForTimeout(120);
      const opts = await page.evaluate(() => ({
        hidden: document.getElementById('toolStrip').classList.contains('empty'),
        measure: document.querySelector('[data-options-for="measure"]').hidden,
        circle: document.querySelector('[data-options-for="circle"]').hidden,
        quantity: document.querySelector(
          '[data-options-for="circle atDistance hypercycle horocycle rotate translate ray"]'
        ).hidden,
      }));
      assert(
        opts.hidden === false && !opts.measure,
        'the Measure tool must show its options: ' + JSON.stringify(opts)
      );
      assert(opts.circle && opts.quantity, 'only the active tool has options in the strip');
      await page.click('[data-tool="circle"]');
      await page.waitForTimeout(120);
      assert(
        await page.evaluate(
          () =>
            !document.querySelector('[data-options-for="circle"]').hidden &&
            !document.getElementById('circleMode').closest('.optgroup').hidden
        ),
        'the circle construction belongs to the circle tool'
      );
      // selecting a geodesic opens the Selection tab, and another tab sticks afterwards
      const pt = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.3, 0.2)),
          B = fr.constructPoint(H.C(0.35, -0.1));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.selected = new Set([g.id]);
        fr.render();
        return g.id;
      });
      const tab = await page.evaluate(
        () => document.querySelector('.tab[aria-selected="true"]').dataset.tab
      );
      assert(tab === 'selection', 'selecting an object activates the Selection tab: ' + tab);
      assert(
        await page.evaluate(() => !document.getElementById('objectStyle')),
        'the Selection inspector has no duplicate default-style selectors'
      );
      await page.click('[data-tab="layers"]');
      await waitForInteraction(page);
      assert(
        (await page.evaluate(
          () => document.querySelector('.tab[aria-selected="true"]').dataset.tab
        )) === 'layers',
        'another tab stays open while the selection is kept'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('text objects: the tool creates LaTeX text, it pins and drags, and both exports carry it', async () => {
    const { browser, page, errors } = await launchPage();
    const external = [];
    try {
      await page.route(/^https?:\/\//, (r) => {
        external.push(r.request.url());
        return r.abort();
      });
      // real text creation at a canvas point (outside the disk is allowed), with a new line on Shift+Enter
      await page.click('[data-tool="text"]');
      await page.mouse.click(330, 210);
      await page.locator('#textEditorInput').fill('the geodesic $\\gamma$');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type('has length $\\log 2$');
      await waitForInteraction(page);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      const made = await page.evaluate(() => {
        const o = window.HyperFig.state.objects.find((x) => x.type === 'text');
        return {
          n: window.HyperFig.state.objects.filter((x) => x.type === 'text').length,
          text: o && o.text,
          render:
            document.querySelector('#labelLayer .tex-object') &&
            document.querySelector('#labelLayer .tex-object').textContent,
          katex: document.querySelectorAll('#labelLayer .tex-object .katex').length,
          empty: document.querySelectorAll('#textEditor').length,
        };
      });
      assert(
        made.n === 1 && made.text === 'the geodesic $\\gamma$\nhas length $\\log 2$',
        'the typed content is preserved with its new line: ' + JSON.stringify(made)
      );
      assert(made.empty === 0, 'the inline editor closes on Enter');
      assert(
        made.katex > 0 && /γ/.test(made.render) && !made.render.includes('$'),
        'the text inline maths is typeset, not printed as source: ' + made.render
      );
      // size, alignment and the math option are in the inspector (the same object JSON as the editor writes)
      const id = await page.evaluate(
        () => window.HyperFig.state.objects.find((x) => x.type === 'text').id
      );
      if (await page.$('[data-tab="selection"]')) await page.click('[data-tab="selection"]');
      await page.evaluate(() => {
        document.getElementById('textSize').value = 'large';
        document.getElementById('textSize').dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'text' && x.fs === 'large')
      );
      await page.evaluate(() => {
        document.getElementById('textAlign').value = 'center';
        document.getElementById('textAlign').dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'text' && x.align === 'center')
      );
      await page.check('#textMath');
      const props = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'text');
        fr.commit();
        fr.render();
        const serialized = JSON.stringify(fr.state);
        return {
          fs: o.fs,
          align: o.align,
          math: o.math,
          pin: o.pin,
          saved: /"text"/.test(serialized),
        };
      });
      assert(
        props.fs === 'large' && props.align === 'center' && props.math === true && props.saved,
        'size, alignment and math are object data: ' + JSON.stringify(props)
      );
      // pinning follows the point, with its offset in the object's coordinates
      const before = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.25, 0.1));
        A.label = '\\alpha';
        fr.commit();
        const t = fr.state.objects.find((x) => x.type === 'text');
        t.pin = { kind: 'point', target: A.id, offset: { x: 0.02, y: 0.04 } };
        fr.commit();
        fr.render();
        const at = textPosition(t).point;
        return { A: fr.resolve(A.id).point, at, id: A.id };
      });
      assert(
        Math.abs(before.at.x - (before.A.x + 0.02)) < 1e-8 &&
          Math.abs(before.at.y - (before.A.y + 0.04)) < 1e-8,
        'the pinned text sits at the point with its offset'
      );
      const moved = await page.evaluate((id) => {
        const fr = window.HyperFig,
          H = window.HyperGeometry,
          o = fr.state.objects.find((x) => x.id === id);
        const p = fr.resolve(id).point;
        o.x = numberExpr(p.x + 0.1);
        o.y = numberExpr(p.y - 0.06);
        fr.commit();
        fr.render();
        return {
          A: fr.resolve(id).point,
          at: textPosition(fr.state.objects.find((x) => x.type === 'text')).point,
        };
      }, before.id);
      assert(
        Math.abs(moved.at.x - (moved.A.x + 0.02)) < 1e-8 &&
          Math.abs(moved.at.y - (moved.A.y + 0.04)) < 1e-8,
        'and follows the moved point: ' + JSON.stringify(moved)
      );
      assert(
        await page.evaluate(
          () =>
            document.querySelector('#labelLayer .tex-overlay:not(.tex-object)') &&
            document
              .querySelector('#labelLayer .tex-overlay:not(.tex-object)')
              .textContent.includes('α')
        ),
        'an object label is typeset with its LaTeX control word'
      );
      // direct dragging (as a free text object): the pointer moves the whole text box, not its source string
      await page.click('[data-tool="select"]');
      const dp = await page.evaluate(() => {
        const fr = window.HyperFig,
          t = fr.state.objects.find((x) => x.type === 'text');
        t.pin = null;
        for (const q of fr.state.objects) if (q.type === 'point') q.visible = false;
        fr.commit();
        fr.render();
        const svg = document.getElementById('canvas'),
          rect = svg.getBoundingClientRect(),
          s = toScreen(textPosition(t).point);
        fr.selected = new Set([t.id]);
        return {
          id: t.id,
          x: rect.left + s.x,
          y: rect.top + s.y,
          orig: { x: textPosition(t).point.x, y: textPosition(t).point.y },
        };
      });
      await page.mouse.move(dp.x, dp.y);
      await page.mouse.down();
      await page.mouse.move(dp.x + 80, dp.y + 35, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(180);
      const after = await page.evaluate(() => {
        const fr = window.HyperFig;
        const t = fr.state.objects.find((x) => x.type === 'text');
        return { id: t.id, text: t.text, x: t.pin === null, position: textPosition(t).point };
      });
      assert(
        after.id === dp.id && after.text && after.position.x !== dp.orig.x,
        'dragging moves the text, not its text: ' + JSON.stringify({ dp, after })
      );
      // TikZ gets the content verbatim and compiles; SVG gets flattened text with its fonts, no foreignObject.
      // JSON: round-trip the scene, not just its tags: the text, its size/alignment and its pin must survive
      const round = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'text');
        const stored = JSON.stringify(fr.state);
        window.HyperFigApp.loadScene(stored);
        const read = window.HyperFig.state.objects.find((x) => x.type === 'text');
        return {
          id: read.id,
          text: read.text,
          fs: read.fs,
          align: read.align,
          math: read.math,
          pin: read.pin,
        };
      });
      assert(
        round.id === after.id &&
          round.fs === 'large' &&
          round.align === 'center' &&
          round.math === true &&
          round.text,
        'JSON must preserve a text object'
      );
      await page.evaluate(() => {
        window.confirm = () => true;
      });
      const svg = await page.evaluate(() => window.HyperFig.exportSVG());
      assert(
        /<text/.test(svg) && svg.includes('@font-face'),
        'the SVG keeps glyph runs and their fonts: ' +
          JSON.stringify({
            hasFont: svg.includes('@font-face'),
            boxes: (svg.match(/textbox/g) || []).length,
          })
      );
      assert(
        !/foreignObject/.test(svg),
        'SVG must not rely on foreignObject: it carries flattened glyph runs'
      );
      assert(/data:font\/woff2/.test(svg), 'the KaTeX fonts travel inside the SVG as data URLs');

      const exports = await page.evaluate(() => ({ tex: window.HyperFig.exportTikZ() }));
      assert(
        /\\node\[[^\n]*draw=none[^\n]*has length /.test(exports.tex) ||
          /has length/.test(exports.tex),
        'the text appears in the exported TikZ'
      );
      assert(/node/.test(exports.tex), 'text objects become TikZ nodes');
      if (latexCheck.status === 0) compileTikZ('hyperfig-text-pinned', exports.tex, true);
      // escape removes the editor and an empty new text is not committed
      await page.click('[data-tool="text"]');
      await page.mouse.click(390, 120);
      await page.keyboard.type('discard');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      const left = await page.evaluate(() => ({
        n: window.HyperFig.state.objects.filter((o) => o.type === 'text').length,
        ed: document.querySelectorAll('#textEditor').length,
      }));
      assert(
        left.n === 1 && left.ed === 0,
        'Escape cancels the editor, leaving no blank text object: ' + JSON.stringify(left)
      );
      // no network even after a file:// reload (the browser would fail a network font/script fetch here)
      await page.reload();
      await page.waitForTimeout(600);
      assert(
        external.length === 0,
        'no request left the single offline HTML file: ' + JSON.stringify(external)
      );
      assert(
        await page.evaluate(
          () =>
            typeof window.katex === 'object' &&
            window.katex.version === '0.16.25' &&
            document.fonts.size === 20
        ),
        'KaTeX and its 20 fonts are bundled'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Klein paths and polygons meet their own vertices (model map applied once)', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.35, 0)),
          C = fr.constructPoint(H.C(0, 0.35));
        const ids = {
          g: fr.newObject('geodesic', { parents: [A.id, B.id] }).id,
          polygon: fr.newObject('polygon', { parents: [A.id, B.id, C.id] }).id,
        };
        window.__kleinIds = ids;
        fr.commit();
        fr.render();
      });
      await page.click('[data-model="klein"]');
      await page.waitForTimeout(160);
      const geometry = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const vertices = fr.state.objects
          .filter((o) => o.type === 'point')
          .map((o) => {
            const p = fr.resolve(o.id).point;
            return { id: o.id, x: toScreen(p).x, y: toScreen(p).y }; // toScreen changes model already
          });
        const reads = (id) => {
          const el = document.querySelector('#sceneLayer g[data-id="' + id + '"] path.object');
          const raw = el.getAttribute('d').replace(/z/gi, '');
          return [...raw.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [
            Number(m[1]),
            Number(m[2]),
          ]);
        };
        return {
          vertices,
          polygon: reads(window.__kleinIds.polygon),
          geodesic: reads(window.__kleinIds.g),
        };
      });
      assert(
        geometry.polygon.length >= 3,
        'the polygon outline has its vertices: ' + JSON.stringify(geometry)
      );
      for (const v of geometry.vertices) {
        const best = geometry.polygon.reduce(
          (min, p) => Math.min(min, Math.hypot(p[0] - v.x, p[1] - v.y)),
          Infinity
        );
        assert(best <= 0.5, 'polygon path must pass within 0.5 px of ' + v.id + ': ' + best);
      }
      const segDist = (v, a, b) => {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          kk = dx * dx + dy * dy;
        if (!(kk > 0)) return Math.hypot(v.x - a[0], v.y - a[1]);
        const t = Math.max(0, Math.min(1, ((v.x - a[0]) * dx + (v.y - a[1]) * dy) / kk));
        return Math.hypot(v.x - a[0] - t * dx, v.y - a[1] - t * dy);
      };
      for (const v of geometry.vertices.filter((v) => v.id !== geometry.vertices[2].id)) {
        const best = geometry.geodesic.reduce(
          (min, p, i) => (i ? Math.min(min, segDist(v, geometry.geodesic[i - 1], p)) : min),
          Infinity
        );
        assert(best <= 0.5, 'the geodesic must pass through its two defining points: ' + best);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('the half-plane boundary really is the real axis (all points above it)', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        for (const [x, y] of [
          [0, 0],
          [0.35, 0],
          [0, 0.35],
          [-0.3, -0.2],
        ])
          fr.constructPoint(H.C(x, y));
        fr.commit();
        fr.render();
      });
      await page.click('[data-model="halfplane"]');
      await page.waitForTimeout(120);
      const read = await page.evaluate(() => ({
        axis: +document.querySelector('#overlayLayer line[data-boundary="1"]').getAttribute('y1'),
        points: [...document.querySelectorAll('#sceneLayer circle.point')].map(
          (c) => +c.getAttribute('cy')
        ),
      }));
      for (const y of read.points)
        assert(y < read.axis, `a point is below the drawn boundary: ${y} >= ${read.axis}`);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('polygon strokes, fills and exports share one sampled geodesic outline', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.styles = clonePreset('paper');
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.35, 0)),
          C = fr.constructPoint(H.C(0, 0.35));
        const p = fr.newObject('polygon', { parents: [A.id, B.id, C.id], style: 'accent' });
        window.__polyId = p.id;
        fr.commit();
        fr.render();
      });
      const read = () =>
        page.evaluate(() => {
          const id = window.__polyId;
          const stroke = document
              .querySelector('#sceneLayer g[data-id="' + id + '"] path.object')
              .getAttribute('d'),
            fill = document
              .querySelector('#sceneLayer g[data-id="' + id + '"] path.poly-fill')
              .getAttribute('d');
          return {
            stroke,
            fill,
            n: polygonGeodesicOutline(window.HyperFig.resolve(id).points, state.view.model).length,
          };
        });
      for (const model of ['disk', 'halfplane', 'klein']) {
        await page.click('[data-model="' + model + '"]');
        await page.waitForTimeout(130);
        const r = await read();
        assert(
          r.stroke === r.fill,
          'fill and stroke differ in ' + model + ': ' + JSON.stringify(r)
        );
        assert(r.n >= 60, 'polygon must keep its geodesic outline in ' + model);
      }
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(
        /\\fill\[[^\n]*fill opacity=0\.1\]/.test(tex),
        'the exported polygon has an actual filled region'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('panel tab labels fit in three compact rows with full names on hover', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const tabs = await page.evaluate(() =>
        [...document.querySelectorAll('.tabstrip .tab')].map((t) => ({
          id: t.dataset.tab,
          text: t.textContent,
          title: t.title,
          client: t.clientWidth,
          scroll: t.scrollWidth,
          overflow: getComputedStyle(t).textOverflow,
        }))
      );
      assert(tabs.length === 8, 'all eight tabs remain');
      assert(
        tabs.every((t) => t.title && t.text && t.text.length > 0 && t.overflow !== 'ellipsis'),
        'no ellipsis in a tab label: ' + JSON.stringify(tabs)
      );
      assert(
        tabs.some((t) => t.title === 'Selection') && tabs.some((t) => t.title === 'Measurements'),
        'full names stay on hover'
      );
      for (const t of tabs)
        assert(t.scroll <= t.client + 1, 'a label is wider than its tab: ' + JSON.stringify(t));
      const dims = await page.evaluate(() => ({
        row: document.querySelector('.tabstrip').getBoundingClientRect().height,
        tabs: [...document.querySelectorAll('.tab')].map((t) => t.getBoundingClientRect().top),
      }));
      assert(
        Math.min(...dims.tabs) < Math.max(...dims.tabs),
        'tabs use more than one row at 246 px or narrower'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('TikZ keeps labels outside the clip scope and fills an area outline', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(0.2, -0.8)),
          B = fr.constructPoint(H.C(0.85, -0.65)),
          C = fr.constructPoint(H.C(0.55, -0.94));
        A.label = '\\\\alpha';
        const p = fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
        fr.newObject('measure', {
          parents: [p.id],
          mode: 'area',
          show: true,
          annotateName: true,
          style: 'measurement',
        });
        fr.newObject('text', {
          visible: true,
          x: H.Num(-0.2),
          y: H.Num(-1.1),
          text: 'outside the disk: $\\gamma$',
          math: false,
          fs: 'normal',
          align: 'center',
        });
        fr.commit();
        fr.render();
      });
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      const body = tex.slice(tex.indexOf('\\begin{scope}'));
      const scopeEnd = body.lastIndexOf('\\end{scope}');
      assert(scopeEnd >= 0, 'the clip must be bounded by \\begin{scope}...\\end{scope}');
      const ends = ['\\hypLabelA[', '\\hypLabelD[', '\\node[']
        .map((x) => body.indexOf(x))
        .filter((i) => i >= 0);
      assert(
        ends.every((i) => i > scopeEnd),
        'labels after the scope: ' + ends.join(',') + ' instead of all after ' + scopeEnd
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-text-outside-clip', tex, true);
      assert(
        /\\fill\[[^\n]*fill opacity=0\.08\]/.test(tex),
        'the area annotation has the same fill opacity as on screen'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('TikZ emits every clipped geometry item before ending the scope', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.25, 0.1)),
          B = fr.constructPoint(H.C(0.35, -0.1)),
          C = fr.constructPoint(H.C(0, 0.35));
        A.label = '\\alpha';
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          p = fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
        fr.newObject('arc', { parents: [g.id, A.id, B.id] });
        fr.newObject('measure', {
          parents: [p.id],
          mode: 'area',
          show: true,
          annotateName: true,
          style: 'measurement',
        });
        fr.commit();
        fr.render();
      });
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      const clip = tex.indexOf('\\clip'),
        end = tex.lastIndexOf('\\end{scope}');
      assert(clip >= 0 && end > clip, 'one scope holds all curves, then ends');
      for (const macros of [
        ['\\hypPoint'],
        ['\\hypPolygon'],
        ['\\hypGeodesic', '\\draw[hypGeodesicStyle'],
        ['\\fill'],
      ]) {
        const locations = macros.map((macro) => tex.indexOf(macro, clip)).filter((i) => i >= 0),
          i = Math.min(...locations);
        assert(locations.length, 'a ' + macros.join(' or ') + ' is expected in the figure');
        assert(
          i > clip && i < end,
          macros.join(' or ') +
            ' must be between \\clip and \\end{scope}, got ' +
            i +
            ' (clip ' +
            clip +
            ', end ' +
            end +
            ')'
        );
      }
      const exactArc = tex.indexOf('arc[radius=', clip);
      assert(
        exactArc > clip && exactArc < end,
        'the finite arc stays between \\clip and \\end{scope}'
      );
      for (const macro of ['\\hypLabelA[', '\\hypLabelD[', '\\node[']) {
        let i = tex.indexOf(macro, clip);
        if (i >= 0) assert(i > end, macro + ' belongs after the scope ended');
      }
      if (latexCheck.status === 0) compileTikZ('hyperfig-clip-order', tex, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('three-layer {7,3} and (2,3,7) exact SVG/TikZ exports contain every tile and unique edge, stay small and compile', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const regular = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.newObject('tessellation', { p: 7, q: 3, layers: 3 });
        fr.commit();
        fr.render();
        window.confirm = () => false;
        return { items: fr.exportItems().length, tex: fr.exportTikZ(), svg: fr.exportSVG() };
      });
      assert(regular.items === 29, '{7,3} three layers: ' + regular.items);
      const regularSvgTiles = (regular.svg.match(/data-tile-kind="regular"/g) || []).length;
      assert(regularSvgTiles === 1, 'SVG regular tiles use one batched path');
      assert(regular.items === 29, 'the exported scene still has 29 tile items');
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-73', regular.tex);
      const triangle = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.newObject('triangleTiling', {
          p: 2,
          q: 3,
          r: 7,
          layers: 3,
          colouring: 'checkerboard',
          draw: 'triangles',
        });
        fr.commit();
        fr.render();
        const o = fr.state.objects[0],
          r = fr.resolve(o.id),
          items = fr.exportItems(),
          edges = items.filter((x) => x.kind === 'tileArc' || x.kind === 'tileLine'),
          point = (z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9),
          expected = new Set();
        for (const tile of r.tiling.triangles)
          for (let i = 0; i < 3; i++)
            expected.add([point(tile.points[i]), point(tile.points[(i + 1) % 3])].sort().join('|'));
        return {
          items: items.length,
          fills: items.filter((x) => x.kind === 'tilePolygon').length,
          edges: edges.length,
          uniqueEdges: new Set(edges.map((s) => [point(s.a), point(s.b)].sort().join('|'))).size,
          expectedEdges: expected.size,
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          p: r.tiling.p,
          q: r.tiling.q,
          r: r.tiling.r,
          triangles: r.tiling.triangles.length,
          polygons: r.tiling.polygons.length,
        };
      });
      assert(
        triangle.p === 2 && triangle.q === 3 && triangle.r === 7,
        'canonical triangle parameters'
      );
      assert(
        triangle.items === 1092 &&
          triangle.fills === 406 &&
          triangle.edges === 686 &&
          triangle.triangles === 406 &&
          triangle.polygons === 29,
        JSON.stringify(triangle)
      );
      assert(
        triangle.uniqueEdges === triangle.expectedEdges &&
          triangle.edges === triangle.expectedEdges,
        'each shared triangle edge is emitted exactly once'
      );
      assert(
        (triangle.svg.match(/data-tile-kind="triangle"/g) || []).length === 2,
        'SVG triangle count'
      );
      assert(
        (triangle.svg.match(/class="object tiling-edge"/g) || []).length === 1,
        'SVG unique triangle-edge count'
      );
      assert(
        Buffer.byteLength(triangle.tex) < 200000,
        'three-layer all-triangles TikZ is ' + Buffer.byteLength(triangle.tex) + ' bytes'
      );
      assert(
        /arc\[radius=/.test(triangle.tex) && !/\\hypArc\[|\\hypPolygon\[/.test(triangle.tex),
        'TikZ uses direct exact arc commands'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-237', triangle.tex);
      const modes = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0],
          count = () => {
            const items = fr.exportItems();
            return {
              items: items.length,
              fills: items.filter((x) => x.kind === 'tilePolygon').length,
              edges: items.filter((x) => x.kind === 'tileArc' || x.kind === 'tileLine').length,
            };
          };
        o.draw = 'polygons';
        fr.render();
        const polygons = count();
        o.draw = 'both';
        fr.render();
        return { polygons, both: count(), tex: fr.exportTikZ() };
      });
      assert(
        modes.polygons.items === 169 && modes.polygons.fills === 29 && modes.polygons.edges === 140,
        'r-polygon fills and unique edges: ' + JSON.stringify(modes.polygons)
      );
      assert(
        modes.both.items === 1261 && modes.both.fills === 435 && modes.both.edges === 826,
        'combined export mode: ' + JSON.stringify(modes.both)
      );
      assert(
        Buffer.byteLength(modes.tex) < 200000,
        'three-layer combined TikZ is ' + Buffer.byteLength(modes.tex) + ' bytes'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-237-both', modes.tex);
      const geometry = await page.evaluate(() => {
        const H = window.HyperGeometry,
          fr = window.HyperFig,
          o = fr.state.objects[0],
          out = {};
        for (const model of ['disk', 'halfplane', 'klein']) {
          setModel(model);
          const r = fr.resolve(o.id),
            M = model === 'disk' ? (z) => z : model === 'klein' ? H.klein : H.uhp;
          let radial = 0,
            collinear = 0,
            angular = 0;
          for (const tile of r.tiling.triangles)
            for (let i = 0; i < 3; i++) {
              const a = tile.points[i],
                b = tile.points[(i + 1) % 3],
                s = tilingSide(a, b, model),
                mid = M(H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 2)[1]);
              if (s.kind === 'tileArc') {
                radial = Math.max(
                  radial,
                  Math.abs(H.abs(H.sub(s.a, s.c)) - s.radius),
                  Math.abs(H.abs(H.sub(s.b, s.c)) - s.radius),
                  Math.abs(H.abs(H.sub(mid, s.c)) - s.radius)
                );
                const ma = Math.atan2(mid.y - s.c.y, mid.x - s.c.x),
                  span =
                    s.delta > 0
                      ? (((ma - s.start) % H.TAU) + H.TAU) % H.TAU
                      : (((s.start - ma) % H.TAU) + H.TAU) % H.TAU;
                angular = Math.max(angular, Math.max(0, span - Math.abs(s.delta)));
              } else {
                collinear = Math.max(
                  collinear,
                  Math.abs(H.cross(H.sub(s.b, s.a), H.sub(mid, s.a))) /
                    Math.max(1e-15, H.abs(H.sub(s.b, s.a)))
                );
              }
            }
          out[model] = { radial, collinear, angular };
        }
        return out;
      });
      for (const [model, g] of Object.entries(geometry)) {
        close(g.radial, 0, 2e-8, model + ' exact arc radius');
        close(g.collinear, 0, 2e-8, model + ' straight-side midpoint');
        close(g.angular, 0, 1e-8, model + ' arc follows the segment');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('unordered triangle and polygon families match in both display and export modes', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const [P, Q, R, triangles, polygons, sides] of [
        [2, 5, 4, 104, 13, 4],
        [2, 7, 3, 96, 16, 3],
      ]) {
        const got = await page.evaluate(
          ({ P, Q, R }) => {
            const fr = window.HyperFig;
            fr.state.objects = [];
            const o = fr.newObject('triangleTiling', {
              p: P,
              q: Q,
              r: R,
              layers: 2,
              draw: 'both',
              colouring: 'checkerboard',
            });
            fr.commit();
            fr.render();
            const t = fr.resolve(o.id).tiling,
              items = fr.exportItems();
            return {
              p: t.p,
              q: t.q,
              r: t.r,
              triangles: t.triangles.length,
              polygons: t.polygons.length,
              canvasTriangles: screenTileMetadata
                .get(o.id)
                .filter((tile) => tile.kind === 'triangle').length,
              canvasPolygons: screenTileMetadata.get(o.id).filter((tile) => tile.kind === 'polygon')
                .length,
              exportedTriangles: items.filter(
                (x) => x.kind === 'tilePolygon' && x.comment.startsWith('triangle tile ')
              ).length,
              exportedPolygons: items.filter(
                (x) => x.kind === 'tilePolygon' && x.comment.startsWith('polygon tile ')
              ).length,
              firstPolygonSides: t.polygons[0].points.length,
            };
          },
          { P, Q, R }
        );
        assert(
          got.p === P && got.q === Q && got.r === R,
          'displayed/exported triple uses entered values'
        );
        assert(
          got.triangles === triangles &&
            got.canvasTriangles === triangles &&
            got.exportedTriangles === triangles,
          `(${P},${Q},${R}) both-mode triangles: ${JSON.stringify(got)}`
        );
        assert(
          got.polygons === polygons &&
            got.canvasPolygons === polygons &&
            got.exportedPolygons === polygons &&
            got.firstPolygonSides === sides,
          `(${P},${Q},${R}) both-mode polygons: ${JSON.stringify(got)}`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
