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
  test('Round 130c visible formula labels are KaTeX, not raw commands', async () => {
    await withPage(async (page, errors) => {
      await page.click('.pattern[data-pattern="UUU"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [0, 'theta'],
        [4, 'b'],
        [5, 'c'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-row').length === 3
      );
      const state = await page.evaluate(() => ({
        errors: document.querySelectorAll('.katex-error').length,
        steps: [...document.querySelectorAll('.formula-order .katex-html')].map(
          (e) => e.textContent
        ),
        body: [...document.querySelectorAll('#formulas .katex-html')].map((e) => e.textContent),
      }));
      assert.equal(state.errors, 0);
      assert.deepEqual(state.steps, ['a', 'β', 'γ']);
      assert(state.body.every((e) => !e.includes('\\') && !e.includes('arccosh')));
      await page.click('.pattern[data-pattern="×IIU"]');
      await page.click('[data-vertex-mode="0"][data-mode="U"]');
      const values = [1.73, String(Math.PI - 3), String(0.08)];
      for (const [i, v] of values.entries()) await page.locator('#q' + i).fill(String(v));
      await page.click('#solveBtn');
      await page.waitForFunction(() => GTRIPage.state().solutions.length === 1);
      await page.locator('#q1').fill('beta');
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-row').length > 0
      );
      assert.equal(await page.locator('.katex-error').count(), 0);
      assert.equal(
        await page.locator('#status').textContent(),
        'Symbolic formulas; enter numbers to draw.'
      );
      assert(!errors.length, errors.join(' | '));
    });
  });
