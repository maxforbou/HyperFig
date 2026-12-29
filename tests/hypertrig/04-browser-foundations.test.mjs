import {
  assert,
  close,
  diagram,
  evaluateGtriLatex,
  fs,
  G,
  html,
  ICON_DATA,
  kleinContext,
  kleinOf,
  pageSource,
  pageSource2,
  pairs,
  path,
  pathToFileURL,
  polygonArea,
  pwPath,
  random,
  randomVertices,
  randomFigure,
  symbolicInputs,
  symbolicSource,
  ROUND97_PLAIN,
  ROUND97_CROSSED,
  status0,
  regionSource,
  SF,
  source,
  spawnSync,
  test,
  testDirectory,
  testFile,
  vm,
  waitForInteraction,
  withPage,
} from './lib/harness.mjs';

if (pwPath)
  test('Round 107 compact actions and TikZ weights', async () => {
    await withPage(async (page, errors) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForFunction(() => window.GTRIPage);
      for (const { width, height } of [
        { width: 1024, height: 768 },
        { width: 1440, height: 900 },
      ]) {
        for (const theme of ['light', 'dark']) {
          await page.setViewportSize({ width, height });
          await page.evaluate((theme) => {
            document.documentElement.dataset.theme = theme;
          }, theme);
          for (const [i, v] of ['0.8', '0.6', '1.0'].entries())
            await page.locator('#q' + i).fill(v);
          await page.locator('#solveBtn').click();
          await page.waitForSelector('#solutions .solution');
          const m = await page.evaluate(() => {
            const bounds = (e) => {
              const r = e.getBoundingClientRect();
              return { top: r.top, bottom: r.bottom };
            };
            const response = bounds(document.querySelector('#solutions .solution'));
            return {
              status: bounds(document.getElementById('status')),
              action: bounds(document.getElementById('solveBtn')),
              response,
              viewport: innerHeight,
            };
          });
          for (const id of ['status', 'action', 'response'])
            assert(
              m[id].top >= 0 && m[id].bottom <= m.viewport,
              `${width}/${theme}/${id}: ${JSON.stringify(m)}`
            );
          assert(
            !(await page.locator('#identityDetails').evaluate((e) => e.open)),
            'Identities start collapsed'
          );
          assert(
            await page
              .locator('#solutions')
              .evaluate(
                (e) =>
                  e.compareDocumentPosition(document.getElementById('patterns')) ===
                  Node.DOCUMENT_POSITION_FOLLOWING
              ),
            'Solutions precede presets'
          );
          if (width === 1024) {
            await page.evaluate(async () => {
              await document.fonts.ready;
              HyperMathLabels.upgrade(document);
              await document.fonts.ready;
              HyperMathLabels.upgrade(document);
            });
            await page.screenshot({
              path: testFile(`round107/hypertrig-${theme}-1024.jpg`),
              type: 'jpeg',
              quality: 82,
            });
          }
        }
      }
      const tex = await page.evaluate(() => tikz(currentFigure, 0));
      assert(tex.includes('gtri side/.style={blue!65!black,line width=0.6pt}'));
      assert(tex.includes('gtri measure/.style={orange!80!black,line width=0.4pt}'));
      assert(tex.includes('gtri construction/.style={gray,line width=0.4pt}'));
      assert(tex.includes('[gtri boundary] (0,0)'));
      await page.locator('#identityDetails summary').click();
      await page.waitForFunction(() => localStorage.getItem('hypertrig.identitiesOpen') === '1');
      await page.reload();
      await page.waitForFunction(() => window.GTRIPage);
      assert(
        await page.locator('#identityDetails').evaluate((e) => e.open),
        'Identities remember the open state'
      );
      assert(!errors.length, errors.join(' | '));
    });
  });

