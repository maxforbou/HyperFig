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

test('× buttons act as presets of vertex modes and the conditional Crossed checkbox', async () => {
  await withPage(async (page, errors) => {
    const buttons = await page.evaluate(() =>
      [...document.querySelectorAll('.pattern')].map((b) => ({
        v: b.dataset.pattern,
        title: b.title,
        icon: b.querySelector('svg') && b.querySelector('svg').outerHTML.includes('polygon'),
      }))
    );
    assert.deepEqual(
      buttons.map((b) => b.v),
      ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU']
    );
    await page.evaluate(() => {
      for (let k = 0; k < 3; k++) GTRIPage.setMode(k, 'I');
    });
    assert(
      (await page.locator('#crossedToggle').isHidden()) &&
        (await page.evaluate(() => !window.crossedOn)),
      'Crossed hides and clears with no Distance'
    );
    await page.evaluate(() => GTRIPage.setMode(0, 'U'));
    assert(
      await page.locator('#crossedToggle').isVisible(),
      'Crossed is available when a Distance is chosen'
    );
    assert(!status0(page));
    for (const b of buttons.filter((x) => x.v.startsWith('×')))
      assert(/^×/.test(b.title) && /cross/.test(b.title), `${b.v}: tooltip ${b.title}`);
    // crossing data entered through a × button gives the engine's crossed solution
    const cases = [
      ['×IIU', [0.6, null, 2.8, 1.18, null, null], 'IIU'],
      ['×IUU', [null, 0.4, 2.8, 1.52, null, null], 'IUU'],
      ['×UUU', [null, null, null, 0.46, -1.56, 2.38], 'UUU'],
    ];
    for (const [btn, given, name] of cases) {
      await page.click(`.pattern[data-pattern="${btn}"]`);
      await waitForInteraction(page);
      await page.evaluate(() => clearInputs());
      for (let i = 0; i < 6; i++)
        if (given[i] != null)
          await page.evaluate(([i, v]) => window.GTRIPage.set(i, String(v)), [i, given[i]]);
      await page.evaluate(() => window.GTRIPage.solve());
      await page.waitForTimeout(120);
      const ui = await page.evaluate(() => window.GTRIPage.state());
      const eng = G.solve(name, true, given);
      assert(
        eng.ok && eng.solutions.some((x) => x.crossed),
        `${btn}: engine did not give a crossed solution: ${eng.error}`
      );
      assert.equal(ui.crossed, true, `${btn}: crossed state`);
      assert.equal(ui.solutions.length, eng.solutions.length, `${btn}: solution count`);
      assert(/crossed/.test(ui.status) || ui.solutions.length > 0, `${btn}: ${ui.status}`);
    }
    // a cross-type message still comes from the × button path
    await page.click('.pattern[data-pattern="×IIU"]');
    await waitForInteraction(page);
    await page.evaluate(() => clearInputs());
    for (const [i, v] of [
      [0, '1.0'],
      [1, '0.8'],
      [5, '0.5'],
    ])
      await page.evaluate(([i, v]) => window.GTRIPage.set(i, v), [i, v]);
    await page.evaluate(() => window.GTRIPage.solve());
    await page.waitForTimeout(120);
    assert(
      (await page.evaluate(() => window.GTRIPage.state().status)).length > 0,
      'the × button must report what the engine says'
    );
    assert(!errors.length, errors.join(' | '));
  });
});
test('crossed-only misses offer a working switch with the supplementary angle', async () => {
  await withPage(async (page, errors) => {
    await page.click('.pattern[data-pattern="IUU"]');
    for (const [i, v] of [
      [0, '2.0'],
      [1, '1.768'],
      [2, '0.574'],
    ])
      await page.evaluate(([i, v]) => window.GTRIPage.set(i, v), [i, v]);
    await page.evaluate(() => window.GTRIPage.solve());
    let ui = await page.evaluate(() => window.GTRIPage.state());
    assert(
      ui.status.includes('No convex figure') &&
        ui.status.includes('×IUU') &&
        ui.status.includes('1.141593'),
      ui.status
    );
    assert.equal(await page.locator('#switchAlternative').textContent(), 'Switch to ×IUU');
    await page.click('#switchAlternative');
    await waitForInteraction(page);
    ui = await page.evaluate(() => window.GTRIPage.state());
    assert(ui.crossed && ui.solutions.length > 0, ui.status);
    close(Array.from(ui.solutions[0].quantities)[0], Math.PI - 2, 1e-6);
    close(Number(await page.locator('#q0').inputValue()), Math.PI - 2, 1e-6);
    assert(!errors.length, errors.join(' | '));
  });
});
test('Poincare and Klein TikZ include the page labels and Klein SVG keeps the true pole in an enlarged viewBox', async () => {
  await withPage(async (page, errors) => {
    const out = await page.evaluate(() => {
      const f = GTRI.figure({ pattern: 'IIU', crossed: false, vertices: [1, 0.9, 0.5] }),
        poincare = tikz(f, 0),
        klein = tikzKlein(f, 0),
        svg = kleinFigureSVG(f, 0, true),
        doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
        marker = doc.querySelector('rect[stroke]'),
        x = Number(marker.getAttribute('x')) + 3,
        y = Number(marker.getAttribute('y')) + 3;
      return {
        poincare,
        klein,
        svg,
        marker: { x: (x - 320) / 280, y: (320 - y) / 280 },
        box: doc.documentElement.getAttribute('viewBox').split(/\s+/).map(Number),
        h: { x: f.dual[2][0] / f.dual[2][2], y: f.dual[2][1] / f.dual[2][2] },
      };
    });
    for (const [name, tex] of [
      ['poincare', out.poincare],
      ['klein', out.klein],
    ]) {
      for (const want of ['$a$', '$\\gamma = 0.500000$', '$a = 1.831292$', '$\\alpha = 1.000000$'])
        assert(tex.includes(want), `${name}: missing ${want}`);
      assert(!tex.includes('\\ln'), name + ': use log notation, not ln');
      fs.writeFileSync(testFile(`hypertrig-r42-${name}.tex`), tex);
      const latex = spawnSync(
        'pdflatex',
        ['-interaction=nonstopmode', '-halt-on-error', `hypertrig-r42-${name}.tex`],
        { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
      );
      if (latex.error && latex.error.code === 'ENOENT') continue;
      assert.equal(latex.status, 0, `${name}: pdflatex failed\n${latex.stdout}\n${latex.stderr}`);
      assert(fs.existsSync(testFile(`hypertrig-r42-${name}.pdf`)), name + ': PDF not written');
    }
    close(out.marker.x, out.h.x, 2e-5);
    close(out.marker.y, out.h.y, 2e-5);
    const [x, y, w, h] = out.box,
      px = 320 + 280 * out.h.x,
      py = 320 - 280 * out.h.y;
    assert(
      px >= x && px <= x + w && py >= y && py <= y + h,
      'true pole must be inside the enlarged SVG viewBox'
    );
    assert(!errors.length, errors.join(' | '));
  });
});
test('vertex values infer ideal and right angles, with no checkbox controls and legacy flag mapping', async () => {
  await withPage(async (page, errors) => {
    assert(!/rightbox|idealbox/.test(pageSource), 'ideal/right checkbox code must be gone');
    await page.click('.pattern[data-pattern="III"]');
    await page.evaluate(() => {
      GTRIPage.setIdeal(0, true);
      GTRIPage.set(1, '0.8');
      GTRIPage.set(2, '0.9');
      GTRIPage.solve();
    });
    const old = await page.evaluate(() => GTRIPage.state());
    assert(
      old.internals === 'AII' && old.solutions.length === 1,
      'legacy ideal flag still maps to AII'
    );
    await page.evaluate(() => {
      GTRIPage.set(0, '0deg');
      GTRIPage.solve();
    });
    const zero = await page.evaluate(() => GTRIPage.state());
    assert(
      zero.internals === old.internals &&
        JSON.stringify(zero.solutions) === JSON.stringify(old.solutions),
      'typed zero gives the same solutions and pattern as the old ideal checkbox'
    );
    await page.evaluate(() => GTRIPage.set(0, ''));
    const cleared = await page.evaluate(() => GTRIPage.state());
    assert(
      cleared.internals === 'III' && !cleared.ideal.length,
      'clearing the vertex returns to the previous ordinary pattern'
    );
    await page.evaluate(() => {
      rightAngles.add(0);
      GTRIPage.set(1, '0.4');
      GTRIPage.set(2, '0.4');
      GTRIPage.set(0, 'pi/2');
      GTRIPage.solve();
    });
    const right = await page.evaluate(() => {
      const state = GTRIPage.state();
      return { ...state, right: [...rightAngles] };
    });
    assert(
      right.internals === 'III' && right.right.includes(0) && right.solutions.length > 0,
      'right angle evaluates and names an ordinary right triangle'
    );
    await page.evaluate(() => {
      GTRIPage.set(0, '90deg');
      GTRIPage.solve();
    });
    const degree = await page.evaluate(() => {
      const state = GTRIPage.state();
      return { ...state, right: [...rightAngles] };
    });
    assert(
      JSON.stringify(degree.solutions) === JSON.stringify(right.solutions) &&
        degree.internals === 'III',
      '90deg parses as π/2 without changing the solution classification'
    );
    await page.evaluate(() => {
      GTRIPage.set(0, 'π/2');
      GTRIPage.solve();
    });
    const radians = await page.evaluate(() => {
      const state = GTRIPage.state();
      return { ...state, right: [...rightAngles] };
    });
    assert(
      JSON.stringify(radians.solutions) === JSON.stringify(right.solutions),
      'π/2 gives the same right-angle data as pi/2'
    );
    assert(
      (await page.locator('#q0').getAttribute('title')) ===
        '0 = asymptotic (ideal), π/2 = right angle',
      'field tooltip describes the conventions honestly'
    );
    assert(!errors.length, errors.join(' | '));
  });
});
test('reduced pi fractions share the main app denominator and TeX rules', () => {
  for (const [ratio, plain] of [
    [1 / 2, 'π/2'],
    [1 / 4, 'π/4'],
    [3 / 4, '3π/4'],
    [2 / 3, '2π/3'],
    [4 / 5, '4π/5'],
    [3 / 7, '3π/7'],
    [1 / 8, 'π/8'],
    [4 / 9, '4π/9'],
    [7 / 10, '7π/10'],
    [5 / 12, '5π/12'],
  ])
    assert.equal(G.formatPiFraction(ratio * Math.PI), plain, ratio);
  assert.equal(G.formatPiFraction((3 * Math.PI) / 4, true), '\\frac{3\\pi}{4}');
  assert.equal(G.formatPiFraction(Math.PI / 2, true), '\\frac{\\pi}{2}');
  assert.equal(G.formatPiFraction(0), '0');
  assert.equal(G.formatPiFraction(Math.PI), 'π');
  assert.equal(G.formatPiFraction(1.2), null, 'a non-fraction must fall back to decimals');
  assert.equal(
    G.exactPiFraction(Math.PI / 25),
    null,
    'the shared maximum denominator is 24, as in HyperFig'
  );
});
test('HyperTrig canvas, solutions, identities, SVG and TikZ use reduced fractions', async () => {
  await withPage(async (page, errors) => {
    await page.waitForFunction(() => window.GTRIPage && document.getElementById('q0'));
    await page.click('.pattern[data-pattern="III"]');
    await page.waitForSelector('#q0');
    for (const [i, v] of ['pi/2', 'pi/4', 'pi/8'].entries()) await page.locator('#q' + i).fill(v);
    await page.click('#solveBtn');
    await waitForInteraction(page);
    const out = await page.evaluate(() => ({
      canvas: document.getElementById('view').textContent,
      solutions: document.getElementById('solutions').textContent,
      identities: document.getElementById('identities').textContent,
      svg: figureSVG(currentFigure, 0, true),
      tex: tikz(currentFigure, 0),
      kleinTex: tikzKlein(currentFigure, 0),
      decimal: GTRI.formatPiFraction(1.2) === null && fmtAngle(1.2),
    }));
    for (const wanted of ['α=π/2', 'β=π/4', 'γ=π/8']) {
      assert(
        out.canvas.includes(wanted) && out.svg.includes(wanted),
        `canvas/SVG missing ${wanted}: ${out.canvas}`
      );
    }
    for (const unwanted of ['6π/12', '3π/12'])
      for (const [name, text] of Object.entries({
        canvas: out.canvas,
        solutions: out.solutions,
        identities: out.identities,
        svg: out.svg,
        tex: out.tex,
        kleinTex: out.kleinTex,
      }))
        assert(!text.includes(unwanted), `${name} contains ${unwanted}`);
    assert(
      out.solutions.includes('π/2') &&
        out.solutions.includes('π/4') &&
        out.solutions.includes('π/8'),
      'solution list also reduces angle fractions: ' + out.solutions
    );
    assert(!out.identities.includes('6π/12'), 'identities contain an unreduced fraction');
    for (const wanted of ['\\pi/2', '\\pi/4', '\\pi/8'])
      assert(
        out.tex.includes(wanted) && out.kleinTex.includes(wanted),
        `TikZ/Klein TikZ missing inline ${wanted}`
      );
    assert(out.decimal === '1.200000', 'non-fraction angle remains decimal: ' + out.decimal);
    fs.writeFileSync(testFile(`hypertrig-r66-fractions.tex`), out.tex);
    fs.writeFileSync(testFile(`hypertrig-r66-fractions.svg`), out.svg);
    const latex = spawnSync(
      'pdflatex',
      ['-interaction=nonstopmode', '-halt-on-error', 'hypertrig-r66-fractions.tex'],
      { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
    );
    if (!(latex.error && latex.error.code === 'ENOENT'))
      assert.equal(
        latex.status,
        0,
        'fraction TikZ must compile\n' + latex.stdout + '\n' + latex.stderr
      );
    assert(!errors.length, errors.join(' | '));
  });
});
test('Round 96 the initial figure fits at four sizes, the picker is 4+3, and invalid data disables exports', async () => {
  await withPage(async (page, errors) => {
    assert.equal(
      await page.locator('.patterns .pattern').count(),
      7,
      'seven familiar pattern choices'
    );
    for (const [width, height] of [
      [1024, 768],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.reload();
      await page.waitForFunction(() => window.GTRIPage && GTRIPage.state().solutions.length > 0);
      await page.setViewportSize({ width, height });
      await waitForInteraction(page);
      const gtriDiagramWidth = await page
        .locator('#gtriPanelDiagram')
        .evaluate((e) => e.getBoundingClientRect().width);
      assert(
        gtriDiagramWidth >= 140 && gtriDiagramWidth <= 160.5,
        `panel diagram stays compact at ${width}: ${gtriDiagramWidth}`
      );
      const boxed = await page.evaluate(() => {
        const v = document.getElementById('view').getBoundingClientRect(),
          s = document.querySelector('#view svg').getBoundingClientRect(),
          c = document.querySelector('#view svg circle').getBoundingClientRect(),
          caption = document.querySelector('#view .figcaption').getBoundingClientRect();
        return {
          v: { x: v.x, y: v.y, r: v.right, b: v.bottom },
          s: { x: s.x, y: s.y, r: s.right, b: s.bottom },
          c: { x: c.x, y: c.y, r: c.right, b: c.bottom },
          caption: { x: caption.x, y: caption.y, r: caption.right, b: caption.bottom },
          cols: getComputedStyle(document.getElementById('patterns')).gridTemplateColumns.split(' ')
            .length,
          panel: document.getElementById('panel').getBoundingClientRect().width,
          exports: [
            document.getElementById('svgBtn').disabled,
            document.getElementById('tikzBtn').disabled,
          ],
          body: document.body.scrollHeight === innerHeight,
        };
      });
      const inside = (q) =>
        q.x >= boxed.v.x - 0.5 &&
        q.r <= boxed.v.r + 0.5 &&
        q.y >= boxed.v.y - 0.5 &&
        q.b <= boxed.v.b + 0.5;
      assert(
        inside(boxed.s) && inside(boxed.c) && inside(boxed.caption) && boxed.body,
        `${width}: SVG, disk and caption stay in the view: ${JSON.stringify(boxed)}`
      );
      assert.equal(boxed.cols, 4, `${width}: four columns gives 4+3`);
      assert.equal(boxed.panel, width >= 1440 ? 480 : 390);
      assert(
        boxed.exports.every((x) => !x),
        'valid initial solve enables both exports'
      );
      await page.locator('#q0').fill('zzz()');
      await page.click('#solveBtn');
      const bad = await page.evaluate(() => ({
        disabled: [
          document.getElementById('svgBtn').disabled,
          document.getElementById('tikzBtn').disabled,
        ],
        figure: !!currentFigure,
        message: document.getElementById('status').textContent,
      }));
      assert(
        bad.disabled.every(Boolean) && !bad.figure && /Unknown name zzz/.test(bad.message),
        `${width}: invalid solve clears figure and disables SVG/TikZ: ${JSON.stringify(bad)}`
      );
    }
    assert(!errors.length, errors.join(' | '));
  });
});
test('Round 97 every canonical pattern is reachable in HyperTrig, derived from the same solver values', async () => {
  await withPage(async (page, errors) => {
    function GTRIPageSolver(base, ide, vertices, crossed) {
      return page.evaluate(
        ([base, ide, vertices, crossed]) =>
          GTRI.solve(
            {
              name: base,
              types: [...base],
              ideal: ide.length,
              dof: 3 - ide.length,
              crossable: base.includes('U'),
            },
            crossed,
            vertices
          ),
        [base, ide, vertices, crossed]
      );
    }
    for (const crossed of [false, true])
      for (const [name, input] of Object.entries(ROUND97_PLAIN)) {
        if (crossed && !name.includes('U')) continue;
        const vertices = crossed ? ROUND97_CROSSED[name] : input;
        await page.goto(new URL('../../hypertrig.html', import.meta.url).href);
        await page.waitForFunction(() => window.GTRIPage && GTRIPage.state().solutions.length > 0);
        await page.evaluate(() => {
          for (let k = 0; k < 3; k++) GTRIPage.setMode(k, 'I');
          GTRIPage.setCrossed(false);
          GTRIPage.setIdeal(0, false);
          GTRIPage.setIdeal(1, false);
          GTRIPage.setIdeal(2, false);
          for (let i = 0; i < 6; i++) GTRIPage.set(i, '');
        });
        for (let k = 0; k < 3; k++)
          await page
            .locator(`[data-vertex-mode="${k}"][data-mode="${name[k] === 'U' ? 'U' : 'I'}"]`)
            .click();
        if (crossed) await page.locator('#crossed').check();
        for (let k = 0; k < 3; k++) await page.locator('#q' + k).fill(String(vertices[k]));
        await page.locator('#solveBtn').click();
        await waitForInteraction(page);
        const out = await page.evaluate(() => ({
          pattern: GTRIPage.state().internals,
          crossed: GTRIPage.state().crossed,
          diagram: document.getElementById('gtriPanelDiagram').dataset.pattern,
          solutions: GTRIPage.state().solutions,
          ideal: GTRIPage.state().ideal,
          status: GTRIPage.state().status,
        }));
        assert.equal(out.pattern, name, `${crossed ? '×' : ''}${name}: derived internal pattern`);
        assert.equal(out.crossed, crossed, `${crossed ? '×' : ''}${name}: Crossed state`);
        assert.equal(
          out.diagram,
          (crossed ? '×' : '') + name,
          `${crossed ? '×' : ''}${name}: live diagram`
        );
        const base = name,
          ide = vertices.flatMap((v, i) => (v === 0 ? [i] : [])),
          expected = await GTRIPageSolver(base, ide, vertices, crossed);
        assert(
          out.solutions.length === expected.solutions.length,
          `${crossed ? '×' : ''}${name}: solution count ${out.status}`
        );
        const a = out.solutions[0],
          e = expected.solutions[0];
        assert(
          a &&
            e &&
            a.quantities.every(
              (v, i) =>
                v === e.quantities[i] ||
                (Number.isFinite(v) && Math.abs(v - e.quantities[i]) < 1e-8)
            ),
          `${crossed ? '×' : ''}${name}: values ${JSON.stringify({ actual: a && a.quantities, expected: e && e.quantities })}`
        );
      }
    await page.evaluate(() => {
      GTRIPage.setCrossed(false);
      for (let k = 0; k < 3; k++) GTRIPage.setMode(k, k === 1 ? 'I' : 'U');
    });
    assert.equal(
      await page.locator('#gtriPanelDiagram').getAttribute('data-pattern'),
      'UIU',
      'a noncanonical mode permutation still updates the shared engine diagram'
    );
    assert(!errors.length, errors.join(' | '));
  });
});
test('Round 97 old HyperTrig scene files map patterns back into vertex toggles', async () => {
  await withPage(async (page, errors) => {
    for (const [name, crossed] of [
      ['IIA', false],
      ['AAU', true],
    ]) {
      const values = crossed ? ROUND97_CROSSED.AAU : ROUND97_PLAIN.IIA,
        scene = { version: 1, pattern: crossed ? 'IIU' : name, crossed, given: values };
      await page.locator('#fileInput').setInputFiles({
        name: 'old-gtri.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(scene)),
      });
      await page.waitForFunction((name) => GTRIPage.state().internals === name, name);
      const out = await page.evaluate(() => ({
        pattern: GTRIPage.state().internals,
        mode: GTRIPage.state().pattern,
        crossed: GTRIPage.state().crossed,
        diagram: document.getElementById('gtriPanelDiagram').dataset.pattern,
        ideal: GTRIPage.state().ideal,
        modes: [...document.querySelectorAll('[data-vertex-mode].active')].map(
          (b) => b.dataset.mode
        ),
      }));
      assert.equal(out.pattern, name);
      assert.equal(out.mode, name.replace(/A/g, 'I'));
      assert.equal(out.crossed, crossed);
      assert.equal(out.diagram, (crossed ? '×' : '') + name);
      assert.equal(
        out.modes.join(''),
        name.replace(/A/g, 'I'),
        `${name}: per-vertex restored modes`
      );
      assert.equal(
        out.ideal.join(','),
        [...name].flatMap((t, k) => (t === 'A' ? [k] : [])).join(','),
        `${name}: ideal flags restored from the legacy pattern`
      );
      assert(
        await page.evaluate(() => GTRIPage.state().solutions.length > 0),
        `${name}: legacy solve still works`
      );
    }
    assert(!errors.length, errors.join(' | '));
  });
});
