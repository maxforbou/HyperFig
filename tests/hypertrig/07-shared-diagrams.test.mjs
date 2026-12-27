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
  test('Round 114 ideal/right-angle data stay ordered through drawing, identities, TikZ and handoff', async () => {
    await withPage(async (page, errors) => {
      for (const [width, height] of [
        [1440, 900],
        [1024, 768],
      ]) {
        await page.setViewportSize({ width, height });
        await page.reload();
        await page.waitForFunction(() => window.GTRIPage && GTRIPage.state().solutions.length > 0);
        assert.equal(
          await page.locator('#panel').evaluate((e) => e.scrollTop),
          0,
          `initial Data stays at the top at ${width}`
        );
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.reload();
      await page.waitForFunction(() => window.GTRIPage);
      await page.click('.pattern[data-pattern="III"]');
      for (const [i, v] of [
        [0, '0'],
        [1, 'pi/2'],
        [2, 'pi/3'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.click('#solveBtn');
      await waitForInteraction(page);
      const first = await page.evaluate(() => {
        const sol = solutions[0],
          f = currentFigure,
          identities = GTRI.identities(sol.internalPattern, false, {
            solution: { ...sol, pattern: sol.internalPattern },
            right: [1],
          });
        return {
          ui: GTRIPage.state(),
          pattern: f.pattern,
          side: f.sides[0].length,
          quantities: f.quantities,
          detG: f.detG,
          identityText: $('identities').textContent,
          residuals: identities.map((x) => x.check({ ...sol, pattern: sol.internalPattern })),
          tex: tikz(f, 0),
          screen: figureSVG(f, 0),
          klein: kleinFigureSVG(f, 0),
          kleinTex: tikzKlein(f, 0),
        };
      });
      assert.equal(first.ui.internals, 'AII');
      assert.equal(first.pattern, 'AII');
      assert(
        await page.locator('#gtriPanelDiagram svg').count(),
        'the live ideal/right diagram is not an error message'
      );
      assert(
        (await page.locator('#solutions tr').allTextContents()).some((text) =>
          text.startsWith('γ')
        ),
        'the third angle is labelled γ, not the fixed ideal zero'
      );
      assert(
        Math.abs(first.ui.solutions[0].display[2] - Math.PI / 3) < 1e-14,
        'the entered γ remains π/3'
      );
      assert(Math.abs(first.side - 0.5493061443340551) < 1e-12);
      assert(Math.abs(first.quantities[3] - first.side) < 1e-14);
      assert(Math.abs(first.detG + 0.25) < 1e-12);
      assert(
        first.ui.solutions[0].quantities[4] === Infinity &&
          first.ui.solutions[0].display[4] === Infinity,
        'infinite ideal sides stay infinite'
      );
      assert(first.identityText.includes('Right angle with an ideal vertex: cosh a = 1 / sin γ'));
      assert(
        first.residuals.every((x) => Math.abs(x) < 1e-8),
        'every displayed identity checks on the ordered figure: ' + first.residuals
      );
      assert(
        first.tex.includes('a = 0.549306') && !first.tex.includes('a = \\infty'),
        'TikZ draws the same finite side'
      );
      assert(first.tex.includes('\\gamma = \\pi/3'), 'TikZ keeps the actual γ inline');
      assert(
        first.klein.includes('<title>AII') && first.kleinTex.includes('a = 0.549306'),
        'Klein view and export keep the ordered AII data'
      );
      assert(
        !first.screen.includes('α=0'),
        'ideal α has no finite-angle label in the Poincaré drawing'
      );
      fs.writeFileSync(testFile(`round114-ideal-right.tex`), first.tex);
      const popupPromise = page.context().waitForEvent('page');
      await page.click('#openHyperFig');
      const popup = await popupPromise;
      await popup.waitForLoadState();
      await popup.waitForFunction(
        () => window.HyperFig && HyperFig.state.objects.some((o) => o.type === 'gtri')
      );
      await popup.locator('button[data-tool="generalizedTriangle"]').click();
      assert(
        await popup.locator('#gtDiagram svg').count(),
        'the HyperFig handoff renders the same ideal/right panel diagram'
      );
      assert(
        !(await popup.locator('#gtStatus').textContent()).includes('Diagram −'),
        'the handoff has no diagram exception'
      );
      const handed = await popup.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'gtri'),
          f = GTRI.figure(o.solution);
        return {
          internal: o.internal,
          variant: o.variant,
          types: o.solution.pattern.types,
          quantities: o.solution.quantities,
          side: f.sides[0].length,
          status: $('gtStatus').textContent,
        };
      });
      assert.equal(handed.internal, 'AII');
      assert.equal(handed.variant, 'III');
      assert.equal(handed.types.join(''), 'AII');
      assert(
        Math.abs(handed.quantities[2] - Math.PI / 3) < 1e-14 &&
          Math.abs(handed.side - 0.5493061443340551) < 1e-12
      );
      assert(
        handed.quantities.slice(4).every((x) => x === Infinity),
        'handoff does not invent finite ideal sides'
      );
      await popup.close();
      for (const [i, v] of [
        [0, '0'],
        [1, 'pi/2'],
        [2, 'acosh(2)'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.click('#solveBtn');
      await waitForInteraction(page);
      const alternate = await page.evaluate(() => ({
        count: solutions.length,
        display: solutions[0].displayQuantities,
        side: currentFigure.sides[0].length,
        tex: tikz(currentFigure, 0),
      }));
      assert.equal(alternate.count, 1, 'the alternative data have one normalized solution');
      assert(Math.abs(alternate.side - 0.2566091487509464) < 1e-12);
      assert(
        alternate.display[3] === alternate.side &&
          alternate.display[4] === Infinity &&
          alternate.display[5] === Infinity
      );
      fs.writeFileSync(testFile(`round114-ideal-right-alt.tex`), alternate.tex);
      await page.click('.pattern[data-pattern="III"]');
      for (let i = 0; i < 3; i++) await page.locator('#q' + i).fill('0.9');
      await page.click('#solveBtn');
      await page.waitForFunction(
        () => document.querySelectorAll('#identities .identity').length === 9
      );
      assert(!errors.length, errors.join(' | '));
      for (const name of ['round114-ideal-right', 'round114-ideal-right-alt']) {
        const latex = spawnSync(
          'pdflatex',
          ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'],
          { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
        );
        if (!(latex.error && latex.error.code === 'ENOENT'))
          assert.equal(
            latex.status,
            0,
            name + ' TikZ compiles\n' + latex.stdout + '\n' + latex.stderr
          );
      }
    });
  });
if (pwPath)
  test('Round 115 every HyperTrig preset leaves the first Data field visible', async () => {
    await withPage(async (page, errors) => {
      const names = await page
        .locator('.pattern')
        .evaluateAll((buttons) => buttons.map((b) => b.dataset.pattern));
      for (const [width, height] of [
        [1440, 900],
        [1024, 768],
      ]) {
        await page.setViewportSize({ width, height });
        for (const name of names) {
          await page.locator(`.pattern[data-pattern="${name}"]`).click();
          await waitForInteraction(page);
          assert.equal(
            await page.locator('#panel').evaluate((e) => e.scrollTop),
            0,
            `${width}/${name}: preset does not move Data above its top`
          );
          const visible = await page.evaluate(() => {
            const p = $('panel').getBoundingClientRect(),
              q = $('q0').getBoundingClientRect();
            return p.top <= q.top && q.bottom <= p.bottom;
          });
          assert(visible, `${width}/${name}: q0 must be visible after choosing the preset`);
        }
      }
      assert(!errors.length, errors.join(' | '));
    });
  });

test('Round 126 shared squares follow incident carrier tangents for all patterns', () => {
  const dc = { console };
  vm.createContext(dc);
  vm.runInContext(source[1] + '\nthis.GTRI=GTRI;', dc);
  vm.runInContext(diagram, dc);
  const D = dc.GTRIDiagram;
  function check(m, f, leg = m.leg) {
    const at =
      m.key[0] === 'I'
        ? f.points[Number(m.key.slice(1))]
        : f.feet[Number(m.key[1])].find((foot) => foot.line === Number(m.key.split('-')[1])).point;
    assert(at, m.key + ' has an exact engine anchor');
    const [a, b, c] = m.points;
    for (const q of m.points)
      assert(
        Number.isFinite(q.x) && Number.isFinite(q.y),
        m.key + ' has finite square coordinates'
      );
    const u = { x: a.x - at.x, y: a.y - at.y },
      v = { x: c.x - at.x, y: c.y - at.y };
    close(Math.hypot(u.x, u.y), leg, 1e-8);
    close(Math.hypot(v.x, v.y), leg, 1e-8);
    close(u.x * v.x + u.y * v.y, 0, 1e-9);
    close(b.x - a.x, v.x, 1e-8);
    close(b.y - a.y, v.y, 1e-8);
    assert(
      Math.abs(u.x * v.y - u.y * v.x) > 0.4 * leg * leg,
      m.key + ' is a non-collinear three-point square'
    );
    const incident = f.sides.filter((side) =>
      [side.a, side.b].some((q) => q && Math.hypot(q.x - at.x, q.y - at.y) <= 1e-8)
    );
    if (m.key[0] === 'I') {
      assert.equal(
        incident.length,
        2,
        m.key + ' uses both incident sides, never its opposite side'
      );
      for (const side of incident) {
        const g = f.geodesics[side.line],
          direction = D.diskCarrierTangent(
            g,
            at,
            [side.a, side.b].find((q) => q && Math.hypot(q.x - at.x, q.y - at.y) > 1e-7)
          );
        assert(
          direction &&
            !(g.center && Math.hypot(g.center.x - side.a.x, g.center.y - side.a.y) < 1e-14),
          m.key + ' has a valid tangent'
        );
        if (!g.diameter) {
          const centre = g.center || g.c,
            r = { x: at.x - centre.x, y: at.y - centre.y };
          close(r.x * direction.x + r.y * direction.y, 0, 1e-9);
        }
      }
    }
  }
  function checkKleinProjection(f, crossed) {
    const K = (z) => ({
        x: (2 * z.x) / (1 + z.x * z.x + z.y * z.y),
        y: (2 * z.y) / (1 + z.x * z.x + z.y * z.y),
      }),
      corners = [];
    for (const i of [0, 2, 1])
      for (const z of [f.sides[i].a, f.sides[i].b]) if (z) corners.push(K(z));
    const points = corners.concat(
      f.points.filter(Boolean).map(K),
      f.feet.filter(Boolean).flatMap((feet) => feet.map((foot) => K(foot.point)))
    );
    let radius = 1.08;
    for (const q of points) radius = Math.max(radius, Math.hypot(q.x, q.y) * 1.05);
    radius = Math.max(1.08, Math.min(1.6, radius));
    const scale = 70 / radius,
      d = D.data(f.pattern, crossed, { figure: f }),
      raw = D.rightAngleMarks(f);
    assert.equal(d.rightMarks.length, raw.length, f.pattern + ' marker projection counts');
    for (const [index, m] of raw.entries())
      for (const [j, q] of m.points.entries()) {
        const k = K(q);
        close(d.rightMarks[index].points[j].x, 80 + scale * k.x, 1e-10);
        close(d.rightMarks[index].points[j].y, 80 - scale * k.y, 1e-10);
      }
  }
  let rightCases = 0;
  for (const p of G.patterns)
    for (const crossed of [false, true]) {
      if (crossed && !p.crossable) continue;
      const generic = G.figure({
          pattern: p,
          crossed,
          gramCrossed: crossed,
          vertices: (crossed ? ROUND97_CROSSED : ROUND97_PLAIN)[p.name],
        }),
        feet = 2 * p.types.filter((t) => t === 'U').length;
      const marks = D.rightAngleMarks(generic);
      assert.equal(
        marks.length,
        feet,
        `${crossed ? '×' : ''}${p.name} has exactly two squares at every U perpendicular`
      );
      for (const m of marks) check(m, generic);
      checkKleinProjection(generic, crossed);
      for (let k = 0; k < 3; k++)
        if (p.types[k] === 'I') {
          const vertices =
            p.name === 'III'
              ? [0.55, 0.55, 0.55]
              : [...(crossed ? ROUND97_CROSSED : ROUND97_PLAIN)[p.name]];
          vertices[k] = Math.PI / 2;
          const f = G.figure({ pattern: p, crossed, gramCrossed: crossed, vertices }),
            right = D.rightAngleMarks(f);
          assert(f.detG < 0);
          assert.equal(
            right.length,
            feet + 1,
            `${crossed ? '×' : ''}${p.name} adds one square at right I vertex ${k}`
          );
          for (const m of right) check(m, f);
          checkKleinProjection(f, crossed);
          rightCases++;
        }
    }
  assert.equal(
    rightCases,
    14,
    'every ordinary right-vertex case across all ten patterns and six crossed variants is tested'
  );
});

if (pwPath)
  test('Round 126 HyperTrig screen, Klein, SVG and TikZ draw the same right-angle squares', async () => {
    await withPage(async (page, errors) => {
      const svgPage = await page.context().browser().newPage();
      for (const example of [
        { pattern: 'III', values: ['0.7', '0.8', 'pi/2'], count: 1, name: 'right-triangle' },
        { pattern: 'IIU', values: ['1', 'pi/2', '0.5'], count: 3, name: 'lambert' },
      ]) {
        await page.locator(`.pattern[data-pattern="${example.pattern}"]`).click();
        for (const [i, v] of example.values.entries()) await page.locator('#q' + i).fill(v);
        await page.locator('#solveBtn').click();
        await page.waitForFunction(
          (count) => document.querySelectorAll('#view [data-right-angle]').length === count,
          example.count
        );
        await waitForInteraction(page);
        await page.evaluate(() => document.fonts.ready);
        const info = await page.evaluate(() => {
          const f = currentFigure,
            coordinate = (p) => `(${p.x.toFixed(7)},${p.y.toFixed(7)})`,
            marks = hyperRightAngleMarks(f),
            tex = tikz(f, 0),
            kleinTex = tikzKlein(f, 0);
          return {
            f: { pattern: f.pattern },
            marks,
            screen: document.querySelectorAll('#view [data-right-angle]').length,
            panel: document.querySelectorAll('#gtriPanelDiagram [data-right-angle]').length,
            svg: exportFigureSVG(f, 0, 'poincare'),
            klein: exportFigureSVG(f, 0, 'klein'),
            tex,
            kleinTex,
            paths: marks.map(
              (m) => `\\draw[gtri measure] ${m.points.map(coordinate).join(' -- ')};`
            ),
            kleinPaths: marks.map(
              (m) => `\\draw[gtri measure] ${m.points.map(kleinDisk).map(coordinate).join(' -- ')};`
            ),
          };
        });
        assert.equal(info.marks.length, example.count);
        assert.equal(info.screen, example.count);
        assert.equal(info.panel, example.count);
        for (const [model, svg] of Object.entries({ poincare: info.svg, klein: info.klein })) {
          assert.equal(
            (svg.match(/data-right-angle=/g) || []).length,
            example.count,
            model + ' SVG marker count'
          );
          assert(!svg.includes('<foreignObject'), model + ' SVG labels remain native glyphs');
          await svgPage.setContent(svg);
          await svgPage.evaluate(() => document.fonts.ready);
          const collisions = await svgPage.evaluate(() => {
            const labels = [...document.querySelectorAll('.figlabel')],
              paths = [...document.querySelectorAll('[data-right-angle]')],
              bad = [];
            function turn(a, b, c) {
              return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
            }
            for (const label of labels)
              for (const path of paths) {
                const b = path.getBBox(),
                  pts = path
                    .getAttribute('d')
                    .match(/[\d.]+,[\d.]+/g)
                    .map((s) => s.split(',').map(Number))
                    .map(([x, y]) => ({ x, y })),
                  r = label.getBBox(),
                  box = {
                    left: r.x - 1,
                    right: r.x + r.width + 1,
                    top: r.y - 1,
                    bottom: r.y + r.height + 1,
                  },
                  corners = [
                    { x: box.left, y: box.top },
                    { x: box.right, y: box.top },
                    { x: box.right, y: box.bottom },
                    { x: box.left, y: box.bottom },
                  ];
                let hit = pts.some(
                  (q) => q.x >= box.left && q.x <= box.right && q.y >= box.top && q.y <= box.bottom
                );
                for (let i = 0; i < 3 && !hit; i++) {
                  const a = pts[i],
                    b = pts[(i + 1) % 3];
                  for (let j = 0; j < 4 && !hit; j++) {
                    const c = corners[j],
                      d = corners[(j + 1) % 4];
                    hit = turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
                  }
                }
                if (hit) bad.push(label.textContent + ' / ' + path.dataset.rightAngle);
              }
            return bad;
          });
          assert(
            !collisions.length,
            example.name + ' ' + model + ' labels clear squares: ' + JSON.stringify(collisions)
          );
        }
        for (let i = 0; i < example.count; i++) {
          assert.equal(
            info.tex.split(info.paths[i]).length - 1,
            1,
            example.name + ' has exactly one three-point TikZ square ' + i
          );
          assert.equal(
            info.kleinTex.split(info.kleinPaths[i]).length - 1,
            1,
            example.name + ' has exactly one converted Klein TikZ square ' + i
          );
        }
        for (const [name, tex] of [
          [example.name, info.tex],
          [example.name + '-klein', info.kleinTex],
        ]) {
          const file = testFile(name + '.tex');
          fs.writeFileSync(file, tex);
          const latex = spawnSync(
            'pdflatex',
            ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'],
            { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
          );
          if (!(latex.error && latex.error.code === 'ENOENT'))
            assert.equal(
              latex.status,
              0,
              name + ' compiles\n' + latex.stdout + '\n' + latex.stderr
            );
        }
      }
      assert(!errors.length, errors.join(' | '));
    });
  });

test('Round 127 crossed identities use measured positive quantities in every variant', () => {
  function definition(name) {
    return {
      name,
      types: [...name],
      ideal: [...name].filter((t) => t === 'A').length,
      dof: 3 - [...name].filter((t) => t === 'A').length,
      crossable: true,
    };
  }
  const baseline = {
    IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
    IAU: [0.484069476317821, 0, 2.695460885514089],
    AAU: [0, 0, 0.5599247615495088],
    IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
    AUU: [0, 2.8894272916609123, 0.9785840445634558],
    UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
  };
  let calls = 0,
    crossings = new Set(),
    maxResidual = 0;
  function check(p, solution) {
    assert(solution.crossed, `${p.name}: identity list must not substitute a plain result`);
    const f = G.figure({ ...solution, pattern: p });
    assert(f.crossings.some(Boolean), `${p.name}: crossing recovery`);
    const fOnly = {
        pattern: p,
        gramCrossed: solution.gramCrossed,
        plainVertices: solution.plainVertices,
      },
      shown = G.displayQuantities({ ...solution, pattern: p });
    assert(
      shown.slice(3).every((v) => v === Infinity || v >= 0),
      `${p.name}: negative displayed side ${shown}`
    );
    const distance = (a, b) =>
      Math.acosh(
        Math.max(
          1,
          1 +
            (2 * ((a.x - b.x) ** 2 + (a.y - b.y) ** 2)) /
              ((1 - a.x * a.x - a.y * a.y) * (1 - b.x * b.x - b.y * b.y))
        )
      );
    for (let i = 0; i < 3; i++)
      if (Number.isFinite(shown[3 + i])) {
        assert(f.sides[i].a && f.sides[i].b, `${p.name}: finite displayed side ${i} has endpoints`);
        assert(
          Math.abs(shown[3 + i] - distance(f.sides[i].a, f.sides[i].b)) <= 1e-9,
          `${p.name}: displayed side ${i} is the measured polygon length`
        );
      } else
        assert.equal(shown[3 + i], f.sides[i].length, `${p.name}: ideal infinite side unchanged`);
    for (let k = 0; k < 3; k++)
      if (p.types[k] === 'U')
        assert(
          Math.abs(shown[k] - distance(f.feet[k][0].point, f.feet[k][1].point)) <= 1e-9,
          `${p.name}: displayed perpendicular ${k}`
        );
      else if (p.types[k] === 'I')
        close(shown[k], solution.quantities[k], 1e-9, `${p.name}: ordinary angle ${k} unchanged`);
    for (const id of G.identities(p, true, { solution: { ...solution, pattern: p } })) {
      assert(
        !/signed sides|plain angle|all three sides are negative|π\s*[−-].*interior|supplement/i.test(
          id.text
        ),
        `${p.name}: stale wording: ${id.text}`
      );
      const residual = id.check(fOnly);
      assert(
        Number.isFinite(residual) && Math.abs(residual) < 1e-9,
        `${p.name}: ${id.text}: residual ${residual}`
      );
      maxResidual = Math.max(maxResidual, Math.abs(residual));
    }
    f.crossings.forEach((value, i) => {
      if (value) crossings.add(i);
    });
  }
  for (const p of G.patterns.filter((p) => p.crossable)) {
    for (let rotation = 0; rotation < 3; rotation++) {
      const name = [0, 1, 2].map((i) => p.name[(rotation + i) % 3]).join(''),
        q = definition(name);
      let result;
      for (let attempt = 0; attempt < 2048; attempt++) {
        const values =
          attempt === 0
            ? [0, 1, 2].map((i) => baseline[p.name][(rotation + i) % 3])
            : p.types.map((t) =>
                t === 'I'
                  ? 0.04 + (Math.PI - 0.08) * random()
                  : t === 'U'
                    ? 0.04 + 2.96 * random()
                    : 0
              );
        const candidate = G.solve(q, true, values);
        if (candidate.ok && candidate.solutions.length) {
          result = candidate;
          break;
        }
      }
      assert(result, `${name}: need a solver-valid cyclic representative`);
      for (const solution of result.solutions) check(q, solution);
      calls++;
    }
    let valid = 0;
    for (let attempt = 0; attempt < 2048 && valid < 5; attempt++) {
      const values = p.types.map((t) =>
          t === 'I' ? 0.04 + (Math.PI - 0.08) * random() : t === 'U' ? 0.04 + 2.96 * random() : 0
        ),
        result = G.solve(p, true, values);
      if (!result.ok) continue;
      for (const solution of result.solutions) check(p, solution);
      valid++;
      calls++;
    }
    assert.equal(valid, 5, `${p.name}: need five random valid inputs`);
  }
  assert.equal(calls, 48);
  assert.deepEqual([...crossings].sort(), [0, 1, 2]);

  for (const [name, values, x, rows] of [
    [
      'IIU',
      [0.5, 0.5, 2.42],
      'γ',
      [
        'sinh a = −sinh b cosh c + cosh b sinh c cos α',
        'sinh b = −sinh a cosh c + cosh a sinh c cos β',
        'cosh c = sinh a sinh b + cosh a cosh b cosh γ',
        'cos α = cos β cosh γ − sin β sinh γ sinh a',
        'cos β = cos α cosh γ − sin α sinh γ sinh b',
        'cosh γ = cos α cos β + sin α sin β cosh c',
        'sin α / cosh a = sin β / cosh b = sinh γ / sinh c',
      ],
    ],
    [
      'IUU',
      [0.35, 2.4, 1.3],
      'β',
      [
        'cosh a = −sinh b sinh c + cosh b cosh c cos α',
        'sinh b = cosh a sinh c + sinh a cosh c cosh β',
        'sinh c = cosh a sinh b − sinh a cosh b cosh γ',
        'cos α = cosh β cosh γ − sinh β sinh γ cosh a',
        'cosh β = cos α cosh γ + sin α sinh γ sinh b',
        'cosh γ = cos α cosh β − sin α sinh β sinh c',
        'sin α / sinh a = sinh β / cosh b = sinh γ / cosh c',
      ],
    ],
    [
      'UUU',
      [1.6, 0.55, 0.55],
      'α',
      [
        'cosh a = cosh b cosh c + sinh b sinh c cosh α',
        'cosh b = cosh a cosh c − sinh a sinh c cosh β',
        'cosh c = cosh a cosh b − sinh a sinh b cosh γ',
        'cosh α = cosh β cosh γ + sinh β sinh γ cosh a',
        'cosh β = cosh α cosh γ − sinh α sinh γ cosh b',
        'cosh γ = cosh α cosh β − sinh α sinh β cosh c',
      ],
    ],
  ]) {
    const solution = G.solve(name, true, values).solutions[0],
      ids = G.identities(name, true, { solution });
    assert(
      ids[0].text ===
        `Crossed figure: the plain laws with cosh -> -cosh at the crossed vertex ${x} and C -> -C for every side.`,
      ids[0].text
    );
    const texts = ids.map((id) => id.text);
    for (const row of rows) assert(texts.includes(row), `${name}: missing exact sheet row: ${row}`);
    if (name === 'IUU') {
      const f = G.figure(solution),
        distance = (p, q) =>
          Math.acosh(
            Math.max(
              1,
              1 +
                (2 * ((p.x - q.x) ** 2 + (p.y - q.y) ** 2)) /
                  ((1 - p.x * p.x - p.y * p.y) * (1 - q.x * q.x - q.y * q.y))
            )
          ),
        lengths = f.sides.map((side) => distance(side.a, side.b));
      // Side c joins I and U, so Phi(c) is sinh c, independently of the opposite U vertex.
      const rhs =
        Math.cosh(lengths[0]) * Math.sinh(lengths[1]) -
        Math.sinh(lengths[0]) * Math.cosh(lengths[1]) * Math.cosh(solution.quantities[2]);
      assert(
        Math.abs(Math.sinh(lengths[2]) - rhs) < 1e-12,
        'independent endpoint-distance check of the IUU third side law'
      );
    }
    assert(
      texts.every(
        (text) => !/signed|supplement|plain angle|all three sides are negative/i.test(text)
      ),
      `${name}: crossed text keeps plain/negative conventions`
    );
    const file = testFile(`round127-${name}-identities.tex`),
      tex = `\\documentclass[preview]{standalone}\n\\usepackage{amsmath}\n\\begin{document}\n\\begin{gather*}\n${ids.map((id) => id.latex).join(' ' + String.fromCharCode(92, 92) + '\n')}\n\\end{gather*}\n\\end{document}\n`;
    fs.writeFileSync(file, tex);
    const result = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', file], {
      cwd: testDirectory(),
      encoding: 'utf8',
      timeout: 120000,
    });
    if (!(result.error && result.error.code === 'ENOENT'))
      assert.equal(
        result.status,
        0,
        `${name} identity LaTeX compiles\n${result.stdout}\n${result.stderr}`
      );
  }
  const plain = G.solve('IIU', false, [1.2, 1.2, 0.6]).solutions[0];
  for (const id of G.identities('IIU', false, { solution: plain }))
    assert(Math.abs(id.check(plain)) < 1e-9, 'plain identity regression');
});
