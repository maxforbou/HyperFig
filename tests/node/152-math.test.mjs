import { C, DOMAIN, H, P, assert, close, test, fs, vm, path, root } from '../lib/harness.mjs';

test('152.1 polygon angles use Klein orientation for area and vertex cycles', () => {
  const vertices = [
    C(0.0526, -0.2230),
    C(-0.0307, -0.2822),
    C(0.6409, 0.3879),
    C(-0.3807, -0.6967),
  ];
  const angles = H.polygonAngles(vertices),
    expected = [0.0957, 5.9912, 0.0153, 0.0406];
  for (let i = 0; i < angles.length; i++) close(angles[i], expected[i], 2e-4, `vertex ${i}`);
  close(H.polygonArea(vertices), 0.140418, 5e-5, 'Klein-oriented area');
  close(angles.reduce((a, b) => a + b, 0), 2 * Math.PI - H.polygonArea(vertices), 1e-9, 'angle sum');
  const validation = DOMAIN.validateSurface(vertices, []);
  assert(validation.cycles.length === vertices.length, 'one cycle per unpaired vertex');
  close(
    validation.cycles.reduce((sum, cycle) => sum + cycle.sum, 0),
    2 * Math.PI - H.polygonArea(vertices),
    1e-9,
    'cycle angle sum'
  );
  const triangle = [C(0.10018, -0.23822), C(0.33107, -0.28625), C(0.65449, -0.37757)];
  close(H.polygonArea(triangle), 0.017864, 2e-6, 'small convex triangle area');
  for (let trial = 0; trial < 200; trial++) {
    const n = 3 + (trial % 5),
      polygon = [];
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * i) / n + 0.07 * Math.sin(trial + i),
        radius = 0.2 + 0.65 * ((trial * 37 + i * 19) % 97) / 97;
      polygon.push(C(radius * Math.cos(angle), radius * Math.sin(angle)));
    }
    const a = H.polygonAngles(polygon),
      area = H.polygonArea(polygon);
    assert(area > 0, `simple polygon has positive area ${trial}`);
    close(a.reduce((x, y) => x + y, 0), (n - 2) * Math.PI - area, 1e-8, `angle sum ${trial}`);
  }
});
const engineContext = { console };
vm.createContext(engineContext);
for (const file of ['gtri-engine-core', 'gtri-engine-solve', 'gtri-engine-identities', 'gtri-engine-state'])
  vm.runInContext(fs.readFileSync(path.join(root, 'src/shared', file + '.js'), 'utf8'), engineContext);
const GTRI = vm.runInContext('GTRI', engineContext);

test('152.3 ideal-vertex patterns reject non-ideal angle sums at least pi', () => {
  const rejected = GTRI.solve('IIA', false, [2, 2]);
  assert(!rejected.ok, 'IIA alpha+beta=4 is not a triangle');
  assert(/angle sum|non-ideal angles/.test(rejected.error), rejected.error);
  const other = GTRI.solve('IAI', false, [2, null, 2]);
  assert(!other.ok, 'the same condition applies around an ideal vertex');
  const distance = GTRI.solve('IAU', false, [2, 2]);
  assert(!/non-ideal angles/.test(distance.error || ''), 'an ultraparallel distance is not added to the angle sum');
  const valid = GTRI.solve('IAA', false, [2]);
  assert(valid.ok && valid.solutions.length > 0, 'IAA retains its valid one-angle case');
});

test('152.4 every finite-triangle data triple solves small sides', () => {
  const sides = [0.003, 0.004, 0.005],
    angles = [0, 1, 2].map((i) => {
      const b = sides[(i + 1) % 3],
        c = sides[(i + 2) % 3],
        a = sides[i],
        sineHalf = Math.sqrt(
          (Math.sinh((a + b - c) / 2) * Math.sinh((a - b + c) / 2)) /
            (Math.sinh(b) * Math.sinh(c))
        );
      return 2 * Math.asin(sineHalf);
    }),
    expected = angles.concat(sides),
    failures = [];
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++)
      for (let k = j + 1; k < 6; k++) {
        const ids = [i, j, k],
          given = Array(6).fill(null);
        for (const id of ids) given[id] = expected[id];
        const result = GTRI.solve('III', false, given),
          matched =
            result.ok &&
            result.solutions.some((solution) =>
              solution.quantities.every(
                (value, index) => Math.abs(value - expected[index]) < 2e-9
              )
            );
        if (!matched)
          failures.push(
            `${ids.join(',')}: ${result.ok ? JSON.stringify(result.solutions.map((s) => s.quantities)) : result.error}`
          );
      }
  assert(!failures.length, failures.join('\n'));
});

