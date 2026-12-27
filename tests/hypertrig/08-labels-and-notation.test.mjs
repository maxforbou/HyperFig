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
  test('Round 127 both apps show positive crossed identities at the true crossing vertex', async () => {
    await withPage(async (page, errors) => {
      const figPage = await page.context().browser().newPage();
      const cases = [
        ['IIU', [0.5, 0.5, 2.42], 'γ'],
        ['IUU', [0.35, 2.4, 1.3], 'β'],
        ['UUU', [1.6, 0.55, 0.55], 'α'],
        ['IUI', [0.5280696046195387, 1.377275444257306, 0.9484137640859333], 'β'],
        ['IUU', [0.6511708454863337, 1.022079454082609, 2.0761875290717726], 'γ'],
        ['IAU', [0.484069476317821, 0, 2.695460885514089], 'γ'],
      ];
      for (const [i, [name, values, x]] of cases.entries()) {
        await page.goto(new URL('../../hypertrig.html', import.meta.url).href);
        for (const [k, type] of [...name].entries())
          await page
            .locator(`[data-vertex-mode="${k}"][data-mode="${type === 'U' ? 'U' : 'I'}"]`)
            .click();
        await page.locator('#crossed').check();
        for (const [k, v] of values.entries()) await page.locator('#q' + k).fill(String(v));
        await page.locator('#solveBtn').click();
        await waitForInteraction(page);
        const info = await page.evaluate(() => {
          const shown = GTRIPage.state().solutions[0].display;
          return {
            text: document.querySelector('#identities .identity:not(.figname)')?.textContent || '',
            crossings: currentFigure?.crossings,
            solutionCount: GTRIPage.state().solutions.length,
            status: GTRIPage.state().status,
            shown,
            table: document.querySelector('#solutions').textContent,
            diagram: document.querySelector('#view').textContent,
            svg: exportFigureSVG(currentFigure, 0, 'poincare'),
            klein: exportFigureSVG(currentFigure, 0, 'klein'),
            tex: tikz(currentFigure, 0),
            kleinTex: tikzKlein(currentFigure, 0),
          };
        });
        assert(info.solutionCount > 0, `${name}: no live solution: ${info.status}`);
        assert(
          info.shown.slice(3).every((v) => v === Infinity || v >= 0),
          `${name}: negative Solutions quantity`
        );
        for (const output of [
          info.table,
          info.diagram,
          info.svg,
          info.klein,
          info.tex,
          info.kleinTex,
        ])
          assert(
            !/[abc](?:\\?\s*)=\s*[-−]/.test(output),
            `${name}: signed side leaked to display/export`
          );
        for (let i = 0; i < 3; i++)
          if (Number.isFinite(info.shown[3 + i]))
            for (const output of [info.table, info.diagram, info.svg, info.tex, info.kleinTex])
              assert(
                output.includes(info.shown[3 + i].toFixed(6)),
                'side value missing from HyperTrig output'
              );
        const Site = info.crossings.findIndex(Boolean);
        assert(Site >= 0, `${name}: no crossing in the live HyperTrig figure: ${info.status}`);
        assert(x === ['α', 'β', 'γ'][Site], `${name}: wrong crossing used by the note ${Site}`);
        assert(
          info.text.startsWith(
            `Crossed figure: the plain laws with cosh -> -cosh at the crossed vertex ${x} and C -> -C for every side.`
          ),
          info.text.slice(0, 250)
        );
        assert(
          !/signed sides|plain angle|π −.*interior|supplement/i.test(info.text),
          `${name}: stale HyperTrig wording`
        );
        const target = new URL('../../hyperfig.html', import.meta.url);
        target.search = 'round127=' + i;
        target.hash =
          '#gtri=' +
          encodeURIComponent(
            JSON.stringify({
              variant: '×' + name,
              pattern: name,
              given: values.map(String),
              crossed: true,
            })
          );
        await figPage.goto(target.href);
        await waitForInteraction(figPage);
        await figPage.waitForFunction((name) => {
          const c = state.objects.filter((o) => o.type === 'gtri').at(-1);
          return c?.internal === name && !!c.crossed;
        }, name);
        const hf = await figPage.evaluate(() => {
          const c = state.objects.find((o) => o.type === 'gtri'),
            ms = state.objects.filter(
              (o) => o.groupId === c.id && o.type === 'measure' && o.gtriName
            );
          return {
            values: ms.map((o) => measureData(o).value),
            panel: document.querySelector('#measureList').textContent,
            diagram: document.querySelector('#canvas').textContent,
            tex: exportTikZ(),
          };
        });
        assert(
          hf.values.every((v) => !Number.isFinite(v) || v >= 0),
          `${name}: negative HyperFig measurement/Objects value`
        );
        for (const output of [hf.panel, hf.diagram, hf.tex])
          assert(!/[abc](?:\\?\s*)=\s*[-−]/.test(output), `${name}: HyperFig signed side leak`);
        const text = await figPage.locator('#inspector').textContent();
        assert(
          text.includes(
            'Crossed figure: the plain laws with cosh -> -cosh at the crossed vertex ' + x
          ),
          `${name}: HyperFig identity note absent`
        );
        assert(
          !/signed sides|plain angle|π −.*interior|supplement/i.test(text),
          `${name}: stale HyperFig wording`
        );
      }
      await figPage.close();
      assert(!errors.length, errors.join(' | '));
    });
  });