if (pwPath)
  test('Round 131 live symbolic invalidation and branch-specific notation', async () => {
    await withPage(async (page, errors) => {
      await page.click('.pattern[data-pattern="IUU"]');
      await page.evaluate(() => clearInputs());
      await page.locator('[data-vertex-mode="1"][data-mode="U"]').click();
      for (const [i, v] of ['d0', 'angle', 'd2'].entries()) await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-branch').length === 1
      );
      await page.check('#crossed');
      await page.waitForFunction(
        () =>
          GTRIPage.state().crossed &&
          document.querySelectorAll('#formulas .formula-branch').length === 2
      );
      assert.equal(await page.evaluate(() => GTRIPage.pattern), 'IUU');
      assert(await page.locator('#solutions').isHidden());
      assert(!(await page.locator('#formulas').textContent()).includes('No solution computed.'));
      await page.click('.pattern[data-pattern="III"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [2, 'gamma'],
        [3, 'a'],
        [4, 'b'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-branch').length === 1
      );
      await page
        .locator('#formulas')
        .evaluate((e) => (window.__firstFormulaDefinitions = e.textContent));
      await page.locator('[data-vertex-mode="2"][data-mode="U"]').click();
      await page.evaluate(
        () =>
          (window.__changedFormulaDefinitions = document.querySelector(
            '#formulas .formula-definitions'
          )?.textContent)
      );
      assert.notEqual(
        await page.evaluate(() => window.__firstFormulaDefinitions),
        await page.evaluate(() => window.__changedFormulaDefinitions)
      );
      await page.click('.pattern[data-pattern="III"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [0, 'alpha'],
        [3, 'a'],
        [4, 'b'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-branch').length === 2
      );
      const defs = await page.locator('#formulas .formula-definitions').allTextContents();
      assert.equal(defs.length, 2);
      assert(defs[0].includes('X_{-}'));
      assert(defs[1].includes('X_{+}'));
      assert(!defs[1].includes('X_{-}'));
      assert.equal(await page.locator('#formulas .katex-error').count(), 0);
      assert(!errors.length, errors.join(' | '));
    });
  });

test('Round 147 versioned state round trips and crossed ideal rejection', () => {
  const names = [...G.patterns.map((p) => p.name), 'AII', 'UUI', 'AIU', 'AUI', 'AAU', 'AUU', 'AAA'];
  for (const pattern of names) {
    const state = {
      pattern,
      pagePattern: pattern,
      ideal: [...pattern].flatMap((t, i) => (t === 'A' ? [i] : [])),
      crossed: false,
      given: [...pattern].map((t, i) => (t === 'A' ? 0 : 0.8)),
    };
    const json = G.serializeState(state),
      decoded = G.parseState(json);
    assert.equal(decoded.version, 2);
    assert.equal(decoded.pattern, pattern);
    assert.equal(decoded.pagePattern, pattern);
    assert.deepEqual(Array.from(decoded.ideal), state.ideal);
    assert.deepEqual(Array.from(decoded.given), state.given);
    assert.equal(decoded.crossed, false);
  }
  for (const [pattern, given] of [
    ['III', ['pi/3', 'pi/4', 'pi/5', null, null, null]],
    ['IIU', [1, 1.2, 0.8, null, null, null]],
    ['IUU', [0.9, 1.1, 0.7, null, null, null]],
  ]) {
    const decoded = G.parseState(JSON.stringify({ version: 1, pattern, crossed: false, given }));
    assert.equal(decoded.pattern, pattern);
    assert.equal(decoded.legacyPattern, undefined);
  }
  for (const [pattern, renamed] of [
    ['III', 'AAA'],
    ['IIU', 'AAU'],
    ['IUU', 'AUU'],
  ]) {
    const decoded = G.parseState(
      JSON.stringify({ version: 1, pattern, crossed: false, given: [0, 0, 0, null, null, null] })
    );
    assert.equal(decoded.pattern, renamed);
    assert.equal(decoded.legacyPattern, pattern);
  }
  const legacy = G.parseState(
    JSON.stringify({
      version: 1,
      pattern: 'VVV',
      crossed: false,
      given: [null, null, null, null, null, null],
    })
  );
  assert.equal(legacy.pattern, 'III');
  const crossedIdeal = G.solve('AAA', true, [0, 0, 0]);
  assert(!crossedIdeal.ok && /no crossed variant/.test(crossedIdeal.error));
});

if (pwPath)
  test('Round 147b HyperTrig angle labels sit beyond their arcs with inline values', async () => {
    await withPage(async (page, errors) => {
      for (const cfg of [
        {
          pattern: 'III',
          values: ['pi/3', 'pi/4', 'pi/5'],
          expected: ['\\alpha = \\pi/3', '\\beta = \\pi/4', '\\gamma = \\pi/5'],
        },
        { pattern: 'IIU', values: ['1', '1.2', '0.8'], expected: null },
      ]) {
        await page.click(`.pattern[data-pattern="${cfg.pattern}"]`);
        for (const [i, v] of cfg.values.entries()) await page.locator('#q' + i).fill(v);
        await page.click('#solveBtn');
        await page.waitForFunction(() => currentFigure && currentFigure.points.some(Boolean));
        const report = await page.evaluate(() => {
          const f = currentFigure,
            kf = placementModelFigure(f, 'klein'),
            arcs = figureAngleArcs(f, 0.1),
            kleinArcs = figureAngleArcs(kf, 0.1),
            rows = [];
          for (let k = 0; k < 3; k++)
            if (f.pattern[k] === 'I') {
              const arc = arcs.shift(),
                at = f.points[k],
                mid = arc[Math.floor(arc.length / 2)],
                length = Math.hypot(mid.x - at.x, mid.y - at.y),
                u = { x: (mid.x - at.x) / length, y: (mid.y - at.y) / length },
                karc = kleinArcs.shift(),
                kat = kf.points[k],
                kmid = karc[Math.floor(karc.length / 2)],
                klength = Math.hypot(kmid.x - kat.x, kmid.y - kat.y),
                ku = { x: (kmid.x - kat.x) / klength, y: (kmid.y - kat.y) / klength };
              rows.push({
                k,
                at,
                u,
                kat,
                ku,
                tex: displayFigureTex(f, k),
                point: angleLabelPoint(f, k, 'poincare'),
                paperPoint: angleLabelPoint(f, k, 'poincare', 0.0625, {
                  scale: 151.1811,
                  fontSize: 10.6667,
                }),
                kleinPoint: angleLabelPoint(f, k, 'klein'),
                kleinPaperPoint: angleLabelPoint(f, k, 'klein', 0.0625, {
                  scale: 105.8815,
                  fontSize: 10.6667,
                }),
              });
            }
          return {
            rows,
            disk: tikz(f, 0),
            klein: tikzKlein(f, 0),
            svg: figureSVG(f, 0),
            kleinSvg: kleinFigureSVG(f, 0),
          };
        });
        assert.equal(report.rows.length, cfg.pattern === 'III' ? 3 : 2);
        for (const [rowIndex, row] of report.rows.entries()) {
          const check = (actual, at, u, arcRadius, label) => {
            const radius = Math.hypot(actual.x - at.x, actual.y - at.y);
            assert(
              radius >= arcRadius + 0.06 - 1e-12 && radius <= arcRadius + 2.06 + 1e-12,
              `${cfg.pattern} ${label} bounded clearance radius`
            );
            const expected = { x: at.x + radius * u.x, y: at.y + radius * u.y };
            assert(
              Math.hypot(actual.x - expected.x, actual.y - expected.y) < 1e-12,
              `${cfg.pattern} ${label} follows the bisector`
            );
          };
          for (const [actual, arcRadius] of [
            [row.point, 0.1],
            [row.paperPoint, 0.0625],
          ])
            check(actual, row.at, row.u, arcRadius, `angle ${row.k}`);
          const paper = row.paperPoint;
          assert(
            report.disk.includes(`(${paper.x.toFixed(7)},${paper.y.toFixed(7)})`),
            `${cfg.pattern} TikZ uses the collision-cleared offset`
          );
          for (const [actual, arcRadius] of [
            [row.kleinPoint, 0.1],
            [row.kleinPaperPoint, 0.0625],
          ])
            check(actual, row.kat, row.ku, arcRadius, `Klein angle ${row.k}`);
          const kpaper = row.kleinPaperPoint;
          assert(
            report.klein.includes(`(${kpaper.x.toFixed(7)},${kpaper.y.toFixed(7)})`),
            `${cfg.pattern} Klein TikZ uses the collision-cleared offset`
          );
          assert(!row.tex.includes('\\frac'), 'angle label must be inline: ' + row.tex);
          if (cfg.expected) assert.equal(row.tex, cfg.expected[rowIndex]);
        }
        if (cfg.expected)
          for (const text of ['α=π/3', 'β=π/4', 'γ=π/5'])
            assert(report.svg.includes(`data-math-text="${text}"`), 'one-line SVG label ' + text);
        if (cfg.pattern === 'III') {
          const file = testFile('round147b-angle-labels.tex');
          fs.writeFileSync(file, report.disk);
          const latex = spawnSync(
            'pdflatex',
            ['-interaction=nonstopmode', '-halt-on-error', file],
            { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
          );
          if (!(latex.error && latex.error.code === 'ENOENT'))
            assert.equal(
              latex.status,
              0,
              'III inline-angle TikZ must compile\n' + latex.stdout + '\n' + latex.stderr
            );
        }
        fs.writeFileSync(testFile(`round147b-${cfg.pattern}-angle-labels.svg`), report.svg);
        fs.writeFileSync(
          testFile(`round147b-${cfg.pattern}-angle-labels-klein.svg`),
          report.kleinSvg
        );
      }
      assert(!errors.length, errors.join(' | '));
    });
  });

if (pwPath)
  test('Round 147 crossed IIU Klein TikZ compiles', async () => {
    await withPage(async (page, errors) => {
      await page.click('.pattern[data-pattern="×IIU"]');
      for (const [i, v] of [0.3, 0.4, 2].entries()) await page.locator('#q' + i).fill(String(v));
      await page.click('#solveBtn');
      await page.waitForFunction(() => currentFigure && currentFigure.crossed);
      const tex = await page.evaluate(() => tikzKlein(currentFigure, 0)),
        file = testFile('round147-xIIU-klein.tex');
      fs.writeFileSync(file, tex);
      const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', file], {
        cwd: testDirectory(),
        encoding: 'utf8',
        timeout: 120000,
      });
      if (!(latex.error && latex.error.code === 'ENOENT'))
        assert.equal(
          latex.status,
          0,
          '×IIU Klein TikZ must compile\n' + latex.stdout + '\n' + latex.stderr
        );
      assert(!errors.length, errors.join(' | '));
    });
  });