if (pwPath)
  test('Round 107 HyperTrig uses coloured KaTeX labels and preserves source on failure', async () => {
    await withPage(async (page, errors) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        HyperMathLabels.upgrade(document);
        await document.fonts.ready;
        HyperMathLabels.upgrade(document);
      });
      const inspect = () =>
        page.evaluate(() => ({
          labels: [...document.querySelectorAll('#view .figlabel')].map((e) => ({
            name: e.dataset.label,
            tex: e.dataset.mathSource,
            text: e.dataset.mathText,
            font: e.querySelector('text')?.getAttribute('font-family'),
            glyphs: e.querySelectorAll('text').length,
            fill: getComputedStyle(e).fill,
            stroke: getComputedStyle(e).stroke,
            halo: e.getAttribute('stroke-width'),
            katex: e.dataset.katex,
          })),
          controls: getComputedStyle(document.getElementById('solveBtn')).fontFamily,
          tex: tikz(currentFigure, 0),
        }));
      const light = await inspect();
      assert.equal(
        light.labels.length,
        9,
        'three carriers, three side and three perpendicular labels'
      );
      for (const label of light.labels) {
        assert.equal(label.katex, '1', label.tex);
        assert(label.glyphs > 0, label.tex);
        assert(/KaTeX_/.test(label.font), label.font);
        assert.equal(label.halo, '1.1');
      }
      for (const name of ['a', 'b', 'c']) {
        const sides = light.labels.filter((x) => x.name === name);
        assert.equal(sides.length, 2);
        assert(
          sides.filter((x) => x.tex === name).every((x) => x.fill === 'rgb(120, 129, 140)'),
          name + ' muted italic carrier'
        );
        assert(
          sides
            .filter((x) => x.tex.startsWith(name + ' = '))
            .every((x) => x.fill === 'rgb(23, 105, 170)'),
          name + ' measured side blue'
        );
        assert(
          light.tex.includes('$' + name + '$') && light.tex.includes(name + ' = '),
          'TikZ keeps equivalent side labels'
        );
      }
      for (const name of ['α', 'β', 'γ']) {
        const label = light.labels.find((x) => x.name === name);
        assert.equal(label.fill, 'rgb(198, 83, 39)', name + ' measure orange');
        assert(label.tex.startsWith('\\' + { α: 'alpha', β: 'beta', γ: 'gamma' }[name] + ' = '));
      }
      assert(!/KaTeX/.test(light.controls), 'controls keep their interface sans-serif font');
      await page.click('#themeBtn');
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await page.evaluate(async () => {
        await document.fonts.ready;
        HyperMathLabels.upgrade(document.getElementById('view'));
      });
      const dark = await inspect();
      assert(
        dark.labels.every(
          (x) => x.katex === '1' && x.stroke === 'rgb(23, 26, 31)' && x.halo === '1.1'
        ),
        'dark labels retain a canvas-coloured halo'
      );
      assert(
        dark.labels
          .filter((x) => ['a', 'b', 'c'].includes(x.name) && x.tex.includes(' = '))
          .every((x) => x.fill === 'rgb(103, 183, 237)'),
        'dark side blue'
      );
      assert(
        dark.labels
          .filter((x) => ['α', 'β', 'γ'].includes(x.name))
          .every((x) => x.fill === 'rgb(255, 155, 115)'),
        'dark measure orange'
      );
      const fallback = await page.evaluate(() => {
        const saved = window.katex;
        try {
          window.katex = undefined;
          HyperMathLabels.upgrade(document.getElementById('view'));
          return [...document.querySelectorAll('#view .figlabel')].map((e) => ({
            tag: e.tagName,
            error: e.dataset.katex,
            text: e.textContent,
            original: e.dataset.mathText,
          }));
        } finally {
          window.katex = saved;
        }
      });
      assert(
        fallback.every((x) => x.tag === 'text' && x.error === 'error' && x.text === x.original),
        'every KaTeX failure retains the original source text'
      );
      assert(!errors.length, errors.join(' | '));
    });
  });

if (pwPath)
  test('Round 107 HyperTrig shared diagram keeps KaTeX labels and feature semantics', async () => {
    await withPage(async (page, errors) => {
      await page.waitForFunction(
        () => document.querySelectorAll('#gtriPanelDiagram [data-katex="1"]').length === 6
      );
      const read = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#gtriPanelDiagram [data-gd-label]')].map((e) => ({
            name: e.dataset.gdLabel,
            tex: e.dataset.mathSource,
            font: e.querySelector('text')?.getAttribute('font-family'),
            halo: e.getAttribute('stroke-width'),
            html: !!e.querySelector('foreignObject,math'),
          }))
        );
      const labels = await read();
      assert.deepEqual(
        labels.map((x) => x.name),
        ['α', 'β', 'γ', 'a', 'b', 'c']
      );
      assert.deepEqual(
        labels.map((x) => x.tex),
        ['\\alpha', '\\beta', '\\gamma', 'a', 'b', 'c']
      );
      for (const x of labels) {
        assert.equal(x.font, 'KaTeX_Math');
        assert.equal(x.halo, '1.1');
        assert(!x.html);
      }
      await page.locator('#q0').focus();
      await page.waitForFunction(
        () => document.getElementById('gtriPanelDiagram').dataset.activeFeature === 'α'
      );
      await page.evaluate(() => GTRIPage.setMode(0, 'I'));
      await page.waitForFunction(
        () => document.querySelectorAll('#gtriPanelDiagram [data-katex="1"]').length === 6
      );
      assert.deepEqual(
        (await read()).map((x) => x.name),
        labels.map((x) => x.name)
      );
      assert(!errors.length, errors.join(' | '));
    });
  });