test('Round 129 shared square sizing clears both incident sides', () => {
  const examples = [
    ['UUU', [0.45, 0.45, 0.45]],
    ['IUU', [1.5, 0.4, 0.4]],
    ['IUU', [Math.PI / 2, 0.5, 0.5]],
    ['IIU', [0.7, Math.PI / 2, 0.5]],
  ];
  const baseline = {
    IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
    IAU: [0.484069476317821, 0, 2.695460885514089],
    AAU: [0, 0, 0.5599247615495088],
    IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
    AUU: [0, 2.8894272916609123, 0.9785840445634558],
    UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
  };
  const dc = { console };
  vm.createContext(dc);
  vm.runInContext(source[1] + '\nthis.GTRI=GTRI;', dc);
  vm.runInContext(diagram, dc);
  const D = dc.GTRIDiagram,
    E = dc.GTRI;
  let nominal = false,
    markersCounted = 0;
  function segmentsCross(a, b) {
    for (let i = 1; i < a.length; i++) {
      const p = a[i - 1],
        q = a[i];
      for (let j = 1; j < b.length; j++) {
        const r = b[j - 1],
          s = b[j],
          ux = q.x - p.x,
          uy = q.y - p.y,
          vx = s.x - r.x,
          vy = s.y - r.y,
          den = ux * vy - uy * vx;
        if (Math.abs(den) < 1e-14) continue;
        const t = ((r.x - p.x) * vy - (r.y - p.y) * vx) / den,
          u = ((r.x - p.x) * uy - (r.y - p.y) * ux) / den;
        if (t > -1e-10 && t < 1 + 1e-10 && u > -1e-10 && u < 1 + 1e-10) return true;
      }
    }
    return false;
  }
  function check(name, given, crossed) {
    const result = E.solve(name, crossed, given);
    assert(result.ok, `${name}: ${result.error}`);
    const f = E.figure({ ...result.solutions[0], pattern: name }),
      marks = D.rightAngleMarks(f),
      nominalLeg = 0.0665;
    for (const m of marks) {
      assert(m.leg <= nominalLeg + 1e-12, `${name}: nominal leg exceeded`);
      if (m.leg === nominalLeg) nominal = true;
    }
    const atFor = (m) =>
      m.key[0] === 'U'
        ? f.feet[Number(m.key[1])].find((x) => x.line === Number(m.key.split('-')[1])).point
        : f.points[Number(m.key[1])];
    for (let i = 0; i < marks.length; i++)
      for (let j = i + 1; j < marks.length; j++) {
        const a = marks[i],
          b = marks[j],
          atA = atFor(a),
          atB = atFor(b);
        if (atA && atB && Math.hypot(atA.x - atB.x, atA.y - atB.y) < 1e-8) continue;
        assert(!segmentsCross(a.points, b.points), `${name}: ${a.key} intersects ${b.key}`);
      }
    markersCounted += marks.length;
  }
  for (const [name, values] of examples) check(name, values, false);
  for (const p of E.patterns)
    for (const crossed of [false, true])
      if (!crossed || p.crossable) {
        const f = D.figure(p.name, crossed),
          given = crossed ? baseline[p.name] : f.vertices;
        check(p.name, given, crossed);
      }
  assert(nominal, 'at least one long-side square keeps its nominal size');
  assert(markersCounted > 0, 'positive number of markers checked');
});

