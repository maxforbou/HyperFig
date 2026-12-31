import { C, H, ISO, P, assert, close, fs, geo, launchPage, path, root, test, waitForInteraction } from '../lib/harness.mjs';
import { M, compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('generalized triangle fields infer asymptotic and right-angle data and restore Angle mode', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const baseline = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        gtriPlace(
          {
            variant: 'III',
            base: 'III',
            crossed: false,
            ideal: [],
            internal: 'III',
            given: gtriDefault('III'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return { internal: c.internal, count: c.solutions.length };
      });
      assert(baseline.count === 1, 'legacy ideal pairs still map to one valid solution');
      await page.waitForSelector('#gtEdit0');
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = '0deg';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      await page.waitForFunction(() => {
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return c.internal === 'AII' && c.solutions.length === 1;
      });
      const zero = await page.evaluate(() => {
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return { internal: c.internal, count: c.solutions.length };
      });
      assert(
        zero.internal === 'AII' && zero.count === 1,
        'typed zero produces the old ideal result'
      );
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = '';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      await page.waitForFunction(
        () => HyperFig.state.objects.find((o) => o.type === 'gtri').internal === 'III'
      );
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'gtri').internal === 'III'
        ),
        'clearing restores III'
      );
      await page.evaluate(() => {
        for (const [k, text] of [
          [1, '0.4'],
          [2, '0.4'],
          [0, 'pi/2'],
        ]) {
          const f = document.getElementById('gtEdit' + k);
          f.value = text;
          f.dispatchEvent(new Event('input', { bubbles: true }));
        }
        document.getElementById('gtApply').click();
      });
      assert(
        await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return c.internal === 'III' && Math.abs(c.solution.quantities[0] - Math.PI / 2) < 1e-12;
        }),
        'pi/2 creates an ordinary right angle'
      );
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = 'π/2';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      assert(
        await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return c.internal === 'III' && Math.abs(c.solution.quantities[0] - Math.PI / 2) < 1e-12;
        }),
        'unicode π is also accepted'
      );
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      for (let k = 0; k < 3; k++)
        await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
      await page.fill('#gtQ0', '0deg');
      await page.fill('#gtQ1', '0.8');
      await page.fill('#gtQ2', '0.9');
      await page.click('#gtSolve');
      const tool = await page.evaluate(() => ({
        internal: gtriRead(gtriToolState().variant, 'gtQ').internal,
        count: gtriToolState().result.solutions.length,
        checkboxes: document.querySelectorAll('#gtFields input[type="checkbox"]').length,
        tooltip:
          document.getElementById('gtQ0').title ||
          document.getElementById('gtQ0').dataset.nativeTitle,
      }));
      assert(
        tool.internal === 'AII' && tool.count === 1 && tool.checkboxes === 0,
        'typed zero constructs the zero-value pattern AII with a valid solution'
      );
      assert(
        tool.tooltip === '0 = asymptotic (ideal), π/2 = right angle',
        'tool tooltip is honest'
      );
      for (let k = 0; k < 3; k++)
        await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="${k ? 'U' : 'I'}"]`).click();
      for (const [k, text] of [
        [0, '2.0'],
        [1, '1.768'],
        [2, '0.574'],
      ])
        await page.fill('#gtQ' + k, text);
      await page.click('#gtSolve');
      assert(
        await page.locator('#gtStatusAlt').isVisible(),
        'a crossed-only solution offers the alternative switch'
      );
      await page.click('#gtStatusAlt');
      assert(
        await page.evaluate(
          () =>
            gtriToolState().crossed &&
            gtriToolState().result.solutions[0]?.crossed &&
            document.getElementById('gtDiagram').dataset.pattern === '×IUU'
        ),
        'the alternative switch synchronizes Crossed, its live diagram and the solved figure'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("segment constructs a linked finite curve in all models and exports", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1100, height: 850 });
      await page.waitForTimeout(400);
      const setup = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.3, -0.1)),
          B = fr.constructPoint(H.C(0.4, 0.2));
        fr.commit();
        fr.render();
        window.confirm = () => false;
        const cv = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const p = toScreen(fr.resolve(id).point);
            return { x: p.x + cv.left, y: p.y + cv.top };
          };
        return { A: A.id, B: B.id, a: at(A.id), b: at(B.id) };
      });
      await page.keyboard.press('j');
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'segment' &&
          (await page.getAttribute('[data-tool="segment"]', 'aria-label')) === 'Segment (J)',
        'J activates Segment with an honest hover name'
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Click the first point'),
        'Segment status hint'
      );
      await page.mouse.click(setup.a.x, setup.a.y);
      await page.mouse.click(setup.b.x, setup.b.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'segment'));
      const first = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'segment'),
          r = HyperFig.resolve(o.id),
          g = HyperFig.newObject('geodesic', { parents: o.parents });
        return {
          id: o.id,
          parents: o.parents,
          kind: r.kind,
          from: r.from,
          to: r.to,
          length: H.dist(r.from, r.to),
          samples: samplesFor(r)[0],
          fullSamples: samplesFor(HyperFig.resolve(g.id))[0],
          style: o.style,
        };
      });
      assert(
        first.parents.length === 2 &&
          first.parents[0] === setup.A &&
          first.parents[1] === setup.B &&
          first.kind === 'segment' &&
          first.style === 'main',
        'segment is a linked ordinary styled object: ' + JSON.stringify(first)
      );
      assert(
        Math.abs(first.samples[0].x - first.from.x) < 1e-8 &&
          Math.abs(first.samples.at(-1).x - first.to.x) < 1e-8,
        'sampled curve ends at its endpoints, not ideal points'
      );
      assert(
        first.fullSamples.at(-1).x !== first.to.x || first.fullSamples.at(-1).y !== first.to.y,
        'ordinary geodesic still draws the full line'
      );
      const moved = await page.evaluate(
        ({ id, A }) => {
          const a = objectById(A);
          a.x = H.Num(0.05);
          a.y = H.Num(-0.25);
          window.HyperFig.render();
          const r = window.HyperFig.resolve(id);
          return { from: r.from, to: r.to, points: r.points, expected: resolve(A).point };
        },
        { id: first.id, A: setup.A }
      );
      assert(
        Math.abs(moved.from.x - moved.expected.x) < 1e-12 &&
          Math.abs(moved.from.y - moved.expected.y) < 1e-12 &&
          Math.abs(moved.points[0].x - moved.expected.x) < 1e-8,
        'moving one endpoint rebuilds the linked segment'
      );
      const distance = await page.evaluate(
        (id) => H.dist(HyperFig.resolve(id).from, HyperFig.resolve(id).to),
        first.id
      );
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('r');
      for (let n = 0; n < 2; n++) {
        const q = await page.evaluate((id) => {
          const r = HyperFig.resolve(id),
            p = toScreen(r.points[Math.floor(r.points.length / 2)]),
            cv = document.getElementById('canvas').getBoundingClientRect();
          return { x: p.x + cv.left, y: p.y + cv.top };
        }, first.id);
        await page.mouse.click(q.x, q.y);
        await waitForInteraction(page);
      }
      const measured = await page.evaluate(() => {
        const m = HyperFig.state.objects.filter((o) => o.type === 'measure').at(-1);
        return m && { parents: m.parents, kind: measureData(m).kind, value: measureData(m).value };
      });
      assert(
        measured.parents[0] === first.id && measured.kind === 'length',
        'measurement targets the segment'
      );
      close(measured.value, distance, 2e-8, 'segment length matches its current endpoints');
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const out = await page.evaluate(async (model) => {
          setModel(model);
          window.HyperFig.render();
          const o = HyperFig.state.objects.find((o) => o.type === 'segment');
          window.confirm = () => false;
          const png = await exportPNG(1, 'transparent'),
            bytes = [...new Uint8Array(await png.blob.slice(0, 8).arrayBuffer())];
          return {
            model: HyperFig.state.view.model,
            signature: bytes,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
            items: HyperFig.exportItems()
              .filter((it) => it.id === o.id)
              .map((it) => it.kind),
          };
        }, model);
        assert(
          out.model === model &&
            out.items.length &&
            out.items.every((k) =>
              ['path', 'tileArc', 'tileLine', 'geodesic', 'segment'].includes(k)
            ),
          model +
            ': linked segment exports through the exact circular or sampled path pipeline: ' +
            JSON.stringify(out.items)
        );
        assert(
          out.signature.slice(0, 4).join(',') === '137,80,78,71' &&
            out.svg.includes('data-generator="HyperFig 1.1.0"'),
          model + ': real SVG/PNG export'
        );
        assert(
          out.tex.includes('\\hypArc[') ||
            out.tex.includes('plot coordinates') ||
            out.tex.includes('arc[radius='),
          model + ': finite segment in TikZ'
        );
        if (latexCheck.status === 0) compileTikZ('hyperfig-r68-segment-' + model, out.tex, true);
      }
      const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
      assert(
        docs.includes('id="tool-segment"') &&
          docs.includes(
            'Choose two endpoints (blank clicks create them). Only that geodesic segment is drawn.'
          ),
        'regenerated docs describe Segment'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("width-mode band and half-plane TikZ preserve model bounds", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const model of ['band', 'halfplane']) {
        const out = await page.evaluate((model) => {
          renderCache.clear();
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          const fr = HyperFig,
            A = fr.constructPoint(H.C(-0.35, -0.15)),
            B = fr.constructPoint(H.C(0.35, 0.1)),
            K = fr.constructPoint(H.C(0.05, 0.4));
          fr.newObject('geodesic', { parents: [A.id, B.id] });
          fr.newObject('polygon', { parents: [A.id, B.id, K.id] });
          fr.newObject('circle', { parents: [A.id], radius: H.Num(0.5) });
          setModel(model);
          fr.render();
          const on = makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: true,
            }).tex,
            off = makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            boxOn = tikzExportContentBox(model, true),
            boxOff = tikzExportContentBox(model, false),
            M = model === 'band' ? H.band : H.uhp,
            points = [];
          for (const it of fr.exportItems()) {
            // Ordinary points and paths are already chart coordinates; geodesic endpoints remain disk coordinates.
            if (it.point) points.push(it.point);
            if (it.points) points.push(...it.points);
            if (it.geo) points.push(...it.geo.endpoints.map(M));
          }
          return {
            on,
            off,
            boxOn,
            boxOff,
            points: points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
          };
        }, model);
        for (const [label, box] of [
          ['boundary-on', out.boxOn],
          ['boundary-off', out.boxOff],
        ])
          for (const p of out.points) {
            const eps = 1e-6;
            assert(
              p.x >= box.x0 - eps &&
                p.x <= box.x1 + eps &&
                p.y >= box.y0 - eps &&
                p.y <= box.y1 + eps,
              `${model} ${label} excludes exported point ${JSON.stringify(p)} from ${JSON.stringify(box)}`
            );
          }
        if (model === 'band') {
          close(out.boxOn.x0, -5, 1e-12, 'band includes full left boundary');
          close(out.boxOn.x1, 5, 1e-12, 'band includes full right boundary');
          assert(
            out.boxOn.y0 <= -Math.PI / 2 && out.boxOn.y1 >= Math.PI / 2,
            'band includes both boundary lines and any extending content'
          );
        } else {
          assert(
            out.boxOn.x0 <= -2 && out.boxOn.x1 >= 2,
            'half-plane includes the full boundary line'
          );
          assert(out.boxOn.y0 <= 0, 'half-plane bounding box includes the boundary axis');
        }
        for (const [label, tex] of [
          ['on', out.on],
          ['off', out.off],
        ]) {
          assert(
            !tex.includes('\\pgfresetboundingbox') && tex.includes('\\hypWidthScale'),
            model + ' ' + label + ': TikZ measures the complete scaled picture'
          );
          if (latexCheck.status === 0) {
            const made = compileTikZ('hyperfig-r67-' + model + '-' + label, tex, true);
            assert(made.w > 0, model + ' ' + label + ': width mode supplies nonempty paper bounds');
            assert(
              made.h > 24,
              model +
                ' ' +
                label +
                ': exported content is not a thin strip: ' +
                JSON.stringify(made)
            );
          }
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("status height, guided ghost placement, Escape and centre placement", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const width of [800, 1100, 1400]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('file://' + path.join(root, 'hyperfig.html'));
        await page.waitForFunction(() => window.HyperFig);
        await page.waitForTimeout(400);
        await page.click('[data-tool="generalizedTriangle"]');
        await page.evaluate(() => setToolOptionsOpen(true));
        for (let k = 0; k < 3; k++)
          await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
        for (const [id, value] of [
          ['gtQ0', '4'],
          ['gtQ1', '0.8'],
          ['gtQ2', '0.9'],
        ])
          await page.fill('#' + id, value);
        const base = await page.locator('#toolStrip').boundingBox();
        await page.click('#gtSolve');
        const error = await page.evaluate(() => {
          const strip = document.getElementById('toolStrip').getBoundingClientRect(),
            host = document.getElementById('gtStatus'),
            css = getComputedStyle(host);
          return {
            height: strip.height,
            text: host.textContent,
            title: host.title,
            kind: host.dataset.status,
            white: css.whiteSpace,
            overflow: css.overflow,
            textOverflow: css.textOverflow,
            colour: css.color,
            measure: (() => {
              const p = document.createElement('span');
              p.style.color = 'var(--style-measure)';
              document.body.appendChild(p);
              const c = getComputedStyle(p).color;
              p.remove();
              return c;
            })(),
          };
        });
        assert(error.height >= base.height - 1e-6, `${width}: status may grow but is not capped`);
        assert(
          error.text.startsWith('Angles:') &&
            error.title === error.text &&
            error.kind === 'error' &&
            error.white === 'normal' &&
            error.overflow === 'visible' &&
            error.textOverflow === 'clip' &&
            error.colour === error.measure,
          `${width}: full wrapped measurement-red error: ${JSON.stringify(error)}`
        );
        await page.fill('#gtQ0', '0.7');
        await page.click('#gtSolve');
        await page.waitForSelector('[data-gtri-ghost]');
        const solved = await page.evaluate(() => {
          const host = document.getElementById('gtStatus'),
            ghost = document.querySelector('[data-gtri-ghost]');
          window.confirm = () => false;
          return {
            height: document.getElementById('toolStrip').getBoundingClientRect().height,
            text: host.textContent,
            title: host.title,
            colour: getComputedStyle(host).color,
            accent: (() => {
              const p = document.createElement('span');
              p.style.color = 'var(--accent)';
              document.body.appendChild(p);
              const c = getComputedStyle(p).color;
              p.remove();
              return c;
            })(),
            opacity: ghost.getAttribute('opacity'),
            events: getComputedStyle(ghost).pointerEvents,
            fieldsY: document.getElementById('gtFields').getBoundingClientRect().y,
            solveY: document.getElementById('gtSolveRow').getBoundingClientRect().y,
            exportSvg: exportSVG().includes('data-gtri-ghost'),
          };
        });
        assert(solved.height >= base.height - 1e-6, `${width}: Solve/status may grow`);
        assert(
          solved.text === '1 solution: click on the canvas to place it' &&
            solved.title === solved.text &&
            solved.colour === solved.accent &&
            solved.opacity === '.5' &&
            solved.events === 'none' &&
            !solved.exportSvg,
          `${width}: placement preview/status/export: ${JSON.stringify(solved)}`
        );
        if (width === 1400)
          assert(
            await page.locator('#gtSolveRow').isVisible(),
            'wide Solve stays reachable after the fields and shared prompt'
          );
        const target = { x: 0.22, y: -0.13 },
          at = await page.evaluate((target) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(H.C(target.x, target.y));
            return { x: p.x + r.left, y: p.y + r.top };
          }, target);
        await page.mouse.move(at.x, at.y);
        await page.waitForFunction(
          (target) =>
            gtriPlacementCursor &&
            Math.abs(gtriPlacementCursor.x - target.x) < 1e-6 &&
            Math.abs(gtriPlacementCursor.y - target.y) < 1e-6,
          target
        );
        await page.mouse.click(at.x, at.y);
        await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
        const placed = await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return {
            point: gtriApply(c.transform, H.C()),
            status: document.getElementById('gtStatus').textContent,
            pending: gtriToolState().pendingPlacement,
            ghost: document.querySelectorAll('[data-gtri-ghost]').length,
          };
        });
        close(placed.point.x, target.x, 2e-7, `${width}: ghost x is placement x`);
        close(placed.point.y, target.y, 2e-7, `${width}: ghost y is placement y`);
        assert(
          placed.status === 'Give 3 data (0 = ideal, π/2 = right angle)' &&
            !placed.pending &&
            !placed.ghost,
          'placement resets prompt and ghost'
        );
        await page.click('#gtSolve');
        await page.waitForSelector('[data-gtri-ghost]');
        await page.keyboard.press('Escape');
        assert(
          await page.evaluate(
            () =>
              !gtriToolState().pendingPlacement &&
              !document.querySelector('[data-gtri-ghost]') &&
              document.getElementById('gtStatus').textContent === GTRI_NORMAL_PROMPT
          ),
          'Escape cancels pending positioning'
        );
        await page.click('#gtSolve');
        await page.click('#gtPlaceCentre');
        await page.waitForFunction(
          () => HyperFig.state.objects.filter((o) => o.type === 'gtri').length === 2
        );
        const centre = await page.evaluate(() => {
          const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1);
          return gtriApply(c.transform, H.C());
        });
        close(centre.x, 0, 1e-12, `${width}: centre button x`);
        close(centre.y, 0, 1e-12, `${width}: centre button y`);
      }
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(() => window.GTRIPage);
      for (const width of [800, 1400]) {
        await page.setViewportSize({ width, height: 900 });
        const separate = await page.evaluate(() => {
          const s = document.getElementById('status').getBoundingClientRect(),
            a = document.querySelector('.actions').getBoundingClientRect();
          return { statusBottom: s.bottom, actionsTop: a.top };
        });
        assert(
          separate.actionsTop >= separate.statusBottom,
          `${width}: HyperTrig has a separate status block and action row, not the HyperFig strip problem`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("click-built isometries match their engine maps and stay live", async () => {
    const { browser, page, errors } = await launchPage();
    const near = (a, b, msg) => close(H.abs(H.sub(a, b)), 0, 2e-7, msg);
    const clickId = async (id) => {
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          v = resolve(id),
          z = v.point || H.lerp(v.from, v.to, 0.5),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      await page.mouse.click(q.x, q.y);
      await waitForInteraction(page);
    };
    const mode = async (name) => {
      if ((await page.getAttribute('#toolStrip', 'data-tool')) !== 'newIsometry')
        await page.click('[data-tool="newIsometry"]');
      await page.click(`[data-iso-mode="${name}"]`);
    };
    const latest = async () => {
      if (await page.locator('#isoCreatorSave').isVisible()) await page.click('#isoCreatorSave');
      return page.evaluate(
        () => HyperFig.state.objects.filter((o) => o.type === 'isometry').at(-1)?.id
      );
    };
    const map = (id, z) =>
      page.evaluate(([id, z]) => ISO.apply(resolve(id).transform, H.C(...z)), [id, z]);
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      let ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C(-0.35, 0.1)),
          B = HyperFig.constructPoint(H.C(0.3, -0.2)),
          P = HyperFig.constructPoint(H.C(0.1, 0.15));
        HyperFig.render();
        return { A: A.id, B: B.id, P: P.id };
      });
      await mode('reflect');
      await clickId(ids.A);
      await clickId(ids.B);
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'newIsometry',
        'construction remains pending until Save'
      );
      assert(
        (await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'isometry').length
        )) === 0,
        'no isometry is committed before Save'
      );
      await page.fill('#isoCreatorName', 'Reviewed mirror');
      // The latest helper performs the separately advertised Save action.
      let id, expected, reviewed;
      id = await latest();
      reviewed = await page.evaluate(
        () => HyperFig.state.objects.find((o) => o.type === 'isometry')?.label
      );
      assert(reviewed === 'Reviewed mirror', 'the name is reviewed before Save');
      expected = await page.evaluate(
        ([iso, z]) => {
          const axis = resolve(objectById(iso).parents[0]).geo;
          return H.reflectPoint(H.C(...z), axis);
        },
        [id, [0.1, 0.15]]
      );
      near(await map(id, [0.1, 0.15]), expected, 'two-point reflection');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const c = HyperFig.constructPoint(H.C()),
          p = HyperFig.constructPoint(H.C(0.3, 0)),
          q = HyperFig.constructPoint(H.C(0, 0.3)),
          source = HyperFig.constructPoint(H.C(0.1, 0.1));
        HyperFig.render();
        return { c: c.id, p: p.id, q: q.id, source: source.id };
      });
      await mode('rotate');
      await clickId(ids.c);
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [0.3, 0]), { x: 0, y: 0.3 }, 'centre/point/image rotation');
      const image = await page.evaluate(
        ([source, iso]) => {
          const made = applySelection([source], iso, 'copy', 1);
          HyperFig.render();
          return made[0];
        },
        [ids.source, id]
      );
      await page.evaluate((q) => {
        const o = objectById(q);
        o.x = H.Num(0.35);
        o.y = H.Num(0.1);
        renderCache.clear();
        HyperFig.render();
      }, ids.q);
      const live = await page.evaluate(
        ([iso, image, source]) => ({
          actual: resolve(image).point,
          expected: ISO.apply(resolve(iso).transform, resolve(source).point),
        }),
        [id, image, ids.source]
      );
      near(live.actual, live.expected, 'linked image follows defining point edit');
      await mode('rotate');
      await page.fill('#isoCreatorParam', 'pi/4');
      await clickId(ids.c);
      id = await latest();
      expected = await page.evaluate(() => H.rotatePoint(H.C(0.3, 0), H.C(), Math.PI / 4));
      near(await map(id, [0.3, 0]), expected, 'typed-angle rotation');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const p = HyperFig.constructPoint(H.C(-0.3, 0)),
          q = HyperFig.constructPoint(H.C(0.25, 0));
        HyperFig.render();
        return { p: p.id, q: q.id };
      });
      await mode('translate');
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [-0.3, 0]), { x: 0.25, y: 0 }, 'two-point signed translation');
      const axis = await page.evaluate((iso) => objectById(iso).parents[0], id);
      await mode('translate');
      await page.fill('#isoCreatorParam', '-0.5');
      await clickId(axis);
      id = await latest();
      expected = await page.evaluate(
        ([iso, z]) =>
          ISO.apply(
            ISO.translation(
              resolve(objectById(iso).parents[0]).directedGeo ||
                resolve(objectById(iso).parents[0]).geo,
              -0.5
            ),
            H.C(...z)
          ),
        [id, [0, 0.1]]
      );
      near(await map(id, [0, 0.1]), expected, 'axis and typed signed distance');
      await mode('glide');
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [-0.3, 0]), { x: 0.25, y: 0 }, 'two-point glide on its axis');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const xi = HyperFig.constructPoint(H.C(1, 0), true),
          p = HyperFig.constructPoint(H.C(0.2, 0.2)),
          q = HyperFig.constructPoint(H.C(0.35, 0.4));
        HyperFig.render();
        return { xi: xi.id, p: p.id, q: q.id };
      });
      await mode('parabolic');
      await clickId(ids.xi);
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      const para = await page.evaluate(
        ([iso, p, q, xi]) => {
          xi = resolve(xi).point;
          const chart = (z) => H.uhp(H.mul(H.conj(xi), z)),
            a = chart(resolve(p).point),
            b = chart(resolve(q).point),
            target = H.mul(xi, H.fromUhp(H.C(b.x, a.y)));
          return {
            actual: ISO.apply(resolve(iso).transform, resolve(p).point),
            target,
            notice: document.getElementById('toolInstruction').textContent,
          };
        },
        [id, ids.p, ids.q, ids.xi]
      );
      near(para.actual, para.target, 'off-horocycle target projection');
      assert(/projection/.test(para.notice), 'projection is reported: ' + para.notice);
      await mode('parabolic');
      await page.fill('#isoCreatorParam', '0.7');
      await clickId(ids.xi);
      id = await latest();
      expected = await page.evaluate(
        ([p, xi]) => ISO.apply(ISO.parabolic(resolve(xi).point, 0.7), resolve(p).point),
        [ids.p, ids.xi]
      );
      near(
        await page.evaluate(
          ([iso, p]) => ISO.apply(resolve(iso).transform, resolve(p).point),
          [id, ids.p]
        ),
        expected,
        'typed parabolic t'
      );

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C()),
          B = HyperFig.constructPoint(H.C(0.2, 0)),
          T = ISO.translation(H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)), 0.5),
          Ap = HyperFig.constructPoint(ISO.apply(T, resolve(A.id).point)),
          Bp = HyperFig.constructPoint(ISO.apply(T, resolve(B.id).point));
        HyperFig.render();
        return { A: A.id, B: B.id, Ap: Ap.id, Bp: Bp.id };
      });
      await mode('pair');
      for (const k of ['A', 'B', 'Ap', 'Bp']) await clickId(ids[k]);
      id = await latest();
      near(
        await map(id, [0, 0]),
        await page.evaluate((id) => resolve(id).point, ids.Ap),
        'pair maps A'
      );
      near(
        await map(id, [0.2, 0]),
        await page.evaluate((id) => resolve(id).point, ids.Bp),
        'pair maps B'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
