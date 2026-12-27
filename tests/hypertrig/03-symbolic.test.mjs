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

test('compact presets have per-vertex modes, and Crossed is conditional', () => {
  const m = /const PAGE_PATTERNS=\[([^\]]*)\]/.exec(pageSource2);
  assert(m, 'PAGE_PATTERNS missing');
  assert.deepEqual(
    m[1].split(',').map((x) => x.trim().replace(/'/g, '')),
    ['III', 'IIU', 'IUU', 'UUU']
  );
  assert(
    /for\(const variant of PICKER_BUTTONS\)/.test(pageSource2),
    'the picker must iterate its buttons'
  );
  // Crossed variants are buttons of their own (design choice): III · IIU · ×IIU · IUU · ×IUU · UUU · ×UUU.
  const buttons = /const PICKER_BUTTONS=\[([^\]]*)\]/.exec(pageSource2);
  assert(buttons, 'PICKER_BUTTONS missing');
  assert.deepEqual(
    buttons[1].split(',').map((x) => x.trim().replace(/'/g, '')),
    ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU']
  );
  assert(
    /id="crossedToggle"/.test(html) && /id="crossed"/.test(html),
    'the conditional Crossed checkbox exists'
  );
  assert(
    /row.hidden=!currentModeBase\(\).includes\('U'\)/.test(pageSource2) ||
      /row.hidden=!currentModeBase\(\)\.includes\('U'\)/.test(pageSource2),
    'Crossed is hidden when there is no Distance'
  );
});
test('an ideal pair is an internal A vertex, and every page pattern maps by its zero pairs', () => {
  // The page's mapping, taken as source: it is the whole boundary between page and engine.
  const src = pageSource2.slice(pageSource2.indexOf('function internalPattern('));
  const fn = src.slice(0, src.indexOf('\n'));
  const ctx = { Math };
  vm.createContext(ctx);
  vm.runInContext(fn + '\nthis.internalPattern=internalPattern;', ctx);
  const P = (t, ids) => ctx.internalPattern(t, new Set(ids));
  assert.equal(P('III', []), 'III');
  assert.equal(P('III', [1]), 'IAI');
  assert.equal(P('III', [0, 2]), 'AIA');
  assert.equal(P('III', [0, 1, 2]), 'AAA');
  // A where a pair is ideal, otherwise the page pattern's own letter (I stays I, U stays U).
  for (const t of ['III', 'IIU', 'IUU', 'UUU'])
    for (const ids of [[], [0], [2], [1], [0, 2], [0, 1], [1, 2], [0, 1, 2]]) {
      const got = P(t, ids);
      const want = [...t].map((c, k) => (ids.includes(k) ? 'A' : c)).join('');
      assert.equal(got, want, `${t} with ${ids}`);
    }
});
test('three data are always required: a zero pair counts, and the panel fixes its field to 0', () => {
  assert(
    /function pagePatternDef\(\)\{const t=currentPattern,types=\[...t\],dof=3;/.test(pageSource2),
    'every page pattern has three data'
  );
  // The page opens on UUU; each preset loads and solves its example.
  assert(
    /setPickerButton\('UUU'\);currentPattern='UUU';buildPatterns\(\)/.test(pageSource2),
    'the page must open on UUU, the pattern its example data belong to'
  );
  assert(
    /solveAndDraw\(\);setPickerButton\(\(window\.crossedOn\?'×':''\)\+currentPattern\)/.test(
      pageSource2
    ),
    'presets solve their examples and highlight the actual pattern'
  );
  assert(
    /if\(i<3\)return idealPairs\.has\(i\)\?'0':null/.test(pageSource2),
    'an ideal pair is fixed to 0'
  );
  assert(/let count=idealPairs\.size/.test(pageSource2), 'a zero pair must count as a given datum');
});
test('test hook and file format: the internal pattern is saved, older files still load', () => {
  const saved = G.parseState(
    JSON.stringify({
      version: 1,
      pattern: 'AAA',
      pagePattern: 'III',
      ideal: [0, 1, 2],
      crossed: false,
      given: [0, 0, 0, null, null, null],
    })
  );
  assert.equal(saved.pattern, 'AAA');
  assert.equal(saved.pagePattern, 'III');
  assert.deepEqual(Array.from(saved.ideal), [0, 1, 2]);
  for (const old of ['VVV', 'VVI', 'VII', 'III', 'VVU', 'VIU', 'IIU', 'VUU', 'IUU', 'UUU']) {
    assert.doesNotThrow(
      () =>
        G.parseState(
          JSON.stringify({
            version: 1,
            pattern: old,
            crossed: false,
            given: [null, null, null, null, null, null],
          })
        ),
      old
    );
  }
  assert(/window\.GTRIPage=/.test(pageSource2), 'the script hook must exist');
});

test('Round 130 symbolic AST substitution, input names, exact numbers and branch conditions', () => {
  const t = SF._test,
    x = t.variable('Vx'),
    expression = t.sum(t.pow2(x), t.mul(t.number(-3), x), t.number(2));
  const replaced = t.substitute(expression, { Vx: t.number(2) });
  assert.equal(t.evaluate(replaced), 0);
  assert.equal(t.depends(replaced, 'Vx'), false);
  assert.equal(replaced.tex().tex, '0', 'replacement also collapses the TeX expression');
  assert(!replaced.tex().tex.includes('x'), 'the substituted TeX no longer references x');
  const cubic = t.power(x, 3);
  assert.equal(
    t.evaluate(t.substitute(cubic, { Vx: t.number(2) })),
    8,
    'power exponents are scalar arguments, not AST nodes'
  );
  for (const name of ['theta', '\\theta', 'α', 'a_1', 'L_2', 'R']) assert(SF.parseName(name), name);
  for (const name of ['zzz()', '2*x', 'acosh(2)', 'pi/2'])
    assert(!SF.parseName(name), name + ' is numeric or invalid, not a name');
  const exactInputs = [
    null,
    null,
    { kind: 'symbol', name: 'gamma', value: Math.PI / 3 },
    { kind: 'number', text: 'log(2)', value: Math.log(2) },
    { kind: 'number', text: 'acosh(2)', value: Math.acosh(2) },
    null,
  ];
  const exact = SF.solve('III', false, exactInputs);
  assert(exact.ok);
  const latex = exact.branches.map((b) => b.rows.map((r) => r.inverseTex).join(';')).join(';');
  assert(
    latex.includes('\\log') && !latex.includes('cosh(2)'),
    'exact text is converted once without a second function-token substitution'
  );
  assert(
    exact.branches[0].values[5] > 0 &&
      Math.abs(
        exact.branches[0].values[5] -
          Math.acosh(
            Math.cosh(Math.log(2)) * 2 - Math.sinh(Math.log(2)) * Math.sinh(Math.acosh(2)) * 0.5
          )
      ) < 1e-9,
    'exact side lengths evaluate correctly'
  );
  const right = [
    { kind: 'number', text: 'pi/2', value: Math.PI / 2 },
    { kind: 'symbol', name: 'beta' },
    { kind: 'symbol', name: 'gamma' },
    null,
    null,
    null,
  ];
  const simple = SF.solve('III', false, right);
  assert(
    simple.ok && simple.branches.length === 1,
    'the right angle is simplified directly, rather than sent to a quadratic fallback'
  );
  const ambiguous = SF.solve(
    'III',
    false,
    symbolicInputs('III', [0, 3, 4], [0.7, 0, 0, 1.2, 1.3, 0])
  );
  assert(ambiguous.ok && ambiguous.branches.length === 2);
  assert(
    ambiguous.branches.every(
      (b) =>
        ['R', 'D', 'X'].every(
          (n) =>
            b.definitions.filter((d) => d.name.replace(/_{[^}]*}|_\\d+$/, '') === n).length === 1
        ) &&
        /D\\geq 0/.test(b.condition) &&
        b.condition.includes(String.raw`\alpha+\beta+\gamma<\pi`)
    )
  );
  assert(
    ambiguous.branches.every((b) => b.condition.includes('cosh b') && b.condition.includes('X')),
    'both quadratic conditions retain the unsquared sign equation'
  );
  const safe = t.substitute(t.variable('constructor'), {});
  assert.equal(safe.kind, 'variable');
  assert.equal(safe.args[0], 'constructor');
  assert.equal(
    t.depends(safe, 'constructor'),
    true,
    'substitution cannot inherit Object.constructor'
  );
  const rZeroInput = symbolicInputs(
    'IUU',
    [0, 2, 5],
    [2, 0, 0.6, 0, 0, Math.asinh(-1 / Math.tan(2))]
  );
  const rZero = SF.solve('IUU', false, rZeroInput);
  assert(rZero.ok && rZero.branches.length === 1);
  assert(rZero.branches.every((b) => b.linearLimit && b.linearLimit.tex.includes('=0')));
  const limiting = G.solve('IUU', false, [2, null, 0.6, null, null, Math.asinh(-1 / Math.tan(2))]);
  assert(limiting.ok);
  const expectedLimit = G.displayQuantities(limiting.solutions[0]);
  rZero.branches[0].values.forEach((value, i) => close(value, expectedLimit[i], 1e-9));
  for (const b of rZero.branches) {
    const direct = G.solveRaw('IUU', false, [
      2,
      Math.acosh(b.linearLimit.value),
      0.6,
      null,
      null,
      null,
    ]);
    assert(direct.ok, 'the R=0 limiting side is realizable by the direct Gram construction');
    const quantities = G.displayQuantities(direct.solutions[0]);
    close(Math.cosh(quantities[1]), b.linearLimit.value, 1e-9);
    close(quantities[5], Math.asinh(-1 / Math.tan(2)), 1e-9);
  }
  const original = G.solve('III', false, [0.7, null, null, 1.2, 1.3, null]);
  assert(original.ok && original.solutions.length === 2);
  for (const numeric of original.solutions.map(G.displayQuantities))
    assert(
      ambiguous.branches.some((b) =>
        b.values.every(
          (v, i) => Math.abs(v - numeric[i]) < 1e-9 * Math.max(1, Math.abs(v), Math.abs(numeric[i]))
        )
      )
    );
});

test('Round 131 rejects a quadratic root that violates its unsquared law', () => {
  const values = [0.7, 0.8, 0, 1.5223885379234654, null, null],
    given = symbolicInputs('IIU', [0, 1, 3], values);
  const r = SF.solve('IIU', false, given);
  assert(r.ok && r.branches.length === 1);
  assert.equal(r.branches[0].definitions.at(-1).name, 'X_{-}');
  assert(r.branches[0].rows.every((row) => Number.isFinite(row.value) && row.value > 0));
  const numeric = G.solve('IIU', false, [values[0], values[1], null, values[3], null, null]);
  assert(numeric.ok);
  const expected = G.displayQuantities(numeric.solutions[0]);
  r.branches[0].values.forEach((value, i) => close(value, expected[i], 1e-9));
});

test('Round 130 snapshot formulas follow the engine laws without a numeric solver', () => {
  assert(
    !/GTRI\.solve(?:Raw)?\(|newton\s*\(/i.test(symbolicSource),
    'the shared symbolic implementation does not call any numerical solver or Newton fallback'
  );
  const sas = symbolicInputs('III', [2, 3, 4]);
  const r = SF.solve('III', false, sas);
  assert(r.ok && r.branches.length === 1);
  assert.deepEqual(Array.from(r.branches[0].order), [5, 0, 1]);
  assert.equal(
    r.branches[0].rows[0].inverseTex,
    'c=\\operatorname{arcosh}\\left(\\cosh a\\,\\cosh b - \\sinh a\\,\\sinh b\\,\\cos \\gamma\\right)'
  );
  assert.equal(
    r.branches[0].rows[1].inverseTex,
    '\\alpha=\\arccos\\left(\\frac{\\cosh b\\,\\left(\\cosh a\\,\\cosh b - \\sinh a\\,\\sinh b\\,\\cos \\gamma\\right) - \\cosh a}{\\sinh b\\,\\sqrt{\\left(\\cosh a\\,\\cosh b - \\sinh a\\,\\sinh b\\,\\cos \\gamma\\right)^{2}-1}}\\right)'
  );
  assert.equal(
    r.branches[0].rows[2].inverseTex,
    '\\beta=\\arccos\\left(\\frac{\\left(\\cosh a\\,\\cosh b - \\sinh a\\,\\sinh b\\,\\cos \\gamma\\right)\\,\\cosh a - \\cosh b}{\\sqrt{\\left(\\cosh a\\,\\cosh b - \\sinh a\\,\\sinh b\\,\\cos \\gamma\\right)^{2}-1}\\,\\sinh a}\\right)'
  );
  const hex = SF.solve('UUU', false, symbolicInputs('UUU', [0, 1, 2]));
  assert(hex.ok && hex.branches.length === 1);
  assert.deepEqual(
    Array.from(hex.branches[0].rows, (row) => row.inverseTex),
    [
      'a=\\operatorname{arcosh}\\left(\\frac{\\cosh \\alpha + \\cosh \\beta\\,\\cosh \\gamma}{\\sinh \\beta\\,\\sinh \\gamma}\\right)',
      'b=\\operatorname{arcosh}\\left(\\frac{\\cosh \\beta + \\cosh \\gamma\\,\\cosh \\alpha}{\\sinh \\gamma\\,\\sinh \\alpha}\\right)',
      'c=\\operatorname{arcosh}\\left(\\frac{\\cosh \\gamma + \\cosh \\alpha\\,\\cosh \\beta}{\\sinh \\alpha\\,\\sinh \\beta}\\right)',
    ]
  );
  const substitution = SF.solve(
    'III',
    false,
    symbolicInputs('III', [0, 1, 2], [Math.PI / 4, Math.PI / 5, Math.PI / 6])
  );
  assert.equal(
    substitution.branches[0].values[3],
    2.248592025422659,
    'III has a separately computed algebraic snapshot'
  );
  assert.equal(substitution.branches[0].values[4], 2.068663452431298);
  assert.equal(substitution.branches[0].values[5], 1.9128595382604325);
});
test('Round 133 crossed formulas simplify and Gram conditions use readable powers', () => {
  const r = SF.solve('UUU', true, symbolicInputs('UUU', [0, 4, 5]));
  assert(r.ok && r.branches.length > 0);
  const first = r.branches[0].rows[0];
  assert.equal(
    first.transformTex,
    '\\cosh{a}=\\cosh b\\,\\cosh c + \\sinh b\\,\\sinh c\\,\\cosh \\alpha'
  );
  const plain = SF.solve('III', false, symbolicInputs('III', [0, 1, 2]));
  assert(plain.ok);
  assert(plain.branches[0].condition.includes('\\cos^{2}\\alpha'));
  assert(!plain.branches[0].condition.includes('\\left(\\cos \\alpha\\right)^2'));
  for (const b of r.branches) {
    assert(b.condition.includes('\\cosh^{2}'));
    assert(!b.condition.includes('\\left(\\cosh \\alpha\\right)^2'));
  }
});

function threeChoices(p) {
  const finite = (i) => p.types[(i - 3 + 1) % 3] !== 'A' && p.types[(i - 3 + 2) % 3] !== 'A';
  const ids = [0, 1, 2, 3, 4, 5].filter((i) => (i < 3 ? p.types[i] !== 'A' : finite(i))),
    choices = [];
  function visit(at, chosen) {
    if (chosen.length === p.dof) {
      choices.push([...chosen]);
      return;
    }
    for (let i = at; i < ids.length; i++) visit(i + 1, [...chosen, ids[i]]);
  }
  visit(0, []);
  return choices;
}

function indexSign(branch, index) {
  return index < 3 ? branch.law.vertexSigns[index] : branch.law.sideSigns[index - 3];
}
function assertDisplayedLatex(branch, label) {
  const names = ['alpha', 'beta', 'gamma', 'a', 'b', 'c'],
    env = Object.assign(
      Object.create(null),
      Object.fromEntries(branch.values.map((v, i) => [names[i], v]))
    );
  if (!branch.condition.includes('D\\neq') && /[CP]_(?:hi_)?\d/.test(branch.condition))
    throw Error(`${label}: internal condition symbols: ${branch.condition}`);
  for (const { name, expression } of branch.definitions || [])
    env[name.replaceAll('{', '').replaceAll('}', '')] = SF._test.evaluate(expression, {
      input: env,
    });
  for (const row of branch.rows) {
    if (label.startsWith('×')) {
      const originalValue = SF._test.evaluate(row.expression, { input: env });
      const compactValue = SF._test.evaluate(
        SF._test.compactCrossedTerm(row.expression, indexSign(branch, row.index)),
        { input: env }
      );
      assert(
        Math.abs(indexSign(branch, row.index) * originalValue - compactValue) <=
          1e-9 * Math.max(1, Math.abs(originalValue), Math.abs(compactValue)),
        `${label}: compacted expression differs at row ${row.index}: ${originalValue} != ${compactValue}`
      );
    }
    for (const text of [row.inverseTex, row.expandedTex]) {
      assert(!text.includes('\\,-'), `${label}: a negative factor must be parenthesized: ${text}`);
      if (label.startsWith('×'))
        assert(
          (text.match(/\\left\(-\\sinh /g) || []).length < 2 && !text.includes('-\\left(-\\left('),
          `${label}: crossed signs are not simplified: ${text}`
        );
      let value;
      try {
        value = evaluateGtriLatex(text.slice(text.indexOf('=') + 1), env);
      } catch (e) {
        throw Error(`${label} while evaluating ${text} with ${JSON.stringify(env)}: ${e.message}`);
      }
      if (Number.isFinite(value) && !Number.isFinite(branch.values[row.index]))
        throw Error(`${label}: parsed expression must preserve undefined values`);
      if (
        Number.isFinite(value) &&
        Number.isFinite(branch.values[row.index]) &&
        Math.abs(value - branch.values[row.index]) >
          1e-9 * Math.max(1, Math.abs(branch.values[row.index]))
      )
        throw Error(
          `${label}: TeX does not mean the internal expression: ${text} gives ${value}, expected ${branch.values[row.index]}`
        );
    }
  }
}

function symbolicFixture(p, crossed, attempt) {
  const angles = [0.7, 0.8, 0.9],
    u = crossed && p.name === 'UUU' ? [0.3, 2, 1.7] : [0.4, 0.7, 1];
  const vertices = [0, 1, 2].map((i) =>
    p.types[i] === 'A'
      ? 0
      : p.types[i] === 'I'
        ? angles[(i + attempt) % 3] * (attempt === 2 ? 1.1 : 1)
        : u[(i + attempt) % 3] + attempt * 0.2
  );
  if (p.name === 'UUU' && crossed) {
    const known = [
      [0.3, 0.7, 1.1],
      [2, 0.4, 1.3],
    ][attempt];
    for (let i = 0; i < 3; i++) vertices[i] = known?.[i] || 0;
  }
  const actual = G.solve(p.name, crossed, vertices.concat([null, null, null]));
  if (actual.ok && actual.solutions[0]) return G.displayQuantities(actual.solutions[0]);
  if (p.name === 'UUU' && crossed) {
    const raw = G.solveRaw(p.name, true, vertices.concat([null, null, null]));
    if (raw.ok && raw.solutions.find((s) => s.middle !== null))
      return G.displayQuantities(raw.solutions.find((s) => s.middle !== null));
  }
  return null;
}
test('Round 130 every accepted three-input profile matches numeric substitution to 1e-9', () => {
  let checked = 0;
  for (const p of G.patterns)
    for (const crossed of [false, true]) {
      if (crossed && !p.crossable) continue;
      const samples = Array.from({ length: 8 }, (_, attempt) =>
        symbolicFixture(p, crossed, attempt)
      ).filter(Boolean);
      assert(
        samples.length,
        `${crossed ? 'crossed ' : ''}${p.name} has a realizable symbolic fixture`
      );
      const ideals = p.types.map((t, i) => (t === 'A' ? i : -1)).filter((i) => i >= 0);
      for (const choice of threeChoices(p)) {
        let matched = false,
          tested = 0;
        for (const values of samples) {
          const given = symbolicInputs(p.name, choice, values);
          for (const i of ideals) given[i] = { kind: 'number', text: '0', value: 0 };
          const numeric = Array.from({ length: 6 }, (_, i) => given[i]?.value ?? null);
          if (p.name === 'UUU' && crossed)
            for (let i = 3; i < 6; i++) if (numeric[i] != null) numeric[i] = Math.abs(numeric[i]);
          const oracle = G.solve(p.name, crossed, numeric);
          if (!oracle.ok) continue;
          tested++;
          const expected = oracle.solutions.map(G.displayQuantities),
            symbolic = SF.solve(p.name, crossed, given);
          assert(
            symbolic.ok && symbolic.branches.length > 0,
            `${crossed ? '×' : ''}${p.name} [${choice}] has closed-form formulas`
          );
          for (const b of symbolic.branches)
            for (const i of choice) close(b.values[i], given[i].value, 1e-9);
          const matching = oracle.solutions.some((s) =>
            symbolic.branches.some((b) =>
              b.values.every(
                (v, i) =>
                  !Number.isFinite(v) ||
                  !Number.isFinite(s[i]) ||
                  Math.abs(v - s[i]) < 1e-9 * Math.max(1, Math.abs(v), Math.abs(s[i]))
              )
            )
          );
          if (matching) {
            for (const b of symbolic.branches)
              assertDisplayedLatex(b, `${crossed ? '×' : ''}${p.name} [${choice}]`);
            matched = true;
            break;
          }
        }
        assert(
          tested > 0,
          `${crossed ? '×' : ''}${p.name} [${choice}] is accepted by the numeric engine`
        );
        checked++;
        assert(
          matched,
          `${crossed ? '×' : ''}${p.name} [${choice}] has no branch matching the independently computed numeric solution`
        );
      }
    }
  const expectedProfiles = G.patterns.reduce(
    (n, p) => n + threeChoices(p).length * (p.crossable ? 2 : 1),
    0
  );
  assert.equal(expectedProfiles, 159, '92 plain and 67 crossed profiles');
  assert.equal(
    checked,
    expectedProfiles,
    'all accepted patterns and crossed variants, including ideal and trivial variants, are exercised'
  );
});