if (pwPath)
  test('Round 107 standalone KaTeX SVG exports are HTML-free and work offline in both themes', async () => {
    await withPage(async (page, errors) => {
      await page.click('.pattern[data-pattern="III"]');
      for (const [i, v] of ['pi/2', 'pi/4', 'pi/8'].entries()) await page.locator('#q' + i).fill(v);
      await page.click('#solveBtn');
      await page.waitForSelector('#solutions .solution');
      const outputs = [];
      for (const theme of ['light', 'dark']) {
        if (theme === 'dark') await page.click('#themeBtn');
        await page.evaluate(async () => {
          await document.fonts.ready;
          HyperMathLabels.upgrade(document);
          await document.fonts.ready;
          HyperMathLabels.upgrade(document);
        });
        const svg = await page.evaluate(() => exportFigureSVG(currentFigure, 0));
        outputs.push({ theme, svg });
        fs.writeFileSync(testFile(`round107/katex-${theme}.svg`), svg);
        const labels = await page.evaluate((svg) => {
          const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
          if (doc.querySelector('parsererror,foreignObject,script,math'))
            throw Error('SVG has a parsing error, HTML container, script or MathML');
          return [...doc.querySelectorAll('[data-katex="1"]')].map((label) => ({
            font: label.querySelector('text')?.getAttribute('font-family'),
            halo: label.getAttribute('stroke-width'),
            stroke: label.getAttribute('stroke'),
          }));
        }, svg);
        assert(!svg.includes('http://www.w3.org/1999/xhtml'), theme + ' has no XHTML namespace');
        assert.equal(
          (svg.match(/@font-face/g) || []).length,
          20,
          theme + ' embeds all KaTeX fonts'
        );
        assert(!/href="https?:|src="https?:/.test(svg), theme + ' has no external assets');
        assert(labels.length >= 6, theme + ' exports mathematical glyphs');
        for (const label of labels) {
          assert(/KaTeX_/.test(label.font));
          assert.equal(label.halo, '1.1');
          assert.equal(label.stroke, theme === 'dark' ? '#171a1f' : '#ffffff');
        }
        for (const wanted of ['\\pi/2', '\\pi/4', '\\pi/8'])
          assert(outputs.at(-1).svg.includes(wanted), theme + ' retains inline angle source');
        assert(
          !svg.includes('data-math-rule-halo="1.1"'),
          theme + ' inline angles have no fraction rule'
        );
        const roleSVG = await page.evaluate(() =>
          exportFigureSVG(
            GTRI.figure({
              pattern: 'UUU',
              crossed: false,
              vertices: [Math.acosh(2), Math.acosh(2), Math.acosh(2)],
            }),
            0
          )
        );
        assert(
          (roleSVG.includes('fill="#1769aa"') && roleSVG.includes('fill="#c65327"')) ||
            (roleSVG.includes('fill="#67b7ed"') && roleSVG.includes('fill="#ff9b73"')),
          theme + ' side and measure colours'
        );
      }
      const ideal = await page.evaluate(() => {
        const f = GTRI.figure({ pattern: 'AAA', crossed: false, vertices: [0, 0, 0] });
        return exportFigureSVG(f, 0, 'poincare');
      });
      assert(
        ideal.includes('\\infty') && ideal.includes('∞'),
        'ideal side values use infinity in KaTeX and fallback source'
      );
      await page.context().setOffline(true);
      for (const { theme } of outputs) {
        await page.goto(pathToFileURL(testFile(`round107/katex-${theme}.svg`)).href);
        await page.evaluate(() => document.fonts.ready);
        const loaded = await page.evaluate(() => ({
          ns: document.documentElement.namespaceURI,
          glyphs: [...document.querySelectorAll('[data-katex="1"] text')].map((e) => ({
            font: getComputedStyle(e).fontFamily,
            width: e.getBBox().width,
          })),
          fonts: document.fonts.check('13px KaTeX_Math'),
        }));
        assert.equal(loaded.ns, 'http://www.w3.org/2000/svg');
        assert(loaded.fonts, theme + ' KaTeX font is available offline');
        assert(
          loaded.glyphs.length > 0 &&
            loaded.glyphs.every((x) => /KaTeX_/.test(x.font) && x.width > 0),
          theme + ' actual visible glyphs loaded'
        );
      }
      assert(!errors.length, errors.join(' | '));
    });
  });