if (pwPath)
  test('Round 130 symbolic panel accepts names, branches and numeric restoration', async () => {
    await withPage(async (page, errors) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.click('.pattern[data-pattern="III"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [2, 'gamma'],
        [3, 'a_1'],
        [4, 'b'],
      ]) {
        await page.locator('#q' + i).fill(v);
      }
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-row').length === 3
      );
      let state = await page.evaluate(() => ({
        branches: document.querySelectorAll('.formula-branch').length,
        copy: document.querySelectorAll('.formula-row button').length,
        errors: document.querySelectorAll('.katex-error').length,
        placeholder: document.querySelector('#view').textContent,
        open: document.querySelector('#openHyperFig').disabled,
        expanded: document.querySelectorAll('.formula-full').length,
      }));
      assert.equal(state.branches, 1);
      assert.equal(state.copy, 3);
      assert.equal(state.errors, 0);
      assert.match(state.placeholder, /Enter numbers to draw/);
      assert(state.open && state.expanded >= 1);
      assert(
        await page
          .locator('#formulas')
          .textContent()
          .then((x) => x.includes('Fully substituted form'))
      );
      const firstCopy = page.locator('.formula-row button').first();
      assert.equal(await firstCopy.textContent(), 'Copy LaTeX');
      await page.click('.pattern[data-pattern="IIU"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [0, String.fromCharCode(92) + 'alpha'],
        [1, String.fromCharCode(92) + 'beta'],
        [5, 'c'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-row').length === 3
      );
      assert.equal(await page.locator('#formulas .formula-branch').count(), 1);
      assert.equal(await page.locator('#formulas .katex-error').count(), 0);
      await page.click('.pattern[data-pattern="III"]');
      await page.evaluate(() => clearInputs());
      for (const [i, v] of [
        [0, 'theta'],
        [3, 'a'],
        [4, 'b'],
      ])
        await page.locator('#q' + i).fill(v);
      await page.waitForFunction(
        () => document.querySelectorAll('#formulas .formula-branch').length === 2
      );
      assert.equal(await page.locator('#formulas .formula-definitions').count(), 2);
      assert.equal(await page.locator('#formulas .katex-error').count(), 0);
      assert((await page.locator('#formulas').textContent()).includes('valid when'));
      await page.click('.pattern[data-pattern="III"]');
      for (const [i, v] of ['0.7', '0.8', '0.9'].entries()) await page.locator('#q' + i).fill(v);
      await page.click('#solveBtn');
      await page.waitForFunction(() => GTRIPage.state().solutions.length === 1);
      state = await page.evaluate(() => ({
        solutions: GTRIPage.state().solutions.length,
        formulas: document.getElementById('formulas').hidden,
        label: document.getElementById('solveBtn').textContent,
        open: document.getElementById('openHyperFig').disabled,
        status: GTRIPage.state().status,
        svg: document.getElementById('svgBtn').disabled,
        tikz: document.getElementById('tikzBtn').disabled,
        placeholder: document.getElementById('view').textContent,
      }));
      for (const [key, value] of Object.entries({
        solutions: 1,
        formulas: true,
        label: 'Solve and draw',
        open: false,
        status: '1 solution · direct Gram construction',
        svg: false,
        tikz: false,
      }))
        assert.equal(state[key], value, key);
      assert(!state.placeholder.includes('Enter numbers to draw'));
      assert(!errors.length, errors.join(' | '));
    });
  });

