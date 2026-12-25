import { C, DOMAIN, H, assert, close, test, fs, vm, path, root } from '../lib/harness.mjs';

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
  const other = GTRI.solve('IAU', false, [2, 2]);
  assert(!other.ok, 'the same condition applies to IAU');
  const valid = GTRI.solve('IAA', false, [2]);
  assert(valid.ok && valid.solutions.length > 0, 'IAA retains its valid one-angle case');
});