test('152.5 crossed UUU recovers independent near-degenerate hyperboloid fixtures', () => {
  const fixtures = [
      {
        v: [0.18677415266066857, 0.4717884541192093, 0.0711234879863699],
        sides: [1.7016049565591835, 2.6306242312955392, 0.8843314122711373],
        N: [
          [-0.06895876815928632, -1.0237973528261473, 0.23003550021653743],
          [-0.1282169861668558, 0.9919096136297035, -0.0180076970415287],
          [0.055015710694767614, 1.0284309009077799, 0.24636729970764776],
        ],
      },
      {
        v: [0.08051575665514625, 0.12380977686624242, 0.3130955184987386],
        sides: [0.8386519940652242, 1.1657454060307877, 2.022697009248896],
        N: [
          [0.035701008307687125, -1.0122620840359877, 0.16108720858921646],
          [-0.041636136748278874, 1.010832350305889, 0.15334799740540203],
          [0.07846528357069595, 0.9969495741153511, 0.008077998180803165],
        ],
      },
    ],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] - a[2] * b[2],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      -(a[0] * b[1] - a[1] * b[0]),
    ],
    normalize = (a) => {
      const sign = a[2] < 0 ? -1 : 1,
        scale = sign / Math.sqrt(-dot(a, a));
      return a.map((x) => x * scale);
    };
  for (const fixture of fixtures) {
    const independentSides = [0, 1, 2].map((i) => {
      const j = (i + 1) % 3,
        k = (i + 2) % 3,
        p = normalize(cross(fixture.N[i], cross(fixture.N[i], fixture.N[j]))),
        q = normalize(cross(fixture.N[i], cross(fixture.N[i], fixture.N[k])));
      return Math.acosh(Math.max(1, Math.abs(dot(p, q))));
    });
    independentSides.forEach((side, i) => close(side, fixture.sides[i], 1e-9, 'hyperboloid side'));
    for (const signed of [false, true])
      for (const choice of GTRI.combinations([0, 1, 2, 3, 4, 5], 3)) {
        const quantities = fixture.v.concat(fixture.sides.map((side) => (signed ? -side : side))),
          given = quantities.map((value, i) => (choice.includes(i) ? value : null)),
          result = GTRI.solve('UUU', true, given);
        assert(result.ok, `${choice} signed=${signed}: ${result.error}`);
        assert(
          result.solutions.some((solution) =>
            solution.plainVertices.every(
              (value, i) => Math.abs(value - fixture.v[i]) < 2e-7 * Math.max(1, value)
            )
          ),
          `${choice} signed=${signed}: source vertices missing`
        );
      }
  }
});

test('152.6 pi formatting keeps signs and denominators through 24', () => {
  const exactValue = P('exactValue'),
    exactLaTeX = P('exactLaTeX'),
    formatAngle = P('formatAngle');
  assert(exactValue(-Math.PI / 24) === '-π/24', 'signed exact value');
  assert(exactLaTeX(-Math.PI / 24) === '\\frac{-\\pi}{24}', 'signed exact LaTeX');
  assert(formatAngle(-Math.PI / 24, 6, 'pi').text === '-π/24', 'signed pi mode');
  assert(formatAngle(5 * Math.PI / 24, 6, 'pi').body === '\\frac{5\\pi}{24}', 'denominator 24');
  assert(GTRI.formatPiFraction(-Math.PI / 24) === '-π/24', 'shared signed fraction');
  assert(GTRI.formatPiFraction(5 * Math.PI / 24, true) === '\\frac{5\\pi}{24}', 'shared TeX fraction');
});

test('152.7 small distances and isometry parameters remain accurate and signed', () => {
  const a = C(0.2, 0.1),
    b = C(a.x + 1e-9, a.y - 2e-9),
    expected = 2 * Math.asinh(
      Math.hypot(b.x - a.x, b.y - a.y) /
        Math.sqrt((1 - H.abs2(a)) * (1 - H.abs2(b)))
    );
  close(H.dist(a, b), expected, 1e-20, 'small disk distance');
  assert(H.dist(a, b) > 0, 'distinct points do not round to zero distance');
  const ISO = P('ISO');
  for (const angle of [1e-8, -1e-8, 0.3, -0.3]) {
    const info = ISO.info(ISO.rotation(C(0, 0), angle));
    close(info.angle, angle, 1e-15, `signed rotation ${angle}`);
  }
  const length = 1e-4,
    cosh = Math.cosh(length / 2),
    sinh = Math.sinh(length / 2),
    transform = ISO.fromUhpMatrix([
      [cosh, sinh],
      [sinh, cosh],
    ]),
    info = ISO.info(transform);
  assert(info.kind === 'hyperbolic', 'small translation type');
  close(info.length, length, 1e-11, 'small translation length');
  const glide = ISO.glide(H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0)), 1);
  close(ISO.info(glide).length, 1, 1e-12, 'glide length');
});