function round130cText(branch) {
  return [
    ...branch.rows.flatMap((r) => [r.transformTex, r.inverseTex, r.expandedTex]),
    ...(branch.definitions || []).map((d) => d.tex),
    branch.condition,
    branch.linearLimit?.tex,
  ]
    .filter(Boolean)
    .join('\n');
}
function assertRound130cNotation(branch, label) {
  const text = round130cText(branch);
  for (const token of ['sqrt(cosh', '(-1)', 'arccosh'])
    assert(!text.includes(token), label + ': ' + token);
  for (const token of ['\\cosh\\left(', '\\sinh\\left(', '\\cos\\left(', '\\sin\\left('])
    assert(!text.includes(token), label + ': ' + token);
}
function round130cMeaning(text) {
  const normalized = text
    .replaceAll('\\left', '')
    .replaceAll('\\right', '')
    .replaceAll('\\,', '')
    .replaceAll(' ', '')
    .replaceAll('{', '')
    .replaceAll('}', '');
  return normalized.replaceAll(String.fromCharCode(92), '').replaceAll('(', '').replaceAll(')', '');
}
function round130cStandardCases() {
  const out = [];
  for (const p of G.patterns) {
    const given = Array.from({ length: 6 }, (_, i) =>
      i < 3
        ? p.types[i] === 'A'
          ? { kind: 'number', text: '0', value: 0 }
          : { kind: 'symbol', name: ['alpha', 'beta', 'gamma'][i] }
        : null
    );
    for (const crossed of [false, true])
      if (!crossed || p.crossable) {
        const result = SF.solve(p.name, crossed, given);
        assert(result.ok, (crossed ? '×' : '') + p.name);
        out.push({ p, crossed, result });
      }
  }
  return out;
}
test('Round 130c the standard side laws use the docs notation', () => {
  const vertexNames = ['alpha', 'beta', 'gamma'],
    sideNames = ['a', 'b', 'c'];
  let checked = 0;
  for (const { p, crossed, result } of round130cStandardCases()) {
    for (const b of result.branches) {
      assertRound130cNotation(b, (crossed ? '×' : '') + p.name);
      if (!b.rows.length) continue;
      const i = b.rows[0].index % 3,
        j = (i + 1) % 3,
        k = (i + 2) % 3;
      const signVertex = (k) =>
        p.types[k] === 'A' ? 1 : b.law.vertexSigns[k] * (b.law.supplements.has(k) ? -1 : 1);
      const cosine = (k) =>
        p.types[k] === 'A'
          ? '1'
          : p.types[k] === 'I'
            ? String.raw`\cos ` + vertexNames[k]
            : String.raw`\cosh ` + vertexNames[k];
      const sine = (k) =>
        p.types[k] === 'I'
          ? String.raw`\sin ` + vertexNames[k]
          : String.raw`\sinh ` + vertexNames[k];
      const left = cosine(j),
        right = cosine(k),
        product = left === '1' ? right : right === '1' ? left : left + '\\,' + right;
      const vertexTerm = { text: cosine(i), sign: signVertex(i) },
        sideTerm = { text: product, sign: signVertex(j) * signVertex(k) };
      const terms = p.types[i] === 'A' ? [sideTerm, vertexTerm] : [vertexTerm, sideTerm];
      const addition = terms
        .map((part, n) => {
          const sign = part.sign * b.law.sideSigns[i];
          return (n ? (sign < 0 ? ' - ' : ' + ') : sign < 0 ? '-' : '') + part.text;
        })
        .join('');
      const expected =
        (p.types[j] === p.types[k] ? String.raw`\cosh` : String.raw`\sinh`) +
        '{' +
        sideNames[i] +
        '}=' +
        String.raw`\frac{\left(` +
        addition +
        String.raw`\right)}{` +
        sine(j) +
        '\\,' +
        sine(k) +
        '}';
      const alternatives = [expected];
      if (b.law.sideSigns[i] < 0) {
        const left = expected.slice(0, expected.indexOf('=')),
          right = expected.slice(expected.indexOf('=') + 1);
        alternatives.push(left + '=-\\left(' + right + '\\right)');
      }
      assert(
        alternatives.some(
          (candidate) => round130cMeaning(b.rows[0].transformTex) === round130cMeaning(candidate)
        ),
        (crossed ? '×' : '') + p.name + ' first formula should be the documented second law'
      );
      checked++;
    }
  }
  assert(
    checked >= 15,
    'every pattern and crossed standard profile with finite unknown sides is checked'
  );
  const right = SF.solve('III', false, [
    { kind: 'number', text: 'pi/2', value: Math.PI / 2 },
    { kind: 'symbol', name: 'beta' },
    { kind: 'symbol', name: 'gamma' },
    null,
    null,
    null,
  ]);
  assert.equal(
    right.branches[0].rows[0].transformTex,
    '\\cosh{a}=\\frac{\\cos \\beta\\,\\cos \\gamma}{\\sin \\beta\\,\\sin \\gamma}'
  );
  const ssa = SF.solve('III', false, symbolicInputs('III', [0, 3, 4], [0.7, 0, 0, 1.2, 1.3, 0]));
  assert(ssa.ok && ssa.branches.length === 2);
  assert.equal(ssa.branches[0].rows[0].transformTex, '\\cosh{c}=X_{-}');
  assert.equal(ssa.branches[0].rows[0].inverseTex, 'c=\\operatorname{arcosh}\\left(X_{-}\\right)');
  assert(
    ssa.branches.every((b) => b.condition.includes('D')) &&
      ssa.branches.every((b) => b.linearLimit.tex.includes('=0'))
  );
  const numeric = G.solve('III', false, [0.7, null, null, 1.2, 1.3, null]);
  for (const expected of numeric.solutions.map(G.displayQuantities))
    assert(
      ssa.branches.some((b) =>
        b.values.every(
          (v, i) =>
            Math.abs(v - expected[i]) < 1e-9 * Math.max(1, Math.abs(v), Math.abs(expected[i]))
        )
      )
    );
  for (const b of ssa.branches)
    assert(
      new Set(b.definitions.map((d) => d.name)).size === b.definitions.length,
      'each branch has its own definitions'
    );
  const uiu = SF.solve(
    'UIU',
    true,
    [
      [1.73, Math.PI - 3, 0.08].map((value, i) => ({
        kind: 'symbol',
        name: ['distance', 'beta', 'alpha'][i],
        value,
      })),
      null,
      null,
      null,
    ].flat()
  );
  assert(uiu.ok);
  const rightNames = ['\\alpha', '\\beta', '\\gamma'];
  for (const name of [
    'IIU',
    'IUI',
    'UII',
    'IUU',
    'IUU',
    'UUU',
    'IAU',
    'IUA',
    'AIU',
    'UIA',
    'UAI',
    'AUI',
    'IUU',
    'IUU',
    'IUU',
    'UUU',
    'AAU',
    'AUA',
    'UAA',
  ])
    for (const cross of [false, true]) {
      const p = { name, types: [...name] },
        given = Array.from({ length: 6 }, (_, i) =>
          i < 3
            ? p.types[i] === 'A'
              ? { kind: 'number', text: '0', value: 0 }
              : { kind: 'symbol', name: ['alpha', 'beta', 'gamma'][i] }
            : null
        );
      const r = SF.solve(name, cross, given);
      assert(r.ok, name + '/' + (cross ? 'crossed' : 'plain'));
      assert(r.branches.every((b) => b.order.every((i) => i >= 0 && i < 6)));
      assert(r.branches.every((b) => b.values.length === 6));
      for (const b of r.branches) assertRound130cNotation(b, name + '/' + cross);
    }
  assert(
    html.includes('katex.render(labels[i],math'),
    'step names are typeset in KaTeX rather than displayed as commands'
  );
});
test('Round 130c simplifies surface notation without changing any numerical solution', () => {
  for (const { p, crossed, result } of round130cStandardCases())
    for (const b of result.branches) assertRound130cNotation(b, (crossed ? '×' : '') + p.name);
  const theta = SF.solve('UUU', false, [
    { kind: 'symbol', name: 'theta' },
    null,
    null,
    null,
    { kind: 'symbol', name: 'b' },
    { kind: 'symbol', name: 'c' },
  ]);
  assert.equal(
    theta.branches[0].rows[0].transformTex,
    '\\cosh{a}=-\\cosh b\\,\\cosh c + \\sinh b\\,\\sinh c\\,\\cosh \\theta'
  );
  assert.equal(
    theta.branches[0].rows[0].inverseTex,
    'a=\\operatorname{arcosh}\\left(-\\cosh b\\,\\cosh c + \\sinh b\\,\\sinh c\\,\\cosh \\theta\\right)'
  );
  assert(!theta.branches[0].rows[0].transformTex.includes('left|'));
});