else
  test('spec 3e: entering a figure through the four-pattern UI with angle 0 gives the engine solution', async () => {
    await withPage(async (page, errors) => {
      const cases = [
        { pp: 'III', ideal: [2], given: [0.8, 0.9, null], internal: 'IIA' }, // one ideal vertex
        { pp: 'III', ideal: [0, 1, 2], given: [null, null, null], internal: 'AAA' }, // ideal triangle
        { pp: 'IIU', ideal: [0, 1], given: [null, null, 0.6], internal: 'AAU' }, // two ideal vertices
        { pp: 'IUU', ideal: [1], given: [0.9, null, 0.7], internal: 'IAU' }, // one ideal vertex and a right angle
        // The engine's A positions are limited (AIU's given data does not solve; that is the engine, not the page): for
        // each I/U permutation the page maps to the engine's triplet and passes on exactly what the engine says.
        { pp: 'IUU', ideal: [2], given: [0.9, 0.7, null], internal: 'IUA' }, // the other permutation
        { pp: 'UUU', ideal: [], given: [0.9, 0.9, 0.9], internal: 'UUU' },
      ]; // no ideal pair
      for (const c of cases) {
        await page.click(`.pattern[data-pattern="${c.pp}"]`);
        await waitForInteraction(page);
        for (const k of c.ideal) await page.evaluate((k) => window.GTRIPage.setIdeal(k, true), k);
        for (let i = 0; i < 3; i++)
          if (!c.ideal.includes(i) && c.given[i] != null)
            await page.evaluate(([i, v]) => window.GTRIPage.set(i, String(v)), [i, c.given[i]]);
        await page.evaluate(() => window.GTRIPage.solve());
        await waitForInteraction(page);
        const ui = await page.evaluate(() => window.GTRIPage.state());
        // the engine, called with the same assumption (an internal pattern and the given data)
        const known = G.patterns.find((p) => p.name === c.internal);
        const ptn = known || {
          name: c.internal,
          types: [...c.internal],
          ideal: [...c.internal].filter((t) => t === 'A').length,
          dof: 3 - [...c.internal].filter((t) => t === 'A').length,
          crossable: [...c.internal].includes('U'),
        };
        const given = [...c.given];
        for (const k of c.ideal) given[k] = 0;
        for (let k = 0; k < 3; k++) if (c.internal[k] === 'A') given[k] = 0;
        const eng = G.solve(ptn, false, given);
        if (!eng.ok) {
          assert.equal(
            ui.solutions.length,
            0,
            `${c.internal}: the engine refused but the page shows solutions`
          );
          assert(ui.status.length > 0, `${c.internal}: the engine's message must be shown`);
          continue;
        }
        assert.equal(ui.solutions.length, eng.solutions.length, `${c.internal}: solution count`);
        const eq = (a, b) =>
          a.every(
            (x, i) =>
              x === b[i] ||
              (Number.isFinite(x) && Number.isFinite(b[i]) && Math.abs(x - b[i]) < 1e-9) ||
              (x === null && !Number.isFinite(b[i]))
          );
        for (let n = 0; n < ui.solutions.length; n++)
          assert(
            eq(Array.from(ui.solutions[n].quantities), Array.from(eng.solutions[n].quantities)),
            `${c.internal}: quantities differ`
          );
        // the displayed figure is named for what it is, and a zero angle is shown as 0
        assert(ui.figure.length > 0, `${c.internal}: no figure name`);
        for (const k of c.ideal) {
          assert.equal(ui.solutions[0].display[k], 0, `${c.internal}: display angle ${k}`);
        }
        if (c.internal === 'AAA') assert(/ideal triangle/.test(ui.figure), ui.figure);
        if (c.internal === 'IIA')
          assert(/triangle with one ideal vertex/.test(ui.figure), ui.figure);
        if (c.internal === 'AAU')
          assert(/quadrilateral with two ideal vertices/.test(ui.figure), ui.figure);
      }
      assert(!errors.length, errors.join(' | '));
    });
  });

test('Open in HyperFig transfers the current pattern and data in the URL hash', async () => {
  await withPage(async (page, errors) => {
    const popupPromise = page.waitForEvent('popup');
    await page.click('#openHyperFig');
    const popup = await popupPromise;
    const popupErrors = [];
    popup.on('pageerror', (e) => popupErrors.push(e.message));
    await popup.waitForLoadState('domcontentloaded');
    await popup.waitForFunction(
      () => window.HyperFig && window.HyperFig.state.objects.some((o) => o.type === 'gtri')
    );
    const out = await popup.evaluate(() => {
      const controller = window.HyperFig.state.objects.find((o) => o.type === 'gtri');
      return {
        hash: location.hash,
        internal: controller.internal,
        given: controller.given.map((e) => (e == null ? null : HyperGeometry.evalExpr(e))),
        solution: controller.solution.quantities,
      };
    });
    assert(decodeURIComponent(out.hash).includes('"variant":"UUU"'), out.hash);
    assert.equal(out.internal, 'UUU');
    assert(
      out.given.every((x, i) => (i < 3 ? Math.abs(x - Math.acosh(2)) < 1e-10 : x === null)),
      'field formulas arrive unchanged'
    );
    assert.equal(out.solution.length, 6);
    assert(!errors.length && !popupErrors.length, [...errors, ...popupErrors].join(' | '));
    await popup.close();
  });
});
