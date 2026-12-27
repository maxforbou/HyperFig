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

// Section 5 with the conventions of spec 3b/3c: a source figure is described by its figure (interior)
// angles, unsigned sides and type; "crossed" for patterns with a V vertex is a property of the figure.
function admissibleIds(p, q) {
  return [0, 1, 2, 3, 4, 5].filter((i) => Number.isFinite(q[i]) && !(i < 3 && p.types[i] === 'A'));
}
for (const p of G.patterns)
  for (const crossed of [false, true]) {
    if (crossed && !p.crossable) continue;
    test(`${p.name}${crossed ? ' crossed' : ''}: every admissible data choice recovers its source figure`, () => {
      for (let sample = 0; sample < (p.name === 'UUU' && crossed ? 4 : 3); sample++) {
        const { q } = randomFigure(p, crossed),
          ids = admissibleIds(p, q);
        for (const choice of G.combinations(ids, p.dof))
          for (const mode of p.name === 'UUU' && crossed ? ['signed', 'unsigned'] : ['signed']) {
            const given = q.map((x, i) =>
                choice.includes(i) ? (mode === 'unsigned' && i >= 3 ? Math.abs(x) : x) : null
              ),
              r = G.solve(p, crossed, given);
            assert(r.ok, `${choice} ${mode}: ${r.error}`);
            const match = r.solutions.some((s) =>
              s.quantities.every(
                (x, i) =>
                  (!Number.isFinite(q[i]) && x === q[i]) ||
                  (Number.isFinite(x) &&
                    Math.abs(
                      (p.name === 'UUU' && crossed && i >= 3 ? Math.abs(x) : x) -
                        (p.name === 'UUU' && crossed && i >= 3 ? Math.abs(q[i]) : q[i])
                    ) <
                      1e-7 * Math.max(1, Math.abs(x), Math.abs(q[i])))
              )
            );
            assert(
              match,
              `${choice} ${mode}: source not recovered; ${JSON.stringify(r.solutions.map((s) => s.quantities))} vs ${q}`
            );
            for (const s of r.solutions) {
              assert.equal(s.crossed, crossed);
              for (const i of choice)
                close(
                  mode === 'unsigned' && i >= 3 ? Math.abs(s.quantities[i]) : s.quantities[i],
                  mode === 'unsigned' && i >= 3 ? Math.abs(q[i]) : q[i],
                  2e-7
                );
            }
          }
      }
    });
    test(`${p.name}${crossed ? ' crossed' : ''}: displayed laws hold on the drawn figure`, () => {
      for (let n = 0; n < 12; n++) {
        const { q } = randomFigure(p, crossed),
          r = G.solve(
            p,
            crossed,
            q
              .slice(0, 3)
              .map((x, i) => (p.types[i] === 'A' ? null : x))
              .concat([null, null, null])
          );
        assert(r.ok, r.error);
        for (const s of r.solutions)
          for (const identity of G.identities(p, crossed, { solution: s })) {
            const x = identity.check(s);
            assert(Math.abs(x) < 1e-8, `${identity.text}: residual ${x}`);
          }
      }
    });
  }
