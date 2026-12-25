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
});