test('152.18 parser aliases, applications and decimal exponents are accepted', () => {
  for (const name of ['acosh', 'arccosh', 'arcosh']) {
    close(H.evalExpr(H.parseExpr(`${name} 2`)), Math.acosh(2), 1e-14, name);
    close(H.evalExpr(H.parseExpr(`${name}(2)`)), Math.acosh(2), 1e-14, name + ' parentheses');
  }
  for (const name of ['asinh', 'arsinh', 'arcsinh'])
    close(H.evalExpr(H.parseExpr(`${name} 1`)), Math.asinh(1), 1e-14, name);
  for (const name of ['atanh', 'artanh', 'arctanh'])
    close(H.evalExpr(H.parseExpr(`${name} 0.5`)), Math.atanh(0.5), 1e-14, name);
  close(H.evalExpr(H.parseExpr('log 2')), Math.log(2), 1e-14, 'parenthesis-free log');
  close(H.evalExpr(H.parseExpr('sqrt 9')), 3, 1e-14, 'parenthesis-free sqrt');
  close(H.evalExpr(H.parseExpr('2^0.5')), Math.SQRT2, 1e-14, 'decimal exponent');
  close(H.evalExpr(H.parseExpr('2^-0.5')), 1 / Math.SQRT2, 1e-14, 'negative decimal exponent');
  let degreeError = false;
  try {
    H.parseExpr('60deg');
  } catch (e) {
    degreeError = true;
  }
  assert(degreeError, 'degree-unit lengths are rejected');
});

test('152.21 documentation has rendered math and current model, preset and shortcut text', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  assert(!docs.includes('&quot;math&quot;') && !docs.includes('&lt;span class=&quot;katex'), 'no escaped KaTeX HTML');
  assert(docs.includes('aria-label="Band model icon"'), 'Band icon is present');
  assert(docs.includes('disk → half-plane → band → Klein'), 'model cycle order');
  assert(!/All three models|all three models/.test(docs), 'four-model wording');
  assert(!/<strong>Shortcut:<\/strong> <kbd>Del<\/kbd>/.test(docs), 'no bare Del shortcut');
  assert(docs.includes('Right-click empty canvas and choose <strong>Insert figure</strong>'), 'empty-canvas menu wording');
  assert(docs.includes('loads and solves a repeatable example'), 'preset behaviour text');
});

test('152.22 crossed sign cleanup preserves the UUU Gram matrix', () => {
  const p = GTRI.getPattern('UUU'),
    v = [0.2, 0.3, 0.4],
    G = GTRI.gram(p, true, v);
  close(G[0][1], -Math.cosh(v[2]), 1e-14, 'G01');
  close(G[0][2], -Math.cosh(v[1]), 1e-14, 'G02');
  close(G[1][2], Math.cosh(v[0]), 1e-14, 'G12');
  for (let i = 0; i < 3; i++) close(G[i][i], 1, 1e-14, 'diagonal');
});

test('152b.1 off-centre and composite elliptic angles use the fixed-point derivative', () => {
  const ISO = P('ISO'),
    centres = [C(0.2, 0.1), C(-0.5, 0.3), C(0.9, Math.sqrt(0.95 ** 2 - 0.9 ** 2))],
    angles = [Math.PI / 2, -Math.PI / 2, 3, -3, 1e-4, 1e-7];
  for (const centre of centres)
    for (const expected of angles) {
      const info = ISO.info(ISO.rotation(centre, expected));
      assert(info.kind === 'elliptic', 'rotation remains elliptic');
      close(info.angle, expected, 2e-12, `rotation at ${H.abs(centre)} by ${expected}`);
    }

  const composite = ISO.compose(
      ISO.rotation(C(0.2, 0.1), 0.7),
      ISO.rotation(C(-0.35, 0.25), 0.4)
    ),
    info = ISO.info(composite);
  assert(info.kind === 'elliptic', 'the independent composite fixture is elliptic');
  let fixed = C(0.05, 0.05);
  // Independent of ISO.info: solve apply(T,z)=z numerically, then conjugate that fixed point to 0.
  for (let iteration = 0; iteration < 20; iteration++) {
    const at = ISO.apply(composite, fixed),
      rx = at.x - fixed.x,
      ry = at.y - fixed.y,
      h = 1e-6,
      atX = ISO.apply(composite, C(fixed.x + h, fixed.y)),
      atY = ISO.apply(composite, C(fixed.x, fixed.y + h)),
      j00 = (atX.x - at.x) / h - 1,
      j10 = (atX.y - at.y) / h,
      j01 = (atY.x - at.x) / h,
      j11 = (atY.y - at.y) / h - 1,
      determinant = j00 * j11 - j01 * j10,
      dx = (-rx * j11 + ry * j01) / determinant,
      dy = (-j00 * ry + j10 * rx) / determinant;
    fixed = C(fixed.x + dx, fixed.y + dy);
    if (Math.hypot(dx, dy) < 1e-14) break;
  }
  close(H.abs(H.sub(ISO.apply(composite, fixed), fixed)), 0, 1e-12, 'composite fixed point');
  const toOrigin = ISO.make(C(1), H.neg(fixed)),
    centred = ISO.compose(toOrigin, ISO.compose(composite, ISO.inverse(toOrigin)));
  close(H.abs(centred.b), 0, 1e-12, 'conjugated composite fixes the origin');
  let expected = 2 * Math.atan2(centred.a.y, centred.a.x);
  if (expected <= -Math.PI) expected += 2 * Math.PI;
  else if (expected > Math.PI) expected -= 2 * Math.PI;
  close(info.angle, expected, 2e-12, 'composite angle after conjugating to the origin');
});