test('crossed UUU reported example recovers its original from every three-data choice, signed or unsigned', () => {
  const p = G.patterns.find((x) => x.name === 'UUU'),
    v = [0.123, 1.382, 0.976],
    q = v.concat(G.lawData(p, true, v).signed);
  for (const choice of G.combinations([0, 1, 2, 3, 4, 5], 3))
    for (const mode of ['signed', 'unsigned']) {
      const given = q.map((x, i) =>
          choice.includes(i) ? (mode === 'unsigned' && i >= 3 ? Math.abs(x) : x) : null
        ),
        r = G.solve(p, true, given);
      assert(r.ok, `${choice} ${mode}: ${r.error}`);
      assert(
        r.solutions.some((s) => s.plainVertices.every((x, i) => Math.abs(x - v[i]) < 2e-7)),
        `${choice} ${mode}: original vertices missing`
      );
      for (const s of r.solutions) {
        assert(
          s.signedSides.every((x) => x < 0),
          'crossed solutions use the all-negative law branch'
        );
        for (const i of choice)
          close(
            mode === 'unsigned' && i >= 3 ? Math.abs(s.quantities[i]) : s.quantities[i],
            mode === 'unsigned' && i >= 3 ? Math.abs(q[i]) : q[i],
            2e-7
          );
      }
    }
});
test('sign classes match the drawn crossings (spec 3b)', () => {
  for (const name of ['IIU', 'IAU', 'IUU']) {
    const p = G.patterns.find((p) => p.name === name);
    for (let n = 0; n < 300; n++) {
      const v = randomVertices(p, false),
        c = G.classify(p, false, v),
        f = G.figure({ pattern: p, crossed: false, vertices: v });
      const crosses = f.crossings.some(Boolean);
      if (c.type === 'crossed') assert(crosses, `${name} ${c.signed} should cross`);
      if (c.type === 'plain') assert(!crosses, `${name} ${c.signed} should not cross`);
    }
  }
  const p = G.patterns.find((p) => p.name === 'UUU');
  for (let n = 0; n < 100; n++) {
    const v = randomVertices(p, true),
      L = G.lawData(p, true, v);
    assert(
      L.signed.every((x) => x < 0),
      'crossed hexagon sides all negative'
    );
  }
});
test('VVU from vertex data: at most one plain and one crossed figure', () => {
  for (let n = 0; n < 200; n++) {
    const a = 0.1 + 2.9 * random(),
      b = 0.1 + 2.9 * random(),
      d = 0.1 + 2 * random();
    for (const crossed of [false, true]) {
      const r = G.solve('IIU', crossed, [a, b, d, null, null, null]);
      if (r.ok) assert.equal(r.solutions.length, 1);
    }
  }
});
test('right-angle subcases (spec 3d) hold on the drawn figure', () => {
  const R = Math.PI / 2,
    cases = [
      ['III', [0.4, 0.7, R]],
      ['III', [R, 0.3, 0.5]],
      ['IIA', [R, 0.6, 0]],
      ['IIU', [R, 0.8, 0.9]],
      ['IIU', [0.7, R, 1.2]],
      ['IUU', [R, 0.8, 1.1]],
      ['IAU', [R, 0, 0.9]],
    ];
  for (const [name, v] of cases) {
    const r = G.solve(
      name,
      false,
      v.map((x, i) => (name[i] === 'A' ? null : x)).concat([null, null, null])
    );
    assert(r.ok, `${name}: ${r.error}`);
    const ids = G.identities(name, false, { solution: r.solutions[0] });
    assert(
      ids.some((i) => /Right|Lambert|pentagon|ideal vertex/.test(i.text)),
      `${name}: no right-angle law shown`
    );
    for (const i of ids) {
      const x = i.check(r.solutions[0]);
      assert(Math.abs(x) < 1e-8, `${name} ${i.text}: ${x}`);
    }
  }
  let r = G.solve('IIU', false, [R, R, 1, null, null, null]);
  assert(!r.ok && r.error.includes('zero'), 'two right angles in VVU must be rejected');
  r = G.solve('III', false, [R, R, 0.3, null, null, null]);
  assert(!r.ok);
});
test('disk drawing independently measures every finite side and vertex', () => {
  for (const p of G.patterns)
    for (const crossed of [false, true]) {
      if (crossed && !p.crossable) continue;
      for (let sample = 0; sample < 5; sample++) {
        const v = randomVertices(p, crossed),
          f = G.figure({ pattern: p, crossed, vertices: v });
        for (let k = 0; k < 3; k++)
          if (p.types[k] === 'U') close(Math.acosh(Math.abs(f.G[pairs[k][0]][pairs[k][1]])), v[k]);
        for (const side of f.sides)
          if (Number.isFinite(side.length)) {
            const a = side.a,
              b = side.b,
              rr = (x) => x.x * x.x + x.y * x.y,
              d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
            const measured = Math.acosh(1 + (2 * d2) / ((1 - rr(a)) * (1 - rr(b))));
            close(measured, Math.abs(side.length), 2e-7);
          }
        for (let k = 0; k < 3; k++)
          if (p.types[k] === 'A') close(Math.hypot(f.points[k].x, f.points[k].y), 1);
      }
    }
});
test('crossed figures really cross and plain right hexagons do not', () => {
  for (const name of ['IIU', 'IAU', 'AAU', 'IUU', 'AUU', 'UUU']) {
    const p = G.patterns.find((p) => p.name === name);
    let f;
    for (let n = 0; n < 1000; n++) {
      const v = randomVertices(p, true),
        candidate = G.figure({ pattern: p, crossed: true, vertices: v });
      if (candidate.crossings.some(Boolean)) {
        f = candidate;
        break;
      }
    }
    assert(f, `${name} crossed has no crossing`);
  }
  for (let n = 0; n < 30; n++) {
    const v = randomVertices(
        G.patterns.find((p) => p.name === 'UUU'),
        true
      ),
      f = G.figure({ pattern: 'UUU', crossed: true, vertices: v });
    assert.equal(
      f.crossings.filter(Boolean).length,
      1,
      'nested crossed hexagon has one separated pair'
    );
    const plain = G.figure({
      pattern: 'UUU',
      crossed: false,
      vertices: randomVertices(
        G.patterns.find((p) => p.name === 'UUU'),
        false
      ),
    });
    assert(plain.crossings.every((x) => !x));
  }
});
test('SSA triangle has exactly two solutions', () => {
  const given = [0.20862519389205153, null, null, 3.045275084261632, 3.997725940251467, null],
    r = G.solve('III', false, given);
  assert(r.ok);
  assert.equal(r.solutions.length, 2);
  close(r.solutions[0].quantities[5], 3.4600693497242895, 2e-7);
  close(r.solutions[1].quantities[5], 1.0231053579957734, 2e-7);
});
test('impossible and degenerate data produce useful messages', () => {
  let r = G.solve('III', false, [2, 1, 1, null, null, null]);
  assert(!r.ok && r.error.includes('angle sum'));
  r = G.solve('III', false, [0, 1, 1, null, null, null]);
  assert(!r.ok && r.error.includes('strictly between'));
  r = G.solve('AUU', true, [0, 1, 1, null, null, null]);
  assert(!r.ok && r.error.includes('det G'));
  r = G.solve('UUU', false, [1, null, null, null, null, null]);
  assert(!r.ok && r.error.includes('exactly 3'));
  r = G.solve('III', false, [null, null, null, 0.1, 0.1, 5]);
  assert(!r.ok);
});
test('plain-only misses report their valid crossed alternative and supplementary angle', () => {
  for (const [name, v] of [
    ['IUU', [2, 1.768, 0.574]],
    ['IAU', [1.95, 0, 2]],
  ]) {
    const r = G.solve(
      name,
      false,
      v.map((x, i) => (name[i] === 'A' ? null : x)).concat([null, null, null])
    );
    assert(
      !r.ok && r.alternative && r.alternative.crossed && r.alternative.crossingVertex === 0,
      r.error
    );
    const other = Math.PI - v[0];
    assert(
      r.error.includes('No convex figure') &&
        r.error.includes('×' + name) &&
        r.error.includes(Number(other.toFixed(6))),
      r.error
    );
    const crossed = G.solve(
      name,
      true,
      r.alternative.vertices
        .slice(0, 3)
        .map((x, i) => (name[i] === 'A' ? null : x))
        .concat([null, null, null])
    );
    assert(crossed.ok, 'valid alternative does not solve: ' + crossed.error);
  }
});
test('identities use standard α β γ / a b c notation', () => {
  const source = G.identities('UUU', false, {})
    .map((x) => x.text + ' ' + x.latex)
    .join('\n');
  for (const name of ['α', 'β', 'γ', '\\alpha', '\\beta', '\\gamma'])
    assert(source.includes(name), 'missing standard vertex name ' + name);
  assert(
    !/θ|\\theta|d_[123]|s_[123]|d[₁₂₃]|s[₁₂₃]/.test(source),
    'legacy generalized-triangle notation remains'
  );
});
test('JSON round trip keeps pattern, variant, and given formula data', () => {
  const state = {
      pattern: 'AUU',
      crossed: true,
      given: ['pi/3', 'acosh(2)', null, null, 'ln(2)', null],
    },
    decoded = G.parseState(G.serializeState(state));
  assert.deepEqual(Array.from(decoded.given), state.given);
  assert.equal(decoded.pattern, 'AUU');
  assert.equal(decoded.crossed, true);
});
