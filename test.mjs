import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { findInvalidInlineMath } from './scripts/docs-math.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(root, 'hyperfig.html'), 'utf8');
function extract(begin, end) {
  if (!html.includes(begin) || !html.includes(end)) throw Error(`Missing block ${begin}`);
  return html.split(begin)[1].split(end)[0];
}
const context = { console };
vm.createContext(context);
vm.runInContext(
  extract('// ==== GEOMETRY (pure, Node-testable) ====', '// ==== END GEOMETRY ===='),
  context,
  { filename: 'hyperfig.html#geometry' }
);
vm.runInContext(
  extract('// ==== EXPORT (pure, Node-testable) ====', '// ==== END EXPORT ===='),
  context,
  { filename: 'hyperfig.html#export' }
);
const H = context.HyperGeometry,
  C = H.C;
const P = (key) => vm.runInContext(key, context); // const bindings of the export block live in the vm, not on its global object
const PRESETS = P('STYLE_PRESETS'),
  KEYS = P('STYLE_KEYS'),
  OPTIONS = P('tikzStyleOptions'),
  PAINT = P('svgPaintFor'),
  PREAMBLE = P('tikzPreamble');
let passed = 0,
  failed = 0;
const pendingTests = [],
  testConcurrency =
    process.env.HF_TEST_CONCURRENCY === undefined
      ? 2
      : Math.max(0, Number(process.env.HF_TEST_CONCURRENCY) || 0),
  testContext = new AsyncLocalStorage(),
  testPages = new Map();
// Default to two concurrent tests to avoid exhausting shared CI runners. Set HF_TEST_CONCURRENCY=0 to opt into unbounded runs, or to a positive limit explicitly.
async function pageFailureDetails(page) {
  if (!page) return null;
  if (typeof page.isClosed !== 'function') return page;
  if (page.isClosed()) return null;
  return page
    .evaluate(() => ({
      tool,
      activeTab,
      selected: [...selected],
      objects: HyperFig.state.objects.map((o) => ({
        id: o.id,
        type: o.type,
        preset: o.preset,
        sideLabels: o.sideLabels,
        sideNumbers: o.sideNumbers,
        style: o.style,
        visible: o.visible,
      })),
      view: state.view,
      menu: document.getElementById('contextMenu')?.textContent,
      inspector: document.getElementById('inspector').textContent.slice(0, 700),
      group: document.getElementById('groupDomainWorkspace')?.textContent.slice(0, 700),
      instruction: document.getElementById('toolInstruction').textContent,
      labels: document.querySelectorAll('.tex-object-label').length,
      visibility: document.visibilityState,
      focused: document.hasFocus(),
      activeControl:
        document.activeElement && document.activeElement !== document.body
          ? { id: document.activeElement.id, value: document.activeElement.value || '' }
          : null,
      scheduled: { renderQueued, renderDirty, centreAnimation },
    }))
    .catch(() => null);
}
function test(name, fn) {
  const run = () =>
    (async () => {
      let timer;
      try {
        await Promise.race([
          testContext.run(name, fn),
          new Promise((_, rej) => {
            timer = setTimeout(() => rej(Error('test timed out after 180 s')), 180000);
          }),
        ]);
        passed++;
        console.log(`ok ${passed} - ${name}`);
      } catch (e) {
        failed++;
        console.error(`not ok - ${name}\\n  ${e.stack || e}`);
        const details = await pageFailureDetails(testPages.get(name));
        if (details) console.error('   failure state: ' + JSON.stringify(details));
      } finally {
        clearTimeout(timer);
      }
    })();
  if (testConcurrency) pendingTests.push(run);
  else pendingTests.push(run());
}
function close(actual, expected, eps = 1e-8, msg = '') {
  if (!(Math.abs(actual - expected) <= eps))
    throw Error(
      `${msg} expected ${expected}, got ${actual} (error ${Math.abs(actual - expected)})`
    );
}
function assert(v, msg = 'assertion failed') {
  if (!v) throw Error(msg);
}
async function throttleBrowserPage(page) {
  const rate = Math.max(1, Number(process.env.HF_CPU_THROTTLE) || 1);
  if (rate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  }
}
async function waitForInteraction(page) {
  await page.waitForFunction(
    () =>
      (typeof renderQueued === 'undefined' || !renderQueued) &&
      (typeof renderDirty === 'undefined' || !renderDirty) &&
      (typeof centreAnimation === 'undefined' || !centreAnimation)
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  );
}
async function waitForPrompt(page, expected) {
  await page.waitForFunction(
    (text) =>
      document.getElementById('toolInstruction')?.textContent.includes(text) ||
      document.getElementById('status')?.textContent.includes(text),
    expected
  );
}
async function waitAutosave(page, predicate) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const record = await page.evaluate(() => readAutosave());
    if (await predicate(record)) return record;
    await page.waitForTimeout(50);
  }
  throw Error('timed out waiting for autosave');
}
vm.runInContext(
  'const H=HyperGeometry;\n' +
    extract('// ==== ISOMETRY (pure, Node-testable) ====', '// ==== END ISOMETRY ===='),
  context,
  { filename: 'hyperfig.html#isometry' }
);
vm.runInContext(
  extract(
    '// ==== COORDINATE GRIDS (pure, Node-testable) ====',
    '// ==== END COORDINATE GRIDS ===='
  ),
  context,
  { filename: 'hyperfig.html#coordinate-grids' }
);
vm.runInContext(
  extract(
    '// ==== TRIANGLE SURFACES (pure, Node-testable) ====',
    '// ==== END TRIANGLE SURFACES ===='
  ),
  context,
  { filename: 'hyperfig.html#triangle-surfaces' }
);
vm.runInContext(
  extract('// ==== GROUP DOMAIN (pure, Node-testable) ====', '// ==== END GROUP DOMAIN ===='),
  context,
  { filename: 'hyperfig.html#group-domain' }
);
vm.runInContext(
  extract('// ==== GROUP ACTION (pure, Node-testable) ====', '// ==== END GROUP ACTION ===='),
  context,
  { filename: 'hyperfig.html#group-action' }
);
const ISO = P('ISO'),
  GRID = P('GRID'),
  DOMAIN = P('HyperDomain'),
  TRIANGLE = P('HyperTriangle'),
  TRIANGLE_DATA = P('TRIANGLE_SURFACE_DATA');
const geo = (a, b) => H.geodesicFromPoints(C(...a), C(...b));
const iconData = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'icons.json'), 'utf8'));
for (const id of [
  'fitBtn',
  'themeBtn',
  'undoBtn',
  'redoBtn',
  'movePlaneBtn',
  'centreSelectionBtn',
  'snapToggle',
])
  assert(
    html.includes(`<!-- GENERATED BUTTON ICON ${id} -->`) &&
      html.includes(`<!-- END GENERATED BUTTON ICON ${id} -->`),
    'generated marker for ' + id
  );
for (const [id, body] of Object.entries(iconData.buttons))
  assert(
    html.includes(
      `<!-- GENERATED BUTTON ICON ${id} -->${body}<!-- END GENERATED BUTTON ICON ${id} -->`
    ),
    'current supplied button icon reached ' + id
  );

const lorentzDot = (u, v) => u[0] * v[0] + u[1] * v[1] - u[2] * v[2];
function lorentzLift(z) {
  const q = z.x * z.x + z.y * z.y,
    d = 1 - q;
  return [(2 * z.x) / d, (2 * z.y) / d, (1 + q) / d];
}
function lorentzEdgeNormal(a, b) {
  const u = lorentzLift(a),
    v = lorentzLift(b),
    cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  let n = [cross[0], cross[1], -cross[2]],
    size = Math.sqrt(lorentzDot(n, n));
  assert(Number.isFinite(size) && size > 0, 'Lorentz edge normal is spacelike');
  n = n.map((x) => x / size);
  if (n[2] < 0) n = n.map((x) => -x);
  return n;
}
function pilot2RegularCheck(points, centre, expectedAngle = null) {
  const n = points.length,
    normals = points.map((z, i) => lorentzEdgeNormal(z, points[(i + 1) % n])),
    angles = points.map((_, i) =>
      Math.acos(Math.max(-1, Math.min(1, -lorentzDot(normals[(i + n - 1) % n], normals[i]))))
    );
  const radii = points.map((z) => Math.acosh(-lorentzDot(lorentzLift(centre), lorentzLift(z)))),
    sides = points.map((z, i) =>
      Math.acosh(-lorentzDot(lorentzLift(z), lorentzLift(points[(i + 1) % n])))
    );
  for (let i = 0; i < n; i++) {
    close(radii[i], radii[0], 3e-9, 'Lorentz circumradius ' + i);
    close(sides[i], sides[0], 3e-9, 'Lorentz side ' + i);
    close(
      angles[i],
      expectedAngle === null ? angles[0] : expectedAngle,
      3e-9,
      'Gram interior angle ' + i
    );
    const local = H.mobiusMinus(points[i], centre),
      next = H.mobiusMinus(points[(i + 1) % n], centre),
      turn = Math.atan2(H.cross(local, next), H.dot(local, next));
    close(turn, H.TAU / n, 3e-9, 'counterclockwise turn ' + i);
  }
  return { angles, radii, sides };
}
function sideMidpoint(a, b) {
  const f = H.canonical(H.geodesicFromPoints(a, b));
  return f.inv(C(Math.tanh((Math.atanh(f.phi(a).x) + Math.atanh(f.phi(b).x)) / 2), 0));
}
// Independent geometric vertex-corona oracle. Unlike the automaton this knows only rotations about
// each displayed vertex and deduplicates centres (Euclidean distance <= 1e-9).
function coronaOracle(seed, orders, count) {
  const eps = 1e-9,
    bins = new Map(),
    seen = [];
  const avg = (poly) => H.scale(poly.reduce(H.add, C()), 1 / poly.length);
  function add(poly) {
    const c = avg(poly),
      x = Math.floor(c.x / eps),
      y = Math.floor(c.y / eps);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const k of bins.get(i + ',' + j) || [])
          if (H.abs(H.sub(seen[k], c)) <= eps) return false;
    seen.push(c);
    if (!bins.has(x + ',' + y)) bins.set(x + ',' + y, []);
    bins.get(x + ',' + y).push(seen.length - 1);
    return true;
  }
  let front = seed;
  for (const p of seed) add(p);
  const out = [seed];
  while (out.length < count) {
    const next = [];
    for (const poly of front)
      for (let i = 0; i < poly.length; i++) {
        const order = typeof orders === 'number' ? orders : orders[i];
        for (let k = 1; k < order; k++) {
          const image = poly.map((z) => H.rotatePoint(z, poly[i], (H.TAU * k) / order));
          if (add(image)) next.push(image);
        }
      }
    front = next;
    out.push(front);
  }
  return out;
}
function assertUniqueTiles(polys, label) {
  const eps = 1e-9,
    bins = new Map();
  for (const poly of polys) {
    const c = H.tileCentre(poly.points || poly),
      x = Math.floor(c.x / eps),
      y = Math.floor(c.y / eps);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const q of bins.get(i + ',' + j) || [])
          assert(H.abs(H.sub(q, c)) > eps, 'duplicate centre in ' + label);
    if (!bins.has(x + ',' + y)) bins.set(x + ',' + y, []);
    bins.get(x + ',' + y).push(c);
  }
}
function assertSameLayers(actual, expected, label) {
  assert(actual.length === expected.length, label + ' layer count');
  for (let n = 0; n < actual.length; n++) {
    assert(
      actual[n].length === expected[n].length,
      `${label}: layer ${n + 1}: ${actual[n].length} != ${expected[n].length}`
    );
    const remaining = expected[n].slice();
    for (const a0 of actual[n]) {
      const a = a0.points || a0,
        c = H.tileCentre(a);
      let best = -1,
        d = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const dd = H.abs(H.sub(c, H.tileCentre(remaining[i])));
        if (dd < d) {
          d = dd;
          best = i;
        }
      }
      assert(best >= 0 && d < 2e-7, `${label}: unmatched tile in layer ${n + 1} at distance ${d}`);
      remaining.splice(best, 1);
    }
  }
}
function assertVertexTouch(layers, label) {
  for (let n = 1; n < layers.length; n++) {
    const vertices = new Set();
    for (const poly0 of layers[n - 1])
      for (const z of poly0.points || poly0)
        vertices.add(Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6));
    for (const poly0 of layers[n])
      assert(
        (poly0.points || poly0).some((z) =>
          vertices.has(Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6))
        ),
        `${label}: layer ${n + 1} tile does not touch layer ${n}`
      );
  }
}

test('Round 102b formatting is enforced', () => {
  const npm = fs.existsSync(path.join(root, '.scratch', 'node', 'bin', 'npm'))
    ? path.join(root, '.scratch', 'node', 'bin', 'npm')
    : 'npm';
  const env = {
    ...process.env,
    PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH || ''),
  };
  // The unchanged CI workflow does not install development dependencies. Install
  // the exact lockfile versions there or in any fresh checkout before checking.
  if (!fs.existsSync(path.join(root, 'node_modules', 'prettier', 'package.json'))) {
    const installed = spawnSync(npm, ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120000,
      env,
    });
    assert(installed.status === 0, (installed.stdout || '') + (installed.stderr || ''));
  }
  const result = spawnSync(npm, ['run', 'format:check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
    env,
  });
  assert(result.status === 0, (result.stdout || '') + (result.stderr || ''));
});

test('Round 101 source assembly is deterministic, syntax-valid and checked without writes', () => {
  const checked = spawnSync(process.execPath, ['scripts/build-hyperfig.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert(checked.status === 0, checked.stderr || checked.stdout);
  const isolated = spawnSync(process.execPath, ['scripts/test-hyperfig-build.mjs'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(isolated.status === 0, isolated.stderr || isolated.stdout);
});

test('Round 95 finite Dirichlet-axis systoles match all five length and unoriented-class counts', () => {
  const synced = spawnSync(process.execPath, ['scripts/sync-action.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert(synced.status === 0, synced.stderr || synced.stdout);
  const action = vm.runInContext('GroupAction', context),
    cases = [
      ['T2.1', 'triangleSurface', 3.057141839, 12],
      ['T3.1', 'triangleSurface', 3.9359462488, 21],
      ['T3.3', 'triangleSurface', 3.983304782, 24],
      ['T4.2', 'triangleSurface', 4.60318331, 20],
      ['T7.1', 'triangleSurface', 5.7962988907, 126],
    ];
  for (const [id, preset, length, count] of cases) {
    const started = performance.now(),
      result = action.quotedSystoles(id, preset);
    close(result.length, length, 3e-8, id + ' systole length');
    assert(
      result.systoles.length === count,
      `${id}: ${result.systoles.length} unoriented classes, not ${count}`
    );
    for (const axis of result.systoles) {
      const geo = axis.axis,
        mapped = geo.endpoints.map((z) => vm.runInContext('ISO', context).apply(axis.transform, z)),
        error = Math.min(
          H.abs(H.sub(mapped[0], geo.endpoints[0])) + H.abs(H.sub(mapped[1], geo.endpoints[1])),
          H.abs(H.sub(mapped[0], geo.endpoints[1])) + H.abs(H.sub(mapped[1], geo.endpoints[0]))
        );
      assert(error < 2e-5, id + ' transform preserves its axis');
      assert(JSON.parse(JSON.stringify(axis.transform)).a, id + ' transform is plain JSON');
    }
    if (id === 'T7.1')
      console.log(
        `   Round 95 Macbeath finite-axis computation: ${(performance.now() - started).toFixed(0)} ms`
      );
  }
});

test('Round 57-58 labels remove only trailing ellipses, while mathematical sequences keep theirs', () => {
  for (const file of ['hyperfig.html', 'docs.html', 'scripts/generate-docs.mjs'])
    assert(
      !fs.readFileSync(path.join(root, file), 'utf8').includes(', ,'),
      file + ' has a stripped mathematical sequence'
    );
  assert(
    !html.includes('g(X), ,') && html.includes('g(X), …, gⁿ(X)'),
    'Apply isometry keeps the sequence ellipsis'
  );
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    generator = fs.readFileSync(path.join(root, 'scripts/generate-docs.mjs'), 'utf8');
  assert(
    docs.includes('g(X), …, gⁿ(X)') && generator.includes('A, B, …'),
    'restored sequences reach documentation'
  );
  assert(
    html.includes('id="openBtn" data-action="open">Open<') &&
      !html.includes('id="openBtn" data-action="open">Open' + String.fromCharCode(0x2026)),
    'File Open keeps its action and shortcut but loses the trailing ellipsis'
  );
});

test('named expression parameters support exact references, Unicode, evaluation and dependency scans', () => {
  const t = H.parseExpr('acosh(2)+t');
  close(H.evalExpr(t, { t: 1 }), Math.acosh(2) + 1, 1e-12);
  assert([...H.parametersInExpr(t)].join('|') === 't');
  const theta = H.parseExpr('2*θ');
  close(H.evalExpr(theta, { θ: 0.25 }), 0.5, 1e-12);
  eq(H.latex(theta), '2 \\cdot \\theta');
  eq(H.pretty(theta), '2 * θ');
  const L = H.parseExpr('L/4');
  close(H.evalExpr(L, { L: 2 }), 0.5, 1e-12);
  assert([...H.parametersInExpr(L)].join('|') === 'L');
  let unknown = false;
  try {
    H.evalExpr(L, {});
  } catch (e) {
    unknown = /Unknown parameter L/.test(e.message);
  }
  assert(unknown, 'unbound parameters report their name');
  const legacy = H.parseExpr('acosh(2)+1/4');
  close(H.evalExpr(legacy), Math.acosh(2) + 0.25, 1e-12, 'existing formula grammar is unchanged');
});

test('TikZ parameter formulas use portable PGF Math without unsupported functions', () => {
  const pgf = P('pgfExpression'),
    acosh = pgf(H.parseExpr('acosh(2)+t'), { t: 0.25 });
  assert(
    !acosh.includes('acosh') &&
      acosh.includes('log2(') &&
      acosh.includes('sqrt(') &&
      acosh.includes('0.25'),
    acosh
  );
  const log = pgf(H.parseExpr('log(8,2)+t'), { t: 0.25 });
  assert(
    log === '3.25' && !/ln\(/.test(log),
    'direct logarithms retain their established numeric export: ' + log
  );
  assert(!pgf(H.parseExpr('asinh(t)'), { t: 1 }).includes('asinh'));
  assert(!pgf(H.parseExpr('atanh(t)'), { t: 0.5 }).includes('atanh'));
});

test('band model is the centred exponential chart with horizontal real-axis geodesic', () => {
  for (const z of [H.C(), H.C(-0.4, 0.2), H.C(0.3, -0.35), H.C(0.7, 0.1)]) {
    const back = H.fromBand(H.band(z));
    close(H.abs(H.sub(back, z)), 0, 1e-10, 'band/disk round trip');
  }
  for (const x of [-0.8, -0.4, 0, 0.3, 0.8])
    close(H.band(H.C(x, 0)).y, 0, 1e-12, 'a diameter through the centre is the horizontal axis');
  const g = H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)),
    samples = H.sampleGeodesic(g, 24).map(H.band);
  for (const p of samples)
    assert(Math.abs(p.y) < 1e-8, 'real-diameter image stays on the band axis');
  const originals = H.sampleGeodesic(H.geodesicFromEndpoints(H.C(0, -1), H.C(1, 0)), 24),
    curved = originals.map(H.band);
  for (const p of curved) {
    assert(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert(
      Math.abs(p.y - Math.PI / 2) < 1e-10 ||
        Math.abs(p.y + Math.PI / 2) < 1e-10 ||
        Math.abs(p.y) < Math.PI / 2 + 1e-10,
      'geodesic is confined to the strip'
    );
    close(
      H.abs(H.sub(H.fromBand(p), originals[curved.indexOf(p)])),
      0,
      1e-6,
      'finite chart points invert numerically'
    );
  }
  close(H.band(H.C(1, 0)).y, 0, 1e-12, 'ideal endpoint +1 approaches the upper boundary');
  close(
    H.band(H.C(-1, 0)).y,
    0,
    1e-12,
    'ideal endpoint -1 on the diameter approaches the same axis'
  );
});

// Round 46: Möbius and anti-Möbius isometries, with real matrices and exact object parameters.
test('isometry definitions map known points and classify by trace and involution', () => {
  const g = geo([1, 0], [-1, 0]),
    L = 0.8,
    T = ISO.translation(g, L),
    z = ISO.apply(T, C());
  close(z.x, Math.tanh(L / 2), 1e-10);
  close(z.y, 0, 1e-10);
  assert(ISO.info(T).kind === 'hyperbolic');
  close(ISO.info(T).length, L, 1e-8);
  const p = C(0.3, 0.4),
    r = ISO.apply(ISO.reflection(g), p);
  close(r.x, p.x, 1e-10);
  close(r.y, -p.y, 1e-10);
  assert(ISO.info(ISO.reflection(g)).kind === 'reflection');
  const center = C(0.1, 0.2),
    R = ISO.rotation(center, Math.PI / 3);
  close(H.abs(H.sub(ISO.apply(R, center), center)), 0, 1e-10);
  assert(ISO.info(R).kind === 'elliptic');
  const glide = ISO.glide(g, 0.7);
  assert(ISO.info(glide).kind === 'glide');
  const direct = ISO.apply(glide, p),
    sequence = ISO.apply(ISO.translation(g, 0.7), ISO.apply(ISO.reflection(g), p));
  close(H.abs(H.sub(direct, sequence)), 0, 1e-9);
  const xi = C(1, 0),
    par = ISO.parabolic(xi, 0.65);
  close(H.abs(H.sub(ISO.apply(par, xi), xi)), 0, 1e-9);
  assert(ISO.info(par).kind === 'parabolic');
  assert(H.abs(H.sub(ISO.apply(par, p), p)) > 1e-4);
  const M = ISO.fromUhpMatrix([
      [Math.exp(L / 2), 0],
      [0, Math.exp(-L / 2)],
    ]),
    mz = ISO.apply(M, C());
  close(mz.x, Math.tanh(L / 2), 1e-10);
  assert(ISO.info(M).kind === 'hyperbolic');
});
test('isometry composition, inverse, pair maps and reflected pair maps preserve their defining points', () => {
  const g = geo([1, 0], [-1, 0]),
    T = ISO.translation(g, 0.8),
    R = ISO.rotation(C(0.1, -0.05), 0.7),
    p = C(0.2, 0.3),
    both = ISO.compose(R, T),
    q = ISO.apply(both, p),
    expected = ISO.apply(R, ISO.apply(T, p));
  close(H.abs(H.sub(q, expected)), 0, 1e-9);
  close(H.abs(H.sub(ISO.apply(ISO.inverse(both), q), p)), 0, 1e-9);
  const back = ISO.apply(ISO.power(T, -1), ISO.apply(T, p));
  close(H.abs(H.sub(back, p)), 0, 1e-9);
  const A = C(-0.2, 0.1),
    B = C(0.3, 0.2),
    A1 = ISO.apply(R, A),
    B1 = ISO.apply(R, B),
    map = ISO.pairMap(A, B, A1, B1);
  close(H.abs(H.sub(ISO.apply(map, A), A1)), 0, 1e-8);
  close(H.abs(H.sub(ISO.apply(map, B), B1)), 0, 1e-8);
  const reflected = ISO.pairMap(A, B, A1, B1, true);
  close(H.abs(H.sub(ISO.apply(reflected, A), A1)), 0, 1e-8);
  close(H.abs(H.sub(ISO.apply(reflected, B), B1)), 0, 1e-8);
  assert(reflected.reflection && ISO.info(reflected).reflection);
  let mismatch = false,
    singular = false;
  try {
    ISO.pairMap(A, B, A1, C(0.8, 0.2));
  } catch (e) {
    mismatch = /Distance mismatch/.test(e.message);
  }
  try {
    ISO.fromUhpMatrix([
      [1, 2],
      [2, 4],
    ]);
  } catch (e) {
    singular = /invertible/.test(e.message);
  }
  assert(mismatch && singular, 'distance mismatch and singular matrix must be rejected');
});
test('complex disk PSL(2,C) matrices preserve the disk, normalize scalars and reject singular forms', () => {
  const T = ISO.fromDiskMatrix(C(0.8, 0.6), C()),
    p = C(0.2, 0.1),
    q = ISO.apply(T, p),
    expected = H.rot(p, 2 * Math.atan2(0.6, 0.8));
  close(H.abs(H.sub(q, expected)), 0, 1e-10, 'SU(1,1) rotation');
  const scaled = ISO.fromDiskMatrix(H.scale(C(0.8, 0.6), 3), C());
  assert(ISO.same(T, scaled), 'complex scalar multiples are the same projective map');
  const a = C(0.9, 0.2),
    b = C(0.4, -0.1),
    U = ISO.fromDiskMatrix(a, b),
    z = C(-0.15, 0.25),
    direct = H.div(H.add(H.mul(a, z), b), H.add(H.mul(H.conj(b), z), H.conj(a))),
    cond = H.abs2(a) - H.abs2(b);
  close(H.abs(H.sub(ISO.apply(U, z), direct)), 0, 1e-10, 'arbitrary SU(1,1) map');
  close(H.abs2(U.a) - H.abs2(U.b), 1, 1e-10, 'unit Hermitian determinant');
  assert(cond > 0);
  let singular = false,
    wrongDomain = false;
  try {
    ISO.fromDiskMatrix(C(), C());
  } catch (e) {
    singular = true;
  }
  try {
    ISO.fromDiskMatrix(C(0.4), C(0.8));
  } catch (e) {
    wrongDomain = true;
  }
  assert(
    singular && wrongDomain,
    'degenerate or non-disk-preserving complex matrices must be rejected'
  );
});
test('canonical isometry charts are inverse and arbitrary-axis reflections and translations match direct geometry', () => {
  for (const [a, b] of [
    [C(-0.35, 0.1), C(0.3, -0.2)],
    [C(-0.3, 0.25), C(0.4, 0.15)],
    [C(-0.45, -0.25), C(0.15, 0.45)],
  ]) {
    const g = H.geodesicFromPoints(a, b),
      f = ISO.canonical(g);
    assert(ISO.same(ISO.compose(f.phi, f.inv), ISO.identity()), 'phi after inv is identity');
    assert(ISO.same(ISO.compose(f.inv, f.phi), ISO.identity()), 'inv after phi is identity');
    const z = C(0.1, 0.15);
    close(
      H.abs(H.sub(ISO.apply(ISO.reflection(g), z), H.reflectPoint(z, g))),
      0,
      1e-10,
      'reflection in an arbitrary axis'
    );
    close(
      H.abs(H.sub(ISO.apply(ISO.translation(g, 0.37), z), H.translatePoint(z, g, 0.37))),
      0,
      1e-10,
      'translation along an arbitrary axis'
    );
  }
});
test('coordinate grids use exact polar circles, Fermi offsets and perpendiculars, and horocyclic levels', () => {
  const center = C(0.2, -0.1),
    r = Math.log(2),
    polar = GRID.polar(center, r, 2, 4, 0.2),
    circles = polar.items.filter((x) => x.kind === 'circle');
  assert(circles.length === 2);
  for (const [j, item] of circles.entries()) {
    const wanted = j + 1,
      expected = H.hyperbolicCircle(center, wanted * r);
    close(item.radius, wanted * r, 1e-12);
    close(H.abs(H.sub(item.euclidean.center, expected.center)), 0, 1e-10);
    close(item.euclidean.radius, expected.radius, 1e-10);
    close(H.dist(center, H.add(expected.center, C(expected.radius, 0))), wanted * r, 1e-8);
    close(H.dist(center, H.sub(expected.center, C(expected.radius, 0))), wanted * r, 1e-8);
  }
  assert(
    polar.items.filter((x) => x.kind === 'geodesic').length === 4,
    'four equally angled centre geodesics'
  );
  const axis = geo([1, 0], [-1, 0]),
    h = 0.4,
    fermi = GRID.fermi(axis, h, 1, 0.5, 1),
    hc = fermi.items.find((x) => x.kind === 'hypercycle' && x.distance > 0),
    z = H.sampleCircle(hc.circle.c, hc.circle.r, 64)[16],
    w = H.uhp(z),
    theta = Math.atan2(w.y, w.x);
  close(Math.cosh(h), 1 / Math.sin(theta), 2e-7, 'half-plane hypercycle angle');
  for (const item of fermi.items.filter((x) => x.perpendicular)) {
    const p = item.point,
      t0 = H.tangentAt(axis, p, axis.endpoints[0]),
      t1 = H.tangentAt(item.geo, p, item.geo.endpoints[0]);
    close(H.dot(t0, t1), 0, 2e-7, 'Fermi perpendicular');
    close(H.pointToGeodesic(p, axis).distance, 0, 2e-7);
  }
  const xi = C(1, 0),
    horo = GRID.horocyclic(xi, h, 2, 0.5, 1),
    levels = horo.items.filter((x) => x.kind === 'horocycle');
  assert(levels.length === 5);
  for (const item of levels) {
    const p = H.sub(
      item.horocycle.center,
      H.scale(H.unit(item.horocycle.xi), item.horocycle.radius)
    );
    close(H.uhp(p).y, Math.exp(item.level), 2e-7, 'horocycle level');
  }
  for (const item of horo.items.filter((x) => x.kind === 'geodesic')) {
    assert(
      item.geo.endpoints.some((p) => H.abs(H.sub(p, xi)) < 1e-8),
      'geodesic ends at ideal point'
    );
    close(H.uhp(item.point).x, item.distance, 2e-7, 'equal displacement along base horocycle');
  }
});
// §12.1 and required harness: metric and orthogonal geodesics.
test('distance formula: d(0,tanh(1/2)) = 1', () =>
  close(H.dist(C(0, 0), C(Math.tanh(0.5), 0)), 1, 1e-12));
test('geodesic is orthogonal to boundary and samples remain in disk', () => {
  const g = geo([0.2, 0.2], [0.5, 0.4]);
  close(H.orthogonalResidual(g), 0, 1e-9);
  for (const p of H.sampleGeodesic(g, 30)) {
    assert(H.abs(p) <= 1 + 1e-8);
    if (H.abs(p) > 0.95) {
      const radial = H.unit(p),
        tangent = H.tangentAt(g, p, H.C());
      close(H.dot(H.perp(radial), tangent), 0, 1e-7);
    }
  }
});
test('geodesic segment sampler has exact endpoints and hyperbolic length', () => {
  const a = C(0.1, 0.1),
    b = C(0.35, 0.25),
    g = geo([0.1, 0.1], [0.35, 0.25]),
    s = H.geodesicSegmentSamples(g, a, b, 40);
  close(H.abs(H.sub(s[0], a)), 0, 1e-9);
  close(H.abs(H.sub(s[s.length - 1], b)), 0, 1e-9);
  let d = 0;
  for (let i = 1; i < s.length; i++) d += H.dist(s[i - 1], s[i]);
  close(d, H.dist(a, b), 1e-8);
});
test('upper half-plane conversion round trip', () => {
  const p = C(0.2, 0.3),
    q = H.fromUhp(H.uhp(p));
  close(q.x, p.x, 1e-10);
  close(q.y, p.y, 1e-10);
});

test('circular arc fitting preserves lines, open arcs and full circles but rejects other curves', () => {
  const g = H.geodesicFromPoints(C(-0.4, -0.1), C(0.3, 0.4)),
    samples = H.sampleGeodesic(g, 40),
    disk = H.circularArcFromPoints(samples);
  assert(
    disk && disk.kind === 'tileArc' && !disk.closed,
    'non-diameter geodesic is a circular arc'
  );
  close(disk.c.x, g.c.x, 1e-9, 'arc centre x');
  close(disk.c.y, g.c.y, 1e-9, 'arc centre y');
  close(disk.radius, g.r, 1e-9, 'arc radius');
  const upper = H.circularArcFromPoints(samples.map(H.uhp));
  assert(upper && upper.kind === 'tileArc', 'half-plane geodesic remains an exact arc');
  for (const p of samples.map(H.uhp))
    close(
      H.abs(H.sub(p, upper.c)),
      upper.radius,
      2e-7,
      'all half-plane samples lie on the fitted circle'
    );
  const vertical = H.circularArcFromPoints(
    H.sampleGeodesic(H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0)), 30).map(H.uhp)
  );
  assert(vertical && vertical.kind === 'tileLine', 'a vertical half-plane geodesic is a line');
  const full = H.circularArcFromPoints(H.sampleCircle(C(0.1, -0.2), 0.3, 80));
  assert(
    full && full.kind === 'tileArc' && full.closed && full.mid,
    'a full circle has a midpoint for two SVG arcs'
  );
  close(Math.abs(full.delta), Math.PI * 2, 1e-10, 'full-circle sweep');
  close(full.c.x, 0.1, 1e-9, 'full-circle centre x');
  close(full.c.y, -0.2, 1e-9, 'full-circle centre y');
  const horizontal = H.circularArcFromPoints(Array.from({ length: 20 }, (_, i) => C(i - 10, 1.25)));
  assert(horizontal && horizontal.kind === 'tileLine', 'horizontal samples stay a line');
  const curved = Array.from({ length: 20 }, (_, i) => {
    const x = (i - 10) / 10;
    return C(x, x * x);
  });
  assert(
    H.circularArcFromPoints(curved) === null,
    'a parabola keeps the sampled fallback rather than receiving a false circle'
  );
});
test('Round 87 closed arcs compute an antipodal midpoint after uneven chart filtering', () => {
  const c = C(0.55 * Math.cos(0.6), 0.55 * Math.sin(0.6)),
    e = H.hyperbolicCircle(c, 4),
    points = H.sampleCircle(e.center, e.radius, 180)
      .map(H.uhp)
      .filter(
        (q) => Number.isFinite(q.x) && Number.isFinite(q.y) && H.abs(q) < 1e4 && q.y >= -1e-9
      ),
    side = H.circularArcFromPoints(points);
  assert(
    side && side.closed && side.kind === 'tileArc',
    'large half-plane circle remains a closed arc'
  );
  const expected = H.sub(side.c, H.sub(side.a, side.c));
  close(
    H.abs(H.sub(side.mid, expected)),
    0,
    1e-10,
    'midpoint is exactly antipodal even when sample ranges are uneven'
  );
});

// §12.2.
test('hyperbolic-circle Euclidean center/radius formulas', () => {
  const c = C(0.2, -0.1),
    r = Math.log(2),
    rho = Math.tanh(r / 2),
    e = H.hyperbolicCircle(c, r);
  close(e.center.x, (c.x * (1 - rho * rho)) / (1 - H.abs2(c) * rho * rho), 1e-12);
  close(e.center.y, (c.y * (1 - rho * rho)) / (1 - H.abs2(c) * rho * rho), 1e-12);
  close(e.radius, (rho * (1 - H.abs2(c))) / (1 - H.abs2(c) * rho * rho), 1e-12);
  const left = H.sub(e.center, C(e.radius, 0)),
    right = H.add(e.center, C(e.radius, 0));
  close(H.dist(c, left), r, 1e-8);
  close(H.dist(c, right), r, 1e-8);
});
// §12.3 pure isometry invariants.
test('polygon reflection is involutive and preserves edge lengths', () => {
  const g = geo([0, -1], [0, 1]),
    v = [C(0.1, 0.1), C(0.35, 0.15), C(0.2, 0.45)],
    m = v.map((z) => H.reflectPoint(z, g));
  for (let i = 0; i < 3; i++) {
    close(H.dist(v[i], v[(i + 1) % 3]), H.dist(m[i], m[(i + 1) % 3]), 1e-9);
    const back = H.reflectPoint(m[i], g);
    close(back.x, v[i].x, 1e-10);
    close(back.y, v[i].y, 1e-10);
  }
});
test('translation and rotation preserve hyperbolic distance', () => {
  const g = geo([-1, 0], [1, 0]),
    a = C(0.1, 0.2),
    b = C(-0.1, 0.3),
    ta = H.translatePoint(a, g, 0.7),
    tb = H.translatePoint(b, g, 0.7);
  close(H.dist(a, b), H.dist(ta, tb), 1e-8);
  const ra = H.rotatePoint(a, C(0.05, 0.1), 1.1),
    rb = H.rotatePoint(b, C(0.05, 0.1), 1.1);
  close(H.dist(a, b), H.dist(ra, rb), 1e-8);
});
// §12.4.
test('Pilot 2 centre-first construction preserves its first vertex and passes Lorentz/Gram checks at and off centre', () => {
  for (const [centre, first] of [
    [C(), C(0.32, 0.11)],
    [C(0.17, -0.12), C(0.45, 0.07)],
  ]) {
    const points = H.regularPolygonFromVertex(5, centre, first);
    assert(points[0] === first, 'the exact chosen first vertex is retained');
    pilot2RegularCheck(points, centre);
  }
  const centre = C(0.13, -0.09),
    first = H.mobiusPlus(centre, C(0, 1)),
    points = H.regularPolygonFromVertex(6, centre, first, true);
  assert(points[0] === first, 'ideal first vertex is exact');
  for (const z of points) close(H.abs(z), 1, 2e-12, 'off-centre ideal norm');
  for (const angle of H.polygonAngles(points)) close(angle, 0, 1e-10, 'ideal interior angle');
});
test('Pilot 2 angle-mode owner examples use independent Gram angles and the half-side law', () => {
  for (const [n, theta, centre] of [
    [5, Math.PI / 2, C()],
    [5, Math.PI / 2, C(0.13, -0.09)],
    [8, Math.PI / 4, C(0.13, -0.09)],
  ]) {
    const points = H.regularPolygonFromAngle(n, theta, centre, C(0.42, -0.03)),
      check = pilot2RegularCheck(points, centre, theta),
      independentSide = 2 * Math.acosh(Math.cos(Math.PI / n) / Math.sin(theta / 2));
    for (const side of check.sides)
      close(side, independentSide, 3e-9, `n=${n} independent half-side relation`);
  }
  for (const [n, centre, direction] of [
    [5, C(), C(0.3, 0)],
    [6, C(0.13, -0.09), C(0.42, -0.03)],
  ]) {
    const points = H.regularPolygonFromAngle(n, 0, centre, direction);
    assert(
      new Set(points.map((z) => z.x.toFixed(10) + ',' + z.y.toFixed(10))).size === n,
      'ideal vertices are distinct'
    );
    for (const z of points) close(H.abs(z), 1, 2e-12, 'angle-zero ideal norm');
    for (const angle of H.polygonAngles(points))
      close(angle, 0, 1e-10, 'angle-zero Gram-compatible interior angle');
  }
});
test('Pilot 2 geometry rejects invalid side counts and the complete angle boundary', () => {
  for (const n of [2, 2.5, NaN])
    assert(
      (() => {
        try {
          H.regularPolygonFromVertex(n, C(), C(0.3, 0));
          return false;
        } catch (e) {
          return /Sides/.test(e.message);
        }
      })(),
      'invalid n=' + n
    );
  for (const theta of [-0.01, (3 * Math.PI) / 5, 2, Infinity, NaN])
    assert(
      (() => {
        try {
          H.regularPolygonFromAngle(5, theta, C(), C(0.3, 0));
          return false;
        } catch (e) {
          return /Interior angle/.test(e.message);
        }
      })(),
      'invalid angle=' + theta
    );
});
test('{7,3} reflection tessellation is regular, hyperbolic and disk-clipped', () => {
  assert(H.seedTessellation(3, 3, 0).polygons.length === 1);
  const t = H.seedTessellation(7, 3, 1);
  close(t.polygons.length, 8);
  assert(t.polygons.every((p) => p.every((z) => H.abs(z) <= 1 + 1e-8)));
  for (const a of H.polygonAngles(t.polygons[0])) close(a, (2 * Math.PI) / 3, 1e-9);
});
// Round 21: layered regular and triangle-group tilings, checked against independent geometric coronas.
test('regular {P,Q} vertex-corona layers match geometric rotation BFS through four layers', () => {
  for (const [p, q] of [
    [7, 3],
    [8, 3],
    [5, 4],
    [4, 5],
    [6, 4],
    [3, 7],
  ]) {
    const got = H.regularTiling(p, q, 4),
      expected = coronaOracle([got.layers[0][0]], q, 4);
    assert(
      got.branch === (q > p ? 'geometric-bfs' : 'triangle-group'),
      `${p},${q}: wrong generator branch`
    );
    assertSameLayers(got.layers, expected, `{${p},${q}}`);
    assertUniqueTiles(got.polygons, `{${p},${q}}`);
    assertVertexTouch(got.layers, `{${p},${q}}`);
    const seed = got.layers[0][0],
      side = H.dist(seed[0], seed[1]);
    close(
      Math.cosh(side / 2),
      Math.cos(Math.PI / p) / Math.sin(Math.PI / q),
      1e-9,
      `{${p},${q}} side`
    );
    const mid = H.geodesicSegmentSamples(
      H.geodesicFromPoints(seed[0], seed[1]),
      seed[0],
      seed[1],
      2
    )[1];
    close(
      Math.cosh(H.dist(C(), mid)),
      Math.cos(Math.PI / q) / Math.sin(Math.PI / p),
      1e-9,
      `{${p},${q}} apothem`
    );
    for (const angle of H.polygonAngles(seed)) close(angle, (2 * Math.PI) / q, 1e-9);
    console.log(`   {${p},${q}} layers: ${got.layers.map((x) => x.length).join(', ')}`);
  }
});
test('(p,q,r) C-star layers and their 2r triangles match independent geometric coronas', () => {
  for (const [P, Q, R] of [
    [2, 3, 7],
    [2, 4, 5],
    [2, 3, 8],
    [3, 3, 4],
    [3, 4, 5],
    [4, 4, 4],
    [5, 5, 5],
  ]) {
    const count = P === 5 ? 3 : 4,
      got = H.triangleTiling(P, Q, R, count),
      orders = P === 2 ? Q : Array.from({ length: 2 * R }, (_, i) => (i % 2 ? Q : P)),
      expected = coronaOracle([got.polygonLayers[0][0].points], orders, count);
    assertSameLayers(
      got.polygonLayers.map((layer) => layer.map((x) => x.points)),
      expected,
      `(${P},${Q},${R}) stars`
    );
    for (let n = 0; n < count; n++)
      assert(
        got.triangleLayers[n].length === 2 * R * expected[n].length,
        `(${P},${Q},${R}) layer ${n + 1} triangle expansion`
      );
    assertUniqueTiles(got.triangles, `(${P},${Q},${R}) triangles`);
    assertUniqueTiles(got.polygons, `(${P},${Q},${R}) stars`);
    assertVertexTouch(got.polygonLayers, `(${P},${Q},${R})`);
    assert(got.polygons.length === got.triangles.length / (2 * R), 'one r-polygon per C image');
    for (const tile of got.polygons)
      assert(tile.points.length === (P === 2 ? R : 2 * R), 'r-polygon vertex count');
    const white = H.polygonAngles(got.triangles[0].points),
      shaded = H.polygonAngles(got.triangles[1].points);
    [Math.PI / P, Math.PI / Q, Math.PI / R].forEach((v, i) =>
      close(white[i], v, 1e-9, 'white triangle angle')
    );
    [Math.PI / P, Math.PI / R, Math.PI / Q].forEach((v, i) =>
      close(shaded[i], v, 1e-9, 'shaded triangle angle')
    );
    console.log(
      `   (${P},${Q},${R}) triangle layers: ${got.triangleLayers.map((x) => x.length).join(', ')}; r-polygon layers: ${got.polygonLayers.map((x) => x.length).join(', ')}`
    );
  }
});
test('triangle checkerboard flips across every shared edge in all seven triples through three layers', () => {
  const cases = [
    [2, 3, 7],
    [2, 4, 5],
    [2, 3, 8],
    [3, 3, 4],
    [3, 4, 5],
    [4, 4, 4],
    [5, 5, 5],
  ];
  for (const [P, Q, R] of cases) {
    const tiling = H.triangleTiling(P, Q, R, 3),
      edges = new Map();
    let shared = 0;
    const point = (z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9);
    for (const tile of tiling.triangles)
      for (let i = 0; i < 3; i++) {
        const key = [point(tile.points[i]), point(tile.points[(i + 1) % 3])].sort().join('|'),
          old = edges.get(key);
        if (old) {
          shared++;
          assert(old.shaded !== tile.shaded, `(${P},${Q},${R}): same colour across shared edge`);
        } else edges.set(key, tile);
      }
    assert(shared > tiling.triangles.length / 2, `(${P},${Q},${R}): too few shared edges to check`);
  }
});
test('r selects the polygon family in any input order, and r-polygon colouring is conditional', () => {
  for (const [P, Q, R] of [
    [2, 5, 4],
    [2, 7, 3],
    [2, 8, 3],
    [3, 5, 4],
  ]) {
    const got = H.triangleTiling(P, Q, R, 3),
      sides = P === 2 ? R : 2 * R;
    assert(
      got.p === P && got.q === Q && got.r === R,
      `(${P},${Q},${R}): entered triple was not preserved`
    );
    assert(
      got.polygons.every((x) => x.points.length === sides),
      `(${P},${Q},${R}): wrong r-polygon vertex count`
    );
    const orders = P === 2 ? Q : Array.from({ length: sides }, (_, i) => (i % 2 ? Q : P)),
      expected = coronaOracle([got.polygonLayers[0][0].points], orders, 3),
      regular = P === 2,
      expectedTriangleLayers = expected.map((layer) => layer.length * 2 * R);
    assert(
      JSON.stringify(got.triangleLayers.map((layer) => layer.length)) ===
        JSON.stringify(expectedTriangleLayers),
      `(${P},${Q},${R}) triangle layers follow requested R`
    );
    for (let n = 0; n < got.polygonLayers.length; n++)
      for (let j = 0; j < got.polygonLayers[n].length; j++) {
        const poly = got.polygonLayers[n][j],
          fans = got.triangleLayers[n].slice(j * 2 * R, (j + 1) * 2 * R),
          pts = poly.points;
        assert(fans.length === 2 * R, 'one triangle fan per r-polygon');
        for (let k = 0; k < pts.length; k++) {
          const a = pts[k],
            b = pts[(k + 1) % pts.length],
            expectedFans = regular
              ? [
                  [poly.center, a, sideMidpoint(a, b)],
                  [poly.center, sideMidpoint(a, b), b],
                ]
              : [[poly.center, a, b]];
          for (const expectedFan of expectedFans) {
            const tri = fans.shift();
            assert(
              tri &&
                tri.points.length === expectedFan.length &&
                tri.points.every((z, i) => H.abs(H.sub(z, expectedFan[i])) < 1e-9),
              'both-mode triangle lies in its r-polygon'
            );
          }
        }
        assert(fans.length === 0, 'every r-polygon side contributes its triangles');
      }
    assertSameLayers(
      got.polygonLayers.map((layer) => layer.map((x) => x.points)),
      expected,
      `(${P},${Q},${R}) requested-R coronas`
    );
    assertUniqueTiles(got.polygons, `(${P},${Q},${R}) requested-R polygons`);
    assertVertexTouch(got.polygonLayers, `(${P},${Q},${R}) requested-R polygons`);
    const angles = H.polygonAngles(got.polygons[0].points);
    angles.forEach((angle, i) =>
      close(
        angle,
        (2 * Math.PI) / (P === 2 ? Q : i % 2 ? Q : P),
        1e-8,
        `(${P},${Q},${R}) r-polygon angle`
      )
    );
  }
  for (const [P, Q, R, first, second] of [
    [2, 5, 4, 8, 96],
    [2, 7, 3, 6, 90],
    [3, 5, 4, 8, 128],
  ]) {
    const t = H.triangleTiling(P, Q, R, 2);
    assert(t.p === P && t.q === Q && t.r === R, 'returned triple for ' + [P, Q, R]);
    assert(
      t.triangleLayers[0].length === first && t.triangleLayers[1].length === second,
      `(${P},${Q},${R}) expected ${first}/${second}, got ${t.triangleLayers.map((x) => x.length)}`
    );
  }
  assert(
    H.bipartiteTileColours(H.triangleTiling(2, 4, 5, 2).polygons.map((x) => x.points)) !== null,
    'even {5,4} adjacency should be bipartite'
  );
  assert(
    H.bipartiteTileColours(H.triangleTiling(2, 3, 7, 2).polygons.map((x) => x.points)) === null,
    'odd {7,3} adjacency must fall back to outline'
  );
  assert(
    H.bipartiteTileColours(H.triangleTiling(4, 4, 4, 2).polygons.map((x) => x.points)) !== null,
    'even P,Q triangle stars'
  );
  assert(
    H.bipartiteTileColours(H.triangleTiling(3, 4, 5, 2).polygons.map((x) => x.points)) === null,
    'odd P must suppress checkerboard'
  );
});
test('every r-polygon fan has exact triangle angles and 2r triangles at each non-outer r vertex', () => {
  for (const [P, Q, R] of [
    [2, 5, 4],
    [2, 7, 3],
    [2, 8, 3],
    [3, 5, 4],
    [2, 3, 7],
  ]) {
    const t = H.triangleTiling(P, Q, R, 3),
      expected = [Math.PI / P, Math.PI / Q, Math.PI / R].sort((a, b) => a - b),
      incidence = new Map(),
      key = (z) => Math.round(z.x * 1e11) + ',' + Math.round(z.y * 1e11);
    for (let n = 0; n < t.triangleLayers.length; n++)
      for (const tri of t.triangleLayers[n]) {
        const angles = H.polygonAngles(tri.points).sort((a, b) => a - b);
        for (let i = 0; i < 3; i++)
          close(angles[i], expected[i], 1e-9, `(${P},${Q},${R}) layer ${n + 1} triangle angles`);
        for (const k of new Set(tri.points.map(key))) incidence.set(k, (incidence.get(k) || 0) + 1);
      }
    for (let n = 0; n < t.polygonLayers.length - 1; n++)
      for (const poly of t.polygonLayers[n])
        assert(
          incidence.get(key(poly.center)) === 2 * R,
          `(${P},${Q},${R}) non-outer r vertex: expected ${2 * R} triangles, got ${incidence.get(key(poly.center)) || 0}`
        );
  }
});
test('tiling parameters reject non-hyperbolic data and excessive layer counts inline', () => {
  const checks = [
    [() => H.regularTiling(4, 4, 1), />4/],
    [() => H.regularTiling(7, 3, 0), /Layers|positive/],
    [() => H.triangleTiling(3, 3, 3, 1), /1\/p/],
    [() => H.triangleTiling(2, 3, 6, 1), /1\/p/],
    [() => H.triangleTiling(6, 3, 2, 1), /1\/p/],
    [() => H.triangleTiling(2, 3, 7, 0), /Layers|positive/],
    [() => H.triangleTiling(5, 5, 5, 4), /40,000/],
    [() => H.regularTiling(3, 7, 12), /20,000/],
  ];
  for (const [fn, pattern] of checks) {
    let message = '';
    try {
      fn();
    } catch (e) {
      message = e.message;
    }
    assert(pattern.test(message), 'expected ' + pattern + ', got ' + message);
  }
});
// §12.5.
test('ideal triangle area is exactly pi numerically (Gauss–Bonnet)', () =>
  close(
    H.polygonArea([C(1, 0), C(-0.5, Math.sqrt(3) / 2), C(-0.5, -Math.sqrt(3) / 2)]),
    Math.PI,
    1e-10
  ));
test('perpendicular geodesic tangents measure 90 degrees', () => {
  const a = geo([-1, 0], [1, 0]),
    b = geo([0, -1], [0, 1]),
    p = C(),
    t1 = H.tangentAt(a, p, C(1, 0)),
    t2 = H.tangentAt(b, p, C(0, 1));
  close(Math.abs(H.dot(t1, t2)) / (H.abs(t1) * H.abs(t2)), 0, 1e-12);
});
// §12.6. The prompt's |ln CR| identity is mathematically incorrect; see report.
test('common perpendicular: 90° at both feet and cross-ratio distance', () => {
  const g = geo([0.2, 0.2], [0.5, 0.4]),
    h = geo([-0.4, 0.2], [-0.2, 0.7]),
    cp = H.commonPerpendicular(g, h);
  assert(cp.kind === 'ultraparallel');
  for (const [line, p] of [
    [g, cp.feet[0]],
    [h, cp.feet[1]],
  ]) {
    const t = H.tangentAt(line, p, H.add(p, C(0.001, 0))),
      q = H.tangentAt(cp.geodesic, p, H.add(p, C(0, 0.001)));
    close(Math.abs(H.dot(t, q)) / (H.abs(t) * H.abs(q)), 0, 1e-7);
  }
  close(H.dist(cp.feet[0], cp.feet[1]), cp.distance, 1e-9);
  close(cp.distance, H.crossRatioDistance(g, h), 1e-8);
});
test('common perpendicular can be a diameter', () => {
  const g = geo([0, -1], [0, 1]),
    h = geo([0.5, Math.sqrt(0.75)], [0.5, -Math.sqrt(0.75)]),
    cp = H.commonPerpendicular(g, h);
  assert(cp.geodesic.diameter, 'expected diameter');
  close(cp.distance, Math.log(Math.sqrt(3)), 1e-8);
  close(cp.distance, H.crossRatioDistance(g, h), 1e-8);
});
test('intersecting and asymptotic geodesics report zero/no common perpendicular', () => {
  const a = geo([-1, 0], [1, 0]);
  for (const [b, kind] of [
    [geo([0, -1], [0, 1]), 'intersecting'],
    [geo([-1, 0], [0, 1]), 'asymptotic'],
  ]) {
    const cp = H.commonPerpendicular(a, b);
    assert(cp.kind === kind, cp.kind);
    assert(cp.distance === 0);
    assert(cp.geodesic === null);
    assert(/No common perpendicular/i.test(cp.reason));
  }
});
test('point projection is orthogonal to the geodesic', () => {
  const g = geo([-1, 0], [1, 0]),
    p = C(0.35, 0.27),
    d = H.pointToGeodesic(p, g),
    footgeo = H.geodesicFromPoints(p, d.foot),
    t = H.tangentAt(g, d.foot, C(0.1, 0)),
    q = H.tangentAt(footgeo, d.foot, p);
  close(Math.abs(H.dot(t, q)) / (H.abs(t) * H.abs(q)), 0, 1e-8);
  close(d.distance, H.dist(p, d.foot), 1e-10);
});
test('documented upper-half-plane formula matches 20 random ultraparallel distances', () => {
  for (let n = 0; n < 20; n++) {
    const t = 0.173 + n * 0.371,
      a = t + 0.13 + (n % 4) * 0.11,
      b = t + Math.PI - 0.12 - (n % 3) * 0.13;
    const at = (x) => C(Math.cos(x), Math.sin(x)),
      g = H.geodesicFromEndpoints(at(t), at(t + Math.PI)),
      h = H.geodesicFromEndpoints(at(a), at(b)),
      cp = H.commonPerpendicular(g, h);
    assert(cp.kind === 'ultraparallel', 'test pair is not ultraparallel: ' + cp.kind);
    const f = H.canonical(g),
      xs = h.endpoints.map((z) => H.uhp(f.phi(z)).x).sort((x, y) => x - y);
    if (xs[0] < 0) {
      xs[0] = -xs[0];
      xs[1] = -xs[1];
      xs.sort((x, y) => x - y);
    }
    const [u, v] = xs;
    assert(u > 0 && v > u, 'canonical endpoints are not 0<a<b: ' + xs);
    const documented = Math.log((Math.sqrt(v) + Math.sqrt(u)) / (Math.sqrt(v) - Math.sqrt(u)));
    close(documented, cp.distance, 1e-9, 'upper-half-plane log formula');
    close(2 * Math.atanh(Math.sqrt(u / v)), cp.distance, 1e-9, 'artanh form');
  }
});
// §12.7.
test('hypercycle at ln(2): both branches have constant point-to-geodesic distance', () => {
  const g = geo([-1, 0], [1, 0]),
    hc = H.hypercycle(g, Math.log(2)),
    branches = H.sampleHypercycle(hc, 30);
  assert(branches.length === 2);
  for (const b of branches)
    for (const p of b.slice(1, -1)) close(H.pointToGeodesic(p, g).distance, Math.log(2), 1e-8);
});
// §12.8.
test('horocycle is tangent to the boundary at chosen ideal point', () => {
  const xi = C(Math.cos(0.7), Math.sin(0.7)),
    p = C(0.2, 0.3),
    h = H.horocycle(xi, p);
  close(H.abs(h.center) + h.radius, 1, 1e-10);
  close(H.abs(H.sub(xi, h.center)), h.radius, 1e-10);
  close(H.dot(H.unit(h.center), xi), 1, 1e-10);
});
// §12.9 and parser requirements.
test('ln(2) and log(2) share natural value with symbolic output, pretty-prints, evaluates and exports exactly', () => {
  const e = H.parseExpr('ln(2)');
  assert(e.k === 'fn');
  assert(H.pretty(e) === 'log 2');
  close(H.evalExpr(e), Math.log(2), 1e-14);
  close(H.evalExpr(H.parseExpr('log(2)')), Math.log(2), 1e-14);
  assert(H.latex(e).includes('\\log(2)'), H.latex(e));
  const round = JSON.parse(JSON.stringify(e));
  assert(JSON.stringify(round) === JSON.stringify(e));
  assert(H.pretty(round) === 'log 2');
  assert(
    context
      .tikzDocument([{ kind: 'circle', center: C(), radiusTex: H.latex(e), comment: 'log circle' }])
      .includes('\\log(2)')
  );
});
test('rationals use exact BigInt arithmetic and grammar evaluates', () => {
  const e = H.parseExpr('3/4+1/4');
  assert(e.k === 'rat' && e.n === '1' && e.d === '1');
  close(H.evalExpr(H.parseExpr('sqrt(4)+log(8,2)+sinh(0)^2')), 5);
  close(H.evalExpr(H.parseExpr('atanh(1/2)')), Math.atanh(0.5));
  assert(H.pretty(H.parseExpr('e')).trim() === 'e');
});
// §12.11 scene round-trip including exact expressions and dependencies.
test('JSON scene save/load reproduces objects and symbolic quantities exactly', () => {
  const scene = {
    version: 1,
    name: 'round trip',
    nextId: 3,
    objects: [
      {
        id: 'o1',
        type: 'point',
        label: '$A_1$',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
        parents: [],
        x: H.parseExpr('1/4'),
        y: H.parseExpr('sqrt(1/16)'),
      },
      {
        id: 'o2',
        type: 'circle',
        label: 'c',
        visible: true,
        layer: 'Layer 1',
        style: 'accent',
        parents: ['o1'],
        mode: 'radius',
        radius: H.parseExpr('ln(2)'),
      },
    ],
    layers: [{ name: 'Layer 1', visible: true, locked: false }],
    styles: { main: { color: '#000', width: 1, dash: '' } },
    view: { model: 'disk', cx: 0, cy: 0, scale: 300 },
  };
  const loaded = JSON.parse(JSON.stringify(scene));
  assert(JSON.stringify(loaded) === JSON.stringify(scene));
  assert(H.pretty(loaded.objects[1].radius) === 'log 2');
});
// §12.10: every semantic macro appears and the same document is compiled below.
let tex = '';
test('TikZ export contains preamble and all semantic object macros', () => {
  const g = geo([-0.8, -0.2], [0.4, 0.8]),
    hc = H.hypercycle(g, Math.log(2)),
    hor = H.horocycle(C(1, 0), C(0.2, 0.2)),
    items = [
      { kind: 'point', point: C(), comment: 'origin' },
      { kind: 'geodesic', geo: g, comment: 'geodesic' },
      {
        kind: 'circle',
        center: C(0.1, 0.1),
        radiusTex: '\\log(2)',
        radiusPGF: 'log(2)',
        measureTex: 'radius = \\log(2)',
        comment: 'circle',
      },
      { kind: 'polygon', points: [C(), C(0.3, 0), C(0.1, 0.3)], comment: 'polygon' },
      { kind: 'hypercycle', circles: hc.branches, comment: 'hypercycle' },
      { kind: 'horocycle', xi: hor.xi, point: C(0.2, 0.2), comment: 'horocycle' },
      { kind: 'path', points: [C(), C(0.1, 0.1), C(0.2, 0.2)], comment: 'arc' },
      { kind: 'label', point: C(), text: '$A_1$', comment: 'label' },
    ];
  tex = context.tikzDocument(items);
  for (const macro of [
    'hypPoint',
    'hypCircle',
    'hypPolygon',
    'hypHypercycle',
    'hypHorocycle',
    'hypArc',
    'hypLabel',
  ])
    assert(tex.includes('\\newcommand{\\' + macro + '}'), macro);
  assert(
    tex.includes('\\newcommand{\\hypGeodesic}') || tex.includes('\\newcommand{\\hypGeodesicIdeal}'),
    'geodesic macro'
  );
  for (const p of tex.matchAll(/-?\d+\.\d+/g)) assert(p[0].split('.')[1].length <= 4, p[0]);
  fs.mkdirSync(path.join(root, '.scratch'), { recursive: true });
  fs.writeFileSync(path.join(root, '.scratch', 'hyperfig-export.tex'), tex);
});
test('Round 106 named coordinates are shared and emitted with semantic macros', () => {
  const ref = (id, label, x, y) => ({ id, label, point: C(x, y) }),
    a = ref('o1', 'A', 0.1, 0.1),
    b = ref('o2', '$P_2$', 0.3, 0.2),
    geo = geoSegmentForRound106(a.point, b.point),
    definition = { kind: 'geodesic', points: [a, b], extend: true },
    items = [
      {
        id: a.id,
        kind: 'point',
        point: a.point,
        definition: { kind: 'point', points: [a], atPoint: true },
        styleName: 'main',
      },
      {
        id: b.id,
        kind: 'point',
        point: b.point,
        definition: { kind: 'point', points: [b], atPoint: true },
        styleName: 'main',
      },
      { id: 'o3', kind: 'geodesic', geo, definition, styleName: 'main' },
      {
        id: 'o4',
        kind: 'circle',
        center: a.point,
        radiusPGF: '0.56770551',
        radiusTex: '0.56770551',
      },
      {
        id: 'o5',
        kind: 'segment',
        geo,
        definition: { ...definition, kind: 'segment' },
        styleName: 'main',
      },
      { id: 'o6', kind: 'ray', geo, definition: { ...definition, kind: 'ray' }, styleName: 'main' },
      {
        id: 'o1-label',
        kind: 'label',
        point: a.point,
        text: '$A$',
        ...context.tikzLabelPlacement({ angle: 0, dist: 8 }),
      },
    ],
    tex = context.tikzDocument(items);
  function geoSegmentForRound106(a, b) {
    return H.geodesicFromPoints(a, b);
  }
  for (const line of [
    '\\coordinate (A) at (0.1,0.1);',
    '\\coordinate (P2) at (0.3,0.2);',
    '\\hypPoint[main]{A}',
    '\\hypPoint[main]{P2}',
    '\\hypGeodesic[main]{A}{P2}',
    '\\hypSegment[main]{A}{P2}',
    '\\hypRay[main]{A}{P2}',
    '\\hypCircle{A}{0.5677}',
  ])
    assert(tex.includes(line), line + '\n' + tex);
  assert(tex.split('\\coordinate (A)').length === 2, 'a shared centre is declared once');
  assert(
    tex.includes('\\hypLabelDAt{A}{') && tex.includes('{0}{1.5pt}'),
    'the point label is named and uses paper units'
  );
  assert(!/%\s+\/>/.test(tex) && !tex.includes('/ o1 /'), 'no empty label slots in comments');
  const unused = context.tikzDocument([
    { kind: 'circle', center: C(), radiusTex: '0.5', radiusPGF: '0.5' },
  ]);
  assert(!unused.includes('\\hypGeodesic['), 'unused geodesic macro is omitted');
  assert(!unused.includes('hypHypercycleStyle'), 'unused style key is omitted');
  assert(
    !unused.includes('amsmath') && !unused.includes('amssymb'),
    'plain geometry needs no AMS packages'
  );
  assert((unused.match(/HyperFig semantic Poincare-disk macros/g) || []).length === 1);
  const ams = context.tikzDocument([
    {
      kind: 'text',
      point: C(),
      text: 'values $\\mathbb{R}$ and $\\operatorname{d}(A,B)$',
      math: true,
      textAlign: 'left',
      fs: 'normal',
    },
  ]);
  assert(
    ams.includes('\\usepackage{amsmath}') && ams.includes('\\usepackage{amssymb}'),
    'label packages are detected'
  );
});

test('Round 106 readable paths stay within four decimals and one operation per line', () => {
  const tile = {
      id: 'o12-triangle-0',
      kind: 'tilePolygon',
      comment: 'tile 3 of {7,3} tessellation (o12)',
      filled: true,
      fillColor: 'black',
      fillOpacity: 0.16,
      sides: [
        { a: C(0.266077, 0), b: C(0, 0), radius: 1.746114, start: -Math.PI, delta: -Math.PI / 42 },
        { kind: 'tileLine', a: C(0, 0), b: C(0.266077, 0) },
      ],
    },
    tex = context.tikzDocument([tile]),
    lines = tex.split('\n');
  for (const number of tex.matchAll(/-?\d+\.\d+/g))
    assert(number[0].split('.')[1].length <= 4 && !/\.\d*0$/.test(number[0]), number[0]);
  for (const line of lines) assert(line.length <= 100, line.length + ': ' + line);
  const fill = lines.findIndex((l) => l.trim().startsWith('\\fill['));
  assert(/^ {4}\\fill\[black,fill opacity=0.16\] \(0.2661,0\)$/.test(lines[fill]), lines[fill]);
  assert(/^ {6}arc\[/.test(lines[fill + 1]), lines[fill + 1]);
  assert(/^ {6}-- \(0\.2661,0\)$/.test(lines[fill + 2]), lines[fill + 2]);
  assert(/^ {6}-- cycle;$/.test(lines[fill + 3]), lines[fill + 3]);
  assert(tex.includes('% tile 3 of {7,3} tessellation (o12)'), 'the owner comment stays intact');
  const presets = ['paper', 'lecture', 'plain', 'colour'];
  for (const preset of presets) {
    const doc = PREAMBLE(preset);
    for (const line of doc.split('\n')) assert(line.length <= 100, preset + ': ' + line);
  }
});

test('Round 106 resolved clipped curves close their scope', () => {
  const a = { id: 'a', label: 'A', point: C(-0.4, 0.2) },
    b = { id: 'b', label: 'B', point: C(0.35, -0.25) },
    tex = context.tikzDocument([
      {
        id: 'clipped',
        kind: 'ray',
        geo: geo([-0.4, 0.2], [0.35, -0.25]),
        definition: { kind: 'ray', points: [a, b], extend: true },
        clipPoints: [C(-0.7, -0.7), C(0.7, -0.7), C(0, 0.8)],
        styleName: 'main',
      },
    ]);
  assert(
    (tex.match(/\\begin\{scope\}/g) || []).length === (tex.match(/\\end\{scope\}/g) || []).length,
    'a resolved path must not skip its clipping scope close'
  );
  assert(tex.lastIndexOf('arc[radius=') < tex.lastIndexOf('\\end{scope}'));
});

// Round 2: labels (naming sequence, offsets, loaded labels preserved).
test('default point naming is A..Z, then A_1.. and skips names already in use', () => {
  const seq = context.pointLabelNameSequence(29, []);
  if (seq.join(',') !== 'A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,A_1,B_1,C_1')
    throw Error('sequence: ' + seq.join(','));
  const skipped = context.pointLabelNameSequence(4, ['A', 'B_1', 'D']);
  if (skipped.join(',') !== 'B,C,E,F') throw Error('skip rule: ' + skipped.join(','));
  if (context.pointLabelNameSequence(1, ['$A$', '$A_{1}$', '$B$'])[0] !== 'C')
    throw Error('subscripted/dollar labels not recognised as in use');
});
test('labels have an offset direction and anchor in TikZ (no bare overlapping node)', () => {
  const p = context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }, 'disk'); // up-right
  // Offsets are screen pixels; TikZ takes a physical length (1 px at 100% zoom = 0.75 pt, less the anchor radius).
  if (p.anchor !== 'south west' || p.direction !== '45' || p.shift !== '6pt')
    throw Error('placement ' + JSON.stringify(p));
  const up = context.tikzLabelPlacement({ angle: -Math.PI / 2, dist: 10 }, 'disk'); // above
  if (up.anchor !== 'south')
    throw Error('label above a point should anchor south: ' + JSON.stringify(up));
  const custom = context.tikzLabelPlacement({ angle: Math.PI / 6, dist: 9 }, 'disk'); // screen down-right -> label above-right
  if (custom.anchor !== 'north west' || custom.direction !== '-30' || custom.shift !== '2.25pt')
    throw Error('stored direction: ' + JSON.stringify(custom));
  if (!/pt$/.test(p.shift) || /,/.test(p.shift))
    throw Error('label shift must be a single TikZ length: ' + p.shift);
  const doc = context.tikzDocument([
    { id: 'o1', kind: 'point', point: C(0, 0) },
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A_1$',
      ...context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }, 'disk'),
    },
  ]);
  if (!doc.includes('\\hypLabelDAt{p1}{south west}{$A_1$}{45}{6pt}'))
    throw Error('offset label macro missing:' + doc.slice(doc.indexOf('o1-label')).slice(0, 250));
  if (doc.includes(' at (0,0) {$A_1$}')) throw Error('label emitted without offset');
  if (!doc.includes('\\hypLabelDAt') || !doc.includes('anchor=#3'))
    throw Error('label macro lacks an anchor key');
  const plain = context.tikzDocument([
    { id: 'o1-label', kind: 'label', point: C(0, 0), text: '$A_1$', anchor: 'west' },
  ]);
  if (!plain.includes('\\hypLabelAAt{p1}{west}{$A_1$}'))
    throw Error('anchored label macro missing');
});
test('subscript label A_1 survives JSON with its offset and exports as $A_1$', () => {
  const o = {
    id: 'o1',
    type: 'point',
    label: 'A_1',
    labelOffset: { angle: -Math.PI / 4, dist: 14 },
  };
  const back = JSON.parse(JSON.stringify(o));
  assert(
    back.label === 'A_1' &&
      back.labelOffset.angle === o.labelOffset.angle &&
      back.labelOffset.dist === 14
  );
  const doc = context.tikzDocument([
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A_1$',
      ...context.tikzLabelPlacement(o.labelOffset),
    },
  ]);
  if (!doc.includes('{$A_1$}')) throw Error('label text not exported as a formula');
});
test('non-point objects carry an empty default label and no label in TikZ', () => {
  const ui = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const src = ui.slice(ui.indexOf('function newObject('), ui.indexOf('function addObject('));
  const m = /label\s*=\s*type\s*===\s*'point'\s*\?([\s\S]+?):\s*(''|"[^"]*")/.exec(src);
  assert(m, 'newObject label rule not found');
  assert(m[2] === "''", 'non-point default label is ' + m[2]);
  assert(m[1].includes('pointLabelNameSequence'), 'point default must use the naming sequence');
  const ctx = {
    state: { nextId: 1, activeLayer: 'L', objects: [] },
    pointLabelNameSequence: () => ['A'],
    isPlaceholderLabel: () => false,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\nglobalThis.make=function(t){return newObject(t)};', ctx);
  for (const type of [
    'geodesic',
    'circle',
    'hypercycle',
    'horocycle',
    'polygon',
    'measure',
    'arc',
    'commonPerp',
    'tessellation',
    'fundamental',
    'image',
  ]) {
    const o = ctx.make(type);
    if (o.label !== '') throw Error(type + ' got label ' + JSON.stringify(o.label));
  }
  if (ctx.make('point').label !== 'A') throw Error('point label');
  const doc = context.tikzDocument([
    { id: 'g1', kind: 'geodesic', geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0)) },
    { id: 'c1', kind: 'circle', center: C(0.1, 0.1), radiusTex: '1', radiusPGF: '1' },
    { id: 'o1', kind: 'point', point: C(0, 0) },
    {
      id: 'o1-label',
      kind: 'label',
      point: C(0, 0),
      text: '$A$',
      ...context.tikzLabelPlacement({ angle: -Math.PI / 4, dist: 14 }),
    },
  ]);
  const body = doc
    .slice(doc.indexOf('begin{tikzpicture}'))
    .split('\n')
    .filter((l) => /^\s*\\hypLabel/.test(l));
  if (body.length !== 1 || !body[0].includes('{$A$}'))
    throw Error('TikZ label calls: ' + JSON.stringify(body));
});
// Round 3: mouse quantities are decimals; typed formulas stay exact.
test('numeric nodes evaluate, print and export as decimals; typed rationals stay exact', () => {
  const n = H.Num(0.5677055116034047);
  assert(H.isNumericExpr(n) && n.k === 'num', 'numeric node kind');
  close(H.evalExpr(n), 0.5677055116034047, 1e-16);
  assert(H.pretty(n) === '0.5677055116034047', 'pretty ' + H.pretty(n));
  assert(/^0\.567705512$/.test(H.latex(n)), 'latex ' + H.latex(n));
  assert(context.pgfExpression(n) === '0.5677055116034047', 'pgf ' + context.pgfExpression(n));
  const back = JSON.parse(JSON.stringify(n));
  assert(back.k === 'num' && back.v === n.v, 'JSON round trip');
  const q = H.parseExpr('3/4');
  assert(q.k === 'rat' && q.n === '3' && q.d === '4', 'typed 3/4 must stay a rational');
  assert(H.latex(q) === '\\frac{3}{4}', 'typed latex ' + H.latex(q));
  assert(H.pretty(H.parseExpr('ln(2)')) === 'log 2', 'typed symbolic value changed');
  const doc = context.tikzDocument([
    { kind: 'circle', center: C(), radiusTex: H.latex(n), radiusPGF: context.pgfExpression(n) },
    {
      kind: 'circle',
      center: C(0.1, 0),
      radiusTex: H.latex(q),
      radiusPGF: context.pgfExpression(q),
    },
  ]);
  if (!doc.includes('{0.5677}')) throw Error('decimal circle missing');
  if (!doc.includes('{(3/4)}')) throw Error('exact circle missing');
  if (/\\d{12,}\/\\d{12,}/.test(doc)) throw Error('huge rational leaked into TikZ');
});
test('the tool hint has a single home in the options strip', () => {
  if (/id="hint"/.test(html)) throw Error('floating hint element still present');
  if (/\$\('hint'\)/.test(html)) throw Error('floating hint still updated');
  if (!/toolInstruction\(nextToolInstruction\(\)\)/.test(html))
    throw Error('shared top-line tool hint not wired');
  if (!/id="toolInstruction"/.test(html)) throw Error('shared tool prompt is missing');
});
// Round 17: thin context strip for tool options, Selection as a tab; right panel tabs full-height.
test('tool options sit in a context strip; Selection is the first tab; panel ids stay stable', () => {
  const ids = [
    'quantity',
    'circleMode',
    'measureMode',
    'inspector',
    'layers',
    'styles',
    'objectList',
    'snapToggle',
    'gridSelect',
    'gridStep',
    'angleSnap',
    'decimals',
    'styleSelect',
    'styleColor',
    'styleWidth',
    'styleDash',
    'addLayer',
  ];
  for (const id of ids) if (!html.includes(id)) throw Error('missing control #' + id);
  if (!/id="toolStrip"/.test(html)) throw Error('the thin context strip is missing');
  const strip = html.indexOf('id="toolStrip"'),
    canvas = html.indexOf('id="canvasWrap"');
  if (strip < 0 || strip > canvas) throw Error('the tool options strip must sit above the canvas');
  for (const t of ['selection', 'layers', 'styles', 'isometries', 'objects', 'settings'])
    if (!html.includes(`id="tab-${t}"`)) throw Error('missing tab ' + t);
  const first = /data-tab="([a-z]+)"/.exec(html.slice(html.indexOf('class="tabstrip"')));
  if (first[1] !== 'selection') throw Error('Selection must be the first tab');
  if (!/id="panel-selection"[\s\S]*id="inspector"/.test(html))
    throw Error('the inspector must be inside the Selection tab');
  if (!/role="tablist"/.test(html)) throw Error('tab strip lacks role=tablist');
  if (!/function showTab\(/.test(html) || !/ArrowRight/.test(html))
    throw Error('keyboard tab navigation missing');
  if (!/function updateToolOptions\(/.test(html))
    throw Error('the strip does not follow the active tool');
});
// Round 5: menus + switches in the top bar.
test('top bar has File/Edit/Export menus, model switch, icon actions and a scene bar', () => {
  for (const id of [
    'menuBtn-file',
    'menuBtn-edit',
    'menuBtn-export',
    'menuList-file',
    'menuList-edit',
    'menuList-export',
    'newBtn',
    'openBtn',
    'saveBtn',
    'copyBtn',
    'cutBtn',
    'pasteBtn',
    'duplicateBtn',
    'groupBtn',
    'ungroupBtn',
    'tikzBtn',
    'svgBtn',
    'pdfBtn',
    'modelDisk',
    'modelHalf',
    'undoBtn',
    'redoBtn',
    'fitBtn',
    'themeBtn',
    'sceneName',
    'dirtyDot',
  ])
    if (!html.includes(id)) throw Error('missing control #' + id);
  if (
    !/aria-haspopup="menu"/.test(html) ||
    !/role="menu"/.test(html) ||
    !/role="menuitem"/.test(html)
  )
    throw Error('menu ARIA missing');
  for (const k of ['Alt+N', 'Ctrl+O', 'Ctrl+S', 'Ctrl+P'])
    if (!html.includes('>' + k + '<')) throw Error('shortcut not shown: ' + k);
  if (!/aria-pressed="true"[^>]*title="Poincaré disk/.test(html))
    throw Error('model switch initial state');
  if (!/function sceneFileName\(/.test(html) || !/dirtyDot/.test(html))
    throw Error('scene name/dirty marker wiring');
  if (!html.includes('Zoom to fit') || !html.includes('Ctrl+0'))
    throw Error('View zoom tooltip and Ctrl+0 are missing');
  const ui = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const snapshotStart = ui.indexOf('function snapshot()');
  const snap = ui.slice(snapshotStart, ui.indexOf('function finishNudgeBurst', snapshotStart));
  if (snapshotStart < 0 || !/dirty\s*:/.test(snap))
    throw Error('undo snapshot must discard the dirty flag');
});
// Round 22: unique tool keys never collide with global navigation keys.
test('tool shortcuts are unique and reserved global keys stay global', () => {
  const tools = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};this.TOOLS=TOOLS;`
  );
  const keyed = tools.filter((t) => t[2]),
    keys = keyed.map((t) => t[2].toLowerCase());
  assert(new Set(keys).size === keys.length, 'two TOOLS entries share a key');
  for (const key of keys)
    assert(
      !['m', '?', 'delete', 'enter', 'escape'].includes(key),
      'tool key is globally reserved: ' + key
    );
  const byId = Object.fromEntries(tools.map((t) => [t[0], t]));
  assert(
    byId.measure[2] === 'R' && byId.text[2] === 'T' && !byId.tiling[2],
    'R=Measure, T=Text, tilings unassigned'
  );
  assert(
    /\btext:\s*'Click anywhere to place text; \$\.\.\.\$ for formulas; Enter to finish\.'/.test(
      html
    ),
    'real Text status hint'
  );
});
// Round 45: distinct, documented tool glyphs and their short tooltip descriptions.
test('no two tool icons have identical SVG markup, and every tool has a tooltip phrase', () => {
  const meta = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};const ICONS=${extract('const ICONS = ', 'const TOOL_GROUPS = ')};const HINTS=${extract('const HINTS = ', 'function clonePreset')};this.meta={TOOLS,ICONS,HINTS};`
  );
  const seen = new Map();
  for (const [id, title] of meta.TOOLS) {
    const markup = meta.ICONS[id];
    assert(typeof markup === 'string' && markup.trim().length > 0, `missing icon for ${id}`);
    if (id !== 'tiling')
      assert(!seen.has(markup), `${id} and ${seen.get(markup)} have identical SVG markup`);
    seen.set(markup, id);
    assert(
      typeof meta.HINTS[id] === 'string' && meta.HINTS[id].trim().length > 0,
      `missing tooltip phrase for ${title}`
    );
  }
  const byId = Object.fromEntries(meta.TOOLS.map((t) => [t[0], t[2]]));
  assert(
    byId.bisector === 'B' &&
      byId.perpendicular === 'E' &&
      byId.reflect === 'F' &&
      byId.translate === 'S',
    'new mnemonic shortcuts'
  );
});
test('generated hyperbolic icons reproduce the committed SVG and documentation sheet', () => {
  const run = spawnSync(process.execPath, ['scripts/generate-icons.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(run.status === 0, run.stderr || run.stdout);
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    meta = vm.runInNewContext(
      `const TOOLS=${extract('const TOOLS = ', 'const ICONS = ')};const ICONS=${extract('const ICONS = ', 'const TOOL_GROUPS = ')};this.meta={TOOLS,ICONS};`
    );
  const sheet = docs.split('id="tools-icons"')[1].split('</section>')[0],
    cards = [...sheet.matchAll(/<div class="icon-card">([\s\S]*?)<\/div>/g)];
  assert(cards.length === meta.TOOLS.length, 'every tool has a large icon-sheet entry');
  for (const [index, [id, title]] of meta.TOOLS.entries()) {
    const source = meta.ICONS[id],
      bodies = [
        ...cards[index][1].matchAll(
          /<svg class="tool-icon(?: large-icon)?"[^>]*>([\s\S]*?)<\/svg>/g
        ),
      ].map((m) => m[1]);
    assert(typeof source === 'string' && source.trim(), `icon-sheet source is nonempty for ${id}`);
    assert(
      bodies.length === 2 && bodies.every((body) => body === source),
      `${title} icon-sheet markup differs from ICONS.${id}`
    );
  }
  assert(
    docs.includes('id="tools-icons"') && docs.includes('scripts/generate-icons.mjs'),
    'icon sheet and its generator are documented'
  );
});
// Round 6: Klein (projective) view.
test('Klein maps round-trip and put ideal points on the circle', () => {
  let worst = 0;
  for (let i = 0; i < 500; i++) {
    const r = 0.998 * Math.sqrt(i / 500),
      a = 2.399 * i;
    const z = C(r * Math.cos(a), r * Math.sin(a)),
      b = H.fromKlein(H.klein(z));
    worst = Math.max(worst, Math.abs(b.x - z.x), Math.abs(b.y - z.y));
  }
  close(worst, 0, 1e-12);
  close(H.abs(H.klein(C(Math.cos(0.7), Math.sin(0.7)))), 1, 1e-12);
});
test('a geodesic is a straight line in Klein: sampled images are collinear', () => {
  const g = geo([0.2, 0.2], [0.5, 0.4]),
    pts = H.sampleGeodesic(g, 80).map((z) => H.klein(z)),
    a = pts[0],
    b = pts[pts.length - 1];
  let worst = 0;
  for (const q of pts)
    worst = Math.max(
      worst,
      Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) /
        Math.hypot(b.x - a.x, b.y - a.y)
    );
  close(worst, 0, 1e-10);
  // Endpoints in Klein are the ideal endpoints: the same chord.
  const K = g.endpoints.map((z) => H.klein(z));
  close(K[0].x, a.x, 1e-12);
  close(K[1].y, b.y, 1e-12);
});
test('hyperbolic geometry is the same in every model (disk vs Klein)', () => {
  const a = C(-0.4, 0.1),
    b = C(0.5, 0.3),
    c = C(0.1, -0.45),
    g = H.geodesicFromPoints(a, b);
  const dist = H.dist(a, b),
    area = H.polygonArea([a, b, c]),
    p2g = H.pointToGeodesic(c, g).distance,
    dgg = H.commonPerpendicular(g, H.geodesicFromPoints(C(-0.6, -0.1), C(-0.3, 0.6))).distance;
  // Same quantities recomputed after mapping to Klein and back with the inverse map.
  const back = (z) => H.fromKlein(H.klein(z));
  close(H.dist(back(a), back(b)), dist, 1e-10);
  close(H.polygonArea([a, b, c].map(back)), area, 1e-9);
  close(H.pointToGeodesic(back(c), H.geodesicFromPoints(back(a), back(b))).distance, p2g, 1e-9);
  close(
    H.commonPerpendicular(
      H.geodesicFromPoints(back(a), back(b)),
      H.geodesicFromPoints(back(C(-0.6, -0.1)), back(C(-0.3, 0.6)))
    ).distance,
    dgg,
    1e-8
  );
});
test('Klein TikZ export uses a straight draw and a % Klein model comment', () => {
  const doc = context.tikzDocument(
    [
      {
        id: 'g',
        kind: 'geodesic',
        geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
        comment: 'g',
      },
    ],
    'klein'
  );
  if (!doc.includes('% Klein model')) throw Error('no Klein comment');
  if (!/^\s*-- \(-?\d+(?:\.\d{1,4})?,-?\d+(?:\.\d{1,4})?\);$/m.test(doc))
    throw Error('geodesic is not a straight draw');
  if (doc.includes('\\hypGeodesic[]')) throw Error('arc macro used in Klein');
});
// Shared by the pure checks below and the browser runs, so the TikZ files they write compile too.
context.tikzDocument = vm.runInContext('tikzDocument', context);
const latexCheck = spawnSync('sh', ['-c', 'command -v pdflatex'], { encoding: 'utf8' });
// Compiles one exported document and checks it really built: exit 0, no "!" errors in the log, and a page
// the size of the picture (not an overfull page from a unit mistake).
function compileTikZ(name, tex, allowLabelsOutside = false) {
  const dir = path.join(root, '.scratch');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name + '.tex'), tex);
  const pdf = path.join(dir, name + '.pdf'),
    log = path.join(dir, name + '.log');
  for (const f of [pdf, log]) if (fs.existsSync(f)) fs.unlinkSync(f);
  const out = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert(fs.existsSync(log), 'no log written: ' + (out.stdout || '') + (out.stderr || ''));
  const text = fs.readFileSync(log, 'utf8'),
    errors = text.split('\n').filter((l) => l.trim().startsWith('!'));
  if (out.status !== 0 || errors.length)
    throw Error(`${name}: pdflatex exit ${out.status}\n${errors.slice(0, 4).join('\n')}`);
  assert(fs.statSync(pdf).size > 1000, `${name}: PDF too small`);
  const info = spawnSync('pdfinfo', [pdf], { encoding: 'utf8' });
  const m = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info.stdout || '');
  assert(m, `${name}: no page size in pdfinfo`);
  const [w, h] = [Number(m[1]), Number(m[2])];
  if (!allowLabelsOutside)
    assert(
      w < 220 && h < 220,
      `${name}: page ${w}x${h} pt is larger than the 6 cm disk plus border`
    );
  return { w, h };
}
// Round 24: paper-oriented TikZ sources: both outputs, both macro modes, both sizes.
test('all eight TikZ export configurations compile, with hyperfig.sty in a two-figure article', () => {
  const sample = [
    {
      kind: 'geodesic',
      geo: geo([-0.6, -0.2], [0.5, 0.4]),
      comment: 'red line',
      styleName: 'main',
      override: { color: '#c0102a' },
    },
    { kind: 'label', point: C(0.1, 0.1), text: '$\\alpha$', anchor: 'west', comment: 'alpha' },
    {
      kind: 'text',
      point: C(-0.8, 0.6),
      text: 'paper note',
      math: false,
      align: 'left',
      fs: 'normal',
      comment: 'text',
    },
  ];
  for (const output of ['standalone', 'picture'])
    for (const macros of ['inline', 'sty'])
      for (const size of ['natural', 'width']) {
        const result = context.tikzExportSources(sample, 'disk', 'paper', {
            output,
            macros,
            size,
            width: '8cm',
          }),
          key = `${output}-${macros}-${size}`;
        assert(result.tex.length > 500, 'empty TikZ ' + key);
        assert(result.tex.includes('% HyperFig'), 'exports use HyperFig comments: ' + key);
        assert(
          !/HyperDraw|hyperdraw/i.test(result.tex + (result.sty || '')),
          'old application name in export: ' + key
        );
        if (result.sty) fs.writeFileSync(path.join(root, '.scratch', 'hyperfig.sty'), result.sty);
        if (output === 'standalone') {
          if (latexCheck.status === 0) {
            const info = compileTikZ('hyperfig-' + key, result.tex, size === 'width');
            if (size === 'width')
              close(info.w, (8 * 72) / 2.54, ((8 * 72) / 2.54) * 0.006, '8cm target');
          }
        } else {
          assert(
            !result.tex.includes('\\documentclass') && !result.tex.includes('\\begin{document}'),
            'picture-only has a document wrapper'
          );
          if (latexCheck.status === 0) {
            const base = `hyperfig-paper-${key}`,
              figure = `${base}-figure`;
            fs.writeFileSync(path.join(root, '.scratch', figure + '.tex'), result.tex);
            const paper =
              '\\documentclass{article}\\usepackage{tikz,amsmath}' +
              (macros === 'sty' ? '\\usepackage{hyperfig}' : '') +
              '\\begin{document}\\input{' +
              figure +
              '.tex}\\input{' +
              figure +
              '.tex}\\end{document}';
            compileTikZ(base, paper, true);
          }
        }
        if (macros === 'sty') {
          assert(
            result.sty.includes('\\ProvidesPackage{hyperfig}') &&
              result.sty.includes('\\RequirePackage{tikz}'),
            'proper package'
          );
          assert(
            !result.sty.includes('192,16,42') && result.tex.includes('192,16,42'),
            'object colour stays in picture'
          );
        }
      }
});

test('width mode computes a TikZ scale and keeps label glyphs at natural size', () => {
  const items = [
    { kind: 'point', point: C(), comment: 'origin' },
    { kind: 'label', point: C(0.1, 0.1), text: '$A$', anchor: 'west', comment: 'label A' },
    { kind: 'geodesic', geo: geo([-0.6, -0.2], [0.5, 0.4]), comment: 'line', styleName: 'main' },
  ];
  const natural = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'natural',
  }).tex;
  const wide = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'width',
    width: '8cm',
  }).tex;
  assert(
    !wide.includes('\\resizebox') && wide.includes('scale=\\hypWidthScale'),
    'width mode must use a computed TikZ scale, not resizebox'
  );
  if (latexCheck.status !== 0) return;
  const a = compileTikZ('hyperfig-width-natural', natural, true),
    b = compileTikZ('hyperfig-width-computed', wide, true);
  assert(Math.abs(b.w - (8 * 72) / 2.54) / b.w < 0.01, `8cm target: got ${b.w}pt`);
  const words = (name) => {
    const xml = spawnSync('pdftotext', ['-bbox', path.join(root, '.scratch', name + '.pdf'), '-'], {
      encoding: 'utf8',
    }).stdout;
    return Object.fromEntries(
      [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => [m[5], { w: Number(m[3]) - Number(m[1]), h: Number(m[4]) - Number(m[2]) }])
    );
  };
  const left = words('hyperfig-width-natural'),
    right = words('hyperfig-width-computed');
  assert(left.A && right.A, 'label glyph A is missing from PDF text');
  close(right.A.w, left.A.w, 0.02, 'label glyph width');
  close(right.A.h, left.A.h, 0.02, 'label glyph height');
});

// Round 10: a named style a \node takes must colour its text, never draw a frame around it.
const TIKZSET_RE = /\\tikzset\{([^/}]+)\/\.style=\{([^}]*)\}\}/g;
function nodeStyleText(tex, key) {
  for (const m of tex.matchAll(TIKZSET_RE)) if (m[1] === key) return m[2];
  return null;
}
function assertNoNodeFrames(tex) {
  const problems = [];
  for (const m of tex.matchAll(TIKZSET_RE)) {
    const key = m[1],
      body = m[2];
    if ((key === 'label' || /^hypLabel/.test(key)) && /(^|,)\s*draw\s*=/.test(body))
      problems.push(key + ': ' + m[0]);
  }
  for (const line of tex.split('\n')) {
    if (/^\\hypLabel[A-D]?\[/.test(line)) {
      const opts = line.slice(line.indexOf('[') + 1, line.indexOf(']'));
      if (/(^|,)\s*draw\s*=/.test(opts)) problems.push(line);
    }
  }
  if (problems.length) throw Error('a label style draws a frame: ' + problems.join(' | '));
}
test('point dot diameter is constant between natural mode and computed-scale 8cm mode', () => {
  const items = [{ kind: 'point', point: C(), comment: 'dot' }];
  const natural = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'natural',
  }).tex;
  const wide = context.tikzExportSources(items, 'disk', 'paper', {
    output: 'standalone',
    macros: 'inline',
    size: 'width',
    width: '8cm',
  }).tex;
  if (latexCheck.status !== 0) return;
  compileTikZ('hyperfig-point-natural', natural, true);
  compileTikZ('hyperfig-point-width', wide, true);
  const diameter = (name) => {
    const pdf = path.join(root, '.scratch', name + '.pdf'),
      svgPath = path.join(root, '.scratch', name + '.svg'),
      result = spawnSync('pdftocairo', ['-svg', pdf, svgPath], { encoding: 'utf8' });
    assert(result.status === 0, result.stderr);
    const svg = fs.readFileSync(svgPath, 'utf8'),
      paths = [...svg.matchAll(/<path fill-rule="nonzero"[^>]*\sd="([^"]+)"/g)];
    assert(paths.length === 1, `${name}: expected one point path, found ${paths.length}`);
    const numbers = [...paths[0][1].matchAll(/-?\d*\.?\d+/g)].map((m) => Number(m[0]));
    return Math.max(...numbers) - Math.min(...numbers);
  };
  const a = diameter('hyperfig-point-natural'),
    b = diameter('hyperfig-point-width'),
    expected = (2 * 0.018 * 3 * 72) / 2.54;
  close(a, expected, 0.05, 'natural dot diameter');
  close(b, a, a * 0.03, 'width-mode dot diameter');
});
if (latexCheck.status === 0)
  test('exported TikZ compiles with pdflatex', () => {
    const r = compileTikZ(
      'hyperfig-export',
      context.tikzDocument(
        [
          {
            id: 'g',
            kind: 'geodesic',
            geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
            comment: 'g',
            styleName: 'main',
          },
        ],
        'disk',
        'paper'
      )
    );
  });
else console.log('ok - pdflatex unavailable; TikZ compilation skipped');

// ---- Round 15: measurements, the panel and annotations ----
const M = (key) => vm.runInContext(key, context); // the measurement block's pure functions
const eq = (a, b) => {
  if (a !== b) throw Error(`expected ${b}, got ${a}`);
};
test('measurements: names and exact values as the panel and the annotation show them', () => {
  const nm = (k, l) => vm.runInContext('measurementName', context)(k, l);
  eq(nm('distance', ['A', 'B']), 'd(A,B)');
  eq(nm('length', ['g1']), 's(g1)');
  eq(nm('angle', ['g1', 'g2']), '∠(g1,g2)');
  eq(nm('area', ['P']), 'area(P)');
  eq(nm('pointGeo', ['P', 'g']), 'd(P,g)');
  eq(nm('angle', ['g1', 'A', 'g2']), '∠(A;g1,g2)'); // the vertex is the middle parent
  const exact = (k) => vm.runInContext(k, context);
  eq(exact('exactPi')(Math.PI / 3), 'π/3');
  eq(exact('exactPi')(Math.PI), 'π');
  eq(exact('exactPi')(Math.PI / 2), 'π/2');
  eq(exact('exactPi')((2 * Math.PI) / 3), '2π/3');
  eq(exact('exactLog')(Math.log(2)), 'log 2');
  eq(exact('exactRational')(0.5), '1/2');
  eq(exact('exactTex')(Math.log(2)), '\\log 2');
  eq(exact('exactTex')(Math.PI / 3), '\\frac{\\pi}{3}');
  eq(exact('exactTex')(Math.PI), '\\pi');
  // an annotation's text: a decimal with the configured decimals unless the value is exact
  // annotationText gives {text, tex}: the plain text for the panel, and the same in LaTeX for the figure and the file
  const annText = (o, k, v, d, l) => exact('annotationText')(o, k, v, d, l).text;
  const annTex = (o, k, v, d, l) => exact('annotationText')(o, k, v, d, l).tex;
  // the text block's helpers are pure too: they must load in Node with no DOM
  const P2 = (k) => vm.runInContext(k, context);
  eq(annText(null, 'length', Math.log(2), 3), 'log 2'); // a logarithm is exact
  eq(annText(null, 'length', 1.234567, 3), '1.235');
  eq(annText(null, 'angle', Math.PI / 3, 6), 'π/3');
  eq(annText({ annotateName: true }, 'distance', Math.PI / 2, 6, ['A', 'B']), 'd(A,B) = π/2'); // names come from the caller's labels, never from a lookup
  eq(annText({ annotateName: true }, 'distance', Math.PI / 2, 6, undefined), 'd(#1,#2) = π/2');
  // the LaTeX form: the name is maths, the value is maths when it is exact
  eq(
    annTex({ annotateName: true }, 'distance', Math.PI / 2, 6, ['A', 'B']),
    '$\\operatorname{d}(A,B)$ = $\\frac{\\pi}{2}$'
  );
  eq(annTex(null, 'length', Math.log(2), 3), '$\\log 2$');
  eq(annTex(null, 'length', 1.234567, 3), '$1.235$');
  // a text object's content: text mode with $...$ maths, or one formula
  const ts = exact('textSource');
  eq(
    ts('the geodesic $\\gamma$ has length $\\log 2$', false).tex,
    '\\text{the geodesic }\\gamma\\text{ has length }\\log 2'
  );
  eq(ts('E = mc^2', true).tex, 'E = mc^2');
  eq(ts('   ', false), null);
  // LaTeX's specials would end \\text{...} early: they are escaped, and nothing else is touched
  eq(ts('100% #1 & a_b', false).tex, '\\text{100\\% \\#1 \\& a\\_b}');
  // tilde is a non-breaking space in LaTeX: the classic paper is written without; < is not (it would open a );
  eq(exact('textTikzContent')('a~b', false), 'a\\textasciitilde{}b');
  eq(exact('textTikzContent')('E = mc^2', true), 'E = mc^2');
  // ipe's sizes, and the anchor each alignment gives a node
  eq(exact('TEXT_SIZES').normal.pt, 10);
  eq(exact('TEXT_SIZES').large.pt, 14.4);
  eq(exact('textAnchorFor')('left'), 'base west');
  eq(exact('textAnchorFor')('center'), 'base');
  eq(exact('textAnchorFor')('right'), 'base east');
  eq(exact('textAlign')({ align: 'center' }), 'center');
  eq(exact('textAlign')({}), 'left');
  // a label's TeX: $...$ already, a bare control word, a short name as maths, else text
  const tl = exact('texLabel');
  eq(tl('\\alpha'), '\\alpha');
  eq(tl('A'), '$A$');
  eq(tl('A_1'), '$A_1$');
  eq(tl('two words'), '\\text{two words}');
  eq(tl('$x+y$'), '$x+y$');
  // the TikZ form compiles on its own: maths under \\ensuremath, text as it is
  eq(exact('texLabelTikz')('\\alpha'), '\\ensuremath{\\alpha}');
  eq(exact('texLabelTikz')('A'), '\\ensuremath{A}');
  eq(exact('texLabelTikz')('two words'), '\\text{two words}');
  // a pinned text follows its object: a point's offset, or a curve's parameter and signed distance along the normal
  const tp = exact('textPlacement');
  const cur = {
    point: (id) => (id === 'p' ? { x: 1, y: 2 } : null),
    curve: (id, t) => ({ point: { x: t, y: 0 }, tangent: { x: 1, y: 0 } }),
  };
  const at = tp({ pin: { kind: 'point', target: 'p', offset: { x: 0.5, y: -0.5 } } }, cur);
  close(at.point.x, 1.5);
  close(at.point.y, 1.5);
  const on = tp({ pin: { kind: 'curve', target: 'c', t: 0.25, offset: 0.1 } }, cur);
  close(on.point.x, 0.25);
  close(on.point.y, 0.1);
  eq(tp({ pin: { kind: 'point', target: 'gone' } }, cur), null);
  // the display pieces: a $...$ piece is maths, the rest text; nothing is wrapped twice
  const dp = exact('displayPiecesOf');
  eq(dp(String.raw`$\log 2$`).join('|'), String.raw`\log 2`);
  eq(dp('a $x$ b').join('|'), String.raw`\text{a }|x|\text{ b}`);
});
test('a measurement is only made for a pairing that can be measured', () => {
  const kind = vm.runInContext('measureKind', context);
  const P = { kind: 'point', point: C() },
    G = { kind: 'geodesic', geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)) },
    Poly = { kind: 'polygon', points: [C(), C(0.2, 0), C(0, 0.2)] };
  eq(kind([P, P]), 'distance');
  eq(kind([P, G]), 'distance');
  eq(kind([G, G]), 'geoGeo');
  eq(kind([Poly]), 'area');
  eq(kind([G]), 'length');
  eq(kind([P]), 'unsupported');
  eq(kind([P, P, P]), 'angle'); // a vertex with two curves, when the parents are points and curves
  eq(kind([P, P, G]), 'angle'); // three parents with a point: an angle
  eq(kind([P, P]), 'distance');
  eq(kind([Poly, G]), 'unsupported');
});
// ---- Round 6: style presets, per-object overrides, the canvas context menu ----
test('no preset draws a frame around a label: node styles set text=, never draw=', () => {
  for (const name of P('PRESET_NAMES')) {
    const doc = PREAMBLE(name);
    assertNoNodeFrames(doc);
    const t = nodeStyleText(doc, 'label');
    assert(t !== null && /text=/.test(t) && !/draw/.test(t), `${name} label style: ${t}`);
  }
  const doc = context.tikzDocument(
    [{ id: 'l', kind: 'label', styleName: 'label', style: 'label', point: C(0, 0), text: '$A$' }],
    'disk',
    'colour'
  );
  assertNoNodeFrames(doc);
  const l = doc.split('\n').find((l) => /^\s*\\hypLabel/.test(l));
  assert(l && !/draw=/.test(l), 'label item carries a stroke: ' + l);
});
test('exact and decimal measurement values include arccosh and respect their display mode', () => {
  const ac = Math.acosh(2);
  eq(P('exactValue')(ac), 'acosh 2');
  eq(P('exactLaTeX')(ac), '\\operatorname{arccosh} 2');
  const exact = vm.runInContext('annotationText', context)(
    null,
    'length',
    ac,
    2,
    null,
    'radians',
    'exact'
  );
  eq(exact.text, 'acosh 2');
  eq(exact.tex, '$\\operatorname{arccosh} 2$');
  const decimal = vm.runInContext('annotationText', context)(
    null,
    'length',
    ac,
    2,
    null,
    'radians',
    'decimal'
  );
  eq(decimal.text, ac.toFixed(2));
  eq(decimal.tex, '$' + ac.toFixed(2) + '$');
  const angle = vm.runInContext('annotationText', context)(
    null,
    'angle',
    Math.PI / 3,
    2,
    null,
    'radians',
    'decimal'
  );
  eq(angle.text, Number(Math.PI / 3).toFixed(2));
});

test('style presets are complete stylesheets and the preset drives the TikZ style keys', () => {
  for (const name of P('PRESET_NAMES')) {
    const p = PRESETS[name];
    for (const key of KEYS) {
      const s = p.styles[key];
      assert(s && s.color && Number(s.width) > 0, `${name}.${key} incomplete`);
    }
    assert(p.palette.length >= 4, `${name} palette`);
  }
  const paper = PREAMBLE('paper'),
    lecture = PREAMBLE('lecture').replace(/\s+/g, ' ').replace(/, /g, ',').replace(/ }/g, '}');
  assert(paper !== lecture, 'preset must change the preamble');
  assert(
    /hypGeodesicStyle\/\.style=\{draw=\{rgb,255:red,17;green,17;blue,17\},line width=1\.6pt\}/.test(
      lecture
    ),
    lecture.split('\n').find((l) => /hypGeodesicStyle/.test(l))
  );
  assert(
    /hypHypercycleStyle\/\.style=\{draw=\{rgb,255:red,192;green,16;blue,42\},line width=2\.2pt\}/.test(
      lecture
    ),
    'lecture accent colour: ' +
      lecture.split('\n').filter((l) => l.trim().startsWith('\\tikzset{hypHypercycleStyle'))
  );
  assert(paper.includes('% Preset Paper'), 'preset named in the preamble');
  const doc = context.tikzDocument(
    [
      {
        id: 'g',
        kind: 'geodesic',
        geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
        comment: 'g',
        styleName: 'main',
      },
    ],
    'disk',
    'lecture'
  );
  assert(
    /^\s*\\hyp(Geodesic|GeodesicIdeal|Diameter)\[main\]\{/.test(
      doc.split('\n').find((l) => l.trim().startsWith('\\hyp'))
    ),
    'geodesic keeps its semantic style key when nothing is overridden: ' +
      doc
        .split('\n')
        .filter((l) => /^\\hyp/.test(l))
        .join(' | ')
  );
  assert(
    /\\hyp(Geodesic|GeodesicIdeal|Diameter)\[main\]\{/.test(doc),
    'geodesic keeps its semantic style key when nothing is overridden: ' +
      doc
        .split('\n')
        .filter((l) => /^\\hyp/.test(l))
        .join(' | ')
  );
});
test('standard LaTeX colours parse exactly, preserve SVG hex and define the paper defaults', () => {
  assert(
    JSON.stringify(PRESETS.paper.palette) ===
      JSON.stringify([
        'black',
        'red',
        'blue',
        'green!60!black',
        'orange',
        'violet',
        'gray',
        'white',
      ])
  );
  eq(PRESETS.paper.styles.main.color, 'black');
  eq(PRESETS.paper.styles.construction.color, 'gray');
  eq(PRESETS.paper.styles.accent.color, 'blue');
  eq(PRESETS.paper.styles.measurement.color, 'red!70!black');
  const parse = P('parseColourInput');
  for (const [input, value, hex] of [
    ['#1F77B4', '#1f77b4', '#1f77b4'],
    ['1f77b4', '#1f77b4', '#1f77b4'],
    ['black', 'black', '#000000'],
    ['green!60!black', 'green!60!black', '#009900'],
    ['red!70!black', 'red!70!black', '#b30000'],
    ['gray!50', 'gray!50', '#c0c0c0'],
  ]) {
    const got = parse(input);
    eq(got.value, value);
    eq(got.hex, hex);
  }
  for (const input of ['', 'not-a-colour', 'red!101!black', '#12ab', 'red!70!correct']) {
    let message = '';
    try {
      parse(input);
    } catch (e) {
      message = e.message;
    }
    assert(message.includes('Invalid colour'), input + ' should be rejected');
  }
  assert(
    P('tikzColourName')('#1f77b4') === null,
    'near-blue hex is not matched by an approximate colour name'
  );
  eq(P('tikzColourName')('#0000ff'), 'blue');
  eq(P('tikzColourName')('red!70!black'), 'red!70!black');
  const paint = PAINT(PRESETS.paper, 'measurement', {});
  eq(paint.stroke, '#b30000');
  const accent = PAINT(PRESETS.paper, 'accent', {});
  eq(accent.stroke, '#0000ff');
  eq(accent.fill, '#0000ff');
  const defs = P('tikzStyleDefinitions')('paper');
  assert(
    defs.includes('main/.style={draw=black') &&
      defs.includes('construction/.style={draw=gray') &&
      defs.includes('accent/.style={draw=blue') &&
      defs.includes('measurement/.style={draw=red!70!black') &&
      defs.includes('measurementLabel/.style={text=red!70!black'),
    defs
  );
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  for (const snippet of [
    'green!60!black',
    'native colour picker',
    'eight most recently used',
    'draw=blue',
    'legacy scenes keep their stored palette',
  ])
    assert(docs.toLowerCase().includes(snippet.toLowerCase()), 'colour documentation: ' + snippet);
});

test('an override reaches the TikZ options, the SVG paint and the style comment, and reset removes it', () => {
  const it = {
    id: 'g',
    kind: 'geodesic',
    geo: H.geodesicFromPoints(C(-0.5, 0), C(0.5, 0.3)),
    comment: 'g',
    styleName: 'main',
    override: { dash: '1.2 2', color: '#c0102a', width: 1.6 },
  };
  const doc = context.tikzDocument([it], 'disk', 'paper');
  const line = doc.split('\n').find((l) => l.trim().startsWith('\\hypGeodesicIdeal['));
  assert(line, 'geodesic line');
  assert(/^\\hyp(?:Geodesic|GeodesicIdeal)\[main,/.test(line.trim()), line);
  for (const opt of ['dotted', 'line width=1.6pt', 'hypLn'])
    assert(line.includes(opt), `${opt} missing from ${line}`);
  const defs = doc.split('\n').filter((l) => l.trim().startsWith('\\definecolor'));
  assert(
    defs.some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
    'the override colour must be defined, not emitted as a bare key: ' + defs
  );
  assert(
    !/\[main,[^\]]*(palette:|-?\d\d\d\d)/.test(
      doc.split('\n').find((l) => l.trim().startsWith('\\hypGeodesicIdeal['))
    ),
    'a palette slot leaked into the options'
  );
  assert(
    /^\s*% override: dash=1\.2 2, color=#c0102a, width=1\.6 \(style main\)$/m.test(doc),
    'override comment'
  );
  const paint = PAINT(PRESETS.paper, 'main', it.override);
  close(paint['stroke-width'], 1.6);
  assert(paint['stroke-dasharray'] === '1.2 2');
  assert(paint.stroke === '#c0102a', paint.stroke);
  const plain = PAINT(PRESETS.paper, 'main', {});
  assert(plain['stroke-dasharray'] === 'none', 'reset means the style value');
  close(plain['stroke-width'], 0.6);
  const resetDoc = context
    .tikzDocument([{ ...it, override: {} }], 'disk', 'paper')
    .split('\n')
    .find((l) => l.trim().startsWith('\\hypGeodesicIdeal['));
  assert(/^\s*\\hyp(?:Geodesic|GeodesicIdeal)\[main\]/.test(resetDoc), resetDoc);
});
test('override options reset the preset first so a dash override is not shadowed by the style key', () => {
  const style = {
    styles: {
      main: {
        color: '#000000',
        width: 0.6,
        dash: '5 3',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 3,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
    },
    palette: ['#000000', '#ff0000'],
  };
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'geodesic', styleName: 'main', override: { dash: '1.2 2' } }, style)
    ) === JSON.stringify(['dotted'])
  );
  assert(
    JSON.stringify(OPTIONS({ kind: 'geodesic', styleName: 'main', override: {} }, style)) ===
      JSON.stringify([]),
    'no override, no options'
  );
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'geodesic', styleName: 'main', override: { dash: '5 3' } }, style)
    ) === JSON.stringify(['dashed']),
    'an override naming the same dash as the style is still a real override (the style option does not exist without it)'
  );
  assert(
    JSON.stringify(
      OPTIONS(
        { kind: 'polygon', styleName: 'main', override: { fill: 'light', fillOpacity: 0.2 } },
        style
      )
    ) === JSON.stringify(['fill=blue!12', 'fill opacity=0.2']),
    JSON.stringify(
      OPTIONS(
        { kind: 'polygon', styleName: 'main', override: { fill: 'light', fillOpacity: 0.2 } },
        style
      )
    )
  );
  assert(
    JSON.stringify(
      OPTIONS({ kind: 'point', styleName: 'main', override: { fill: 'light' } }, style)
    ) === JSON.stringify([]),
    'points are filled by their macro, not by a fill option'
  );
});
test('Pilot 3 palette-fill markers stay out of TikZ options while resolved paint and other options remain', () => {
  for (const [slot, colour, hex] of [
    [0, 'black', '#000000'],
    [1, 'red', '#ff0000'],
  ]) {
    const override = {
        fill: 'palette',
        fillOpacity: 0.35,
        color: `palette:${slot}`,
        width: 1.6,
        dash: '1.2 2',
      },
      item = {
        id: 'p',
        kind: 'polygon',
        points: [C(-0.35, -0.2), C(0.4, -0.1), C(0.05, 0.4)],
        filled: true,
        fillOpacity: 0.35,
        styleName: 'main',
        override,
      };
    assert(
      JSON.stringify(OPTIONS(item, 'paper')) ===
        JSON.stringify([colour, 'line width=1.6pt', 'dotted']),
      `Palette ${slot + 1} option list: ${JSON.stringify(OPTIONS(item, 'paper'))}`
    );
    const doc = context.tikzDocument([item], 'disk', 'paper'),
      outline = doc.split('\n').find((l) => l.trim().startsWith('\\hypPolygon[')),
      fill = doc.split('\n').find((l) => l.trim().startsWith('\\fill['));
    assert(
      outline &&
        outline.trim().startsWith(`\\hypPolygon[main,${colour},line width=1.6pt,dotted]`) &&
        !outline.includes('fill=palette'),
      `Palette ${slot + 1} outline: ${outline}`
    );
    assert(
      fill && fill.trim().startsWith(`\\fill[${colour},fill opacity=0.35]`),
      `Palette ${slot + 1} resolved fill: ${fill}`
    );
    const paint = PAINT(PRESETS.paper, 'main', override);
    assert(
      paint.stroke === hex && paint.fill === hex && paint['fill-opacity'] === 0.35,
      `Palette ${slot + 1} SVG paint: ${JSON.stringify(paint)}`
    );
  }
  const authored = OPTIONS(
    { kind: 'polygon', styleName: 'main', override: { fill: 'red', fillOpacity: 0.2 } },
    'paper'
  );
  assert(
    JSON.stringify(authored) === JSON.stringify(['fill=red!14', 'fill opacity=0.2']),
    'genuine authored fill options are unchanged: ' + JSON.stringify(authored)
  );
});
// ---- Round 8: the export of a real scene compiles, and right-click finds curves between sample vertices ----
// A scene with two labelled points, a geodesic (with a colour, width and dotted override) and a circle with an
// exact radius, exported from the running app.
const buildRound8Scene = async (page) =>
  page.evaluate(() => {
    const fr = window.HyperFig;
    const A = fr.constructPoint(H.C(-0.4, 0.2)),
      B = fr.constructPoint(H.C(0.4, -0.2));
    const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
    const c = fr.newObject('circle', {
      parents: [A.id],
      mode: 'radius',
      radius: H.parseExpr('ln(2)'),
    });
    fr.setOverride([g.id], 'color', '#c0102a');
    fr.setOverride([g.id], 'width', 1.6);
    fr.setOverride([g.id], 'dash', '1.2 2');
    fr.selected = new Set();
    fr.commit();
    return { A: A.id, B: B.id, g: g.id, c: c.id };
  });
// ---- Round 20: generated, self-contained documentation stays in parity with the app metadata ----
test('documentation covers every tool and shortcut, with unique anchors and no external assets', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  const meta = vm.runInNewContext(
    `const TOOLS=${extract('const TOOLS = ', 'const HINTS = ')};this.meta={TOOLS,SHORTCUTS};`
  );
  const ids = [...docs.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert(ids.length === new Set(ids).size, 'duplicate HTML ids in docs.html');
  for (const [key, id] of [
    ['Ctrl+Shift+]', 'shortcut-global-ctrl-shift-close-bracket'],
    ['Ctrl+]', 'shortcut-global-ctrl-close-bracket'],
    ['Ctrl+[', 'shortcut-global-ctrl-open-bracket'],
    ['Ctrl+Shift+[', 'shortcut-global-ctrl-shift-open-bracket'],
  ])
    assert(
      docs.includes(`id="${id}" class="shortcut" data-key="${key}"`),
      `bracket-safe shortcut anchor ${key}`
    );
  assert(
    !docs.includes('Ctrl+Shift+T'),
    'replaced TikZ shortcut is absent from generated documentation'
  );
  for (const [id, , key] of meta.TOOLS) {
    assert(docs.includes(`id="tool-${id}"`), 'missing tool anchor ' + id);
    assert(docs.includes(`data-tool="${id}"`) || !key, 'missing tool shortcut row ' + id);
    if (key)
      assert(
        docs.includes(`data-shortcut="${key}" data-tool="${id}"`),
        `shortcut ${key} is not keyed to ${id}`
      );
  }
  for (const [id, key] of Object.entries(meta.SHORTCUTS))
    assert(docs.includes(`data-shortcut="${key}" data-tool="${id}"`), 'SHORTCUTS parity ' + id);
  assert(
    (docs.match(/class="tool-summary"/g) || []).length === meta.TOOLS.length,
    'each docs tool entry needs its shortcut and short phrase'
  );
  assert(
    docs.includes('Shortest segment between two ultraparallel geodesics'),
    'common-perpendicular phrase missing from docs'
  );
  const toolShortcutRows = [...docs.matchAll(/data-shortcut="([^"]+)" data-tool="([^"]+)"/g)].map(
    (m) => m[1].toLowerCase() + '|' + m[2]
  );
  assert(
    new Set(toolShortcutRows).size === toolShortcutRows.length,
    'duplicate tool/key shortcut entry'
  );
  for (const h of docs.matchAll(/<h[1-3]\b[^>]*>/g))
    assert(/\bid="[^"]+"/.test(h[0]), 'heading without an anchor: ' + h[0]);
  const docsBody = docs.replace(
    /<section class=\"doc-section\" id=\"references\">[\s\S]*?(?=<section class=\"doc-section\" id=\"limitations\">)/,
    ''
  );
  assert(
    !/(?:src|href)=["'](?:https?:)?\/\//i.test(docsBody),
    'external executable or asset reference outside documentation citations'
  );
  assert(
    !/@import|<script[^>]+src=|<link[^>]+href=|url\(["']?(?:https?:)?\/\//i.test(docs),
    'external CSS/script/font asset'
  );
  assert(
    (docs.match(/data:font\/woff2;base64,/g) || []).length === 20,
    'all 20 KaTeX woff2 fonts must be inlined'
  );
  assert(
    docs.includes('class="katex"') && docs.includes('Permission is hereby granted'),
    'static KaTeX HTML and its licence'
  );
  for (const name of ['III', 'IIA', 'IAA', 'AAA', 'IIU', 'IAU', 'AAU', 'IUU', 'AUU', 'UUU'])
    assert(docs.includes(`<td>${name}</td>`), 'missing generalized-triangle type ' + name);
});
test('documentation prose, literal LaTeX, conjugate and model arc are correct', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    readable = docs.replaceAll('&#92;', '\\');
  for (const text of [
    'id="isometries"',
    'PSL',
    'PGL',
    'normal form',
    'Detach',
    'distance mismatch',
  ])
    assert(readable.includes(text), 'missing Isometries documentation: ' + text);
  assert(
    readable.includes('<code>the geodesic $\\gamma$ has length'),
    'Text section lacks literal $\\gamma$ in code'
  );
  for (const title of ['Tools: Select', 'Text and LaTeX', 'HyperTrig'])
    assert(docs.includes(`>${title}</a>`), 'TOC title ' + title);
  assert(
    !docs.includes('No assets are fetched') &&
      !docs.includes('legacy toolbar letter') &&
      !docs.includes('no 3D hyperbolic geometry'),
    'stale documentation prose'
  );
  assert(
    docs.includes('Overrides</strong> change') && docs.includes('Reset removes an object'),
    'plain override/reset explanation'
  );
  assert(
    docs.includes('Φ') &&
      docs.includes('Ψ') &&
      docs.includes('ε') &&
      docs.includes('second cosine law') &&
      docs.includes('first cosine law'),
    'unified generalized-triangle identities'
  );
  const measurements = docs.slice(docs.indexOf('id="measurements"'), docs.indexOf('id="latex"'));
  assert(measurements.includes('overline'), 'point-distance conjugate is not rendered');
  const m = /aria-label="disk"><circle[^>]+><path class="geo" d="([^"]+)"/.exec(docs);
  assert(m, 'generated disk geodesic');
  const pts = [...m[1].matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((x) =>
    C((Number(x[1]) - 42) / 32, (40 - Number(x[2])) / 32)
  );
  assert(pts.length > 20, 'sampled disk arc');
  const g = H.geodesicFromEndpoints(pts[0], pts.at(-1)),
    radial = H.unit(pts[0]),
    tangent = H.tangentAt(g, pts[0], pts[1]);
  close(
    H.dot(H.perp(radial), tangent) / H.abs(tangent),
    0,
    1e-8,
    'disk arc meets boundary orthogonally'
  );
  assert(pts[0].y < 0 && pts.at(-1).y < 0, 'both illustration endpoints are below centre');
  assert(docs.includes('<text x="42" y="88"'), 'space below model circles before captions');
});
test('natural logarithm is log in docs, visible app strings, and TikZ of typed ln(2)', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  assert(!/\\ln|ln\(/.test(docs), 'ln remains in generated documentation');
  const visible =
    html.slice(0, html.indexOf('<script id="katex-script">')) +
    html.slice(html.lastIndexOf('<script>'));
  assert(!/\\ln|ln\(/.test(visible), 'ln remains in visible app strings');
  const e = H.parseExpr('ln(2)');
  const tex = context.tikzDocument([
    {
      kind: 'circle',
      center: C(),
      radiusTex: H.latex(e),
      radiusPGF: context.pgfExpression(e),
      measureTex: 'radius = ' + H.latex(e),
    },
  ]);
  assert(tex.includes('\\log(2)') && !/\\ln|ln\(/.test(tex), 'TikZ must export log, not ln');
  assert(
    H.pretty(e) === 'log 2' && JSON.stringify(e).includes('"ln"'),
    'display changes, stored typed function stays compatible'
  );
});
test('Round 73 user-visible spelling is Canadian while technical tokens and keys stay unchanged', () => {
  const docsGenerator = fs.readFileSync(path.join(root, 'scripts/generate-docs.mjs'), 'utf8'),
    docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
  for (const forbidden of [
    'center + radius',
    'Center-radius',
    'Euclidean center',
    'then the center point',
    '<label for="styleColor">Color</label>',
  ])
    assert(!html.includes(forbidden), forbidden);
  for (const forbidden of [
    'left/center/right',
    'Disk coordinates are centered',
    'parameter formulas, colors',
    'auxiliary work (gray)',
  ])
    assert(!docsGenerator.includes(forbidden) && !docs.includes(forbidden), forbidden);
  assert(
    html.includes('centre + radius') &&
      html.includes('Centre-radius') &&
      html.includes('Euclidean centre') &&
      html.includes('<label for="styleColor">Colour</label>'),
    'Canadian UI labels'
  );
  assert(
    docsGenerator.includes('left/centre/right') &&
      docsGenerator.includes('centred at the origin') &&
      docsGenerator.includes('parameter formulas, colours') &&
      docsGenerator.includes('auxiliary work (grey)'),
    'documentation prose is regenerated with Canadian spelling'
  );
  assert(
    /const TEXT_ALIGN\s*=\s*\['left',\s*'center',\s*'right'\]/.test(html) &&
      html.includes("'gray'"),
    'internal alignment and xcolor tokens are not migrated'
  );
  for (const file of [
    'hyperfig.html',
    'hypertrig.html',
    'README.md',
    'docs.html',
    'scripts/generate-docs.mjs',
  ]) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    assert(
      !/\b(?:normalise|analyse|traveled)\b/i.test(source),
      file + ' contains British-only or American spelling'
    );
  }
});

test('HyperFig branding has no legacy name outside compatibility code, including docs and HyperTrig', () => {
  const oldNameLines = (source) =>
    source
      .split('\n')
      .filter(
        (line) =>
          /HyperDraw|hyperdraw/.test(line) &&
          !/STOR(?:AGE_MIGRATIONS)|window\.HyperDraw|HyperDrawIO|'hyperdraw\./.test(line)
      );
  for (const file of ['hyperfig.html', 'docs.html', 'hypertrig.html', 'README.md'])
    assert(
      !oldNameLines(fs.readFileSync(path.join(root, file), 'utf8')).length,
      file + ' has old user-visible branding'
    );
  assert(
    html.includes('Hyper<span>Fig</span>') && html.includes('<title>HyperFig'),
    'HyperFig title and header'
  );
  const trig = fs.readFileSync(path.join(root, 'hypertrig.html'), 'utf8');
  assert(
    trig.includes('<title>HyperTrig') && trig.includes('<h1>HyperTrig'),
    'HyperTrig title and header'
  );
  assert(
    fs
      .readFileSync(path.join(root, 'docs.html'), 'utf8')
      .includes('href="hypertrig.html">HyperTrig</a>'),
    'documentation links to HyperTrig'
  );
});
test('angle units cover radians, degrees, pi coefficients and exact small-denominator multiples', () => {
  const f = (v, d, u) => vm.runInContext('formatAngle', context)(v, d, u);
  const r = f(1.4995, 4, 'radians');
  eq(r.text, '1.4995');
  eq(r.tex, '$1.4995$');
  const d = f(1.4995, 2, 'degrees');
  eq(d.text, '85.92°');
  eq(d.tex, '$85.92^\\circ$');
  const p = f(1.4995, 4, 'pi');
  eq(p.text, '0.4773π');
  eq(p.tex, '$0.4773\\pi$');
  for (const [v, text, body] of [
    [Math.PI / 3, 'π/3', '\\frac{\\pi}{3}'],
    [(2 * Math.PI) / 5, '2π/5', '\\frac{2\\pi}{5}'],
    [Math.PI / 2, 'π/2', '\\frac{\\pi}{2}'],
    [Math.PI, 'π', '\\pi'],
    [0, '0', '0'],
  ]) {
    const x = f(v, 4, 'pi');
    eq(x.text, text);
    eq(x.body, body);
  }
  eq(f(Math.PI / 25, 4, 'pi').text, '0.0400π', 'denominator 25 must stay decimal');
  eq(f(Math.PI / 2, 2, 'degrees').text, '90°');
  eq(f(Math.PI / 3, 2, 'degrees').text, '60°');
  const a = vm.runInContext('annotationText', context)(null, 'angle', Math.PI / 3, 2, null, 'pi');
  eq(a.text, 'π/3');
  eq(a.tex, '$\\frac{\\pi}{3}$');
});
test('Round 72 group-domain engine stays in sync and its preset topology and areas are exact', () => {
  const synced = spawnSync(process.execPath, ['scripts/sync-domain.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  });
  assert(synced.status === 0, synced.stderr || synced.stdout);
  for (let g = 2; g <= 6; g++) {
    const d = DOMAIN.preset('g' + g),
      v = DOMAIN.validateSurface(d.points, d.pairs),
      expected = 4 * Math.PI * (g - 1);
    close(H.polygonArea(d.points), expected, 2e-9, 'regular 4g area');
    assert(
      v.valid && v.type === 'closed' && v.cycles.length === 1,
      'standard 4g vertex cycle: ' + JSON.stringify(v)
    );
    close(v.cycles[0].sum, H.TAU, 2e-9, 'standard 4g angle sum');
    assert(d.pairs.length === 2 * g, 'two side pairings per genus');
  }
  const bolza = DOMAIN.preset('bolza'),
    bv = DOMAIN.validateSurface(bolza.points, bolza.pairs);
  close(H.polygonArea(bolza.points), 4 * Math.PI, 2e-9, 'Bolza area');
  for (const angle of H.polygonAngles(bolza.points))
    close(angle, Math.PI / 4, 1e-10, 'Bolza interior angle');
  assert(bv.valid && bv.cycles.length === 1, 'Bolza cycle');
  const capped = DOMAIN.preset('g2'),
    generators = [...DOMAIN.augmentPairs(capped.points, capped.pairs).values()];
  for (const expand of [
    () => DOMAIN.normalSurfaceLayers(capped.points, capped.pairs, 8),
    () => DOMAIN.genericLayers(capped.points, generators, 8),
  ]) {
    let guard = '';
    try {
      expand();
    } catch (e) {
      guard = e.message;
    }
    assert(guard.includes('20,000 polygons'), 'deep expansion needs a polygon guard: ' + guard);
  }
  const klein = DOMAIN.preset('klein'),
    kv = DOMAIN.validateSurface(klein.points, klein.pairs);
  close(H.polygonArea(klein.points), 8 * Math.PI, 3e-9, 'Klein area');
  for (const angle of H.polygonAngles(klein.points))
    close(angle, (2 * Math.PI) / 7, 1e-10, 'Klein interior angle');
  assert(
    kv.valid && kv.cycles.length === 2 && kv.cycles.every((c) => c.vertices.length === 7),
    'Klein needs two seven-vertex cycles: ' + JSON.stringify(kv)
  );
  for (const c of kv.cycles) close(c.sum, H.TAU, 3e-9, 'Klein cycle angle sum');
});

test('Round 105 preset generators are hyperbolic and reverse each paired side’s endpoint order', () => {
  for (const [key, genus, sides] of [
    ['bolza', 2, 8],
    ['g3', 3, 12],
    ['klein', 3, 14],
  ]) {
    const d = DOMAIN.preset(key, genus),
      generators = [...DOMAIN.augmentPairs(d.points, d.pairs).values()];
    assert(
      d.points.length === sides && generators.length === sides,
      key + ' has one directed generator per side'
    );
    for (const generator of generators) {
      assert(
        generator.map.reflection === false && ISO.info(generator.map).kind === 'hyperbolic',
        key + ' generator ' + generator.index + ' must be holomorphic and hyperbolic'
      );
    }
    for (const pair of d.pairs) {
      const { source: s, target: t, map } = pair,
        A = d.points[s],
        B = d.points[(s + 1) % sides],
        targetStart = d.points[t],
        targetEnd = d.points[(t + 1) % sides];
      close(H.dist(ISO.apply(map, A), targetEnd), 0, 1e-11, key + ' A maps to D');
      close(H.dist(ISO.apply(map, B), targetStart), 0, 1e-11, key + ' B maps to C');
      for (const [actual, expected] of [
        [ISO.apply(ISO.inverse(map), targetStart), B],
        [ISO.apply(ISO.inverse(map), targetEnd), A],
      ])
        close(H.dist(actual, expected), 0, 1e-10, key + ' inverse reverses target endpoints');
      const expected = ISO.pairMap(A, B, targetEnd, targetStart, false),
        probe = C(0.123, -0.045);
      close(H.dist(ISO.apply(map, probe), ISO.apply(expected, probe)), 0, 1e-11);
    }
    const v = DOMAIN.validateSurface(d.points, d.pairs);
    assert(
      v.valid && v.type === 'closed' && v.cycles.every((c) => Math.abs(c.sum - H.TAU) < 1e-7),
      key + ' holomorphic pairings retain closed 2π cycles'
    );
  }
});

test('Round 72 normal forms preserve random group words through length twelve', () => {
  let seed = 0x72d04a1;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const g of [2, 3]) {
    assert(
      DOMAIN.normalForm(DOMAIN.relator(g), g).length === 0,
      'the surface relator reduces to identity'
    );
    const d = DOMAIN.preset('g' + g),
      recipes = [...DOMAIN.augmentPairs(d.points, d.pairs).values()];
    const transform = (w) => {
      let T = ISO.identity();
      for (const letter of w) {
        const gen = recipes.find((r) =>
          r.source < r.target ? r.index === letter : -r.index === letter
        );
        assert(gen, 'missing generator ' + letter);
        T = ISO.compose(gen.map, T);
      }
      return T;
    };
    for (let k = 0; k < 250; k++) {
      const length = Math.floor(random() * 13),
        w = Array.from({ length }, () => {
          let x = 0;
          while (!x) x = Math.floor(random() * (2 * g + 1)) - g;
          return x;
        }),
        nf = DOMAIN.normalForm(w, g),
        key = DOMAIN.wordString(nf);
      assert(
        DOMAIN.wordString(DOMAIN.normalForm(nf, g)) === key,
        'normal form is idempotent: ' + key
      );
      const a = ISO.apply(transform(w), C(0.123, 0.021)),
        b = ISO.apply(transform(nf), C(0.123, 0.021));
      close(
        H.abs(H.sub(a, b)),
        0,
        2e-9,
        `g=${g}: group-word matrix disagreement for ${w} -> ${nf}`
      );
    }
  }
});

test('Round 72 exact and geometric group expansions contain the same tiles, not just the same counts', () => {
  for (const key of ['g2', 'g3', 'bolza', 'klein']) {
    const d = DOMAIN.preset(key),
      exact = DOMAIN.normalSurfaceLayers(d.points, d.pairs, 3),
      geometric = DOMAIN.genericLayers(
        d.points,
        [...DOMAIN.augmentPairs(d.points, d.pairs).values()],
        3
      );
    assertSameLayers(
      exact,
      geometric.map((layer) => layer.map((rec) => rec.points)),
      'Round 72 ' + key
    );
    assertUniqueTiles(exact.flat(), 'Round 72 ' + key);
    console.log(`   ${key} domain layers: ${exact.map((x) => x.length).join(', ')}`);
  }
});

test('Round 72 custom pairing rejects unequal sides with both hyperbolic measurements', () => {
  const polygon = [
      [-0.4, -0.2],
      [0.5, -0.2],
      [0.3, 0.4],
      [-0.2, 0.3],
    ].map((z) => C(...z)),
    la = H.dist(polygon[0], polygon[1]),
    lb = H.dist(polygon[2], polygon[3]);
  let message = '';
  try {
    DOMAIN.pairingIsometric(polygon, 0, 2, true);
  } catch (e) {
    message = e.message;
  }
  assert(
    message.includes('unequal hyperbolic lengths') &&
      message.includes(la.toFixed(8)) &&
      message.includes(lb.toFixed(8)),
    message
  );
  const d = DOMAIN.preset('bolza'),
    pairs = DOMAIN.makePairs(d.points, [
      [0, 4, 'reverse'],
      [2, 6, 'reverse'],
    ]);
  let duplicate = '';
  try {
    DOMAIN.makePairs(d.points, [
      [0, 4, 'reverse'],
      [2, 6, 'reverse'],
      [0, 2, 'reverse'],
    ]);
  } catch (e) {
    duplicate = e.message;
  }
  assert(
    pairs.length === 2 && /at most one pairing/.test(duplicate),
    'a side cannot be paired twice: ' + duplicate
  );
});

const playwright =
  fs.existsSync(path.join(root, '.scratch', 'node', 'bin', 'node')) &&
  fs.existsSync(path.join(root, '.scratch', 'browser', 'node_modules', 'playwright'))
    ? path.join(root, '.scratch', 'browser', 'node_modules', 'playwright', 'index.mjs')
    : null;
if (!playwright) console.log('ok - browser checks skipped (no Playwright in .scratch)');
else {
  // Playwright resolves its browser registry at import time, so configure the environment first.
  if (!process.env.PLAYWRIGHT_BROWSERS_PATH)
    process.env.PLAYWRIGHT_BROWSERS_PATH = path.resolve(root, '.scratch', 'pw-browsers');
  if (!process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE)
    process.env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE = 'ubuntu24.04-x64';
  let chromium;
  try {
    ({ chromium } = await import(playwright));
    const executable = chromium.executablePath();
    if (!fs.existsSync(executable)) throw Error('Chromium executable is missing: ' + executable);
  } catch (error) {
    throw Error(
      'Playwright/Chromium setup failed. Install Chromium or set PLAYWRIGHT_BROWSERS_PATH before running the suite: ' +
        error.message,
      { cause: error }
    );
  }
  async function round104WaitForRender(page) {
    await page.waitForFunction(() => !renderQueued && !renderDirty && !centreAnimation);
  }
  async function round104SettleView(page) {
    for (let attempt = 0; attempt < 8; attempt++) {
      await round104WaitForRender(page);
      const before = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect();
        return JSON.stringify([state.view, rect.width, rect.height]);
      });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );
      await round104WaitForRender(page);
      const after = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect();
        return JSON.stringify([state.view, rect.width, rect.height]);
      });
      if (before === after) return;
    }
    throw Error('view did not settle across animation and ResizeObserver callbacks');
  }
  const launch = async () => {
    // Each test owns a browser, not just a context: background pages can blur,
    // close menus, throttle rendering and change computed styles in a shared browser.
    const browser = await chromium.launch({ args: ['--no-sandbox'] });
    try {
      const context = await browser.newContext({ viewport: { width: 800, height: 600 } }),
        page = await context.newPage(),
        errors = [];
      testPages.set(testContext.getStore(), page);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await throttleBrowserPage(page);
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForFunction(() => window.HyperFig && HyperFig.state);
      await page.evaluate(() => HyperFig.syncUI());
      await page.evaluate(() => document.fonts.ready);
      await round104SettleView(page);
      if (process.env.HF_TEST_DIAGNOSTICS === '1') {
        const close = browser.close.bind(browser),
          key = testContext.getStore();
        browser.close = async () => {
          testPages.set(key, await pageFailureDetails(page));
          return close();
        };
      }
      return { browser, page, errors };
    } catch (error) {
      await browser.close();
      throw error;
    }
  };
  const scene = async (page) =>
    page.evaluate(() => {
      const fr = window.HyperFig;
      const A = fr.constructPoint(H.C(-0.3, 0.2)),
        B = fr.constructPoint(H.C(0.4, -0.1)),
        K = fr.constructPoint(H.C(0.1, 0.4));
      const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
      const poly = fr.newObject('polygon', { parents: [A.id, B.id, K.id] });
      fr.selected = new Set([g.id]);
      fr.commit();
      return { geodesic: g.id, polygon: poly.id };
    });
  test('header menus are hit-testable above the scrolling header at desktop and narrow widths', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const viewport of [
        { width: 1024, height: 768 },
        { width: 620, height: 600 },
      ]) {
        await page.setViewportSize(viewport);
        for (const name of ['file', 'edit', 'export', 'help']) {
          await page.click('#menuBtn-' + name);
          const result = await page.evaluate((name) => {
            const list = document.getElementById('menuList-' + name);
            return {
              open: !list.hidden,
              parent: list.parentElement.tagName,
              position: getComputedStyle(list).position,
              items: [...list.querySelectorAll('[role=menuitem]')].map((item) => {
                const r = item.getBoundingClientRect(),
                  hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return {
                  id: item.id,
                  hit: hit && hit.id,
                  visible: r.width > 0 && r.height > 0,
                  topmost: hit === item || item.contains(hit),
                };
              }),
            };
          }, name);
          assert(
            result.open && result.parent === 'BODY' && result.position === 'fixed',
            `${viewport.width} ${name}: menu is outside the header clipping context`
          );
          assert(
            result.items.every((x) => x.visible && x.topmost),
            `${viewport.width} ${name}: hidden menu item ${JSON.stringify(result.items)}`
          );
        }
      }
      await page.evaluate(() => {
        closeMenus();
        window.__menuShortcuts = [];
        io.openText = () => window.__menuShortcuts.push('open');
        io.saveText = () => window.__menuShortcuts.push('save');
        document.activeElement.blur();
      });
      await page.keyboard.press('Control+o');
      await page.keyboard.press('Control+s');
      eq(
        JSON.stringify(await page.evaluate(() => window.__menuShortcuts)),
        JSON.stringify(['open', 'save'])
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('generalized triangles place all variants with grouped ordinary objects and engine-exact measurements', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const variant of ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU']) {
        const got = await page.evaluate((variant) => {
          renderCache.clear();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          const base = variant.replace('×', ''),
            config = {
              variant,
              base,
              crossed: variant.startsWith('×'),
              ideal: [],
              internal: base,
              given: gtriDefault(variant),
              solutionIndex: 0,
            },
            placed = gtriPlace(config, { x: 0.03, y: -0.04 }),
            c = fr.state.objects.find((o) => o.type === 'gtri');
          fr.render();
          const f = GTRI.figure(c.solution),
            children = fr.state.objects.filter((o) => o.groupId === c.id),
            measures = children
              .filter((o) => o.type === 'measure')
              .map((o) => {
                const d = measureData(o);
                return { key: o.partKey, kind: d.kind, value: d.value };
              });
          return {
            ok: placed.ok,
            internal: c.internal,
            allGrouped: children.every((o) => o.groupId === c.id),
            count: children.length,
            geodesics: children.filter((o) => o.type === 'geodesic').length,
            areas: children.filter((o) => o.type === 'polygon').length,
            measures,
            quantities: c.solution.quantities,
            sideLengths: f.sides.map((s) => s.length),
            original: f.vertices,
          };
        }, variant);
        assert(
          got.ok &&
            got.internal === variant.replace('×', '') &&
            got.allGrouped &&
            got.geodesics ===
              3 +
                ['IIU', '×IIU'].includes(variant) * 1 +
                ['IUU', '×IUU'].includes(variant) * 2 +
                ['UUU', '×UUU'].includes(variant) * 3,
          `${variant}: grouped geodesics ${JSON.stringify(got)}`
        );
        assert(got.areas === 1 && got.count > 10, 'filled area and ordinary children');
        const finite = got.quantities.filter(Number.isFinite);
        assert(
          got.measures
            .filter((m) => m.kind === 'length')
            .every((m) => finite.some((v) => Math.abs(Math.abs(v) - m.value) < 2e-7)),
          `${variant}: measured side/perpendicular differs from engine`
        );
        for (let k = 0; k < 3; k++)
          if (variant.replace('×', '')[k] === 'I') {
            const value = got.measures.find((m) => m.key === 'angle' + k)?.value;
            close(value, got.quantities[k], 2e-7, variant + ' measured angle ' + k);
          }
        const deleted = await page.evaluate(() => {
          const fr = window.HyperFig,
            c = fr.state.objects.find((o) => o.type === 'gtri');
          deleteObject(c.id);
          return fr.state.objects.length;
        });
        assert(deleted === 0, 'deleting the controller deletes all grouped parts');
      }
      const ideals = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const config = {
          variant: 'III',
          base: 'III',
          crossed: false,
          ideal: [1],
          internal: 'IAI',
          given: gtriDefault('III'),
          solutionIndex: 0,
        };
        gtriPlace(config, { x: 0, y: 0 });
        const c = fr.state.objects.find((o) => o.type === 'gtri');
        return {
          internal: c.internal,
          ideal: fr.state.objects.find((o) => o.partKey === 'v1').ideal,
          ok: !!c.solution,
        };
      });
      assert(
        ideals.internal === 'IAI' && ideals.ideal && ideals.ok,
        'ideal (0) creates an ideal vertex through the engine'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('generalized triangle editing preserves stable parts, styles, label positions, rigid transforms and JSON history', async () => {
    const { browser, page, errors } = await launch();
    try {
      const start = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        gtriPlace(
          {
            variant: 'IIU',
            base: 'IIU',
            crossed: false,
            ideal: [],
            internal: 'IIU',
            given: gtriDefault('IIU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.render();
        const c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0');
        side.override = { color: '#c0102a' };
        const label = fr.state.objects.find((o) => o.partKey === 'angle0');
        label.labelOffset = { angle: 0.31, dist: 29 };
        fr.selected = new Set([side.id]);
        fr.updateInspector();
        return { id: side.id, labelId: label.id, before: saveText() };
      });
      await page.fill('#gtEdit0', '0.8');
      await page.click('#gtApply');
      await page.waitForFunction(
        () => HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0] === 0.8
      );
      const edited = await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0'),
          label = fr.state.objects.find((o) => o.partKey === 'angle0');
        fr.render();
        return {
          given: c.solution.quantities[0],
          sideId: side.id,
          colour: side.override.color,
          offset: label.labelOffset,
          dist: measureData(fr.state.objects.find((o) => o.partKey === 'measure-side0')).value,
          saved: saveText(),
        };
      });
      assert(
        edited.given === 0.8 &&
          edited.sideId === start.id &&
          edited.colour === '#c0102a' &&
          edited.offset.angle === 0.31 &&
          edited.offset.dist === 29,
        'in-place edit preserves identity, styles and label position: ' + JSON.stringify(edited)
      );
      await page.evaluate(() => window.HyperFig.undo());
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
        )) === 1.0,
        'undo restores prior GTRI data'
      );
      await page.evaluate(() => window.HyperFig.redo());
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
        )) === 0.8,
        'redo restores edited GTRI data'
      );
      await page.evaluate((saved) => HyperFigApp.loadScene(saved), edited.saved);
      const moved = await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri'),
          side = fr.state.objects.find((o) => o.partKey === 'side0');
        c.transform = gtriTranslate(H.C(), H.C(0.18, 0.07));
        fr.render();
        return {
          id: side.id,
          angle: c.solution.quantities[0],
          dist: measureData(fr.state.objects.find((o) => o.partKey === 'measure-side0')).value,
          transform: c.transform,
          parts: fr.state.objects.filter((o) => o.groupId === c.id).length,
        };
      });
      assert(
        moved.id === start.id &&
          Math.abs(moved.dist - edited.dist) < 1e-7 &&
          moved.transform.b.x === 0.18 &&
          moved.transform.b.y === 0.07,
        'rigid isometry updates the whole group without changing measurements'
      );
      const restored = await page.evaluate(
        () => window.HyperFig.state.objects.find((o) => o.type === 'gtri').solution.quantities[0]
      );
      assert(restored === 0.8, 'JSON restores the edited GTRI solution index and data');
      await page.evaluate(() => {
        const fr = window.HyperFig,
          c = fr.state.objects.find((o) => o.type === 'gtri');
        fr.state.view.model = 'disk';
        fitView();
        fr.render();
        exportPrefs.boundary = false;
      });
      const pdf = await page.evaluate(() => {
        window.confirm = () => false;
        exportPrefs.boundary = false;
        return makeTikZSources({
          output: 'standalone',
          macros: 'inline',
          size: 'natural',
          boundary: false,
          margin: '2mm',
        }).tex;
      });
      if (latexCheck.status === 0) compileTikZ('hyperfig-gtri-disk-natural', pdf, true);
      for (const model of ['klein', 'halfplane']) {
        const result = await page.evaluate((model) => {
          const fr = window.HyperFig;
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            natural: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            cropped: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
          };
        }, model);
        assert(result.model === model, 'model switch');
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-gtri-' + model + '-natural', result.natural, true);
          compileTikZ('hyperfig-gtri-' + model + '-cropped', result.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('a placed UUU exports only its drawn geometry with decimal standard-triangle labels', async () => {
    const { browser, page, errors } = await launch();
    try {
      const setup = await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        gtriPlace(
          {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.render();
        setTool('generalizedTriangle');
        const c = fr.state.objects.find((o) => o.type === 'gtri'),
          children = fr.state.objects.filter((o) => o.groupId === c.id),
          items = fr.exportItems(),
          perp = children.find((o) => o.partKey === 'measure-perp0');
        return {
          children: children.map((o) => ({
            type: o.type,
            key: o.partKey,
            visible: o.visible,
            label: o.label,
            style: o.style,
          })),
          points: items.filter((i) => i.kind === 'point').length,
          nameBoxes: items.filter((i) => i.kind === 'label' && !i.annotation).length,
          construction: items.filter((i) => i.kind === 'geodesic').map((i) => i.styleName),
          label: measureText(perp, measureData(perp)),
          tex: annotationItems(perp, 'disk', true).at(-1).text,
          patterns: document.querySelectorAll('#gtFields [data-gt-mode]').length,
          idealBoxes: document.querySelectorAll('#gtFields input[type=checkbox]').length,
          caption: fr.exportTikZ().includes('Generalized triangle UUU'),
          tikz: fr.exportTikZ(),
          full: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          cropped: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: false,
            margin: '2mm',
          }).tex,
        };
      });
      assert(
        setup.children.filter((o) => o.type === 'point').every((o) => !o.visible && !o.label),
        'GTRI helper points are hidden and unnamed'
      );
      assert(
        setup.points === 0 && setup.nameBoxes === 0 && !setup.caption,
        'export has no helper dots, name boxes or controller caption: ' + JSON.stringify(setup)
      );
      assert(
        setup.children
          .filter((o) => o.type === 'geodesic')
          .every((o) => o.style === 'construction') &&
          setup.construction.length === 6 &&
          setup.construction.every((x) => x === 'construction'),
        'all carrier and perpendicular geodesics retain construction style'
      );
      assert(
        (
          setup.tikz
            .split('\\begin{document}')
            .at(-1)
            .match(/^\s*\\(?:hypGeodesic|draw\[hypGeodesicStyle,)/gm) || []
        ).length === 6,
        'TikZ keeps all six construction geodesics, using resolved carriers when fragile'
      );
      assert(
        setup.label === 'α = 0.90' && setup.tex === '$\\alpha = 0.90$',
        `decimal UUU vertex label: ${setup.label} / ${setup.tex}`
      );
      assert(
        !setup.tikz.includes('s(d') &&
          !setup.tikz.includes('s(s') &&
          !setup.tikz.includes('Generalized triangle UUU'),
        'generic measurement names and controller text stay out of TikZ'
      );
      assert(
        setup.patterns === 6 && setup.idealBoxes === 0,
        'six angle/distance buttons and no ideal-checkbox duplication'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-gtri-uuu-round46-full', setup.full, true);
        compileTikZ('hyperfig-gtri-uuu-round46-cropped', setup.cropped, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('isometry copies follow sources and parameters, detach, move freely, save and undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      const initial = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.12, 0.08)),
          B = fr.constructPoint(H.C(0.38, 0.16)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          poly = fr.newObject('polygon', {
            parents: [A.id, B.id, fr.constructPoint(H.C(0.05, 0.35)).id],
          }),
          text = fr.newObject('text', {
            parents: [],
            x: H.Num(-0.2),
            y: H.Num(0.1),
            text: 'linked',
            math: false,
          }),
          measure = fr.newObject('measure', {
            parents: [A.id, B.id],
            mode: 'distance',
            show: true,
            style: 'measurement',
          }),
          tiling = fr.newObject('triangleTiling', {
            parents: [],
            p: 2,
            q: 3,
            r: 7,
            layers: 1,
            draw: 'both',
            colouring: 'checkerboard',
            shadeABC: false,
          }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.parseExpr('acosh(2)'),
            label: 'T',
          }),
          config = {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          placed = gtriPlace(config, { x: 0, y: 0 });
        if (!placed.ok) throw Error(placed.error);
        const tri = fr.state.objects.find((o) => o.type === 'gtri'),
          ids = [A.id, B.id, g.id, poly.id, text.id, measure.id, tiling.id, tri.id],
          before = snapshot(),
          made = applySelection(ids, iso.id, 'copy', 3, before);
        fr.render();
        return {
          A: A.id,
          B: B.id,
          g: g.id,
          poly: poly.id,
          text: text.id,
          measure: measure.id,
          tiling: tiling.id,
          tri: tri.id,
          iso: iso.id,
          made,
          count: fr.state.objects.filter((o) => o.type === 'image').length,
          sourceCount: applySourceIds(ids).length,
          labels: made
            .filter((id) => objectById(id).sourceType === 'point')
            .map((id) => objectById(id).label),
          tilingImages: made.filter((id) => objectById(id).sourceType === 'triangleTiling').length,
          measureImages: made.filter((id) => objectById(id).sourceType === 'measure').length,
        };
      });
      assert(
        initial.made.length === initial.sourceCount * 3 &&
          initial.count === initial.sourceCount * 3,
        'three copies of the mixed selection: ' + JSON.stringify(initial)
      );
      assert(
        initial.labels.includes('A′') &&
          initial.labels.includes('A″') &&
          initial.labels.includes('A‴'),
        'prime labels on successive copies: ' + JSON.stringify(initial.labels)
      );
      assert(
        initial.tilingImages === 3 && initial.measureImages >= 3,
        'tilings and measurements are linked images too: ' + JSON.stringify(initial)
      );
      const updated = await page.evaluate(({ A, iso, made }) => {
        const fr = window.HyperFig,
          a = objectById(A);
        a.x = H.Num(0.18);
        fr.render();
        const isoObj = objectById(iso),
          image = made.find(
            (id) => objectById(id).sourceType === 'point' && objectById(id).label === 'A′'
          ),
          afterSource = HyperFig.resolve(image).point,
          expected = ISO.apply(
            resolve(iso).transform,
            objectById(A).point ? pointValue(objectById(A)) : HyperFig.resolve(A).point
          );
        isoObj.distance = H.parseExpr('acosh(3)');
        fr.render();
        const afterParameter = HyperFig.resolve(image).point,
          expectedParameter = ISO.apply(resolve(iso).transform, pointValue(objectById(A)));
        const detachedBefore = HyperFig.resolve(image).point,
          [detached] = detachImages([image]);
        a.x = H.Num(0.25);
        fr.render();
        return {
          image,
          detached,
          afterSource,
          expected,
          afterParameter,
          expectedParameter,
          detachedBefore,
          detachedAfter: HyperFig.resolve(detached).point,
        };
      }, initial);
      const near = (a, b, msg) => close(H.abs(H.sub(a, b)), 0, 2e-7, msg);
      // Coordinates cross the Node/browser boundary as plain points.
      assert(
        Math.abs(updated.afterSource.x - updated.expected.x) < 2e-7 &&
          Math.abs(updated.afterSource.y - updated.expected.y) < 2e-7,
        'image follows original edit'
      );
      assert(
        Math.abs(updated.afterParameter.x - updated.expectedParameter.x) < 2e-7 &&
          Math.abs(updated.afterParameter.y - updated.expectedParameter.y) < 2e-7,
        'image follows isometry edit'
      );
      assert(
        Math.abs(updated.detachedBefore.x - updated.detachedAfter.x) < 1e-12 &&
          Math.abs(updated.detachedBefore.y - updated.detachedAfter.y) < 1e-12,
        'detach is independent of original'
      );
      const moved = await page.evaluate(({ A, g, iso }) => {
        const before = JSON.stringify(objectById(g)),
          transform = resolve(iso).transform,
          source = pointValue(objectById(A));
        applySelection([A, g], iso, 'move', 1);
        const after = pointValue(objectById(A)),
          expected = ISO.apply(transform, source);
        return {
          after,
          expected,
          sameDefinition: before === JSON.stringify(objectById(g)),
          message: document.getElementById('toolInstruction').textContent,
          saved: saveText(),
        };
      }, initial);
      assert(
        Math.abs(moved.after.x - moved.expected.x) < 2e-7 &&
          Math.abs(moved.after.y - moved.expected.y) < 2e-7 &&
          moved.sameDefinition &&
          /constrained/.test(moved.message),
        'Move only edits free objects and reports constraints'
      );
      const persisted = await page.evaluate((saved) => {
        HyperFigApp.loadScene(saved);
        return {
          defs: HyperFig.state.objects.filter((o) => o.type === 'isometry').map((o) => o.mode),
          images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
          detached: HyperFig.state.objects.some((o) => o.staticPoint && !o.isometryId),
        };
      }, moved.saved);
      assert(
        persisted.defs.includes('translate') && persisted.images > 0 && persisted.detached,
        'save/load keeps definitions, linked images and detached geometry'
      );
      const undone = await page.evaluate(({ A, iso }) => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'image').length;
        applySelection([A], iso, 'copy', 1);
        HyperFig.undo();
        return { before, after: HyperFig.state.objects.filter((o) => o.type === 'image').length };
      }, initial);
      assert(undone.before === undone.after, 'one undo removes the application as one operation');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('the saved-isometry selector applies linked powers and mixed exports compile in all models', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        renderCache.clear();
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.1, 0.15)),
          B = fr.constructPoint(H.C(0.4, -0.1)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.parseExpr('acosh(2)'),
            label: 'Selector translation',
          });
        fr.newObject('text', { parents: [], x: H.Num(-0.15), y: H.Num(0.2), text: 'test' });
        gtriPlace(
          {
            variant: 'UUU',
            base: 'UUU',
            crossed: false,
            ideal: [],
            internal: 'UUU',
            given: gtriDefault('UUU'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        fr.selected = new Set([A.id, fr.state.objects.find((o) => o.type === 'gtri').id]);
        window.__isoTest = { A: A.id, g: g.id, iso: iso.id };
      });
      await page.keyboard.press('i');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
      );
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.evaluate(() => {
        const data = window.__isoTest;
        isoApplyId = data.iso;
        renderIsometryApplyChoices();
      });
      await page.fill('#isoApplyCopies', '2');
      await page.click('#isoApplyNow');
      const out = await page.evaluate(() => {
        const defs = HyperFig.state.objects.filter((o) => o.type === 'isometry'),
          images = HyperFig.state.objects.filter((o) => o.type === 'image');
        HyperFig.fitView();
        return {
          names: defs.map((o) => o.label),
          count: images.length,
          powers: images.map((o) => o.power),
        };
      });
      assert(
        out.names.includes('Selector translation') &&
          out.count > 2 &&
          new Set(out.powers).size === 2 &&
          out.powers.every((x) => x === 1 || x === 2),
        'selector applies two linked powers, including GTRI parts: ' + JSON.stringify(out)
      );
      for (const model of ['disk', 'klein', 'halfplane']) {
        const result = await page.evaluate((model) => {
          window.confirm = () => false;
          const fr = window.HyperFig;
          fr.state.view.model = model;
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            full: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            cropped: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            svg: exportSVG(),
          };
        }, model);
        assert(
          result.model === model && result.svg.includes('data-generator="HyperFig 0.9.0"'),
          'SVG export in ' + model
        );
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-isometry-' + model + '-full', result.full, true);
          compileTikZ('hyperfig-isometry-' + model + '-cropped', result.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('coordinate grids construct, follow references, transform, undo, load and export in every model', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#gridMode', 'polar');
      await page.fill('#gridSpace', 'acosh(2)');
      await page.fill('#gridN', '2');
      await page.fill('#gridK', '6');
      await page.fill('#gridStart', 'pi/6');
      await page.mouse.click(390, 280);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const polar = await page.evaluate(() => {
        const fr = window.HyperFig,
          g = fr.state.objects.find((o) => o.type === 'coordinateGrid'),
          initial = resolve(g.id).items.length,
          parent = objectById(g.parents[0]);
        parent.x = H.Num(0.13);
        parent.y = H.Num(-0.07);
        fr.render();
        fr.updateInspector();
        return {
          id: g.id,
          parent: parent.id,
          initial,
          circles: resolve(g.id).items.filter((x) => x.kind === 'circle').length,
          geodesics: resolve(g.id).items.filter((x) => x.kind === 'geodesic').length,
          centre: gridResolve(g).center,
          style: g.style,
          inspector: document.getElementById('inspector').textContent,
        };
      });
      assert(
        polar.initial === 8 &&
          polar.circles === 2 &&
          polar.geodesics === 6 &&
          Math.abs(polar.centre.x - 0.13) < 1e-9 &&
          Math.abs(polar.centre.y + 0.07) < 1e-9,
        'polar object follows its centre: ' + JSON.stringify(polar)
      );
      assert(
        polar.style === 'construction' && polar.inspector.includes('Radius step'),
        'construction style and inspector editing'
      );
      const rest = await page.evaluate((polar) => {
        const fr = window.HyperFig,
          A = objectById(polar.parent),
          B = fr.constructPoint(H.C(0.4, 0.2)),
          axis = fr.newObject('geodesic', { parents: [A.id, B.id] });
        $('gridMode').value = 'fermi';
        $('gridSpace').value = '0.4';
        $('gridSecond').value = '0.5';
        $('gridN').value = '1';
        $('gridK').value = '1';
        const fermi = addCoordinateGrid('fermi', [axis.id]),
          ideal = fr.constructPoint(H.C(1, 0), true);
        $('gridMode').value = 'horocyclic';
        $('gridN').value = '2';
        $('gridK').value = '1';
        const horo = addCoordinateGrid('horocyclic', [ideal.id]);
        fermi.axisMain = true;
        horo.axisMain = true;
        const iso = fr.newObject('isometry', {
            parents: [axis.id],
            mode: 'translate',
            distance: H.parseExpr('0.4'),
            label: 'grid move',
          }),
          before = snapshot(),
          images = applySelection([fermi.id, horo.id], iso.id, 'copy', 1, before);
        fr.render();
        return {
          axis: axis.id,
          fermi: fermi.id,
          horo: horo.id,
          iso: iso.id,
          images,
          fermiItems: resolve(fermi.id).items.length,
          horoItems: resolve(horo.id).items.length,
          imageKinds: images.map((id) => resolve(id).kind),
          branches: images.map((id) => samplesFor(resolve(id)).length),
          main: coordinateGridExportItems(fermi, resolve(fermi.id), 'disk').filter(
            (x) => x.styleName === 'main'
          ).length,
          saved: saveText(),
        };
      }, polar);
      assert(
        rest.fermiItems === 6 &&
          rest.horoItems === 8 &&
          rest.branches.every((x) => x > 0) &&
          rest.imageKinds.every((x) => x === 'paths'),
        'Fermi, horocyclic and isometry-image geometry: ' + JSON.stringify(rest)
      );
      assert(rest.main > 0, 'axis/base uses main style when selected');
      await page.evaluate((saved) => {
        HyperFigApp.loadScene(saved);
      }, rest.saved);
      const undone = await page.evaluate(({ fermi, horo }) => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'coordinateGrid').length;
        applySelection(
          [fermi, horo],
          objectById ? HyperFig.state.objects.find((o) => o.type === 'isometry').id : null,
          'copy',
          1
        );
        HyperFig.undo();
        return {
          before,
          after: HyperFig.state.objects.filter((o) => o.type === 'coordinateGrid').length,
        };
      }, rest);
      assert(undone.before === 3 && undone.after === 3, 'grid scene load and one-step undo');
      for (const model of ['disk', 'klein', 'halfplane']) {
        const out = await page.evaluate((model) => {
          window.confirm = () => false;
          const fr = window.HyperFig;
          fr.state.view.model = model;
          fitView();
          fr.render();
          return {
            model: fr.state.view.model,
            full: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            cropped: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            svg: exportSVG(),
          };
        }, model);
        assert(
          (out.model === model && out.svg.includes('coordinateGrid')) || out.full.length > 0,
          'grid export in ' + model
        );
        if (latexCheck.status === 0) {
          compileTikZ('hyperfig-coordinate-grid-' + model + '-full', out.full, true);
          compileTikZ('hyperfig-coordinate-grid-' + model + '-cropped', out.cropped, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('fig-purple UI passes contrast checks, keeps scene JSON stable and exports deterministically', async () => {
    const hex = (s) => /^#[0-9a-f]{6}$/i.test(s.trim()),
      channel = (h) => parseInt(h, 16) / 255,
      lum = (h) => {
        const c = [channel(h.slice(1, 3)), channel(h.slice(3, 5)), channel(h.slice(5, 7))].map(
          (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
        );
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      },
      ratio = (a, b) => {
        const x = lum(a),
          y = lum(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      };
    const { browser, page, errors } = await launch();
    try {
      for (const file of ['hyperfig.html', 'hypertrig.html', 'docs.html']) {
        await page.goto('file://' + path.join(root, file));
        for (const theme of ['light', 'dark']) {
          const values = await page.evaluate((theme) => {
            if (window.HyperFig) {
              HyperFig.state.theme = theme;
              HyperFig.syncUI();
            } else document.documentElement.dataset.theme = theme;
            const css = getComputedStyle(document.documentElement);
            const read = (k) => css.getPropertyValue(k).trim();
            return {
              accent: read('--accent'),
              sel: read('--sel'),
              primaryBg: read('--primary-bg'),
              primaryInk: read('--primary-ink'),
              selection: read('--selection'),
              styleAccent: read('--style-accent'),
              drawAccent: read('--draw-accent'),
            };
          }, theme);
          for (const key of ['accent', 'sel', 'primaryBg', 'primaryInk'])
            assert(hex(values[key]), `${file} ${theme} invalid ${key}: ${values[key]}`);
          assert(
            values.accent === (theme === 'light' ? '#6B2D5C' : '#E1A6D0'),
            `${file} ${theme} accent`
          );
          assert(
            ratio(values.accent, values.sel) >= 4.5 &&
              ratio(values.primaryInk, values.primaryBg) >= 4.5,
            `${file} ${theme} contrast: ${JSON.stringify(values)}`
          );
          if (file === 'hyperfig.html')
            assert(
              ratio(values.selection, theme === 'light' ? '#ffffff' : '#20242a') >= 4.5 &&
                values.styleAccent === (theme === 'light' ? '#1769aa' : '#67b7ed'),
              'selection and drawing accent unchanged'
            );
          if (file === 'hypertrig.html')
            assert(
              values.drawAccent === (theme === 'light' ? '#1769aa' : '#67b7ed'),
              'HyperTrig drawings do not inherit the UI accent'
            );
        }
      }
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      const old = spawnSync('git', ['show', 'af15b00:index.html'], {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 2 * 1024 * 1024,
      });
      assert(old.status === 0, old.stderr);
      fs.mkdirSync(path.join(root, '.scratch'), { recursive: true });
      const baseline = path.join(root, '.scratch', 'round48-before-hyperfig.html');
      fs.writeFileSync(baseline, old.stdout);
      const draw = async (file) => {
        await page.goto('file://' + file);
        await page.waitForFunction(() => window.HyperFig);
        return page.evaluate(() => {
          document.getElementById('canvasWrap').style.cssText =
            'position:fixed;left:-10000px;top:0;width:458px;height:495.453125px;visibility:hidden;pointer-events:none;';
          const fr = window.HyperFig,
            A = fr.constructPoint(H.C(-0.25, 0.2)),
            B = fr.constructPoint(H.C(0.4, -0.1)),
            g = fr.newObject('geodesic', { parents: [A.id, B.id] });
          fr.newObject('circle', {
            parents: [A.id],
            mode: 'radius',
            radius: H.parseExpr('log(2)'),
          });
          fr.newObject('polygon', { parents: [A.id, B.id, fr.constructPoint(H.C(0.1, 0.45)).id] });
          for (const [k, c] of Object.entries({
            main: '#20242a',
            construction: '#7a828c',
            accent: '#1769aa',
            measure: '#a33a16',
            measurement: '#a33a16',
          }))
            fr.state.styles.styles[k].color = c;
          fr.state.view.model = 'disk';
          fr.render();
          fitView();
          window.confirm = () => false;
          const state = saveText(),
            scene = () => {
              HyperFigApp.loadScene(state);
              fr.state.view.model = 'disk';
              fr.render();
              return { tikz: fr.exportTikZ(), svg: fr.exportSVG(), state: saveText() };
            };
          return [scene(), scene()];
        });
      };
      const before = await draw(baseline),
        after = await draw(path.join(root, 'hyperfig.html')),
        stableScene = (text) => {
          const scene = JSON.parse(text);
          delete scene.styles;
          delete scene.parameters;
          delete scene.valueLabels;
          delete scene.latex;
          return JSON.stringify(scene);
        };
      assert(
        stableScene(after[0].state) === stableScene(before[0].state),
        'core scene JSON changed beyond the established newer defaults'
      );
      assert(
        after[0].tikz === after[1].tikz && after[0].svg === after[1].svg,
        'repeated exports remain deterministic'
      );
      assert(
        after[0].svg.includes(' A') && after[0].tikz.includes('arc[radius='),
        'Round 84 intentionally replaces polygonal strokes with exact arcs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('measurement sources never paint and generalized-triangle arcs stay inside plain and crossed figures', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const variant of ['IUU', '×IUU']) {
        const out = await page.evaluate((variant) => {
          renderCache.clear();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.theme = 'dark';
          gtriPlace(
            {
              variant,
              base: 'IUU',
              crossed: variant.startsWith('×'),
              ideal: [],
              internal: 'IUU',
              given: gtriDefault(variant),
              solutionIndex: 0,
            },
            { x: 0, y: 0 }
          );
          fr.selected = new Set([fr.state.objects.find((o) => o.type === 'gtri').id]);
          fr.render();
          const angle = fr.state.objects.find((o) => o.partKey === 'angle0'),
            d = measureData(angle),
            at = d.at,
            mid = d.arc[0][Math.floor(d.arc[0].length / 2)],
            area = fr.state.objects.find((o) => o.partKey === 'area'),
            points = area ? resolve(area.id).points : [],
            center = points.reduce((q, z) => H.add(q, H.scale(z, 1 / points.length)), H.C()),
            labels = [...document.querySelectorAll('.measure-label')].map((e) => {
              const s = getComputedStyle(e);
              return { visibility: s.visibility, stroke: s.stroke };
            });
          window.confirm = () => false;
          const svg = fr.exportSVG();
          return {
            dot: H.dot(H.sub(mid, at), H.sub(center, at)),
            labels,
            svg,
            hidden: [
              ...new DOMParser()
                .parseFromString(svg, 'image/svg+xml')
                .querySelectorAll('.measure-label'),
            ].every((e) => e.style.visibility === 'hidden' && e.style.stroke === 'none'),
            u: H.unit(H.sub(center, at)),
            value: d.value,
            expected: angle.gtriValue,
          };
        }, variant);
        assert(
          out.dot > 0,
          `${variant}: angle arc goes outside the figure: ${JSON.stringify(out)}`
        );
        assert(
          out.labels.length > 0 &&
            out.labels.every((x) => x.visibility === 'hidden' && x.stroke === 'none'),
          'hidden source labels do not paint a halo: ' + JSON.stringify(out.labels)
        );
        assert(out.hidden, 'hidden source is also disabled in SVG export');
        close(out.value, out.expected, 1e-12, variant + ' measurement value');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Ctrl+A selects visible unlocked objects, Escape clears, and text-input selection is unchanged', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          C = fr.constructPoint(H.C(0.5, 0.1)),
          D = fr.constructPoint(H.C(-0.3, -0.2));
        A.label = 'A';
        A.visible = false;
        B.layer = 'Locked';
        C.layer = 'Layer 1';
        D.layer = 'Layer 1';
        fr.state.layers.push({ name: 'Locked', visible: true, locked: true });
        fr.state.objects.find((o) => o.id === B.id).layer = 'Locked';
        window.__selectionIds = { A: A.id, B: B.id, C: C.id, D: D.id };
        document.activeElement.blur();
      });
      await page.keyboard.press('Control+a');
      const selected = await page.evaluate(() => ({
        ids: [...HyperFig.selected],
        native: document.getSelection().toString(),
      }));
      assert(
        selected.ids.length === 2 &&
          selected.ids.includes(await page.evaluate(() => window.__selectionIds.C)) &&
          selected.ids.includes(await page.evaluate(() => window.__selectionIds.D)) &&
          !selected.ids.includes(await page.evaluate(() => window.__selectionIds.A)) &&
          !selected.ids.includes(await page.evaluate(() => window.__selectionIds.B)),
        'Ctrl+A includes visible unlocked objects only: ' + JSON.stringify(selected)
      );
      assert(selected.native === '', 'browser select-all is prevented on the scene');
      await page.keyboard.press('Escape');
      assert(await page.evaluate(() => HyperFig.selected.size === 0), 'Escape clears selection');
      await page.focus('#sceneName');
      await page.keyboard.press('Control+a');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('sceneName').selectionStart === 0 &&
            document.getElementById('sceneName').selectionEnd ===
              document.getElementById('sceneName').value.length
        ),
        'Ctrl+A in a text field retains native behaviour'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('isometry rows preview safely and the selector and context submenu use saved definitions', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const ids = await page.evaluate(() => {
        const fr = window.HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          iso = fr.newObject('isometry', {
            parents: [g.id],
            mode: 'translate',
            distance: H.Num(0.4),
            label: 'T saved',
          });
        fr.selected = new Set([A.id]);
        fr.render();
        showTab('isometries');
        window.confirm = () => false;
        return { A: A.id, g: g.id, iso: iso.id };
      });
      assert(
        (await page.locator('.isometry-description').textContent()).includes(
          'geodesic through A and B'
        ),
        'row uses human reference names'
      );
      await page.locator('.isometry-row').hover();
      assert(
        (await page.locator('#selectionLayer [data-isometry-preview]').count()) > 0,
        'hover draws a transform preview'
      );
      assert(
        await page.evaluate(() => !exportSVG().includes('data-isometry-preview')),
        'selection-only preview does not export'
      );
      await page.mouse.move(500, 100);
      await page.keyboard.press('i');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
      );
      await page.click(`[data-iso-apply-id="${ids.iso}"]`);
      await page.click('#isoApplyNow');
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'image').length === 1
        ),
        'apply from selector'
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set();
        setTool('applyIsometry');
      });
      await page.click(`[data-iso-apply-id="${ids.iso}"]`);
      const pt = await page.evaluate((id) => {
        const p = toScreen(resolve(id).point),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: p.x + r.left, y: p.y + r.top };
      }, ids.A);
      await page.mouse.click(pt.x, pt.y);
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'image').length === 2 &&
            HyperFig.selected.size === 0 &&
            document.getElementById('toolStrip').dataset.tool === 'applyIsometry'
        ),
        'no-selection mode applies one clicked object and stays ready'
      );
      await page.evaluate((id) => {
        setTool('select');
        HyperFig.selected = new Set([id]);
        openContextMenu(350, 180, [id]);
      }, ids.A);
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Apply isometry' }).hover();
      await page.waitForTimeout(230);
      const entries = await page.locator('.ctx-submenu .ctx-item').allTextContents();
      assert(
        entries.some((x) => x.includes('T saved')) && entries.includes('New isometry'),
        'context menu lists saved isometries and New isometry: ' + JSON.stringify(entries)
      );
      await page
        .locator('.ctx-submenu .ctx-item')
        .getByText('New isometry', { exact: true })
        .click();
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'newIsometry',
        'context New isometry opens the step creator'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('generated toolbar icons are actually rendered and model glyphs stay geometrically distinct', async () => {
    const generated = spawnSync(process.execPath, ['scripts/generate-icons.mjs', '--check'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120000,
    });
    assert(generated.status === 0, generated.stderr || generated.stdout);
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const canonical = (body) =>
          new DOMParser().parseFromString(
            `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`,
            'image/svg+xml'
          ).documentElement.innerHTML;
        const mismatches = Object.entries(GENERATED_ICONS)
          .filter(([key, body]) => {
            if (!TOOLS.some(([id]) => id === key)) return false;
            const icon = document.querySelector(`[data-tool="${key}"] svg`);
            return !icon || canonical(icon.innerHTML) !== canonical(body);
          })
          .map(([key]) => key);
        const read = (id) =>
          [...document.querySelectorAll(`#${id} path.st`)].map((e) => e.getAttribute('d'));
        return {
          mismatches,
          disk: read('modelDisk'),
          klein: read('modelKlein'),
          half: [...document.querySelectorAll('#modelHalf path')]
            .filter((e) => !e.getAttribute('d').includes('h12.4'))
            .map((e) => e.getAttribute('d')),
        };
      });
      assert(
        !out.mismatches.length,
        'rendered icons differ from their generated definitions: ' + out.mismatches.join(', ')
      );
      const coords = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0])),
        pairs = (d) => {
          const n = coords(d),
            out = [];
          for (let i = 0; i < n.length; i += 2) out.push([n[i], n[i + 1]]);
          return out;
        };
      const deviation = (d, chord = false) => {
        const p = pairs(d),
          a = p[0],
          b = p.at(-1),
          dx = b[0] - a[0],
          dy = b[1] - a[1];
        return Math.max(
          ...p.map((q) => Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / Math.hypot(dx, dy))
        );
      };
      for (const d of out.disk)
        assert(deviation(d) > 0.3, 'Disk geodesic must be visibly curved at 18 px: ' + d);
      for (const d of out.klein)
        assert(deviation(d) < 0.02, 'Klein icon is not a straight chord: ' + d);
      assert(
        out.half.length === 2 &&
          out.half.every((d) => !d.includes('Infinity') && !d.includes('NaN')),
        'finite half-plane glyphs'
      );
      for (const d of out.half) {
        const p = pairs(d);
        assert(
          p.some(([x, y]) => Math.abs(y - 12) < 0.11),
          'half-plane arc meets the drawn axis: ' + d
        );
        assert(
          new Set(p.map(([x]) => x.toFixed(2))).size > 3 && Math.min(...p.map(([x, y]) => y)) < 11,
          'half-plane geodesic is a visible semicircle, not a vertical ray: ' + d
        );
      }
      await page.goto('file://' + path.join(root, 'docs.html'));
      const review = await page.evaluate(() => ({
        cards: [...document.querySelectorAll('#tools-icons .icon-card')].every((card) => {
          const icons = card.querySelectorAll('.tool-icon');
          return (
            icons.length === 2 &&
            icons[0].getBoundingClientRect().width === 18 &&
            icons[1].getBoundingClientRect().width === 64
          );
        }),
        models: [...document.querySelectorAll('.model-icon-compare svg')].map((svg) => ({
          width: svg.getBoundingClientRect().width,
          main: [...svg.querySelectorAll('path.st:not(.thin)')].map(
            (path) => getComputedStyle(path).strokeWidth
          ),
        })),
      }));
      assert(review.cards, 'docs review sheet pairs 18 px and 64 px icons');
      assert(
        review.models.length === 3 &&
          review.models.every(
            (m) =>
              m.width === 18 && m.main.length === 2 && m.main.every((w) => parseFloat(w) >= 1.3)
          ),
        'all three model icons have two main-weight strokes at 18 px: ' +
          JSON.stringify(review.models)
      );
      const bounded = await page
        .locator('#tools-icons svg.tool-icon:not(.large-icon)')
        .evaluateAll((svgs) =>
          svgs.flatMap((svg) => {
            const width = svg.getBoundingClientRect().width;
            return [...svg.children].flatMap((child) => {
              const b = child.getBBox(),
                style = getComputedStyle(child),
                padding = style.stroke === 'none' ? 0 : (parseFloat(style.strokeWidth) || 0) / 2;
              if (width !== 18) return [['bad-width', width]];
              if (child.getBoundingClientRect().width === 0) return [];
              return b.x - padding >= 0.4 &&
                b.y - padding >= 0.4 &&
                b.x + b.width + padding <= 15.6 &&
                b.y + b.height + padding <= 15.6
                ? []
                : [
                    [
                      svg.closest('.icon-card').textContent,
                      child.outerHTML,
                      b.x - padding,
                      b.y - padding,
                      b.x + b.width + padding,
                      b.y + b.height + padding,
                    ],
                  ];
            });
          })
        );
      assert(
        !bounded.length,
        'every icon stroke has padding at the real 18 px size: ' + JSON.stringify(bounded)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('ideal-point tools snap to the boundary and horocyclic defaults use the disk centre', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const canvasPoint = async (z, inset = 0) =>
        page.evaluate(
          ([z, inset]) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(H.C(...z));
            return { x: r.left + p.x - inset, y: r.top + p.y };
          },
          [z, inset]
        );
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => {
        setToolOptionsOpen(true);
        fitView();
      });
      await page.selectOption('#gridMode', 'horocyclic');
      await waitForInteraction(page);
      let pt = await canvasPoint([1, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => steps.length === 1 && objectById(steps[0])?.ideal);
      const first = await page.evaluate(() => ({
        ideal: objectById(steps[0]).ideal,
        abs: H.abs(resolve(steps[0]).point),
        hint: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        first.ideal && Math.abs(first.abs - 1) < 1e-10,
        'exact boundary click creates an ideal point: ' + JSON.stringify(first)
      );
      assert(
        first.hint ===
          'Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.',
        'next-click instruction: ' + first.hint
      );
      pt = await canvasPoint([1, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const grid = await page.evaluate(() => {
        const fr = window.HyperFig,
          g = fr.state.objects.find((o) => o.type === 'coordinateGrid'),
          p = objectById(g.parents[0]),
          r = resolve(g.id),
          finite = (z) => z && Number.isFinite(z.x) && Number.isFinite(z.y);
        return {
          parents: g.parents,
          ideal: p.ideal,
          base: r.level,
          horocycles: r.items.filter((item) => item.kind === 'horocycle').length,
          geodesics: r.items.filter((item) => item.kind === 'geodesic').length,
          finite: r.items.every((item) =>
            item.kind === 'horocycle'
              ? finite(item.horocycle.center) && Number.isFinite(item.horocycle.radius)
              : item.kind === 'geodesic'
                ? item.geo.endpoints.every(finite)
                : true
          ),
        };
      });
      assert(
        grid.parents.length === 1 &&
          grid.ideal &&
          grid.finite &&
          grid.horocycles > 0 &&
          grid.geodesics > 0,
        'two exact right-edge clicks produce finite horocycles and geodesics through the centre: ' +
          JSON.stringify(grid)
      );
      await page.evaluate(() => {
        setTool('horocycle');
        fitView();
      });
      await waitForInteraction(page);
      pt = await canvasPoint([1, 0], 3);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => steps.length === 1 && objectById(steps[0])?.ideal);
      pt = await canvasPoint([0, 0]);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'horocycle'));
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'horocycle'),
            h = resolve(o.id).horocycle;
          return (
            objectById(o.parents[0]).ideal &&
            Number.isFinite(h.center.x) &&
            Number.isFinite(h.center.y) &&
            Number.isFinite(h.radius)
          );
        }),
        'plain horocycle also accepts the nearby ideal point and a finite base point'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('HyperFig globals preserve HyperDraw aliases, old JSON tags load, and new saves and SVG exports say HyperFig', async () => {
    const { browser, page, errors } = await launch();
    try {
      const result = await page.evaluate(() => {
        if (window.HyperDraw !== window.HyperFig || window.HyperDrawApp !== window.HyperFigApp)
          throw Error('legacy JS globals are not aliases');
        HyperFig.constructPoint({ x: 0, y: 0 }, false, true);
        const legacy = window.HyperFigApp.getScene();
        legacy.format = 'HyperDraw';
        legacy.app = 'HyperDraw';
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        legacy.format = 'HyperFig';
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const saved = JSON.parse(saveText());
        return {
          savedFormat: saved.format,
          savedApp: saved.app,
          svg: window.HyperFig.exportSVG(),
          tex: window.HyperFig.exportTikZ(),
          title: document.title,
          header: document.querySelector('.brand').textContent,
        };
      });
      assert(
        result.savedFormat === 'HyperFig' && result.savedApp === 'HyperFig',
        'new scene tags: ' + result.savedFormat + ' / ' + result.savedApp
      );
      assert(
        result.title.includes('HyperFig') && result.header === 'HyperFig',
        'renamed browser title/header'
      );
      assert(
        result.svg.includes('data-generator="HyperFig 0.9.0"') &&
          result.svg.includes('<metadata>Generated by HyperFig 0.9.0</metadata>'),
        'SVG application metadata missing'
      );
      assert(
        result.tex.includes('% HyperFig') &&
          (result.tex.includes('\\newcommand{\\hypPoint}') ||
            result.tex.includes('\\providecommand{\\hypPoint}')),
        'HyperFig export keeps hyp macros'
      );
      for (const output of [result.svg, result.tex])
        assert(!/HyperDraw|hyperdraw/i.test(output), 'legacy name leaked into an export');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('old HyperDraw localStorage keys migrate once to theme, boundary, margin, and TikZ choices', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        localStorage.removeItem('hyperfig.theme');
        localStorage.removeItem('hyperfig.exportOptions');
        localStorage.removeItem('hyperfig.tikzExport');
        localStorage.setItem('hyperdraw.theme', 'dark');
        localStorage.setItem(
          'hyperdraw.exportOptions',
          JSON.stringify({ boundary: false, margin: '3mm', svgMarginPx: 31 })
        );
        localStorage.setItem(
          'hyperdraw.tikzExport',
          JSON.stringify({ output: 'picture', macros: 'sty', size: 'width', width: '9cm' })
        );
      });
      await page.reload();
      await page.waitForTimeout(400);
      const migrated = await page.evaluate(() => ({
        oldKeys: ['hyperdraw.theme', 'hyperdraw.exportOptions', 'hyperdraw.tikzExport'].map((k) =>
          localStorage.getItem(k)
        ),
        theme: localStorage.getItem('hyperfig.theme'),
        exportOptions: JSON.parse(localStorage.getItem('hyperfig.exportOptions')),
        tikz: JSON.parse(localStorage.getItem('hyperfig.tikzExport')),
        stateTheme: window.HyperFig.state.theme,
      }));
      assert(
        migrated.oldKeys.every((v) => v === null),
        'legacy keys were not removed: ' + JSON.stringify(migrated.oldKeys)
      );
      assert(
        migrated.theme === 'dark' && migrated.stateTheme === 'dark',
        'old theme survived and applies'
      );
      assert(
        migrated.exportOptions.boundary === false &&
          migrated.exportOptions.margin === '3mm' &&
          migrated.exportOptions.svgMarginPx === 31,
        'boundary or margin migration failed'
      );
      await page.click('#menuBtn-export');
      await page.click('#tikzBtn');
      const options = await page.evaluate(() => ({
        output: tikzOutput.value,
        macros: tikzMacros.value,
        size: tikzSize.value,
        width: tikzWidth.value,
        boundary: tikzBoundary.checked,
        margin: tikzMargin.value,
      }));
      assert(
        options.output === 'picture' &&
          options.macros === 'sty' &&
          options.size === 'width' &&
          options.width === '9cm' &&
          !options.boundary &&
          options.margin === '3mm',
        'remembered export choices: ' + JSON.stringify(options)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('angle marks keep default and per-angle paper radii in SVG, natural and 8cm TikZ', async () => {
    const { browser, page, errors } = await launch();
    try {
      const scene = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          D = fr.constructPoint(H.C(0, 0.4)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          m = fr.newObject('measure', { parents: [g.id, h.id], mode: 'angle', show: true });
        fr.commit();
        fr.render();
        const capture = () => {
          const ann = annotationItems(m, 'disk', false).find((it) => it.kind === 'angleArc'),
            p = ann.points[0],
            v = ann.vertex,
            lp = annotationItems(m, 'disk', true).find((it) => it.kind === 'label').point;
          return {
            svgRadius: Math.hypot(p.x - v.x, p.y - v.y) * fr.state.view.scale,
            labelRadius: Math.hypot(lp.x - v.x, lp.y - v.y),
            natural: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            wide: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: true,
            }).tex,
          };
        };
        const initial = capture();
        m.arcRadius = 12;
        fr.commit();
        fr.render();
        return {
          initial,
          custom: capture(),
          saved: JSON.parse(saveText()).objects.find((o) => o.id === m.id).arcRadius,
        };
      });
      close(
        scene.initial.svgRadius,
        (0.2 * 3 * 96) / 2.54,
        1e-8,
        'default SVG radius is 6mm in CSS pixels'
      );
      close(
        scene.initial.labelRadius,
        0.2 + (9 * 2.54) / 72 / 3,
        1e-10,
        'default label gap follows the 6mm arc'
      );
      close(
        scene.custom.svgRadius,
        (0.4 * 3 * 96) / 2.54,
        1e-8,
        'custom SVG radius is 12mm in CSS pixels'
      );
      close(
        scene.custom.labelRadius,
        0.4 + (9 * 2.54) / 72 / 3,
        1e-10,
        'custom label gap follows the 12mm arc'
      );
      assert(scene.saved === 12, 'arcRadius is saved on the angle measurement');
      if (latexCheck.status === 0) {
        for (const [size, mm] of [
          ['default', 6],
          ['custom', 12],
        ]) {
          const src = size === 'default' ? scene.initial : scene.custom;
          compileTikZ('hyperfig-angle-' + size + '-natural', src.natural, true);
          compileTikZ('hyperfig-angle-' + size + '-width', src.wide, true);
        }
        const radius = (name) => {
          const pdf = path.join(root, '.scratch', name + '.pdf'),
            svgPath = path.join(root, '.scratch', name + '.svg'),
            r = spawnSync('pdftocairo', ['-svg', pdf, svgPath], { encoding: 'utf8' });
          assert(r.status === 0, r.stderr);
          const svg = fs.readFileSync(svgPath, 'utf8'),
            paths = [...svg.matchAll(/<path\b[^>]*>/g)]
              .map((m) => m[0])
              .filter(
                (t) =>
                  t.includes('transform="matrix(') &&
                  t.includes(' d="') &&
                  !t.includes('clip-rule') &&
                  t.includes('stroke-linecap="round"')
              );
          assert(paths.length >= 2, name + ': angle path missing');
          const tag = paths.at(-1),
            m = /matrix\(([^)]+)\)/.exec(tag),
            nums = m[1].split(/[, ]+/).filter(Boolean).map(Number),
            p = /\sd="M ([\d.-]+) ([\d.-]+)/.exec(tag);
          assert(p, tag);
          return Math.hypot(
            nums[0] * Number(p[1]) + nums[2] * Number(p[2]),
            nums[1] * Number(p[1]) + nums[3] * Number(p[2])
          );
        };
        for (const [size, mm] of [
          ['default', 6],
          ['custom', 12],
        ]) {
          const a = radius('hyperfig-angle-' + size + '-natural'),
            b = radius('hyperfig-angle-' + size + '-width');
          close(a, (mm * 72) / 25.4, 0.15, size + ' natural paper radius in pt');
          close(b, a, a * 0.03, size + ' 8cm paper radius in pt');
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('arc radius inspector updates several angles and measurement styles supply defaults', async () => {
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] }),
          a = fr.newObject('measure', { parents: [ab.id, ac.id], mode: 'angle', show: true }),
          d = fr.newObject('measure', { parents: [de.id, df.id], mode: 'angle', show: true });
        fr.commit();
        fr.render();
        fr.selected = new Set([a.id, d.id]);
        fr.updateInspector();
        const input = document.getElementById('arcRadius'),
          initial = { value: input.value, min: input.min, max: input.max };
        input.value = '14';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        const saved = JSON.parse(saveText()),
          values = saved.objects.filter((o) => o.type === 'measure').map((o) => o.arcRadius),
          legacy = JSON.parse(JSON.stringify(saved));
        for (const o of legacy.objects.filter((o) => o.type === 'measure')) delete o.arcRadius;
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const legacyDefaults = fr.state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => measureData(o).arcRadiusMm);
        const select = document.getElementById('styleSelect');
        select.value = 'measurement';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        const radius = document.getElementById('styleArcRadius');
        radius.value = '18';
        radius.dispatchEvent(new Event('change', { bubbles: true }));
        for (const o of fr.state.objects.filter((o) => o.type === 'measure')) delete o.arcRadius;
        fr.commit();
        fr.render();
        return {
          initial,
          values,
          legacyDefaults,
          styleDefault: styleFor(fr.state.styles, 'measurement').arcRadius,
          documentDefaults: fr.state.objects
            .filter((o) => o.type === 'measure')
            .map((o) => measureData(o).arcRadiusMm),
          rowHidden: document.getElementById('styleArcRadiusRow').hidden,
        };
      });
      assert(
        out.initial.value === '6' && out.initial.min === '2' && out.initial.max === '30',
        'new-angle inspector starts at 6mm with the requested range'
      );
      assert(
        out.values.length === 2 && out.values.every((v) => H.evalExpr(v) === 14),
        'one inspector edit sets all selected angles and is saved'
      );
      assert(
        out.legacyDefaults.every((v) => v === 6),
        'files without arcRadius use the 6mm default'
      );
      assert(
        H.evalExpr(out.styleDefault) === 18 &&
          out.documentDefaults.every((v) => v === 18) &&
          !out.rowHidden,
        'measurement style supplies the radius when no per-angle field is set'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('angle-unit setting updates TikZ/SVG, JSON, localStorage and degree input', async () => {
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        fr.state.decimals = 2;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          D = fr.constructPoint(H.C(0, 0.4));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          m = fr.newObject('measure', {
            parents: [g.id, h.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          });
        fr.commit();
        fr.render();
        const setUnit = (u) => {
            const e = document.getElementById('angleUnit');
            e.value = u;
            e.dispatchEvent(new Event('change', { bubbles: true }));
          },
          annotation = () =>
            annotationItems(m, 'disk', true).find((it) => it.kind === 'label').text;
        setUnit('degrees');
        const degree = {
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          annotation: annotation(),
          panel: document.querySelector('.mval').textContent,
          inspector:
            ((fr.selected = new Set([m.id])),
            updateInspector(),
            document.getElementById('inspector').textContent),
        };
        setUnit('pi');
        const pi = {
          tex: fr.exportTikZ(),
          annotation: annotation(),
          panel: document.querySelector('.mval').textContent,
          inspector: (updateInspector(), document.getElementById('inspector').textContent),
        };
        const saved = JSON.parse(saveText()),
          legacy = { ...saved };
        delete legacy.angleUnit;
        const degree60 = H.evalExpr(parseAngleExpr('60deg')),
          degreeSymbol = H.evalExpr(parseAngleExpr('60°')),
          plain = H.evalExpr(parseAngleExpr('1.5'));
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const oldUnit = fr.state.angleUnit;
        window.HyperFigApp.loadScene(JSON.stringify(saved));
        return {
          degree,
          pi,
          savedUnit: saved.angleUnit,
          storedUnit: localStorage.getItem('hyperfig.angleUnit'),
          restoredUnit: fr.state.angleUnit,
          oldUnit,
          degree60,
          degreeSymbol,
          plain,
        };
      });
      assert(
        out.degree.annotation.includes('90^\\circ') &&
          out.degree.panel === '90°' &&
          out.degree.inspector.includes('90°'),
        'degree annotation, panel and inspector'
      );
      assert(
        out.degree.tex.includes('90^\\circ') &&
          out.degree.svg.includes('90') &&
          out.degree.svg.includes('∘'),
        'degree text and circle glyph in TikZ and SVG'
      );
      assert(
        out.pi.annotation.includes('\\frac{\\pi}{2}') &&
          out.pi.tex.includes('\\frac{\\pi}{2}') &&
          out.pi.panel === 'π/2' &&
          out.pi.inspector.includes('π/2'),
        'pi annotation, panel and inspector'
      );
      assert(
        out.savedUnit === 'pi' && out.storedUnit === 'pi' && out.restoredUnit === 'pi',
        'angle-unit JSON and localStorage persistence'
      );
      assert(out.oldUnit === 'radians', 'old JSON without angleUnit loads as radians');
      close(out.degree60, Math.PI / 3, 1e-12, '60deg input');
      close(out.degreeSymbol, Math.PI / 3, 1e-12, '60° input');
      close(out.plain, 1.5, 1e-12, 'plain angle input is radians');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('readout decimals default to two, saved values win, and exact readouts stay exact', async () => {
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          initial = initialState().decimals;
        fr.syncUI();
        const input = {
            value: document.getElementById('decimals').value,
            min: document.getElementById('decimals').min,
            max: document.getElementById('decimals').max,
          },
          data = JSON.parse(saveText());
        data.decimals = 9;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const saved = fr.state.decimals;
        delete data.decimals;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const missing = fr.state.decimals,
          missingInput = document.getElementById('decimals').value;
        data.decimals = 0;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const zero = fr.state.decimals;
        return {
          initial,
          input,
          saved,
          missing,
          missingInput,
          zero,
          degree: formatAngle(1.4995, 2, 'degrees').text,
          decimal: exactTex(1.4995, 2),
          pi: formatAngle(1.4995, 2, 'pi').text,
          exactDegree: formatAngle(Math.PI / 3, 2, 'degrees').text,
          exactPi: formatAngle(Math.PI / 3, 2, 'pi').body,
        };
      });
      assert(
        out.initial === 2 && out.missing === 2,
        'new figures and files without decimals default to 2'
      );
      assert(out.saved === 9, 'a scene keeps its saved decimals');
      assert(out.zero === 0, 'zero remains a valid saved precision');
      assert(
        out.input.value === '2' &&
          out.missingInput === '2' &&
          out.input.min === '0' &&
          out.input.max === '12',
        'the control shows 2 and keeps the 0–12 range: ' + JSON.stringify(out)
      );
      assert(
        out.degree === '85.92°' && out.decimal === '1.50' && out.pi === '0.48π',
        'default examples: ' + JSON.stringify(out)
      );
      assert(
        out.exactDegree === '60°' && out.exactPi === '\\frac{\\pi}{3}',
        'exact values stay exact: ' + JSON.stringify(out)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('angle arcs use defining-point sectors and value labels sit outside them without covering point labels', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => document.fonts.ready);
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          });
        fr.commit();
        fr.render();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fr.render();
        const ad = measureData(a),
          dd = measureData(d),
          aArc = ad.arc[0],
          dArc = dd.arc[0],
          label = annotationItems(a, 'disk', true).find((it) => it.kind === 'label');
        const boxes = [A.id, D.id],
          rects = boxes.map((id) => {
            const point = document
              .querySelector(`#labelLayer > div[data-id="${id}"]`)
              .getBoundingClientRect();
            return { left: point.left, top: point.top, right: point.right, bottom: point.bottom };
          });
        const noOverlap = rects.every(
          (r) =>
            ![...document.querySelectorAll('#labelLayer > div[data-annotation]')].some((e) => {
              const m = e.getBoundingClientRect();
              return r.left < m.right && r.right > m.left && r.top < m.bottom && r.bottom > m.top;
            })
        );
        return {
          aArc,
          dArc,
          aTangents: ad.tangents,
          dTangents: dd.tangents,
          lp: label.point,
          aValue: ad.value,
          dValue: dd.value,
          dDegree: formatAngle(dd.value, fr.state.decimals, fr.state.angleUnit).body,
          tex: fr.exportTikZ(),
          wide: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: true,
          }).tex,
          svg: fr.exportSVG(),
          noOverlap,
          rects,
        };
      });
      close(out.aArc[0].x, 0.2, 1e-9, 'first ray points toward B');
      close(out.aArc[0].y, 0, 1e-9);
      close(out.aArc.at(-1).x, 0.2 * Math.cos(Math.PI / 3), 1e-9, 'last ray points toward C');
      close(out.aArc.at(-1).y, 0.2 * Math.sin(Math.PI / 3), 1e-9);
      close(
        Math.atan2(out.lp.y, out.lp.x),
        Math.PI / 6,
        1e-9,
        'value label follows arc midpoint toward ' + Math.PI / 6
      );
      close(out.aValue, Math.PI / 3, 1e-9, '60-degree angle');
      assert(
        Number.isFinite(out.dValue) && out.dValue > 0,
        'second geodesic measured value is unchanged'
      );
      assert(
        out.tex.includes('60^\\circ') && !out.tex.includes('60.000000'),
        'exact degree is simple, not fixed to six decimals'
      );
      assert(out.tex.includes(out.dDegree), 'non-exact degree keeps requested decimals');
      assert(
        out.noOverlap,
        'actual A/D point-label and measurement-label rectangles overlap: ' +
          JSON.stringify(out.rects)
      );
      assert(
        out.svg.includes('60') && out.svg.includes(out.dDegree.slice(0, 7)),
        'SVG carries the same angle labels'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-angle-label-sector', out.wide, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('TikZ sources and SVG preserve measurement-label and named-style colours', async () => {
    const { browser, page, errors } = await launch();
    const labelColours = (tex, id) => {
      const lines = tex.split('\n'),
        out = {};
      for (let i = 0; i < lines.length; i++)
        if (/^\s*% o\d+ measurement label$/.test(lines[i])) {
          const m = /^\s*% (o\d+) measurement label$/.exec(lines[i]);
          out[m[1]] = lines[i + 1];
        }
      return id ? out[id] : out;
    };
    try {
      const out = await page.evaluate(() => {
        window.HyperFig.state.styles = clonePreset('paper');
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        fr.render();
        const items = fr.exportItems(),
          tex = tikzExportSources(items, 'disk', 'paper', { boundary: true }).tex,
          svg = fr.exportSVG(),
          doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
          annPaths = [...doc.querySelectorAll('path.annotation')].map((e) => ({
            id: e.dataset.owner || e.dataset.id || e.parentElement?.dataset.id,
            stroke: e.getAttribute('stroke'),
            width: e.getAttribute('stroke-width'),
            dash: e.getAttribute('stroke-dasharray'),
          })),
          annTexts = [...doc.querySelectorAll('.textbox[data-id$="-annotation"] text')].map((e) =>
            e.getAttribute('fill')
          );
        fr.setOverride([a.id], 'color', '#1769aa');
        fr.setOverride([a.id], 'width', 1.6);
        fr.setOverride([a.id], 'dash', '1.2 2');
        fr.setOverride([A.id], 'color', '#c0102a');
        fr.setOverride([ab.id], 'color', '#c0102a');
        fr.setOverride([ab.id], 'width', 1.6);
        fr.setOverride([ab.id], 'dash', '1.2 2');
        fr.commit();
        fr.render();
        const customTex = tikzExportSources(fr.exportItems(), 'disk', 'paper', {
            boundary: true,
          }).tex,
          customSvg = fr.exportSVG(),
          customDoc = new DOMParser().parseFromString(customSvg, 'image/svg+xml'),
          customPaths = [...customDoc.querySelectorAll('path.annotation')].map((e) => ({
            id: e.dataset.owner || e.dataset.id || e.parentElement?.dataset.id,
            stroke: e.getAttribute('stroke'),
            width: e.getAttribute('stroke-width'),
            dash: e.getAttribute('stroke-dasharray'),
          })),
          customTexts = [
            ...customDoc.querySelectorAll('.textbox[data-id$="-annotation"] text'),
          ].map((e) => ({ id: e.closest('.textbox').dataset.id, fill: e.getAttribute('fill') })),
          point = [...customDoc.querySelectorAll('[data-id="' + A.id + '"]')]
            .filter((e) => e.classList.contains('point'))
            .map((e) => ({ fill: e.getAttribute('fill'), stroke: e.getAttribute('stroke') }));
        return {
          a: a.id,
          d: d.id,
          A: A.id,
          tex,
          svg,
          annPaths,
          annTexts,
          customTex,
          customPaths,
          customTexts,
          point,
        };
      });
      const lines = out.tex.split('\n'),
        arcLines = lines.filter((l) => l.trim().startsWith('\\draw[hypArcStyle'));
      assert(
        arcLines.length === 2 &&
          arcLines.every(
            (l) =>
              l.trim().startsWith('\\draw[hypArcStyle,measurement]') &&
              !l.includes('measurement,hypArcStyle')
          ),
        'measurement arcs keep base then named style: ' + arcLines.join(' | ')
      );
      assert(
        labelColours(out.tex, out.a).trim().startsWith('\\hypLabelA[measurementLabel]') &&
          labelColours(out.tex, out.d).trim().startsWith('\\hypLabelA[measurementLabel]') &&
          out.tex.includes('measurementLabel/.style={text=red!70!black'),
        'each default measurement label uses the named red!70!black style: ' +
          JSON.stringify(labelColours(out.tex))
      );
      assert(
        labelColours(out.customTex, out.a)?.trim() === '\\definecolor{hypLn}{RGB}{23,105,170}' &&
          labelColours(out.customTex, out.d).trim().startsWith('\\hypLabelA[measurementLabel]'),
        'per-measurement override colours only its own label: ' +
          JSON.stringify(labelColours(out.customTex))
      );
      assert(
        lines.some((l) => l.trim().startsWith('\\hypLabelA[measurementLabel]')),
        'measurementLabel follows hypLabelStyle'
      );
      assert(
        out.annPaths.length === 2 &&
          out.annPaths.every(
            (p) => p.stroke === '#b30000' && Number(p.width) === 0.6 && p.dash === 'none'
          ),
        'default SVG marks match the canvas: ' + JSON.stringify(out.annPaths)
      );
      assert(
        out.annTexts.length >= 2 && out.annTexts.every((c) => c === '#b30000'),
        'default SVG value glyphs are measurement red!70!black: ' + JSON.stringify(out.annTexts)
      );
      assert(
        out.customTexts.some((t) => t.id === out.a + '-annotation' && t.fill === '#1769aa'),
        'SVG overridden value glyph is blue'
      );
      assert(
        out.customTexts.some((t) => t.id === out.d + '-annotation' && t.fill === '#b30000'),
        'other SVG value glyph stays orange'
      );
      const overridden = out.customPaths.filter((p) => p.id === out.a),
        other = out.customPaths.filter((p) => p.id === out.d);
      assert(
        overridden.length &&
          overridden.every(
            (p) => p.stroke === '#1769aa' && p.width === '1.6' && p.dash === '1.2 2'
          ),
        'SVG measurement override follows colour, width and dash: ' + JSON.stringify(overridden)
      );
      assert(
        other.length && other.every((p) => p.stroke === '#b30000'),
        'other measurement stays red!70!black'
      );
      assert(
        out.point.length && out.point.every((p) => p.fill === '#c0102a' || p.stroke === '#c0102a'),
        'custom point keeps its colour in SVG'
      );
      assert(
        out.customTex.includes('\\hypDiameter[main,hypLn,line width=1.6pt,dotted]') &&
          out.customTex.includes('\\definecolor{hypLn}{RGB}{192,16,42}'),
        'geodesic overrides stay after its named style'
      );
      if (latexCheck.status === 0)
        compileTikZ('hyperfig-r37-measurement-label-colour', out.tex, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('measurement value labels drag in model coordinates, export, crop, reset, persist, and undo/redo', async () => {
    const { browser, page, errors } = await launch();
    const labelBlock = (tex, id) => {
      const lines = tex.split('\n'),
        i = lines.findIndex((line) => line.trim() === '% ' + id + ' measurement label');
      assert(i >= 0, id + ': label comment missing');
      return lines
        .slice(i)
        .join('\n')
        .split(/\n[ \t]*% /)[0];
    };
    const naturalPoint = (tex, id) => {
      const m = /\\hypLabelA\[[^\]]*\]\{(-?[\d.]+)\}\{(-?[\d.]+)\}/.exec(labelBlock(tex, id));
      assert(m, labelBlock(tex, id));
      return { x: +m[1], y: +m[2] };
    };
    const svgPoint = (svg, id) => {
      const m = new RegExp(
        '<g class="textbox" data-id="' +
          id +
          '-annotation" transform="translate\\((-?[\\d.]+) (-?[\\d.]+)\\)">'
      ).exec(svg);
      assert(m, id + ': flattened SVG label missing');
      return { x: +m[1], y: +m[2] };
    };
    try {
      await page.evaluate(() => document.fonts.ready);
      const setup = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        exportPrefs.boundary = true;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.45, 0)),
          D = fr.constructPoint(H.C(0, 0.45));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
        const angle = fr.newObject('measure', { parents: [g.id, h.id], mode: 'angle', show: true }),
          distance = fr.newObject('measure', { parents: [A.id, B.id], mode: 'auto', show: true }),
          area = fr.newObject('measure', { parents: [poly.id], mode: 'area', show: true });
        fr.commit();
        fr.render();
        const ids = { angle: angle.id, distance: distance.id, area: area.id },
          point = (id) =>
            annotationItems(
              fr.state.objects.find((o) => o.id === id),
              'disk',
              true
            ).find((it) => it.kind === 'label').point;
        const options = () => ({
          output: 'standalone',
          macros: 'inline',
          size: 'natural',
          boundary: true,
        });
        window.__round31 = {
          ids,
          defaultPoint: point(angle.id),
          natural: makeTikZSources(options()).tex,
          wide: makeTikZSources({ ...options(), size: 'width', width: '8cm' }).tex,
          svg: fr.exportSVG(),
        };
        return {
          ids,
          defaultPoint: window.__round31.defaultPoint,
          natural: window.__round31.natural,
          wide: window.__round31.wide,
          svg: window.__round31.svg,
          labelCount: document.querySelectorAll('#labelLayer .tex-measure').length,
        };
      });
      assert(
        setup.labelCount === 3,
        'angle, distance and area values must all be draggable overlays'
      );
      const id = setup.ids.angle,
        selector = `#labelLayer .tex-measure[data-measure-label="${id}"]`,
        box = await page.locator(selector).boundingBox();
      assert(box, 'angle value has no pointer target');
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        end = { x: from.x + 150, y: from.y - 100 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
      await round104SettleView(page);
      const moved = await page.evaluate(
        ({ id, end }) => {
          const fr = window.HyperFig,
            o = fr.state.objects.find((x) => x.id === id),
            offset = o.labelOffset,
            rect = document.getElementById('canvas').getBoundingClientRect(),
            z = fromScreen({ x: end.x - rect.left, y: end.y - rect.top });
          const expected = measurementLabelOffsetFromPoint(o, measureData(o), z),
            position = measurementLabelPoint(o, measureData(o), 'disk', true),
            item = annotationItems(o, 'disk', true).find((it) => it.kind === 'label'),
            before = window.__round31.defaultPoint;
          const options = () => ({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }),
            natural = makeTikZSources(options()).tex,
            wide = makeTikZSources({ ...options(), size: 'width', width: '8cm' }).tex,
            svg = fr.exportSVG();
          const saved = JSON.parse(saveText()).objects.find((x) => x.id === id),
            stored = JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions'));
          fr.undo();
          const undone = {
            offset: fr.state.objects.find((x) => x.id === id).labelOffset || null,
            stored: JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions')),
          };
          fr.redo();
          const redone = fr.state.objects.find((x) => x.id === id).labelOffset;
          fr.selected = new Set([id]);
          fr.updateInspector();
          fr.render();
          exportPrefs.boundary = false;
          const crop = exportContentBox(),
            clone = exportSvgSkeleton();
          clone.setAttribute('width', size().w);
          clone.setAttribute('height', size().h);
          clone.style.cssText =
            'position:fixed;left:-10000px;top:0;width:' +
            size().w +
            'px;height:' +
            size().h +
            'px;visibility:hidden;pointer-events:none';
          document.body.appendChild(clone);
          const rootRect = clone.getBoundingClientRect(),
            glyph = clone
              .querySelector('.textbox[data-id="' + id + '-annotation"]')
              .getBoundingClientRect(),
            glyphBox = {
              x0: glyph.left - rootRect.left,
              y0: glyph.top - rootRect.top,
              x1: glyph.right - rootRect.left,
              y1: glyph.bottom - rootRect.top,
            };
          clone.remove();
          const cropped = makeTikZSources({ ...options(), boundary: false, margin: '2mm' }).tex,
            croppedWide = makeTikZSources({
              ...options(),
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            croppedSvg = fr.exportSVG();
          exportPrefs.boundary = true;
          return {
            offset,
            expected,
            position,
            item: item.point,
            screen: toScreen(position),
            before,
            natural,
            wide,
            svg,
            savedOffset: saved.labelOffset,
            stored,
            undone,
            redone,
            inspector: document.getElementById('resetLabelPosition')?.textContent || '',
            crop,
            glyphBox,
            cropped,
            croppedWide,
            croppedSvg,
          };
        },
        { id, end }
      );
      close(moved.offset.x, moved.expected.x, 1e-10, 'stored local x');
      close(moved.offset.y, moved.expected.y, 1e-10, 'stored local y');
      assert(
        moved.savedOffset &&
          moved.savedOffset.x === moved.offset.x &&
          moved.stored[id]?.y === moved.offset.y,
        'scene JSON and localStorage retain the dragged local offset'
      );
      assert(
        !moved.undone.offset && !moved.undone.stored[id],
        'undo clears both the custom label and its browser-local copy'
      );
      close(moved.redone.x, moved.offset.x, 1e-12, 'redo x');
      close(moved.redone.y, moved.offset.y, 1e-12, 'redo y');
      assert(moved.inspector === 'Reset label position', 'Selection inspector offers label reset');
      close(moved.item.x, moved.position.x, 1e-10, 'TikZ x is the transported model position');
      close(moved.item.y, moved.position.y, 1e-10, 'TikZ y is the transported model position');
      for (const tex of [moved.natural, moved.cropped]) {
        const p = naturalPoint(tex, id);
        close(p.x, moved.item.x, 5.1e-5, 'natural/cropped TikZ x is within four-decimal rounding');
        close(p.y, moved.item.y, 5.1e-5, 'natural/cropped TikZ y is within four-decimal rounding');
      }
      for (const tex of [moved.wide, moved.croppedWide]) {
        const block = labelBlock(tex, id);
        assert(
          !block.includes('*3/\\hypWidthScale}'),
          'a dragged label scales with the figure, not the paper-fixed default'
        );
        assert(tex.includes('scale=\\hypWidthScale'), '8cm mode uses its computed scale');
        assert(
          /pgfresetboundingbox/.test(moved.croppedWide),
          'cropped width export has explicit bounds'
        );
      }
      await round104SettleView(page);
      const current = await page.evaluate((id) => {
          const o = HyperFig.state.objects.find((x) => x.id === id);
          return {
            svg: exportSVG(),
            point: toScreen(measurementLabelPoint(o, measureData(o), 'disk', true)),
          };
        }, id),
        s1 = svgPoint(current.svg, id);
      close(s1.x, current.point.x, 0.01, 'uncropped SVG matches canvas x in one frame');
      close(s1.y, current.point.y, 0.01, 'uncropped SVG matches canvas y in one frame');
      assert(
        moved.glyphBox.x0 >= moved.crop.x0 - 0.1 &&
          moved.glyphBox.y0 >= moved.crop.y0 - 0.1 &&
          moved.glyphBox.x1 <= moved.crop.x1 + 0.1 &&
          moved.glyphBox.y1 <= moved.crop.y1 + 0.1,
        'crop includes the whole moved glyph label: ' + JSON.stringify(moved)
      );
      const cs = svgPoint(moved.croppedSvg, id),
        vb = (moved.croppedSvg.match(/viewBox="([^"]+)"/) || [])[1].split(/\s+/).map(Number);
      close(cs.x, s1.x, 0.01, 'cropped SVG keeps x placement');
      close(cs.y, s1.y, 0.01, 'cropped SVG keeps y placement');
      assert(
        vb[0] <= moved.glyphBox.x0 &&
          vb[1] <= moved.glyphBox.y0 &&
          vb[0] + vb[2] >= moved.glyphBox.x1 &&
          vb[1] + vb[3] >= moved.glyphBox.y1,
        'cropped SVG viewBox contains the moved glyph label'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-measurement-label-natural', moved.natural, true);
        compileTikZ('hyperfig-measurement-label-width', moved.wide, true);
        compileTikZ('hyperfig-measurement-label-cropped-width', moved.croppedWide, true);
      }

      await page.locator(selector).click({ button: 'right' });
      await page.click('[data-ctx="reset-label-position"]');
      await page.waitForTimeout(120);
      assert(
        await page.evaluate(
          (id) => !window.HyperFig.state.objects.find((o) => o.id === id).labelOffset,
          id
        ),
        'context-menu reset deletes the custom position'
      );
      const box2 = await page.locator(selector).boundingBox(),
        from2 = { x: box2.x + box2.width / 2, y: box2.y + box2.height / 2 };
      await page.mouse.move(from2.x, from2.y);
      await page.mouse.down();
      await page.mouse.move(from2.x + 48, from2.y + 27, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(120);
      const savedCustom = await page.evaluate((id) => {
        const text = saveText(),
          o = window.HyperFig.state.objects.find((x) => x.id === id);
        return { text, offset: o.labelOffset };
      }, id);
      assert(
        savedCustom.offset,
        'second drag establishes a position for double-click and scene-load checks'
      );
      assert(
        (await page.evaluate(() => document.getElementById('resetLabelPosition')?.textContent)) ===
          'Reset label position',
        'inspector reset stays available after the second drag'
      );
      await page.locator(selector).dblclick();
      await page.waitForTimeout(120);
      const afterDouble = await page.evaluate((id) => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.id === id);
        return {
          offset: o.labelOffset || null,
          point: annotationItems(o, 'disk', true).find((it) => it.kind === 'label').point,
        };
      }, id);
      assert(!afterDouble.offset, 'double-click reset deletes the custom position');
      close(afterDouble.point.x, setup.defaultPoint.x, 1e-10, 'double-click restores default x');
      close(afterDouble.point.y, setup.defaultPoint.y, 1e-10, 'double-click restores default y');
      const loaded = await page.evaluate(
        ({ text, id }) => {
          const fr = window.HyperFig,
            absolute = measurementLabelPoint(
              fr.state.objects.find((o) => o.id === id),
              measureData(fr.state.objects.find((o) => o.id === id)),
              'disk',
              true
            ),
            legacy = JSON.parse(text),
            old = legacy.objects.find((o) => o.id === id);
          delete old.labelOffset;
          old.labelPosition = absolute;
          window.HyperFigApp.loadScene(JSON.stringify(legacy));
          let o = fr.state.objects.find((x) => x.id === id);
          const converted = o.labelOffset,
            absoluteAfter = measurementLabelPoint(o, measureData(o), 'disk', true),
            oldAbsolute = o.labelPosition || null;
          const pixels = JSON.parse(text);
          delete pixels.objects.find((o) => o.id === id).labelOffset;
          pixels.objects.find((o) => o.id === id).labelOffset = { angle: 0.2757, dist: 134.3 };
          window.HyperFigApp.loadScene(JSON.stringify(pixels));
          o = fr.state.objects.find((x) => x.id === id);
          const point = annotationItems(o, 'disk', true).find((it) => it.kind === 'label').point,
            stored = JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions')),
            oldOffset = o.labelOffset || null;
          window.HyperFigApp.loadScene(text);
          return {
            converted,
            absolute,
            absoluteAfter,
            oldAbsolute,
            point,
            stored,
            oldOffset,
            restored: fr.state.objects.find((x) => x.id === id).labelOffset,
          };
        },
        { text: savedCustom.text, id }
      );
      close(
        loaded.absoluteAfter.x,
        loaded.absolute.x,
        1e-10,
        '367 absolute x converts to the current frame'
      );
      close(
        loaded.absoluteAfter.y,
        loaded.absolute.y,
        1e-10,
        '367 absolute y converts to the current frame'
      );
      assert(!loaded.oldAbsolute, 'absolute labelPosition is migrated away');
      assert(
        !loaded.stored[id] && !loaded.oldOffset,
        'legacy JSON drops the Round-31 pixel offset and clears the browser-local map'
      );
      close(loaded.point.x, setup.defaultPoint.x, 1e-10, 'legacy JSON uses default x');
      close(loaded.point.y, setup.defaultPoint.y, 1e-10, 'legacy JSON uses default y');
      close(loaded.restored.x, savedCustom.offset.x, 1e-12, 'saved JSON restores its own local x');
      close(loaded.restored.y, savedCustom.offset.y, 1e-12, 'saved JSON restores its own local y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('dragged angle labels keep canvas-relative positions in natural and cropped 8cm PDFs', async () => {
    const { browser, page, errors } = await launch();
    const words = (name) => {
      const xml = spawnSync(
        'pdftotext',
        ['-bbox', path.join(root, '.scratch', name + '.pdf'), '-'],
        { encoding: 'utf8' }
      ).stdout;
      return [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], text: m[5] }));
    };
    const diskCentre = (name) => {
      const svgPath = path.join(root, '.scratch', name + '.svg'),
        r = spawnSync('pdftocairo', ['-svg', path.join(root, '.scratch', name + '.pdf'), svgPath], {
          encoding: 'utf8',
        });
      assert(r.status === 0, r.stderr);
      const svg = fs.readFileSync(svgPath, 'utf8');
      for (const m of svg.matchAll(/<clipPath[^>]*>\s*<path[^>]*d="([^"]+)"/g)) {
        if ((m[1].match(/ C /g) || []).length !== 4) continue;
        const n = [...m[1].matchAll(/-?\d*\.?\d+/g)].map((x) => +x[0]),
          xs = n.filter((_, i) => i % 2 === 0),
          ys = n.filter((_, i) => i % 2 === 1);
        return {
          x: (Math.min(...xs) + Math.max(...xs)) / 2,
          y: (Math.min(...ys) + Math.max(...ys)) / 2,
          r: (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 4,
        };
      }
      throw Error('no disk clip circle in ' + name);
    };
    const word60 = (name) => {
      const w = words(name),
        word = w.find((x) => x.text === '60°') || w.find((x) => x.text.startsWith('60'));
      assert(word, '60-degree label missing from ' + name + ': ' + JSON.stringify(w));
      return { ...word, x: (word.x0 + word.x1) / 2, y: (word.y0 + word.y1) / 2 };
    };
    const assertRatio = (label, centre, canvas, msg) => {
      close((label.x - centre.x) / centre.r, canvas.x, 0.05, msg + ' x');
      close((centre.y - label.y) / centre.r, canvas.y, 0.05, msg + ' y');
    };
    try {
      await page.setViewportSize({ width: 800, height: 600 });
      await page.evaluate(() => document.fonts.ready);
      const setup = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        const item = annotationItems(a, 'disk', true).find((it) => it.kind === 'label'),
          defaultNatural = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex;
        window.__round32 = {
          id: a.id,
          defaultPoint: item.point,
          defaultPaperFixed: item.paperFixedLabel === true,
        };
        return {
          id: a.id,
          defaultPoint: item.point,
          defaultPaperFixed: item.paperFixedLabel === true,
          defaultNatural,
        };
      });
      const target = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect(),
          c = toScreen(HyperGeometry.C());
        return {
          x: rect.left + c.x + 0.55 * HyperFig.state.view.scale,
          y: rect.top + c.y + 0.08 * HyperFig.state.view.scale,
        };
      });
      const selector = `#labelLayer .tex-measure[data-measure-label="${setup.id}"]`,
        box = await page.locator(selector).boundingBox();
      assert(box, 'default angle label is missing');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(180);
      const scene = await page.evaluate(() => {
        const fr = window.HyperFig,
          id = window.__round32.id,
          o = fr.state.objects.find((x) => x.id === id),
          rect = document.getElementById('canvas').getBoundingClientRect(),
          c = toScreen(HyperGeometry.C()),
          label = document
            .querySelector('#labelLayer .tex-measure[data-measure-label="' + id + '"]')
            .getBoundingClientRect(),
          cx = rect.left + c.x,
          cy = rect.top + c.y,
          r = fr.state.view.scale;
        const canvas = {
            x: ((label.left + label.right) / 2 - cx) / r,
            y: (cy - (label.top + label.bottom) / 2) / r,
          },
          position = measurementLabelPoint(o, measureData(o), 'disk', true);
        const natural = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          cropped = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: false,
            margin: '2mm',
          }).tex,
          crop = tikzExportContentBox('disk', false);
        const saved = o.labelOffset;
        delete o.labelOffset;
        const restored = annotationItems(o, 'disk', true).find((it) => it.kind === 'label');
        o.labelOffset = saved;
        fr.render();
        return {
          canvas,
          position,
          natural,
          cropped,
          crop,
          defaultAfter: restored.point,
          defaultPaperFixedAfter: restored.paperFixedLabel === true,
        };
      });
      close(scene.position.x, 0.55, 1e-6, 'dragged model x');
      close(scene.position.y, -0.08, 1e-6, 'dragged model y');
      close(scene.defaultAfter.x, setup.defaultPoint.x, 1e-12, 'undragged default x is unchanged');
      close(scene.defaultAfter.y, setup.defaultPoint.y, 1e-12, 'undragged default y is unchanged');
      assert(
        setup.defaultPaperFixed && scene.defaultPaperFixedAfter,
        'undragged label stays paper-fixed'
      );
      if (latexCheck.status === 0) {
        const baseline = compileTikZ('hyperfig-r32-default-natural', setup.defaultNatural, true),
          natural = compileTikZ('hyperfig-r32-natural', scene.natural, true),
          wide = compileTikZ('hyperfig-r32-cropped-8cm', scene.cropped, true),
          nl = word60('hyperfig-r32-natural'),
          wl = word60('hyperfig-r32-cropped-8cm'),
          centre = diskCentre('hyperfig-r32-natural');
        close(natural.w, baseline.w, 0.1, 'in-disk drag does not widen the natural page');
        close(natural.h, baseline.h, 0.1, 'in-disk drag does not change the natural page height');
        assertRatio(nl, centre, scene.canvas, 'natural PDF/canvas');
        const ptPerCm = 72 / 2.54,
          scale = 7.6 / (scene.crop.x1 - scene.crop.x0),
          margin = (2 * 72) / 25.4,
          wideCentre = {
            x: margin - scene.crop.x0 * scale * ptPerCm,
            y: margin + scene.crop.y1 * scale * ptPerCm,
            r: scale * ptPerCm,
          };
        assertRatio(wl, wideCentre, scene.canvas, 'cropped 8cm PDF/canvas');
        assert(
          wl.x0 >= 0 && wl.y0 >= 0 && wl.x1 <= wide.w && wl.y1 <= wide.h,
          'complete 60-degree glyph lies inside the cropped page: ' + JSON.stringify({ wl, wide })
        );
        close(wide.w, (8 * 72) / 2.54, 1, 'cropped width stays 8cm');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('dragged angle labels follow the vertex and arc bisector after figure edits', async () => {
    const { browser, page, errors } = await launch();
    const words = (name) => {
      const xml = spawnSync(
        'pdftotext',
        ['-bbox', path.join(root, '.scratch', name + '.pdf'), '-'],
        { encoding: 'utf8' }
      ).stdout;
      return [
        ...xml.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]+)<\/word>/g
        ),
      ].map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], text: m[5] }));
    };
    const valueWord = (name, value) => {
      const numeric = value.replace(/[°◦\s]/g, ''),
        w = words(name),
        word = w.find((x) => x.text === numeric) || w.find((x) => x.text.startsWith(numeric));
      assert(word, 'value ' + value + ' missing in ' + name + ': ' + JSON.stringify(w));
      return {
        x0: word.x0,
        y0: word.y0,
        x1: word.x1,
        y1: word.y1,
        x: (word.x0 + word.x1) / 2,
        y: (word.y0 + word.y1) / 2,
      };
    };
    const assertPdf = (stage, name) => {
      const size = compileTikZ(name, stage.tex, true),
        word = valueWord(name, stage.value);
      assert(
        word.x0 >= 0 && word.y0 >= 0 && word.x1 <= size.w && word.y1 <= size.h,
        name + ' contains the whole value'
      );
      return { size, word };
    };
    try {
      await page.setViewportSize({ width: 800, height: 600 });
      await page.evaluate(() => document.fonts.ready);
      const ids = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        fr.state.snap = false;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        window.__round33 = { a: a.id, A: A.id, B: B.id, C: C.id };
        return window.__round33;
      });
      const capture = () =>
        page.evaluate(() => {
          const fr = window.HyperFig,
            H = window.HyperGeometry,
            ids = window.__round33,
            o = fr.state.objects.find((x) => x.id === ids.a),
            d = measureData(o),
            off = o.labelOffset,
            branch = d.arc[0],
            u0 = H.unit(H.sub(branch[0], d.at)),
            u1 = H.unit(H.sub(branch[branch.length - 1], d.at)),
            u = H.unit(H.add(u0, u1)),
            v = H.perp(u),
            expected = H.add(d.at, H.add(H.scale(u, off.x), H.scale(v, off.y))),
            item = annotationItems(o, 'disk', true).find((it) => it.kind === 'label'),
            screen = toScreen(expected),
            div = document.querySelector(
              '#labelLayer .tex-measure[data-measure-label="' + ids.a + '"]'
            ),
            rect = document.getElementById('canvas').getBoundingClientRect(),
            box = div.getBoundingClientRect(),
            c = toScreen(H.C()),
            r = fr.state.view.scale;
          return {
            offset: { ...off },
            expected,
            point: item.point,
            bisector: u,
            screen,
            canvasAnchor: { x: +div.dataset.sx - 6, y: +div.dataset.sy + 6 },
            canvas: {
              x: ((box.left + box.right) / 2 - (rect.left + c.x)) / r,
              y: (rect.top + c.y - (box.top + box.bottom) / 2) / r,
            },
            value: formatAngle(d.value, fr.state.decimals, fr.state.angleUnit).text,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            cropped: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
          };
        });
      const checkCapture = (s, label) => {
        close(s.point.x, s.expected.x, 1e-9, label + ' TikZ x follows the local frame');
        close(s.point.y, s.expected.y, 1e-9, label + ' TikZ y follows the local frame');
        close(s.canvasAnchor.x, s.screen.x, 1e-7, label + ' canvas x follows the local frame');
        close(s.canvasAnchor.y, s.screen.y, 1e-7, label + ' canvas y follows the local frame');
      };
      const dragPoint = async (id, target) => {
        const from = await page.evaluate((id) => {
          const fr = window.HyperFig,
            r = fr.resolve(id),
            s = toScreen(r.point),
            rect = document.getElementById('canvas').getBoundingClientRect();
          return { x: rect.left + s.x, y: rect.top + s.y };
        }, id);
        const end = await page.evaluate((target) => {
          const s = toScreen(target),
            rect = document.getElementById('canvas').getBoundingClientRect();
          return { x: rect.left + s.x, y: rect.top + s.y };
        }, target);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(150);
      };
      const target = await page.evaluate(() => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            c = toScreen(HyperGeometry.C());
          return {
            x: r.left + c.x + 0.55 * HyperFig.state.view.scale,
            y: r.top + c.y + 0.08 * HyperFig.state.view.scale,
          };
        }),
        box = await page
          .locator(`#labelLayer .tex-measure[data-measure-label="${ids.a}"]`)
          .boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      const initial = await capture();
      checkCapture(initial, 'initial drag');
      await dragPoint(ids.A, { x: -0.12, y: -0.04 });
      const movedA = await capture();
      checkCapture(movedA, 'moving A');
      close(movedA.offset.x, initial.offset.x, 1e-12, 'local x survives moving A');
      close(movedA.offset.y, initial.offset.y, 1e-12, 'local y survives moving A');
      assertPdf(movedA, 'hyperfig-r33-moved-a');
      const targetC = await page.evaluate(() => {
        const fr = window.HyperFig,
          a = fr.resolve(window.__round33.A).point,
          c = fr.resolve(window.__round33.C).point,
          dx = c.x - a.x,
          dy = c.y - a.y,
          r = Math.hypot(dx, dy),
          t = Math.atan2(dy, dx) + 0.55;
        return { x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) };
      });
      await dragPoint(ids.C, targetC);
      const rotated = await capture();
      checkCapture(rotated, 'rotating C');
      close(rotated.offset.x, initial.offset.x, 1e-12, 'local x survives rotating C');
      close(rotated.offset.y, initial.offset.y, 1e-12, 'local y survives rotating C');
      const turn = Math.atan2(
        movedA.bisector.x * rotated.bisector.y - movedA.bisector.y * rotated.bisector.x,
        movedA.bisector.x * rotated.bisector.x + movedA.bisector.y * rotated.bisector.y
      );
      assert(Math.abs(turn) > 0.1, 'moving C rotates the arc bisector: ' + turn);
      assertPdf(rotated, 'hyperfig-r33-rotated-c');
      const wide = compileTikZ('hyperfig-r33-rotated-c-8cm', rotated.cropped, true),
        word = valueWord('hyperfig-r33-rotated-c-8cm', rotated.value);
      assert(
        word.x0 >= 0 && word.y0 >= 0 && word.x1 <= wide.w && word.y1 <= wide.h,
        'cropped 8cm export includes the transported value'
      );
      const otherFrames = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, C.id] }),
          distance = fr.newObject('measure', { parents: [A.id, B.id], mode: 'auto', show: true }),
          area = fr.newObject('measure', { parents: [poly.id], mode: 'area', show: true });
        distance.labelOffset = { x: 0.15, y: -0.08 };
        area.labelOffset = { x: 0.07, y: 0.04 };
        B.x = H.Num(0.1);
        B.y = H.Num(0.4);
        C.x = H.Num(-0.2);
        C.y = H.Num(0.25);
        fr.commit();
        fr.render();
        const dd = measureData(distance),
          du = H.unit(H.sub(dd.segment[1], dd.segment[0])),
          dv = H.perp(du),
          de = H.add(
            dd.anchor,
            H.add(H.scale(du, distance.labelOffset.x), H.scale(dv, distance.labelOffset.y))
          ),
          da = measurementLabelPoint(distance, dd, 'disk', true),
          ad = measureData(area),
          ae = H.add(ad.anchor, H.C(area.labelOffset.x, area.labelOffset.y)),
          aa = measurementLabelPoint(area, ad, 'disk', true);
        return { dx: da.x - de.x, dy: da.y - de.y, ax: aa.x - ae.x, ay: aa.y - ae.y };
      });
      close(otherFrames.dx, 0, 1e-9, 'distance label follows midpoint/direction x');
      close(otherFrames.dy, 0, 1e-9, 'distance label follows midpoint/direction y');
      close(otherFrames.ax, 0, 1e-9, 'area label follows centroid x');
      close(otherFrames.ay, 0, 1e-9, 'area label follows centroid y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('point drags do not select measurement labels, while inline text inputs stay selectable', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.objects = [];
        fr.state.snap = false;
        window.getSelection().removeAllRanges();
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        fr.newObject('measure', {
          parents: [ab.id, ac.id],
          mode: 'angle',
          show: true,
          annotateName: false,
        });
        fr.newObject('measure', {
          parents: [de.id, df.id],
          mode: 'angle',
          show: true,
          annotateName: false,
        });
        fr.commit();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fitView();
        fr.render();
        return { A: A.id };
      });
      const points = await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect(),
          a = toScreen(
            HyperFig.resolve(window.HyperFig.state.objects.find((o) => o.type === 'point').id).point
          );
        return {
          from: { x: rect.left + a.x, y: rect.top + a.y },
          to: { x: rect.left + a.x - 70, y: rect.top + a.y + 35 },
        };
      });
      await page.mouse.move(points.from.x, points.from.y);
      await page.mouse.down();
      await page.mouse.move(points.to.x, points.to.y, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      const result = await page.evaluate(() => ({
        selection: window.getSelection().toString(),
        styles: Object.fromEntries(
          [
            ['wrap', document.getElementById('canvasWrap')],
            ['canvas', document.getElementById('canvas')],
            ['overlay', document.querySelector('.tex-measure')],
            ['source', document.querySelector('text.annotation-label')],
          ].map(([k, e]) => [k, getComputedStyle(e).userSelect])
        ),
        labels: document.querySelectorAll('.tex-measure').length,
      }));
      assert(result.labels === 2, 'test scene has two measurement overlays');
      assert(
        result.selection === '',
        'dragging a point leaves no browser-selected text: ' + JSON.stringify(result.selection)
      );
      for (const [k, v] of Object.entries(result.styles))
        assert(v === 'none', k + ' must disable user selection, got ' + v);
      await page.click('[data-tool="text"]');
      await page.mouse.click(390, 250);
      await page.waitForSelector('#textEditorInput');
      assert(
        (await page.evaluate(
          () => getComputedStyle(document.getElementById('textEditorInput')).userSelect
        )) === 'text',
        'the inline text editor keeps text selection enabled'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  for (const name of [
    'switching the preset in the Styles tab changes the exported TikZ style lines',
    'an override survives save/load and shows in TikZ and SVG, reset removes it',
    'a selection of several objects takes one override edit',
    'right-click ▸ Dash ▸ dotted on a geodesic shows in SVG and TikZ, and undo restores it',
  ]) {
    test(name, async () => {
      const { browser, page, errors } = await launch();
      try {
        const ids = await scene(page);
        if (/^switching/.test(name)) {
          await page.click('#tab-styles');
          const first = await page.evaluate(() => window.HyperFig.exportTikZ());
          await page.click('.preset[data-preset="lecture"]');
          await page.waitForTimeout(150);
          const second = await page.evaluate(() => window.HyperFig.exportTikZ());
          assert(first !== second, 'export identical after the preset switch');
          const geoL = (t) => t.split('\n').find((l) => /^\\tikzset\{hypGeodesicStyle/.test(l));
          assert(geoL(first) !== geoL(second), geoL(first) + ' vs ' + geoL(second));
          assert(page.url() !== null);
        } else if (/^an override survives/.test(name)) {
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.setOverride([ids.geodesic], 'dash', '1.2 2');
              fr.setOverride([ids.geodesic], 'color', '#c0102a');
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const tikz = await page.evaluate(() => window.HyperFig.exportTikZ());
          const line = tikz.split('\n').find((l) => /^\s*\\hypGeodesic\[/.test(l));
          assert(/dotted/.test(line) && /hypLn/.test(line), line);
          assert(
            tikz.split('\n').some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
            'object colour not defined: ' +
              tikz.split('\n').filter((l) => l.trim().startsWith('\\definecolor'))
          );
          const svgPaint = await page.evaluate(
            ({ ids }) => {
              const e = document.querySelector(
                `#sceneLayer [data-id="${ids.geodesic}"] path.object`
              );
              return [e.getAttribute('stroke-dasharray'), e.getAttribute('stroke')];
            },
            { ids }
          );
          assert(svgPaint[0] === '1.2 2' && svgPaint[1] === '#c0102a', JSON.stringify(svgPaint));
          const saved = await page.evaluate(() => JSON.stringify(window.HyperFig.state));
          const fresh = await page.evaluate((text) => {
            const data = JSON.parse(text);
            const fr = window.HyperFig;
            fr.state = data;
            fr.syncUI();
            fr.updateInspector();
            return data.objects.find((o) => o.override).override;
          }, saved);
          assert(fresh && fresh.dash === '1.2 2', 'override lost in the scene JSON');
          await page.evaluate(({ ids }) => window.HyperFig.resetAllOverrides([ids.geodesic]), {
            ids,
          });
          await page.waitForTimeout(150);
          const after = await page.evaluate(
            ({ ids }) => {
              const o = window.HyperFig.state.objects.find((x) => x.id === ids.geodesic);
              return {
                tikz: window.HyperFig.exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
                override: o.override || null,
              };
            },
            { ids }
          );
          assert(/^\s*\\hypGeodesic\[main\]/.test(after.tikz), after.tikz);
          assert(after.override === null, 'override still present');
        } else if (/^a selection/.test(name)) {
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.selected = new Set([ids.geodesic, ids.polygon]);
              fr.render();
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const panel = await page.evaluate(
            () =>
              document.getElementById('multiEdit') &&
              document.getElementById('multiEdit').textContent
          );
          assert(/2 objects selected/.test(panel || ''), panel);
          await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              fr.setOverride([ids.geodesic, ids.polygon], 'width', 1.6);
            },
            { ids }
          );
          await page.waitForTimeout(150);
          const both = await page.evaluate(() =>
            window.HyperFig.exportTikZ()
              .split('\n')
              .filter(
                (l) =>
                  /^ {4}\\(?:hyp(?:Geo|Poly|Seg)|draw\[hypGeodesicStyle)/.test(l) &&
                  l.includes('line width=1.6pt')
              )
          );
          assert(
            both.length === 2 && both.every((l) => l.includes('line width=1.6pt')),
            'one geodesic and a complete hyperbolic polygon outline take one override: ' +
              JSON.stringify(both)
          );
        } else {
          const pt = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig,
                Hh = window.HyperGeometry;
              const r = fr.resolve(ids.geodesic);
              const svg = document.getElementById('canvas');
              const vb = svg.getBoundingClientRect();
              const s = Hh.sampleGeodesic(r.geo);
              const q = s[Math.floor(s.length * 0.15)];
              const sc = fr.state.view.scale;
              return [
                Math.round(vb.left + svg.clientWidth / 2 + (q.x - fr.state.view.cx) * sc),
                Math.round(vb.top + svg.clientHeight / 2 - (q.y - fr.state.view.cy) * sc),
              ];
            },
            { ids }
          );
          // The canvas' contextmenu listener calls exactly this; headless right-clicks are unreliable, so the test calls it.
          // The menu opens on the canvas' contextmenu event; the point sits on the geodesic's hit stroke.
          for (
            let attempt = 0;
            attempt < 3 && !(await page.evaluate(() => !!document.getElementById('contextMenu')));
            attempt++
          ) {
            await page.evaluate(([x, y]) => {
              const t = document.elementFromPoint(x, y) || document.getElementById('canvas');
              window.HyperFig.openCanvasContextMenu({
                preventDefault() {},
                stopPropagation() {},
                clientX: x,
                clientY: y,
                target: t,
              });
            }, pt);
            await page.waitForTimeout(200);
          }
          assert(
            await page.evaluate(() => !!document.getElementById('contextMenu')),
            'context menu not open'
          );
          await page.click('#contextMenu .ctx-item:has-text("Dash")');
          await page.waitForTimeout(150);
          await page
            .locator('.ctx-submenu [role="menuitem"]')
            .getByText('dotted', { exact: true })
            .click();
          await page.waitForTimeout(200);
          const after = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              const e = document.querySelector(
                `#sceneLayer [data-id="${ids.geodesic}"] path.object`
              );
              return {
                dash: e.getAttribute('stroke-dasharray'),
                tikz: fr
                  .exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
                menu: !!document.getElementById('contextMenu'),
              };
            },
            { ids }
          );
          assert(after.dash === '1.2 2' && /dotted/.test(after.tikz), JSON.stringify(after));
          assert(!after.menu, 'menu stayed open');
          await page.keyboard.press('Control+z');
          await page.waitForTimeout(200);
          const undone = await page.evaluate(
            ({ ids }) => {
              const fr = window.HyperFig;
              const o = fr.state.objects.find((x) => x.id === ids.geodesic);
              return {
                o: o.override || null,
                tikz: fr
                  .exportTikZ()
                  .split('\n')
                  .find((l) => /^\s*\\hypGeodesic\[/.test(l)),
              };
            },
            { ids }
          );
          assert(
            undone.o === null && /^\s*\\hypGeodesic\[main\]/.test(undone.tikz),
            JSON.stringify(undone)
          );
        }
        assert(!errors.length, errors.join(' | '));
      } finally {
        await browser.close();
      }
    });
  }
  test('the TikZ export of a real scene (points, labels, geodesic, circle, override) compiles and is disk-sized', async () => {
    const { browser, page } = await launch();
    try {
      await buildRound8Scene(page);
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(/\\hypPoint\[main\]/.test(tex), 'points keep the main style key');
      assert(/\\hypLabelDAt\[label\]/.test(tex), 'labels keep the label style key');
      const labels = tex.split('\n').filter((l) => l.trim().startsWith('\\hypLabelDAt'));
      assert(labels.length >= 2, labels.join(' | '));
      assert(
        labels.every((l) => l.trim().endsWith('pt}') && l.slice(-14).includes('{')),
        'label shift must be a pt length: ' + labels.join(' | ')
      );
      assert(
        /\\hypDiameter\[main,hypLn,line width=1\.6pt,dotted\]/.test(tex),
        'override options missing: ' + tex.split('\n').find((l) => /^\s*\\hypDia/.test(l))
      );
      assert(
        /\\hypCircle\[main\]\{[A-Za-z]+\d*\}/.test(tex) && tex.includes('log(2)'),
        'circle with its exact radius'
      );
      assert(
        tex.split('\n').some((line) => line.trim() === '\\definecolor{hypLn}{RGB}{192,16,42}'),
        'object colour not defined'
      );
      for (const key of ['main', 'label'])
        assert(
          new RegExp('\\\\tikzset\\{' + key + '/\\.style=').test(tex),
          `style key ${key} not defined`
        );
      assert(
        !/\[[^\]]*palette:/.test(
          tex
            .split('\n')
            .filter((l) => /^\\hyp/.test(l))
            .join('\n')
        ),
        'a palette slot leaked into the options'
      );
      assertNoNodeFrames(tex);
      assert(
        /text=/.test(nodeStyleText(tex, 'label') || ''),
        'the label style must set the text colour: ' + nodeStyleText(tex, 'label')
      );
      assert(
        /\\hypDiameter\[main,hypLn,line width=1\.6pt,dotted\]/.test(tex),
        'the dotted override must survive'
      );
      const size = compileTikZ('hyperfig-scene', tex);
      assert(size.w < 220 && size.h < 220, `page ${size.w}x${size.h}`);
    } finally {
      await browser.close();
    }
  });
  test('right-click on a long geodesic between two sample vertices opens its menu', async () => {
    const { browser, page } = await launch();
    try {
      const info = await page.evaluate(() => {
        const fr = window.HyperFig;
        const A = fr.constructPoint(H.C(-0.9, -0.2)),
          B = fr.constructPoint(H.C(0.9, 0.2));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.selected = new Set();
        fr.commit();
        fr.render();
        const r = fr.resolve(g.id),
          rect = document.getElementById('canvas').getBoundingClientRect(),
          svg = document.getElementById('canvas'),
          s = fr.state.view.scale;
        const scr = (z) => {
          const k = fr.state.view.model === 'klein' ? H.klein(z) : z;
          return {
            x: rect.left + svg.clientWidth / 2 + (k.x - fr.state.view.cx) * s,
            y: rect.top + svg.clientHeight / 2 - (k.y - fr.state.view.cy) * s,
          };
        };
        const samples = H.sampleGeodesic(r.geo, 20).map(scr);
        // Consecutive samples are far apart (about 1/20 of the curve); test the midpoint between each far-apart pair.
        // Near the two endpoints the labelled points win the hit, which is intended (a point on a curve takes the click).
        const mids = [];
        for (let i = 0; i + 1 < samples.length; i++) {
          const gap = Math.hypot(samples[i].x - samples[i + 1].x, samples[i].y - samples[i + 1].y);
          if (gap > 5)
            mids.push({
              x: (samples[i].x + samples[i + 1].x) / 2,
              y: (samples[i].y + samples[i + 1].y) / 2,
            });
        }
        const hits = mids.map((m) =>
          fr.objectAtScreenPoint({ x: m.x - rect.left, y: m.y - rect.top })
        );
        const pointWins = hits.filter((h) => h === 'o1' || h === 'o2').length,
          curveMisses = hits.filter((h) => h !== g.id && h !== 'o1' && h !== 'o2').length;
        return {
          gid: g.id,
          hits,
          pointWins,
          curveMisses,
          sampleGap: Math.hypot(samples[0].x - samples[1].x, samples[0].y - samples[1].y),
          mid: mids[10],
        };
      });
      assert(
        info.sampleGap > 5,
        `samples too close for the test to mean anything: ${info.sampleGap}`
      );
      assert(
        info.curveMisses === 0,
        `${info.curveMisses} between-vertex midpoints found neither the geodesic nor a point`
      );
      assert(
        info.hits.filter((h) => h === info.gid).length >= info.hits.length - 4,
        'all four labelled-edge hits are permitted before finding the geodesic'
      );
      await page.evaluate(
        ([x, y]) => {
          const t = document.elementFromPoint(x, y);
          window.HyperFig.openCanvasContextMenu({
            preventDefault() {},
            stopPropagation() {},
            clientX: x,
            clientY: y,
            target: t,
          });
        },
        [info.mid.x, info.mid.y]
      );
      const opened = await page.evaluate(() => {
        const m = document.getElementById('contextMenu');
        return m && m.dataset.for;
      });
      assert(opened === info.gid, `menu opened for ${opened}, expected ${info.gid}`);
    } finally {
      await browser.close();
    }
  });
  test('polygon tool: closes on the first vertex, double-click, Enter; Escape cancels; rubber band while drawing', async () => {
    const { browser, page, errors } = await launch();
    try {
      const sq = [
        [300, 250],
        [420, 250],
        [430, 360],
        [290, 350],
      ];
      const fresh = async () => {
        await page.evaluate(() => {
          window.HyperFig.state = window.HyperFig.state ? window.HyperFig.state : null;
        });
      };
      // (a) click the first vertex again (a few px off, inside the snap tolerance)
      await page.click('[data-tool="polygon"]');
      for (const [x, y] of sq) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.mouse.move(360, 300);
      await waitForInteraction(page);
      const band = await page.evaluate(() => ({
        rubber: !!document.querySelector('[data-preview="poly-rubber"]'),
        close: !!document.querySelector('[data-preview="poly-close"]'),
        first: !!document.querySelector('[data-preview="poly-first"]'),
      }));
      assert(
        band.rubber && band.close && band.first,
        'rubber band and closing edge: ' + JSON.stringify(band)
      );
      const n0 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      const closing = await page.evaluate(() => {
        const a = resolve(steps[0]).point,
          s = toScreen(a),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.x + s.x + 4, y: r.y + s.y - 3 };
      });
      await page.mouse.click(closing.x, closing.y);
      await page.waitForTimeout(150);
      const n1 = await page.evaluate(() => ({
        polys: window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length,
        points: window.HyperFig.state.objects.filter((o) => o.type === 'point').length,
        msg: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        n1.polys === n0 + 1,
        'clicking the first vertex must close the polygon: ' + JSON.stringify(n1)
      );
      assert(n1.points === 4, 'no extra vertex may be added: ' + JSON.stringify(n1));
      assert(
        !(await page.evaluate(() => document.querySelectorAll('[data-preview]').length)),
        'the band goes when the polygon closes'
      );
      // (b) double-click on the last vertex
      await page.click('[data-tool="polygon"]');
      const before2 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [320, 240],
        [440, 240],
        [400, 350],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.mouse.dblclick(400, 350);
      await page.waitForTimeout(150);
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
        )) ===
          before2 + 1,
        'double-click must finish the polygon'
      );
      // (c) Enter finishes
      await page.click('[data-tool="polygon"]');
      const before3 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [330, 260],
        [450, 260],
        [410, 370],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      assert(
        (await page.evaluate(
          () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
        )) ===
          before3 + 1,
        'Enter must finish the polygon'
      );
      // (d) Escape cancels: no polygon, no preview left
      await page.click('[data-tool="polygon"]');
      const before4 = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length
      );
      for (const [x, y] of [
        [340, 270],
        [460, 270],
      ]) {
        await page.mouse.click(x, y);
        await waitForInteraction(page);
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const esc = await page.evaluate(() => ({
        polys: window.HyperFig.state.objects.filter((o) => o.type === 'polygon').length,
        previews: document.querySelectorAll('[data-preview]').length,
      }));
      assert(
        esc.polys === before4 && esc.previews === 0,
        'Escape must cancel cleanly: ' + JSON.stringify(esc)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('measure tool, automatic: two points give their distance, a segment its length, a polygon its area, two geodesics angle or distance', async () => {
    const { browser, page, errors } = await launch();
    try {
      const build = async (src) => {
        await page.evaluate(src);
        await page.evaluate(() => window.HyperFig.render());
      };
      const texts = () =>
        page.evaluate(() =>
          window.HyperFig.state.objects
            .filter((o) => o.type === 'measure')
            .map((o) => {
              o.show = true;
              return o.id;
            })
            .map((id) => {
              const r = window.HyperFig.resolve(id);
              return (r && r.text) || '';
            })
        );
      const showAll = () =>
        page.evaluate(() => {
          for (const o of window.HyperFig.state.objects) if (o.type === 'measure') o.show = true;
          window.HyperFig.render();
        });
      const objects = () => page.evaluate(() => window.HyperFig.state.objects.map((o) => o.type));
      const pnt = async (type, index) => ({ pointType: type, index });
      const onPath = async (type, index, f) => ({ curveType: type, index, f });
      const measure = async (clicks) => {
        await page.click('[data-tool="measure"]');
        await waitForInteraction(page);
        for (const q of clicks) {
          const at = q.polygonInterior
            ? await page.evaluate(() => {
                const p = HyperFig.state.objects.find((o) => o.type === 'polygon'),
                  r = HyperFig.resolve(p.id),
                  cen = centroid(r.points),
                  s = toScreen(cen),
                  vb = document.getElementById('canvas').getBoundingClientRect();
                return { x: vb.left + s.x, y: vb.top + s.y };
              })
            : q.pointType
              ? await page.evaluate((q) => {
                  const fr = window.HyperFig,
                    o = fr.state.objects.filter((x) => x.type === q.pointType)[q.index],
                    r = fr.resolve(o.id),
                    s = toScreen(r.point),
                    vb = document.getElementById('canvas').getBoundingClientRect();
                  return { x: vb.left + s.x, y: vb.top + s.y };
                }, q)
              : q.curveType
                ? await page.evaluate((q) => {
                    const fr = window.HyperFig,
                      o = fr.state.objects.filter((x) => x.type === q.curveType)[q.index],
                      e = [...document.querySelectorAll('#sceneLayer path.hit')].filter(
                        (el) => el.dataset.id === o.id
                      )[0],
                      L = e.getTotalLength(),
                      s = e.getPointAtLength(L * q.f),
                      vb = document.getElementById('canvas').getBoundingClientRect();
                    return { x: vb.left + s.x, y: vb.top + s.y };
                  }, q)
                : q;
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(110);
        }
        await waitForInteraction(page);
      };
      // two points
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.constructPoint(H.C(-0.3, 0.2));
        fr.constructPoint(H.C(0.35, -0.1));
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      let t = await texts();
      assert(
        t.some(
          (x) => x.startsWith('d(A,B) = ') && Number.isFinite(Number(x.replace(/^d\(A,B\) = /, '')))
        ),
        'two points must give a distance, as d(A,B) = <number>: ' + JSON.stringify(t)
      );
      assert(!t.some((x) => /unsupported/.test(x)), 'no unsupported text');
      // Two points ON a geodesic (the reported bug): clicking A then B, where both lie on one geodesic, measures their
      // distance — a point within the pick tolerance beats the curve it lies on.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.4, 0.1)),
          B = fr.constructPoint(H.C(0.3, -0.15));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      t = await texts();
      assert(
        t.length === 1 && /^d\(A,B\) = [\d.]+$/.test(t[0]),
        'A and B on a geodesic must give their distance: ' + JSON.stringify(t)
      );
      // Two vertices of one polygon give their distance; one click inside the polygon measures it once.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const P = [
          fr.constructPoint(H.C(-0.45, 0.2)),
          fr.constructPoint(H.C(0.35, 0.25)),
          fr.constructPoint(H.C(0.1, -0.35)),
        ];
        fr.newObject('polygon', { parents: P.map((q) => q.id) });
        fr.commit();
      });
      await measure([await pnt('point', 0), await pnt('point', 1)]);
      await page.keyboard.press('Enter');
      await showAll();
      t = await texts();
      assert(
        t.length === 1 && /^d\(A,B\) = [\d.]+$/.test(t[0]),
        'two polygon vertices must give their distance, not the polygon: ' + JSON.stringify(t)
      );
      const inside = await page.evaluate(() => {
        const r = document.querySelector('#sceneLayer .poly-fill').getBoundingClientRect();
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 };
      });
      await measure([inside]);
      await showAll();
      t = await texts();
      assert(
        t.length === 2 &&
          t.some((x) => /^area = /.test(x) && x.includes(' (perimeter ') && x.includes('∠sum ')),
        'one click inside the polygon measures it once: ' + JSON.stringify(t)
      );
      await measure([inside]);
      let n = await page.evaluate(
        () => window.HyperFig.state.objects.filter((o) => o.type === 'measure').length
      );
      assert(n === 2, 'picking the same polygon again must not duplicate its measurement: ' + n);
      // a pick that cannot be measured: an empty spot -> status only, no object
      const nObj = await page.evaluate(() => window.HyperFig.state.objects.length);
      await page.mouse.click(60, 60);
      await page.waitForTimeout(120);
      assert(
        (await page.evaluate(() => window.HyperFig.state.objects.length)) === nObj,
        'an unmeasurable pick must not create an object'
      );
      // one segment -> its length (two clicks on the same segment: the automatic mode's own reading)
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const M = H.C(-0.35, 0.05),
          N = H.C(0.4, -0.1);
        const A = fr.constructPoint(H.lerp(M, H.unit(M), 0.25)),
          B = fr.constructPoint(H.lerp(N, H.unit(N), 0.25));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
      });
      const g = await onPath('geodesic', 0, 0.5);
      await measure([g, g]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.startsWith('s(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'a segment must give its length: ' + t.join(' | ')
      );
      // a polygon -> area, perimeter and angles
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.35, 0.25)),
          B = fr.constructPoint(H.C(0.35, 0.25)),
          C2 = fr.constructPoint(H.C(0.2, -0.35)),
          D = fr.constructPoint(H.C(-0.25, -0.3));
        fr.newObject('polygon', { parents: [A.id, B.id, C2.id, D.id] });
        fr.commit();
      });
      const edge = { polygonInterior: true };
      await measure([edge]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.includes('area = ') && x.includes('perimeter ') && x.includes('∠sum ')),
        'a polygon must give area/perimeter/angles: ' + t.join(' | ')
      );
      // two disjoint geodesics -> distance; two crossing -> angle
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.5, 0.45)),
          B = fr.constructPoint(H.C(0.5, 0.35)),
          C2 = fr.constructPoint(H.C(-0.5, -0.4)),
          D = fr.constructPoint(H.C(0.5, -0.45));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('geodesic', { parents: [C2.id, D.id] });
        fr.commit();
      });
      await measure([await onPath('geodesic', 0, 0.3), await onPath('geodesic', 1, 0.7)]);
      await showAll();
      t = await texts();
      assert(
        t.some((x) => x.startsWith('d(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'disjoint geodesics must give their distance: ' + t.join(' | ')
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(400);
      await build(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.5, 0.4)),
          B = fr.constructPoint(H.C(0.5, -0.4)),
          C2 = fr.constructPoint(H.C(-0.5, -0.4)),
          D = fr.constructPoint(H.C(0.5, 0.4));
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('geodesic', { parents: [C2.id, D.id] });
        fr.commit();
      });
      await measure([await onPath('geodesic', 0, 0.15), await onPath('geodesic', 1, 0.85)]);
      await showAll();
      t = await texts();
      const crossingDebug = await page.evaluate(() => ({
        objects: HyperFig.state.objects.map((o) => ({
          id: o.id,
          type: o.type,
          mode: o.mode,
          parents: o.parents,
        })),
        steps: [...steps],
        message: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        t.some((x) => x.startsWith('∠(') && Number.isFinite(Number(x.split(') = ')[1] || ''))),
        'crossing geodesics must give their angle: ' +
          t.join(' | ') +
          ' ' +
          JSON.stringify(crossingDebug)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('the Measurements tab: Enter makes a visible measurement, its switch toggles it, Delete removes it, JSON keeps the switches', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.constructPoint(H.C(-0.3, 0.2));
        fr.constructPoint(H.C(0.35, -0.1));
        fr.commit();
      });
      const pnt = async (i) =>
        page.evaluate((i) => {
          const fr = window.HyperFig,
            o = fr.state.objects.filter((x) => x.type === 'point')[i],
            r = fr.resolve(o.id),
            screen = toScreen(r.point),
            vb = document.getElementById('canvas').getBoundingClientRect();
          return { x: vb.left + screen.x, y: vb.top + screen.y };
        }, i);
      await page.click('[data-tool="measure"]');
      await waitForInteraction(page);
      const a = await pnt(0),
        b2 = await pnt(1);
      await page.mouse.click(a.x, a.y);
      await page.waitForTimeout(110);
      await page.mouse.click(b2.x, b2.y);
      await page.waitForTimeout(110);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      const made = await page.evaluate(() => ({
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        rows: document.querySelectorAll('.mrow').length,
        show:
          document.querySelector('.measure-show') &&
          document.querySelector('.measure-show').checked,
        selected: [...window.HyperFig.selected],
      }));
      assert(
        made.tab === 'measurements' && made.rows === 1,
        'the tool must add a row in the Measurements tab: ' + JSON.stringify(made)
      );
      assert(made.show === true, 'a new measurement starts on the figure by default');
      assert(made.selected.length === 1, 'and its row (object) is selected');
      // the switch removes it from the figure; turning it back on restores it
      await page.uncheck('.measure-show');
      await waitForInteraction(page);
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length === 0),
        'the switch must remove the annotation'
      );
      await page.check('.measure-show');
      await page.waitForTimeout(150);
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length > 0),
        'the switch must draw the annotation'
      );
      assert(
        /measurementLabel/.test(await page.evaluate(() => window.HyperFig.exportTikZ())),
        'and export it'
      );
      // JSON keeps the switch; a reload restores it
      const json = await page.evaluate(() => JSON.stringify(window.HyperFig.state));
      assert(/\"show\":true/.test(json), 'JSON must keep the switch');
      // Delete removes the measurement (and its annotation)
      await page.click('.measure-del');
      await page.waitForTimeout(150);
      const gone = await page.evaluate(() => ({
        n: window.HyperFig.state.objects.filter((o) => o.type === 'measure').length,
        dom: document.querySelectorAll('[data-annotation="1"]').length,
        rows: document.querySelectorAll('.mrow').length,
      }));
      assert(
        gone.n === 0 && gone.dom === 0 && gone.rows === 0,
        'Delete must remove the measurement: ' + JSON.stringify(gone)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('measurements: the panel lists live values, a shown measurement exports as an arc + label, a hidden one does not', async () => {
    const { browser, page, errors } = await launch();
    try {
      // A scene whose values are exact (d = log 2, an angle of π/2), spread over the canvas: the default view fits the
      // drawing into the shorter side, so points at tanh(log 2 / 2) ≈ 0.33 of the radius would sit on the frame's edge.
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const r = Math.tanh(Math.log(2) / 2);
        const A = fr.constructPoint(H.C(0, 0));
        const B = fr.constructPoint(H.C(r, 0));
        const C2 = fr.constructPoint(H.C(0, -r));
        const D = fr.constructPoint(H.C(-r, 0));
        const g1 = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          g2 = fr.newObject('geodesic', { parents: [A.id, C2.id] }),
          g3 = fr.newObject('geodesic', { parents: [D.id, A.id] });
        const poly = fr.newObject('polygon', { parents: [A.id, B.id, C2.id] });
        window.__ids = { A: A.id, B: B.id, g1: g1.id, g2: g2.id, g3: g3.id, poly: poly.id };
        fr.commit();
        fr.render();
      });
      const md = async (src) => page.evaluate(src);
      // measurements made directly (the tool is covered in the round-14 test): distance A-B, angle g1/g2, area
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const id = window.__ids;
        for (const [k, parents] of [
          ['dist', [id.A, id.B]],
          ['angle', [id.g3, id.g2]],
          ['area', [id.poly]],
        ]) {
          const m = fr.newObject('measure', {
            parents,
            mode: k === 'area' ? 'area' : 'auto',
            show: false,
            annotateName: true,
            style: 'measurement',
          });
          fr.commit();
          fr.render();
        }
      });
      await page.click('[data-tab="measurements"]');
      await page.waitForTimeout(150);
      // the rows are typeset (KaTeX): their source is in textContent, their look is in the DOM
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('.mrow')].map((r) => ({
          text: r.querySelector('.mrow-main').textContent,
          src: r.querySelector('.mval').textContent,
        }))
      );
      assert(
        rows.some((r) => r.text.startsWith('d(A,B) = log 2')),
        'the distance must read log 2 exactly: ' + JSON.stringify(rows)
      );
      assert(
        rows.some((r) => r.text.startsWith('∠(') && r.src.includes('π/2')),
        'the angle must read π/2 exactly: ' + JSON.stringify(rows)
      );
      assert(
        await page.evaluate(() => document.querySelectorAll('.mrow .mval .katex').length === 0),
        'panel values stay plain text (only annotations and TikZ use LaTeX)'
      );
      assert(
        rows.some((r) => r.text.startsWith('area(')),
        'an area row: ' + JSON.stringify(rows)
      );
      // hidden by default: nothing exported, nothing drawn
      const hidden = await page.evaluate(() => ({
        tikz: exportItems().filter((it) => it.annotation).length,
        dom: document.querySelectorAll('[data-annotation="1"]').length,
      }));
      assert(
        hidden.tikz === 0 && hidden.dom === 0,
        'a hidden measurement must not be drawn or exported: ' + JSON.stringify(hidden)
      );
      // show the angle: an arc and a label in TikZ, in the figure, and it compiles
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const m = fr.state.objects
          .filter((o) => o.type === 'measure')
          .find((o) => measureData(o).kind === 'angle');
        m.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(/plot\[smooth\] coordinates/.test(tex), 'a shown angle must export as an arc');
      assert(
        /hypLabelA?\[measurementLabel\].*\\angle/.test(tex),
        'and a label with the angle: ' +
          tex
            .split('\n')
            .filter((l) => /measurementLabel/.test(l))
            .join(' | ')
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-measurement', tex);
      assert(
        !/plot(\[smooth\])? coordinates \{\}/.test(tex),
        'no empty plot coordinates in the export: ' +
          tex
            .split('\n')
            .filter((l) => /coordinates \{\}/.test(l))
            .join(' | ')
      );
      // every shown measurement exports, each with its own label
      await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects
          .filter((o) => o.type === 'measure')
          .forEach((o) => {
            o.show = true;
          });
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      {
        const texAll = await page.evaluate(() => window.HyperFig.exportTikZ());
        const labels = texAll
          .split('\n')
          .filter((l) => /^\s*\\hypLabel/.test(l) && /\[measurementLabel\]/.test(l));
        assert(
          labels.length === 3,
          'three shown measurements, three labels: ' + labels.join(' | ')
        );
        const others = labels.filter((l) => !/\\log 2/.test(l) && !/\\angle/.test(l));
        assert(
          labels.some((l) => /log 2/.test(l)) &&
            labels.some((l) => /\\angle/.test(l)) &&
            others.length === 1 &&
            / = \d+\.\d+\$/.test(others[0]),
          'one per kind (exact distance, exact angle, decimal area): ' + labels.join(' | ')
        );
        if (latexCheck.status === 0) compileTikZ('hyperfig-measurement-all', texAll);
      }
      // the area: shown, it is a closed outline with the label inside, and it compiles
      await page.evaluate(() => {
        const fr = window.HyperFig;
        const m = fr.state.objects
          .filter((o) => o.type === 'measure')
          .find((o) => measureData(o).kind === 'area');
        m.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(150);
      const tex2 = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(
        /\\draw\[hypPolygonStyle[^\]]*measurement[^\]]*\][\s\S]*?-- cycle;/.test(tex2),
        'a shown area must export as a closed outline: ' +
          tex2
            .split('\n')
            .filter((l) => /hypPolygonStyle/.test(l))
            .join(' | ')
      );
      assert(
        /measurementLabel[^\n]*area/.test(tex2),
        'and a label naming its area: ' +
          tex2
            .split('\n')
            .filter((l) => /hypLabelA?\[measurementLabel/.test(l))
            .join(' | ')
      );
      // the label's anchor is inside the figure (west anchor at the position), and it names the area (and its extent) in the panel
      const alabel = await page.evaluate(() => {
        const fr = window.HyperFig;
        const line =
          fr
            .exportTikZ()
            .split('\n')
            .filter((l) => /\[measurementLabel\]/.test(l))
            .filter((l) => !/\\log 2|\\angle/.test(l))[0] || '';
        const pts = fr.state.objects
          .filter((o) => o.type === 'point')
          .map((p) => fr.resolve(p.id).point);
        return { text: line, points: pts };
      });
      assert(
        /\[measurementLabel\]\{[^{}]*\}\{[^{}]*\}\{west\}/.test(alabel.text),
        'the area label is anchored west at its point: ' + alabel.text
      );
      {
        // its position is the centroid of the vertices, not one of them
        const m = /\[measurementLabel\]\{(-?[\d.]+)\}\{(-?[\d.]+)\}/.exec(alabel.text);
        assert(m, 'the area label has a position: ' + alabel.text);
        const at = C(+m[1], +m[2]),
          gap = Math.min(...alabel.points.map((p) => H.dist(at, C(p.x, p.y))));
        assert(gap > 0.02, 'the area label must not sit on a vertex: distance ' + gap);
      }
      // Plain-valued rows and LaTeX annotations are deliberately different paths now: the panel reads
      // `d(A,B) = log 2`, the annotation in the figure says `d(A,B) = \log 2`, with its name in maths.
      {
        const pair = await page.evaluate(() => ({
          rows: [...document.querySelectorAll('.mrow-main')].map((r) => r.textContent),
          labels: [...document.querySelectorAll('text.annotation-label')].map((t) => t.textContent),
        }));
        assert(pair.labels.length === 3, 'three labels on the figure: ' + JSON.stringify(pair));
        assert(
          pair.labels.some((l) => l.includes('\\operatorname{d}(A,B)') && l.includes('\\log 2')),
          'the distance annotation carries log 2 in LaTeX: ' + pair.labels.join(' | ')
        );
        assert(
          pair.labels.some((l) => l.includes('\\angle(g3,g2)') && l.includes('\\frac{\\pi}{2}')),
          'the angle annotation carries pi/2 in LaTeX: ' + pair.labels.join(' | ')
        );
        assert(
          pair.rows.some((r) => r === 'd(A,B) = log 2'),
          'and the row itself stays plain: ' + pair.rows.join(' | ')
        );
        assert(
          !/#\d/.test(pair.labels.join(' ')),
          'no placeholder names on the figure: ' + pair.labels.join(' | ')
        );
      }
      const areaRow = await page.evaluate(() =>
        [...document.querySelectorAll('.mrow-main')]
          .map((r) => r.textContent)
          .find((t) => t.startsWith('area('))
      );
      assert(
        /^area\(P1\) = [\d.]+ \(perimeter [\d.\u221e]+, \u2220sum [\d.\u221e]+\)$/.test(areaRow),
        'the area row carries its extent: ' + areaRow
      );
      assert(
        !/plot(\[smooth\])? coordinates \{\}/.test(tex2),
        'no empty plot coordinates for the area'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-measurement-area', tex2);
      // The shaded region is bounded by the geodesic sides, not by the chords between the vertices: a point between
      // one geodesic side and its chord is outside the shaded path.
      const outline = await page.evaluate(() => {
        const H = window.HyperGeometry;
        const A = H.C(0, 0),
          B = H.C(0.35, 0),
          C = H.C(0, 0.35),
          pts = [A, B, C];
        const g = H.geodesicFromPoints(B, C),
          arc = H.geodesicSegmentSamples(g, B, C, 24)[12],
          chord = H.lerp(B, C, 0.5),
          mid = H.lerp(chord, arc, 0.5);
        const out = polygonGeodesicOutline(pts, 'disk');
        return {
          between: mid,
          n: out.length,
          chordInside: pointInDrawnPolygon(mid, pts),
          arcInside: pointInDrawnPolygon(mid, out),
          arcVeryDiff: Math.hypot(chord.x - arc.x, chord.y - arc.y),
        };
      });
      assert(outline.n > 20, 'the area outline follows the geodesic sides: samples ' + outline.n);
      assert(outline.arcVeryDiff > 1e-3, 'the side is genuinely curved in these coordinates');
      assert(
        outline.chordInside && !outline.arcInside,
        'a point between the geodesic side and its chord is outside the shaded path: ' +
          JSON.stringify(outline)
      );
      const texOutline = await page.evaluate(() => {
        const H = window.HyperGeometry;
        const o = window.HyperFig.state.objects.find(
          (x) => x.type === 'measure' && measureData(x).kind === 'area' && x.show
        );
        return o
          ? annotationItems(o, 'disk', true).find((i) => i.kind === 'polygon').points.length
          : 0;
      });
      assert(
        texOutline > 20,
        'the exported area outline uses the same geodesic path: points ' + texOutline
      );
      assert(
        await page.evaluate(() => document.querySelectorAll('[data-annotation="1"]').length > 0),
        'the shown angle must be drawn on the figure'
      );
      // the panel's live values, as text
      const panelRows = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.mrow-main')].map((r) => r.textContent).join('§')
        );
      const before = await panelRows();
      assert(
        /d\(A,B\) = log 2§/.test(before) && before.split('§').length === 3,
        'three rows before the drag: ' + before
      );
      // Dragging a point with the panel open: press on empty canvas and move onto the point with the button down (in this
      // degenerate scene every vertex lies under one of the drawing paths, so that is how a drag on a crowded figure
      // starts); the panel must follow while the button is down, and lose the values again on one undo.
      await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.selected = new Set();
        for (const o of fr.state.objects) if (o.type === 'measure') o.show = true;
        fr.commit();
        fr.render();
      });
      await page.waitForTimeout(120);
      // Only the angle stays on the figure: the area's fill covers the triangle (vertices included), and this is a test
      // of live values, not of polygon picking.
      await page.evaluate(() => {
        const fr = window.HyperFig;
        for (const o of fr.state.objects)
          if (o.type === 'measure' && measureData(o).kind === 'area') o.show = false;
        fr.commit();
        fr.render();
      });
      await waitForInteraction(page);
      // a shown measurement's mark takes no pointer: its own path is transparent to picking
      assert(
        await page.evaluate(() => {
          const a = document.querySelector('#sceneLayer path.annotation');
          return !!a && getComputedStyle(a).pointerEvents === 'none';
        }),
        "a shown measurement's mark must not intercept the pointer"
      );
      // The scene is degenerate (vertices on each other's edges), so pan it in steps until one point's marker is the top
      // target — then drag that one. A point is only draggable where nothing is drawn over its handle.
      const handles = () =>
        page.evaluate(() => {
          const svg = document.getElementById('canvas'),
            fr = window.HyperFig;
          return fr.state.objects
            .filter((o) => o.type === 'point')
            .map((o) => {
              const mark = [...svg.querySelectorAll('circle')].find(
                (c) => c.closest('[data-id]') && c.closest('[data-id]').dataset.id === o.id
              );
              const r = mark.getBoundingClientRect(),
                cx = r.left + r.width / 2,
                cy = r.top + r.height / 2;
              const hit = document.elementFromPoint(cx, cy);
              return {
                id: o.id,
                x: cx,
                y: cy,
                top: pickAtScreenPoint({
                  x: cx - document.getElementById('canvas').getBoundingClientRect().left,
                  y: cy - document.getElementById('canvas').getBoundingClientRect().top,
                }),
              };
            });
        });
      // Choose the central point by its id (its marker is the draggable handle); no exploratory pans, so coordinates
      // stay pinned to the figure we just built.
      const pointA = await page.evaluate(() => window.__ids.A);
      const pos = (await handles()).find((q) => q.id === pointA && q.top === q.id);
      assert(
        pos,
        'a point must be draggable somewhere on the figure: ' + JSON.stringify(await handles())
      );
      assert(/d\(A,B\) = log 2/.test(before), 'the exact value before any pan: ' + before);
      const before2 = await panelRows();
      await page.mouse.move(pos.x, pos.y);
      await page.mouse.down();
      await page.mouse.move(pos.x + 90, pos.y + 50, { steps: 8 });
      await waitForInteraction(page);
      const during = await panelRows();
      assert(
        during !== before2,
        'the panel must update while dragging, before the pointer is released: ' + during
      );
      await page.mouse.up();
      await page.waitForTimeout(250);
      assert(
        (await panelRows()) === during,
        'the released value is the dragging value: ' + (await panelRows())
      );
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(250);
      assert(
        (await panelRows()) === before2,
        'one undo restores every panel value: ' + (await panelRows())
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('selection opens its own tab; the context strip shows the active tool only', async () => {
    const { browser, page, errors } = await launch();
    try {
      // no active options with the select tool
      const start = await page.evaluate(() => ({
        empty: document.getElementById('toolStrip').classList.contains('empty'),
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        inspector: document.getElementById('inspector').textContent,
      }));
      assert(start.empty, 'the context strip is empty for the Select tool');
      assert(
        /Nothing selected/.test(start.inspector),
        'the Selection tab says so when nothing is selected'
      );
      // the strip shows the measure options alone when measuring, and the circle ones for the circle tool
      await page.click('[data-tool="measure"]');
      await page.waitForTimeout(120);
      const opts = await page.evaluate(() => ({
        hidden: document.getElementById('toolStrip').classList.contains('empty'),
        measure: document.querySelector('[data-options-for="measure"]').hidden,
        circle: document.querySelector('[data-options-for="circle"]').hidden,
        quantity: document.querySelector(
          '[data-options-for="circle atDistance hypercycle horocycle rotate translate ray"]'
        ).hidden,
      }));
      assert(
        opts.hidden === false && !opts.measure,
        'the Measure tool must show its options: ' + JSON.stringify(opts)
      );
      assert(opts.circle && opts.quantity, 'only the active tool has options in the strip');
      await page.click('[data-tool="circle"]');
      await page.waitForTimeout(120);
      assert(
        await page.evaluate(
          () =>
            !document.querySelector('[data-options-for="circle"]').hidden &&
            !document.getElementById('circleMode').closest('.optgroup').hidden
        ),
        'the circle construction belongs to the circle tool'
      );
      // selecting a geodesic opens the Selection tab, and another tab sticks afterwards
      const pt = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.3, 0.2)),
          B = fr.constructPoint(H.C(0.35, -0.1));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.selected = new Set([g.id]);
        fr.render();
        return g.id;
      });
      const tab = await page.evaluate(
        () => document.querySelector('.tab[aria-selected="true"]').dataset.tab
      );
      assert(tab === 'selection', 'selecting an object activates the Selection tab: ' + tab);
      assert(
        await page.evaluate(() => !document.getElementById('objectStyle')),
        'the Selection inspector has no duplicate default-style selectors'
      );
      await page.click('[data-tab="layers"]');
      await waitForInteraction(page);
      assert(
        (await page.evaluate(
          () => document.querySelector('.tab[aria-selected="true"]').dataset.tab
        )) === 'layers',
        'another tab stays open while the selection is kept'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('text objects: the tool creates LaTeX text, it pins and drags, and both exports carry it', async () => {
    const { browser, page, errors } = await launch();
    const external = [];
    try {
      await page.route(/^https?:\/\//, (r) => {
        external.push(r.request.url());
        return r.abort();
      });
      // real text creation at a canvas point (outside the disk is allowed), with a new line on Shift+Enter
      await page.click('[data-tool="text"]');
      await page.mouse.click(330, 210);
      await page.locator('#textEditorInput').fill('the geodesic $\\gamma$');
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.type('has length $\\log 2$');
      await waitForInteraction(page);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      const made = await page.evaluate(() => {
        const o = window.HyperFig.state.objects.find((x) => x.type === 'text');
        return {
          n: window.HyperFig.state.objects.filter((x) => x.type === 'text').length,
          text: o && o.text,
          render:
            document.querySelector('#labelLayer .tex-object') &&
            document.querySelector('#labelLayer .tex-object').textContent,
          katex: document.querySelectorAll('#labelLayer .tex-object .katex').length,
          empty: document.querySelectorAll('#textEditor').length,
        };
      });
      assert(
        made.n === 1 && made.text === 'the geodesic $\\gamma$\nhas length $\\log 2$',
        'the typed content is preserved with its new line: ' + JSON.stringify(made)
      );
      assert(made.empty === 0, 'the inline editor closes on Enter');
      assert(
        made.katex > 0 && /γ/.test(made.render) && !made.render.includes('$'),
        'the text inline maths is typeset, not printed as source: ' + made.render
      );
      // size, alignment and the math option are in the inspector (the same object JSON as the editor writes)
      const id = await page.evaluate(
        () => window.HyperFig.state.objects.find((x) => x.type === 'text').id
      );
      if (await page.$('[data-tab="selection"]')) await page.click('[data-tab="selection"]');
      await page.evaluate(() => {
        document.getElementById('textSize').value = 'large';
        document.getElementById('textSize').dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'text' && x.fs === 'large')
      );
      await page.evaluate(() => {
        document.getElementById('textAlign').value = 'center';
        document.getElementById('textAlign').dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'text' && x.align === 'center')
      );
      await page.check('#textMath');
      const props = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'text');
        fr.commit();
        fr.render();
        const serialized = JSON.stringify(fr.state);
        return {
          fs: o.fs,
          align: o.align,
          math: o.math,
          pin: o.pin,
          saved: /"text"/.test(serialized),
        };
      });
      assert(
        props.fs === 'large' && props.align === 'center' && props.math === true && props.saved,
        'size, alignment and math are object data: ' + JSON.stringify(props)
      );
      // pinning follows the point, with its offset in the object's coordinates
      const before = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.25, 0.1));
        A.label = '\\alpha';
        fr.commit();
        const t = fr.state.objects.find((x) => x.type === 'text');
        t.pin = { kind: 'point', target: A.id, offset: { x: 0.02, y: 0.04 } };
        fr.commit();
        fr.render();
        const at = textPosition(t).point;
        return { A: fr.resolve(A.id).point, at, id: A.id };
      });
      assert(
        Math.abs(before.at.x - (before.A.x + 0.02)) < 1e-8 &&
          Math.abs(before.at.y - (before.A.y + 0.04)) < 1e-8,
        'the pinned text sits at the point with its offset'
      );
      const moved = await page.evaluate((id) => {
        const fr = window.HyperFig,
          H = window.HyperGeometry,
          o = fr.state.objects.find((x) => x.id === id);
        const p = fr.resolve(id).point;
        o.x = numberExpr(p.x + 0.1);
        o.y = numberExpr(p.y - 0.06);
        fr.commit();
        fr.render();
        return {
          A: fr.resolve(id).point,
          at: textPosition(fr.state.objects.find((x) => x.type === 'text')).point,
        };
      }, before.id);
      assert(
        Math.abs(moved.at.x - (moved.A.x + 0.02)) < 1e-8 &&
          Math.abs(moved.at.y - (moved.A.y + 0.04)) < 1e-8,
        'and follows the moved point: ' + JSON.stringify(moved)
      );
      assert(
        await page.evaluate(
          () =>
            document.querySelector('#labelLayer .tex-overlay:not(.tex-object)') &&
            document
              .querySelector('#labelLayer .tex-overlay:not(.tex-object)')
              .textContent.includes('α')
        ),
        'an object label is typeset with its LaTeX control word'
      );
      // direct dragging (as a free text object): the pointer moves the whole text box, not its source string
      await page.click('[data-tool="select"]');
      const dp = await page.evaluate(() => {
        const fr = window.HyperFig,
          t = fr.state.objects.find((x) => x.type === 'text');
        t.pin = null;
        for (const q of fr.state.objects) if (q.type === 'point') q.visible = false;
        fr.commit();
        fr.render();
        const svg = document.getElementById('canvas'),
          rect = svg.getBoundingClientRect(),
          s = toScreen(textPosition(t).point);
        fr.selected = new Set([t.id]);
        return {
          id: t.id,
          x: rect.left + s.x,
          y: rect.top + s.y,
          orig: { x: textPosition(t).point.x, y: textPosition(t).point.y },
        };
      });
      await page.mouse.move(dp.x, dp.y);
      await page.mouse.down();
      await page.mouse.move(dp.x + 80, dp.y + 35, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(180);
      const after = await page.evaluate(() => {
        const fr = window.HyperFig;
        const t = fr.state.objects.find((x) => x.type === 'text');
        return { id: t.id, text: t.text, x: t.pin === null, position: textPosition(t).point };
      });
      assert(
        after.id === dp.id && after.text && after.position.x !== dp.orig.x,
        'dragging moves the text, not its text: ' + JSON.stringify({ dp, after })
      );
      // TikZ gets the content verbatim and compiles; SVG gets flattened text with its fonts, no foreignObject.
      // JSON: round-trip the scene, not just its tags: the text, its size/alignment and its pin must survive
      const round = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'text');
        const stored = JSON.stringify(fr.state);
        window.HyperFigApp.loadScene(stored);
        const read = window.HyperFig.state.objects.find((x) => x.type === 'text');
        return {
          id: read.id,
          text: read.text,
          fs: read.fs,
          align: read.align,
          math: read.math,
          pin: read.pin,
        };
      });
      assert(
        round.id === after.id &&
          round.fs === 'large' &&
          round.align === 'center' &&
          round.math === true &&
          round.text,
        'JSON must preserve a text object'
      );
      await page.evaluate(() => {
        window.confirm = () => true;
      });
      const svg = await page.evaluate(() => window.HyperFig.exportSVG());
      assert(
        /<text/.test(svg) && svg.includes('@font-face'),
        'the SVG keeps glyph runs and their fonts: ' +
          JSON.stringify({
            hasFont: svg.includes('@font-face'),
            boxes: (svg.match(/textbox/g) || []).length,
          })
      );
      assert(
        !/foreignObject/.test(svg),
        'SVG must not rely on foreignObject: it carries flattened glyph runs'
      );
      assert(/data:font\/woff2/.test(svg), 'the KaTeX fonts travel inside the SVG as data URLs');

      const exports = await page.evaluate(() => ({ tex: window.HyperFig.exportTikZ() }));
      assert(
        /\\node\[[^\n]*draw=none[^\n]*has length /.test(exports.tex) ||
          /has length/.test(exports.tex),
        'the text appears in the exported TikZ'
      );
      assert(/node/.test(exports.tex), 'text objects become TikZ nodes');
      if (latexCheck.status === 0) compileTikZ('hyperfig-text-pinned', exports.tex, true);
      // escape removes the editor and an empty new text is not committed
      await page.click('[data-tool="text"]');
      await page.mouse.click(390, 120);
      await page.keyboard.type('discard');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      const left = await page.evaluate(() => ({
        n: window.HyperFig.state.objects.filter((o) => o.type === 'text').length,
        ed: document.querySelectorAll('#textEditor').length,
      }));
      assert(
        left.n === 1 && left.ed === 0,
        'Escape cancels the editor, leaving no blank text object: ' + JSON.stringify(left)
      );
      // no network even after a file:// reload (the browser would fail a network font/script fetch here)
      await page.reload();
      await page.waitForTimeout(600);
      assert(
        external.length === 0,
        'no request left the single offline HTML file: ' + JSON.stringify(external)
      );
      assert(
        await page.evaluate(
          () =>
            typeof window.katex === 'object' &&
            window.katex.version === '0.16.25' &&
            document.fonts.size === 20
        ),
        'KaTeX and its 20 fonts are bundled'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Klein paths and polygons meet their own vertices (model map applied once)', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.35, 0)),
          C = fr.constructPoint(H.C(0, 0.35));
        const ids = {
          g: fr.newObject('geodesic', { parents: [A.id, B.id] }).id,
          polygon: fr.newObject('polygon', { parents: [A.id, B.id, C.id] }).id,
        };
        window.__kleinIds = ids;
        fr.commit();
        fr.render();
      });
      await page.click('[data-model="klein"]');
      await page.waitForTimeout(160);
      const geometry = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const vertices = fr.state.objects
          .filter((o) => o.type === 'point')
          .map((o) => {
            const p = fr.resolve(o.id).point;
            return { id: o.id, x: toScreen(p).x, y: toScreen(p).y }; // toScreen changes model already
          });
        const reads = (id) => {
          const el = document.querySelector('#sceneLayer g[data-id="' + id + '"] path.object');
          const raw = el.getAttribute('d').replace(/z/gi, '');
          return [...raw.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [
            Number(m[1]),
            Number(m[2]),
          ]);
        };
        return {
          vertices,
          polygon: reads(window.__kleinIds.polygon),
          geodesic: reads(window.__kleinIds.g),
        };
      });
      assert(
        geometry.polygon.length >= 3,
        'the polygon outline has its vertices: ' + JSON.stringify(geometry)
      );
      for (const v of geometry.vertices) {
        const best = geometry.polygon.reduce(
          (min, p) => Math.min(min, Math.hypot(p[0] - v.x, p[1] - v.y)),
          Infinity
        );
        assert(best <= 0.5, 'polygon path must pass within 0.5 px of ' + v.id + ': ' + best);
      }
      const segDist = (v, a, b) => {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          kk = dx * dx + dy * dy;
        if (!(kk > 0)) return Math.hypot(v.x - a[0], v.y - a[1]);
        const t = Math.max(0, Math.min(1, ((v.x - a[0]) * dx + (v.y - a[1]) * dy) / kk));
        return Math.hypot(v.x - a[0] - t * dx, v.y - a[1] - t * dy);
      };
      for (const v of geometry.vertices.filter((v) => v.id !== geometry.vertices[2].id)) {
        const best = geometry.geodesic.reduce(
          (min, p, i) => (i ? Math.min(min, segDist(v, geometry.geodesic[i - 1], p)) : min),
          Infinity
        );
        assert(best <= 0.5, 'the geodesic must pass through its two defining points: ' + best);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('the half-plane boundary really is the real axis (all points above it)', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        for (const [x, y] of [
          [0, 0],
          [0.35, 0],
          [0, 0.35],
          [-0.3, -0.2],
        ])
          fr.constructPoint(H.C(x, y));
        fr.commit();
        fr.render();
      });
      await page.click('[data-model="halfplane"]');
      await page.waitForTimeout(120);
      const read = await page.evaluate(() => ({
        axis: +document.querySelector('#overlayLayer line[data-boundary="1"]').getAttribute('y1'),
        points: [...document.querySelectorAll('#sceneLayer circle.point')].map(
          (c) => +c.getAttribute('cy')
        ),
      }));
      for (const y of read.points)
        assert(y < read.axis, `a point is below the drawn boundary: ${y} >= ${read.axis}`);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('polygon strokes, fills and exports share one sampled geodesic outline', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        fr.state.styles = clonePreset('paper');
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.35, 0)),
          C = fr.constructPoint(H.C(0, 0.35));
        const p = fr.newObject('polygon', { parents: [A.id, B.id, C.id], style: 'accent' });
        window.__polyId = p.id;
        fr.commit();
        fr.render();
      });
      const read = () =>
        page.evaluate(() => {
          const id = window.__polyId;
          const stroke = document
              .querySelector('#sceneLayer g[data-id="' + id + '"] path.object')
              .getAttribute('d'),
            fill = document
              .querySelector('#sceneLayer g[data-id="' + id + '"] path.poly-fill')
              .getAttribute('d');
          return {
            stroke,
            fill,
            n: polygonGeodesicOutline(window.HyperFig.resolve(id).points, state.view.model).length,
          };
        });
      for (const model of ['disk', 'klein', 'halfplane']) {
        await page.click('[data-model="' + model + '"]');
        await page.waitForTimeout(130);
        const r = await read();
        assert(
          r.stroke === r.fill,
          'fill and stroke differ in ' + model + ': ' + JSON.stringify(r)
        );
        assert(r.n >= 60, 'polygon must keep its geodesic outline in ' + model);
      }
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      assert(
        /\\fill\[[^\n]*fill opacity=0\.1\]/.test(tex),
        'the exported polygon has an actual filled region'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('panel tab labels fit in three compact rows with full names on hover', async () => {
    const { browser, page, errors } = await launch();
    try {
      const tabs = await page.evaluate(() =>
        [...document.querySelectorAll('.tabstrip .tab')].map((t) => ({
          id: t.dataset.tab,
          text: t.textContent,
          title: t.title,
          client: t.clientWidth,
          scroll: t.scrollWidth,
          overflow: getComputedStyle(t).textOverflow,
        }))
      );
      assert(tabs.length === 8, 'all eight tabs remain');
      assert(
        tabs.every((t) => t.title && t.text && t.text.length > 0 && t.overflow !== 'ellipsis'),
        'no ellipsis in a tab label: ' + JSON.stringify(tabs)
      );
      assert(
        tabs.some((t) => t.title === 'Selection') && tabs.some((t) => t.title === 'Measurements'),
        'full names stay on hover'
      );
      for (const t of tabs)
        assert(t.scroll <= t.client + 1, 'a label is wider than its tab: ' + JSON.stringify(t));
      const dims = await page.evaluate(() => ({
        row: document.querySelector('.tabstrip').getBoundingClientRect().height,
        tabs: [...document.querySelectorAll('.tab')].map((t) => t.getBoundingClientRect().top),
      }));
      assert(
        Math.min(...dims.tabs) < Math.max(...dims.tabs),
        'tabs use more than one row at 246 px or narrower'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('TikZ keeps labels outside the clip scope and fills an area outline', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(0.2, -0.8)),
          B = fr.constructPoint(H.C(0.85, -0.65)),
          C = fr.constructPoint(H.C(0.55, -0.94));
        A.label = '\\\\alpha';
        const p = fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
        fr.newObject('measure', {
          parents: [p.id],
          mode: 'area',
          show: true,
          annotateName: true,
          style: 'measurement',
        });
        fr.newObject('text', {
          visible: true,
          x: H.Num(-0.2),
          y: H.Num(-1.1),
          text: 'outside the disk: $\\gamma$',
          math: false,
          fs: 'normal',
          align: 'center',
        });
        fr.commit();
        fr.render();
      });
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      const body = tex.slice(tex.indexOf('\\begin{scope}'));
      const scopeEnd = body.lastIndexOf('\\end{scope}');
      assert(scopeEnd >= 0, 'the clip must be bounded by \\begin{scope}...\\end{scope}');
      const ends = ['\\hypLabelA[', '\\hypLabelD[', '\\node[']
        .map((x) => body.indexOf(x))
        .filter((i) => i >= 0);
      assert(
        ends.every((i) => i > scopeEnd),
        'labels after the scope: ' + ends.join(',') + ' instead of all after ' + scopeEnd
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-text-outside-clip', tex, true);
      assert(
        /\\fill\[[^\n]*fill opacity=0\.08\]/.test(tex),
        'the area annotation has the same fill opacity as on screen'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('TikZ emits every clipped geometry item before ending the scope', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        const A = fr.constructPoint(H.C(-0.25, 0.1)),
          B = fr.constructPoint(H.C(0.35, -0.1)),
          C = fr.constructPoint(H.C(0, 0.35));
        A.label = '\\alpha';
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          p = fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
        fr.newObject('arc', { parents: [g.id, A.id, B.id] });
        fr.newObject('measure', {
          parents: [p.id],
          mode: 'area',
          show: true,
          annotateName: true,
          style: 'measurement',
        });
        fr.commit();
        fr.render();
      });
      const tex = await page.evaluate(() => window.HyperFig.exportTikZ());
      const clip = tex.indexOf('\\clip'),
        end = tex.lastIndexOf('\\end{scope}');
      assert(clip >= 0 && end > clip, 'one scope holds all curves, then ends');
      for (const macros of [
        ['\\hypPoint'],
        ['\\hypPolygon'],
        ['\\hypGeodesic', '\\draw[hypGeodesicStyle'],
        ['\\fill'],
      ]) {
        const locations = macros.map((macro) => tex.indexOf(macro, clip)).filter((i) => i >= 0),
          i = Math.min(...locations);
        assert(locations.length, 'a ' + macros.join(' or ') + ' is expected in the figure');
        assert(
          i > clip && i < end,
          macros.join(' or ') +
            ' must be between \\clip and \\end{scope}, got ' +
            i +
            ' (clip ' +
            clip +
            ', end ' +
            end +
            ')'
        );
      }
      const exactArc = tex.indexOf('arc[radius=', clip);
      assert(
        exactArc > clip && exactArc < end,
        'the finite arc stays between \\clip and \\end{scope}'
      );
      for (const macro of ['\\hypLabelA[', '\\hypLabelD[', '\\node[']) {
        let i = tex.indexOf(macro, clip);
        if (i >= 0) assert(i > end, macro + ' belongs after the scope ended');
      }
      if (latexCheck.status === 0) compileTikZ('hyperfig-clip-order', tex, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('three-layer {7,3} and (2,3,7) exact SVG/TikZ exports contain every tile and unique edge, stay small and compile', async () => {
    const { browser, page, errors } = await launch();
    try {
      const regular = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.newObject('tessellation', { p: 7, q: 3, layers: 3 });
        fr.commit();
        fr.render();
        window.confirm = () => false;
        return { items: fr.exportItems().length, tex: fr.exportTikZ(), svg: fr.exportSVG() };
      });
      assert(regular.items === 29, '{7,3} three layers: ' + regular.items);
      const regularSvgTiles = new Set(
        [...regular.svg.matchAll(/data-tile-index="(\d+)"/g)].map((m) => m[1])
      );
      assert(regularSvgTiles.size === 29, 'SVG regular tile count ' + regularSvgTiles.size);
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-73', regular.tex);
      const triangle = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.newObject('triangleTiling', {
          p: 2,
          q: 3,
          r: 7,
          layers: 3,
          colouring: 'checkerboard',
          draw: 'triangles',
        });
        fr.commit();
        fr.render();
        const o = fr.state.objects[0],
          r = fr.resolve(o.id),
          items = fr.exportItems(),
          edges = items.filter((x) => x.kind === 'tileArc' || x.kind === 'tileLine'),
          point = (z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9),
          expected = new Set();
        for (const tile of r.tiling.triangles)
          for (let i = 0; i < 3; i++)
            expected.add([point(tile.points[i]), point(tile.points[(i + 1) % 3])].sort().join('|'));
        return {
          items: items.length,
          fills: items.filter((x) => x.kind === 'tilePolygon').length,
          edges: edges.length,
          uniqueEdges: new Set(edges.map((s) => [point(s.a), point(s.b)].sort().join('|'))).size,
          expectedEdges: expected.size,
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          p: r.tiling.p,
          q: r.tiling.q,
          r: r.tiling.r,
          triangles: r.tiling.triangles.length,
          polygons: r.tiling.polygons.length,
        };
      });
      assert(
        triangle.p === 2 && triangle.q === 3 && triangle.r === 7,
        'canonical triangle parameters'
      );
      assert(
        triangle.items === 1092 &&
          triangle.fills === 406 &&
          triangle.edges === 686 &&
          triangle.triangles === 406 &&
          triangle.polygons === 29,
        JSON.stringify(triangle)
      );
      assert(
        triangle.uniqueEdges === triangle.expectedEdges &&
          triangle.edges === triangle.expectedEdges,
        'each shared triangle edge is emitted exactly once'
      );
      assert(
        (triangle.svg.match(/data-tile-kind="triangle"/g) || []).length === 406,
        'SVG triangle count'
      );
      assert(
        (triangle.svg.match(/class="object tiling-edge"/g) || []).length === 686,
        'SVG unique triangle-edge count'
      );
      assert(
        Buffer.byteLength(triangle.tex) < 200000,
        'three-layer all-triangles TikZ is ' + Buffer.byteLength(triangle.tex) + ' bytes'
      );
      assert(
        /arc\[radius=/.test(triangle.tex) && !/\\hypArc\[|\\hypPolygon\[/.test(triangle.tex),
        'TikZ uses direct exact arc commands'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-237', triangle.tex);
      const modes = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0],
          count = () => {
            const items = fr.exportItems();
            return {
              items: items.length,
              fills: items.filter((x) => x.kind === 'tilePolygon').length,
              edges: items.filter((x) => x.kind === 'tileArc' || x.kind === 'tileLine').length,
            };
          };
        o.draw = 'polygons';
        fr.render();
        const polygons = count();
        o.draw = 'both';
        fr.render();
        return { polygons, both: count(), tex: fr.exportTikZ() };
      });
      assert(
        modes.polygons.items === 169 && modes.polygons.fills === 29 && modes.polygons.edges === 140,
        'r-polygon fills and unique edges: ' + JSON.stringify(modes.polygons)
      );
      assert(
        modes.both.items === 1261 && modes.both.fills === 435 && modes.both.edges === 826,
        'combined export mode: ' + JSON.stringify(modes.both)
      );
      assert(
        Buffer.byteLength(modes.tex) < 200000,
        'three-layer combined TikZ is ' + Buffer.byteLength(modes.tex) + ' bytes'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-corona-237-both', modes.tex);
      const geometry = await page.evaluate(() => {
        const H = window.HyperGeometry,
          fr = window.HyperFig,
          o = fr.state.objects[0],
          out = {};
        for (const model of ['disk', 'klein', 'halfplane']) {
          setModel(model);
          const r = fr.resolve(o.id),
            M = model === 'disk' ? (z) => z : model === 'klein' ? H.klein : H.uhp;
          let radial = 0,
            collinear = 0,
            angular = 0;
          for (const tile of r.tiling.triangles)
            for (let i = 0; i < 3; i++) {
              const a = tile.points[i],
                b = tile.points[(i + 1) % 3],
                s = tilingSide(a, b, model),
                mid = M(H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 2)[1]);
              if (s.kind === 'tileArc') {
                radial = Math.max(
                  radial,
                  Math.abs(H.abs(H.sub(s.a, s.c)) - s.radius),
                  Math.abs(H.abs(H.sub(s.b, s.c)) - s.radius),
                  Math.abs(H.abs(H.sub(mid, s.c)) - s.radius)
                );
                const ma = Math.atan2(mid.y - s.c.y, mid.x - s.c.x),
                  span =
                    s.delta > 0
                      ? (((ma - s.start) % H.TAU) + H.TAU) % H.TAU
                      : (((s.start - ma) % H.TAU) + H.TAU) % H.TAU;
                angular = Math.max(angular, Math.max(0, span - Math.abs(s.delta)));
              } else {
                collinear = Math.max(
                  collinear,
                  Math.abs(H.cross(H.sub(s.b, s.a), H.sub(mid, s.a))) /
                    Math.max(1e-15, H.abs(H.sub(s.b, s.a)))
                );
              }
            }
          out[model] = { radial, collinear, angular };
        }
        return out;
      });
      for (const [model, g] of Object.entries(geometry)) {
        close(g.radial, 0, 2e-8, model + ' exact arc radius');
        close(g.collinear, 0, 2e-8, model + ' straight-side midpoint');
        close(g.angular, 0, 1e-8, model + ' arc follows the segment');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('unordered triangle and polygon families match in both display and export modes', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const [P, Q, R, triangles, polygons, sides] of [
        [2, 5, 4, 104, 13, 4],
        [2, 7, 3, 96, 16, 3],
      ]) {
        const got = await page.evaluate(
          ({ P, Q, R }) => {
            const fr = window.HyperFig;
            fr.state.objects = [];
            const o = fr.newObject('triangleTiling', {
              p: P,
              q: Q,
              r: R,
              layers: 2,
              draw: 'both',
              colouring: 'checkerboard',
            });
            fr.commit();
            fr.render();
            const t = fr.resolve(o.id).tiling,
              items = fr.exportItems();
            return {
              p: t.p,
              q: t.q,
              r: t.r,
              triangles: t.triangles.length,
              polygons: t.polygons.length,
              canvasTriangles: document.querySelectorAll('[data-tile-kind="triangle"]').length,
              canvasPolygons: document.querySelectorAll('[data-tile-kind="polygon"]').length,
              exportedTriangles: items.filter(
                (x) => x.kind === 'tilePolygon' && x.comment.startsWith('triangle tile ')
              ).length,
              exportedPolygons: items.filter(
                (x) => x.kind === 'tilePolygon' && x.comment.startsWith('polygon tile ')
              ).length,
              firstPolygonSides: t.polygons[0].points.length,
            };
          },
          { P, Q, R }
        );
        assert(
          got.p === P && got.q === Q && got.r === R,
          'displayed/exported triple uses entered values'
        );
        assert(
          got.triangles === triangles &&
            got.canvasTriangles === triangles &&
            got.exportedTriangles === triangles,
          `(${P},${Q},${R}) both-mode triangles: ${JSON.stringify(got)}`
        );
        assert(
          got.polygons === polygons &&
            got.canvasPolygons === polygons &&
            got.exportedPolygons === polygons &&
            got.firstPolygonSides === sides,
          `(${P},${Q},${R}) both-mode polygons: ${JSON.stringify(got)}`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('tiling TikZ fills use connected paths and both custom colours in source, SVG and rendered PDF', async () => {
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig;
        fr.state.objects = [];
        fr.newObject('triangleTiling', {
          p: 2,
          q: 3,
          r: 7,
          layers: 2,
          colouring: 'checkerboard',
          draw: 'triangles',
          override: {
            color: '#123456',
            fill: 'light',
            fillColor: '#1769aa',
            fillOpacity: 0.16,
            secondFill: '#e08a1e',
            secondFillOpacity: 0.24,
          },
        });
        fr.commit();
        fr.render();
        window.confirm = () => false;
        const items = fr.exportItems();
        return {
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          fills: items
            .filter((x) => x.kind === 'tilePolygon' && x.filled)
            .map((x) => ({ role: x.tilingFill, colour: x.fillColor, opacity: x.fillOpacity })),
        };
      });
      assert(
        out.fills.length === 112 &&
          out.fills.filter(
            (x) => x.role === 'first' && x.colour === '#1769aa' && x.opacity === 0.16
          ).length === 56 &&
          out.fills.filter(
            (x) => x.role === 'second' && x.colour === '#e08a1e' && x.opacity === 0.24
          ).length === 56,
        'both fill items are exported'
      );
      const fills = [...out.tex.matchAll(/\\fill\[[^\n]*\]([\s\S]*?-- cycle;)/g)];
      assert(fills.length === 112, 'one fill command per triangle');
      for (const m of fills) {
        assert(m[0].trimEnd().endsWith('-- cycle;'), 'tile is closed');
        assert(
          (m[0].match(/\\(?:fill|draw)\[/g) || []).length === 1,
          'each fill is one connected path: ' + m[0]
        );
      }
      assert(
        (
          out.tex.match(
            /\\definecolor\{hypLn\}\{RGB\}\{23,105,170\}\n(?:[ \t]*%[^\n]*\n)?[ \t]*\\fill\[hypLn,fill opacity=0\.16\]/g
          ) || []
        ).length === 56,
        'first fill colour is defined immediately before each filled path'
      );
      assert(
        (
          out.tex.match(
            /\\definecolor\{hypLn\}\{RGB\}\{224,138,30\}\n(?:[ \t]*%[^\n]*\n)?[ \t]*\\fill\[hypLn,fill opacity=0\.24\]/g
          ) || []
        ).length === 56,
        'second fill colour is defined immediately before each filled path'
      );
      assert(
        (out.svg.match(/fill="#1769aa" fill-opacity="0\.16"/g) || []).length === 56,
        'first SVG fill colour and opacity'
      );
      assert(
        (out.svg.match(/fill="#e08a1e" fill-opacity="0\.24"/g) || []).length === 56,
        'second SVG fill colour and opacity'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-r43-two-fills', out.tex);
        const raster = spawnSync(
          'pdftoppm',
          [
            '-r',
            '108',
            '-singlefile',
            '-png',
            'hyperfig-r43-two-fills.pdf',
            'hyperfig-r43-two-fills',
          ],
          { cwd: path.join(root, '.scratch'), encoding: 'utf8' }
        );
        assert(raster.status === 0, 'render filled PDF to PNG: ' + raster.stderr);
        const sampled = spawnSync(
          'python3',
          [
            '-c',
            `from PIL import Image\nfrom collections import Counter\nimport json\nim=Image.open('.scratch/hyperfig-r43-two-fills.png').convert('RGB');h=Counter(im.getdata());print(json.dumps({'blue':h[(218,231,241)],'orange':h[(248,227,201)],'stroke':h[(18,52,86)]}))`,
          ],
          { cwd: root, encoding: 'utf8' }
        );
        assert(sampled.status === 0, sampled.stderr);
        const counts = JSON.parse(sampled.stdout);
        assert(
          counts.blue > 100 && counts.orange > 100 && counts.stroke > 0,
          'rendered PDF contains both fill colours and independent stroke: ' + sampled.stdout
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('triangle tilings use two independent fills in inspector, canvas, SVG, compiled TikZ, swap and legacy JSON', async () => {
    const { browser, page, errors } = await launch();
    const change = async (id, value) =>
      page.locator('#' + id).evaluate((el, value) => {
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
    try {
      const defaults = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.newObject('triangleTiling', {
            p: 2,
            q: 4,
            r: 5,
            layers: 2,
            colouring: 'checkerboard',
            draw: 'triangles',
          });
        fr.selected = new Set([o.id]);
        fr.commit();
        fr.render();
        fr.updateInspector();
        return {
          legacy: saveText(),
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
        };
      });
      assert(
        defaults.tiles.length === 110 &&
          defaults.tiles.every((t) =>
            t.role === 'first'
              ? t.fill === '#000000' && t.opacity === '0.16'
              : t.role === 'second' && t.fill === 'none'
          ),
        'legacy checkerboard appearance: ' + JSON.stringify(defaults.tiles.slice(0, 4))
      );
      for (const id of [
        'ovFill',
        'ovFillColor',
        'ovFillOpacity',
        'ovSecondFill',
        'ovSecondFillColor',
        'ovSecondFillOpacity',
      ])
        assert((await page.locator('#' + id).count()) === 1, 'tiling inspector control ' + id);
      await page.selectOption('#ovFill', 'light');
      await change('ovFillColor', '#ff0000');
      await change('ovFillOpacity', '0.25');
      await page.selectOption('#ovSecondFill', 'light');
      await change('ovSecondFillColor', '#0000ff');
      await change('ovSecondFillOpacity', '0.40');
      await change('ovColor', '#102030');
      const custom = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        fr.render();
        fr.updateInspector();
        window.confirm = () => false;
        const items = fr.exportItems();
        return {
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
          strokes: [...document.querySelectorAll('.tiling-edge')].map((e) =>
            e.getAttribute('stroke')
          ),
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          saved: saveText(),
          fills: items
            .filter((x) => x.kind === 'tilePolygon' && x.filled)
            .map((x) => ({ role: x.tilingFill, colour: x.fillColor, opacity: x.fillOpacity })),
          controls: Object.fromEntries(
            ['ovFillColor', 'ovFillOpacity', 'ovSecondFillColor', 'ovSecondFillOpacity'].map(
              (id) => [id, document.getElementById(id).value]
            )
          ),
        };
      });
      assert(
        custom.controls.ovFillColor === '#ff0000' &&
          custom.controls.ovFillOpacity === '0.25' &&
          custom.controls.ovSecondFillColor === '#0000ff' &&
          custom.controls.ovSecondFillOpacity === '0.40',
        'inspector values: ' + JSON.stringify(custom.controls)
      );
      assert(
        custom.fills.length === 110,
        'all triangle halves have a fill with two colours enabled'
      );
      for (const [role, colour, opacity] of [
        ['first', '#ff0000', 0.25],
        ['second', '#0000ff', 0.4],
      ]) {
        assert(
          custom.tiles.filter((t) => t.role === role).length === 55 &&
            custom.tiles
              .filter((t) => t.role === role)
              .every((t) => t.fill === colour && t.opacity === String(opacity)),
          role + ' canvas fill'
        );
        assert(
          custom.fills.filter((t) => t.role === role).length === 55 &&
            custom.fills
              .filter((t) => t.role === role)
              .every((t) => t.colour === colour && t.opacity === opacity),
          role + ' export-item fill'
        );
        assert(
          (custom.svg.match(new RegExp(`fill="${colour}" fill-opacity="${opacity}"`, 'g')) || [])
            .length === 55,
          role + ' SVG fill colour and opacity'
        );
      }
      assert(
        custom.strokes.length > 0 && custom.strokes.every((c) => c === '#102030'),
        'stroke colour is independent of both fills'
      );
      assert(
        (custom.tex.match(/\\fill\[red,fill opacity=0\.25\]/g) || []).length === 55,
        'TikZ first fill colour and opacity'
      );
      assert(
        (custom.tex.match(/\\fill\[blue,fill opacity=0\.4\]/g) || []).length === 55,
        'TikZ second fill colour and opacity'
      );
      assert(
        (custom.tex.match(/\\definecolor\{hypLn\}\{RGB\}\{16,32,48\}/g) || []).length > 0,
        'TikZ keeps the independent stroke colour'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-tiling-two-fills', custom.tex);
      const swapped = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.shadeABC = true;
        fr.render();
        window.confirm = () => false;
        return {
          tiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
            fill: e.getAttribute('fill'),
            opacity: e.getAttribute('fill-opacity'),
            role: e.dataset.tilingFill,
          })),
          svg: fr.exportSVG(),
        };
      });
      for (let i = 0; i < custom.tiles.length; i++) {
        const expected =
          custom.tiles[i].role === 'first'
            ? ['#0000ff', '0.4', 'second']
            : ['#ff0000', '0.25', 'first'];
        assert(
          [swapped.tiles[i].fill, swapped.tiles[i].opacity, swapped.tiles[i].role].join('|') ===
            expected.join('|'),
          'shade ABC swaps halves at tile ' + i
        );
      }
      assert(
        swapped.svg.includes('data-tiling-fill="first"') &&
          swapped.svg.includes('data-tiling-fill="second"'),
        'SVG retains swapped fill roles'
      );
      const none = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.colouring = 'outline';
        fr.render();
        return {
          fills: [...document.querySelectorAll('.tiling-tile')].map((e) => e.getAttribute('fill')),
          exported: fr.exportItems().filter((x) => x.kind === 'tilePolygon' && x.filled).length,
        };
      });
      assert(
        none.fills.every((x) => x === 'none') && none.exported === 0,
        'Colouring none removes both fills on canvas and in exports'
      );
      const polygons = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.colouring = 'checkerboard';
        o.shadeABC = false;
        o.draw = 'polygons';
        fr.render();
        const r = fr.resolve(o.id),
          first = {
            roles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
              kind: e.dataset.tileKind,
              role: e.dataset.tilingFill,
              fill: e.getAttribute('fill'),
            })),
            edges: document.querySelectorAll('.tiling-edge').length,
            bipartite:
              HyperGeometry.bipartiteTileColours(r.tiling.polygons.map((x) => x.points)) !== null,
          };
        o.draw = 'both';
        fr.render();
        return { ...first, bothEdges: document.querySelectorAll('.tiling-edge').length };
      });
      assert(
        polygons.bipartite &&
          polygons.roles.some(
            (x) => x.kind === 'polygon' && x.role === 'first' && x.fill === '#ff0000'
          ) &&
          polygons.roles.some(
            (x) => x.kind === 'polygon' && x.role === 'second' && x.fill === '#0000ff'
          ),
        'bipartite r-polygons alternate both fills'
      );
      assert(
        polygons.edges > 0 && polygons.bothEdges > polygons.edges,
        'r-polygon outlines remain in polygon-only and both modes'
      );
      const odd = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects[0];
        o.p = 2;
        o.q = 3;
        o.r = 7;
        o.draw = 'polygons';
        fr.render();
        const r = fr.resolve(o.id);
        return {
          bipartite: HyperGeometry.bipartiteTileColours(r.tiling.polygons.map((x) => x.points)),
          fills: [...document.querySelectorAll('.tiling-tile')].map((e) => e.getAttribute('fill')),
          edges: document.querySelectorAll('.tiling-edge').length,
        };
      });
      assert(
        odd.bipartite === null &&
          odd.fills.length > 0 &&
          odd.fills.every((x) => x === 'none') &&
          odd.edges > 0,
        'non-bipartite polygons keep outlines and have no fills'
      );
      const roundtrip = await page.evaluate(
        ({ saved, legacy }) => {
          const fr = window.HyperFig;
          HyperFigApp.loadScene(saved);
          fr.render();
          const o = fr.state.objects[0],
            savedOverride = { ...o.override };
          HyperFigApp.loadScene(legacy);
          fr.render();
          return {
            savedOverride,
            oldOverride: fr.state.objects[0].override || null,
            oldTiles: [...document.querySelectorAll('.tiling-tile')].map((e) => ({
              fill: e.getAttribute('fill'),
              opacity: e.getAttribute('fill-opacity'),
              role: e.dataset.tilingFill,
            })),
          };
        },
        { saved: custom.saved, legacy: defaults.legacy }
      );
      assert(
        roundtrip.savedOverride.fillColor === '#ff0000' &&
          roundtrip.savedOverride.secondFill === '#0000ff' &&
          roundtrip.savedOverride.secondFillOpacity === 0.4,
        'both custom fills survive scene JSON'
      );
      assert(
        roundtrip.oldOverride === null &&
          roundtrip.oldTiles.every((t) =>
            t.role === 'first'
              ? t.fill === '#000000' && t.opacity === '0.16'
              : t.role === 'second' && t.fill === 'none'
          ),
        'old JSON loads with line-colour first fill and no second fill'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('tiling tool preserves input order and R, rejects invalid input without placing an object, and loads legacy depth', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        window.prompt = () => {
          throw Error('prompt() must not be used');
        };
      });
      await page.click('[data-tool="tiling"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('#tilingTrianglesMode');
      await page.fill('#triP', '2');
      await page.fill('#triQ', '3');
      await page.fill('#triR', '6');
      await page.fill('#triLayers', '1');
      assert(
        (await page.textContent('#triCount')).includes('1/p'),
        '(2,3,6) is rejected inline by exact integer validation'
      );
      await page.mouse.click(400, 300);
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () =>
            window.HyperFig.state.objects.filter((x) => x.type === 'triangleTiling').length === 0
        ),
        'rejected canvas construction placed an object'
      );
      await page.fill('#triP', '2');
      await page.fill('#triQ', '5');
      await page.fill('#triR', '4');
      assert(
        (await page.textContent('#triCount')).startsWith('8 triangles'),
        'initial 2R triangle count follows entered R'
      );
      await page.mouse.click(400, 300);
      await page.waitForFunction(() =>
        window.HyperFig.state.objects.some((x) => x.type === 'triangleTiling')
      );
      let obj = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.type === 'triangleTiling'),
          t = fr.resolve(o.id).tiling;
        return { ...o, vertices: t.polygons[0].points.length, resolvedR: t.r };
      });
      assert(
        H.evalExpr(obj.p) === 2 &&
          H.evalExpr(obj.q) === 5 &&
          H.evalExpr(obj.r) === 4 &&
          H.evalExpr(obj.layers) === 1 &&
          obj.resolvedR === 4 &&
          obj.vertices === 4,
        'canvas construction preserves p,q,r and requested polygon family: ' + JSON.stringify(obj)
      );
      assert(
        (await page.inputValue('#triP')) === '2' &&
          (await page.inputValue('#triQ')) === '5' &&
          (await page.inputValue('#triR')) === '4',
        'inputs are not sorted after construction'
      );
      await page.fill('#triP', '3');
      await page.fill('#triQ', '3');
      await page.fill('#triR', '3');
      assert(
        (await page.textContent('#triCount')).includes('1/p'),
        'non-hyperbolic triangle rejected inline'
      );
      await page.fill('#triP', '5');
      await page.fill('#triQ', '5');
      await page.fill('#triR', '5');
      await page.fill('#triLayers', '4');
      assert((await page.textContent('#triCount')).includes('40,000'), 'triangle cap shown inline');
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTessellationMode');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#tessP', '3');
      await page.fill('#tessQ', '7');
      await page.fill('#tessLayers', '4');
      assert(
        (await page.textContent('#tessCount')).startsWith('181 polygons'),
        'q>p geometric BFS polygon count'
      );
      const legacy = await page.evaluate(() => {
        const fr = window.HyperFig,
          o = fr.newObject('tessellation', { p: 7, q: 3, depth: 0 });
        fr.commit();
        return {
          depth: o.depth,
          layers: o.layers ?? null,
          count: fr.resolve(o.id).tessellation.polygons.length,
        };
      });
      assert(
        legacy.depth === 0 && legacy.layers === null && legacy.count === 1,
        'old depth object uses old renderer: ' + JSON.stringify(legacy)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('the context menu does not move the app layout', async () => {
    const { browser, page } = await launch();
    try {
      const boxes = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#app > *')]
            .filter((e) => e.id !== 'contextMenu')
            .map((e) => {
              const r = e.getBoundingClientRect();
              return [
                e.id || e.tagName,
                Math.round(r.width),
                Math.round(r.height),
                Math.round(r.left),
                Math.round(r.top),
              ].join(':');
            })
        );
      const before = await boxes();
      const ids = await scene(page);
      await page.evaluate(({ ids }) => window.HyperFig.openContextMenu(300, 200, [ids.geodesic]), {
        ids,
      });
      const after = await boxes();
      assert(JSON.stringify(before) === JSON.stringify(after), JSON.stringify({ before, after }));
    } finally {
      await browser.close();
    }
  });
  test('tool and header icons keep visible outlines and descriptive tooltips in both themes', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const theme of ['light', 'dark']) {
        const result = await page.evaluate((theme) => {
          const fr = window.HyperFig;
          fr.state.theme = theme;
          fr.syncUI();
          const failures = [];
          for (const b of document.querySelectorAll('#tools [data-tool]')) {
            b.focus();
            const id = b.dataset.tool,
              text = document.getElementById('toolTip').textContent,
              key = SHORTCUTS[id];
            if (!text.includes(b.dataset.toolName) || !text.includes(HINTS[id]))
              failures.push(`${id}: ${text}`);
            if (key && !document.getElementById('toolTip').querySelector('kbd'))
              failures.push(`${id}: shortcut hidden`);
          }
          for (const b of document.querySelectorAll('.iconact[data-description]')) {
            b.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
            const text = document.getElementById('toolTip').textContent;
            if (!text.includes(b.dataset.tip) || !text.includes(b.dataset.description))
              failures.push(`${b.id}: ${text}`);
          }
          const paint = [...document.querySelectorAll('#tools svg.icon,header svg.icon')].every(
            (svg) => {
              const outlines = [...svg.querySelectorAll('.st')].every((e) => {
                const s = getComputedStyle(e);
                return s.fill === 'none' && s.stroke !== 'none' && parseFloat(s.strokeWidth) > 0;
              });
              const fills = [...svg.querySelectorAll('.sf')].every((e) => {
                const s = getComputedStyle(e);
                return s.fill !== 'none' && s.stroke === 'none';
              });
              return outlines && fills;
            }
          );
          return {
            failures,
            paint,
            colour: getComputedStyle(document.querySelector('#tools .tool')).color,
          };
        }, theme);
        assert(result.paint, `${theme}: an icon falls back to a filled or unstroked path`);
        assert(!result.failures.length, `${theme}: ${result.failures.join(' | ')}`);
      }
      for (const [key, id] of [
        ['b', 'bisector'],
        ['e', 'perpendicular'],
        ['f', 'reflect'],
        ['s', 'translate'],
      ]) {
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press(key);
        await page.waitForFunction(
          (id) => document.getElementById('toolStrip').dataset.tool === id,
          id
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('tool options have no horizontal overflow at 1280x800 for any tool', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const tools = await page
        .locator('#tools [data-tool]')
        .evaluateAll((buttons) => buttons.map((b) => b.dataset.tool));
      for (const id of tools) {
        await page.click(`[data-tool="${id}"]`);
        await page.waitForFunction(
          (id) => document.getElementById('toolStrip').dataset.tool === id,
          id
        );
        const result = await page.evaluate(() => {
          const strip = document.getElementById('toolStrip'),
            rect = strip.getBoundingClientRect(),
            controls = [...strip.querySelectorAll('input,select,.tilecount')].filter(
              (e) => e.getClientRects().length && !e.closest('[hidden]')
            ),
            bounds = controls.map((e) => {
              const r = e.getBoundingClientRect();
              return { tag: e.id || e.tagName, left: r.left, right: r.right };
            });
          return {
            client: strip.clientWidth,
            scroll: strip.scrollWidth,
            rect: [rect.left, rect.right],
            bounds,
          };
        });
        assert(
          result.scroll <= result.client + 1,
          `${id}: strip overflows (${result.scroll} > ${result.client}): ${JSON.stringify(result)}`
        );
        for (const b of result.bounds)
          assert(
            b.left >= result.rect[0] - 1 && b.right <= result.rect[1] + 1,
            `${id}: control ${b.tag} is cut off: ${JSON.stringify(b)}`
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('R activates Measure, T activates Text, and M still cycles models', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.keyboard.press('r');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'measure'
      );
      assert(
        (await page.getAttribute('[data-tool="measure"]', 'aria-pressed')) === 'true',
        'R did not activate Measure'
      );
      await page.keyboard.press('t');
      await page.waitForFunction(
        () => document.getElementById('toolStrip').dataset.tool === 'text'
      );
      assert(
        (await page.getAttribute('[data-tool="text"]', 'aria-pressed')) === 'true',
        'T did not activate Text'
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Click anywhere to place text'),
        'Text status hint'
      );
      await page.keyboard.press('m');
      await page.waitForFunction(() => window.HyperFig.state.view.model === 'klein');
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'text',
        'M must not change the active tool'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('boundary-off crop covers every exported point and label anchor, and compiled PDFs keep A, B, C', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      await page.evaluate(() => document.fonts.ready);
      for (const model of ['disk', 'klein', 'halfplane']) {
        const result = await page.evaluate((model) => {
          fitView();
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.styles = clonePreset('paper');
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          const A = fr.constructPoint(HyperGeometry.C(-0.007, 0.274)),
            B = fr.constructPoint(HyperGeometry.C(-0.245, -0.262)),
            D = fr.constructPoint(HyperGeometry.C(0.249, -0.262));
          for (const [o, l] of [
            [A, 'A'],
            [B, 'B'],
            [D, 'C'],
          ])
            o.label = l;
          fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
          fr.commit();
          fr.render();
          exportPrefs.boundary = false;
          exportPrefs.svgMarginPx = (96 / 25.4) * 2;
          const coords = [];
          for (const it of fr.exportItems()) {
            if (it.point) coords.push(it.point);
            if (it.points) coords.push(...it.points);
            if (it.geo) coords.push(...it.geo.endpoints);
          }
          return {
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '2mm',
            }).tex,
            svg: exportSVG(),
            coords,
            screenCoords: coords.map(screenFromModel),
          };
        }, model);
        const corners = (result.tex.match(/-?\d+(?:\.\d+)?(?=\*3)/g) || []).map(
          (x) => Number(x) * 3
        );
        assert(corners.length === 4, model + ': crop coordinates not found');
        const [x0, y0, x1, y1] = corners;
        assert(result.coords.length > 2, 'coordinate samples available in ' + model);
        for (const p of result.coords)
          assert(
            p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1,
            `${model}: ${JSON.stringify(p)} outside crop ${corners}`
          );
        const view = (result.svg.match(/viewBox="([^"]+)"/) || [])[1].split(/\s+/).map(Number);
        for (const p of result.screenCoords)
          assert(
            p.x >= view[0] &&
              p.x <= view[0] + view[2] &&
              p.y >= view[1] &&
              p.y <= view[1] + view[3],
            `${model}: screen point ${JSON.stringify(p)} outside viewBox ${view}`
          );
        if (latexCheck.status === 0) {
          const pdf = compileTikZ('hyperfig-crop-placement-' + model, result.tex, true).pdf || null;
          const text = spawnSync(
            'pdftotext',
            [path.join(root, '.scratch', 'hyperfig-crop-placement-' + model + '.pdf'), '-'],
            { encoding: 'utf8' }
          ).stdout;
          for (const label of ['A', 'B', 'C'])
            assert(
              new RegExp('\\b' + label + '\\b').test(text),
              `${model}: label ${label} missing from PDF text`
            );
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('boundary-off SVG and TikZ crops use the full given margin in all three models', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      for (const model of ['disk', 'klein', 'halfplane']) {
        const result = await page.evaluate((model) => {
          const fr = window.HyperFig;
          fr.state.objects = [];
          fr.state.styles = clonePreset('paper');
          if (fr.state.view.model !== model)
            document.querySelector('[data-model="' + model + '"]').click();
          const A = fr.constructPoint(HyperGeometry.C(-0.1, -0.1)),
            B = fr.constructPoint(HyperGeometry.C(0.15, -0.06)),
            D = fr.constructPoint(HyperGeometry.C(0.03, 0.17));
          A.label = 'A';
          fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
          fr.commit();
          fr.render();
          window.confirm = () => false;
          exportPrefs.boundary = false;
          saveExportPrefs();
          exportPrefs.svgMarginPx = (96 / 25.4) * 2;
          const box = exportContentBox(),
            ptPerModelUnit = (3 * 72) / 25.4,
            marginPt = (4 * 72) / 25.4;
          return {
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '2mm',
            }).tex,
            tex4mm: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: false,
              margin: '4mm',
            }).tex,
            svg: exportSVG(),
            box,
            ptPerModelUnit,
            marginPt,
            marginPx: exportPrefs.svgMarginPx,
          };
        }, model);
        const viewBox = (result.svg.match(/viewBox="([^"]+)"/) || [])[1] || '';
        const view = viewBox.split(/\s+/).map(Number);
        assert(
          view.length === 4 && view.every((non) => Number.isFinite(non)),
          'crop viewBox is numeric ' + model
        );
        assert(
          Math.abs(view[2] - (result.box.x1 - result.box.x0 + 2 * result.marginPx)) < 1e-7,
          'SVG crop width in ' + model
        );
        assert(
          Math.abs(view[3] - (result.box.y1 - result.box.y0 + 2 * result.marginPx)) < 1e-7,
          'SVG crop height in ' + model
        );
        assert(!result.tex.includes('/3\\relax'), model + ': margin was divided by the TikZ scale');
        if (latexCheck.status === 0) {
          const small = compileTikZ('hyperfig-crop-2mm-' + model, result.tex, true),
            large = compileTikZ('hyperfig-crop-4mm-' + model, result.tex4mm, true),
            increase = (4 * 72) / 25.4;
          assert(
            Math.abs(large.w - small.w - increase) < 0.5,
            `${model}: 2mm→4mm width margin grew by ${large.w - small.w} instead of ${increase}`
          );
          assert(
            Math.abs(large.h - small.h - increase) < 0.5,
            `${model}: 2mm→4mm height margin grew by ${large.h - small.h} instead of ${increase}`
          );
        }
        assert(
          result.tex.includes('\\pgfresetboundingbox') &&
            !result.tex.includes('\\draw[gray!55,line width=.4pt] (0,0) circle[radius=1]'),
          'no model-boundary path in TikZ'
        );
        const on = await page.evaluate(() => {
          exportPrefs.boundary = true;
          return {
            svg: exportSVG(),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            viewBox: '0 0 ' + size().w + ' ' + size().h,
          };
        });
        assert(
          (model === 'halfplane' ||
            on.tex.includes('\\draw[gray!55,line width=.4pt] (0,0) circle[radius=1]')) &&
            !on.tex.includes('\\pgfresetboundingbox'),
          'boundary-on TikZ is unchanged'
        );
        assert(
          on.svg.includes('viewBox="' + on.viewBox + '"') && on.svg.includes('data-boundary="1"'),
          'boundary-on SVG keeps original view and boundary'
        );
        // The next model creates its crop with the same boundary-off preference.
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('TikZ dialog disables Margin with the boundary on and TeX width in natural mode', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => openTikZExport());
      let fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        fields.width && fields.margin,
        'natural size with boundary on disables both fields: ' + JSON.stringify(fields)
      );
      await page.uncheck('#tikzBoundary');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        fields.width && !fields.margin,
        'boundary off enables only margin: ' + JSON.stringify(fields)
      );
      await page.selectOption('#tikzSize', 'width');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        !fields.width && !fields.margin,
        'width and boundary off enable both fields: ' + JSON.stringify(fields)
      );
      await page.check('#tikzBoundary');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        !fields.width && fields.margin,
        'width mode keeps width enabled and disables margin: ' + JSON.stringify(fields)
      );
      await page.selectOption('#tikzSize', 'natural');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(fields.width && fields.margin, 'returning to natural disables width again');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('TikZ dialog remembers choices, owns keyboard, downloads package files, and copies only the picture in sty mode', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => {
        window.__downloads = [];
        io.saveText = (name, text, type) => window.__downloads.push({ name, text, type });
      });
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      assert(
        (await page.evaluate(() => document.activeElement.id)) === 'tikzOutput',
        'dialog focuses its first option'
      );
      await page.selectOption('#tikzOutput', 'picture');
      await page.selectOption('#tikzMacros', 'sty');
      await page.selectOption('#tikzSize', 'width');
      await page.fill('#tikzWidth', '8cm');
      await page.click('#tikzDownload');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      let downloads = await page.evaluate(() => window.__downloads);
      assert(
        downloads.length === 2 &&
          downloads[0].name === 'hyperfig-figure.tex' &&
          downloads[1].name === 'hyperfig.sty',
        'package download pair: ' + JSON.stringify(downloads.map((x) => x.name))
      );
      assert(
        downloads[0].text.includes('% needs \\usepackage{hyperfig}') &&
          !downloads[0].text.includes('\\documentclass'),
        'picture-only package source'
      );
      assert(
        downloads[1].text.includes('\\ProvidesPackage{hyperfig}'),
        'proper downloaded package'
      );
      const remembered = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('hyperfig.tikzExport'))
      );
      assert(
        remembered.output === 'picture' &&
          remembered.macros === 'sty' &&
          remembered.size === 'width' &&
          remembered.width === '8cm',
        'localStorage choices: ' + JSON.stringify(remembered)
      );

      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      assert(
        (await page.inputValue('#tikzOutput')) === 'picture' &&
          (await page.inputValue('#tikzMacros')) === 'sty' &&
          (await page.inputValue('#tikzSize')) === 'width' &&
          (await page.inputValue('#tikzWidth')) === '8cm',
        'dialog restores choices'
      );
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        document.execCommand = (cmd) => {
          if (cmd === 'copy') {
            window.__clipboard = document.activeElement.value;
            return true;
          }
          return false;
        };
      });
      await page.click('#tikzCopy');
      await page.waitForFunction(() => typeof window.__clipboard === 'string');
      const clipboard = await page.evaluate(() => window.__clipboard);
      assert(
        clipboard.includes('% needs \\usepackage{hyperfig}') &&
          !clipboard.includes('\\ProvidesPackage') &&
          !clipboard.includes('\\documentclass'),
        'sty clipboard copies only picture: ' + clipboard.slice(0, 150)
      );
      assert(
        (await page.textContent('#message')).includes('Copied TikZ picture'),
        'package-only copy is explained without duplicating the current tool prompt'
      );
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);

      await page.click('[data-tool="point"]');
      await page.locator('#canvas').click();
      await round104SettleView(page);
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      await page.selectOption('#tikzOutput', 'standalone');
      await page.selectOption('#tikzMacros', 'inline');
      await page.selectOption('#tikzSize', 'natural');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      downloads = await page.evaluate(() => window.__downloads);
      assert(
        downloads.length === 3 &&
          downloads[2].name === 'hyperfig-figure.tex' &&
          downloads[2].text.includes('\\documentclass[tikz,border=4pt]{standalone}') &&
          downloads[2].text.includes('\\providecommand{\\hypPoint}'),
        'Enter downloads inline standalone'
      );
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      await page.click('#tikzCancel');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Help and ? open offline docs in noopener tabs; docs search filters tools and sections', async () => {
    const { browser, page, errors } = await launch(),
      external = [],
      popupErrors = [];
    try {
      await page.context().route(/^https?:\/\//, (route) => {
        external.push(route.request().url());
        return route.abort();
      });
      await page.evaluate(() => {
        window.__docsOpens = [];
        const open = window.open;
        window.open = function (...args) {
          window.__docsOpens.push(args);
          return open.apply(this, args);
        };
      });
      await page.click('#themeBtn'); // docs use the same saved theme, then fall back to prefers-color-scheme
      const openFrom = async (selector) => {
        const waiting = page.waitForEvent('popup');
        await page.click(selector);
        const popup = await waiting;
        popup.on('pageerror', (e) => popupErrors.push(e.message));
        await popup.waitForLoadState('domcontentloaded');
        return popup;
      };
      await page.click('#menuBtn-help');
      const doc = await openFrom('#docsBtn');
      assert(
        doc.url() === 'file://' + path.join(root, 'docs.html'),
        'Documentation URL: ' + doc.url()
      );
      assert(
        await doc.evaluate(() => window.opener === null),
        'Documentation retains window.opener'
      );
      assert(
        await doc.evaluate(
          () => document.documentElement.dataset.theme === 'dark' && document.fonts.size === 20
        ),
        'saved dark theme and 20 bundled fonts'
      );
      await doc.fill('#docSearch', 'horocycle');
      await doc.waitForFunction(
        () =>
          !document.getElementById('tool-horocycle').hidden &&
          document.getElementById('tool-point').hidden
      );
      const filtered = await doc.evaluate(() => ({
        sections: [...document.querySelectorAll('main .doc-section')]
          .filter((x) => !x.hidden)
          .map((x) => x.id),
        tools: [...document.querySelectorAll('main .tool')]
          .filter((x) => !x.hidden)
          .map((x) => x.id),
      }));
      assert(
        filtered.tools.length === 1 && filtered.tools[0] === 'tool-horocycle',
        'tool filtering: ' + JSON.stringify(filtered)
      );
      assert(
        filtered.sections.includes('tools-curves') &&
          !filtered.sections.includes('getting-started'),
        'section filtering: ' + JSON.stringify(filtered)
      );
      await doc.fill('#docSearch', 'no-such-feature-123');
      assert(
        await doc.evaluate(
          () =>
            !document.getElementById('empty').hidden &&
            [...document.querySelectorAll('main .doc-section')].every((x) => x.hidden)
        ),
        'empty search result'
      );
      await doc.close();

      await page.click('#menuBtn-help');
      const shortcuts = await openFrom('#shortcutsBtn');
      assert(
        new URL(shortcuts.url()).hash === '#shortcuts',
        'Keyboard shortcuts URL: ' + shortcuts.url()
      );
      assert(
        await shortcuts.evaluate(
          () => window.opener === null && document.getElementById('shortcuts')
        ),
        'shortcuts anchor and noopener'
      );
      await shortcuts.close();

      const waitingQuestion = page.waitForEvent('popup');
      await page.keyboard.press('?');
      const question = await waitingQuestion;
      await question.waitForLoadState('domcontentloaded');
      assert(
        new URL(question.url()).hash === '#shortcuts',
        '? must open #shortcuts: ' + question.url()
      );
      assert(await question.evaluate(() => window.opener === null), '? tab retains window.opener');
      await question.close();
      const calls = await page.evaluate(() => window.__docsOpens);
      assert(
        calls.length === 3 && calls.every((x) => x[1] === '_blank' && x[2] === 'noopener'),
        'window.open arguments: ' + JSON.stringify(calls)
      );
      assert(
        calls[0][0] === 'docs.html' &&
          calls[1][0] === 'docs.html#shortcuts' &&
          calls[2][0] === 'docs.html#shortcuts',
        JSON.stringify(calls)
      );

      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      const gtriDoc = await openFrom('#helpLink');
      assert(
        new URL(gtriDoc.url()).hash === '#gtriangles',
        'generalized-triangle Help anchor: ' + gtriDoc.url()
      );
      assert(
        await gtriDoc.evaluate(
          () => window.opener === null && document.getElementById('gtriangles')
        ),
        'HyperTrig Help is a noopener documentation tab'
      );
      await gtriDoc.close();
      assert(external.length === 0, 'external requests: ' + JSON.stringify(external));
      assert(!errors.length && !popupErrors.length, [...errors, ...popupErrors].join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('standard colours reach overrides, recent swatches, TikZ and SVG; legacy sheets stay saved', async () => {
    const { browser, page, errors } = await launch();
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.styles = clonePreset('paper');
        const A = fr.constructPoint(H.C(-0.3, 0)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.4) }),
          m = fr.newObject('measure', { parents: [A.id, B.id], show: true, mode: 'distance' });
        fr.render();
        window.confirm = () => true;
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG();
        fr.selected = new Set([hc.id]);
        fr.updateInspector();
        return {
          hc: hc.id,
          tex,
          svg,
          titles: [
            ...document.querySelectorAll('#inspector .ovpalette:not(.recent-colours) .sw'),
          ].map((b) => b.title),
        };
      });
      assert(
        setup.titles.join('|') === 'black|red|blue|green!60!black|orange|violet|gray|white',
        'default palette and xcolor tooltips: ' + setup.titles
      );
      assert(
        setup.tex.includes('hypHypercycleStyle/.style={draw=blue'),
        'default hypercycle TikZ is draw=blue'
      );
      assert(
        setup.tex.includes('measurement/.style={draw=red!70!black') &&
          setup.tex.includes('measurementLabel/.style={text=red!70!black'),
        'measurement TikZ uses red!70!black'
      );
      assert(
        setup.svg.includes('stroke="#000000"') && setup.svg.includes('#b30000'),
        'SVG resolves default curve black and measurement colours'
      );
      await page.fill('#ovColorText', '#1F77B4');
      await page.locator('#ovColorText').press('Tab');
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === '#1f77b4',
        'hex input accepts and normalizes uppercase and optional hash'
      );
      await page.fill('#ovColorText', 'green!60!black');
      await page.locator('#ovColorText').press('Tab');
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === 'green!60!black',
        'xcolor expression is stored exactly'
      );
      const recent = await page.evaluate(() => {
        applyObjectColour([HyperFig.selected.values().next().value], 'red!70!black');
        for (let i = 1; i <= 9; i++)
          applyObjectColour([HyperFig.selected.values().next().value], '#0' + i + '0000');
        return {
          values: recentColours(),
          buttons: document.querySelectorAll('#ovRecentColours .sw').length,
        };
      });
      assert(
        recent.values.length === 8 &&
          recent.values[0] === '#090000' &&
          recent.values.at(-1) === '#020000' &&
          recent.buttons <= 8,
        'most recent eight colours, newest first, no ninth entry: ' + JSON.stringify(recent)
      );
      await page.fill('#ovColorText', 'not-a-colour');
      await page.locator('#ovColorText').press('Tab');
      await page.waitForFunction(() =>
        document.getElementById('toolInstruction').textContent.includes('Invalid colour')
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Invalid colour'),
        'invalid input explains the accepted colour syntax'
      );
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === '#090000',
        'invalid input does not change the object colour'
      );
      const legacy = await page.evaluate(() => {
        const fr = HyperFig,
          scene = HyperFigApp.getScene();
        scene.styles.styles.main.color = '#20242a';
        scene.styles.styles.construction.color = '#7a828c';
        scene.styles.styles.accent.color = '#1769aa';
        scene.styles.styles.measure.color = '#a33a16';
        scene.styles.styles.measurement.color = '#a33a16';
        const saved = JSON.stringify(scene.styles);
        HyperFigApp.loadScene(JSON.stringify(scene));
        const unchanged = JSON.stringify(fr.state.styles) === saved,
          tex = fr.exportTikZ(),
          clipped = {
            version: 1,
            name: 'Clipped',
            objects: [],
            nextId: 1,
            view: { model: 'disk' },
          };
        HyperFigApp.loadScene(JSON.stringify(clipped));
        return {
          unchanged,
          oldRgb: tex.includes('{rgb,255:red,32;green,36;blue,42}'),
          clippedDefault: fr.state.styles.styles.main.color,
          clippedPreset: fr.state.styles.preset,
        };
      });
      assert(
        legacy.unchanged && legacy.oldRgb,
        'legacy scene styles and their RGB TikZ are unchanged: ' + JSON.stringify(legacy)
      );
      assert(
        legacy.clippedDefault === 'black' && legacy.clippedPreset === 'paper',
        'a clipped scene with no explicit styles gets the new defaults'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('parameters update only dependents, save, undo once per drag/play and export frame ZIPs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.click('#tab-settings');
      await page.click('#addParameter');
      await page.fill('#paramValue0', '0.2');
      await page.locator('#paramValue0').press('Tab');
      const setup = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.2, 0)),
          D = fr.constructPoint(H.C(-0.2, 0.1)),
          E = fr.constructPoint(H.C(0.3, 0.3));
        fr.newObject('geodesic', { parents: [D.id, E.id] });
        const c = fr.newObject('circle', { parents: [A.id], radius: H.parseExpr('acosh(2)+t') });
        fr.commit();
        fr.render();
        return {
          id: c.id,
          other: fr.state.objects.find((o) => o.type === 'geodesic').id,
          before: history.length,
        };
      });
      await page.locator('#paramSlider0').evaluate((el) => {
        el.value = '0.6';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitForInteraction(page);
      const live = await page.evaluate(
        ({ id, other, before }) => {
          const fr = HyperFig,
            scene = JSON.parse(saveText());
          return {
            radius: fr.resolve(id).radius,
            expected: Math.acosh(2) + 0.6,
            history: history.length - before,
            sameParameter: scene.parameters[0].name === 't' && scene.parameters[0].value.v === 0.6,
            saved: scene,
            otherId: other,
          };
        },
        { ...setup }
      );
      close(live.radius, live.expected, 1e-12, 'slider updates acosh(2)+t');
      assert(live.history === 1, 'one undo step per slider drag');
      assert(live.sameParameter, 'parameter and current value save to JSON');
      await page.evaluate(() => HyperFig.undo());
      close(
        await page.evaluate(() => parameterValues().t),
        0.2,
        1e-12,
        'undo restores value before drag'
      );
      const roundtrip = await page.evaluate((saved) => {
        HyperFigApp.loadScene(JSON.stringify(saved));
        const fr = HyperFig,
          c = fr.state.objects.find((o) => o.type === 'circle');
        return {
          params: fr.state.parameters,
          radius: fr.resolve(c.id).radius,
          expr: H.pretty(c.radius),
        };
      }, live.saved);
      assert(
        roundtrip.params.length === 1 &&
          roundtrip.radius === live.expected &&
          roundtrip.expr === 'acosh 2 + t',
        'save/load preserves parameters and expressions'
      );
      await page.fill('#gridStep', 't/4');
      await page.locator('#gridStep').press('Tab');
      await page.fill('#angleSnap', '2*t');
      await page.locator('#angleSnap').press('Tab');
      const settings = await page.evaluate(() => ({
        grid: objectNumber(HyperFig.state.gridStep),
        angle: objectNumber(HyperFig.state.angleSnap),
        saved: JSON.parse(saveText()),
      }));
      close(settings.grid, 0.15, 1e-12, 'grid spacing evaluates t/4');
      close(settings.angle, 1.2, 1e-12, 'angle snapping evaluates 2*t');
      assert(
        settings.saved.gridStep.k === 'op' && settings.saved.angleSnap.k === 'op',
        'grid and angle expressions persist in JSON'
      );
      const playBefore = await page.evaluate(() => ({
        value: parameterValues().t,
        history: history.length,
      }));
      await page.click('#paramPlay0');
      await page.waitForTimeout(220);
      const running = await page.evaluate(() => ({
        running: parameterAnimations.size,
        history: history.length,
      }));
      assert(running.running === 1, 'play button starts animation');
      await page.click('#paramPlay0');
      const stopped = await page.evaluate(() => ({
        running: parameterAnimations.size,
        history: history.length,
        value: parameterValues().t,
      }));
      assert(
        stopped.running === 0 &&
          stopped.history === running.history + 1 &&
          stopped.value !== playBefore.value &&
          running.history === playBefore.history,
        'pause creates one history step, not one per animation tick: ' +
          JSON.stringify({ playBefore, running, stopped })
      );
      const frames = await page.evaluate(async () => {
        window.confirm = () => true;
        const before = parameterValues().t,
          tikz = await exportAnimationFrames('t', 4, 'tikz'),
          svg = await exportAnimationFrames('t', 4, 'svg'),
          header = (b) =>
            b
              .slice(0, 4)
              .arrayBuffer()
              .then((a) => [...new Uint8Array(a)]);
        return {
          tikCount: tikz.count,
          tikFiles: tikz.files,
          tikHeader: await header(tikz.blob),
          wrapper: tikz.files.at(-1).data,
          svgCount: svg.count,
          svgFiles: svg.files.map((f) => f.name),
          svgHeader: await header(svg.blob),
          tikzZip: await tikz.blob.arrayBuffer().then((a) => [...new Uint8Array(a)]),
          svgZip: await svg.blob.arrayBuffer().then((a) => [...new Uint8Array(a)]),
          before,
          after: parameterValues().t,
        };
      });
      assert(
        frames.tikCount === 5 &&
          frames.tikFiles.length === 5 &&
          frames.tikFiles.at(-1).name === 'beamer.tex' &&
          frames.wrapper.includes('\\foreach') &&
          frames.wrapper.includes('documentclass{beamer}') &&
          frames.wrapper.includes('{000,001,002,003}'),
        'four TikZ frames plus beamer wrapper: ' + frames.tikFiles
      );
      assert(
        frames.svgCount === 4 &&
          frames.svgFiles.length === 4 &&
          frames.svgFiles.every((n, i) => n === `frame-00${i}.svg`),
        'four SVG frames: ' + frames.svgFiles
      );
      const frameDir = path.join(root, '.scratch', 'round50-frame-check');
      fs.mkdirSync(frameDir, { recursive: true });
      for (const file of frames.tikFiles)
        fs.writeFileSync(path.join(frameDir, file.name), file.data);
      const beamer = spawnSync(
        'latexmk',
        ['-pdf', '-interaction=nonstopmode', '-halt-on-error', '-outdir=out', 'beamer.tex'],
        { cwd: frameDir, encoding: 'utf8', timeout: 120000 }
      );
      assert(
        beamer.status === 0,
        'beamer wrapper compiles generated frames: ' + beamer.stdout + beamer.stderr
      );
      assert(fs.existsSync(path.join(frameDir, 'out', 'beamer.pdf')), 'beamer PDF exists');
      assert(
        frames.tikHeader.join(',') === '80,75,3,4' && frames.svgHeader.join(',') === '80,75,3,4',
        'valid ZIP signatures'
      );
      assert(frames.before === frames.after, 'frame export restores current parameter value');
      for (const [format, values] of [
        ['svg', frames.svgZip],
        ['tikz', frames.tikzZip],
      ]) {
        const bytes = Buffer.from(values),
          file = path.join(root, '.scratch', 'round67-frames-' + format + '.zip');
        fs.writeFileSync(file, bytes);
        const eocd = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
        assert(eocd >= 0, format + ': end record exists');
        const centralOffset = bytes.readUInt32LE(eocd + 16),
          centralSize = bytes.readUInt32LE(eocd + 12),
          count = bytes.readUInt16LE(eocd + 10);
        assert(
          centralOffset + centralSize === eocd,
          format + ': central-directory offset and size match the actual end position'
        );
        let at = centralOffset;
        for (let i = 0; i < count; i++) {
          assert(
            bytes.readUInt32LE(at) === 0x02014b50,
            format + ': central entry ' + i + ' is 46-byte aligned'
          );
          const nameLength = bytes.readUInt16LE(at + 28),
            extraLength = bytes.readUInt16LE(at + 30),
            commentLength = bytes.readUInt16LE(at + 32),
            local = bytes.readUInt32LE(at + 42);
          assert(
            bytes.readUInt32LE(local) === 0x04034b50,
            format + ': central entry ' + i + ' points to its local header'
          );
          at += 46 + nameLength + extraLength + commentLength;
        }
        assert(at === eocd, format + ': all central records accounted for');
        const reader = spawnSync(
          'python3',
          [
            '-c',
            "import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); bad=z.testzip(); print(json.dumps({'bad':bad,'entries':z.namelist()}));sys.exit(1 if bad else 0)",
            file,
          ],
          { encoding: 'utf8' }
        );
        assert(reader.status === 0, format + ': Python zipfile: ' + reader.stdout + reader.stderr);
        assert(
          reader.stdout.includes('"bad": null'),
          format + ': every entry passes CRC parsing: ' + reader.stdout
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('band model maps all object paths, boundaries and exports consistently', async () => {
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.25, 0.1)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          K = fr.constructPoint(H.C(0.1, 0.4)),
          D = fr.constructPoint(H.C(-0.5, 0)),
          E = fr.constructPoint(H.C(0.5, 0)),
          xi = fr.constructPoint(H.C(1, 0), true),
          g = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.25) }),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.6) }),
          horo = fr.newObject('horocycle', { parents: [xi.id, A.id] }),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, K.id] }),
          tiling = fr.newObject('triangleTiling', { p: 2, q: 3, r: 7, layers: 1 }),
          grid = fr.newObject('coordinateGrid', {
            mode: 'polar',
            parents: [A.id],
            space: H.Num(0.3),
            second: H.Num(0.5),
            n: 1,
            k: 4,
            start: H.Num(0),
          });
        setModel('band');
        fr.render();
        window.confirm = () => true;
        const items = fr.exportItems(),
          tex = fr.exportTikZ(),
          svg = fr.exportSVG(),
          sampled = tilingSides(fr.resolve(tiling.id).tiling.triangles[0].points, 'band'),
          geo = H.sampleGeodesic(fr.resolve(g.id).geo, 24).map(H.band),
          roundtrip = geo.map((p) => H.fromBand(p));
        return {
          model: fr.state.view.model,
          items: items.length,
          paths: items.filter((x) => x.kind === 'path').length,
          tileSampled: sampled.every(
            (s) =>
              s.kind === 'tileSamples' && s.points.every((p) => Math.abs(p.y) < Math.PI / 2 + 1e-8)
          ),
          finite: items.every(
            (x) => !x.points || x.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
          ),
          tex,
          svg,
          boundaries: document.querySelectorAll('[data-boundary]').length,
          geo,
          roundtrip,
          nativeCircle: tex.includes('\\hypCircle['),
        };
      });
      assert(out.model === 'band' && out.boundaries === 2, 'fourth view has two boundary lines');
      assert(
        out.geo.every((p) => Math.abs(p.y) < 1e-8 && Number.isFinite(p.x) && Number.isFinite(p.y)),
        'axis geodesic is horizontal with finite sampled chart values'
      );
      for (const p of [out.geo[0], out.geo.at(-1)])
        assert(Math.abs(p.y) < 1e-8, 'geodesic approaches the correct boundary line y=0');
      assert(
        out.tileSampled && out.finite && out.paths >= 5,
        'geodesics, circles, hypercycles, horocycles, tilings and grids use finite sampled band paths'
      );
      assert(
        out.tex.includes('band model') &&
          out.tex.includes('1.5708') &&
          out.tex.includes('\\clip (-5,-1.5708) rectangle (5,1.5708)'),
        'TikZ band boundaries and clipping'
      );
      assert(!out.nativeCircle, 'band circles use sampled paths, not the Poincaré-circle macro');
      assert(
        out.svg.includes('<svg') && out.svg.includes('data-generator="HyperFig 0.9.0"'),
        'SVG band export exists'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-band-model', out.tex, true);
      await page.evaluate(() => {
        setModel('disk');
        document.activeElement.blur();
      });
      await page.keyboard.press('m');
      assert((await page.evaluate(() => HyperFig.state.view.model)) === 'klein', 'M disk to Klein');
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'halfplane',
        'M Klein to half-plane'
      );
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'band',
        'M half-plane to band'
      );
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'disk',
        'M band back to disk'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('PNG scales and backgrounds, clipboard actions and compressed scene links', async () => {
    const { browser, page, errors } = await launch();
    let other;
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.constructPoint(H.C(0.2, 0.1));
        window.confirm = () => true;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (text) => (window.__clip = text) },
          configurable: true,
        });
        return {
          w: svgDimensionsFromExport(fr.exportSVG()).width,
          h: svgDimensionsFromExport(fr.exportSVG()).height,
        };
      });
      const transparent = await page.evaluate(async () => {
        const r = await exportPNG(1, 'transparent');
        return {
          w: r.width,
          h: r.height,
          signature: [...new Uint8Array(await r.blob.slice(0, 8).arrayBuffer())],
        };
      });
      assert(
        transparent.w === Math.round(setup.w) && transparent.h === Math.round(setup.h),
        'PNG 1× retains SVG dimensions'
      );
      assert(transparent.signature.join(',') === '137,80,78,71,13,10,26,10', 'PNG file signature');
      const white = await page.evaluate(async () => {
        const r = await exportPNG(2, 'white'),
          bitmap = await createImageBitmap(r.blob),
          canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const c = canvas.getContext('2d');
        c.drawImage(bitmap, 0, 0);
        return { w: r.width, h: r.height, pixel: [...c.getImageData(0, 0, 1, 1).data] };
      });
      assert(
        white.w === Math.round(setup.w * 2) && white.h === Math.round(setup.h * 2),
        'PNG 2× doubles dimensions'
      );
      assert(white.pixel.join(',') === '255,255,255,255', 'white background is opaque');
      const svg = await page.evaluate(async () => {
        await copySVGToClipboard();
        return window.__clip;
      });
      assert(
        svg.includes('<svg') && svg.includes('data-generator="HyperFig 0.9.0"'),
        'Copy SVG puts standalone SVG on the clipboard'
      );
      assert(
        (await page.locator('#copyTikZBtn').count()) === 1,
        'Export menu has a Copy TikZ action'
      );
      await page.evaluate(async () => {
        await copyTikZ();
      });
      const tikz = await page.evaluate(() => window.__clip);
      assert(
        tikz.includes('\\hypPoint') && tikz.includes('\\tikzset{main/.style={draw=black'),
        'Export menu Copy TikZ puts current document on the clipboard'
      );
      const shared = await page.evaluate(async () => {
        const link = await shareSceneLink();
        return { link, clip: window.__clip };
      });
      assert(shared.link === shared.clip, 'Copy link returns the copied URL');
      assert(shared.link.includes('#scene='), 'share URL carries compressed scene data');
      other = await browser.newPage();
      await other.goto(shared.link);
      await other.waitForFunction(() => HyperFig.state.objects.length === 1);
      assert(
        await other.evaluate(() => {
          const p = HyperFig.resolve(HyperFig.state.objects[0].id).point;
          return p.x === 0.2 && p.y === 0.1;
        }),
        'opening a shared link restores the exact point'
      );
      const repeated = await other.evaluate(async () => {
        const json = saveText(),
          compressed = await transformDeflate(new TextEncoder().encode(json)),
          decoded = new TextDecoder().decode(await transformDeflate(compressed, true));
        return decoded === json;
      });
      assert(repeated, 'deflate round trip preserves JSON byte for byte');
      assert(!errors.length, errors.join(' | '));
    } finally {
      if (other) await other.close();
      await browser.close();
    }
  });
  test('measurement and scene value display modes render exact or decimal values in every export', async () => {
    const { browser, page, errors } = await launch();
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(Math.tanh(Math.acosh(2) / 2), 0)),
          m = fr.newObject('measure', { parents: [A.id, B.id], mode: 'distance', show: true });
        fr.commit();
        fr.render();
        window.confirm = () => true;
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG();
        fr.selected = new Set([m.id]);
        fr.updateInspector();
        return { id: m.id, tex, svg };
      });
      const exactLabel = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(exactLabel === '$\\operatorname{arccosh} 2$', exactLabel);
      assert(setup.tex.includes('\\operatorname{arccosh} 2'), 'TikZ arccosh export');
      assert(setup.svg.includes('arccosh'), 'SVG arccosh rendering');
      await page.selectOption('#valueDisplay', 'decimal');
      await page.waitForFunction((id) => objectById(id).valueDisplay === 'decimal', setup.id);
      const decimal = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(decimal === '$1.32$', decimal);
      await page.click('#tab-settings');
      await page.selectOption('#valueLabels', 'decimal');
      await page.waitForFunction(() => HyperFig.state.valueLabels === 'decimal');
      const globalDecimal = await page.evaluate(
        (id) => annotationItems(objectById(id), 'disk', true).at(-1).text,
        setup.id
      );
      assert(globalDecimal === '$1.32$', globalDecimal);
      await page.click('#tab-selection');
      await waitForInteraction(page);
      await page.waitForFunction(
        (id) =>
          activeTab === 'selection' &&
          objectById(id)?.valueDisplay === 'decimal' &&
          document.getElementById('valueDisplay')?.value === 'decimal',
        setup.id
      );
      await page.selectOption('#valueDisplay', 'exact');
      await page.waitForFunction((id) => objectById(id).valueDisplay === 'exact', setup.id);
      const specific = await page.evaluate(
        (id) => ({
          text: annotationItems(objectById(id), 'disk', true).at(-1).text,
          scene: JSON.parse(saveText()),
        }),
        setup.id
      );
      assert(specific.text === '$\\operatorname{arccosh} 2$', specific.text);
      assert(
        specific.scene.objects[2].valueDisplay === 'exact' &&
          specific.scene.valueLabels === 'decimal',
        'per-measurement override is saved independently of the global default'
      );
      const roundtrip = await page.evaluate((scene) => {
        HyperFigApp.loadScene(JSON.stringify(scene));
        return {
          mode: HyperFig.state.valueLabels,
          obj: HyperFig.state.objects[2].valueDisplay,
          text: annotationItems(HyperFig.state.objects[2], 'disk', true).at(-1).text,
        };
      }, specific.scene);
      assert(
        roundtrip.mode === 'decimal' &&
          roundtrip.obj === 'exact' &&
          roundtrip.text === '$\\operatorname{arccosh} 2$',
        'save/load preserves both value display settings'
      );
      const angle = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          m = fr.newObject('measure', {
            parents: [A.id, B.id, C.id],
            mode: 'angle',
            show: true,
            valueDisplay: 'decimal',
          });
        fr.commit();
        fr.render();
        return {
          text: annotationItems(m, 'disk', true).at(-1).text,
          expected: measureData(m).value.toFixed(2),
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
        };
      });
      assert(angle.text === '$' + angle.expected + '$', 'decimal angle label: ' + angle.text);
      assert(
        angle.tex.includes(angle.expected) && !angle.tex.includes('\\frac{\\pi}{2}'),
        'TikZ honours decimal angle display'
      );
      assert(angle.svg.includes(angle.expected), 'SVG honours decimal angle display');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 51 tooltips avoid controls and Ipe selection stays visible behind objects', async () => {
    const { browser, page, errors } = await launch();
    const clickAt = async (q, opts = {}) => page.mouse.click(q.x, q.y, opts);
    try {
      const delayed = await page.evaluate(() => {
        const el = document.querySelector('[data-tool="commonPerp"]');
        el.dispatchEvent(
          new PointerEvent('pointerout', {
            bubbles: true,
            relatedTarget: document.getElementById('canvas'),
          })
        );
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        return getComputedStyle(document.getElementById('toolTip')).display;
      });
      assert(delayed === 'none', 'toolbar tooltip has a short delay');
      await page.hover('[data-tool="commonPerp"]');
      await page.waitForTimeout(460);
      let r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          bar = document.getElementById('tools').getBoundingClientRect(),
          b = document.querySelector('[data-tool="commonPerp"]').getBoundingClientRect();
        return {
          display: getComputedStyle(document.getElementById('toolTip')).display,
          left: t.left,
          right: t.right,
          top: t.top,
          bottom: t.bottom,
          barRight: bar.right,
          button: { left: b.left, right: b.right, top: b.top, bottom: b.bottom },
        };
      });
      assert(
        r.display === 'block' && r.left >= r.barRight && r.left >= r.button.right,
        'toolbar tooltip sits outside the toolbar and never covers its button: ' + JSON.stringify(r)
      );
      await page.hover('[data-tool="geodesic"]');
      assert(
        (await page.locator('#toolTip').evaluate((e) => getComputedStyle(e).display)) === 'block',
        'moving between buttons has no second delay'
      );
      await page.hover('#fitBtn');
      r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          b = document.getElementById('fitBtn').getBoundingClientRect();
        return {
          w: innerWidth,
          h: innerHeight,
          top: t.top,
          bottom: b.bottom,
          left: t.left,
          right: t.right,
        };
      });
      assert(
        r.top >= 0 && r.left >= 0 && r.right <= r.w && r.bottom <= r.h,
        'View tooltip stays within the viewport'
      );
      await page.hover('#tab-layers');
      await page.waitForTimeout(450);
      r = await page.evaluate(() => {
        const t = document.getElementById('toolTip').getBoundingClientRect(),
          side = document.getElementById('side').getBoundingClientRect(),
          b = document.getElementById('tab-layers').getBoundingClientRect();
        return {
          right: t.right,
          left: side.left,
          top: t.top,
          bottom: t.bottom,
          buttonTop: b.top,
          buttonBottom: b.bottom,
        };
      });
      assert(
        r.right <= r.left + 1,
        'side tooltip stays outside the panel and therefore off every panel control: ' +
          JSON.stringify(r)
      );
      await page.hover('#canvas');
      const scene = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.18, -0.08)),
          B = fr.constructPoint(H.C(0.18, -0.08)),
          C = fr.constructPoint(H.C(0, 0.35)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const q = toScreen(fr.resolve(id).point);
            return { x: r.left + q.x, y: r.top + q.y };
          },
          mid = H.lerp(fr.resolve(A.id).point, fr.resolve(B.id).point, 0.5),
          m = toScreen(mid);
        return {
          A: A.id,
          B: B.id,
          C: C.id,
          g: g.id,
          a: at(A.id),
          b: at(B.id),
          c: at(C.id),
          gpoint: { x: r.left + m.x, y: r.top + m.y },
        };
      });
      await page.click('[data-tool="select"]');
      await page.waitForTimeout(150);
      Object.assign(
        scene,
        await page.evaluate((scene) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            at = (id) => {
              const q = toScreen(HyperFig.resolve(id).point);
              return { x: r.left + q.x, y: r.top + q.y };
            },
            mid = H.lerp(HyperFig.resolve(scene.A).point, HyperFig.resolve(scene.B).point, 0.5),
            m = toScreen(mid);
          return {
            a: at(scene.A),
            b: at(scene.B),
            c: at(scene.C),
            gpoint: { x: r.left + m.x, y: r.top + m.y },
          };
        }, scene)
      );
      await clickAt(
        await page.evaluate((id) => {
          const s = toScreen(HyperFig.resolve(id).point),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        }, scene.A)
      );
      await page.keyboard.down('Shift');
      await clickAt(
        await page.evaluate((id) => {
          const s = toScreen(HyperFig.resolve(id).point),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        }, scene.B)
      );
      await page.keyboard.up('Shift');
      await waitForInteraction(page);
      let selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.length === 2 && selected.includes(scene.A) && selected.includes(scene.B),
        'Shift-click adds rather than replaces: ' + JSON.stringify(selected)
      );
      await waitForInteraction(page);
      const marks = await page.evaluate(
        ({ A, B }) => {
          const q = (id) => ({
            dot: !!document.querySelector(`#sceneLayer g[data-id="${id}"] .point`),
            role: document.querySelector(`#selectionLayer > g[data-highlight-for="${id}"]`)?.dataset
              .selectionRole,
            halo: !!document.querySelector(
              `#selectionLayer > g[data-highlight-for="${id}"] [data-highlight-kind="point-halo"]`
            ),
          });
          return {
            A: q(A),
            B: q(B),
            order:
              document
                .getElementById('selectionLayer')
                .compareDocumentPosition(document.getElementById('sceneLayer')) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          };
        },
        { A: scene.A, B: scene.B }
      );
      assert(
        marks.A.dot &&
          marks.B.dot &&
          marks.A.halo &&
          marks.B.halo &&
          marks.A.role === 'secondary' &&
          marks.B.role === 'primary' &&
          marks.order,
        'selected dots stay rendered over primary/secondary halos: ' + JSON.stringify(marks)
      );
      await clickAt(scene.gpoint);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"] path[data-highlight-kind="shape"]`
          ),
        scene.g
      );
      const gh = await page.evaluate(
        (id) => ({
          selected: [...HyperFig.selected],
          path: !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"] path[data-highlight-kind="shape"]`
          ),
          exported: exportSVG().includes('data-selection-highlight'),
        }),
        scene.g
      );
      assert(
        gh.selected.length === 1 && gh.selected[0] === scene.g && gh.path && !gh.exported,
        'selected geodesic has a behind-shape highlight that never exports: ' + JSON.stringify(gh)
      );
      await page.keyboard.press('Escape');
      await page.mouse.move(scene.a.x, scene.a.y);
      await waitForInteraction(page);
      const first = await page.evaluate(() => hoverCandidate);
      await page.keyboard.press('Space');
      await waitForInteraction(page);
      const second = await page.evaluate(() => hoverCandidate);
      assert(
        first && second && first !== second,
        'Space cycles overlapping point and geodesic candidates: ' +
          JSON.stringify({ first, second })
      );
      const x0 = Math.min(scene.a.x, scene.b.x) - 24,
        x1 = Math.max(scene.a.x, scene.b.x) + 24,
        y0 = scene.a.y - 24,
        y1 = scene.a.y + 24;
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      await page.mouse.move(x1, y1, { steps: 8 });
      await page.mouse.up();
      await waitForInteraction(page);
      selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.includes(scene.A) &&
          selected.includes(scene.B) &&
          !selected.includes(scene.g) &&
          !selected.includes(scene.C),
        'marquee selects fully enclosed objects, not a geodesic extending outside it: ' +
          JSON.stringify(selected)
      );
      await page.keyboard.press('Escape');
      await page.keyboard.down('Alt');
      await page.mouse.move(scene.gpoint.x - 3, scene.gpoint.y - 3);
      await page.mouse.down();
      await page.mouse.move(scene.gpoint.x + 3, scene.gpoint.y + 3, { steps: 3 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.includes(scene.g) && !selected.includes(scene.A) && !selected.includes(scene.B),
        'Alt-marquee includes touching curves without enclosing their points: ' +
          JSON.stringify(selected)
      );
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      const hyperDelayed = await page.evaluate(() => {
        const el = document.getElementById('saveBtn');
        el.dispatchEvent(
          new PointerEvent('pointerout', {
            bubbles: true,
            relatedTarget: document.getElementById('view'),
          })
        );
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        return getComputedStyle(document.getElementById('hyperTrigTooltip')).display;
      });
      assert(hyperDelayed === 'none', 'HyperTrig tooltip also waits');
      await page.hover('#saveBtn');
      await page.waitForTimeout(450);
      r = await page.evaluate(() => {
        const t = document.getElementById('hyperTrigTooltip').getBoundingClientRect(),
          b = document.getElementById('saveBtn').getBoundingClientRect();
        return {
          display: getComputedStyle(document.getElementById('hyperTrigTooltip')).display,
          top: t.top,
          bottom: b.bottom,
        };
      });
      assert(
        r.display === 'block' && r.top >= r.bottom,
        'HyperTrig top-bar tooltip appears below the bar'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 54 wheel scroll pans, Ctrl zooms at the cursor, and Recentre recovers clamped views', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      await page.waitForTimeout(200);
      const canvas = await page.locator('#canvas').boundingBox(),
        x = canvas.x + canvas.width * 0.63,
        y = canvas.y + canvas.height * 0.43;
      await page.mouse.move(x, y);
      const before = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.mouse.wheel(0, 120);
      await waitForInteraction(page);
      let after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.scale === before.scale && after.cy !== before.cy,
        'plain wheel pans without changing scale: ' + JSON.stringify({ before, after })
      );
      const horizontalBefore = after;
      await page.keyboard.down('Shift');
      await page.mouse.wheel(0, 80);
      await page.keyboard.up('Shift');
      after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.cx !== horizontalBefore.cx &&
          after.cy === horizontalBefore.cy &&
          after.scale === horizontalBefore.scale,
        'Shift+wheel pans horizontally only'
      );
      const zoomBefore = await page.evaluate(
        ([px, py]) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            v = HyperFig.state.view,
            w = r.width,
            h = r.height;
          return {
            view: { ...v },
            world: {
              x: (px - r.left - w / 2) / v.scale + v.cx,
              y: (h / 2 - (py - r.top)) / v.scale + v.cy,
            },
          };
        },
        [x, y]
      );
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -80);
      await page.keyboard.up('Control');
      await waitForInteraction(page);
      after = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        after.scale > zoomBefore.view.scale && after.scale < zoomBefore.view.scale * 1.1,
        'Ctrl+wheel zooms in a small smooth step'
      );
      const anchored = await page.evaluate(
        ([px, py]) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            v = HyperFig.state.view,
            w = r.width,
            h = r.height;
          return {
            x: (px - r.left - w / 2) / v.scale + v.cx,
            y: (h / 2 - (py - r.top)) / v.scale + v.cy,
          };
        },
        [x, y]
      );
      close(
        anchored.x,
        zoomBefore.world.x,
        1e-3,
        'cursor x remains anchored within pointer-pixel precision'
      );
      close(
        anchored.y,
        zoomBefore.world.y,
        1e-3,
        'cursor y remains anchored within pointer-pixel precision'
      );
      await page.evaluate(() => {
        document.getElementById('canvas').dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: -120,
            deltaMode: 1,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          })
        );
      });
      const lineZoom = await page.evaluate(() => HyperFig.state.view.scale);
      assert(
        Number.isFinite(lineZoom) && lineZoom > 0,
        'line-mode wheel events are normalized without a page-scale jump'
      );
      await page.mouse.wheel(0, 1e9);
      await waitForInteraction(page);
      const overlap = await page.evaluate(() => {
        const { w, h } = size(),
          c = toScreen(H.C()),
          r = HyperFig.state.view.scale;
        return {
          visible: c.x + r > 0 && c.x - r < w && c.y + r > 0 && c.y - r < h,
          cx: c.x,
          cy: c.y,
          r,
          w,
          h,
        };
      });
      assert(
        overlap.visible,
        'extreme pan leaves the disk overlapping the viewport: ' + JSON.stringify(overlap)
      );
      assert(
        await page.locator('#recentreBtn').isVisible(),
        'Recentre appears after moving away from fit'
      );
      await page.click('#recentreBtn');
      await waitForInteraction(page);
      const fitted = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        fit: { ...fittedView },
        hidden: document.getElementById('recentreBtn').hidden,
      }));
      assert(
        JSON.stringify(fitted.view) === JSON.stringify(fitted.fit) && fitted.hidden,
        'Recentre restores the exact fitted view and hides itself'
      );
      await page.mouse.wheel(0, 140);
      await page.keyboard.press('Home');
      const homed = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        fit: { ...fittedView },
      }));
      assert(JSON.stringify(homed.view) === JSON.stringify(homed.fit), 'Home also restores fit');
      const panBefore = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.keyboard.down('Space');
      await page.mouse.down();
      await page.mouse.move(x + 65, y + 25, { steps: 4 });
      await page.mouse.up();
      await page.keyboard.up('Space');
      const spacePan = await page.evaluate(() => ({
        view: { ...HyperFig.state.view },
        marquee: !!document.querySelector('[data-marquee]'),
      }));
      assert(
        spacePan.view.scale === panBefore.scale &&
          (spacePan.view.cx !== panBefore.cx || spacePan.view.cy !== panBefore.cy) &&
          !spacePan.marquee,
        'Space+drag pans rather than making a selection rectangle'
      );
      await page.evaluate(() => fitView());
      await page.keyboard.press('Home');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 55 construction hover is tool-filtered and snapped points stay constrained', async () => {
    const { browser, page, errors } = await launch();
    try {
      const refresh = async () => {
        await page.waitForTimeout(150);
        return Object.assign(
          scene,
          await page.evaluate((scene) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              at = (z) => {
                const p = toScreen(z);
                return { x: r.left + p.x, y: r.top + p.y };
              };
            return {
              c: at(HyperFig.resolve(scene.C).point),
              mid: at(
                H.lerp(HyperFig.resolve(scene.A).point, HyperFig.resolve(scene.B).point, 0.5)
              ),
            };
          }, scene)
        );
      };

      const scene = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(-0.2, 0.3)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (z) => {
            const p = toScreen(z);
            return { x: r.left + p.x, y: r.top + p.y };
          };
        return {
          A: A.id,
          B: B.id,
          C: C.id,
          g: g.id,
          c: at(fr.resolve(C.id).point),
          mid: at(H.lerp(fr.resolve(A.id).point, fr.resolve(B.id).point, 0.5)),
        };
      });
      await page.click('[data-tool="circle"]');
      await refresh();
      await page.mouse.move(scene.c.x, scene.c.y);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"][data-selection-role="hover"]`
          ),
        scene.C
      );
      assert(
        await page.evaluate((id) => hoverCandidate === id, scene.C),
        'Circle tool pre-highlights its centre point'
      );
      await page.click('[data-tool="reflect"]');
      await refresh();
      await page.mouse.click(scene.c.x, scene.c.y);
      await page.mouse.move(scene.mid.x, scene.mid.y);
      await page.waitForFunction(
        (id) =>
          !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${id}"][data-selection-role="hover"]`
          ),
        scene.g
      );
      const mirror = await page.evaluate(
        ({ C, g }) => ({
          hover: hoverCandidate,
          geodesic: g,
          point: C,
          pointHighlighted: !!document.querySelector(
            `#selectionLayer > g[data-highlight-for="${C}"][data-selection-role="hover"]`
          ),
        }),
        { C: scene.C, g: scene.g }
      );
      assert(
        mirror.hover === mirror.geodesic && !mirror.pointHighlighted,
        'Reflect mirror step highlights the geodesic, not nearby points: ' + JSON.stringify(mirror)
      );
      await page.click('[data-tool="geodesic"]');
      await refresh();
      await page.mouse.move(scene.mid.x, scene.mid.y);
      await page.waitForFunction(() => document.querySelectorAll('[data-snap-marker]').length >= 2);
      const preview = await page.evaluate(
        (id) => ({
          attachments: [...snapAttachments],
          hint: document.getElementById('toolInstruction').textContent,
          markers: document.querySelectorAll('[data-snap-marker]').length,
        }),
        scene.g
      );
      assert(
        preview.attachments.includes(scene.g) && preview.hint.includes('Click the first point'),
        'snap attachment is recorded without changing the next construction step: ' +
          JSON.stringify(preview)
      );
      await page.mouse.click(scene.mid.x, scene.mid.y);
      const snapped = await page.evaluate(() => {
        const p = HyperFig.state.objects.at(-1);
        return { id: p.id, parents: p.parents, mode: p.mode, point: HyperFig.resolve(p.id).point };
      });
      assert(
        snapped.parents.length === 1 &&
          snapped.parents[0] === scene.g &&
          snapped.mode === 'onObject',
        'geodesic blank click creates a constrained point: ' + JSON.stringify(snapped)
      );
      const distance = await page.evaluate(
        (id) =>
          H.pointToGeodesic(
            HyperFig.resolve(id).point,
            HyperFig.resolve(HyperFig.state.objects.find((o) => o.type === 'geodesic').id).geo
          ).distance,
        snapped.id
      );
      close(distance, 0, 1e-8, 'new point resolves on its parent geodesic');
      await page.mouse.move(scene.mid.x, scene.mid.y + 2);
      await page.keyboard.down('Alt');
      await page.mouse.move(scene.mid.x + 2, scene.mid.y);
      await waitForInteraction(page);
      assert(
        (await page.locator('[data-snap-marker]').count()) === 0,
        'Alt temporarily suppresses the snap marker'
      );
      await page.mouse.click(scene.mid.x + 2, scene.mid.y);
      await page.keyboard.up('Alt');
      const free = await page.evaluate(() => {
        const o = objectById(HyperFig.state.objects.at(-1).parents[1]);
        return {
          parents: o.parents,
          mode: o.mode,
          exported: exportSVG().includes('data-snap-marker'),
        };
      });
      assert(
        free.parents.length === 0 && free.mode !== 'onObject' && !free.exported,
        'Alt creates a free point and no snap furniture exports: ' + JSON.stringify(free)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 108 measurement picks reset on tool, mode and scene changes', async () => {
    const { browser, page, errors } = await launch();
    try {
      const setup = await page.evaluate(() => {
        setTool('measure');
        $('measureMode').value = 'angle';
        $('measureMode').dispatchEvent(new Event('change', { bubbles: true }));
        const fr = HyperFig,
          a = fr.constructPoint(H.C()),
          b = fr.constructPoint(H.C(0.4, 0)),
          c = fr.constructPoint(H.C(0, 0.4)),
          polygon = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
        keepPolygonForNextAngle(polygon.id);
        steps = ['removed'];
        pendingSegment = 'removed';
        fr.state.objects = [];
        const nextA = fr.constructPoint(H.C()),
          nextB = fr.constructPoint(H.C(0.4, 0)),
          nextC = fr.constructPoint(H.C(0, 0.4));
        fr.newObject('geodesic', { parents: [nextA.id, nextB.id] });
        fr.newObject('geodesic', { parents: [nextA.id, nextC.id] });
        fitView();
        fr.render();
        const p = toScreen(nextA.point ? nextA.point : resolve(nextA.id).point),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { id: nextA.id, x: r.left + p.x, y: r.top + p.y };
      });
      await round104SettleView(page);
      await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        measureClick({ clientX: r.left + p.x, clientY: r.top + p.y });
      }, setup.id);
      await page.waitForFunction(
        (id) => steps.length === 1 && steps[0] === id && measureAnglePolygonId === null,
        setup.id
      );
      assert(
        await page.evaluate(() => pendingSegment === null),
        'a deleted pending segment is discarded with the other stale picks'
      );
      for (const action of ['tool', 'mode', 'scene']) {
        await page.evaluate((action) => {
          steps = ['stale'];
          pendingSegment = 'stale';
          measureAnglePolygonId = 'stale';
          if (action === 'tool') setTool('measure');
          if (action === 'mode') {
            $('measureMode').value = 'area';
            $('measureMode').dispatchEvent(new Event('change', { bubbles: true }));
          }
          if (action === 'scene') HyperFigApp.loadScene(saveText());
        }, action);
        assert(
          await page.evaluate(
            () => steps.length === 0 && pendingSegment === null && measureAnglePolygonId === null
          ),
          `${action} change clears all pending measurement state`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 56 geometry: ideal boundaries, reused vertices, stable diameters, valid constructions', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      const at = async (z) =>
        page.evaluate((z) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            q = toScreen(z);
          return { x: r.left + q.x, y: r.top + q.y };
        }, z);
      await page.click('[data-tool="point"]');
      let q = await at(H.C(0, 1));
      await page.mouse.click(q.x, q.y);
      let result = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { ideal: o.ideal, abs: H.abs(HyperFig.resolve(o.id).point) };
      });
      assert(
        result.ideal && Math.abs(result.abs - 1) < 1e-12,
        'Point tool creates an ideal point on the exact disk top: ' + JSON.stringify(result)
      );
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(-0.35, -0.15)),
          B = fr.constructPoint(H.C(0.35, 0.1)),
          C = fr.constructPoint(H.C(0.05, 0.45)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, C: C.id, ab: ab.id, ac: ac.id };
      });
      await page.click('[data-tool="polygon"]');
      for (const id of [made.A, made.B, made.C]) {
        q = await page.evaluate((id) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            p = toScreen(HyperFig.resolve(id).point);
          return { x: r.left + p.x, y: r.top + p.y };
        }, id);
        await page.mouse.click(q.x, q.y);
      }
      await page.keyboard.press('Enter');
      const polygon = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        return {
          parents: poly.parents,
          points: HyperFig.state.objects.filter((o) => o.type === 'point').length,
        };
      });
      assert(
        JSON.stringify(polygon.parents) === JSON.stringify([made.A, made.B, made.C]) &&
          polygon.points === 3,
        'Polygon reuses A,B,C under geodesics without duplicating vertices: ' +
          JSON.stringify(polygon)
      );
      await page.evaluate(() => setModel('halfplane'));
      await page.click('[data-tool="point"]');
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { id: o.id, ideal: o.ideal, abs: H.abs(HyperFig.resolve(o.id).point) };
      });
      assert(
        result.ideal && Math.abs(result.abs - 1) < 1e-12,
        'Half-plane real-axis click also creates an ideal point'
      );
      await page.click('[data-tool="horocycle"]');
      await waitForInteraction(page);
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      const zero = await at(H.C());
      await page.mouse.click(zero.x, zero.y);
      const halfHoro = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          h = HyperFig.resolve(o.id).horocycle;
        return {
          type: o.type,
          finite:
            Number.isFinite(h.center.x) && Number.isFinite(h.center.y) && Number.isFinite(h.radius),
        };
      });
      assert(
        halfHoro.type === 'horocycle' && halfHoro.finite,
        'the same Half-plane ideal point starts a real horocycle'
      );
      await page.click('[data-tool="coordinateGrid"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#gridMode', 'horocyclic');
      q = await at(H.C(0, -1));
      await page.mouse.click(q.x, q.y);
      const q2 = await at(H.C());
      await page.mouse.click(q2.x, q2.y);
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'coordinateGrid')
      );
      const halfGrid = await page.evaluate(() => {
        const r = HyperFig.resolve(
            HyperFig.state.objects.find((o) => o.type === 'coordinateGrid').id
          ),
          finite = (z) => z && Number.isFinite(z.x) && Number.isFinite(z.y),
          horos = r.items.filter((i) => i.kind === 'horocycle'),
          geos = r.items.filter((i) => i.kind === 'geodesic');
        return {
          horos: horos.length,
          geos: geos.length,
          finite:
            horos.every((i) => finite(i.horocycle.center) && Number.isFinite(i.horocycle.radius)) &&
            geos.every((i) => i.geo.endpoints.every(finite)),
        };
      });
      assert(
        halfGrid.horos > 0 && halfGrid.geos > 0 && halfGrid.finite,
        'two Half-plane boundary clicks construct a finite horocyclic grid: ' +
          JSON.stringify(halfGrid)
      );
      const diameter = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.view.model = 'disk';
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(-0.5, 0.001)),
          B = fr.constructPoint(H.C(0.5, 0.0015)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { id: g.id, r: fr.resolve(g.id).geo.r, tex: fr.exportTikZ() };
      });
      assert(
        diameter.r > 50 &&
          diameter.tex.includes(String.fromCharCode(92) + 'hypDiameter[main]') &&
          /\\hypDiameter\[main\]\{p\d+\}\{p\d+\}/.test(diameter.tex) &&
          !diameter.tex.includes(String.fromCharCode(10, 92) + 'hypGeodesic[main]'),
        'near-diameter uses a stable diameter, not a singular arc macro: ' + diameter.r
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-r56-near-diameter', diameter.tex, true);
      await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C()),
          B = fr.constructPoint(H.C(0.4, 0)),
          C = fr.constructPoint(H.C(0, 0.4)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] });
        fr.commit();
        fr.render();
        window.__angleCase = { A: A.id, ab: ab.id, ac: ac.id };
      });
      await page.click('[data-tool="measure"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.selectOption('#measureMode', 'angle');
      for (const [kind, id, prompt] of [
        ['point', 'A', 'Choose the vertex, then'],
        ['geo', 'ab', 'Choose the second curve through the vertex.'],
        ['geo', 'ac', 'Angle measured.'],
      ]) {
        await round104SettleView(page);
        q = await page.evaluate(
          ({ kind, id }) => {
            const R = window.__angleCase,
              r = document.getElementById('canvas').getBoundingClientRect(),
              z =
                kind === 'point'
                  ? HyperFig.resolve(R[id]).point
                  : H.lerp(HyperFig.resolve(R[id]).from, HyperFig.resolve(R[id]).to, 0.5),
              p = toScreen(z);
            return { x: r.left + p.x, y: r.top + p.y };
          },
          { kind, id }
        );
        await page.mouse.click(q.x, q.y);
        await waitForPrompt(page, prompt);
      }
      const angle = await page.evaluate(() => {
        const m = HyperFig.state.objects.find((o) => o.type === 'measure');
        return m && { mode: m.mode, parents: m.parents, value: measureData(m).value };
      });
      assert(
        angle &&
          angle.mode === 'angle' &&
          angle.parents.length === 3 &&
          Number.isFinite(angle.value),
        'explicit angle mode accepts vertex, first curve, second curve: ' + JSON.stringify(angle)
      );
      const invalid = await page.evaluate(() => {
        const before = HyperFig.state.objects.filter((o) => o.type === 'geodesic').length,
          first = HyperFig.state.objects.find((o) => o.type === 'point');
        setTool('geodesic');
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(HyperFig.resolve(first.id).point),
          ev = {
            clientX: r.left + p.x,
            clientY: r.top + p.y,
            target: document.querySelector(`[data-id="${first.id}"]`),
            altKey: false,
            shiftKey: false,
          };
        constructionClick(ev);
        constructionClick(ev);
        return {
          before,
          after: HyperFig.state.objects.filter((o) => o.type === 'geodesic').length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        invalid.after === invalid.before &&
          /coincident|distinct|same|Invalid/i.test(invalid.message),
        'repeated endpoint leaves no invalid geodesic: ' + JSON.stringify(invalid)
      );
      const noCp = await page.evaluate(() => {
        setTool('commonPerp');
        for (const id of [window.__angleCase.ab, window.__angleCase.ac]) {
          constructionClick({ target: document.querySelector(`[data-id="${id}"]`) });
        }
        return {
          count: HyperFig.state.objects.filter((o) => o.type === 'commonPerp').length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        noCp.count === 0 && /No common perpendicular/.test(noCp.message),
        'intersecting inputs produce a report without a stranded common-perpendicular object'
      );
      await page.evaluate(() => {
        const fr = HyperFig;
        setTool('circle');
        $('circleMode').value = 'three';
        const A = fr.constructPoint(H.C(0.1, 0)),
          B = fr.constructPoint(H.C(0.2, 0)),
          C = fr.constructPoint(H.C(0.3, 0));
        fr.commit();
        for (const o of [A, B, C])
          constructionClick({ target: document.querySelector(`[data-id="${o.id}"]`) });
        window.__collinear = { before: fr.state.objects.filter((o) => o.type === 'circle').length };
      });
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'circle').length === 0 &&
            !!window.__collinear
        ),
        'collinear circle-through-three leaves no invalid circle'
      );
      const collisions = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          m1 = fr.newObject('measure', { parents: [A.id, B.id], show: true }),
          m2 = fr.newObject('measure', { parents: [A.id, B.id], show: true });
        fr.commit();
        fr.render();
        const cv = document.getElementById('canvas').getBoundingClientRect(),
          rect = (id) => {
            const e = document
              .querySelector(`[data-measure-label="${id}"]`)
              .getBoundingClientRect();
            return {
              x0: e.left - cv.left,
              x1: e.right - cv.left,
              y0: e.top - cv.top,
              y1: e.bottom - cv.top,
            };
          },
          a = rect(m1.id),
          b = rect(m2.id);
        return {
          overlap: a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0,
          p1: annotationItems(m1, 'disk', true).at(-1).point,
          p2: annotationItems(m2, 'disk', true).at(-1).point,
        };
      });
      assert(
        !collisions.overlap && collisions.p1.x !== collisions.p2.x,
        'later default annotation labels avoid identical measured-value boxes in canvas and export: ' +
          JSON.stringify(collisions)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 56 editing: Shift selection, ordinary label reset, live layers and single HyperFig handoff', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.2, 0));
        fr.commit();
        fr.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const q = toScreen(fr.resolve(id).point);
            return { x: r.left + q.x, y: r.top + q.y };
          };
        return { A: A.id, B: B.id, a: at(A.id), b: at(B.id) };
      });
      await page.click('[data-tool="select"]');
      await page.waitForTimeout(400);
      for (const key of ['a', 'b']) {
        const id = key === 'a' ? ids.A : ids.B,
          pos = await page.evaluate((id) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(HyperFig.resolve(id).point);
            return { x: r.left + p.x, y: r.top + p.y };
          }, id);
        ids[key] = pos;
        if (key === 'a') await page.mouse.click(pos.x, pos.y);
        else {
          await page.keyboard.down('Shift');
          await page.mouse.click(pos.x, pos.y);
          await page.keyboard.up('Shift');
        }
      }
      await page.mouse.click(ids.a.x, ids.a.y);
      await page.keyboard.down('Shift');
      await page.mouse.click(ids.b.x, ids.b.y);
      await page.keyboard.up('Shift');
      assert(
        await page.evaluate(
          ({ A, B }) =>
            HyperFig.selected.has(A) && HyperFig.selected.has(B) && HyperFig.selected.size === 2,
          ids
        ),
        'Shift-click keeps both points selected'
      );
      await page.mouse.click(ids.a.x, ids.a.y);
      await page.waitForSelector(`#labelLayer .tex-object-label[data-id="${ids.A}"]`, {
        state: 'visible',
      });
      await round104SettleView(page);
      await page.evaluate(() => (autoFit = false));
      const handle = await page
        .locator(`#labelLayer .tex-object-label[data-id="${ids.A}"]`)
        .evaluate((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y + handle.height / 2 + 12, {
        steps: 4,
      });
      await page.mouse.up();
      await waitForInteraction(page);
      await page.waitForFunction(
        (id) => objectById(id).labelOffset && Math.abs(objectById(id).labelOffset.dist - 14) > 1,
        ids.A
      );
      await page.click('#tab-selection');
      await page.waitForSelector('#resetLabelPosition', { state: 'visible' });
      await page.click('#resetLabelPosition');
      assert(
        await page.evaluate((id) => objectById(id).labelOffset === undefined, ids.A),
        'Reset restores the ordinary point label default offset'
      );
      await page.click('#tab-layers');
      await page.evaluate(() => (window.prompt = () => 'Layer 2'));
      await page.click('#addLayer');
      assert(
        (await page.locator('#layers').textContent()).includes('Layer 2'),
        'Add layer refreshes the panel immediately'
      );
      const layerButtons = page.locator('#layers .row').last().locator('.iconbtn');
      await layerButtons.nth(0).click();
      assert(
        (await layerButtons.nth(0).textContent()) === '○',
        'visibility eye updates immediately'
      );
      await layerButtons.nth(1).click();
      assert((await layerButtons.nth(1).textContent()) === '🔒', 'lock icon updates immediately');
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(() => GTRIPage.state().solutions.length > 0);
      const popupPromise = page.context().waitForEvent('page');
      await page.click('#openHyperFig');
      const popup = await popupPromise;
      await popup.waitForLoadState();
      await popup.waitForFunction(() => window.HyperFig && HyperFig.state.objects.length > 0);
      const handoff = {
        source: page.url(),
        popup: popup.url(),
        count: await popup.evaluate(() => HyperFig.state.objects.length),
        pages: page.context().pages().length,
      };
      assert(
        handoff.source.endsWith('hypertrig.html') &&
          handoff.popup.includes('hyperfig.html#gtri=') &&
          handoff.count > 0 &&
          handoff.pages === 2,
        'Open in HyperFig creates one new tab and leaves HyperTrig in place: ' +
          JSON.stringify(handoff)
      );
      await popup.close();
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 57 autosave restores exactly, abandons only the stored backup, unloads dirty state and handles quotas', async () => {
    const { browser, page, errors } = await launch();
    try {
      assert(
        await page.evaluate(() => window.onbeforeunload === null),
        'a clean initial file has no beforeunload warning'
      );
      const expected = await page.evaluate(() => {
        HyperFig.state.name = 'Autosave demo';
        HyperFig.constructPoint(H.C(0.12, 0.08));
        return JSON.parse(saveText());
      });
      assert(
        await page.evaluate(() => typeof window.onbeforeunload === 'function'),
        'dirty edits install the unload warning'
      );
      const first = await waitAutosave(
        page,
        (r) =>
          r &&
          JSON.parse(r.scene).objects.length === 1 &&
          JSON.parse(r.scene).name === 'Autosave demo'
      );
      assert(
        first.fileName === null && first.timestamp > 0,
        'autosave writes scene JSON, timestamp and filename metadata'
      );
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.click('#restoreAutosave');
      const restored = await page.evaluate(() => JSON.parse(saveText()));
      assert(
        JSON.stringify(restored) === JSON.stringify(expected),
        'restore reproduces the exact edited scene'
      );
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.evaluate(() => readAutosave());
      await page.click('#startNewAutosave');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Abandon leaves the initially blank scene blank'
      );
      await waitAutosave(page, (r) => !r);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'Abandon clears only the stored autosave'
      );
      await page.reload();
      await page.waitForTimeout(500);
      assert(
        (await page.evaluate(async () => !(await readAutosave()))) &&
          (await page.locator('#autosaveBanner').isHidden()),
        'reload does not offer the abandoned backup'
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(-0.18, 0.11)));
      await waitAutosave(page, (r) => r && JSON.parse(r.scene).objects.length === 1);
      await page.evaluate(() => document.getElementById('saveBtn').click());
      assert(
        await page.evaluate(() => window.onbeforeunload === null),
        'File Save clears both dirty state and the unload warning'
      );
      await waitAutosave(page, (r) => !!r?.fileName);
      assert(
        (await page.evaluate(() => readAutosave())).fileName === 'Untitled.json',
        'saved filename travels with the autosave'
      );
      const fallback = await page.evaluate(async () => {
        indexedDB.open = () => {
          throw new Error('IDB disabled');
        };
        return flushAutosave();
      });
      assert(fallback === true, 'IndexedDB failure falls back to localStorage');
      const local = await page.evaluate(() => autosaveLocalRead());
      assert(
        local && JSON.parse(local.scene).objects.length === 1,
        'localStorage fallback contains the complete scene'
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(0.03, 0.04)));
      const quota = await page.evaluate(async () => {
        autosaveErrorReported = false;
        indexedDB.open = () => {
          throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
        };
        Storage.prototype.setItem = function () {
          throw new DOMException('full', 'QuotaExceededError');
        };
        return flushAutosave();
      });
      assert(quota === false, 'quota failures are reported rather than crashing');
      assert(
        (await page.textContent('#toolInstruction')).includes('Autosave could not write'),
        'quota warning tells the user to save to a file'
      );
      await page.evaluate(() => HyperFig.undo());
      const link = await page.evaluate(async () => {
        const json = saveText(),
          encoded = base64url(await transformDeflate(new TextEncoder().encode(json)));
        return location.href.split('#')[0] + '#scene=' + encoded;
      });
      await page.goto(link);
      await page.waitForTimeout(1300);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'a shared link takes priority over the autosave offer'
      );
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 1),
        'shared scene still loads normally'
      );
      const gtri = {
        variant: 'UUU',
        pattern: 'UUU',
        crossed: false,
        ideal: [],
        given: ['acosh(2)', 'acosh(2)', 'acosh(2)'],
      };
      await page.goto(
        'file://' +
          path.join(root, 'hyperfig.html') +
          '#gtri=' +
          encodeURIComponent(JSON.stringify(gtri))
      );
      await page.waitForFunction(() => HyperFig.state.objects.length > 0);
      await page.waitForTimeout(1100);
      assert(
        await page.locator('#autosaveBanner').isHidden(),
        'HyperTrig handoff also takes priority over autosave restore'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 58 context submenus and keyboard edges without automatically opening top menus', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.hover('#menuBtn-help');
      await page.waitForTimeout(230);
      assert(await page.locator('#menuList-help').isHidden(), 'Help stays closed on hover');
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isVisible(), 'Help opens only on click');
      await page.click('#menuBtn-export');
      assert(
        (await page.locator('#menuList-export').isVisible()) &&
          (await page.locator('#menuList-help').isHidden()),
        'clicking another top-level menu switches it'
      );
      const id = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0, 0));
        HyperFig.selected = new Set([o.id]);
        openContextMenu(innerWidth - 105, 180, [o.id]);
        return o.id;
      });
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Stroke colour' }).hover();
      await page.waitForTimeout(250);
      let submenu = page.locator('.ctx-submenu');
      assert((await submenu.count()) === 1, 'right-click colour submenu opens on hover');
      let geometry = await page.evaluate(() => {
        const r = document.querySelector('.ctx-submenu').getBoundingClientRect(),
          p = document.querySelector('#contextMenu').getBoundingClientRect();
        return { left: r.left, right: r.right, parentLeft: p.left, viewport: innerWidth };
      });
      assert(
        geometry.left >= 0 &&
          geometry.right <= geometry.viewport &&
          geometry.left < geometry.parentLeft,
        'right-edge submenu flips left and stays inside the window: ' + JSON.stringify(geometry)
      );
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Thickness' }).hover();
      await page.waitForTimeout(250);
      assert(
        (await page.locator('.ctx-submenu').count()) === 1 &&
          (await page
            .locator('#contextMenu .ctx-item')
            .filter({ hasText: 'Thickness' })
            .getAttribute('aria-expanded')) === 'true',
        'another hovered item replaces the submenu'
      );
      await page.keyboard.press('ArrowLeft');
      assert((await page.locator('.ctx-submenu').count()) === 0, 'Left closes the submenu');
      assert(
        (await page.evaluate(() => document.activeElement.textContent)).includes('Thickness'),
        'closing restores focus to its parent item'
      );
      await page.keyboard.press('ArrowRight');
      assert((await page.locator('.ctx-submenu').count()) === 1, 'Right opens the focused submenu');
      assert(
        await page.evaluate(() => document.activeElement.closest('.ctx-submenu') !== null),
        'keyboard focus moves into the submenu'
      );
      await page.keyboard.press('Escape');
      assert((await page.locator('.ctx-submenu').count()) === 0, 'Escape closes the submenu');
      await page.mouse.move(40, 140);
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Thickness' }).hover();
      await page.waitForTimeout(230);
      const target = await page.locator('.ctx-submenu .ctx-item').first().boundingBox(),
        parent = await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: 'Thickness' })
          .boundingBox();
      await page.mouse.move(parent.x + parent.width / 2, parent.y + parent.height / 2);
      for (let i = 1; i <= 8; i++) {
        await page.mouse.move(
          parent.x +
            parent.width / 2 +
            ((target.x + target.width / 2 - parent.x - parent.width / 2) * i) / 8,
          parent.y + parent.height / 2 + ((target.y - parent.y - parent.height / 2) * i) / 8
        );
        await waitForInteraction(page);
      }
      assert(
        (await page.locator('.ctx-submenu').count()) === 1,
        'submenu survives diagonal pointer travel toward it'
      );
      await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
      assert(
        (await page.locator('#contextMenu').count()) === 0,
        'clicking a submenu item retains its action'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 59 wheel direction and step, named palette and parameter layout', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => fitView());
      await waitForInteraction(page);
      const canvas = await page.locator('#canvas').boundingBox();
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      const before = await page.evaluate(() => ({
        ...HyperFig.state.view,
        screenY: toScreen(H.C()).y,
      }));
      await page.mouse.wheel(0, 100);
      await waitForInteraction(page);
      const moved = await page.evaluate(() => ({
        ...HyperFig.state.view,
        screenY: toScreen(H.C()).y,
      }));
      close(
        moved.cy,
        before.cy - 56 / before.scale,
        1e-10,
        'wheel-down moves the view centre by 56 px per notch'
      );
      close(moved.screenY, before.screenY - 56, 1e-8, 'wheel-down moves the disk up, not down');
      assert(moved.scale === before.scale, 'wheel still pans rather than zooming');
      const trackBefore = moved.cy;
      await page.mouse.wheel(0, 7);
      await waitForInteraction(page);
      close(
        await page.evaluate(() => HyperFig.state.view.cy),
        trackBefore - 7 / before.scale,
        1e-10,
        'small trackpad deltas remain 1:1'
      );
      await page.evaluate(() => {
        document
          .getElementById('canvas')
          .dispatchEvent(
            new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, bubbles: true, cancelable: true })
          );
      });
      close(
        await page.evaluate(() => HyperFig.state.view.cy),
        trackBefore - (7 + 48) / before.scale,
        1e-10,
        'line deltas are capped at the same small per-event step'
      );
      await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C());
        HyperFig.selected = new Set([o.id]);
        openContextMenu(350, 180, [o.id]);
      });
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Stroke colour' }).hover();
      await page.waitForTimeout(220);
      const swatches = await page.locator('.ctx-submenu .ctx-item').evaluateAll((items) =>
        items
          .filter((item) => item.querySelector('.sw'))
          .map((item) => ({
            label: item.textContent,
            background: item.querySelector('.sw').style.background,
          }))
      );
      const expected = [
        'black',
        'red',
        'blue',
        'green!60!black',
        'orange',
        'violet',
        'gray',
        'white',
      ];
      assert(
        JSON.stringify(swatches.slice(0, 8).map((x) => x.label)) === JSON.stringify(expected),
        'submenu uses the exact xcolor names: ' + JSON.stringify(swatches)
      );
      const inspector = await page.evaluate(() =>
        HyperFig.state.styles.palette.map((c) => {
          const probe = document.createElement('span');
          probe.style.color = resolveColourHex(c, preset());
          document.body.appendChild(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        })
      );
      assert(
        swatches.slice(0, 8).every((x, i) => x.background === inspector[i]),
        'submenu and inspector resolve identical swatches, including violet: ' +
          JSON.stringify({ swatches, inspector })
      );
      await page.evaluate(() => {
        closeContextMenu();
      });
      await page.click('#tab-settings');
      await page.click('#addParameter');
      await page.fill('#paramValue0', 'acosh(2)+t');
      await page.locator('#paramValue0').press('Tab');
      const layout = await page.evaluate(() => {
        const panel = document.getElementById('panel-settings'),
          card = document.querySelector('.parameter-card'),
          v = document.getElementById('paramValue0').getBoundingClientRect(),
          m = document.getElementById('paramMin0').getBoundingClientRect(),
          s = document.getElementById('paramSlider0').getBoundingClientRect(),
          play = document.getElementById('paramPlay0').getBoundingClientRect(),
          c = card.getBoundingClientRect();
        return {
          panelWidth: panel.clientWidth,
          scrollWidth: panel.scrollWidth,
          cardLeft: c.left,
          cardRight: c.right,
          valueWidth: v.width,
          valueRight: v.right,
          minTop: m.top,
          sliderTop: s.top,
          playTop: play.top,
        };
      });
      assert(
        layout.scrollWidth <= layout.panelWidth + 1,
        'parameter panel has no horizontal scrolling: ' + JSON.stringify(layout)
      );
      assert(
        layout.valueWidth >= 75 && layout.valueRight <= layout.cardRight,
        'exact value gets a usable first-line field: ' + JSON.stringify(layout)
      );
      assert(
        layout.sliderTop > layout.minTop && layout.playTop > layout.sliderTop,
        'min/max row, slider and play controls occupy separate lines'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 60 object labels drag without a visible handle and reset cleanly', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      const id = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(-0.18, 0.06));
        return o.id;
      });
      assert(
        (await page.locator('.label-handle').count()) === 0,
        'a selected labelled point has no label-handle circle'
      );
      const selector = `#labelLayer .tex-object-label[data-id="${id}"]`;
      await page.waitForFunction((id) => {
        const element = document.querySelector(`#labelLayer .tex-object-label[data-id="${id}"]`),
          style = element && getComputedStyle(element).pointerEvents;
        return style && element.getBoundingClientRect().width > 0;
      }, id);
      await page.evaluate(() => (autoFit = false));
      await round104SettleView(page);
      const style = await page.locator(selector).evaluate((e) => ({
        events: getComputedStyle(e).pointerEvents,
        cursor: getComputedStyle(e).cursor,
      }));
      assert(
        style.events === 'auto' && style.cursor === 'move',
        'the object label itself is draggable: ' + JSON.stringify(style)
      );
      const box = await page.locator(selector).boundingBox();
      assert(box && box.width > 0, 'label glyph box is visible');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 52, box.y + box.height / 2 + 23, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(
        (id) => objectById(id).labelOffset && Math.abs(objectById(id).labelOffset.dist - 14) > 1,
        id
      );
      const changed = await page.evaluate(
        (id) => ({
          selected: [...HyperFig.selected],
          offset: objectById(id).labelOffset,
          handles: document.querySelectorAll('.label-handle').length,
          svg: exportSVG().includes('label-handle'),
        }),
        id
      );
      assert(
        changed.selected.length === 1 &&
          changed.selected[0] === id &&
          !changed.svg &&
          !changed.handles,
        'label drag selects the object, changes its offset and exports no handle: ' +
          JSON.stringify(changed)
      );
      await page.click('#tab-selection');
      await page.waitForSelector('#resetLabelPosition', { state: 'visible' });
      await page.click('#resetLabelPosition');
      assert(
        await page.evaluate((id) => objectById(id).labelOffset === undefined, id),
        'Reset label position still restores the default'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('generalized triangle fields infer asymptotic and right-angle data and restore Angle mode', async () => {
    const { browser, page, errors } = await launch();
    try {
      const baseline = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        gtriPlace(
          {
            variant: 'III',
            base: 'III',
            crossed: false,
            ideal: [],
            internal: 'III',
            given: gtriDefault('III'),
            solutionIndex: 0,
          },
          { x: 0, y: 0 }
        );
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return { internal: c.internal, count: c.solutions.length };
      });
      assert(baseline.count === 1, 'legacy ideal pairs still map to one valid solution');
      await page.waitForSelector('#gtEdit0');
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = '0deg';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      await page.waitForFunction(() => {
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return c.internal === 'AII' && c.solutions.length === 1;
      });
      const zero = await page.evaluate(() => {
        const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
        return { internal: c.internal, count: c.solutions.length };
      });
      assert(
        zero.internal === 'AII' && zero.count === 1,
        'typed zero produces the old ideal result'
      );
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = '';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      await page.waitForFunction(
        () => HyperFig.state.objects.find((o) => o.type === 'gtri').internal === 'III'
      );
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'gtri').internal === 'III'
        ),
        'clearing restores III'
      );
      await page.evaluate(() => {
        for (const [k, text] of [
          [1, '0.4'],
          [2, '0.4'],
          [0, 'pi/2'],
        ]) {
          const f = document.getElementById('gtEdit' + k);
          f.value = text;
          f.dispatchEvent(new Event('input', { bubbles: true }));
        }
        document.getElementById('gtApply').click();
      });
      assert(
        await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return c.internal === 'III' && Math.abs(c.solution.quantities[0] - Math.PI / 2) < 1e-12;
        }),
        'pi/2 creates an ordinary right angle'
      );
      await page.evaluate(() => {
        const f = document.getElementById('gtEdit0');
        f.value = 'π/2';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('gtApply').click();
      });
      assert(
        await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return c.internal === 'III' && Math.abs(c.solution.quantities[0] - Math.PI / 2) < 1e-12;
        }),
        'unicode π is also accepted'
      );
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      for (let k = 0; k < 3; k++)
        await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
      await page.fill('#gtQ0', '0deg');
      await page.fill('#gtQ1', '0.8');
      await page.fill('#gtQ2', '0.9');
      await page.click('#gtSolve');
      const tool = await page.evaluate(() => ({
        internal: gtriRead(gtriToolState().variant, 'gtQ').internal,
        count: gtriToolState().result.solutions.length,
        checkboxes: document.querySelectorAll('#gtFields input[type="checkbox"]').length,
        tooltip:
          document.getElementById('gtQ0').title ||
          document.getElementById('gtQ0').dataset.nativeTitle,
      }));
      assert(
        tool.internal === 'AII' && tool.count === 1 && tool.checkboxes === 0,
        'typed zero constructs the zero-value pattern AII with a valid solution'
      );
      assert(
        tool.tooltip === '0 = asymptotic (ideal), π/2 = right angle',
        'tool tooltip is honest'
      );
      for (let k = 0; k < 3; k++)
        await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="${k ? 'U' : 'I'}"]`).click();
      for (const [k, text] of [
        [0, '2.0'],
        [1, '1.768'],
        [2, '0.574'],
      ])
        await page.fill('#gtQ' + k, text);
      await page.click('#gtSolve');
      assert(
        await page.locator('#gtStatusAlt').isVisible(),
        'a crossed-only solution offers the alternative switch'
      );
      await page.click('#gtStatusAlt');
      assert(
        await page.evaluate(
          () =>
            gtriToolState().crossed &&
            gtriToolState().result.solutions[0]?.crossed &&
            document.getElementById('gtDiagram').dataset.pattern === '×IUU'
        ),
        'the alternative switch synchronizes Crossed, its live diagram and the solved figure'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 68 segment constructs a linked finite curve in all models and exports', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1100, height: 850 });
      await page.waitForTimeout(400);
      const setup = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.3, -0.1)),
          B = fr.constructPoint(H.C(0.4, 0.2));
        fr.commit();
        fr.render();
        window.confirm = () => false;
        const cv = document.getElementById('canvas').getBoundingClientRect(),
          at = (id) => {
            const p = toScreen(fr.resolve(id).point);
            return { x: p.x + cv.left, y: p.y + cv.top };
          };
        return { A: A.id, B: B.id, a: at(A.id), b: at(B.id) };
      });
      await page.keyboard.press('j');
      assert(
        (await page.getAttribute('#toolStrip', 'data-tool')) === 'segment' &&
          (await page.getAttribute('[data-tool="segment"]', 'aria-label')) === 'Segment (J)',
        'J activates Segment with an honest hover name'
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Click the first point'),
        'Segment status hint'
      );
      await page.mouse.click(setup.a.x, setup.a.y);
      await page.mouse.click(setup.b.x, setup.b.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'segment'));
      const first = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'segment'),
          r = HyperFig.resolve(o.id),
          g = HyperFig.newObject('geodesic', { parents: o.parents });
        return {
          id: o.id,
          parents: o.parents,
          kind: r.kind,
          from: r.from,
          to: r.to,
          length: H.dist(r.from, r.to),
          samples: samplesFor(r)[0],
          fullSamples: samplesFor(HyperFig.resolve(g.id))[0],
          style: o.style,
        };
      });
      assert(
        first.parents.length === 2 &&
          first.parents[0] === setup.A &&
          first.parents[1] === setup.B &&
          first.kind === 'segment' &&
          first.style === 'main',
        'segment is a linked ordinary styled object: ' + JSON.stringify(first)
      );
      assert(
        Math.abs(first.samples[0].x - first.from.x) < 1e-8 &&
          Math.abs(first.samples.at(-1).x - first.to.x) < 1e-8,
        'sampled curve ends at its endpoints, not ideal points'
      );
      assert(
        first.fullSamples.at(-1).x !== first.to.x || first.fullSamples.at(-1).y !== first.to.y,
        'ordinary geodesic still draws the full line'
      );
      const moved = await page.evaluate(
        ({ id, A }) => {
          const a = objectById(A);
          a.x = H.Num(0.05);
          a.y = H.Num(-0.25);
          window.HyperFig.render();
          const r = window.HyperFig.resolve(id);
          return { from: r.from, to: r.to, points: r.points, expected: resolve(A).point };
        },
        { id: first.id, A: setup.A }
      );
      assert(
        Math.abs(moved.from.x - moved.expected.x) < 1e-12 &&
          Math.abs(moved.from.y - moved.expected.y) < 1e-12 &&
          Math.abs(moved.points[0].x - moved.expected.x) < 1e-8,
        'moving one endpoint rebuilds the linked segment'
      );
      const distance = await page.evaluate(
        (id) => H.dist(HyperFig.resolve(id).from, HyperFig.resolve(id).to),
        first.id
      );
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('r');
      for (let n = 0; n < 2; n++) {
        const q = await page.evaluate((id) => {
          const r = HyperFig.resolve(id),
            p = toScreen(r.points[Math.floor(r.points.length / 2)]),
            cv = document.getElementById('canvas').getBoundingClientRect();
          return { x: p.x + cv.left, y: p.y + cv.top };
        }, first.id);
        await page.mouse.click(q.x, q.y);
        await waitForInteraction(page);
      }
      const measured = await page.evaluate(() => {
        const m = HyperFig.state.objects.filter((o) => o.type === 'measure').at(-1);
        return m && { parents: m.parents, kind: measureData(m).kind, value: measureData(m).value };
      });
      assert(
        measured.parents[0] === first.id && measured.kind === 'length',
        'measurement targets the segment'
      );
      close(measured.value, distance, 2e-8, 'segment length matches its current endpoints');
      for (const model of ['disk', 'klein', 'halfplane', 'band']) {
        const out = await page.evaluate(async (model) => {
          setModel(model);
          window.HyperFig.render();
          const o = HyperFig.state.objects.find((o) => o.type === 'segment');
          window.confirm = () => false;
          const png = await exportPNG(1, 'transparent'),
            bytes = [...new Uint8Array(await png.blob.slice(0, 8).arrayBuffer())];
          return {
            model: HyperFig.state.view.model,
            signature: bytes,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
            items: HyperFig.exportItems()
              .filter((it) => it.id === o.id)
              .map((it) => it.kind),
          };
        }, model);
        assert(
          out.model === model &&
            out.items.length &&
            out.items.every((k) =>
              ['path', 'tileArc', 'tileLine', 'geodesic', 'segment'].includes(k)
            ),
          model +
            ': linked segment exports through the exact circular or sampled path pipeline: ' +
            JSON.stringify(out.items)
        );
        assert(
          out.signature.slice(0, 4).join(',') === '137,80,78,71' &&
            out.svg.includes('data-generator="HyperFig 0.9.0"'),
          model + ': real SVG/PNG export'
        );
        assert(
          out.tex.includes('\\hypArc[') ||
            out.tex.includes('plot coordinates') ||
            out.tex.includes('arc[radius='),
          model + ': finite segment in TikZ'
        );
        if (latexCheck.status === 0) compileTikZ('hyperfig-r68-segment-' + model, out.tex, true);
      }
      const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
      assert(
        docs.includes('id="tool-segment"') &&
          docs.includes(
            'Choose two endpoints (blank clicks create them). Only that geodesic segment is drawn.'
          ),
        'regenerated docs describe Segment'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 67 width-mode band and half-plane TikZ preserve model bounds', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const model of ['band', 'halfplane']) {
        const out = await page.evaluate((model) => {
          renderCache.clear();
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          const fr = HyperFig,
            A = fr.constructPoint(H.C(-0.35, -0.15)),
            B = fr.constructPoint(H.C(0.35, 0.1)),
            K = fr.constructPoint(H.C(0.05, 0.4));
          fr.newObject('geodesic', { parents: [A.id, B.id] });
          fr.newObject('polygon', { parents: [A.id, B.id, K.id] });
          fr.newObject('circle', { parents: [A.id], radius: H.Num(0.5) });
          setModel(model);
          fr.render();
          const on = makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: true,
            }).tex,
            off = makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            boxOn = tikzExportContentBox(model, true),
            boxOff = tikzExportContentBox(model, false),
            M = model === 'band' ? H.band : H.uhp,
            points = [];
          for (const it of fr.exportItems()) {
            if (it.point) points.push(it.point);
            if (it.points) points.push(...it.points);
            if (it.geo) points.push(...it.geo.endpoints);
          }
          return {
            on,
            off,
            boxOn,
            boxOff,
            points: points.map(M).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
          };
        }, model);
        for (const [label, box] of [
          ['boundary-on', out.boxOn],
          ['boundary-off', out.boxOff],
        ])
          for (const p of out.points) {
            const eps = 1e-6;
            assert(
              p.x >= box.x0 - eps &&
                p.x <= box.x1 + eps &&
                p.y >= box.y0 - eps &&
                p.y <= box.y1 + eps,
              `${model} ${label} excludes exported point ${JSON.stringify(p)} from ${JSON.stringify(box)}`
            );
          }
        if (model === 'band') {
          close(out.boxOn.x0, -5, 1e-12, 'band includes full left boundary');
          close(out.boxOn.x1, 5, 1e-12, 'band includes full right boundary');
          assert(
            out.boxOn.y0 <= -Math.PI / 2 && out.boxOn.y1 >= Math.PI / 2,
            'band includes both boundary lines and any extending content'
          );
        } else {
          assert(
            out.boxOn.x0 <= -2 && out.boxOn.x1 >= 2,
            'half-plane includes the full boundary line'
          );
          assert(out.boxOn.y0 <= 0, 'half-plane bounding box includes the boundary axis');
        }
        for (const [label, tex] of [
          ['on', out.on],
          ['off', out.off],
        ]) {
          assert(
            tex.includes('\\pgfresetboundingbox') && tex.includes('\\hypWidthScale'),
            model + ' ' + label + ': explicit computed bounds'
          );
          if (latexCheck.status === 0) {
            const made = compileTikZ('hyperfig-r67-' + model + '-' + label, tex, true);
            close(made.w, (8 * 72) / 2.54, 1, model + ' ' + label + ': fixed 8cm width');
            assert(
              made.h > 24,
              model +
                ' ' +
                label +
                ': exported content is not a thin strip: ' +
                JSON.stringify(made)
            );
          }
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 64 status height, guided ghost placement, Escape and centre placement', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const width of [800, 1100, 1400]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('file://' + path.join(root, 'hyperfig.html'));
        await page.waitForFunction(() => window.HyperFig);
        await page.waitForTimeout(400);
        await page.click('[data-tool="generalizedTriangle"]');
        await page.evaluate(() => setToolOptionsOpen(true));
        for (let k = 0; k < 3; k++)
          await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
        for (const [id, value] of [
          ['gtQ0', '4'],
          ['gtQ1', '0.8'],
          ['gtQ2', '0.9'],
        ])
          await page.fill('#' + id, value);
        const base = await page.locator('#toolStrip').boundingBox();
        await page.click('#gtSolve');
        const error = await page.evaluate(() => {
          const strip = document.getElementById('toolStrip').getBoundingClientRect(),
            host = document.getElementById('gtStatus'),
            css = getComputedStyle(host);
          return {
            height: strip.height,
            text: host.textContent,
            title: host.title,
            kind: host.dataset.status,
            white: css.whiteSpace,
            overflow: css.overflow,
            textOverflow: css.textOverflow,
            colour: css.color,
            measure: (() => {
              const p = document.createElement('span');
              p.style.color = 'var(--style-measure)';
              document.body.appendChild(p);
              const c = getComputedStyle(p).color;
              p.remove();
              return c;
            })(),
          };
        });
        assert(error.height >= base.height - 1e-6, `${width}: status may grow but is not capped`);
        assert(
          error.text.startsWith('Angles:') &&
            error.title === error.text &&
            error.kind === 'error' &&
            error.white === 'normal' &&
            error.overflow === 'visible' &&
            error.textOverflow === 'clip' &&
            error.colour === error.measure,
          `${width}: full wrapped measurement-red error: ${JSON.stringify(error)}`
        );
        await page.fill('#gtQ0', '0.7');
        await page.click('#gtSolve');
        await page.waitForSelector('[data-gtri-ghost]');
        const solved = await page.evaluate(() => {
          const host = document.getElementById('gtStatus'),
            ghost = document.querySelector('[data-gtri-ghost]');
          window.confirm = () => false;
          return {
            height: document.getElementById('toolStrip').getBoundingClientRect().height,
            text: host.textContent,
            title: host.title,
            colour: getComputedStyle(host).color,
            accent: (() => {
              const p = document.createElement('span');
              p.style.color = 'var(--accent)';
              document.body.appendChild(p);
              const c = getComputedStyle(p).color;
              p.remove();
              return c;
            })(),
            opacity: ghost.getAttribute('opacity'),
            events: getComputedStyle(ghost).pointerEvents,
            fieldsY: document.getElementById('gtFields').getBoundingClientRect().y,
            solveY: document.getElementById('gtSolveRow').getBoundingClientRect().y,
            exportSvg: exportSVG().includes('data-gtri-ghost'),
          };
        });
        assert(solved.height >= base.height - 1e-6, `${width}: Solve/status may grow`);
        assert(
          solved.text === '1 solution: click on the canvas to place it' &&
            solved.title === solved.text &&
            solved.colour === solved.accent &&
            solved.opacity === '.5' &&
            solved.events === 'none' &&
            !solved.exportSvg,
          `${width}: placement preview/status/export: ${JSON.stringify(solved)}`
        );
        if (width === 1400)
          assert(
            await page.locator('#gtSolveRow').isVisible(),
            'wide Solve stays reachable after the fields and shared prompt'
          );
        const target = { x: 0.22, y: -0.13 },
          at = await page.evaluate((target) => {
            const r = document.getElementById('canvas').getBoundingClientRect(),
              p = toScreen(H.C(target.x, target.y));
            return { x: p.x + r.left, y: p.y + r.top };
          }, target);
        await page.mouse.move(at.x, at.y);
        await page.waitForFunction(
          (target) =>
            gtriPlacementCursor &&
            Math.abs(gtriPlacementCursor.x - target.x) < 1e-6 &&
            Math.abs(gtriPlacementCursor.y - target.y) < 1e-6,
          target
        );
        await page.mouse.click(at.x, at.y);
        await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
        const placed = await page.evaluate(() => {
          const c = HyperFig.state.objects.find((o) => o.type === 'gtri');
          return {
            point: gtriApply(c.transform, H.C()),
            status: document.getElementById('gtStatus').textContent,
            pending: gtriToolState().pendingPlacement,
            ghost: document.querySelectorAll('[data-gtri-ghost]').length,
          };
        });
        close(placed.point.x, target.x, 2e-7, `${width}: ghost x is placement x`);
        close(placed.point.y, target.y, 2e-7, `${width}: ghost y is placement y`);
        assert(
          placed.status === 'Give 3 data (0 = ideal, π/2 = right angle)' &&
            !placed.pending &&
            !placed.ghost,
          'placement resets prompt and ghost'
        );
        await page.click('#gtSolve');
        await page.waitForSelector('[data-gtri-ghost]');
        await page.keyboard.press('Escape');
        assert(
          await page.evaluate(
            () =>
              !gtriToolState().pendingPlacement &&
              !document.querySelector('[data-gtri-ghost]') &&
              document.getElementById('gtStatus').textContent === GTRI_NORMAL_PROMPT
          ),
          'Escape cancels pending positioning'
        );
        await page.click('#gtSolve');
        await page.click('#gtPlaceCentre');
        await page.waitForFunction(
          () => HyperFig.state.objects.filter((o) => o.type === 'gtri').length === 2
        );
        const centre = await page.evaluate(() => {
          const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1);
          return gtriApply(c.transform, H.C());
        });
        close(centre.x, 0, 1e-12, `${width}: centre button x`);
        close(centre.y, 0, 1e-12, `${width}: centre button y`);
      }
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(() => window.GTRIPage);
      for (const width of [800, 1400]) {
        await page.setViewportSize({ width, height: 900 });
        const separate = await page.evaluate(() => {
          const s = document.getElementById('status').getBoundingClientRect(),
            a = document.querySelector('.actions').getBoundingClientRect();
          return { statusBottom: s.bottom, actionsTop: a.top };
        });
        assert(
          separate.actionsTop >= separate.statusBottom,
          `${width}: HyperTrig has a separate status block and action row, not the HyperFig strip problem`
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 63 click-built isometries match their engine maps and stay live', async () => {
    const { browser, page, errors } = await launch();
    const near = (a, b, msg) => close(H.abs(H.sub(a, b)), 0, 2e-7, msg);
    const clickId = async (id) => {
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          v = resolve(id),
          z = v.point || H.lerp(v.from, v.to, 0.5),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      await page.mouse.click(q.x, q.y);
      await waitForInteraction(page);
    };
    const mode = async (name) => {
      if ((await page.getAttribute('#toolStrip', 'data-tool')) !== 'newIsometry')
        await page.click('[data-tool="newIsometry"]');
      await page.click(`[data-iso-mode="${name}"]`);
    };
    const latest = () =>
      page.evaluate(() => HyperFig.state.objects.filter((o) => o.type === 'isometry').at(-1)?.id);
    const map = (id, z) =>
      page.evaluate(([id, z]) => ISO.apply(resolve(id).transform, H.C(...z)), [id, z]);
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      let ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C(-0.35, 0.1)),
          B = HyperFig.constructPoint(H.C(0.3, -0.2)),
          P = HyperFig.constructPoint(H.C(0.1, 0.15));
        HyperFig.render();
        return { A: A.id, B: B.id, P: P.id };
      });
      await mode('reflect');
      await clickId(ids.A);
      await clickId(ids.B);
      let id = await latest(),
        expected = await page.evaluate(
          ([iso, z]) => {
            const axis = resolve(objectById(iso).parents[0]).geo;
            return H.reflectPoint(H.C(...z), axis);
          },
          [id, [0.1, 0.15]]
        );
      near(await map(id, [0.1, 0.15]), expected, 'two-point reflection');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const c = HyperFig.constructPoint(H.C()),
          p = HyperFig.constructPoint(H.C(0.3, 0)),
          q = HyperFig.constructPoint(H.C(0, 0.3)),
          source = HyperFig.constructPoint(H.C(0.1, 0.1));
        HyperFig.render();
        return { c: c.id, p: p.id, q: q.id, source: source.id };
      });
      await mode('rotate');
      await clickId(ids.c);
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [0.3, 0]), { x: 0, y: 0.3 }, 'centre/point/image rotation');
      const image = await page.evaluate(
        ([source, iso]) => {
          const made = applySelection([source], iso, 'copy', 1);
          HyperFig.render();
          return made[0];
        },
        [ids.source, id]
      );
      await page.evaluate((q) => {
        const o = objectById(q);
        o.x = H.Num(0.35);
        o.y = H.Num(0.1);
        renderCache.clear();
        HyperFig.render();
      }, ids.q);
      const live = await page.evaluate(
        ([iso, image, source]) => ({
          actual: resolve(image).point,
          expected: ISO.apply(resolve(iso).transform, resolve(source).point),
        }),
        [id, image, ids.source]
      );
      near(live.actual, live.expected, 'linked image follows defining point edit');
      await mode('rotate');
      await page.fill('#isoCreatorParam', 'pi/4');
      await clickId(ids.c);
      id = await latest();
      expected = await page.evaluate(() => H.rotatePoint(H.C(0.3, 0), H.C(), Math.PI / 4));
      near(await map(id, [0.3, 0]), expected, 'typed-angle rotation');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const p = HyperFig.constructPoint(H.C(-0.3, 0)),
          q = HyperFig.constructPoint(H.C(0.25, 0));
        HyperFig.render();
        return { p: p.id, q: q.id };
      });
      await mode('translate');
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [-0.3, 0]), { x: 0.25, y: 0 }, 'two-point signed translation');
      const axis = await page.evaluate((iso) => objectById(iso).parents[0], id);
      await mode('translate');
      await page.fill('#isoCreatorParam', '-0.5');
      await clickId(axis);
      id = await latest();
      expected = await page.evaluate(
        ([iso, z]) =>
          ISO.apply(ISO.translation(resolve(objectById(iso).parents[0]).geo, -0.5), H.C(...z)),
        [id, [0, 0.1]]
      );
      near(await map(id, [0, 0.1]), expected, 'axis and typed signed distance');
      await mode('glide');
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      near(await map(id, [-0.3, 0]), { x: 0.25, y: 0 }, 'two-point glide on its axis');

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const xi = HyperFig.constructPoint(H.C(1, 0), true),
          p = HyperFig.constructPoint(H.C(0.2, 0.2)),
          q = HyperFig.constructPoint(H.C(0.35, 0.4));
        HyperFig.render();
        return { xi: xi.id, p: p.id, q: q.id };
      });
      await mode('parabolic');
      await clickId(ids.xi);
      await clickId(ids.p);
      await clickId(ids.q);
      id = await latest();
      const para = await page.evaluate(
        ([iso, p, q, xi]) => {
          xi = resolve(xi).point;
          const chart = (z) => H.uhp(H.mul(H.conj(xi), z)),
            a = chart(resolve(p).point),
            b = chart(resolve(q).point),
            target = H.mul(xi, H.fromUhp(H.C(b.x, a.y)));
          return {
            actual: ISO.apply(resolve(iso).transform, resolve(p).point),
            target,
            notice: document.getElementById('toolInstruction').textContent,
          };
        },
        [id, ids.p, ids.q, ids.xi]
      );
      near(para.actual, para.target, 'off-horocycle target projection');
      assert(/projection/.test(para.notice), 'projection is reported: ' + para.notice);
      await mode('parabolic');
      await page.fill('#isoCreatorParam', '0.7');
      await clickId(ids.xi);
      id = await latest();
      expected = await page.evaluate(
        ([p, xi]) => ISO.apply(ISO.parabolic(resolve(xi).point, 0.7), resolve(p).point),
        [ids.p, ids.xi]
      );
      near(
        await page.evaluate(
          ([iso, p]) => ISO.apply(resolve(iso).transform, resolve(p).point),
          [id, ids.p]
        ),
        expected,
        'typed parabolic t'
      );

      ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C()),
          B = HyperFig.constructPoint(H.C(0.2, 0)),
          T = ISO.translation(H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)), 0.5),
          Ap = HyperFig.constructPoint(ISO.apply(T, resolve(A.id).point)),
          Bp = HyperFig.constructPoint(ISO.apply(T, resolve(B.id).point));
        HyperFig.render();
        return { A: A.id, B: B.id, Ap: Ap.id, Bp: Bp.id };
      });
      await mode('pair');
      for (const k of ['A', 'B', 'Ap', 'Bp']) await clickId(ids[k]);
      id = await latest();
      near(
        await map(id, [0, 0]),
        await page.evaluate((id) => resolve(id).point, ids.Ap),
        'pair maps A'
      );
      near(
        await map(id, [0.2, 0]),
        await page.evaluate((id) => resolve(id).point, ids.Bp),
        'pair maps B'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 63 composition, inverse, matrices and pair mismatch validation', async () => {
    const { browser, page, errors } = await launch();
    const clickId = async (id) => {
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      await page.mouse.click(q.x, q.y);
      await waitForInteraction(page);
    };
    const mode = async (name) => {
      if ((await page.getAttribute('#toolStrip', 'data-tool')) !== 'newIsometry')
        await page.click('[data-tool="newIsometry"]');
      await page.click(`[data-iso-mode="${name}"]`);
    };
    const defs = () =>
      page.evaluate(() =>
        HyperFig.state.objects
          .filter((o) => o.type === 'isometry')
          .map((o) => ({ id: o.id, mode: o.mode }))
      );
    const latest = () =>
      page.evaluate(() => HyperFig.state.objects.filter((o) => o.type === 'isometry').at(-1)?.id);
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const base = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const c = HyperFig.constructPoint(H.C()),
          iso = HyperFig.newObject('isometry', {
            mode: 'rotate',
            parents: [c.id],
            angle: H.Num(0.6),
          });
        HyperFig.render();
        return { c: c.id, iso: iso.id };
      });
      await mode('inverse');
      await page.click(`[data-iso-reference="${base.iso}"]`);
      await page.click('#isoCreatorSave');
      let all = await defs();
      assert(
        await page.evaluate(
          ([a, b]) => ISO.same(resolve(a).transform, ISO.inverse(resolve(b).transform)),
          [all[1].id, all[0].id]
        ),
        'inverse matches the engine'
      );
      await mode('compose');
      await page.click(`[data-iso-reference="${all[0].id}"]`);
      await page.click(`[data-iso-reference="${all[1].id}"]`);
      await page.click('#isoCreatorSave');
      let id = await latest();
      assert(
        await page.evaluate(
          ([iso, a, b]) =>
            ISO.same(
              resolve(iso).transform,
              ISO.compose(resolve(b).transform, resolve(a).transform)
            ),
          [id, all[0].id, all[1].id]
        ),
        'ordered composition matches the engine'
      );

      await mode('matrix');
      for (const [i, v] of [
        ['0', 'exp(0.2)'],
        ['1', '0'],
        ['2', '0'],
        ['3', 'exp(-0.2)'],
      ])
        await page.fill('#isoCreatorM' + i, v);
      await page.click('#isoCreatorSave');
      id = await latest();
      assert(
        await page.evaluate(
          (id) =>
            ISO.same(
              resolve(id).transform,
              ISO.fromUhpMatrix([
                [Math.exp(0.2), 0],
                [0, Math.exp(-0.2)],
              ])
            ),
          id
        ),
        'half-plane real matrix'
      );
      await mode('matrix');
      await page.selectOption('#isoMatrixChart', 'disk');
      for (const [i, v] of [
        ['0', '0.8'],
        ['1', '0.6'],
        ['2', '0'],
        ['3', '0'],
      ])
        await page.fill('#isoCreatorM' + i, v);
      await page.click('#isoCreatorSave');
      id = await latest();
      assert(
        await page.evaluate(
          (id) => ISO.same(resolve(id).transform, ISO.make(H.C(0.8, 0.6), H.C())),
          id
        ),
        'disk PSL(2,C) matrix'
      );
      await mode('matrix');
      await page.fill('#isoCreatorM0', '0');
      let count = (await defs()).length;
      await page.click('#isoCreatorSave');
      assert(
        (await defs()).length === count &&
          /invertible/.test(await page.textContent('#toolInstruction')),
        'singular matrix does not save'
      );
      await page.click('#isoCreatorCancel');

      const ids = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const A = HyperFig.constructPoint(H.C()),
          B = HyperFig.constructPoint(H.C(0.2, 0)),
          Ap = HyperFig.constructPoint(H.C(0.1, 0.1)),
          Bp = HyperFig.constructPoint(H.C(0.4, 0.2));
        HyperFig.render();
        return { A: A.id, B: B.id, Ap: Ap.id, Bp: Bp.id };
      });
      count = (await defs()).length;
      await mode('pair');
      for (const k of ['A', 'B', 'Ap', 'Bp']) await clickId(ids[k]);
      assert(
        (await defs()).length === count &&
          (await page.textContent('#toolInstruction')).includes('Distance mismatch'),
        'pair mismatch warns without saving'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 63 legacy names, row edit, duplicate and one-step detach/delete undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      const legacy = await page.evaluate(() => {
        const data = HyperFigApp.getScene();
        data.objects = [
          {
            id: 'old',
            type: 'isometry',
            label: '',
            visible: true,
            layer: 'Layer 1',
            style: 'main',
            parents: [],
            mode: 'matrix',
            matrix: [
              [H.Num(1), H.Num(0)],
              [H.Num(0), H.Num(1)],
            ],
            reflected: false,
          },
          {
            id: 'named',
            type: 'isometry',
            label: 'Keep me',
            visible: true,
            layer: 'Layer 1',
            style: 'main',
            parents: [],
            mode: 'matrix',
            matrix: [
              [H.Num(1), H.Num(0)],
              [H.Num(0), H.Num(1)],
            ],
            reflected: false,
          },
        ];
        HyperFigApp.loadScene(JSON.stringify(data));
        showTab('isometries');
        HyperFig.render();
        return [...document.querySelectorAll('.isometry-name')].map((x) => x.value);
      });
      assert(
        legacy[0] && legacy[1] === 'Keep me',
        'unnamed legacy definitions are named, meaningful labels survive: ' + JSON.stringify(legacy)
      );
      await page.locator('.isometry-row').first().locator('[data-iso-action="edit"]').click();
      await page.fill('#isoCreatorName', 'Edited map');
      await page.fill('#isoCreatorM0', '2');
      await page.fill('#isoCreatorM3', '0.5');
      await page.click('#isoCreatorSave');
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.id === 'old');
          return (
            o.label === 'Edited map' && val(o.matrix[0][0]) === 2 && val(o.matrix[1][1]) === 0.5
          );
        }),
        'row Edit preserves ID and changes matrix data'
      );
      await round104SettleView(page);
      await page.waitForFunction(() => {
        const input = document.querySelector('[data-isometry-id="old"] .isometry-name');
        return (
          input &&
          input.value === objectById('old').label &&
          input.getBoundingClientRect().width > 0
        );
      });
      await page.locator('.isometry-row').first().locator('.isometry-name').fill('Renamed');
      await page
        .locator('.isometry-row')
        .first()
        .locator('.isometry-name')
        .evaluate(() => blurPanelEditors());
      assert(await page.evaluate(() => objectById('old').label === 'Renamed'), 'inline name edit');
      await page.locator('.isometry-row').first().locator('[data-iso-action="duplicate"]').click();
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'isometry').length === 3
        ),
        'Duplicate makes a saved definition'
      );
      await page.evaluate(() => {
        const iso = objectById('old'),
          p = HyperFig.constructPoint(H.C(0.1, 0.1));
        applySelection([p.id], iso.id, 'copy', 1);
        window.confirm = () => false;
        HyperFig.render();
        showTab('isometries');
      });
      await page.locator('[data-isometry-id="old"] [data-iso-action="delete"]').click();
      assert(
        await page.evaluate(() => !!objectById('old')),
        'Cancel keeps the isometry and linked images'
      );
      await page.evaluate(() => {
        window.confirm = () => true;
      });
      await page.locator('[data-isometry-id="old"] [data-iso-action="delete"]').click();
      let deletion = await page.evaluate(() => ({
        old: !!objectById('old'),
        images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
        detached: HyperFig.state.objects.filter((o) => o.staticPoint).length,
      }));
      assert(
        !deletion.old && deletion.images === 0 && deletion.detached === 1,
        'Detach and Delete: ' + JSON.stringify(deletion)
      );
      await page.evaluate(() => HyperFig.undo());
      deletion = await page.evaluate(() => ({
        old: !!objectById('old'),
        images: HyperFig.state.objects.filter((o) => o.type === 'image').length,
        detached: HyperFig.state.objects.filter((o) => o.staticPoint).length,
      }));
      assert(
        deletion.old && deletion.images === 1 && deletion.detached === 0,
        'one Undo restores the whole deletion: ' + JSON.stringify(deletion)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 69 Edit menu duplicates nested groups, hides their members and ungroups one level', async () => {
    const { browser, page, errors } = await launch();
    const clickEdit = async (id) => {
      await page.click('#menuBtn-edit');
      await page.click('#' + id);
      await waitForInteraction(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        const A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.3, 0.1)),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.4) });
        fr.selected = new Set([B.id, circle.id]);
        fr.render();
        return { A: A.id, B: B.id, circle: circle.id };
      });
      await clickEdit('groupBtn');
      const grouped = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return {
          id: g.id,
          parents: g.parents,
          selected: [...HyperFig.selected],
          rows: [...document.querySelectorAll('#objectList .obj[data-id]')].map(
            (x) => x.dataset.id
          ),
        };
      });
      assert(
        grouped.parents.length === 2 &&
          grouped.parents.includes(ids.B) &&
          grouped.parents.includes(ids.circle),
        'Group uses the selected objects: ' + JSON.stringify(grouped)
      );
      assert(
        !grouped.selected.includes(grouped.id) && grouped.selected.length === 2,
        'selection contains group members, not the structural group record'
      );
      assert(
        new Set(grouped.rows).size === grouped.rows.length && grouped.rows.length === 3,
        'Objects panel shows each ordinary object exactly once'
      );

      await clickEdit('duplicateBtn');
      const duplicated = await page.evaluate((original) => {
        const all = HyperFig.state.objects,
          g = all.find((o) => o.id === original),
          copy = all.find((o) => o.type === 'group' && o.id !== original),
          members = [...groupDescendants(copy.id)].filter((id) => id !== copy.id),
          circle = all.find((o) => o.type === 'circle' && members.includes(o.id));
        return {
          original,
          copy: copy.id,
          parents: copy.parents,
          members,
          circleParents: circle.parents,
          selected: [...HyperFig.selected],
          groups: all.filter((o) => o.type === 'group').length,
          center: resolve(circle.id).center,
        };
      }, grouped.id);
      assert(
        duplicated.groups === 2 && duplicated.members.every((id) => !grouped.rows.includes(id)),
        'Duplicate remaps every group member to a new object'
      );
      assert(
        duplicated.parents.every((id) => duplicated.members.includes(id)) &&
          !duplicated.circleParents.includes(ids.A),
        'Duplicate preserves internal links and materializes the external centre'
      );
      assert(
        duplicated.selected.length === duplicated.members.length &&
          duplicated.selected.every((id) => duplicated.members.includes(id)),
        'the pasted group is selected as one ordinary-object unit'
      );
      close(duplicated.center.x, -0.2, 1e-12, 'duplicated circle centre x');
      close(duplicated.center.y, 0, 1e-12, 'duplicated circle centre y');

      await clickEdit('groupBtn');
      const outer = await page.evaluate((inner) => {
        const o = HyperFig.state.objects.find(
          (g) => g.type === 'group' && g.parents.includes(inner)
        );
        return { id: o.id, parents: o.parents };
      }, duplicated.copy);
      assert(
        outer.parents.length === 1 && outer.parents[0] === duplicated.copy,
        'nesting references the existing group once: ' + JSON.stringify(outer)
      );
      await page.keyboard.press('Control+Shift+g');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          ([outer, inner]) => !objectById(outer) && !!objectById(inner),
          [outer.id, duplicated.copy]
        ),
        'Ctrl+Shift+G removes only the outer group'
      );

      await page.click('#tab-objects');
      const eye = `#objectList details[data-group-id="${duplicated.copy}"] > summary > button`;
      await page.click(eye);
      assert(
        await page.evaluate(
          (id) => [...groupDescendants(id)].every((x) => !objectById(x).visible),
          duplicated.copy
        ),
        'group eye hides the group and all members'
      );
      await page.click(eye);
      assert(
        await page.evaluate(
          (id) => [...groupDescendants(id)].every((x) => objectById(x).visible),
          duplicated.copy
        ),
        'second group eye restores the group and all members'
      );
      const beforeCut = await page.evaluate((id) => {
        HyperFig.selected = new Set(selectionUnits([id]));
        return snapshot();
      }, duplicated.copy);
      await clickEdit('cutBtn');
      assert(
        await page.evaluate((id) => !objectById(id), duplicated.copy),
        'Cut removes the selected group'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        (await page.evaluate(() => snapshot())) === beforeCut,
        'one Undo restores Cut exactly'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 69 clipboard round-trips nested structure, external geometry and exact parameters into a fresh scene', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const source = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.parameters = [
          {
            name: 'r',
            value: H.Num(0.4),
            min: 0,
            max: 1,
            step: 0.01,
            unit: 'length',
            mode: 'bounce',
            speed: 1,
          },
        ];
        const A = fr.constructPoint(H.C(0.12, -0.08)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.parseExpr('r') });
        fr.selected = new Set([B.id, circle.id]);
        const inner = makeSelectionGroup(),
          outer = makeSelectionGroup();
        fr.selected = new Set(selectionUnits([outer.id]));
        writeClipboard([outer.id]);
        const packet = readClipboard(),
          center = fr.resolve(circle.id).center,
          radius = fr.resolve(circle.id).radius;
        return { inner: inner.id, outer: outer.id, packet, center, radius };
      });
      assert(
        source.packet.objects.some((o) => o.id === source.inner) &&
          source.packet.objects.some((o) => o.id === source.outer),
        'clipboard includes both nested group records'
      );
      assert(
        source.packet.objects.some(
          (o) => o.staticPoint && Math.abs(o.staticPoint.x - 0.12) < 1e-12
        ),
        'unselected defining point is materialized at its exact current position'
      );
      const empty = await page.evaluate(() => {
        const scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        scene.parameters = [];
        scene.dirty = false;
        return scene;
      });
      await page.evaluate((scene) => HyperFigApp.loadScene(JSON.stringify(scene)), empty);
      await page.keyboard.press('Control+v');
      await waitForInteraction(page);
      const pasted = await page.evaluate(() => {
        const all = HyperFig.state.objects,
          groups = all.filter((o) => o.type === 'group'),
          outer = groups.find((g) => !groupAncestry(g.id).length),
          inner = groups.find((g) => g.id !== outer.id),
          circle = all.find((o) => o.type === 'circle'),
          r = resolve(circle.id);
        return {
          groups: groups.length,
          outerParents: outer.parents,
          inner: inner.id,
          circleParents: circle.parents,
          objects: all.map((o) => ({ id: o.id, type: o.type, parents: o.parents })),
          parameters: HyperFig.state.parameters.map((p) => ({
            name: p.name,
            value: H.pretty(p.value),
          })),
          center: r.center,
          radius: r.radius,
          radiusExpr: H.pretty(circle.radius),
          selected: [...HyperFig.selected],
        };
      });
      assert(
        pasted.groups === 2 &&
          pasted.outerParents.length === 1 &&
          pasted.outerParents[0] === pasted.inner,
        'paste restores the nested hierarchy: ' + JSON.stringify(pasted.objects)
      );
      assert(
        pasted.objects.every((o) =>
          o.parents.every((id) => pasted.objects.some((p) => p.id === id))
        ),
        'every pasted parent reference is remapped inside the packet'
      );
      assert(
        pasted.parameters.length === 1 &&
          pasted.parameters[0].name === 'r' &&
          pasted.radiusExpr === 'r',
        'exact parameter and symbolic radius survive'
      );
      close(pasted.center.x, source.center.x, 1e-12, 'pasted centre x');
      close(pasted.center.y, source.center.y, 1e-12, 'pasted centre y');
      close(pasted.radius, source.radius, 1e-12, 'pasted radius');
      assert(
        pasted.selected.length === 2 &&
          pasted.selected.every((id) => pasted.objects.find((o) => o.id === id)?.type !== 'group'),
        'fresh-scene paste selects the two grouped objects, not their external materialized centre'
      );
      await page.keyboard.press('Control+d');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.filter((o) => o.type === 'group').length === 4
        ),
        'Ctrl+D duplicates both levels of the nested group'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 69 pasted text pins to a materialized local target, not the old scene', async () => {
    const { browser, page, errors } = await launch();
    try {
      const source = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(0.2, 0.1)),
          text = fr.newObject('text', {
            x: H.Num(0.4),
            y: H.Num(0.2),
            text: 'Pinned',
            math: false,
            pin: { kind: 'point', target: A.id, offset: { x: 0.03, y: -0.02 } },
          });
        fr.selected = new Set([text.id]);
        writeClipboard([text.id]);
        return { point: fr.resolve(text.id).point, target: A.id };
      });
      const empty = await page.evaluate(() => {
        const scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        scene.parameters = [];
        scene.dirty = false;
        return scene;
      });
      await page.evaluate((scene) => HyperFigApp.loadScene(JSON.stringify(scene)), empty);
      const pasted = await page.evaluate(() => {
        const result = pasteStoredClipboard(),
          text = HyperFig.state.objects.find((o) => o.type === 'text'),
          target = objectById(text.pin.target);
        return {
          overlapping: result.overlapping,
          count: HyperFig.state.objects.length,
          target: target.id,
          targetType: target.type,
          staticPoint: target.staticPoint,
          point: resolve(text.id).point,
          missing: resolve(text.id).missing,
          pin: text.pin,
        };
      });
      assert(
        pasted.count === 2 && pasted.targetType === 'point' && pasted.staticPoint,
        'pin target is a new materialized point: ' + JSON.stringify(pasted)
      );
      assert(
        !pasted.missing && !pasted.overlapping,
        'fresh-scene paste resolves and does not report an overlap'
      );
      close(pasted.point.x, source.point.x, 1e-12, 'pasted pinned text x');
      close(pasted.point.y, source.point.y, 1e-12, 'pasted pinned text y');
      assert(
        Math.abs(pasted.staticPoint.x - 0.2) < 1e-12 &&
          Math.abs(pasted.staticPoint.y - 0.1) < 1e-12,
        'pin geometry is materialized exactly'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 70 ray and midpoint tools construct linked geometry, infinite length and ideal validation', async () => {
    const { browser, page, errors } = await launch();
    const clickRaw = async (z) => {
      const q = await page.evaluate((z) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(H.C(...z));
        return { x: p.x + r.left, y: p.y + r.top };
      }, z);
      await page.mouse.click(q.x, q.y);
      await round104SettleView(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await round104SettleView(page);
      await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.model = 'disk';
        HyperFig.state.view.motion = null;
        HyperFig.render();
      });
      await page.click('[data-tool="ray"]');
      await round104SettleView(page);
      await clickRaw([-0.2, 0]);
      await clickRaw([0.4, 0]);
      const made = await page.evaluate(() => {
        const ray = HyperFig.state.objects.find((o) => o.type === 'ray'),
          r = resolve(ray.id);
        return {
          ray: ray.id,
          parents: ray.parents,
          from: r.from,
          to: r.to,
          points: r.points,
          objects: HyperFig.state.objects.map((o) => ({ id: o.id, type: o.type, label: o.label })),
          icons: [
            ...document.querySelectorAll(
              '#tools [data-tool="ray"] > svg.icon, #tools [data-tool="midpoint"] > svg.icon'
            ),
          ].map((x) => x.innerHTML),
        };
      });
      assert(
        made.objects.length === 3 && made.objects.map((o) => o.label).join(',') === 'A,B,',
        'ray blank clicks create A and B before the linked ray'
      );
      assert(
        Math.abs(made.from.x + 0.2) < 1e-6 &&
          Math.abs(made.to.x - 1) < 1e-10 &&
          made.points.length > 10,
        'ray runs from A through B to the ideal boundary'
      );
      assert(
        made.icons.every((x) => x.includes('path') || x.includes('circle')),
        'provided Ray and Midpoint icons are rendered'
      );
      await page.click('[data-tool="midpoint"]');
      await clickRaw([-0.2, 0]);
      await clickRaw([0.4, 0]);
      const mid = await page.evaluate(
        (rayInfo) => {
          const o = HyperFig.state.objects.filter((x) => x.type === 'point').at(-1),
            r = resolve(o.id),
            seg = HyperFig.newObject('segment', { parents: rayInfo.parents }),
            side = HyperFig.newObject('point', { parents: [seg.id], mode: 'midpoint' }),
            measure = HyperFig.newObject('measure', { parents: [rayInfo.ray], mode: 'length' });
          return {
            id: o.id,
            label: o.label,
            p: r.point,
            parents: o.parents,
            side: resolve(side.id).point,
            infinite: measureData(measure).value === Infinity,
            text: annotationText(null, 'length', measureData(measure).value, 2).text,
            ray: rayInfo.ray,
          };
        },
        { ray: made.ray, parents: made.parents }
      );
      const expected = await page.evaluate(
        (ids) =>
          H.geodesicMidpoint(
            H.geodesicFromPoints(H.C(-0.2, 0), H.C(0.4, 0)),
            H.C(-0.2, 0),
            H.C(0.4, 0)
          ),
        made.parents
      );
      close(mid.p.x, expected.x, 1e-6, 'hyperbolic midpoint x');
      close(mid.p.y, expected.y, 1e-6, 'hyperbolic midpoint y');
      close(mid.side.x, expected.x, 1e-6, 'segment-parent midpoint');
      assert(
        mid.label === 'C' && mid.parents.length === 2,
        'Midpoint is a linked point with the next free letter'
      );
      assert(
        mid.infinite && mid.text === '∞',
        'ray length is displayed as infinity, not an error: ' + JSON.stringify(mid)
      );
      await page.evaluate(() => HyperFig.constructPoint(H.C(1, 0), true));
      const count = await page.evaluate(() => HyperFig.state.objects.length);
      await page.click('[data-tool="midpoint"]');
      await clickRaw([-0.2, 0]);
      await clickRaw([1, 0]);
      assert(
        (await page.evaluate(() => HyperFig.state.objects.length)) === count,
        'ideal midpoint attempt creates no object'
      );
      assert(
        /No hyperbolic midpoint/.test(await page.textContent('#toolInstruction')),
        'ideal midpoint explains why it cannot exist'
      );
      for (const model of ['disk', 'klein', 'halfplane', 'band']) {
        const end = await page.evaluate(
          ([ray, model]) => {
            HyperFig.state.view.model = model;
            renderCache.clear();
            HyperFig.render();
            const item = HyperFig.exportItems().find((x) => x.id === ray),
              actual = item.kind === 'path' ? item.points.at(-1) : item.b;
            return { actual, expected: modelPoint(resolve(ray).to) };
          },
          [made.ray, model]
        );
        assert(
          Number.isFinite(end.actual.x) && Number.isFinite(end.actual.y),
          'export endpoint remains finite in ' + model
        );
        if (model === 'klein')
          assert(
            end.actual.x < 1 && end.actual.x > 0.99,
            'Klein export approaches but does not emit the ideal point'
          );
        else if (model === 'halfplane')
          assert(
            end.actual.x > 0 && end.actual.y >= 0,
            'half-plane export stays in the upper half-plane'
          );
        else
          assert(
            Math.abs(end.actual.y) < 0.01,
            'disk/band ray approaches the horizontal ideal boundary'
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 70 recentring preserves hyperbolic relationships, supports gestures and exports every model', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.motion = null;
        const A = fr.constructPoint(H.C(0.3, 0.1)),
          B = fr.constructPoint(H.C(0.6, 0)),
          I = fr.constructPoint(H.C(1, 0), true);
        fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.newObject('circle', { parents: [A.id], radius: H.Num(0.4) });
        fr.newObject('horocycle', { parents: [I.id, A.id] });
        fr.render();
        return { A: A.id, B: B.id, I: I.id };
      });
      for (const model of ['disk', 'klein', 'halfplane', 'band']) {
        const centred = await page.evaluate(
          ([id, model]) => {
            HyperFigApp.loadScene(saveText());
            HyperFig.state.view.model = model;
            HyperFig.state.view.motion = null;
            centreOnIds([id], false);
            const exported = HyperFig.exportItems().find((x) => x.id === id && x.kind === 'point'),
              moved = sceneMotionPoint(resolve(id).point);
            return {
              moved,
              point: exported.point,
              expected: chartPoint(H.C()),
              history: history.length,
            };
          },
          [ids.A, model]
        );
        close(centred.moved.x, 0, 1e-10, model + ' centred raw x');
        close(centred.moved.y, 0, 1e-10, model + ' centred raw y');
        close(centred.point.x, centred.expected.x, 1e-10, model + ' exported centre x');
        close(centred.point.y, centred.expected.y, 1e-10, model + ' exported centre y');
      }
      await page.evaluate((id) => {
        HyperFig.state.view.model = 'disk';
        HyperFig.state.view.motion = null;
        HyperFig.selected = new Set([id]);
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        openCanvasContextMenu({
          clientX: r.left + p.x,
          clientY: r.top + p.y,
          preventDefault() {},
          stopPropagation() {},
        });
      }, ids.A);
      await page.click('[data-ctx="centre-here"]');
      await page.waitForFunction((id) => H.abs(sceneMotionPoint(resolve(id).point)) < 1e-9, ids.A, {
        timeout: 5000,
      });
      assert(
        await page.evaluate(() => state.view.motion && !state.view.motion.reflection),
        'Centre here completes without a reflection'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          () => !state.view.motion || ISO.same(state.view.motion, ISO.identity())
        ),
        'one Undo restores the view before animated recentring'
      );
      const count = await page.evaluate(() => HyperFig.state.objects.length);
      const start = await page.evaluate(() => {
        HyperFig.state.view.motion = null;
        setTool('point');
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          z = H.C(-0.55, -0.35),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top, z, objects: HyperFig.state.objects.length };
      });
      assert(start.objects === count);
      await page.keyboard.down('Alt');
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 80, start.y - 40, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      await round104WaitForRender(page);
      const dragError = await page.evaluate(
        ({ x, y, z }) => {
          const r = document.getElementById('canvas').getBoundingClientRect(),
            q = ISO.apply(
              ISO.inverse(sceneMotion()),
              rawFromScreen({ x: x - r.left, y: y - r.top })
            );
          return {
            error: H.abs(H.sub(q, z)),
            objects: HyperFig.state.objects.length,
            reflection: sceneMotion().reflection,
          };
        },
        { x: start.x + 80, y: start.y - 40, z: start.z }
      );
      // Validate the on-screen promise, not round-off from repeated matrix
      // inversion through a nonlinear chart (about 0.00004 px in this example).
      assert(
        dragError.error <= 0.001 / (await page.evaluate(() => state.view.scale)),
        'Alt+drag preserves the cursor position to one thousandth of a screen pixel: ' +
          JSON.stringify(dragError)
      );
      assert(
        dragError.objects === count && !dragError.reflection,
        'Alt+drag translates without constructing or reflecting'
      );
      const turn = await page.evaluate(() => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.render();
        const a = H.C(-0.55, -0.35),
          b = H.rot(a, Math.PI / 2),
          r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(a),
          q = toScreen(b);
        return { a, b, ax: p.x + r.left, ay: p.y + r.top, bx: q.x + r.left, by: q.y + r.top };
      });
      await page.keyboard.down('Alt');
      await page.keyboard.down('Shift');
      await page.mouse.move(turn.ax, turn.ay);
      await page.mouse.down();
      await page.mouse.move(turn.bx, turn.by, { steps: 8 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await page.keyboard.up('Alt');
      await round104WaitForRender(page);
      const screenEpsilon = await page.evaluate(() => 0.001 / state.view.scale),
        rotated = await page.evaluate(() => sceneMotionPoint(H.C(1, 0)));
      close(rotated.x, 0, screenEpsilon, 'Alt+Shift+drag rotation x');
      close(rotated.y, 1, screenEpsilon, 'Alt+Shift+drag rotation y');
      const restored = await page.evaluate(() => {
        const scene = saveText();
        HyperFigApp.loadScene(scene);
        return sceneMotionPoint(H.C(1, 0));
      });
      close(restored.x, 0, screenEpsilon, 'motion JSON rotation x');
      close(restored.y, 1, screenEpsilon, 'motion JSON rotation y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 70 arrows, ticks and angle marks reach Selection, named styles, SVG, PNG and compiled TikZ', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const source = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.motion = null;
        window.confirm = () => true;
        const plain = HyperFig.exportTikZ(),
          A = HyperFig.constructPoint(H.C(-0.35, -0.1)),
          B = HyperFig.constructPoint(H.C(0.35, -0.1)),
          C = HyperFig.constructPoint(H.C(0.05, 0.4));
        HyperFig.newObject('segment', {
          parents: [A.id, B.id],
          override: { arrows: 'both', ticks: 2 },
        });
        HyperFig.newObject('ray', { parents: [A.id, C.id], override: { arrows: 'middle2' } });
        const polygon = HyperFig.newObject('polygon', {
          parents: [A.id, B.id, C.id],
          override: { arrows: 'end', ticks: 3 },
        });
        HyperFig.newObject('circle', {
          parents: [A.id],
          radius: H.Num(0.4),
          override: { arrows: 'middle' },
        });
        const angle = HyperFig.newObject('measure', {
          parents: [A.id, B.id, C.id],
          mode: 'angle',
          show: true,
          override: { marks: 'arc3' },
        });
        polygon.override = { arrows: 'end' };
        const arrowOnly = HyperFig.exportTikZ();
        polygon.override = { arrows: 'end', ticks: 3 };
        HyperFig.selected = new Set([angle.id]);
        HyperFig.render();
        const tex = HyperFig.exportTikZ(),
          width = tikzExportSources(HyperFig.exportItems(), 'disk', HyperFig.state.styles, {
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: false,
            margin: '2mm',
          }).tex,
          svg = HyperFig.exportSVG();
        return {
          plain,
          tex,
          width,
          svg,
          arrowOnly,
          angle: angle.id,
          arrowCount: document.querySelectorAll('[data-decoration="arrow"]').length,
          tickCount: document.querySelectorAll('[data-decoration="tick"]').length,
          angleCount: document.querySelectorAll('.annotation.accent').length,
          styleMenu: CONTEXT_ITEMS.find((x) => x.id === 'style')
            .submenu()
            .map((x) => x.label),
        };
      });
      const arrowPicture = source.arrowOnly.split('\\begin{tikzpicture}')[1];
      assert(
        !source.plain.includes('decorations.markings') &&
          source.tex.includes('decorations.markings'),
        'decorations library is conditional'
      );
      assert(
        source.arrowCount === 8 && source.tickCount === 11,
        'canvas arrow/tick counts include every polygon side'
      );
      assert(
        source.angleCount === 3 && (source.tex.match(/angle arc3/g) || []).length === 3,
        'three angle arcs reach canvas and TikZ'
      );
      assert(
        (arrowPicture.match(/\\draw\[hypPolygonStyle/g) || []).length === 3,
        'arrow-only polygons decorate every side in TikZ'
      );
      assert(
        (source.svg.match(/data-decoration=/g) || []).length === 19,
        'SVG carries all curve decorations'
      );
      assert(
        ['arc3', 'tick2'].every((x) => source.styleMenu.includes(x)),
        'right-click Style keeps every relevant angle-mark option'
      );
      await page.selectOption('#ovAngleMarks', 'tick2');
      assert(
        await page.evaluate(
          (id) =>
            angleDecorationPaths(measureData(objectById(id)), objectById(id).override.marks)
              .length === 2,
          source.angle
        ),
        'Selection emits two angle ticks'
      );
      const named = await page.evaluate(() => {
        const A = HyperFig.constructPoint(H.C(-0.2, -0.5)),
          B = HyperFig.constructPoint(H.C(0.2, -0.5)),
          g = HyperFig.newObject('geodesic', { parents: [A.id, B.id] });
        HyperFig.state.styles.styles.main.arrows = 'end';
        HyperFig.state.styles.styles.main.ticks = 1;
        renderCache.clear();
        HyperFig.render();
        const svg = HyperFig.exportSVG(),
          saved = saveText();
        HyperFigApp.loadScene(saved);
        return {
          svg,
          arrows: HyperFig.state.styles.styles.main.arrows,
          ticks: HyperFig.state.styles.styles.main.ticks,
        };
      });
      assert(
        named.arrows === 'end' &&
          named.ticks === 1 &&
          (named.svg.match(/data-decoration=/g) || []).length >= 2,
        'named-style marks apply and survive JSON'
      );
      const png = await page.evaluate(async () => {
        const r = await exportPNG(1, 'white');
        return { width: r.width, height: r.height, blob: r.blob.size };
      });
      assert(png.width > 0 && png.height > 0 && png.blob > 1000, 'PNG renders the decorated SVG');
      for (const [name, tex] of [
        ['natural', source.tex],
        ['width', source.width],
      ]) {
        const result = compileTikZ('round70-marks-' + name, tex, true);
        assert(result.w > 0 && result.h > 0, name + ' decorated TikZ compiles');
        assert(
          spawnSync(
            'pdftotext',
            [path.join(root, '.scratch', 'round70-marks-' + name + '.pdf'), '-'],
            { encoding: 'utf8' }
          ).status === 0,
          name + ' PDF is readable'
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 71 tiling placement reports numeric layers without expression-object text', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        HyperFig.render();
      });
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTessellationMode');
      await page.fill('#tessP', '7');
      await page.fill('#tessQ', '3');
      await page.fill('#tessLayers', '2');
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'tessellation')
      );
      const result = await page.evaluate(() => ({
        message: document.getElementById('toolInstruction').textContent,
        layers: val(HyperFig.state.objects[0].layers),
        polygons: resolve(HyperFig.state.objects[0].id).tessellation.polygons.length,
      }));
      assert(
        !result.message.includes('[object'),
        'status has no [object Object]: ' + result.message
      );
      assert(
        result.message === '8 polygons in 2 vertex-corona layers.' &&
          result.layers === 2 &&
          result.polygons === 8,
        'exact tiling placement status: ' + result.message
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 71 text editor hint and aria-label use an explicit maths example', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.click('[data-tool="text"]');
      await page.click('#canvas', { position: { x: 380, y: 290 } });
      const result = await page.evaluate(() => ({
        aria: document.getElementById('textEditorInput').getAttribute('aria-label'),
        hint: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        result.aria.includes('$x^2$ for maths') && result.hint.includes('$x^2$ for maths'),
        JSON.stringify(result)
      );
      assert(
        !result.aria.includes('$$ for maths') && !result.hint.includes('$$ for maths'),
        'ellipsis removal did not leave an empty math delimiter'
      );
      const sourceCleanliness = await page.evaluate(() => ({
        source: document.documentElement.outerHTML.includes('$$ for maths'),
        comma: document.documentElement.outerHTML.includes(', ,'),
      }));
      assert(
        !sourceCleanliness.source && !sourceCleanliness.comma,
        'no malformed text or stripped sequence remains'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 71 clicking one group member selects and duplicates the outermost group', async () => {
    const { browser, page, errors } = await launch();
    const clickMember = async (id, modifiers = []) => {
      const q = await page.evaluate((id) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          v = resolve(id),
          p = toScreen(v.points[Math.floor(v.points.length / 2)]);
        return { x: p.x + r.left, y: p.y + r.top };
      }, id);
      for (const key of modifiers) await page.keyboard.down(key);
      await page.mouse.click(q.x, q.y);
      for (const key of modifiers.reverse()) await page.keyboard.up(key);
      await waitForInteraction(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        const A = fr.constructPoint(H.C(-0.3, -0.15)),
          B = fr.constructPoint(H.C(0.3, -0.15)),
          C = fr.constructPoint(H.C(0.05, 0.3)),
          seg = fr.newObject('segment', { parents: [A.id, B.id] });
        fr.newObject('circle', { parents: [C.id], radius: H.Num(0.35) });
        fr.render();
        return { seg: seg.id };
      });
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+g');
      await page.keyboard.press('Escape');
      const grouped = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return { id: g.id, members: selectionUnits([g.id]) };
      });
      assert(grouped.members.length >= 4, 'fixture has a real multi-object group');
      await clickMember(ids.seg);
      const selected = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        selected.length === grouped.members.length &&
          grouped.members.every((id) => selected.includes(id)),
        'ordinary member click selects every member of the outermost group: ' +
          JSON.stringify({ selected, grouped })
      );
      assert(
        /Alt\+click selects only that member/.test(await page.textContent('#toolInstruction')),
        'status explains member-only alternative'
      );
      await page.keyboard.press('Escape');
      await clickMember(ids.seg, ['Alt']);
      const bare = await page.evaluate(() => [...HyperFig.selected]);
      assert(
        bare.length === 1 && bare[0] === ids.seg,
        'Alt+click leaves only the clicked member selected'
      );
      assert(
        /Selected only this member/.test(await page.textContent('#toolInstruction')),
        'status confirms member-only selection'
      );
      await clickMember(ids.seg);
      await page.keyboard.press('Control+d');
      await waitForInteraction(page);
      const duplicated = await page.evaluate((original) => {
        const copy = HyperFig.state.objects.find((o) => o.type === 'group' && o.id !== original),
          members = [...groupDescendants(copy.id)].filter((id) => id !== copy.id);
        return {
          original,
          copy: copy.id,
          members,
          parents: objectById(copy.id).parents,
          groups: HyperFig.state.objects.filter((o) => o.type === 'group').length,
          selected: [...HyperFig.selected],
        };
      }, grouped.id);
      assert(
        duplicated.groups === 2 && duplicated.members.length === grouped.members.length,
        'Ctrl+D duplicates the whole selected group: ' + JSON.stringify(duplicated)
      );
      assert(
        duplicated.parents.every((id) => duplicated.members.includes(id)) &&
          !duplicated.members.some((id) => grouped.members.includes(id)),
        'duplicate has fresh group links and fresh member IDs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 71b Centre here moves the rendered point while the model boundary stays fixed', async () => {
    const { browser, page, errors } = await launch();
    const centreClick = async () => {
      await page.click('[data-ctx="centre-here"]');
      await page.waitForFunction(
        () => document.getElementById('message').textContent === 'Centred on selection.'
      );
      await waitForInteraction(page);
    };
    const gesture = async (start, end, shift = false) => {
      await page.keyboard.down('Alt');
      if (shift) await page.keyboard.down('Shift');
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
      if (shift) await page.keyboard.up('Shift');
      await page.keyboard.up('Alt');
      await round104SettleView(page);
    };
    try {
      await page.setViewportSize({ width: 1000, height: 700 });
      const ids = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.motion = null;
        const A = fr.constructPoint(H.C(-0.04, 0.02)),
          B = fr.constructPoint(H.C(0.116, 0.141));
        fr.newObject('ray', { parents: [A.id, B.id] });
        fr.render();
        return { A: A.id, B: B.id };
      });
      const canvasCentre = await page.evaluate(() => {
        const e = document.querySelector('[data-boundary]');
        return { x: Number(e.getAttribute('cx')), y: Number(e.getAttribute('cy')) };
      });
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(resolve(id).point);
        openCanvasContextMenu({
          clientX: r.left + p.x,
          clientY: r.top + p.y,
          preventDefault() {},
          stopPropagation() {},
        });
      }, ids.B);
      await centreClick();
      const centred = await page.evaluate((id) => {
        const p = document.querySelector('.point[data-id="' + id + '"]'),
          b = document.querySelector('[data-boundary]'),
          r = document.getElementById('canvas').getBoundingClientRect(),
          hit = objectAtScreenPoint({
            x: Number(p.getAttribute('cx')),
            y: Number(p.getAttribute('cy')),
          }),
          exportPoint = HyperFig.exportItems().find((x) => x.id === id && x.kind === 'point');
        return {
          x: Number(p.getAttribute('cx')),
          y: Number(p.getAttribute('cy')),
          bx: Number(b.getAttribute('cx')),
          by: Number(b.getAttribute('cy')),
          hit,
          exportPoint,
          undo: history.length,
        };
      }, ids.B);
      close(centred.x, centred.bx, 1e-10, 'centre here point x');
      close(centred.y, centred.by, 1e-10, 'centre here point y');
      close(centred.bx, canvasCentre.x, 1e-10, 'boundary x unchanged');
      close(centred.by, canvasCentre.y, 1e-10, 'boundary y unchanged');
      assert(centred.hit === ids.B, 'hit-testing finds B at its rendered centre');
      close(centred.exportPoint.point.x, 0, 1e-10, 'export centre x');
      close(centred.exportPoint.point.y, 0, 1e-10, 'export centre y');
      assert(centred.undo > 0, 'Centre here is undoable');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          () => !state.view.motion || ISO.same(state.view.motion, ISO.identity())
        ),
        'Centre here uses one undo step'
      );

      await page.evaluate((id) => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.selected = new Set([id]);
        HyperFig.render();
      }, ids.B);
      await page.click('#centreSelectionBtn');
      await page.waitForFunction((id) => {
        const z = sceneMotionPoint(HyperFig.resolve(id).point);
        return Math.hypot(z.x, z.y) < 1e-12;
      }, ids.B);
      await waitForInteraction(page);
      assert(
        await page.evaluate((id) => {
          const p = document.querySelector('.point[data-id="' + id + '"]'),
            b = document.querySelector('[data-boundary]');
          return (
            p.getAttribute('cx') === b.getAttribute('cx') &&
            p.getAttribute('cy') === b.getAttribute('cy')
          );
        }, ids.B),
        'Centre on selection moves the rendered point to the same boundary centre'
      );

      const start = await page.evaluate(() => {
        state.view.motion = null;
        setTool('point');
        renderCache.clear();
        HyperFig.render();
        const r = document.getElementById('canvas').getBoundingClientRect(),
          z = H.C(-0.55, -0.35),
          p = toScreen(z);
        return { x: p.x + r.left, y: p.y + r.top };
      });
      await gesture(start, { x: start.x + 80, y: start.y - 40 });
      const dragged = await page.evaluate((id) => {
        const p = document.querySelector('.point[data-id="' + id + '"]'),
          b = document.querySelector('[data-boundary]'),
          expected = toScreen(resolve(id).point);
        return {
          x: Number(p.getAttribute('cx')),
          y: Number(p.getAttribute('cy')),
          bx: Number(b.getAttribute('cx')),
          by: Number(b.getAttribute('cy')),
          expected,
        };
      }, ids.B);
      const frameCentre = await page.evaluate(() => boundaryOriginScreen());
      close(dragged.bx, frameCentre.x, 1e-10, 'Alt+drag boundary x in the current frame');
      close(dragged.by, frameCentre.y, 1e-10, 'Alt+drag boundary y in the current frame');
      close(dragged.x, dragged.expected.x, 1e-8, 'Alt+drag rendered x');
      close(dragged.y, dragged.expected.y, 1e-8, 'Alt+drag rendered y');

      const turn = await page.evaluate(() => {
        state.view.motion = null;
        renderCache.clear();
        HyperFig.render();
        const a = H.C(-0.55, -0.35),
          b = H.rot(a, Math.PI / 2),
          r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(a),
          q = toScreen(b);
        return { ax: p.x + r.left, ay: p.y + r.top, bx: q.x + r.left, by: q.y + r.top };
      });
      await gesture({ x: turn.ax, y: turn.ay }, { x: turn.bx, y: turn.by }, true);
      const rotated = await page.evaluate(() => ({
        point: sceneMotionPoint(H.C(1, 0)),
        boundary: (() => {
          const e = document.querySelector('[data-boundary]');
          return { x: Number(e.getAttribute('cx')), y: Number(e.getAttribute('cy')) };
        })(),
      }));
      close(rotated.point.x, 0, 1e-6, 'Alt+Shift+drag rotation x');
      close(rotated.point.y, 1, 1e-6, 'Alt+Shift+drag rotation y');
      const rotationFrameCentre = await page.evaluate(() => boundaryOriginScreen());
      close(rotated.boundary.x, rotationFrameCentre.x, 1e-10, 'rotation boundary x');
      close(rotated.boundary.y, rotationFrameCentre.y, 1e-10, 'rotation boundary y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 72 presets keep Tool options, render every tile and export inverse-aware side labels', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const [preset, expected, total, sides] of [
        ['bolza', [1, 8], 9, 8],
        ['g2', [1, 8], 9, 8],
        ['g3', [1, 12], 13, 12],
        ['klein', [1, 14], 15, 14],
      ]) {
        await page.evaluate(() => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.state.view.scale = 300;
          HyperFig.selected = new Set();
          setToolOptionsOpen(true);
          HyperFig.render();
        });
        await page.evaluate((preset) => {
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset,
            kind: 'surface',
            layers: 2,
            sideLabels: 'letters',
            sideNumbers: HyperDomain.preset(preset)?.sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, preset);
        await page.waitForFunction(() =>
          HyperFig.state.objects.some((o) => o.type === 'fundamental')
        );
        await page.waitForTimeout(160);
        const out = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
            r = resolve(o.id),
            labels = domainSideLabelData(o, r),
            items = HyperFig.exportItems();
          return {
            preset: o.preset,
            kind: r.kind,
            counts: r.levels.map((x) => x.length),
            polygons: r.polygons.length,
            paths: items.filter((it) => it.id === o.id && it.kind === 'path').length,
            labels: labels.map((x) => x.text),
            overlay: document.querySelectorAll('.tex-object-label').length,
            labelTex: items
              .filter((it) => it.kind === 'label' && it.id.startsWith(o.id + '-side-label-'))
              .map((it) => ({ text: it.text, style: it.styleName })),
            validation: r.validation.text,
            options: {
              preset: document.getElementById('domainPreset').value,
              layers: String(HyperFig.state.objects.find((x) => x.type === 'fundamental').layers),
              kind: document.getElementById('domainKind').value,
            },
          };
        });
        assert(
          out.preset === preset && out.kind === 'domain',
          preset + ' created the selected domain'
        );
        assert(
          JSON.stringify(out.counts) === JSON.stringify(expected),
          preset + ' layers: ' + JSON.stringify(out)
        );
        assert(
          out.polygons === total && out.paths === total,
          preset + ' must render and export every tile: ' + JSON.stringify(out)
        );
        assert(
          out.labels.length === sides &&
            out.labels.filter((x) => x.includes('⁻¹')).length === sides / 2 &&
            out.overlay === sides,
          preset + ' side labels and inverses'
        );
        assert(
          out.labelTex.length === sides && out.labelTex.every((x) => x.style === 'label'),
          preset + ' TikZ labels are frame-free'
        );
        assert(
          out.options.preset === preset &&
            out.options.layers === '2' &&
            out.options.kind === 'surface',
          'an option change reset later options: ' + JSON.stringify(out.options)
        );
        assert(out.validation.includes('genus'), out.validation);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 72 real polygon clicks append live custom side pairs and refuse duplicates', async () => {
    const { browser, page, errors } = await launch();
    const clickModel = async (z) => {
      const q = await page.evaluate((z) => {
        const box = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(z);
        return { x: box.left + p.x, y: box.top + p.y };
      }, z);
      await page.mouse.click(q.x, q.y);
      await round104SettleView(page);
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const pts = await page.evaluate(() => {
        renderCache.clear();
        history = [];
        future = [];
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        const d = HyperDomain.preset('bolza'),
          ids = d.points.map((z) => HyperFig.constructPoint(z, false, false).id);
        HyperFig.newObject('polygon', { parents: ids });
        HyperFig.render();
        // Pair clicks use a fixed view: adding layers changes the content-fit box.
        autoFit = false;
        return d.points;
      });
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'custom');
      await page.click('[data-tab="group"]');
      const midpoint = async (i) =>
        page.evaluate(
          ([i, pts]) => {
            const a = H.C(pts[i].x, pts[i].y),
              b = H.C(pts[(i + 1) % pts.length].x, pts[(i + 1) % pts.length].y);
            return H.geodesicMidpoint(H.geodesicFromPoints(a, b), a, b);
          },
          [i, pts]
        );
      for (const i of [0, 4, 2, 6]) await clickModel(await midpoint(i));
      await page.click('[data-tab="group"]');
      const customLayers = page
        .locator('#groupDomainWorkspace label')
        .filter({ hasText: 'Layers (vertex coronas)' })
        .locator('input');
      await customLayers.fill('2');
      await customLayers.press('Tab');
      const made = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
          r = resolve(o.id);
        return {
          pairs: o.sidePairs.map((p) => [p.source, p.target]),
          counts: r.levels.map((x) => x.length),
          polygons: r.polygons.length,
        };
      });
      assert(
        JSON.stringify(made.pairs) ===
          JSON.stringify([
            [0, 4],
            [2, 6],
          ]) &&
          made.counts[1] === 4 &&
          made.polygons === 5,
        'appending pairs through actual side clicks: ' + JSON.stringify(made)
      );
      for (const i of [0, 4]) await clickModel(await midpoint(i));
      await waitForInteraction(page);
      const duplicate = await page.evaluate(() => ({
        pairs: HyperFig.state.objects.find((x) => x.type === 'fundamental').sidePairs.length,
        message: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        duplicate.pairs === 2 && /orientation-(reversing|preserving)/.test(duplicate.message),
        'clicking a paired arrow flips it or rejects reuse without adding a pair: ' +
          JSON.stringify(duplicate)
      );
      const live = await page.evaluate(() => {
        const domain = HyperFig.state.objects.find((x) => x.type === 'fundamental');
        for (const id of domain.parents) {
          /* the polygon itself is the only parent */
        }
        const poly = objectById(domain.parents[0]);
        for (const id of poly.parents) {
          const o = objectById(id),
            z = H.rot(resolve(id).point, 0.17);
          o.x = numberExpr(z.x);
          o.y = numberExpr(z.y);
        }
        renderCache.clear();
        const r = resolve(domain.id),
          expected = HyperDomain.pairingIsometric(resolve(poly.id).points, 0, 4, true);
        return ISO.same(r.pairs[0].map, expected.map);
      });
      assert(live, 'custom maps are recomputed after the source polygon changes');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 72 saved-isometry generators include inverses and legacy fundamental scenes stay reflection groups', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const iso = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        const centre = HyperFig.constructPoint(H.C()),
          iso = HyperFig.newObject('isometry', {
            mode: 'rotate',
            parents: [centre.id],
            angle: H.Num(0.4),
          });
        syncDomainOptions();
        HyperFig.render();
        return iso.id;
      });
      await page.evaluate((iso) => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'g2',
          kind: 'saved',
          layers: 2,
          generators: [iso],
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      }, iso);
      const saved = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
          r = resolve(o.id);
        return {
          kind: r.kind,
          counts: r.levels.map((x) => x.length),
          generators: r.generators.length,
          text: r.validation.text,
        };
      });
      assert(
        saved.kind === 'domain' &&
          JSON.stringify(saved.counts) === '[1,2]' &&
          saved.generators === 2 &&
          /with inverses/.test(saved.text),
        'saved map expands in both directions: ' + JSON.stringify(saved)
      );
      const legacy = await page.evaluate(() => {
        let scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        HyperFigApp.loadScene(JSON.stringify(scene));
        const pts = [
            [-0.4, -0.2],
            [0.5, -0.2],
            [0.3, 0.4],
            [-0.2, 0.3],
          ].map((z) => H.C(...z)),
          ids = pts.map((z) => HyperFig.constructPoint(z, false, true).id),
          poly = HyperFig.newObject('polygon', { parents: ids });
        scene = HyperFigApp.getScene();
        scene.objects.push({
          id: 'old-domain',
          type: 'fundamental',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'construction',
          parents: [poly.id],
          depth: 1,
        });
        HyperFigApp.loadScene(JSON.stringify(scene));
        const r = resolve('old-domain');
        return {
          kind: r.kind,
          count: r.tessellation?.polygons.length,
          error: r.error,
          tool: TOOLS.find((x) => x[0] === 'fundamental')[1],
          id: TOOLS.find((x) => x[0] === 'fundamental')[0],
        };
      });
      assert(
        legacy.kind === 'tessellation' && legacy.count === 5 && !legacy.error,
        'old depth-based reflection scene: ' + JSON.stringify(legacy)
      );
      assert(
        legacy.id === 'fundamental' && legacy.tool === 'Group action',
        'ID retained and display renamed'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 72 inspector propagation, small-tile suppression and all arrow labels compile', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        setToolOptionsOpen(true);
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'bolza',
          kind: 'surface',
          layers: 2,
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        setTool('fundamental');
        HyperFig.render();
      });
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'g3';
        o.sideNumbers = HyperDomain.preset('g3').sideNumbers;
        syncDomainOptions(o);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.updateInspector();
      });
      let out = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return { kind: r.kind, counts: r.levels.map((x) => x.length) };
      });
      assert(
        out.kind === 'domain' && JSON.stringify(out.counts) === '[1,12]',
        'Tool options preset edit'
      );
      await page.locator('#domainAdvanced summary').click();
      await page.selectOption('#domainKind', 'reflection');
      await page.click('[data-tab="group"]');
      out = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return { kind: r.kind, count: r.tessellation.polygons.length };
      });
      assert(
        out.kind === 'tessellation' && out.count === 13,
        'reflections use the current preset polygon'
      );
      await page.selectOption('#domainKind', 'surface');
      await page.locator('#domainKind').evaluate((element) => element.blur());
      await round104SettleView(page);
      await page.locator('#domainPanelLabels').press('End');
      await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'none');
      await page.waitForFunction(() => document.querySelectorAll('.tex-object-label').length === 0);
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'klein';
        o.sideNumbers = HyperDomain.preset('klein').sideNumbers;
        syncDomainOptions(o);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.updateInspector();
      });
      await round104SettleView(page);
      await page.locator('#domainPanelLabels').press('Home');
      await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'numbers');
      await page.waitForFunction(
        () => document.querySelectorAll('.tex-object-label').length === 14
      );
      const layer = page
        .locator('#groupDomainWorkspace label')
        .filter({ hasText: 'Layers (vertex coronas)' })
        .locator('input');
      await layer.fill('3');
      await layer.press('Tab');
      await page.waitForFunction(() => resolve(HyperFig.state.objects[0].id).levels.length === 3);
      out = await page.evaluate(() =>
        resolve(HyperFig.state.objects[0].id).levels.map((x) => x.length)
      );
      assert(JSON.stringify(out) === '[1,14,182]', 'Group-tab layer edit: ' + JSON.stringify(out));
      const layers = await page.evaluate(() => {
        const d = HyperDomain.preset('g3'),
          scale = HyperFig.state.view.scale,
          normal = HyperDomain.genericLayers(
            d.points,
            [...HyperDomain.augmentPairs(d.points, d.pairs).values()],
            3
          ).map((x) => x.length);
        HyperFig.state.view.scale = 1e-8;
        const tiny = HyperDomain.genericLayers(
          d.points,
          [...HyperDomain.augmentPairs(d.points, d.pairs).values()],
          3
        ).map((x) => x.length);
        HyperFig.state.view.scale = scale;
        return { normal, tiny };
      });
      assert(
        JSON.stringify(layers.normal) === '[1,12,132]' && JSON.stringify(layers.tiny) === '[1]',
        'screen-diameter suppression: ' + JSON.stringify(layers)
      );
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'bolza';
        o.sideLabels = 'arrows';
        objectNumber(o.layers);
        renderCache.clear();
        HyperFig.render();
      });
      for (const family of [1, 2, 3]) {
        const tex = await page.evaluate((family) => {
          const o = HyperFig.state.objects[0];
          o.arrowClass = family;
          renderCache.clear();
          HyperFig.render();
          return makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex;
        }, family);
        assert(!/\\hypLabel\[construction\]/.test(tex), 'domain side labels must not be framed');
        if (latexCheck.status === 0) compileTikZ('hyperfig-r72-arrows-' + family, tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 75 aligned domain filling stops at the first empty layer and exports exact clipped arcs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          p: '7',
          q: '3',
          labels: 14,
          layers: [1, 7, 21, 28],
          tiles: 57,
          manual: 8,
          numbers: [5, 3, 6, 4, 7, 5, 1, 6, 2, 7, 3, 1, 4, 2],
        },
        {
          preset: 'bolza',
          p: '8',
          q: '3',
          labels: 8,
          layers: [1, 8, 8],
          tiles: 17,
          manual: 9,
          numbers: [3, 4, 1, 2, 3, 4, 1, 2],
        },
      ]) {
        await page.evaluate(() => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.state.view.motion = null;
          HyperFig.selected = new Set();
          setToolOptionsOpen(true);
          window.confirm = () => true;
          HyperFig.render();
        });
        let actions = 0;
        const tool = async (id) => {
            actions++;
            if (id === 'tessellation') {
              await page.click('[data-tool="tiling"]');
              if (await page.evaluate(() => tilingMode !== 'tessellation'))
                await page.click('#tilingTessellationMode');
            } else await page.click(`[data-tool="${id}"]`);
          },
          select = async (id, value) => {
            actions++;
            await page.selectOption('#' + id, value);
          },
          fill = async (id, value) => {
            actions++;
            await page.fill('#' + id, value);
          },
          canvas = async () => {
            actions++;
            await page.click('#canvas', { position: { x: 450, y: 320 } });
            await page.waitForFunction(() =>
              HyperFig.state.objects.some(
                (o) => o.type === 'tessellation' && resolve(o.id)?.tessellation?.polygons?.length
              )
            );
          };
        await page.evaluate((cfg) => {
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset: cfg.preset,
            kind: 'surface',
            layers: 1,
            sideLabels: 'numbers',
            sideNumbers: HyperDomain.preset(cfg.preset).sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, cfg);
        await waitForInteraction(page);
        await tool('tessellation');
        await fill('tessP', cfg.p);
        await fill('tessQ', cfg.q);
        await fill('tessLayers', '2');
        await canvas();
        const domain = await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'fundamental').id
        );
        await page.click('[data-tab="group"]');
        await select('clipToDomain', domain);
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.tiles
        );
        assert(actions <= 15, cfg.preset + ' took ' + actions + ' actions');
        console.log(`   Round 75 ${cfg.preset} acceptance: ${actions} user actions`);
        assert(await page.isChecked('#fillDomain'), cfg.preset + ' Fill domain defaults on');
        assert(
          await page.isEnabled('#fillDomain'),
          cfg.preset + ' Fill domain is enabled with a clip'
        );
        await page.uncheck('#fillDomain');
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.manual
        );
        const manual = await page.evaluate(({ p, q }) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            actual = resolve(o.id).tessellation,
            expected = HyperGeometry.regularTiling(Number(p), Number(q), 2),
            turn = tilingRotation(o, resolve(o.clipId).domain),
            aligned = rotateTilingData(expected, turn);
          return {
            same: JSON.stringify(actual.polygons) === JSON.stringify(aligned.polygons),
            layers: actual.layers.map((x) => x.length),
            fill: actual.domainFill ?? null,
          };
        }, cfg);
        assert(
          manual.same &&
            !manual.fill &&
            JSON.stringify(manual.layers) === JSON.stringify([1, cfg.manual - 1]),
          cfg.preset +
            ' unchecked Fill domain preserves manual Layers exactly: ' +
            JSON.stringify(manual)
        );
        await page.check('#fillDomain');
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.tiles
        );
        const out = await page.evaluate(() => {
          HyperFig.render();
          const tiling = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            domain = HyperFig.state.objects.find((o) => o.type === 'fundamental'),
            r = resolve(tiling.id),
            dr = resolve(domain.id),
            items = HyperFig.exportItems(),
            tiles = items.filter((x) => x.id.startsWith(tiling.id + '-tile-')),
            paths = [
              ...document.querySelectorAll(`[data-id="${tiling.id}"][data-tile-kind="regular"]`),
            ].map((e) => e.getAttribute('d')),
            round = (z, n) => z.x.toFixed(n) + ',' + z.y.toFixed(n),
            next = HyperGeometry.regularTiling(
              objectNumber(tiling.p),
              objectNumber(tiling.q),
              r.tessellation.layers.length + 1
            ).layers.at(-1);
          return {
            tiling: tiling.id,
            clip: tiling.clipId,
            layers: r.tessellation.layers.map((x) => x.length),
            count: r.tessellation.polygons.length,
            nextEmpty: next.every((tile) => !geodesicPolygonsMeet(tile, dr.points)),
            group: document.querySelector(`g[data-id="${tiling.id}"]`)?.getAttribute('clip-path'),
            labels: document.querySelectorAll('.tex-object-label').length,
            sideLabels: domainSideLabelData(domain, dr)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            canvasTiles: paths.length,
            svgTileArcs: paths.filter((d) => / A[\d.]/.test(d)).length,
            exports: tiles.length,
            exact: tiles.every(
              (x) =>
                x.kind === 'tilePolygon' &&
                x.outline &&
                x.sides.every((s) => s.kind === 'tileArc' || s.kind === 'tileLine')
            ),
            sampled: tiles.filter(
              (x) => x.kind === 'path' || x.sides?.some((s) => s.kind === 'tileSamples')
            ).length,
            motion: (() => {
              state.view.motion = ISO.rotation(H.C(), 0.31);
              renderCache.clear();
              HyperFig.render();
              const d = document
                  .querySelector(`[data-id="${tiling.id}"][data-tile-kind="regular"]`)
                  .getAttribute('d'),
                m = /^M([\d.-]+) ([\d.-]+)/.exec(d),
                q = screenFromModel(chartPoint(sceneMotionPoint(r.tessellation.polygons[0][0]))),
                ok =
                  m && Math.abs(Number(m[1]) - q.x) < 0.011 && Math.abs(Number(m[2]) - q.y) < 0.011;
              state.view.motion = null;
              renderCache.clear();
              HyperFig.render();
              return !!ok;
            })(),
            joins2: tiles.every((item) =>
              item.sides.every(
                (s, i) => round(s.b, 2) === round(item.sides[(i + 1) % item.sides.length].a, 2)
              )
            ),
            joins6: tiles.every((item) =>
              item.sides.every(
                (s, i) => round(s.b, 6) === round(item.sides[(i + 1) % item.sides.length].a, 6)
              )
            ),
            shared: [2, 6].every((n) => {
              const vertices = new Map();
              for (const item of tiles)
                for (const s of item.sides)
                  for (const z of [s.a, s.b]) {
                    const key = round(z, 9),
                      values = vertices.get(key) || new Set();
                    values.add(round(z, n));
                    vertices.set(key, values);
                  }
              return [...vertices.values()].every((v) => v.size === 1);
            }),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
          };
        });
        assert(
          out.clip === domain &&
            out.group === 'url(#domainClip-' + out.tiling + ')' &&
            out.svg.includes('id="domainClip-' + out.tiling + '"'),
          cfg.preset + ' real SVG clip'
        );
        assert(
          out.labels === cfg.labels &&
            JSON.stringify(out.sideLabels) === JSON.stringify(cfg.numbers.map(String)),
          cfg.preset + ' paper side labels: ' + JSON.stringify(out.sideLabels)
        );
        assert(
          out.count === cfg.tiles &&
            out.canvasTiles === cfg.tiles &&
            out.exports === cfg.tiles &&
            JSON.stringify(out.layers) === JSON.stringify(cfg.layers) &&
            out.nextEmpty,
          cfg.preset + ' filled layers: ' + JSON.stringify(out)
        );
        assert(
          out.exact &&
            out.sampled === 0 &&
            out.motion &&
            out.svgTileArcs === cfg.tiles &&
            out.joins2 &&
            out.joins6 &&
            out.shared,
          cfg.preset + ' exact SVG tile paths and shared endpoints'
        );
        assert(
          (out.tex.match(/arc\[radius=/g) || []).length >= cfg.tiles &&
            out.tex.includes('\\clip plot coordinates'),
          cfg.preset + ' TikZ exact arcs and clip'
        );
        fs.writeFileSync(
          path.join(root, '.scratch', 'hyperfig-r75-' + cfg.preset + '.svg'),
          out.svg
        );
        await page.screenshot({
          path: path.join(root, '.scratch', 'hyperfig-r75-' + cfg.preset + '.png'),
        });
        if (latexCheck.status === 0) compileTikZ('hyperfig-r75-' + cfg.preset, out.tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 76 diameter intersections return the root on the finite side and Klein has a top side', () => {
    for (const p of ['klein', 'bolza']) {
      const d = DOMAIN.preset(p);
      assert(
        d.pairs.every((pair) => d.sideNumbers[pair.source] === d.sideNumbers[pair.target]),
        p + ' paper numbers mark the actual paired sides'
      );
      if (p === 'klein') {
        const mid = H.geodesicMidpoint(
          H.geodesicFromPoints(d.points[0], d.points[1]),
          d.points[0],
          d.points[1]
        );
        close(mid.x, 0, 1e-12, 'top side midpoint x');
        assert(mid.y > 0.7, 'top side is horizontal and at the top: ' + JSON.stringify(mid));
        assert(
          d.points.some((z) => Math.abs(z.y) < 1e-12 && z.x > 0),
          'Klein has a domain vertex at angle 0'
        );
      }
    }
    const d = DOMAIN.preset('bolza'),
      g = H.geodesicFromPoints(
        C(0.3826834323650896, -0.9238795325112868),
        C(-0.3826834323650896, 0.9238795325112868)
      );
    let found = 0;
    for (let i = 0; i < d.points.length; i++) {
      const a = d.points[i],
        b = d.points[(i + 1) % d.points.length],
        q = H.geodesicIntersection(g, H.geodesicFromPoints(a, b));
      if (q && H.dist(a, q) + H.dist(q, b) <= H.dist(a, b) + 1e-8) found++;
    }
    assert(found === 2, 'diameter meets opposite domain sides exactly twice: ' + found);
    const a = d.points[0],
      b = d.points[1],
      q = H.geodesicIntersection(g, H.geodesicFromPoints(a, b));
    assert(
      q && Math.abs(q.x + 0.246292857752354) < 1e-9 && Math.abs(q.y - 0.59460355750136) < 1e-9,
      'diameter root lies on side 0, not its reflected extension: ' + JSON.stringify(q)
    );
  });

  test('Round 76 paper curves close with exact piece and trace lengths and save every link', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          curves: [
            { word: 'g', target: 3.93594624883033, pieces: 1, sides: [[2, 2]] },
            {
              word: 'B f',
              target: 5.20801725234382,
              pieces: 2,
              sides: [
                [1, 3],
                [3, 1],
              ],
              rightPiece: 1,
            },
          ],
        },
        {
          preset: 'bolza',
          curves: [
            { word: 'd', target: 3.057141838962, pieces: 1, sides: [[2, 2]] },
            { word: 'd C b A', target: 4.89690489535615, pieces: 1, fallback: true },
            {
              word: 'a D',
              target: 5.82807077544181,
              pieces: 2,
              sides: [
                [2, 3],
                [3, 2],
              ],
            },
          ],
        },
      ]) {
        const out = await page.evaluate((cfg) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          renderCache.clear();
          fr.selected = new Set();
          window.confirm = () => true;
          const domain = fr.newObject('fundamental', {
              preset: cfg.preset,
              kind: 'surface',
              layers: 1,
              sideLabels: 'numbers',
            }),
            tiling = fr.newObject('tessellation', {
              p: cfg.preset === 'klein' ? 7 : 8,
              q: 3,
              layers: 2,
              clipId: domain.id,
              fillDomain: true,
            }),
            curves = [];
          for (const [i, item] of cfg.curves.entries()) {
            const a = axisFromWord(domain.id, item.word),
              src = fr.newObject('geodesic', { parents: [], staticGeo: a.geo, visible: false }),
              o = item.fallback
                ? createAxisObject(domain.id, item.word, { showLength: false })
                : createWrappedObject(src.id, domain.id, { showLength: false }),
              colours =
                cfg.preset === 'klein' ? ['#0000ff', '#ff0000'] : ['#0000ff', '#ff0000', '#008000'];
            o.style = 'main';
            o.override = { color: colours[i], width: 2 };
            renderCache.clear();
            const r = fr.resolve(o.id);
            curves.push({
              id: o.id,
              closed: r.closed,
              pieces: r.pieces.length,
              length: r.length,
              trace: r.traceLength,
              error: r.lengthError,
              fallback: !!r.axisFallback,
              diameter: r.pieces[0].geo.diameter,
              sides: r.pieces.map((p) => [
                resolve(domain.id).sideNumbers[p.entrySide],
                resolve(domain.id).sideNumbers[p.exitSide],
              ]),
              centres: r.pieces.map((p) => [(p.a.x + p.b.x) / 2, (p.a.y + p.b.y) / 2]),
              sourceHidden: !fr.state.objects.find((x) => x.id === src.id)?.visible,
            });
          }
          fr.selected = new Set();
          renderCache.clear();
          fr.render();
          const before = curves.map((x) => x.id);
          return {
            curves,
            invariance: tilingGroupCheck(tiling),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: fr.exportSVG(),
            roundtrip: (() => {
              const saved = saveText();
              loadScene(saved);
              return before.map((id) => {
                const r = resolve(id);
                return { pieces: r.pieces.length, length: r.length, trace: r.traceLength };
              });
            })(),
          };
        }, cfg);
        assert(
          out.invariance.valid && out.invariance.error < 1e-9,
          cfg.preset + ' invariant orientation'
        );
        assert(
          out.curves.every((x) => x.sourceHidden),
          cfg.preset + ' source axes remain hidden'
        );
        out.curves.forEach((x, i) => {
          const expected = cfg.curves[i];
          close(
            x.length,
            expected.target,
            1e-9,
            cfg.preset + ' ' + expected.word + ' piece length'
          );
          close(x.trace, expected.target, 1e-9, cfg.preset + ' ' + expected.word + ' trace length');
          close(x.error, 0, 1e-9, cfg.preset + ' ' + expected.word + ' agreement');
          assert(
            x.closed && x.pieces === expected.pieces && x.fallback === !!expected.fallback,
            `${cfg.preset} ${expected.word} pieces/fallback: ${JSON.stringify(x)}`
          );
          if (expected.sides)
            assert(
              JSON.stringify(x.sides) === JSON.stringify(expected.sides),
              `${cfg.preset} ${expected.word} paper sides: ${JSON.stringify(x.sides)}`
            );
          if (expected.rightPiece !== undefined)
            assert(
              x.centres[expected.rightPiece][0] > 0.79,
              `${cfg.preset} ${expected.word} short piece lies near the right`
            );
        });
        if (cfg.preset === 'bolza')
          assert(out.curves[1].diameter, 'red Bolza is a diameter through vertices');
        assert(
          out.roundtrip.every(
            (r, i) =>
              r.pieces === out.curves[i].pieces &&
              Math.abs(r.length - out.curves[i].length) < 1e-12 &&
              Math.abs(r.trace - out.curves[i].trace) < 1e-12
          ),
          'save/load preserves all curves'
        );
        assert(
          out.svg.includes('data-generator="HyperFig 0.9.0"') &&
            out.tex.includes('draw[hypArcStyle'),
          'SVG/TikZ contain wrapped paths'
        );
        fs.writeFileSync(path.join(root, '.scratch', 'round76-' + cfg.preset + '.tex'), out.tex);
        fs.writeFileSync(path.join(root, '.scratch', 'round76-' + cfg.preset + '.svg'), out.svg);
        await page.screenshot({
          path: path.join(root, '.scratch', 'round76-' + cfg.preset + '.png'),
        });
        if (latexCheck.status === 0) compileTikZ('round76-' + cfg.preset, out.tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 76 menu wrapping, cap and vertex diagnostics, axis words and linked group orbits work', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const domain = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
          sideLabels: 'numbers',
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        const axis = axisFromWord(domain.id, 'a'),
          source = HyperFig.newObject('geodesic', { parents: [], staticGeo: axis.geo });
        HyperFig.selected = new Set([source.id]);
        HyperFig.commit();
        HyperFig.render();
        window.__ids = { domain: domain.id, source: source.id };
      });
      assert(
        (await page.locator('#continuePairings').count()) === 1,
        'Group offers Continue through pairings'
      );
      await page.click('[data-tab="group"]');
      await page.click('#continuePairings');
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'wrappedGeodesic')
      );
      assert(
        await page.evaluate(
          () => resolve(HyperFig.state.objects.find((o) => o.type === 'wrappedGeodesic').id).closed
        ),
        'panel creates the closed curve'
      );
      const menu = await page.evaluate(() => {
        const source = window.__ids.source,
          ids = objectById(source)
            ? [source]
            : [HyperFig.state.objects.find((o) => o.type === 'geodesic').id];
        HyperFig.selected = new Set(ids);
        openContextMenu(innerWidth / 2, innerHeight / 2, ids);
        return !!document.querySelector('[data-ctx="continue-pairings"]');
      });
      assert(menu, 'right-click offers Continue through pairings');
      await page.evaluate(() => closeContextMenu());
      const failures = await page.evaluate(() => {
        const d = objectById(window.__ids.domain),
          tile = rotateTilingData(H.regularTiling(8, 3, 1), { angle: -Math.PI / 8, centre: H.C() })
            .polygons[0],
          mid = (i) =>
            H.geodesicMidpoint(
              H.geodesicFromPoints(tile[i], tile[(i + 1) % 8]),
              tile[i],
              tile[(i + 1) % 8]
            ),
          src = HyperFig.newObject('geodesic', {
            parents: [],
            staticGeo: H.geodesicFromPoints(mid(0), mid(1)),
          }),
          before = HyperFig.state.objects.length,
          capped = createWrappedObject(src.id, d.id, { cap: 2 }),
          vertical = HyperFig.newObject('geodesic', {
            parents: [],
            staticGeo: H.geodesicFromPoints(H.C(0, -1), H.C(0, 1)),
          }),
          vertex = createWrappedObject(vertical.id, d.id);
        return {
          capped: !!capped,
          vertex: !!vertex,
          before,
          after: HyperFig.state.objects.length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        !failures.capped &&
          !failures.vertex &&
          failures.after === failures.before + 1 &&
          /vertex|undefined/i.test(failures.message),
        'nonclosure and vertex hits never create invalid objects: ' + JSON.stringify(failures)
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.__ids.domain]);
        HyperFig.render();
      });
      await page.click('[data-tab="group"]');
      await page.fill('#groupWordInput', 'd C b A');
      await round104SettleView(page);
      await page.click('#groupWordAxis');
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'wrappedGeodesic' && o.axisFallback)
      );
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find(
              (o) => o.type === 'wrappedGeodesic' && o.axisFallback
            ),
            r = o && resolve(o.id);
          return r?.pieces.length === 1 && Math.abs(r.length - 4.89690489535615) < 1e-9;
        }),
        'word panel creates the vertex diameter by axis'
      );
      const orbit = await page.evaluate(() => {
        const src = HyperFig.constructPoint(H.C(0.1, 0.05)),
          controller = createOrbit(src.id, window.__ids.domain, {
            depth: 2,
            mode: 'corona',
            clipMode: 'domain',
          }),
          children = HyperFig.state.objects.filter((o) => o.orbitId === controller.id),
          identity = children.find((o) => !o.word.length),
          before = resolve(identity.id).point;
        src.x = numberExpr(0.2);
        src.y = numberExpr(0.1);
        renderCache.clear();
        const moved = resolve(identity.id).point,
          saved = saveText();
        loadScene(saved);
        return {
          children: children.length,
          linked: H.abs(H.sub(before, moved)) > 1e-8,
          clipped: children.every((o) => o.clipId === window.__ids.domain),
          loaded: HyperFig.state.objects.filter((o) => o.orbitId === controller.id).length,
        };
      });
      assert(
        orbit.children === 9 && orbit.linked && orbit.clipped && orbit.loaded === 9,
        'linked and clipped orbit survives save/load: ' + JSON.stringify(orbit)
      );
      const misc = await page.evaluate(() => {
        const d = objectById(window.__ids.domain),
          before = HyperFig.state.objects.length,
          invalid = createAxisObject(d.id, 'a A'),
          axis = createAxisObject(d.id, 'a', { lifts: true, liftLayers: 2, showLength: false }),
          r = axis && resolve(axis.id);
        return {
          invalid: !!invalid,
          after: HyperFig.state.objects.length - before,
          lifted: r?.liftBranches.length || 0,
        };
      });
      assert(
        !misc.invalid && misc.after === 1 && misc.lifted > 0,
        'elliptic word is rejected and optional lifts render'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  function round77Dirichlet(p, q, r, rels) {
    const run = spawnSync(
      'python3',
      [path.join(root, 'scripts', 'dirichlet.py'), String(p), String(q), String(r), rels],
      { encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024 }
    );
    assert(run.status === 0, 'Dirichlet script failed: ' + (run.stderr || run.stdout).slice(-1200));
    const text = run.stdout,
      number = (re) => {
        const m = re.exec(text);
        assert(m, 'Dirichlet output missing ' + re);
        return Number(m[1]);
      };
    const verts = text
        .match(/^VERTS (.*)$/m)[1]
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [x, y] = pair.split(',').map(Number);
          return C(x, y);
        }),
      pairing = JSON.parse(text.match(/^pairing (\[.*\])$/m)[1]);
    return {
      order: number(/^group order (\d+)$/m),
      sides: number(/^sides (\d+)$/m),
      area: number(/ area ([0-9.eE+-]+)/),
      systole: number(/^systole ([0-9.eE+-]+)/m),
      verts,
      pairing,
    };
  }
  function round77SourceMatch(actual, data, target, label) {
    const n = data.points.length,
      expected = Array(n);
    for (const pair of data.pairs) {
      expected[pair.source] = pair.target;
      expected[pair.target] = pair.source;
    }
    assert(
      actual.sides === n && actual.verts.length === n && actual.pairing.length === n,
      label + ' Dirichlet side count'
    );
    let best = null;
    for (const sign of [1, -1])
      for (let shift = 0; shift < n; shift++) {
        const a = actual.verts[shift],
          b = data.points[0],
          theta = Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x);
        let error = 0;
        for (let j = 0; j < n; j++) {
          const at = (shift + sign * j + n * 2) % n,
            q = H.rot(actual.verts[at], theta);
          error = Math.max(error, H.abs(H.sub(q, data.points[j])));
        }
        const side = (j) => (shift + sign * j + (sign < 0 ? 1 : 0) + n * 2) % n,
          inverse = (at) => (sign > 0 ? (at - shift + n) % n : (shift - at - 1 + n * 2) % n);
        let mismatches = 0;
        for (let j = 0; j < n; j++)
          if (inverse(actual.pairing[side(j)]) !== expected[j]) mismatches++;
        if (!mismatches && (!best || error < best.error)) best = { error, sign, shift };
      }
    assert(
      best && best.error < 1e-9,
      label + ' vertices/pairings differ from dirichlet.py: ' + JSON.stringify(best)
    );
    close(actual.area, H.polygonArea(data.points), 1e-8, label + ' script area');
    close(actual.systole, target, 1e-8, label + ' script systole');
  }

  function round77AxisSystole(data) {
    const polygon = data.points,
      maps = data.pairs.flatMap((pair) => {
        const a = polygon[pair.source],
          b = polygon[(pair.source + 1) % polygon.length],
          c = polygon[pair.target],
          d = polygon[(pair.target + 1) % polygon.length],
          T = ISO.pairMap(a, b, d, c, false);
        return [
          { letter: pair.index, T },
          { letter: -pair.index, T: ISO.inverse(T) },
        ];
      });
    let front = [{ T: ISO.identity(), last: 0 }],
      best = { length: Infinity, word: [] };
    for (let depth = 1; depth <= 4; depth++) {
      const next = [];
      for (const rec of front)
        for (const g of maps) {
          if (rec.last === -g.letter) continue;
          const T = ISO.compose(g.T, rec.T),
            info = ISO.info(T),
            word = [...(rec.word || []), g.letter];
          next.push({ T, last: g.letter, word });
          if (info.kind === 'hyperbolic' && info.length < best.length)
            best = { length: info.length, word, depth };
        }
      front = next;
    }
    return best;
  }

  test('Round 77 dirichlet.py reproduces every preset vertex, pairing, area and systole', () => {
    const cases = [];
    for (const g of [2, 3]) {
      const q = 2 * g + 1,
        r = 4 * g + 2,
        key = 'wiman1',
        target = g === 2 ? 2.7651426182 : 3.1548244561;
      cases.push({
        key,
        g,
        p: 2,
        q,
        r,
        rels: `z^${r}; x*z^-${q}; y*z^-${q - 1}`,
        order: r,
        target,
      });
    }
    for (const g of [2, 3, 4]) {
      const r = 4 * g;
      cases.push({
        key: 'wiman2',
        g,
        p: 2,
        q: r,
        r,
        rels: `z^${r}; x*z^-${2 * g}; y*z^-${2 * g - 1}`,
        order: r,
        target: [0, 0, 3.057141838962, 3.325771782117223, 3.4146412257142225][g],
      });
    }
    cases.push(
      {
        key: 'picard',
        p: 2,
        q: 3,
        r: 12,
        rels: 'x^2; y^3; x*y*z; x * z^2 * y^-1 * z^-3',
        order: 48,
        target: 3.983304782,
      },
      {
        key: 'bring',
        p: 2,
        q: 4,
        r: 5,
        rels: 'x^2; x*y*z; y^4; z^-2 * x * y * z^-2; x * z * y * x * y^-1 * z^-1 * x * y^-1 * z^-1',
        order: 120,
        target: 4.60318331,
      }
    );
    for (const cfg of cases) {
      const out = round77Dirichlet(cfg.p, cfg.q, cfg.r, cfg.rels),
        data = DOMAIN.preset(cfg.key, cfg.g);
      assert(out.order === cfg.order, cfg.key + ' quotient order');
      round77SourceMatch(out, data, cfg.target, `${cfg.key} g=${cfg.g || data.genus}`);
    }
  });

  test('Round 77 polygons pass validity through genus 8 and independent axis words give the systoles', () => {
    for (const key of ['wiman1', 'wiman2'])
      for (let g = 2; g <= 8; g++) {
        const d = DOMAIN.preset(key, g),
          n = key === 'wiman1' ? 4 * g + 2 : 4 * g,
          angle = key === 'wiman1' ? (2 * Math.PI) / (2 * g + 1) : Math.PI / (2 * g),
          v = DOMAIN.validateSurface(d.points, d.pairs);
        assert(
          d.points.length === n &&
            d.pairs.length === n / 2 &&
            v.valid &&
            v.text === `closed surface of genus ${g}`,
          `${key} g=${g} validity: ${JSON.stringify(v)}`
        );
        close(H.polygonArea(d.points), 4 * Math.PI * (g - 1), 1e-8, `${key} g=${g} area`);
        for (const a of H.polygonAngles(d.points)) close(a, angle, 1e-10, `${key} g=${g} angle`);
        for (const pair of d.pairs)
          assert(pair.target === (pair.source + n / 2) % n, `${key} g=${g} opposite pairing`);
        assert(
          d.tiling[0] === n &&
            d.tiling[1] === (key === 'wiman1' ? 2 * g + 1 : n) &&
            d.tiling[2] === 'vertices',
          `${key} g=${g} natural tiling`
        );
      }
    const bolza = DOMAIN.preset('bolza'),
      wiman = DOMAIN.preset('wiman2', 2);
    assert(
      JSON.stringify(wiman.points) === JSON.stringify(bolza.points) &&
        JSON.stringify(wiman.pairs) === JSON.stringify(bolza.pairs),
      'Wiman II at genus 2 coincides geometrically with Bolza'
    );
    for (const [key, g, target] of [
      ['wiman1', 2, 2.7651426182],
      ['wiman1', 3, 3.1548244561],
      ['wiman2', 2, 3.057141838962],
      ['wiman2', 3, 3.325771782117223],
      ['wiman2', 4, 3.4146412257142225],
      ['picard', 3, 3.983304782],
      ['bring', 4, 4.60318331],
    ]) {
      const d = DOMAIN.preset(key, g),
        v = DOMAIN.validateSurface(d.points, d.pairs),
        best = round77AxisSystole(d);
      assert(
        v.valid && v.text === `closed surface of genus ${g}` && best.depth <= 4,
        key + ' axis enumeration'
      );
      close(best.length, target, 1e-8, `${key} g=${g} axis systole (${best.word})`);
    }
    for (const [key, g] of [
      ['picard', 3],
      ['bring', 4],
    ]) {
      const d = DOMAIN.preset(key, g),
        v = DOMAIN.validateSurface(d.points, d.pairs);
      close(H.polygonArea(d.points), 4 * Math.PI * (g - 1), 1e-8, key + ' area');
      assert(v.valid && d.tiling === null, key + ' leaves non-invariant natural tilings off');
    }
  });

  test('Round 77 genus controls, scene persistence and all natural tiling defaults work in Chromium', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      assert(
        await page.isVisible('#triangleSurfaceFields'),
        'Triangle surface options are visible'
      );
      assert(
        JSON.stringify(
          await page
            .locator('#triangleGenus option')
            .evaluateAll((opts) => opts.map((o) => o.value))
        ) === JSON.stringify(['2', '3', '4', '5', '6', '7']),
        'Triangle genus range is 2--7'
      );
      await page.selectOption('#triangleGenus', '4');
      const wiman = await page.evaluate(
        () =>
          TRIANGLE_SURFACE_DATA.find(
            (a) => a.genus === 4 && a.order === 18 && a.signature.join(',') === '2,9,18'
          ).label
      );
      await page.selectOption('#triangleSurface', wiman);
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      let placed = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'fundamental'),
          r = resolve(o.id);
        return {
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          saved: (() => {
            const text = saveText();
            loadScene(text);
            return HyperFig.state.objects.find((o) => o.type === 'fundamental').genus;
          })(),
        };
      });
      assert(
        placed.genus === 4 && placed.n === 18 && placed.valid && placed.saved === 4,
        'Wiman I placement and scene JSON: ' + JSON.stringify(placed)
      );
      await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'fundamental');
        o.preset = 'wiman2';
        o.kind = 'surface';
        o.sideNumbers = HyperDomain.preset('wiman2', 4).sideNumbers;
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.render();
        HyperFig.updateInspector();
      });
      await page.waitForSelector('#selectionDomainValidity');
      await page.waitForFunction(
        () =>
          resolve(HyperFig.state.objects.find((o) => o.type === 'fundamental').id).points.length ===
          16
      );
      assert(
        await page.evaluate(
          () =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'fundamental').id).validation
              .valid
        ),
        'Wiman II genus edit in Selection'
      );
      const tilings = await page.evaluate(() => {
        const out = [];
        for (const preset of ['wiman1', 'wiman2'])
          for (let genus = 2; genus <= 8; genus++) {
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            renderCache.clear();
            const data = HyperDomain.preset(preset, genus),
              d = HyperFig.newObject('fundamental', { preset, genus, kind: 'surface', layers: 1 }),
              [p, q] = data.tiling,
              t = HyperFig.newObject('tessellation', {
                p,
                q,
                layers: 1,
                clipId: d.id,
                fillDomain: false,
              }),
              turn = tilingRotation(t, resolve(d.id).domain),
              check = tilingGroupCheck(t);
            out.push({
              preset,
              genus,
              valid: check.valid,
              error: check.error,
              sourceAligned: resolve(d.id).points.every(
                (z) =>
                  Math.min(
                    ...H.regularTiling(p, q, 1).polygons[0].map((v) =>
                      H.abs(H.sub(z, H.rotatePoint(v, turn.centre, turn.angle)))
                    )
                  ) < 1e-8
              ),
            });
          }
        return out;
      });
      assert(
        tilings.every((x) => x.valid && x.error < 1e-9 && x.sourceAligned),
        'Natural tilings align and remain invariant: ' +
          JSON.stringify(tilings.filter((x) => !x.valid || x.error >= 1e-9 || !x.sourceAligned))
      );
      for (const [id, genus, label] of [
        ['T3.3', 3, 'Picard'],
        ['T4.2', 4, 'Bring'],
      ]) {
        await page.evaluate(() => {
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          renderCache.clear();
        });
        await page.selectOption('#domainPreset', 'known');
        await page.selectOption('#triangleGenus', String(genus));
        await page.selectOption('#triangleSurface', id);
        assert(!(await page.isVisible('#domainGenusRow')), label + ' has no legacy genus field');
        await page.click('#canvas', { position: { x: 450, y: 320 } });
        assert(
          await page.evaluate(
            () =>
              resolve(HyperFig.state.objects.find((o) => o.type === 'fundamental').id).validation
                .valid
          ),
          label + ' UI placement'
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 92 triangle-surface aliases preserve the three L=7 merges and reject the other candidates', () => {
    assert(
      TRIANGLE_DATA.length === 70,
      '70 distinct surfaces after recomputing every equal-systole pair'
    );
    const counts = {};
    for (const action of TRIANGLE_DATA) counts[action.genus] = (counts[action.genus] || 0) + 1;
    assert(
      JSON.stringify(counts) === JSON.stringify({ 2: 3, 3: 8, 4: 11, 5: 12, 6: 18, 7: 18 }),
      'correct per-genus counts: ' + JSON.stringify(counts)
    );
    for (const [keep, drop, order, genus] of [
      ['T2.4', 'T2.11', 10, 2],
      ['T5.7', 'T5.15', 48, 5],
      ['T6.7', 'T6.17', 48, 6],
    ]) {
      const action = TRIANGLE.recordOf(keep),
        alias = TRIANGLE.recordOf(drop);
      assert(
        action.aliases.includes(drop) &&
          action.triangleAliases.some((a) => a.label === drop) &&
          action.order === order &&
          alias.order < order,
        keep + ' retains the larger quotient action and complete aliases'
      );
      assert(
        !TRIANGLE_DATA.some((a) => a.label === drop),
        drop + ' no longer appears as a separate surface'
      );
      const d0 = TRIANGLE.domain(keep),
        d1 = TRIANGLE.domain(drop);
      assert(
        d1.action.label === drop &&
          d0.validation !== false &&
          close(H.polygonArea(d0.points), 4 * Math.PI * (genus - 1), 1e-8, keep + ' area') ===
            undefined &&
          close(H.polygonArea(d1.points), 4 * Math.PI * (genus - 1), 1e-8, drop + ' area') ===
            undefined,
        keep + ' and ' + drop + ' remain valid presentations'
      );
      close(d0.systole, d1.systole, 2e-6, keep + ' merged systole');
    }
    for (const [a, b] of [
      ['T5.19', 'T5.20'],
      ['T5.2', 'T5.3'],
      ['T7.22', 'T7.23'],
    ])
      assert(
        TRIANGLE_DATA.some((x) => x.label === a) && TRIANGLE_DATA.some((x) => x.label === b),
        a + ' and ' + b + ' remain distinct after the full L=7 comparison'
      );
  });

  test('Round 93 Wiman regular domains map to the named triangle surfaces, unlike standard 4g-gons', () => {
    const cases = [
      ['wiman1', 2, 'T2.4', 'T2.4'],
      ['wiman1', 3, 'T3.9', 'T3.9'],
      ['wiman1', 4, 'T4.10', 'T4.10'],
      ['wiman1', 5, 'T5.14', 'T5.14'],
      ['wiman1', 6, 'T6.11', 'T6.11'],
      ['wiman1', 7, 'T7.11', 'T7.11'],
      ['wiman2', 2, 'T2.1', 'T2.6'],
      ['wiman2', 3, 'T3.7', 'T3.12'],
      ['wiman2', 4, 'T4.5', 'T4.12'],
      ['wiman2', 5, 'T5.8', 'T5.16'],
      ['wiman2', 6, 'T6.5', 'T6.13'],
      ['wiman2', 7, 'T7.5', 'T7.14'],
    ];
    for (const [kind, genus, entry, presentation] of cases) {
      const action = TRIANGLE.recordOf(entry),
        alias = TRIANGLE.recordOf(presentation),
        polygon = DOMAIN.preset(kind, genus),
        validation = DOMAIN.validateSurface(polygon.points, polygon.pairs),
        expectedSignature =
          kind === 'wiman1' ? [2, 2 * genus + 1, 4 * genus + 2] : [2, 4 * genus, 4 * genus],
        expectedOrder = kind === 'wiman1' ? 4 * genus + 2 : 4 * genus,
        name = `Wiman type ${kind === 'wiman1' ? 'I' : 'II'}, genus ${genus}`;
      assert(
        action.name === name ||
          (entry === 'T2.1' && action.name === 'Bolza surface = Wiman type II, genus 2'),
        entry + ' Wiman name: ' + action.name
      );
      assert(
        alias.signature.join(',') === expectedSignature.join(',') && alias.order === expectedOrder,
        presentation + ' cyclic signature/order'
      );
      assert(
        polygon.points.length === (kind === 'wiman1' ? 4 * genus + 2 : 4 * genus) &&
          validation.valid &&
          validation.text === `closed surface of genus ${genus}`,
        kind + ' regular domain validity'
      );
      for (const pair of polygon.pairs)
        assert(
          pair.target === (pair.source + polygon.points.length / 2) % polygon.points.length,
          presentation + ' opposite sides'
        );
      for (const angle of H.polygonAngles(polygon.points))
        close(
          angle,
          kind === 'wiman1' ? (2 * Math.PI) / (2 * genus + 1) : Math.PI / (2 * genus),
          1e-10,
          kind + ' angles'
        );
      close(
        round77AxisSystole(polygon).length,
        TRIANGLE.domain(entry).systole,
        2e-6,
        kind + ' g=' + genus + ' independent systole'
      );
    }
    const expected = { 2: 2.256768, 3: 2.471802, 4: 2.5437, 5: 2.576455, 6: 2.594116 };
    for (let genus = 2; genus <= 6; genus++) {
      const best = round77AxisSystole(DOMAIN.preset('g' + genus));
      close(best.length, expected[genus], 2e-6, 'standard 4g systole ' + genus);
      assert(
        TRIANGLE_DATA.every(
          (action) => action.genus !== genus || Math.abs(action.systole - best.length) > 1e-6
        ),
        'standard commutator 4g-gon has no triangle-surface candidate at genus ' + genus
      );
    }
  });

  test('Round 78 every distinct triangle surface has valid area, vertex cycles and a recomputed systole', () => {
    assert(TRIANGLE_DATA.length > 53, 'new small-group surfaces extend the named list');
    const labels = new Set(TRIANGLE_DATA.map((a) => a.label));
    assert(labels.size === TRIANGLE_DATA.length, 'no duplicate action representatives');
    assert(
      !TRIANGLE_DATA.some(
        (a) =>
          Object.hasOwn(a, 'check_lengths') ||
          Object.hasOwn(a, 'spectrum') ||
          Object.hasOwn(a, 'lengths')
      ),
      'only final surface metadata and systoles are public'
    );
    for (const action of TRIANGLE_DATA) {
      const result = TRIANGLE.domain(action),
        recipe = result.pairing.flatMap((target, source) =>
          source < target ? [[source, target, 'reverse']] : []
        ),
        pairs = DOMAIN.makePairs(result.points, recipe),
        valid = DOMAIN.validateSurface(result.points, pairs);
      close(
        H.polygonArea(result.points),
        4 * Math.PI * (action.genus - 1),
        1e-8,
        action.label + ' area'
      );
      assert(
        valid.valid && valid.text === `closed surface of genus ${action.genus}`,
        action.label + ' vertex cycles: ' + JSON.stringify(valid)
      );
      close(result.systole, action.systole, 5.1e-7, action.label + ' recomputed systole');
      assert(
        action.aliases.includes(action.label),
        action.label + ' aliases include its representative'
      );
    }
    for (const label of ['T2.1', 'T7.1'])
      for (const centre of ['r', 'p', 'q']) {
        const result = TRIANGLE.domain(label, centre),
          recipe = result.pairing.flatMap((target, source) =>
            source < target ? [[source, target, 'reverse']] : []
          ),
          pairs = DOMAIN.makePairs(result.points, recipe),
          valid = DOMAIN.validateSurface(result.points, pairs);
        close(
          H.polygonArea(result.points),
          4 * Math.PI * (TRIANGLE.recordOf(label).genus - 1),
          1e-8,
          label + ' alternate-centre area'
        );
        assert(valid.valid, label + ' centre ' + centre);
        close(result.systole, TRIANGLE.recordOf(label).systole, 5.1e-7, label + ' centre systole');
      }
    assert(
      JSON.stringify(TRIANGLE.parseWord('(y * z^-2)^2')) ===
        JSON.stringify(['y', 'Z', 'Z', 'y', 'Z', 'Z']),
      'parenthesised relator powers'
    );
  });

  test('Round 77 named domains agree with their triangle-action data', () => {
    for (const [key, genus, systole] of [
      ['wiman1', 2, 2.765142618158002],
      ['wiman1', 3, 3.154824456082699],
      ['picard', 3, 3.983304782098545],
      ['bring', 4, 4.603183309507595],
    ]) {
      const id =
          TRIANGLE_DATA.find((a) => triangleAliasForTest(key, genus) === a.label)?.label ||
          triangleAliasForTest(key, genus),
        result = TRIANGLE.domain(id),
        old = DOMAIN.preset(key, genus),
        actual = {
          sides: result.points.length,
          pairing: result.pairing,
          verts: result.points,
          area: H.polygonArea(result.points),
          systole: result.systole,
        };
      round77SourceMatch(actual, old, systole, `${key} triangle-action equivalence (${id})`);
    }
    function triangleAliasForTest(key, g) {
      if (key === 'picard') return 'T3.3';
      if (key === 'bring') return 'T4.2';
      const signature = [2, 2 * g + 1, 4 * g + 2],
        found = TRIANGLE_DATA.filter(
          (a) =>
            a.genus === g &&
            a.order === 4 * g + 2 &&
            a.signature.every((v, i) => v === signature[i])
        );
      return found.find((a) => a.name?.includes('Wiman'))?.label || found[0]?.label;
    }
  });

  test('Round 78/91 sorted surface picker, aliases and kernel triangle tiling in Chromium', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      assert(
        JSON.stringify(
          await page.locator('#domainPreset option').evaluateAll((opts) => opts.map((o) => o.value))
        ) === JSON.stringify(['known', 'custom']),
        'two exclusive Group action sources are offered'
      );
      await page.selectOption('#domainPreset', 'known');
      assert(
        (await page.isVisible('#triangleSurfaceFields')) &&
          (await page.locator('#triangleCredit').count()) === 0,
        'Triangle picker is visible without an in-app credit'
      );
      assert(
        !(await page.locator('body').innerText()).includes('Conder'),
        'no visible Conder reference remains'
      );
      const choices = await page
        .locator('#triangleSurface option')
        .evaluateAll((opts) =>
          opts.map((o) => ({ value: o.value, text: o.textContent, title: o.title }))
        );
      assert(
        choices[0].value === 'T2.1' &&
          choices.map((o) => Number(o.value.split('.')[1])).every((n, i, a) => !i || a[i - 1] <= n),
        'surface entries are sorted numerically by Tg,n suffix: ' + JSON.stringify(choices)
      );
      assert(
        choices[0].text === 'T2.1 · (2,3,8) · Bolza surface' &&
          choices[0].title.includes('same:') &&
          choices[0].title.indexOf('same:') < choices[0].title.indexOf('Bolza surface') &&
          choices[0].title.includes('Bolza surface = Wiman type II, genus 2'),
        'compact text keeps full aliases and quotient data in its title: ' +
          JSON.stringify(choices[0])
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'fundamental'),
            r = resolve(o.id);
          return (
            o.preset === 'triangleSurface' &&
            o.triangleId === 'T2.1' &&
            r.validation.valid &&
            r.points.length === 8
          );
        }),
        'Triangle placement uses the established domain engine'
      );
      await page.click('[data-tab="group"]');
      assert(
        (await page.locator('#trianglePresentationDetails').textContent()).includes('T2.3') &&
          (await page.locator('#trianglePresentationDetails').textContent()).includes(
            'Wiman type II, genus 2'
          ),
        'Group details retain aliases and quotient order'
      );
      await page.click('#drawTriangleSurfaceTiling');
      assert(
        await page.evaluate(() => {
          const domain = HyperFig.state.objects.find((o) => o.type === 'fundamental'),
            tiling = HyperFig.state.objects.find((o) => o.type === 'triangleTiling'),
            r = resolve(tiling.id);
          return (
            resolve(tiling.clipId).kind === 'domain' &&
            tiling.triangleActionId === 'T2.1' &&
            tiling.colouring === 'checkerboard' &&
            [tiling.p, tiling.q, tiling.r].join(',') === '2,3,8' &&
            r.tiling.kernelVerified &&
            r.tiling.layerWordCounts.join(',') === '1' &&
            r.tiling.triangles.length === 2 &&
            !document.querySelector('#domainClip-' + tiling.id)
          );
        }),
        'unclipped kernel checkerboard triangle tiling'
      );
      const kernelLayers = page
        .locator('#groupPanel label')
        .filter({ hasText: 'Layers (nonempty kernel)' })
        .locator('input');
      await kernelLayers.fill('2');
      await kernelLayers.press('Tab');
      await page.waitForFunction(
        () =>
          resolve(HyperFig.state.objects.find((o) => o.type === 'triangleTiling').id).tiling
            ?.triangles.length === 18
      );
      const exported = await page.evaluate(() => {
        const t = HyperFig.state.objects.find((o) => o.type === 'triangleTiling'),
          r = resolve(t.id);
        return {
          counts: r.tiling.layerWordCounts,
          source: r.tiling.sourceLayers,
          triangles: r.tiling.triangles.length,
          clip: !!document.querySelector('#domainClip-' + t.id),
          svg: HyperFig.exportSVG(),
          tex: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          saved: saveText(),
        };
      });
      assert(
        exported.counts.join(',') === '1,8' &&
          exported.source.join(',') === '1,3' &&
          exported.triangles === 18 &&
          !exported.clip,
        'two nonempty kernel layers use raw coronas 1 and 3'
      );
      if (latexCheck.status === 0) compileTikZ('round91-bolza-kernel', exported.tex, true);
      const preview = await browser.newPage();
      await preview.setContent(exported.svg);
      assert(
        (await preview.locator('svg path').count()) > 0,
        'two-layer SVG opens as an SVG drawing'
      );
      await preview.close();
      const persisted = await page.evaluate((saved) => {
        loadScene(saved);
        const t = HyperFig.state.objects.find((o) => o.type === 'triangleTiling'),
          r = resolve(t.id);
        return {
          verified: r.tiling.kernelVerified,
          counts: r.tiling.layerWordCounts,
          triangles: r.tiling.triangles.length,
        };
      }, exported.saved);
      assert(
        persisted.verified && persisted.counts.join(',') === '1,8' && persisted.triangles === 18,
        'kernel tiling survives scene JSON'
      );
      for (const [id, genus, label] of [
        ['T3.3', 3, 'Picard'],
        ['T4.2', 4, 'Bring'],
      ]) {
        await page.selectOption('#triangleGenus', String(genus));
        await page.selectOption('#triangleSurface', id);
        assert(
          await page
            .evaluate((id) => ({
              preset: document.getElementById('domainPreset').value,
              id: document.getElementById('triangleSurface').value,
            }))
            .then((o) => o.preset === 'known' && o.id === id),
          label + ' surface selection'
        );
        await page.click('#canvas', { position: { x: 450, y: 320 } });
        assert(
          await page.evaluate(
            (id) =>
              HyperFig.state.objects.filter((o) => o.type === 'fundamental').at(-1).triangleId ===
              id,
            id
          ),
          label + ' action id and placement'
        );
        assert(
          (await page.locator('#triangleSurface').textContent()).includes(label),
          label + ' name in the picker'
        );
      }
      const times = await page.evaluate(() => {
        HyperTriangle.clearCache();
        return TRIANGLE_SURFACE_DATA.map((action) => {
          const start = performance.now();
          HyperTriangle.domain(action);
          return { label: action.label, ms: performance.now() - start };
        });
      });
      fs.mkdirSync(path.join(root, '.scratch', 'triangle'), { recursive: true });
      fs.writeFileSync(
        path.join(root, '.scratch', 'triangle', 'browser-times.json'),
        JSON.stringify(times, null, 1)
      );
      const slow = times.reduce((a, b) => (a.ms > b.ms ? a : b));
      console.log(`   Round 78 slowest browser domain: ${slow.label} ${slow.ms.toFixed(1)} ms`);
      assert(
        slow.ms < 2500,
        'every browser domain builds in at most a second or two: ' + JSON.stringify(slow)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 91 kernel layers use exact quotient membership and established automaton vertices', () => {
    const wordKey = (seq) => JSON.stringify(seq),
      matrixFor = (seq, mats) => {
        let M = ISO.identity();
        for (const [k, n] of seq) {
          assert(
            Number.isInteger(k) && k >= 1 && k <= 3 && Number.isInteger(n) && n >= 0,
            'flat generator power'
          );
          for (let i = 0; i < n; i++) M = ISO.compose(M, mats['xyz'[k - 1]]);
        }
        return M;
      };
    for (const [label, count, expectedSources, expectedCounts] of [
      ['T2.1', 3, [1, 3, 4], [1, 8, 16]],
      ['T3.3', 2, [1, 3], [1, 36]],
      ['T3.6', 2, [1, 3], [1, 64]],
      ['T3.19', 3, [1, 2, 3], [1, 4, 40]],
      ['T4.2', 2, [1, 4], [1, 10]],
      ['T7.1', 1, [1], [1]],
    ]) {
      const action = TRIANGLE.recordOf(label),
        quotient = TRIANGLE.toddCoxeter(action.relators),
        kernel = TRIANGLE.kernelTiling(action, count);
      assert(
        quotient.order === action.order &&
          kernel.kernelVerified &&
          kernel.quotientOrder === action.order,
        label + ' verified finite quotient'
      );
      assert(
        JSON.stringify(kernel.sourceLayers) === JSON.stringify(expectedSources) &&
          JSON.stringify(kernel.layerWordCounts) === JSON.stringify(expectedCounts),
        label + ' nonempty kernel source layers: ' + JSON.stringify(kernel)
      );
      const raw = H.triangleTiling(...action.signature, Math.max(...kernel.sourceLayers), false),
        { mats } = TRIANGLE.triangleAction(action),
        identityIndex = raw.automatonRecords[0].findIndex((r) => !r.seq.length),
        seed = raw.triangleLayers[0]
          .slice(2 * identityIndex, 2 * identityIndex + 2)
          .map((t) => t.points),
        accepted = new Set(kernel.automatonRecords.flat().map((r) => wordKey(r.seq)));
      assert(accepted.has('[]'), label + ' identity is in the kernel');
      let rejected = 0;
      for (const record of raw.automatonRecords.flat())
        if (TRIANGLE.automatonCoset(record, quotient) !== 0) {
          rejected++;
          assert(
            !accepted.has(wordKey(record.seq)),
            label + ' nonzero quotient action was accepted'
          );
        }
      assert(rejected > 0, label + ' nonkernel rejection cases');
      for (let level = 0; level < count; level++) {
        const sourceLevel = kernel.sourceLayers[level] - 1,
          stars = new Set();
        for (let i = 0; i < kernel.automatonRecords[level].length; i++) {
          const record = kernel.automatonRecords[level][i];
          assert(
            TRIANGLE.automatonCoset(record, quotient) === 0,
            label + ' accepted word lies in kernel'
          );
          stars.add(record.starKey);
          const at = raw.automatonRecords[sourceLevel].findIndex(
            (r) => wordKey(r.seq) === wordKey(record.seq)
          );
          assert(at >= 0, label + ' accepted word comes from raw automaton');
          const M = matrixFor(record.seq, mats);
          for (let k = 0; k < 2; k++)
            for (let j = 0; j < 3; j++) {
              const expected = raw.triangleLayers[sourceLevel][2 * at + k].points[j],
                actual = kernel.triangleLayers[level][2 * i + k].points[j];
              assert(
                actual === expected || H.abs(H.sub(actual, expected)) === 0,
                label + ' reuses exact automaton vertices'
              );
              close(
                H.abs(H.sub(ISO.apply(M, seed[k][j]), actual)),
                0,
                6e-12,
                label + ' independent disk word geometry'
              );
            }
        }
        assert(
          stars.size === kernel.polygonLayers[level].length &&
            kernel.triangleLayers[level].length === 2 * kernel.automatonRecords[level].length,
          label + ' triangle and star association'
        );
        if (level === 1 && label === 'T2.1')
          assert(
            stars.size > 1 &&
              new Set(
                kernel.polygonLayers[level].map(
                  (poly) =>
                    Math.round(poly.center.x * 1e10) + ',' + Math.round(poly.center.y * 1e10)
                )
              ).size > 1,
            'distinct kernel preimages produce distinct neighbouring stars'
          );
      }
    }
    let invalid = false;
    try {
      TRIANGLE.kernelTiling('T2.1', 0);
    } catch (e) {
      invalid = /positive integer/.test(e.message);
    }
    assert(invalid, 'kernel layer count is validated');
  });

  test('Round 91 Domain controls show only relevant fields and retain current legacy presets', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      assert(
        (await page.locator('#domainPreset').inputValue()) === 'custom',
        'Selected polygon is the new-tool default'
      );
      const compact = await page.evaluate(() => {
        const tools = document.getElementById('tools'),
          captions = [...tools.querySelectorAll('.caption')],
          rows = [...document.querySelectorAll('#domainToolOptions>.domain-options-row')];
        return {
          client: tools.clientHeight,
          scroll: tools.scrollHeight,
          captions: captions.every((e) => e.scrollWidth <= e.clientWidth + 1),
          rows: rows.length,
          strip: document.getElementById('toolStrip').getBoundingClientRect().height,
        };
      });
      assert(
        compact.client === compact.scroll &&
          compact.captions &&
          compact.rows <= 2 &&
          compact.strip < 130,
        '1280x800 tools fit, captions do not clip and Domain uses at most two rows: ' +
          JSON.stringify(compact)
      );
      await page.evaluate(() => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pq',
          kind: 'reflection',
          layers: 1,
          p: 7,
          q: 3,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      });
      assert(
        await page.evaluate(
          () =>
            document.getElementById('domainKind').value === 'reflection' &&
            document.getElementById('domainKind').disabled &&
            !document.getElementById('domainRLabel') &&
            document.getElementById('domainCustomGuide').hidden
        ),
        'Reflection {P,Q} fixes generators and hides R and side labels'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).kind === 'tessellation'),
        '{P,Q} actual canvas construction'
      );
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected = new Set();
        renderCache.clear();
        syncDomainOptions();
        HyperFig.render();
      });
      await page.evaluate(() => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pqr',
          kind: 'reflection',
          layers: 1,
          p: 2,
          q: 3,
          r: 7,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      });
      assert(
        await page.evaluate(
          () =>
            document.getElementById('domainKind').value === 'reflection' &&
            !document.getElementById('domainRLabel')
        ),
        'Reflection (p,q,r) shows r'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).kind === 'triangleTiling'),
        '(p,q,r) actual canvas construction'
      );
      for (const [preset, genus] of [
        ['bolza', 2],
        ['wiman1', 3],
        ['klein', 2],
      ]) {
        const current = await page.evaluate(
          ({ preset, genus }) => {
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            renderCache.clear();
            const o = HyperFig.newObject('fundamental', {
              parents: [],
              preset,
              genus,
              kind: 'surface',
              layers: 1,
              sideNumbers: HyperDomain.preset(preset, genus)?.sideNumbers,
            });
            HyperFig.selected = new Set([o.id]);
            syncDomainOptions(o);
            HyperFig.render();
            HyperFig.updateInspector();
            const panel = document.getElementById('domainPreset'),
              tool = document.getElementById('domainPreset');
            return {
              panel: panel.value,
              panelText: panel.selectedOptions[0].textContent,
              panelCount: panel.options.length,
              tool: tool.value,
              valid: resolve(o.id).validation.valid,
            };
          },
          { preset, genus }
        );
        assert(
          current.panel === preset &&
            current.tool === preset &&
            current.panelText.startsWith('Current:') &&
            current.panelCount === 3 &&
            current.valid,
          preset + ' legacy value and geometry remain explicit: ' + JSON.stringify(current)
        );
      }
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected = new Set();
        renderCache.clear();
        syncDomainOptions();
        HyperFig.render();
      });
      await page.selectOption('#domainPreset', 'known');
      fs.mkdirSync(path.join(root, '.scratch', 'round91'), { recursive: true });
      await page.screenshot({
        path: path.join(root, '.scratch', 'round91', 'options-1440-light.png'),
      });
      await page.click('#themeBtn');
      await page.screenshot({
        path: path.join(root, '.scratch', 'round91', 'options-1440-dark.png'),
      });
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.screenshot({
        path: path.join(root, '.scratch', 'round91', 'options-1024-dark.png'),
      });
      await page.click('#themeBtn');
      await page.screenshot({
        path: path.join(root, '.scratch', 'round91', 'options-1024-light.png'),
      });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 92/93 Polygon preset retains standard 4g-gons and Wiman only at genus 8', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'regularPolygon');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('regularPolygonPreset').value === 'standard' &&
            document.getElementById('domainKind').value === 'surface' &&
            document.getElementById('domainKind').disabled &&
            document.getElementById('domainGenus').max === '6'
        ),
        'Polygon preset defaults to the standard commutator domain'
      );
      assert(
        (await page.locator('#regularPolygonNote').textContent()).includes(
          'no triangle-surface entry'
        ),
        'standard 4g-gon is labelled as outside the embedded triangle list'
      );
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      let result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id);
        return {
          preset: o.preset,
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          area: HyperGeometry.polygonArea(r.points),
        };
      });
      assert(
        result.preset === 'regularPolygon' &&
          result.type === 'standard' &&
          result.genus === 2 &&
          result.n === 8 &&
          result.valid,
        'standard 4g-gon is available for new constructions: ' + JSON.stringify(result)
      );
      close(result.area, 4 * Math.PI, 1e-8, 'standard 4g area');
      await page.fill('#domainGenus', '6');
      await page.locator('#domainGenus').press('Tab');
      assert(
        await page.evaluate(() => resolve(HyperFig.state.objects[0].id).points.length === 24),
        'standard genus 6 has 24 sides'
      );
      await page.selectOption('#regularPolygonPreset', 'wiman1');
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id);
        return {
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          note: document.getElementById('regularPolygonNote').textContent,
        };
      });
      assert(
        result.type === 'wiman1' &&
          result.genus === 8 &&
          result.n === 34 &&
          result.valid &&
          result.note.includes('beyond the embedded'),
        'Wiman I is offered separately only at genus 8: ' + JSON.stringify(result)
      );
      await page.selectOption('#regularPolygonPreset', 'wiman2');
      result = await page.evaluate(() => {
        const o = HyperFig.state.objects[0],
          r = resolve(o.id),
          saved = saveText();
        loadScene(saved);
        const t = HyperFig.state.objects[0];
        return {
          type: o.regularPreset,
          genus: o.genus,
          n: r.points.length,
          valid: r.validation.valid,
          savedType: t.regularPreset,
          savedGenus: t.genus,
          savedValid: resolve(t.id).validation.valid,
        };
      });
      assert(
        result.type === 'wiman2' &&
          result.genus === 8 &&
          result.n === 32 &&
          result.valid &&
          result.savedType === 'wiman2' &&
          result.savedGenus === 8 &&
          result.savedValid,
        'Wiman II genus 8 is valid and persists: ' + JSON.stringify(result)
      );
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        HyperFig.selected = new Set([o.id]);
        HyperFig.updateInspector();
      });
      assert(
        (await page.locator('#regularPolygonPreset').inputValue()) === 'wiman2' &&
          (await page.locator('#domainGenus').inputValue()) === '8',
        'Selection shows the bounded Wiman preset explicitly'
      );
      await page.screenshot({ path: path.join(root, '.scratch', 'round93-polygon-preset.png') });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 79/91 aliases draw their own centred domains and complete kernel tilings', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const d = HyperFig.newObject('fundamental', {
          preset: 'triangleSurface',
          kind: 'surface',
          layers: 1,
          triangleId: 'T3.6',
        });
        HyperFig.selected = new Set([d.id]);
        HyperFig.render();
      });
      await page.click('[data-tab="group"]');
      const choices = await page
        .locator('#triangleActionPicker option')
        .evaluateAll((options) => options.map((o) => o.value));
      assert(
        JSON.stringify(choices) === JSON.stringify(['T3.6', 'T3.11', 'T3.19', 'T3.22']),
        'picker lists every alias of Accola–Maclachlan genus 3'
      );
      const results = [];
      for (const [alias, n, p, q, r] of [
        ['T3.19', 20, 4, 4, 4],
        ['T3.22', 16, 4, 8, 8],
      ]) {
        await page.evaluate(() => {
          HyperFig.selected = new Set([
            HyperFig.state.objects.find((o) => o.type === 'fundamental').id,
          ]);
          HyperFig.render();
        });
        await page.selectOption('#triangleActionPicker', alias);
        await page.click('[data-tab="group"]');
        await page.click('#drawTriangleSurfaceTiling');
        await page.waitForFunction(
          (alias) =>
            HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            ),
          alias
        );
        const result = await page.evaluate((alias) => {
          const t = HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            ),
            d = resolve(t.clipId),
            r = resolve(t.id),
            saved = saveText();
          HyperFig.render();
          return {
            t: t.id,
            domain: resolve(t.clipId),
            valid: d.validation.valid,
            sides: d.points.length,
            area: HyperGeometry.polygonArea(d.points),
            signature: [t.p, t.q, t.r],
            triangles: r.tiling.triangles.length,
            canvasClip: !!document.querySelector('#domainClip-' + t.id),
            svg: HyperFig.exportSVG(),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            saved,
          };
        }, alias);
        assert(
          result.valid &&
            Math.abs(result.area - 8 * Math.PI) < 1e-8 &&
            result.sides === n &&
            result.signature.join(',') === [p, q, r].join(',') &&
            result.triangles > 0,
          alias + ' domain, signature and tiling: ' + JSON.stringify(result)
        );
        assert(
          !result.canvasClip &&
            !result.svg.includes('domainClip-' + result.t) &&
            !result.tex.includes('\\clip plot coordinates') &&
            result.svg.includes('data-generator="HyperFig 0.9.0"') &&
            result.tex.includes('draw[hypArcStyle'),
          alias + ' complete kernel canvas, SVG and TikZ'
        );
        if (latexCheck.status === 0) compileTikZ('round79-' + alias, result.tex, true);
        const persisted = await page.evaluate(
          ({ saved, alias }) => {
            loadScene(saved);
            const t = HyperFig.state.objects.find(
              (o) => o.type === 'triangleTiling' && o.triangleActionId === alias
            );
            return {
              action: t.triangleActionId,
              valid: resolve(t.clipId).validation.valid,
              triangles: resolve(t.id).tiling.triangles.length,
            };
          },
          { saved: result.saved, alias }
        );
        assert(
          persisted.action === alias && persisted.valid && persisted.triangles === result.triangles,
          alias + ' scene persistence'
        );
        results.push(result);
      }
      assert(
        results[0].sides !== results[1].sides &&
          results[0].signature.join(',') !== results[1].signature.join(','),
        'distinct presentations retain distinct domains and signatures'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 81 left View controls, click-only menus, accessible scrollbars and construction highlights', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      assert(
        (await page.locator('#menuBtn-view').count()) === 0,
        'the former top View menu is gone'
      );
      const groups = await page
        .locator('#tools>.toolgroup')
        .evaluateAll((list) => list.map((e) => e.getAttribute('aria-label')));
      assert(
        groups[0] === 'Select' && groups[1] === 'Points',
        'construction groups follow Select: ' + JSON.stringify(groups)
      );
      assert(
        JSON.stringify(
          await page
            .locator('#topViewGroup>button')
            .evaluateAll((buttons) => buttons.map((b) => b.id))
        ) ===
          JSON.stringify([
            'fitBtn',
            'movePlaneBtn',
            'centreSelectionBtn',
            'zoomInBtn',
            'zoomOutBtn',
            'themeBtn',
          ]),
        'Dark mode is the final control after the other view controls'
      );
      assert(
        (await page.locator('#modelSwitch').evaluate((e) => e.nextElementSibling.id)) ===
          'topViewGroup',
        'View controls follow the model selector directly'
      );
      for (const id of ['fitBtn', 'themeBtn', 'centreSelectionBtn', 'zoomInBtn', 'zoomOutBtn'])
        assert(
          (await page.locator('#' + id).evaluate((e) => e.closest('#topViewGroup') !== null)) ===
            true,
          id + ' is in top View controls'
        );
      assert(
        (await page.locator('#leftHistory').count()) === 1 &&
          (await page.locator('#leftHistory .tool-group-title, #leftHistory .caption').count()) ===
            0,
        'Undo and redo sit directly above the left groups with no caption'
      );
      assert(
        groups.includes('Edit') && groups.at(-1) === 'Edit',
        'Text, label, Measure and Delete share the Edit group'
      );
      await page.hover('#menuBtn-help');
      await page.waitForTimeout(250);
      assert(
        await page.locator('#menuList-help').isHidden(),
        'hover alone never unrolls a top menu'
      );
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isVisible(), 'click opens Help');
      await page.click('#menuBtn-help');
      assert(await page.locator('#menuList-help').isHidden(), 'click toggles Help closed');
      const before = await page.evaluate(() => ({
        scale: HyperFig.state.view.scale,
        theme: HyperFig.state.theme,
      }));
      await page.click('#zoomInBtn');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale * 1.25,
        1e-9,
        '+ zooms in'
      );
      await page.click('#zoomOutBtn');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale,
        1e-9,
        '− zooms out'
      );
      await page.click('#themeBtn');
      assert(
        (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
        'Dark mode is in View'
      );
      await page.click('#themeBtn');
      assert(
        (await page.evaluate(() => HyperFig.state.theme)) === before.theme,
        'theme toggles back'
      );
      const geometry = await page.evaluate(() => {
        const canvas = document.getElementById('canvas').getBoundingClientRect(),
          x = document.getElementById('viewScrollXInput').getBoundingClientRect(),
          y = document.getElementById('viewScrollYInput').getBoundingClientRect(),
          roles = ['viewScrollXInput', 'viewScrollYInput'].map((id) => ({
            role: document.getElementById(id).getAttribute('role'),
            aria: document.getElementById(id).getAttribute('aria-orientation'),
          }));
        return {
          canvasBottom: canvas.bottom,
          xTop: x.top,
          yLeft: y.left,
          canvasRight: canvas.right,
          roles,
        };
      });
      assert(
        Math.abs(geometry.xTop - geometry.canvasBottom) < 1.01 &&
          Math.abs(geometry.yLeft - geometry.canvasRight) < 1.01 &&
          geometry.roles[0].aria === 'horizontal' &&
          geometry.roles[1].aria === 'vertical',
        'bars sit at bottom and right without covering the SVG: ' + JSON.stringify(geometry)
      );
      const pan0 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      await page.locator('#viewScrollXInput').fill('700');
      const pan1 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        pan1.cx > pan0.cx && pan1.scale === pan0.scale,
        'horizontal scrollbar changes pan, not scale'
      );
      await waitForInteraction(page);
      const thumb = Number(await page.locator('#viewScrollXInput').inputValue());
      const expectedThumb = await page.evaluate(() => {
        const [min, max] = viewScrollLimits('x');
        return (1000 * (HyperFig.state.view.cx - min)) / (max - min);
      });
      close(thumb, expectedThumb, 2, 'thumb tracks the clamped model position');
      await page.locator('#viewScrollYInput').fill('700');
      const pan2 = await page.evaluate(() => ({ ...HyperFig.state.view }));
      assert(
        pan2.cy > pan1.cy && pan2.scale === pan1.scale,
        'vertical scrollbar pans in model coordinates'
      );
      await page.locator('#viewScrollYInput').focus();
      const value0 = Number(await page.locator('#viewScrollYInput').inputValue());
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(
        (value) => document.getElementById('viewScrollYInput').value === String(value),
        value0 - 1
      );
      await page.keyboard.press('Home');
      await page.waitForFunction(() => document.getElementById('viewScrollYInput').value === '0');
      await page.keyboard.press('End');
      await waitForInteraction(page);
      const endThumb = Number(await page.locator('#viewScrollYInput').inputValue());
      const expectedEndThumb = await page.evaluate(() => {
        const [min, max] = viewScrollLimits('y');
        return (1000 * (HyperFig.state.view.cy - min)) / (max - min);
      });
      close(
        endThumb,
        expectedEndThumb,
        2,
        'End reaches the allowed pan limit rather than an empty scene'
      );
      await page.click('#fitBtn');
      await page.keyboard.press('+');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale * 1.25,
        1e-9,
        '+ works without the toolbar'
      );
      await page.keyboard.press('-');
      close(
        await page.evaluate(() => HyperFig.state.view.scale),
        before.scale,
        1e-9,
        '− works without the toolbar'
      );
      const centre = await page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0.4, 0.2));
        HyperFig.selected = new Set([o.id]);
        return o.id;
      });
      await page.click('#centreSelectionBtn');
      await page.waitForFunction(
        () => document.getElementById('message').textContent === 'Centred on selection.'
      );
      assert(
        await page.evaluate(() => !!HyperFig.state.view.motion),
        'Centre on selection is in View'
      );
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.selected.clear();
        renderCache.clear();
        HyperFig.constructPoint(H.C(-0.25, 0));
        HyperFig.constructPoint(H.C(0.25, 0));
        HyperFig.commit();
      });
      await page.click('[data-tool="bisector"]');
      const A = await page.evaluate(() => {
        const A = HyperFig.state.objects[0],
          p = toScreen(resolve(A.id).point);
        return {
          id: A.id,
          p,
          box: document.getElementById('canvas').getBoundingClientRect().toJSON(),
        };
      });
      await page.mouse.click(A.p.x + A.box.left, A.p.y + A.box.top);
      await page.waitForFunction(
        (id) =>
          [...document.querySelectorAll('[data-highlight-for]')].some(
            (e) => e.dataset.highlightFor === id && e.dataset.selectionRole === 'primary'
          ),
        A.id
      );
      const highlight = await page.evaluate(() =>
        [...document.querySelectorAll('[data-highlight-for]')].map((e) => ({
          id: e.dataset.highlightFor,
          role: e.dataset.selectionRole,
        }))
      );
      assert(
        highlight.some((x) => x.id === A.id && x.role === 'primary'),
        'first construction object remains selected with primary highlight: ' +
          JSON.stringify(highlight)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 82 Select Snap toggle, curve-intersection point and single submenu arrow', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      assert((await page.locator('#snapToggle').count()) === 1, 'one Unsnap control');
      assert(
        await page
          .locator('#snapToggle')
          .evaluate(
            (e) =>
              e.getAttribute('role') === 'switch' &&
              e.getAttribute('aria-checked') === 'false' &&
              e.getAttribute('aria-pressed') === 'false'
          ),
        'Unsnap starts unselected because snapping is enabled'
      );
      assert(
        (await page
          .locator('#snapToggle')
          .evaluate((e) => e.closest('.toolgroup').getAttribute('aria-label'))) === 'Select',
        'Unsnap belongs to the left Select group'
      );
      await page.click('#tab-settings');
      assert(
        (await page.locator('label[for="snapToggle"]').count()) === 0,
        'Snap is removed from Settings'
      );
      const made = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.selected.clear();
        HyperFig.state.view.motion = null;
        HyperFig.state.snap = true;
        const A = HyperFig.constructPoint(H.C(-0.4, 0)),
          B = HyperFig.constructPoint(H.C(0.4, 0)),
          C = HyperFig.constructPoint(H.C(0, -0.4)),
          D = HyperFig.constructPoint(H.C(0, 0.4)),
          g1 = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
          g2 = HyperFig.newObject('geodesic', { parents: [C.id, D.id] });
        HyperFig.selected = new Set();
        renderCache.clear();
        HyperFig.commit();
        HyperFig.render();
        const p = toScreen(H.C());
        return {
          p,
          box: document.getElementById('canvas').getBoundingClientRect().toJSON(),
          g1: g1.id,
          g2: g2.id,
        };
      });
      await page.click('[data-tool="point"]');
      await page.mouse.move(made.p.x + made.box.left + 2, made.p.y + made.box.top + 2);
      await page.waitForFunction(() => snapPreview?.hint?.includes('intersection of'));
      await page.mouse.click(made.p.x + made.box.left + 2, made.p.y + made.box.top + 2);
      const precise = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { ...r.point, parents: o.parents, mode: o.mode };
      });
      close(precise.x, 0, 1e-12, 'intersection x');
      close(precise.y, 0, 1e-12, 'intersection y');
      assert(
        precise.parents.length === 2 &&
          JSON.stringify([...precise.parents].sort()) ===
            JSON.stringify([made.g1, made.g2].sort()) &&
          precise.mode === 'intersection',
        'intersection point keeps both curve parents: ' + JSON.stringify(precise)
      );
      const live = await page.evaluate(() => {
        const g1 = HyperFig.state.objects.find((o) => o.type === 'geodesic'),
          g2 = HyperFig.state.objects.filter((o) => o.type === 'geodesic')[1],
          D = objectById(g2.parents[1]);
        D.x = H.Num(0.1);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.render();
        const p = HyperFig.state.objects.at(-1),
          q = resolve(p.id).point,
          expected = H.geodesicIntersection(resolve(g1.id).geo, resolve(g2.id).geo);
        return {
          q,
          expected,
          d1: H.pointToGeodesic(q, resolve(g1.id).geo).distance,
          d2: H.pointToGeodesic(q, resolve(g2.id).geo).distance,
        };
      });
      close(live.q.x, live.expected.x, 1e-12, 'intersection follows an edited curve');
      close(live.q.y, live.expected.y, 1e-12, 'intersection edited y');
      close(live.d1, 0, 1e-10, 'intersection remains on first curve');
      close(live.d2, 0, 1e-10, 'intersection remains on second curve');
      await page.click('#snapToggle');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.evaluate(() => HyperFig.state.snap === false)),
        'one click selects Unsnap'
      );
      const offset = await page.evaluate(() => {
        const p = toScreen(H.C());
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: p.x + r.left + 60, y: p.y + r.top + 40 };
      });
      await page.mouse.click(offset.x, offset.y);
      const near = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1);
        return { ...resolve(o.id).point, parents: o.parents };
      });
      assert(
        Math.abs(near.x) > 1e-4 && Math.abs(near.y) > 1e-4 && !near.parents.length,
        'off-button click creates an unsnapped native point: ' + JSON.stringify(near)
      );
      await page.click('#snapToggle');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.evaluate(() => HyperFig.state.snap === true)),
        'one further click restores snapping'
      );
      await page.click('[data-tool="select"]');
      const gid = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'geodesic');
        HyperFig.selected = new Set([g.id]);
        HyperFig.render();
        openContextMenu(innerWidth / 2, 180, [g.id]);
        return g.id;
      });
      assert(
        (await page.locator('#objectStyle').count()) === 0,
        'both default-style dropdowns are removed from Selection'
      );
      const arrows = await page
        .locator('#contextMenu [aria-haspopup="menu"] .ctx-more')
        .evaluateAll((list) => list.map((e) => e.textContent));
      assert(
        arrows.length > 0 && arrows.every((x) => x === ''),
        'the extra small black arrow is absent from submenu buttons: ' + JSON.stringify(arrows)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 83 neutral centred scrollbars, right-panel collapse and final toolbar arrangement', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const style = await page
        .locator('#viewScrollXInput')
        .evaluate((e) => getComputedStyle(e).accentColor);
      assert(
        style === 'var(--muted)' || style === 'neutral' || style === 'rgb(109, 116, 128)',
        'scrollbars use neutral styling, not accent colour: ' + style
      );
      assert(
        JSON.stringify(
          await page
            .locator('#topViewGroup>button')
            .evaluateAll((buttons) => buttons.map((b) => b.id))
        ) ===
          JSON.stringify([
            'fitBtn',
            'movePlaneBtn',
            'centreSelectionBtn',
            'zoomInBtn',
            'zoomOutBtn',
            'themeBtn',
          ]),
        'the six view controls have Dark mode last'
      );
      assert(
        (await page.locator('#tools>.toolgroup [aria-label="View"]').count()) === 0,
        'View no longer consumes a left tool group'
      );
      const history = await page.locator('#tools').evaluate((e) => ({
        first: e.firstElementChild.id,
        buttons: [...e.firstElementChild.querySelectorAll('button')].map((b) => b.id),
        captions: e.firstElementChild.querySelectorAll('.caption').length,
      }));
      assert(
        history.first === 'leftHistory' &&
          JSON.stringify(history.buttons) === '["undoBtn","redoBtn"]' &&
          history.captions === 0,
        'Undo/Redo at the left top, without a group name: ' + JSON.stringify(history)
      );
      const groups = await page.locator('#tools>.toolgroup').evaluateAll((list) =>
        list.map((e) => ({
          name: e.getAttribute('aria-label'),
          buttons: [...e.querySelectorAll('.tool')].map((b) => b.dataset.tool),
        }))
      );
      assert(
        groups.at(-1).name === 'Edit' &&
          JSON.stringify(groups.at(-1).buttons) ===
            JSON.stringify(['text', 'label', 'measure', 'delete']),
        'Edit contains the four controls: ' + JSON.stringify(groups.at(-1))
      );
      assert(
        !groups.some((g) => ['Text', 'Measure', 'Delete'].includes(g)),
        'there are no leftover Text/Measure/Delete groups'
      );
      for (const model of ['disk', 'band']) {
        await page.evaluate((model) => {
          HyperFig.state.view.model = model;
          HyperFig.state.view.cx = 0.45;
          HyperFig.state.view.cy = -0.32;
          renderCache.clear();
          HyperFig.render();
        }, model);
        await page.locator('#viewScrollXInput').fill('500');
        await page.locator('#viewScrollYInput').fill('500');
        close(
          await page.evaluate(() => HyperFig.state.view.cx),
          0,
          1e-12,
          model + ' centred horizontal origin'
        );
        close(
          await page.evaluate(() => HyperFig.state.view.cy),
          0,
          1e-12,
          model + ' centred vertical origin'
        );
        await page.waitForFunction(
          () =>
            document.getElementById('viewScrollXInput').value === '500' &&
            document.getElementById('viewScrollYInput').value === '500'
        );
        assert(
          (await page.locator('#viewScrollXInput').inputValue()) === '500' &&
            (await page.locator('#viewScrollYInput').inputValue()) === '500',
          model + ' thumbs are centred'
        );
      }
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'false',
        'right panel starts expanded'
      );
      await page.click('#sideCollapse');
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'true' &&
          (await page.locator('#side .tabpanels').isHidden()) &&
          (await page.locator('#sideCollapse').isVisible()),
        'right panel collapses but its attached tab remains visible'
      );
      assert(
        (await page.locator('#sideCollapse').getAttribute('aria-expanded')) === 'false',
        'collapsed button updates its state'
      );
      await page.hover('#sideCollapse');
      await page.waitForTimeout(450);
      assert(
        (await page.locator('#toolTip').textContent()).includes('Show right panel'),
        'visible tooltip follows the collapsed state'
      );
      await page.click('#sideCollapse');
      assert(
        (await page.locator('#app').getAttribute('data-side-collapsed')) === 'false' &&
          (await page.locator('#side .tabpanels').isVisible()),
        'right panel expands again'
      );
      assert(
        (await page.locator('#sideCollapse').getAttribute('aria-expanded')) === 'true',
        'expanded button updates its state'
      );
      await page.mouse.move(500, 400);
      await page.hover('#sideCollapse');
      await page.waitForTimeout(450);
      assert(
        (await page.locator('#toolTip').isVisible()) &&
          (await page.locator('#toolTip').textContent()).includes('Hide right panel'),
        'visible tooltip follows the expanded state'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 84 circle-geodesic intersections win on-curve snaps in disk and half-plane', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      for (const model of ['disk', 'halfplane']) {
        const made = await page.evaluate((model) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.selected = new Set();
          fr.state.view.model = model;
          fr.state.view.motion = null;
          fr.state.snap = true;
          steps = [];
          renderCache.clear();
          autoFit = true;
          fitView();
          const A = fr.constructPoint(H.C(-0.4, 0)),
            B = fr.constructPoint(H.C(0.4, 0)),
            O = fr.constructPoint(H.C()),
            g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
            circle = fr.newObject('circle', { parents: [O.id], radius: H.Num(0.5) });
          fr.commit();
          fr.render();
          const target = H.C(Math.tanh(0.25), 0),
            p = toScreen(target),
            box = document.getElementById('canvas').getBoundingClientRect().toJSON();
          return {
            target,
            g: g.id,
            circle: circle.id,
            x: p.x + box.left + 2,
            y: p.y + box.top + 2,
          };
        }, model);
        await page.click('[data-tool="point"]');
        await page.mouse.move(made.x, made.y);
        await page.waitForFunction(() => snapPreview?.hint?.includes('intersection of'));
        await page.mouse.click(made.x, made.y);
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects.at(-1),
            q = resolve(o.id).point,
            saved = saveText();
          loadScene(saved);
          const loaded = HyperFig.state.objects.at(-1),
            restored = resolve(loaded.id).point;
          return {
            q,
            restored,
            mode: o.mode,
            parents: o.parents,
            loadedMode: loaded.mode,
            loadedParents: loaded.parents,
          };
        });
        close(got.q.x, made.target.x, 1e-12, model + ' exact intersection x');
        close(got.q.y, made.target.y, 1e-12, model + ' exact intersection y');
        close(got.restored.x, made.target.x, 1e-12, model + ' restored intersection x');
        close(got.restored.y, made.target.y, 1e-12, model + ' restored intersection y');
        assert(
          got.mode === 'intersection' &&
            got.loadedMode === 'intersection' &&
            JSON.stringify([...got.parents].sort()) ===
              JSON.stringify([made.g, made.circle].sort()) &&
            JSON.stringify(got.parents) === JSON.stringify(got.loadedParents),
          model + ' circle and geodesic both remain parents: ' + JSON.stringify(got)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 84 disk and half-plane strokes and TikZ use exact circular arcs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.selected = new Set();
        fr.state.view.motion = null;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, -0.1)),
          B = fr.constructPoint(H.C(0.3, 0.4)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.35) }),
          xi = fr.constructPoint(H.C(0, 1), true),
          P = fr.constructPoint(H.C(0.1, 0.15)),
          horo = fr.newObject('horocycle', { parents: [xi.id, P.id] }),
          circle = fr.newObject('circle', { parents: [P.id], radius: H.Num(0.3) }),
          Q = fr.constructPoint(H.C(-0.3, -0.25)),
          R = fr.constructPoint(H.C(0.25, -0.2)),
          S = fr.constructPoint(H.C(0.1, 0.25)),
          polygon = fr.newObject('polygon', { parents: [Q.id, R.id, S.id] });
        fr.commit();
        fr.render();
        window.confirm = () => true;
        return { g: g.id, hc: hc.id, horo: horo.id, circle: circle.id, polygon: polygon.id };
      });
      for (const model of ['disk', 'halfplane']) {
        const out = await page.evaluate(
          ({ model, ids }) => {
            state.view.model = model;
            autoFit = true;
            fitView();
            renderCache.clear();
            HyperFig.render();
            const paths = {};
            for (const id of [ids.g, ids.hc, ids.horo, ids.circle])
              paths[id] = [
                ...document.querySelectorAll(`#sceneLayer g[data-id="${id}"] path.object`),
              ].map((e) => e.getAttribute('d'));
            const polygon = document
                .querySelector(`#sceneLayer g[data-id="${ids.polygon}"] path.object`)
                .getAttribute('d'),
              fill = document
                .querySelector(`#sceneLayer g[data-id="${ids.polygon}"] path.poly-fill`)
                .getAttribute('d');
            return {
              paths,
              polygon,
              fill,
              items: HyperFig.exportItems()
                .filter((i) => [ids.g, ids.hc, ids.horo, ids.circle].includes(i.id))
                .map((i) => ({ id: i.id, kind: i.kind })),
              tex: HyperFig.exportTikZ(),
              svg: HyperFig.exportSVG(),
            };
          },
          { model, ids }
        );
        for (const [id, branches] of Object.entries(out.paths)) {
          assert(
            branches.length && branches.every((d) => d.includes(' A') && !d.includes(' L')),
            model + ' exact arc strokes for ' + id + ': ' + JSON.stringify(branches)
          );
        }
        for (const id of [ids.horo, ids.circle])
          assert(
            out.paths[id].length === 1 && (out.paths[id][0].match(/ A/g) || []).length === 2,
            model + ' full circle uses two SVG arcs: ' + out.paths[id][0]
          );
        assert(
          out.polygon.includes(' A') && !out.polygon.includes(' L') && out.polygon === out.fill,
          model + ' polygon geodesic edges and fill use the same exact arcs'
        );
        if (model === 'halfplane') {
          assert(
            out.items.every((i) => i.kind === 'tileArc'),
            'half-plane TikZ items carry exact arcs: ' + JSON.stringify(out.items)
          );
          assert(
            (out.tex.match(/arc\[radius=/g) || []).length >= 5,
            'half-plane TikZ contains all five curve arcs'
          );
          if (latexCheck.status === 0) compileTikZ('round84-halfplane-arcs', out.tex, true);
        }
        assert(out.svg.includes(' A'), model + ' exported SVG retains arc commands');
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 85 independent Unsnap, attached inspector tab and disk centre icon', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const initial = await page.locator('#snapToggle').evaluate((e) => ({
        name: e.dataset.tip,
        label: e.getAttribute('aria-label'),
        pressed: e.getAttribute('aria-pressed'),
        paths: e.querySelectorAll('svg path').length,
        circles: e.querySelectorAll('svg circle').length,
      }));
      assert(
        initial.name === 'Unsnap' &&
          initial.label === 'Unsnap' &&
          initial.pressed === 'false' &&
          initial.paths === 2 &&
          initial.circles === 1,
        'Unsnap renders the owner-provided disconnected-point icon: ' + JSON.stringify(initial)
      );
      await page.click('[data-tool="point"]');
      await page.click('#snapToggle');
      assert(
        await page.evaluate(() => HyperFig.state.snap === false),
        'Unsnap turns snapping off with one click'
      );
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#snapToggle').evaluate((e) => e.classList.contains('active'))),
        'Unsnap stays independently selected'
      );
      await page.click('[data-tool="geodesic"]');
      assert(
        (await page.locator('button[data-tool="geodesic"]').getAttribute('aria-pressed')) ===
          'true' &&
          (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#snapToggle').evaluate((e) => e.classList.contains('active'))) &&
          (await page.evaluate(() => HyperFig.state.snap === false)),
        'choosing another tool preserves both selected states'
      );
      await page.click('#snapToggle');
      assert(
        await page.evaluate(() => HyperFig.state.snap === true),
        'snapping returns with one click'
      );
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.locator('button[data-tool="geodesic"]').getAttribute('aria-pressed')) ===
            'true',
        'Unsnap releases without changing the construction tool'
      );
      await page.click('[data-tool="polygon"]');
      assert(
        (await page.locator('#snapToggle').getAttribute('aria-pressed')) === 'false' &&
          (await page.locator('button[data-tool="polygon"]').getAttribute('aria-pressed')) ===
            'true',
        'enabled snapping survives further tool changes'
      );
      const centre = await page.locator('#centreSelectionBtn svg').evaluate((e) => ({
        outlines: e.querySelectorAll('path.st.thin').length,
        arrows: e.querySelectorAll('path.st.result').length,
        centres: e.querySelectorAll('circle.sf').length,
      }));
      assert(
        centre.outlines === 2 && centre.arrows === 2 && centre.centres === 1,
        'Centre icon renders the owner-provided disk path and arrow: ' + JSON.stringify(centre)
      );
      const tabPosition = () =>
        page.locator('#sideCollapse').evaluate((e) => {
          const t = e.getBoundingClientRect(),
            s = document.getElementById('side').getBoundingClientRect();
          return {
            parent: e.parentElement.id,
            visible: !!(t.width && t.height),
            gap: s.left - t.right,
            top: t.top - s.top,
            inside: t.left >= 0 && t.right <= innerWidth,
          };
        });
      let tab = await tabPosition();
      assert(
        tab.parent === 'side' &&
          tab.visible &&
          Math.abs(tab.gap) < 2 &&
          tab.top >= 0 &&
          tab.top < 30 &&
          tab.inside,
        'expanded panel tab sticks out at its top left: ' + JSON.stringify(tab)
      );
      await page.click('#sideCollapse');
      tab = await tabPosition();
      assert(
        tab.visible &&
          Math.abs(tab.gap) < 2 &&
          tab.inside &&
          (await page.locator('#side .tabpanels').isHidden()),
        'collapsed panel keeps the same accessible attached tab: ' + JSON.stringify(tab)
      );
      await page.click('#sideCollapse');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 86 ideal boundary point marks are not clipped in any model', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.click('[data-tool="point"]');
      for (const model of ['disk', 'klein', 'halfplane', 'band']) {
        const at = await page.evaluate((model) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.selected = new Set();
          fr.state.view.model = model;
          fr.state.view.motion = null;
          steps = [];
          renderCache.clear();
          autoFit = true;
          fitView();
          setTool('point');
          fr.render();
          const z = model === 'band' ? H.C(0, 1) : H.C(-1, 0),
            q = toScreen(z),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: q.x + r.left, y: q.y + r.top };
        }, model);
        await page.mouse.click(at.x, at.y);
        await page.waitForFunction(() => HyperFig.state.objects.length === 1);
        await page.waitForFunction(() => !!document.querySelector('#overlayLayer .point[data-id]'));
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            mark = document.querySelector(`#overlayLayer .point[data-id="${o.id}"]`),
            box = mark.getBoundingClientRect();
          return {
            ideal: o.ideal,
            abs: H.abs(r.point),
            parent: mark.parentElement.id,
            clip: mark.closest('[clip-path]')?.getAttribute('clip-path') || null,
            stroke: mark.getAttribute('stroke'),
            width: box.width,
            height: box.height,
          };
        });
        assert(
          got.ideal &&
            Math.abs(got.abs - 1) < 1e-9 &&
            got.parent === 'overlayLayer' &&
            got.clip === null &&
            got.stroke &&
            got.stroke !== 'none' &&
            got.width > 0 &&
            got.height > 0,
          model + ' full ideal point mark: ' + JSON.stringify(got)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 86 point at distance accepts a nearby geodesic pick and preserves exact distance', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.2, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, g: g.id };
      });
      await page.click('[data-tool="atDistance"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#quantity', '0.5');
      const origin = await page.evaluate(() => {
        const q = toScreen(H.C(-0.2, 0)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: q.x + r.left, y: q.y + r.top };
      });
      await page.mouse.click(origin.x, origin.y);
      assert(await page.evaluate(() => steps.length === 1), 'origin enters the construction');
      const near = await page.evaluate(() => {
        const q = toScreen(H.C(0.1, 0)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: q.x + r.left, y: q.y + r.top + 5 };
      });
      page.once('dialog', (d) => d.accept());
      await page.mouse.click(near.x, near.y);
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.mode === 'atDistance'));
      const got = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          q = resolve(o.id).point,
          A = HyperFig.state.objects[0],
          g = HyperFig.state.objects.find((x) => x.type === 'geodesic');
        return {
          mode: o.mode,
          parents: o.parents,
          distance: H.dist(A ? resolve(A.id).point : H.C(), q),
          on: H.pointToGeodesic(q, resolve(g.id).geo).distance,
          A: o.parents[0],
          g: o.parents[1],
        };
      });
      assert(
        got.mode === 'atDistance' && got.A === made.A && got.g === made.g,
        'nearby geodesic click completes the construction: ' + JSON.stringify(got)
      );
      close(got.distance, 0.5, 1e-10, 'exact hyperbolic distance');
      close(got.on, 0, 1e-10, 'constructed point is on the chosen geodesic');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 86 Backspace and Delete remove the selection with dependent objects and single undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.25, 0)),
          B = fr.constructPoint(H.C(0.3, 0.1)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] });
        fr.selected = new Set([g.id]);
        setTool('select');
        fr.commit();
        return { A: A.id, B: B.id, g: g.id };
      });
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(
          ({ A, B, g }) => !objectById(g) && !!objectById(A) && !!objectById(B),
          ids
        ),
        'Backspace deletes the selected geodesic but not its unselected endpoints'
      );
      const second = await page.evaluate(({ A, B }) => {
        const g = HyperFig.newObject('geodesic', { parents: [A, B] });
        HyperFig.selected = new Set([A]);
        HyperFig.commit();
        return g.id;
      }, ids);
      await page.keyboard.press('Delete');
      assert(
        (await page.evaluate(({ A, B }) => !objectById(A) && !!objectById(B), ids)) &&
          (await page.evaluate((id) => !objectById(id), second)),
        'Delete removes the selected point and its dependent geodesic'
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        (await page.evaluate(({ A }) => !!objectById(A), ids)) &&
          (await page.evaluate((id) => !!objectById(id), second)),
        'one undo restores the point and dependent'
      );
      await page.evaluate(({ B }) => {
        HyperFig.selected = new Set([B]);
        document.getElementById('sceneName').focus();
      }, ids);
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(({ B }) => !!objectById(B), ids),
        'Backspace in a text field never deletes scene objects'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 87 curves default to black and filtered full circles stay round', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const made = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.3, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.4) }),
          xi = fr.constructPoint(H.C(0, 1), true),
          P = fr.constructPoint(H.C(0.1, 0.1)),
          horo = fr.newObject('horocycle', { parents: [xi.id, P.id] });
        return { hc: hc.id, horo: horo.id };
      });
      const colours = await page.evaluate((ids) => {
        const r = HyperFig.resolve(ids.hc),
          hr = HyperFig.resolve(ids.horo);
        return HyperFig.exportItems()
          .filter((i) => [ids.hc, ids.horo].includes(i.id))
          .map((i) => ({
            id: i.id,
            style: i.styleName,
            defaultStyle: objectById(i.id).style,
            paint: objectPaint(objectById(i.id)).stroke,
          }));
      }, made);
      assert(
        colours.length === 2 &&
          colours.every(
            (x) => x.style === 'main' && x.defaultStyle === 'main' && x.paint === '#000000'
          ),
        'new hypercycles and horocycles are black main-style curves: ' + JSON.stringify(colours)
      );
      const round = await page.evaluate(() => {
        const fr = HyperFig,
          c = fr.constructPoint(H.C(0.55 * Math.cos(0.6), 0.55 * Math.sin(0.6))),
          circle = fr.newObject('circle', { parents: [c.id], radius: H.Num(4) });
        state.view.model = 'halfplane';
        autoFit = true;
        fitView();
        fr.selected = new Set();
        fr.render();
        const path = document.querySelector(`#sceneLayer path.object[data-id="${circle.id}"]`),
          side = circularSideFromScreenSamples(
            H.sampleCircle(resolve(circle.id).circle.center, resolve(circle.id).circle.radius, 180)
          ),
          expected = H.sub(side.c, H.sub(side.a, side.c)),
          centre = screenFromModel(side.c),
          radius = side.radius * state.view.scale,
          L = path.getTotalLength();
        let worst = 0;
        for (let i = 0; i <= 80; i++) {
          const q = path.getPointAtLength((L * i) / 80);
          worst = Math.max(worst, Math.abs(Math.hypot(q.x - centre.x, q.y - centre.y) - radius));
        }
        return {
          antipodal: H.abs(H.sub(side.mid, expected)),
          worst,
          d: path.getAttribute('d'),
          arcs: (path.getAttribute('d').match(/ A/g) || []).length,
        };
      });
      close(round.antipodal, 0, 1e-9, 'SVG midpoint is antipodal');
      assert(
        round.arcs === 2 && round.worst < 0.11,
        'every rendered point stays on the fitted circle: ' + JSON.stringify(round)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  const round104FreshEditorScene = async (page, kind) => {
    const ids = await page.evaluate((kind) => {
      const data = HyperFigApp.getScene();
      data.objects = [];
      data.nextId = 1;
      data.dirty = false;
      HyperFigApp.loadScene(JSON.stringify(data));
      if (kind === 'point') HyperFig.constructPoint(H.C(-0.5, 0));
      if (kind === 'domain') {
        const domain = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
          sideLabels: 'numbers',
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        HyperFig.selected = new Set([domain.id]);
      }
      if (kind === 'isometry') {
        const iso = HyperFig.newObject('isometry', {
          mode: 'matrix',
          label: 'Original map',
          matrix: [
            [H.Num(1), H.Num(0)],
            [H.Num(0), H.Num(1)],
          ],
          reflected: false,
        });
        HyperFig.selected = new Set([iso.id]);
      }
      const B = HyperFig.constructPoint(H.C(0.5, 0));
      HyperFig.render();
      return { target: HyperFig.state.objects[0].id, B: B.id };
    }, kind);
    await round104SettleView(page);
    return ids;
  };
  const round104ClickCanvasPoint = async (page, id) => {
    await round104SettleView(page);
    const point = await page.evaluate((id) => {
      const box = document.getElementById('canvas').getBoundingClientRect(),
        q = toScreen(resolve(id).point);
      return { x: box.left + q.x, y: box.top + q.y };
    }, id);
    await page.mouse.click(point.x, point.y);
    await page.waitForFunction((id) => selected.size === 1 && selected.has(id), id);
  };
  const round104WaitForPointInspector = async (page, id) => {
    await page.waitForFunction((id) => {
      const input = document.querySelector('#inspector > label:first-child input');
      return (
        selected.size === 1 &&
        selected.has(id) &&
        input &&
        input.value === objectById(id).label &&
        document.activeElement !== input
      );
    }, id);
  };
  test('Round 104 point-label editors commit before canvas selection and menu undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const label of ['A', 'Renamed A']) {
        const ids = await round104FreshEditorScene(page, 'point');
        await round104ClickCanvasPoint(page, ids.target);
        const field = page.locator('#inspector > label:first-child input');
        await field.waitFor({ state: 'visible' });
        if (label === 'A') await field.focus();
        else await field.fill(label);
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        assert(
          await page.evaluate(
            ([id, expected]) => objectById(id).label === expected,
            [ids.target, label]
          ),
          label === 'A'
            ? 'an untouched label remains unchanged after selecting another point'
            : 'a typed label commits to its original point before selecting another'
        );
      }
      const ids = await round104FreshEditorScene(page, 'point');
      await round104ClickCanvasPoint(page, ids.target);
      await page.locator('#inspector > label:first-child input').fill('Undo this label');
      await page.click('#menuBtn-edit');
      await page.waitForFunction(() => !document.getElementById('menuList-edit').hidden);
      await page.keyboard.press('Control+z');
      await page.waitForFunction(
        ([id]) => objectById(id).label === 'A' && selected.size === 0,
        [ids.target]
      );
      await round104WaitForRender(page);
      assert(
        /Nothing selected/.test(await page.textContent('#inspector')) &&
          !/\$?Undo this label\$?/.test(await page.textContent('#inspector')),
        'Ctrl+Z after opening Edit restores both the object and the inspector'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 104 side-number editors commit before canvas selection', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await round104FreshEditorScene(page, 'domain'),
        initial = DOMAIN.preset('bolza').sideNumbers,
        custom = initial.map((_, i) => i + 11);
      for (const expected of [initial, custom]) {
        await page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          showTab('group');
          renderGroupPanel();
          schedule();
        }, ids.target);
        const field = page.locator('#domainPanelNumbers');
        if (expected === initial) await field.focus();
        else await field.fill(expected.join(', '));
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        const edited = await page.evaluate((id) => objectById(id).sideNumbers, ids.target);
        assert(
          JSON.stringify(edited) === JSON.stringify(expected),
          'side-number focus or editing commits to the domain, never to the clicked point'
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
  test('Round 104 isometry-name editors commit before canvas selection', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await round104FreshEditorScene(page, 'isometry');
      for (const label of ['Original map', 'Renamed map']) {
        await page.click('[data-tab="isometries"]');
        await waitForInteraction(page);
        const field = page.locator(`[data-isometry-id="${ids.target}"] .isometry-name`);
        if (label === 'Original map') await field.focus();
        else await field.fill(label);
        await page.waitForFunction(
          ({ id, expected }) => {
            const input = document.querySelector(`[data-isometry-id="${id}"] .isometry-name`);
            return input && input.isConnected && input.value === expected;
          },
          { id: ids.target, expected: label }
        );
        await round104ClickCanvasPoint(page, ids.B);
        await round104WaitForPointInspector(page, ids.B);
        await page.waitForFunction(
          ([id, expected]) => objectById(id).label === expected,
          [ids.target, label]
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 104 context menus survive unchanged resize and close on a real viewport change', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const A = HyperFig.constructPoint(H.C(-0.4, 0)),
          B = HyperFig.constructPoint(H.C(0.4, 0)),
          g = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
          point = HyperFig.constructPoint(H.C(0.15, 0));
        HyperFig.selected = new Set([g.id, point.id]);
        openContextMenu(innerWidth / 2, 180, [g.id, point.id]);
        return { g: g.id, point: point.id };
      });
      await page.waitForSelector('#contextMenu [data-ctx="trim"]');
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'an unchanged viewport does not dismiss a freshly opened menu'
      );
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForFunction(() => !contextMenu);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 90 geodesic arcs extend to complete geodesics', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, -0.1)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          arc = fr.newObject('arc', { parents: [g.id, A.id, B.id] }),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.5) }),
          otherArc = fr.newObject('arc', { parents: [circle.id, A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, arc: arc.id, other: otherArc.id };
      });
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        openContextMenu(innerWidth / 2, 180, [id]);
      }, ids.arc);
      assert(
        (await page.locator('#contextMenu [data-ctx="extend"]').count()) === 1,
        'geodesic-backed arc offers Extend'
      );
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const full = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        full.type === 'geodesic' &&
          full.kind === 'geodesic' &&
          full.parents.join(',') === `${ids.A},${ids.B}`,
        'arc extends along its complete carrier: ' + JSON.stringify(full)
      );
      await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        openContextMenu(innerWidth / 2, 180, [id]);
      }, ids.other);
      assert(
        (await page.locator('#contextMenu [data-ctx="extend"]').count()) === 0,
        'arc on another kind of circle does not Extend to a geodesic'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 90/92 trim replaces geodesics and arcs, hides dependent carriers and undoes once', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          C = fr.constructPoint(H.C(0.15, 0)),
          D = fr.constructPoint(H.C(0.2, 0.3));
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, C: C.id, D: D.id };
      });
      const open = (ids) =>
        page.evaluate((ids) => {
          HyperFig.selected = new Set(ids);
          openContextMenu(innerWidth / 2, 180, ids);
        }, ids);
      await open([ids.g, ids.C]);
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'geodesic plus a point on it offers Trim'
      );
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      let first = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return {
          type: o.type,
          parents: o.parents,
          full: !!objectById('o3'),
          exports: HyperFig.exportItems().filter((i) => i.id === 'o3').length,
        };
      });
      assert(
        first.type === 'segment' &&
          first.parents.join(',') === `${ids.A},${ids.C}` &&
          !first.full &&
          first.exports === 0,
        'trim removes the residual independent geodesic: ' + JSON.stringify(first)
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          (id) => !!objectById(id) && !HyperFig.state.objects.some((o) => o.type === 'segment'),
          ids.g
        ),
        'one undo restores the original geodesic and removes the segment'
      );
      await open([ids.g, ids.C]);
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-1"]').click();
      const second = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, kind: r.kind, parents: o.parents, from: r.from, to: r.to };
      });
      assert(
        second.type === 'segment' &&
          second.kind === 'segment' &&
          second.parents.join(',') === `${ids.B},${ids.C}`,
        'second defining endpoint also trims to the selected point: ' + JSON.stringify(second)
      );
      await page.evaluate(() => HyperFig.undo());
      await open([ids.g, ids.D]);
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 0,
        'off-geodesic point does not offer Trim'
      );
      const dependent = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const C = fr.constructPoint(H.C(-0.4, 0)),
          D = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [C.id, D.id] }),
          A = fr.constructPoint(H.C(0, -0.4)),
          B = fr.constructPoint(H.C(0, 0.4)),
          h = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          E = fr.newObject('point', {
            parents: [g.id, h.id],
            mode: 'intersection',
            x: H.Num(0),
            y: H.Num(0),
          });
        fr.selected = new Set([g.id, E.id]);
        openContextMenu(innerWidth / 2, 180, [g.id, E.id]);
        return { C: C.id, E: E.id, g: g.id };
      });
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      const hidden = await page.evaluate((ids) => {
        const s = HyperFig.state.objects.at(-1);
        return {
          carrierVisible: objectById(ids.g).visible,
          dependent: resolve(ids.E).point,
          exports: HyperFig.exportItems().filter((i) => i.id === ids.g).length,
          parents: s.parents,
        };
      }, dependent);
      assert(
        hidden.carrierVisible === false &&
          hidden.dependent.x === 0 &&
          hidden.dependent.y === 0 &&
          hidden.exports === 0 &&
          hidden.parents.join(',') === `${dependent.C},${dependent.E}`,
        'dependent geodesic remains only as a hidden carrier: ' + JSON.stringify(hidden)
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate((id) => objectById(id).visible, dependent.g),
        'dependent-carrier trim is also one undo step'
      );
      const arc = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        history = [];
        future = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          carrier = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          arc = fr.newObject('arc', { parents: [carrier.id, A.id, B.id] }),
          C = fr.constructPoint(H.C(0.15, 0));
        fr.selected = new Set([arc.id, C.id]);
        openContextMenu(innerWidth / 2, 180, [arc.id, C.id]);
        return { A: A.id, B: B.id, C: C.id, carrier: carrier.id, arc: arc.id };
      });
      assert(
        (await page.locator('#contextMenu [data-ctx="trim"]').count()) === 1,
        'geodesic-backed arc offers Trim'
      );
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
      const cutArc = await page.evaluate((ids) => {
        const s = HyperFig.state.objects.at(-1);
        return {
          arcPresent: !!objectById(ids.arc),
          carrierVisible: objectById(ids.carrier).visible,
          parents: s.parents,
          type: s.type,
        };
      }, arc);
      assert(
        !cutArc.arcPresent &&
          cutArc.carrierVisible &&
          cutArc.parents.join(',') === `${arc.A},${arc.C}` &&
          cutArc.type === 'segment',
        'arc is replaced by its segment while its independent carrier remains: ' +
          JSON.stringify(cutArc)
      );
      await page.evaluate(() => HyperFig.undo());
      const arcDependent = await page.evaluate((ids) => {
        const h0 = HyperFig.constructPoint(H.C(0.15, -0.3)),
          h1 = HyperFig.constructPoint(H.C(0.15, 0.3)),
          h = HyperFig.newObject('geodesic', { parents: [h0.id, h1.id] }),
          E = HyperFig.newObject('point', {
            parents: [ids.arc, h.id],
            mode: 'intersection',
            x: H.Num(0.15),
            y: H.Num(0),
          });
        HyperFig.selected = new Set([ids.arc, E.id]);
        openContextMenu(innerWidth / 2, 180, [ids.arc, E.id]);
        return E.id;
      }, arc);
      await page.click('#contextMenu [data-ctx="trim"]');
      await page.locator('.ctx-submenu [data-ctx="trim-1"]').click();
      const hiddenArc = await page.evaluate(
        ({ arcId, eId }) => {
          const a = objectById(arcId);
          return {
            exists: !!a,
            visible: a?.visible,
            dependent: !!resolve(eId).point,
            exports: HyperFig.exportItems().filter((i) => i.id === arcId).length,
          };
        },
        { arcId: arc.arc, eId: arcDependent }
      );
      assert(
        hiddenArc.exists &&
          hiddenArc.visible === false &&
          hiddenArc.dependent &&
          hiddenArc.exports === 0,
        'dependent arc remains hidden and its intersection resolves: ' + JSON.stringify(hiddenArc)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 89 angled rays respect CCW direction, clicked side and changes of base object', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.4, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          O = fr.constructPoint(H.C());
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, g: g.id, O: O.id };
      });
      await page.click('[data-tool="ray"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.fill('#quantity', '90deg');
      const at = async (z) =>
        page.evaluate((z) => {
          const q = toScreen(z),
            r = document.getElementById('canvas').getBoundingClientRect();
          return { x: q.x + r.left, y: q.y + r.top };
        }, z);
      for (const x of [0.25, -0.25]) {
        const origin = await at({ x: 0, y: 0 });
        await page.mouse.click(origin.x, origin.y);
        const carrier = await at({ x, y: 0 });
        await page.mouse.click(carrier.x, carrier.y);
        await page.waitForFunction(() => HyperFig.state.objects.at(-1).type === 'ray');
        const got = await page.evaluate(() => {
          const o = HyperFig.state.objects.at(-1),
            r = resolve(o.id);
          return {
            mode: o.mode,
            direction: o.direction,
            from: r.from,
            to: r.to,
            angle: val(o.angle),
            carrier: o.parents[1],
            origin: o.parents[0],
          };
        });
        assert(
          got.mode === 'angleFrom' &&
            got.carrier === setup.g &&
            got.origin === 'o4' &&
            got.direction === Math.sign(x),
          'angle-defined ray retains carrier, origin and clicked orientation: ' +
            JSON.stringify(got)
        );
        close(got.from.x, 0, 1e-12, 'angled ray starts at origin');
        close(got.from.y, 0, 1e-12, 'angled ray origin y');
        close(got.to.x, 0, 1e-10, 'CCW 90 degrees is vertical');
        close(got.to.y, Math.sign(x), 1e-10, 'clicked side controls CCW direction');
        close(got.angle, Math.PI / 2, 1e-12, 'degree input stays exact');
      }
      const ray = await page.evaluate(() => {
        const base = HyperFig.state.objects.filter((o) => o.type === 'ray').at(-2),
          o = HyperFig.newObject('ray', {
            parents: [base.parents[0], base.id],
            mode: 'angleFrom',
            angle: parseAngleExpr('90deg'),
            direction: 1,
          }),
          r = resolve(o.id);
        HyperFig.commit();
        return {
          base: base.id,
          id: o.id,
          from: r.from,
          to: r.to,
          mode: o.mode,
          carrier: o.parents[1],
        };
      });
      assert(
        ray.mode === 'angleFrom' &&
          ray.carrier === ray.base &&
          Math.abs(ray.to.x + 1) < 1e-10 &&
          Math.abs(ray.to.y) < 1e-10,
        'another 90 degrees from an upward ray points left: ' + JSON.stringify(ray)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 89 context menus offer Extend and only relevant actions', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        localStorage.removeItem('hyperfig.clipboard.v1');
        const A = fr.constructPoint(H.C(-0.3, -0.1)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          s = fr.newObject('segment', { parents: [A.id, B.id] }),
          r = fr.newObject('ray', { parents: [A.id, B.id] });
        fr.commit();
        fr.render();
        return { A: A.id, B: B.id, s: s.id, r: r.id };
      });
      const menu = async (id) =>
        page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          openContextMenu(innerWidth / 2, 180, [id]);
          return [...document.querySelectorAll('#contextMenu .ctx-item')].map((e) => e.dataset.ctx);
        }, id);
      let items = await menu(ids.A);
      for (const expected of ['points'])
        assert(items.includes(expected), 'point has its relevant ' + expected + ' menu');
      for (const absent of [
        'fill',
        'extend',
        'group-selection',
        'ungroup-selection',
        'apply-isometry',
        'paste-selection',
      ])
        assert(
          !items.includes(absent),
          'point does not show ' + absent + ': ' + JSON.stringify(items)
        );
      await page.evaluate(() => closeContextMenu());
      items = await menu(ids.s);
      assert(items.includes('extend'), 'segment offers Extend');
      assert(!items.includes('points'), 'segment does not offer Points');
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const segmentGeo = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        segmentGeo.type === 'geodesic' &&
          segmentGeo.kind === 'geodesic' &&
          segmentGeo.parents.join(',') === `${ids.A},${ids.B}`,
        'Extend creates a linked complete geodesic: ' + JSON.stringify(segmentGeo)
      );
      items = await menu(ids.r);
      assert(items.includes('extend'), 'ray also offers Extend');
      await page.locator('#contextMenu [data-ctx="extend"]').click();
      const rayGeo = await page.evaluate(() => {
        const o = HyperFig.state.objects.at(-1),
          r = resolve(o.id);
        return { type: o.type, parents: o.parents, kind: r.kind, geo: r.geo };
      });
      assert(
        rayGeo.type === 'geodesic' &&
          rayGeo.kind === 'geodesic' &&
          rayGeo.parents.join(',') === `${ids.A},${ids.B}`,
        'ray extends to the same complete geodesic'
      );
      const multi = await page.evaluate(() => {
        HyperFig.selected = new Set(['o1', 'o2']);
        openContextMenu(innerWidth / 2, 180, ['o1', 'o2']);
        return [...document.querySelectorAll('#contextMenu .ctx-item')].map((e) => e.dataset.ctx);
      });
      assert(
        multi.includes('group-selection') &&
          !multi.includes('ungroup-selection') &&
          multi.includes('points'),
        'multi-selection exposes Group only when applicable: ' + JSON.stringify(multi)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Builder 2 Objects rows select and render the inspector without an exception', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => {
        HyperFig.state.theme = 'dark';
        HyperFig.syncUI();
      });
      await page.click('[data-tool="point"]');
      await page.click('#canvas', { position: { x: 450, y: 350 } });
      await page.click('#tab-objects');
      await page.locator('#objectList .obj[data-id="o1"]').click();
      await page.waitForFunction(
        () => document.querySelector('.tab[aria-selected="true"]')?.dataset.tab === 'selection'
      );
      const got = await page.evaluate(() => ({
        selected: [...HyperFig.selected],
        tab: document.querySelector('.tab[aria-selected="true"]').dataset.tab,
        controls: document.querySelectorAll('#inspector input, #inspector select').length,
      }));
      assert(
        got.selected.length === 1 &&
          got.selected[0] === 'o1' &&
          got.tab === 'selection' &&
          got.controls > 0,
        'ungrouped row opens a populated Selection inspector: ' + JSON.stringify(got)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Builder 2 wrapped length labels avoid collisions and have an independent show switch', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      const ids = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        renderCache.clear();
        const d = fr.newObject('fundamental', { preset: 'bolza', kind: 'surface', layers: 1 }),
          a = createAxisObject(d.id, 'd'),
          b = createAxisObject(d.id, 'd C b A');
        fr.selected = new Set([b.id]);
        fr.updateInspector();
        fr.commit();
        fr.render();
        return { a: a.id, b: b.id };
      });
      const before = await page.evaluate((ids) => {
        const a = objectById(ids.a),
          b = objectById(ids.b),
          pa = wrappedLengthLabelPoint(a, resolve(a.id)),
          pb = wrappedLengthLabelPoint(b, resolve(b.id)),
          items = HyperFig.exportItems().filter((i) => i.id.endsWith('-length')),
          tex = HyperFig.exportTikZ(),
          svg = ((window.confirm = () => true), HyperFig.exportSVG());
        return {
          pa,
          pb,
          items,
          tex,
          svg,
          scale: HyperFig.state.view.scale,
          control: !!document.getElementById('wrappedShowLength'),
        };
      }, ids);
      assert(
        before.control &&
          before.pa.y > before.pb.y &&
          (before.pa.y - before.pb.y) * before.scale >= 17,
        'canvas labels are one line apart: ' + JSON.stringify([before.pa, before.pb])
      );
      assert(
        before.items.length === 2 &&
          before.items[0].point.y > before.items[1].point.y &&
          Math.abs(before.items[0].point.y - before.items[1].point.y) > 0.15,
        'TikZ anchors are staggered: ' + JSON.stringify(before.items.map((i) => i.point))
      );
      assert(
        before.tex.includes('L = 3.06') &&
          before.tex.includes('L = 4.90') &&
          before.svg.includes('3.06') &&
          before.svg.includes('4.90'),
        'both original lengths are exported'
      );
      if (latexCheck.status === 0) compileTikZ('builder2-wrapped-labels', before.tex, true);
      await page.click('[data-tab="group"]');
      await page.click('#wrappedShowLength');
      const hidden = await page.evaluate(() =>
        HyperFig.exportItems()
          .filter((i) => i.id.endsWith('-length'))
          .map((i) => i.id)
      );
      assert(
        hidden.length === 1 && hidden[0] === ids.a + '-length',
        'Show length hides only the selected wrapped label: ' + JSON.stringify(hidden)
      );
      await page.click('#wrappedShowLength');
      assert(
        await page.evaluate(
          () => HyperFig.exportItems().filter((i) => i.id.endsWith('-length')).length === 2
        ),
        'second click restores the length'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 88 Abandon and close preserve new drawing while clearing the old autosave', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 800 });
      for (const control of ['startNewAutosave', 'closeAutosaveBanner']) {
        await page.evaluate(() => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.selected = new Set();
          renderCache.clear();
          fr.constructPoint(H.C(0.12, 0.08));
          fr.commit();
        });
        await waitAutosave(page, (r) => r && JSON.parse(r.scene).objects.length === 1);
        await page.reload();
        await page.waitForSelector('#autosaveBanner', { state: 'visible' });
        assert(
          (await page.locator('#startNewAutosave').textContent()) === 'Abandon',
          'old Start new action is renamed'
        );
        await page.click('[data-tool="point"]');
        await page.click('#canvas', { position: { x: 430, y: 390 } });
        const before = await page.evaluate(() => saveText());
        assert(
          JSON.parse(before).objects.length === 1,
          'a new point exists before dismissing the recovery offer'
        );
        await page.click('#' + control);
        assert(
          await page.evaluate(() => HyperFig.state.objects.length === 1),
          'drawing is preserved by ' + control
        );
        assert(
          await page.evaluate((before) => saveText() === before, before),
          'scene JSON is unchanged by ' + control
        );
        assert(await page.locator('#autosaveBanner').isHidden(), 'banner closes after ' + control);
        await waitAutosave(page, (r) => !r);
      }
      const close = await page
        .locator('#closeAutosaveBanner')
        .evaluate((e) => ({ label: e.getAttribute('aria-label'), text: e.textContent }));
      assert(
        close.label === 'Abandon autosave and close' && close.text === '×',
        'small close control has an explicit accessible action name: ' + JSON.stringify(close)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 75 preset tilings are group-invariant and alignment repairs a misaligned stored scene', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          p: 7,
          q: 3,
          n: 14,
          angle: Math.PI / 7,
          misalign: Math.PI / 14,
          alignedRotation: 0,
        },
        {
          preset: 'bolza',
          p: 8,
          q: 3,
          n: 8,
          angle: Math.PI / 8,
          misalign: 0,
          alignedRotation: Math.PI / 8,
        },
      ]) {
        await page.evaluate(
          ({ preset, p, q }) => {
            renderCache.clear();
            history = [];
            future = [];
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            HyperFig.state.view.motion = null;
            HyperFig.selected = new Set();
            const domain = HyperFig.newObject('fundamental', {
                preset,
                kind: 'surface',
                layers: 1,
                sideLabels: 'numbers',
              }),
              tiling = HyperFig.newObject('tessellation', {
                p,
                q,
                layers: 2,
                clipId: domain.id,
                fillDomain: true,
              });
            HyperFig.selected = new Set([tiling.id]);
            HyperFig.commit();
            HyperFig.render();
          },
          { preset: cfg.preset, p: cfg.p, q: cfg.q }
        );
        const initial = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            d = resolve(o.clipId),
            r = resolve(o.id),
            check = tilingGroupCheck(o),
            vertices = r.tessellation.polygons[0],
            direction = (z) => Math.atan2(z.y, z.x),
            separation = Math.max(
              ...vertices.map((z) =>
                Math.min(
                  ...d.domain.map((v) => {
                    const a = direction(z) - direction(v);
                    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
                  })
                )
              )
            );
          return {
            check,
            warning: document.getElementById('tilingGroupWarning')?.textContent || '',
            separation,
            count: r.tessellation.polygons.length,
            rotation: tilingRotation(o, d.domain).angle,
          };
        });
        assert(
          initial.check.applicable && initial.check.valid && initial.check.error < 1e-9,
          cfg.preset + ' default invariance: ' + JSON.stringify(initial)
        );
        assert(
          initial.separation < 1e-10,
          cfg.preset + ' tile vertices do not point at domain vertices: ' + initial.separation
        );
        assert(!initial.warning, cfg.preset + ' default must not warn');
        assert(
          Math.abs(Math.abs(initial.rotation) - cfg.angle) < 1e-12,
          cfg.preset + ' preset rotation'
        );
        await page.evaluate((misalign) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            before = HyperFig.snapshot();
          o.rotation = misalign;
          HyperFig.commit(before);
          HyperFig.render();
        }, cfg.misalign);
        await page.waitForFunction(() => !!document.getElementById('tilingGroupWarning'));
        const bad = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation');
          return {
            check: tilingGroupCheck(o),
            warning: document.getElementById('tilingGroupWarning').textContent,
            button: document.getElementById('alignTilingGroup')?.textContent,
          };
        });
        assert(
          !bad.check.valid &&
            bad.check.error > 1e-9 &&
            /the tiling is not invariant under side pairing \d+: tiles will not match across glued sides/.test(
              bad.warning
            ) &&
            bad.button === 'Align tiling to the group',
          cfg.preset + ' misalignment warning: ' + JSON.stringify(bad)
        );
        await page.click('[data-tab="group"]');
        await page.click('#alignTilingGroup');
        await page.waitForFunction(() => !document.getElementById('tilingGroupWarning'));
        const aligned = await page.evaluate(() => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            saved = saveText(),
            check = tilingGroupCheck(o);
          loadScene(saved);
          const loaded = HyperFig.state.objects.find((o) => o.type === 'tessellation');
          return {
            check,
            reloaded: tilingGroupCheck(loaded),
            rotation: loaded.rotation,
            centre: loaded.rotationCentre,
          };
        });
        assert(
          aligned.check.valid &&
            aligned.check.error < 1e-9 &&
            aligned.reloaded.valid &&
            aligned.reloaded.error < 1e-9 &&
            Math.abs(aligned.rotation - cfg.alignedRotation) < 1e-12,
          cfg.preset + ' alignment and persistence: ' + JSON.stringify(aligned)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 74 paper side numbering is editable without changing pairings and survives scene JSON', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        { preset: 'klein', numbers: [5, 3, 6, 4, 7, 5, 1, 6, 2, 7, 3, 1, 4, 2] },
        { preset: 'bolza', numbers: [3, 4, 1, 2, 3, 4, 1, 2] },
      ]) {
        await page.evaluate((cfg) => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          setToolOptionsOpen(true);
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset: cfg.preset,
            kind: 'surface',
            layers: 1,
            sideLabels: 'numbers',
            sideNumbers: HyperDomain.preset(cfg.preset).sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, cfg);
        await page.waitForFunction(() =>
          HyperFig.state.objects.some((o) => o.type === 'fundamental')
        );
        const initial = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            labels = domainSideLabelData(o, r)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            pairs = r.pairs.map((p) => ({
              source: p.source,
              target: p.target,
              reflected: p.reflected,
              map: p.map,
            }));
          return {
            stored: o.sideNumbers,
            resolved: r.sideNumbers,
            labels,
            pairs: JSON.stringify(pairs),
          };
        });
        assert(
          JSON.stringify(initial.stored) === JSON.stringify(cfg.numbers) &&
            JSON.stringify(initial.resolved) === JSON.stringify(cfg.numbers) &&
            JSON.stringify(initial.labels) === JSON.stringify(cfg.numbers.map(String)),
          cfg.preset + ' paper numbering: ' + JSON.stringify(initial)
        );
        await page.click('[data-tab="group"]');
        await round104SettleView(page);
        await page.selectOption('#domainPanelLabels', 'letters');
        await page.waitForFunction((expected) => {
          const o = HyperFig.state.objects[0];
          return (
            domainSideLabelData(o, resolve(o.id)).filter((x) => x.text.includes('⁻¹')).length ===
            expected
          );
        }, cfg.numbers.length / 2);
        const letters = await page.evaluate(() => {
          const o = HyperFig.state.objects[0];
          return domainSideLabelData(o, resolve(o.id))
            .sort((a, b) => a.side - b.side)
            .map((x) => x.text);
        });
        assert(
          letters.filter((x) => x.includes('⁻¹')).length === cfg.numbers.length / 2,
          cfg.preset + ' inverse labels before numbering edit'
        );
        const custom = cfg.numbers.map((_, i) => i + 11);
        await page.selectOption('#domainPanelLabels', 'numbers');
        await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'numbers');
        await page.fill('#domainPanelNumbers', custom.join(', '));
        await page.waitForFunction((expected) => {
          const input = document.getElementById('domainPanelNumbers');
          return document.activeElement === input && input.value === expected;
        }, custom.join(', '));
        await page.evaluate(() => blurPanelEditors());
        await page.waitForFunction(
          (expected) =>
            JSON.stringify(HyperFig.state.objects[0].sideNumbers) === JSON.stringify(expected),
          custom
        );
        await page.selectOption('#domainPanelLabels', 'letters');
        const editedLetters = await page.evaluate(() => {
          const o = HyperFig.state.objects[0];
          return domainSideLabelData(o, resolve(o.id))
            .sort((a, b) => a.side - b.side)
            .map((x) => x.text);
        });
        assert(
          JSON.stringify(editedLetters) === JSON.stringify(letters),
          cfg.preset + ' numbering edit changed generator or inverse labels'
        );
        await page.selectOption('#domainPanelLabels', 'numbers');
        const edited = await page.evaluate(() => {
          const o = HyperFig.state.objects[0],
            r = resolve(o.id),
            pairs = r.pairs.map((p) => ({
              source: p.source,
              target: p.target,
              reflected: p.reflected,
              map: p.map,
            }));
          return {
            pairs: JSON.stringify(pairs),
            labels: domainSideLabelData(o, r)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            saved: saveText(),
          };
        });
        assert(
          edited.pairs === initial.pairs,
          cfg.preset + ' numbering edit changed a side-pairing matrix'
        );
        assert(
          JSON.stringify(edited.labels) === JSON.stringify(custom.map(String)),
          cfg.preset + ' custom labels'
        );
        const loaded = await page.evaluate((saved) => {
          loadScene(saved);
          const o = HyperFig.state.objects[0];
          HyperFig.selected = new Set([o.id]);
          HyperFig.updateInspector();
          return {
            stored: o.sideNumbers,
            resolved: resolve(o.id).sideNumbers,
            field: document.getElementById('domainPanelNumbers').value,
          };
        }, edited.saved);
        assert(
          JSON.stringify(loaded.stored) === JSON.stringify(custom) &&
            JSON.stringify(loaded.resolved) === JSON.stringify(custom) &&
            loaded.field === custom.join(', '),
          cfg.preset + ' numbering save/load: ' + JSON.stringify(loaded)
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 93 custom LaTeX packages and macros reach every TikZ route and compile', () => {
    const latex = {
      preamble: '\\usepackage{amssymb}',
      macros: '\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}',
    };
    const items = [
        {
          id: 'label',
          kind: 'label',
          point: C(),
          text: '$\\Lsys\\in\\mathbb{S}$',
          comment: 'custom macro',
        },
      ],
      tex = context.tikzExportSources(items, 'disk', 'paper', {
        output: 'standalone',
        macros: 'inline',
        size: 'natural',
        latex,
      }).tex;
    assert(
      tex.includes('\\usepackage{amssymb}') &&
        tex.includes('\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}') &&
        tex.includes('$\\Lsys\\in\\mathbb{S}$'),
      'standalone carries package, macro definition and use'
    );
    const pkg = context.tikzExportSources(items, 'disk', 'paper', {
      output: 'standalone',
      macros: 'sty',
      size: 'natural',
      latex,
    });
    assert(
      pkg.sty.includes('\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}') &&
        pkg.tex.includes('\\usepackage{amssymb}'),
      'separate hyperfig.sty retains macros and document packages'
    );
    if (latexCheck.status === 0) {
      compileTikZ('round93-custom-latex', tex, true);
      const text = spawnSync(
        'pdftotext',
        [path.join(root, '.scratch', 'round93-custom-latex.pdf'), '-'],
        { encoding: 'utf8' }
      );
      assert(
        text.status === 0 && /Lsys|L\s*sys/.test(text.stdout),
        'compiled PDF contains the expanded macro value: ' + text.stdout
      );
    }
  });

  test('Round 93 persistent defaults, export/import/reset and scene LaTeX isolation', async () => {
    const { browser, page, errors } = await launch();
    const change = async (id, type = 'fill', value) => {
      const loc = page.locator('#' + id);
      if (type === 'select') await loc.selectOption(value);
      else if (type === 'check') {
        if (value) await loc.check();
        else await loc.uncheck();
      } else {
        await loc.fill(value);
        await loc.press('Tab');
      }
    };
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.click('#tab-settings');
      const baseline = await page.evaluate(() => {
        localStorage.removeItem(EXPORT_PREFS_KEY);
        localStorage.removeItem(TIKZ_PREFS_KEY);
        return JSON.stringify({ styles: state.styles, latex: currentLatex() });
      });
      for (const [id, value] of Object.entries({
        prefModel: 'klein',
        prefTheme: 'dark',
        prefAngleUnit: 'degrees',
        prefExportOutput: 'picture',
        prefExportMacros: 'sty',
        prefExportSize: 'width',
        prefPointShape: 'square',
      }))
        await change(id, 'select', value);
      for (const [id, value] of Object.entries({
        prefDecimals: '4',
        prefPointSize: '4.5',
        prefWidth: '1.1',
        prefLabelSize: '16',
        prefMainColour: '#123456',
        prefAccentColour: '#a01020',
        prefMeasureColour: '#ff00aa',
        prefExportWidth: '7cm',
        prefExportMargin: '3mm',
        prefSvgMargin: '10',
        latexPreamble: '\\usepackage{amssymb}',
        latexMacros: '\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}',
      }))
        await change(id, 'fill', value);
      for (const id of ['prefSnap', 'prefAutosave', 'prefExportBoundary'])
        await change(id, 'check', false);
      const controlled = await page.evaluate(() => ({
        saved: JSON.parse(localStorage.getItem(APP_SETTINGS_KEY)),
        unchanged: JSON.stringify({ styles: state.styles, latex: currentLatex() }),
        exportPrefs,
        tikzPrefs,
      }));
      assert(
        controlled.saved.model === 'klein' &&
          controlled.saved.autosave === false &&
          controlled.saved.style.width === 1.1 &&
          controlled.saved.export.output === 'picture' &&
          controlled.saved.latex.macros.includes('\\Lsys'),
        'all controls write persistent global settings: ' + JSON.stringify(controlled.saved)
      );
      assert(
        controlled.unchanged === baseline,
        'editing global defaults does not change current scene styles or macros'
      );
      assert(
        controlled.exportPrefs.boundary === false &&
          controlled.exportPrefs.margin === '3mm' &&
          controlled.exportPrefs.svgMarginPx === 10 &&
          controlled.tikzPrefs.output === 'picture' &&
          controlled.tikzPrefs.macros === 'sty' &&
          controlled.tikzPrefs.size === 'width' &&
          controlled.tikzPrefs.width === '7cm',
        'new export defaults replace older export-local preferences'
      );
      await page.evaluate(() => openTikZExport());
      const choices = await page.evaluate(() =>
        Object.fromEntries(
          ['tikzOutput', 'tikzMacros', 'tikzSize', 'tikzWidth', 'tikzMargin'].map((id) => [
            id,
            document.getElementById(id).value,
          ])
        )
      );
      await page.evaluate(() => document.getElementById('tikzExportDialog').close());
      assert(
        JSON.stringify(choices) ===
          JSON.stringify({
            tikzOutput: 'picture',
            tikzMacros: 'sty',
            tikzSize: 'width',
            tikzWidth: '7cm',
            tikzMargin: '3mm',
          }),
        JSON.stringify(choices)
      );
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#exportAppSettings'),
      ]);
      const exported = path.join(root, '.scratch', 'round93-settings-export.json');
      await download.saveAs(exported);
      const fromFile = JSON.parse(fs.readFileSync(exported, 'utf8'));
      assert(
        fromFile.latex.macros === controlled.saved.latex.macros && fromFile.export.width === '7cm',
        'Export settings writes the stored global JSON'
      );
      await page.reload();
      await page.waitForFunction(
        () => window.HyperFig && appSettings.export.width === '7cm' && state.view.model === 'klein'
      );
      const reloaded = await page.evaluate(() => ({
        model: state.view.model,
        theme: state.theme,
        angle: state.angleUnit,
        decimals: state.decimals,
        snap: state.snap,
        autosave: appSettings.autosave,
        styles: state.styles,
        latex: currentLatex(),
        tex: HyperFig.exportTikZ(),
      }));
      assert(
        reloaded.model === 'klein' &&
          reloaded.theme === 'dark' &&
          reloaded.angle === 'degrees' &&
          reloaded.decimals === 4 &&
          !reloaded.snap &&
          !reloaded.autosave,
        'new scene reads display and editing defaults after reload'
      );
      assert(
        reloaded.styles.styles.main.color === '#123456' &&
          reloaded.styles.styles.main.width === 1.1 &&
          reloaded.styles.styles.main.pointSize === 4.5 &&
          reloaded.styles.styles.main.pointShape === 'square',
        'new scene receives global styles'
      );
      assert(
        reloaded.latex.preamble.includes('amssymb') &&
          reloaded.latex.macros.includes('\\Lsys') &&
          reloaded.tex.includes('\\usepackage{amssymb}') &&
          reloaded.tex.includes('\\newcommand{\\Lsys}'),
        'ordinary TikZ export uses scene macros and preamble'
      );
      const macro = await page.evaluate(() => ({
        good: katexRender('\\Lsys', false),
        warning: document.getElementById('latexMacroWarning').textContent,
      }));
      assert(
        !macro.good.warning && !macro.warning,
        'new-scene macros render in KaTeX and supported syntax has no warning'
      );
      await page.click('#tab-settings');
      await change('latexMacros', 'fill', '\\newcommand{\\Other}{X}');
      const isolation = await page.evaluate(() => {
        const saved = saveText(),
          original = currentLatex().macros;
        startNewAutosave();
        const fresh = currentLatex().macros;
        loadScene(saved);
        return {
          original,
          fresh,
          loaded: currentLatex().macros,
          good: katexRender('\\Lsys', false).warning,
          other: katexRender('\\Other', false).warning,
        };
      });
      assert(
        isolation.original.includes('\\Lsys') &&
          isolation.fresh.includes('\\Other') &&
          !isolation.fresh.includes('\\Lsys') &&
          isolation.loaded.includes('\\Lsys'),
        JSON.stringify(isolation)
      );
      assert(
        !isolation.good && !!isolation.other,
        'loaded scene retains old macros instead of adopting changed globals'
      );
      await page.click('#resetAppSettings');
      const reset = await page.evaluate(() => ({
        app: appSettings,
        exportPrefs,
        tikzPrefs,
        scene: currentLatex(),
      }));
      assert(
        reset.app.model === 'disk' &&
          reset.app.autosave &&
          reset.app.style.width === 0.6 &&
          reset.app.export.output === 'standalone' &&
          reset.exportPrefs.boundary &&
          reset.tikzPrefs.output === 'standalone' &&
          reset.scene.macros.includes('\\Lsys'),
        'reset restores globals and export choices but does not alter the open scene: ' +
          JSON.stringify(reset)
      );
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.click('#importAppSettings'),
      ]);
      await chooser.setFiles(exported);
      await page.waitForFunction(
        () => appSettings.export.width === '7cm' && appSettings.latex.macros.includes('\\Lsys')
      );
      const imported = await page.evaluate(() =>
        JSON.parse(localStorage.getItem(APP_SETTINGS_KEY))
      );
      assert(
        imported.export.output === 'picture' &&
          imported.style.main === '#123456' &&
          imported.export.margin === '3mm',
        'Import settings restores complete JSON to persistent globals'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 94 labelled GTRI diagrams cover every type and link matching fields in both apps', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="generalizedTriangle"]');
      const rows = [];
      for (const name of await page.evaluate(() => GTRI.patterns.map((p) => p.name)))
        for (const crossed of [false, true]) {
          const p = await page.evaluate((name) => GTRI.patterns.find((p) => p.name === name), name);
          if (crossed && !p.crossable) continue;
          rows.push(
            await page.evaluate(
              ([name, crossed]) => {
                const d = GTRIDiagram.data(name, crossed),
                  svg = GTRIDiagram.svg(name, crossed);
                return {
                  name: (crossed ? '×' : '') + name,
                  types: [...name],
                  marks: d.marks.map((m) => m.kind),
                  names: d.features.map((f) => f.name),
                  finite: d.f.detG < 0,
                  crossings: d.f.crossings,
                  angles: (svg.match(/gtri-angle/g) || []).length,
                  cusps: (svg.match(/gtri-cusp/g) || []).length,
                  dashes: (svg.match(/stroke-dasharray="4 2.7"/g) || []).length,
                };
              },
              [name, crossed]
            )
          );
        }
      assert(rows.length === 16, '16 plain/crossed figures, including all ten named patterns');
      for (const row of rows) {
        assert(
          row.name && row.names.join('') === 'αβγabc',
          'labels match quantity fields: ' + row.name
        );
        assert(row.finite, 'engine figure is realizable: ' + row.name);
        assert(
          row.marks.filter((x) => x === 'side').length === 3,
          'three side labels: ' + row.name
        );
        const vertexTypes = row.name.replace('×', '').slice(0, 3);
        assert(
          row.angles === vertexTypes.split('').filter((x) => x === 'I').length,
          'angle arcs: ' + row.name
        );
        assert(
          row.cusps === vertexTypes.split('').filter((x) => x === 'A').length,
          'ideal cusps: ' + row.name
        );
        assert(
          row.dashes === vertexTypes.split('').filter((x) => x === 'U').length,
          'dashed perpendiculars: ' + row.name
        );
        if (row.name.startsWith('×'))
          assert(row.crossings.some(Boolean), 'genuine crossing: ' + row.name);
      }
      const shown = await page.evaluate(() =>
        GTRI_VARIANTS.map((v) => {
          gtriChooseVariant(v);
          return {
            variant: v,
            pattern: document.getElementById('gtDiagram').dataset.pattern,
            labels: [...document.querySelectorAll('#gtDiagram [data-gd-label]')].map(
              (x) => x.dataset.mathText || x.textContent
            ),
            fields: [...document.querySelectorAll('#gtFields label')]
              .filter((x) => getComputedStyle(x).display !== 'none')
              .map((x) => x.querySelector('input').dataset.gdFeature),
          };
        })
      );
      for (const row of shown) {
        assert(
          row.pattern === row.variant,
          'every picker variant shows its engine diagram: ' + JSON.stringify(row)
        );
        assert(
          row.labels.length === 6 && row.fields.every((x) => row.labels.includes(x)),
          'each visible field is explicit in its diagram: ' + JSON.stringify(row)
        );
      }
      await page.evaluate(() => gtriChooseVariant('IUU'));
      await page.hover('#gtQ0');
      assert(
        (await page.locator('#gtDiagram').getAttribute('data-active-feature')) === 'α',
        'field hover highlights diagram feature'
      );
      await page.locator('#gtDiagram [data-gd-label="α"]').first().hover();
      assert(
        (await page.locator('#gtQ0').getAttribute('data-highlighted')) === 'true',
        'diagram hover highlights its field'
      );
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(
        () => document.querySelector('#gtriPanelDiagram [data-gd-label]') !== null
      );
      await page.hover('#q0');
      assert(
        (await page.locator('#gtriPanelDiagram').getAttribute('data-active-feature')) === 'α',
        'HyperTrig field hover'
      );
      await page.locator('#gtriPanelDiagram [data-gd-label="α"]').first().hover();
      assert(
        (await page.locator('#q0').getAttribute('data-highlighted')) === 'true',
        'HyperTrig diagram-to-field hover'
      );
      const sz = await page.locator('#gtriPanelDiagram').boundingBox();
      assert(
        sz.width >= 140 && sz.width <= 190,
        'readable approximately 160 px layout: ' + JSON.stringify(sz)
      );
      await page.fill('#q0', '0');
      await page.press('#q0', 'Tab');
      assert(
        (await page.locator('#gtriPanelDiagram').getAttribute('data-pattern')) === 'AUU',
        'ideal field changes the diagram to its internal type'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 94 Place at centre works in every model and undoes once without preview leakage', async () => {
    const { browser, page, errors } = await launch();
    const mean = (points) => ({
      x: points.reduce((s, q) => s + q.x, 0) / points.length,
      y: points.reduce((s, q) => s + q.y, 0) / points.length,
    });
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      let cases = 0;
      for (const model of ['disk', 'klein', 'halfplane', 'band'])
        for (const kind of ['tessellation', 'triangleTiling', 'domainSurface', 'coordinateGrid']) {
          await page.evaluate(() => {
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            history = [];
            future = [];
            renderCache.clear();
            HyperFig.selected = new Set();
            HyperFig.state.view.motion = null;
            syncUI();
            HyperFig.render();
          });
          await page.click(`[data-model="${model}"]`);
          let button;
          if (kind.startsWith('domain')) {
            await page.click('[data-tool="fundamental"]');
            await page.selectOption('#domainPreset', 'known');
            button = 'domainPlaceCentre';
          } else {
            if (kind === 'tessellation' || kind === 'triangleTiling') {
              await page.click('[data-tool="tiling"]');
              await page.click(
                kind === 'tessellation' ? '#tilingTessellationMode' : '#tilingTrianglesMode'
              );
            } else await page.click(`[data-tool="${kind}"]`);
            button =
              kind === 'tessellation'
                ? 'tessPlaceCentre'
                : kind === 'triangleTiling'
                  ? 'triPlaceCentre'
                  : 'gridPlaceCentre';
            if (kind === 'coordinateGrid') await page.selectOption('#gridMode', 'polar');
          }
          await page.waitForFunction(
            () => document.querySelector('[data-placement-ghost] path'),
            null,
            { timeout: 5000 }
          );
          const preview = await page.evaluate(() => ({
            ids: HyperFig.state.objects.map((o) => o.id),
            next: HyperFig.state.nextId,
            ghost: document.querySelectorAll('[data-placement-ghost] path').length,
          }));
          assert(
            preview.ids.length === 0 && preview.next === 1,
            'hover made no object or changed nextId: ' + JSON.stringify(preview)
          );
          assert(preview.ghost > 0, kind + ' has a ghost in ' + model);
          await page.click(`#${button}`);
          await page.waitForFunction(() => HyperFig.state.objects.length > 0);
          const result = await page.evaluate((kind) => {
            const os = HyperFig.state.objects,
              o = os.at(-1),
              r = resolve(o.id);
            if (kind === 'coordinateGrid')
              return { kind: o.type, points: [pointValue(os[0])], history: history.length };
            const points =
              r.kind === 'tessellation'
                ? r.tessellation.polygons[0]
                : r.kind === 'triangleTiling'
                  ? r.kind === 'triangleTiling' && r.tiling
                    ? r.tiling.polygons[0].points
                    : r.polygons[0]
                  : r.kind === 'domain'
                    ? r.domain
                    : [];
            return { kind: o.type, result: r.kind, points, history: history.length };
          }, kind);
          assert(result.history === 1, 'one snapshot for ' + kind + ' in ' + model);
          const centre = mean(result.points);
          assert(
            centre && Math.abs(centre.x) < 2e-8 && Math.abs(centre.y) < 2e-8,
            `${model} ${kind} is centred: ${JSON.stringify(centre)}`
          );
          await page.keyboard.press('Control+z');
          assert(
            await page.evaluate(
              () =>
                HyperFig.state.objects.length === 0 &&
                HyperFig.state.nextId === 1 &&
                history.length === 0
            ),
            model + ' ' + kind + ' is one undo, including any centre point'
          );
          cases++;
        }
      assert(cases === 16, 'four tool workflows in all four models');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 95 sources, Advanced options and style-only Selection are explicit', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      assert(
        JSON.stringify(await page.locator('#domainPreset option').allTextContents()) ===
          JSON.stringify(['Known surface', 'Glue my own polygon'])
      );
      await page.selectOption('#domainPreset', 'known');
      assert(
        (await page.isVisible('#triangleSurfaceFields')) &&
          !(await page.isVisible('#domainCustomGuide')) &&
          !(await page.isVisible('#domainPqrFields'))
      );
      await page.selectOption('#knownFamily', 'regularPolygon');
      assert(
        (await page.isVisible('#regularPolygonFields')) &&
          !(await page.isVisible('#triangleChoiceFields'))
      );
      await page.selectOption('#domainPreset', 'custom');
      assert(
        !(await page.isVisible('#domainCustomGuide')) &&
          !(await page.isVisible('#triangleSurfaceFields')),
        'custom-pairing controls are collapsed under Advanced'
      );
      await page.locator('#domainAdvanced summary').click();
      assert(
        await page.isVisible('#domainCustomGuide'),
        'Advanced reveals custom-pairing controls'
      );
      await page.selectOption('#domainKind', 'saved');
      assert(
        (await page.isVisible('#domainSavedRow')) &&
          (await page.evaluate(
            () =>
              document.querySelector('#domainSavedRow').closest('details').id === 'domainAdvanced'
          ))
      );
      assert(
        (await page.locator('#domainPqrFields, #domainRLabel').count()) === 0,
        'the removed reflection parameter controls are gone from new scenes'
      );
      assert(
        await page.evaluate(
          () =>
            TAB_IDS.includes('group') &&
            document.querySelector('[data-panel="group"]') &&
            TOOLS.find((t) => t[0] === 'fundamental')[1] === 'Group action' &&
            ICONS.fundamental
        )
      );
      await page.click('[data-tab="group"]');
      assert(
        await page.evaluate(
          () =>
            !!document.querySelector('#groupPanel') &&
            !document.querySelector('#inspector #groupWordInput') &&
            !document.querySelector('#inspector #clipToDomain') &&
            !document.querySelector('#inspector #createOrbit')
        )
      );
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'fundamental')
      );
      const domainId = await page.evaluate(
        () => HyperFig.state.objects.find((o) => o.type === 'fundamental').id
      );
      await page.click('[data-tab="group"]');
      await page.selectOption('#groupDomainPicker', domainId);
      await page.selectOption('#domainPanelLabels', 'letters');
      await round104SettleView(page);
      await page.locator('[data-group-letter="a"]').first().click();
      assert(
        (await page.locator('#groupWordInput').inputValue()).endsWith(' a'),
        'clicking a side letter inserts it into the axis word'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 95 custom gluing guides and edits real side pairs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        renderCache.clear();
        const pts = HyperDomain.preset('bolza').points,
          ids = pts.map((z) => HyperFig.constructPoint(z, false, true).id),
          poly = HyperFig.newObject('polygon', { parents: ids });
        HyperFig.selected = new Set([poly.id]);
        setToolOptionsOpen(true);
        HyperFig.commit();
      });
      await page.waitForTimeout(500);
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'custom');
      const side = async (i) => {
        const at = await page.evaluate((i) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'polygon'),
            r = resolve(o.id),
            a = r.points[i],
            b = r.points[(i + 1) % r.points.length];
          return toScreen(H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24)[12]);
        }, i);
        await page.locator('#canvas').click({ position: at });
        await page.waitForTimeout(160);
      };
      await side(0);
      assert((await page.locator('#domainStatus').textContent()).includes('Side a = 1'));
      await side(4);
      await page.waitForFunction(() => document.querySelectorAll('[data-glue-arrow]').length === 2);
      let report = await page.evaluate(() => ({
        pair: HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs[0],
        dashed: document.querySelectorAll('[data-glue-unpaired="true"]').length,
        status: document.getElementById('domainStatus').textContent,
      }));
      assert(
        report.pair.source === 0 &&
          report.pair.target === 4 &&
          report.pair.reflected &&
          report.dashed === 6 &&
          /1 pairs; 6 unpaired sides/.test(report.status),
        'colours, free-side counts and side a/b workflow'
      );
      await page.locator('[data-glue-arrow="0"]').first().click();
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs[0].reflected ===
            false
        ),
        'arrow flips the identification'
      );
      await page.locator('#domainAdvanced summary').click();
      await page.click('#domainUndoPair');
      await page.waitForFunction(() =>
        document.getElementById('domainStatus').textContent.includes('0 pairs; 8 unpaired sides')
      );
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs.length === 0
        ),
        'last pair is undone'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 95 Show all systoles creates ordinary persistent objects with measured counts', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      for (const [id, length, count] of [
        ['T2.1', 3.057141839, 12],
        ['T3.1', 3.9359462488, 21],
        ['T3.3', 3.983304782, 24],
        ['T4.2', 4.60318331, 20],
        ['T7.1', 5.7962988907, 126],
      ]) {
        await page.evaluate(() => {
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.selected = new Set();
          renderCache.clear();
          syncDomainOptions();
          HyperFig.render();
        });
        await page.click('[data-tool="fundamental"]');
        await page.selectOption('#domainPreset', 'known');
        await page.selectOption('#knownFamily', 'triangleSurface');
        await page.selectOption('#triangleGenus', id[1]);
        await page.selectOption('#triangleSurface', id);
        await page.click('#canvas', { position: { x: 450, y: 320 } });
        await page.click('[data-tab="group"]');
        const start = Date.now();
        await page.click('#showAllSystoles', { timeout: 180000 });
        const elapsed = Date.now() - start,
          first = await page.evaluate(
            () => HyperFig.state.objects.find((o) => o.mode === 'matrixAxis').id
          );
        await page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          showTab('selection');
          renderCache.clear();
          HyperFig.render();
        }, first);
        await page.waitForTimeout(180);
        await page.selectOption('#ovDash', '5 3');
        const label = page
          .locator('#inspector label')
          .filter({ hasText: 'Label' })
          .locator('input')
          .first();
        await label.fill('systole');
        await label.press('Tab');
        const report = await page.evaluate(() => {
          const curves = HyperFig.state.objects.filter((o) => o.mode === 'matrixAxis'),
            one = curves[0],
            plain = JSON.parse(saveText());
          loadScene(JSON.stringify(plain));
          const loaded = HyperFig.state.objects.filter((o) => o.mode === 'matrixAxis'),
            result = loaded.map((o) => resolve(o.id));
          return {
            created: curves.length,
            loaded: loaded.length,
            length: Math.min(...result.map((r) => r.length)),
            valid: result.every((r) => r.ok && r.lengthError < 2e-5),
            showLength: curves.every((o) => o.showLength === false),
            plain: plain.objects
              .filter((o) => o.mode === 'matrixAxis')
              .every((o) => typeof o.matrix.a.x === 'number' && typeof o.matrix.b.y === 'number'),
            styled: one.override?.dash === '5 3',
            label: one.label,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
          };
        });
        assert(
          report.created === count && report.loaded === count,
          id + ' created and restored ' + report.created + ' objects'
        );
        close(report.length, length, 3e-8, id + ' length from created objects');
        assert(
          report.valid &&
            report.showLength &&
            report.plain &&
            report.styled &&
            report.label === 'systole',
          id + ' ordinary editable objects: ' + JSON.stringify(report)
        );
        assert(!/-length/.test(report.tex), 'no automatic length list or spectrum labels');
        assert(
          report.tex.includes('systole') && report.svg.includes('<svg'),
          id + ' ordinary label and export paths'
        );
        if (id === 'T7.1') {
          console.log(`   Round 95 Show all systoles, Macbeath browser timing: ${elapsed} ms`);
          compileTikZ('round95-macbeath-systoles', report.tex, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  const round96At = async (page, z, hover = false) => {
    await waitForInteraction(page);
    const at = await page.evaluate((z) => {
      const p = toScreen(z),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    if (hover) await page.mouse.move(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await waitForInteraction(page);
  };

  test('Round 96 automatic distance waits for Enter/Escape or a third point, with persistent visibility controls', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.evaluate(() => {
        const fr = HyperFig;
        window.__r96points = [
          fr.constructPoint(H.C(0, 0)),
          fr.constructPoint(H.C(0.3, 0)),
          fr.constructPoint(H.C(0, 0.3)),
          fr.constructPoint(H.C(0.3, 0.0)),
        ];
        fr.commit();
      });
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      let got = await page.evaluate(() => ({
        ids: [...steps],
        measures: HyperFig.state.objects.filter((o) => o.type === 'measure').length,
        preview: document.querySelectorAll('[data-preview="distance"]').length,
        prompt: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        got.measures === 0 &&
          got.preview === 1 &&
          got.ids.length === 2 &&
          got.prompt.includes('Enter for the distance'),
        'two points stay an ephemeral pending distance: ' + JSON.stringify(got)
      );
      await page.keyboard.press('Enter');
      await waitForInteraction(page);
      got = await page.evaluate(() => {
        const m = HyperFig.state.objects.at(-1);
        return {
          id: m.id,
          value: measureData(m).value,
          expected: H.dist(H.C(0, 0), H.C(0.3, 0)),
          show: m.show,
          preview: document.querySelectorAll('[data-preview="distance"]').length,
        };
      });
      assert(
        Math.abs(got.value - got.expected) < 2e-7 && got.show && got.preview === 0,
        'Enter commits the right disk distance, visibly: ' + JSON.stringify(got)
      );
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      const before = await page.evaluate(
        () => HyperFig.state.objects.filter((o) => o.type === 'measure').length
      );
      await page.keyboard.press('Escape');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          (before) =>
            tool === 'select' &&
            HyperFig.state.objects.filter((o) => o.type === 'measure').length === before + 1 &&
            document.querySelectorAll('[data-preview="distance"]').length === 0,
          before
        ),
        'Escape commits distance and returns to Select'
      );
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      for (const z of [H.C(0, 0.3), H.C(0, 0), H.C(0.3, 0)]) await round96At(page, z);
      got = await page.evaluate(() => {
        const m = HyperFig.state.objects.at(-1);
        return { type: m.type, value: measureData(m).value, parents: m.parents };
      });
      assert(
        got.type === 'measure' && Math.abs(got.value - Math.PI / 2) < 1e-8,
        'automatic third point gives the right angle at the second: ' + JSON.stringify(got)
      );
      await page.click('[data-tab="settings"]');
      await page.uncheck('#prefShowNewMeasurements');
      assert(
        await page.evaluate(() => !appSettings.showNewMeasurements),
        'preference disables new figure annotations'
      );
      await page.reload();
      await page.waitForTimeout(550);
      assert(
        await page.evaluate(
          () =>
            !appSettings.showNewMeasurements &&
            !document.getElementById('prefShowNewMeasurements').checked
        ),
        'visibility preference persists through reload'
      );
      await page.evaluate(() => {
        const fr = HyperFig;
        fr.constructPoint(H.C(0, 0));
        fr.constructPoint(H.C(0.3, 0));
        fr.commit();
      });
      await page.click('[data-tool="measure"]');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      await page.keyboard.press('Enter');
      got = await page.evaluate(() => HyperFig.state.objects.at(-1));
      assert(
        got.type === 'measure' && got.show === false,
        'new measurement honours the off preference'
      );
      await page.evaluate(() => {
        for (const o of HyperFig.state.objects) if (o.type === 'measure') o.show = false;
        HyperFig.commit();
      });
      await page.click('[data-tab="measurements"]');
      await page.click('#showAllMeasurements');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'measure').length > 0 &&
            HyperFig.state.objects.filter((o) => o.type === 'measure').every((o) => o.show)
        ),
        'Show all on figure reveals every stored measurement'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  async function selectRound96MeasureMode(page, mode) {
    await page.selectOption('#measureMode', mode);
  }
  async function round96PolygonAngle(page) {
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      const A = fr.constructPoint(H.C(-0.4, -0.2)),
        B = fr.constructPoint(H.C(0.45, -0.25)),
        C = fr.constructPoint(H.C(0.05, 0.45));
      fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
      fr.commit();
    });
    await page.waitForTimeout(250);
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    await round96At(page, H.C(0.0333333333, 0));
    await round96At(page, H.C(0.45, -0.25));
    return page.evaluate(() => {
      const m = HyperFig.state.objects.at(-1),
        p = HyperFig.state.objects.find((o) => o.type === 'polygon');
      return {
        mode: m.mode,
        value: measureData(m).value,
        expected: HyperGeometry.polygonAngles(resolve(p.id).points)[1],
      };
    });
  }

  test('Round 96 polygon + vertex angle uses the true polygon angle and construction ghosts stay ephemeral', async () => {
    const { browser, page, errors } = await launch();
    try {
      const angle = await round96PolygonAngle(page);
      assert(
        angle.mode === 'angle' && Math.abs(angle.value - angle.expected) < 1e-10,
        'polygon + vertex matches polygonAngles exactly: ' + JSON.stringify(angle)
      );
      for (const [tool, first, second, name] of [
        ['geodesic', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['segment', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['ray', [-0.4, 0.2], [0.35, -0.25], 'curve'],
        ['circle', [0, 0], [0.3, 0.2], 'circle'],
        ['bisector', [-0.4, 0.2], [0.35, -0.25], 'perpendicular-bisector'],
        ['angleBisector', [-0.4, 0.2], [0.35, 0.25], 'angle-bisector-arm'],
      ]) {
        await page.click(`[data-tool="${tool}"]`);
        await round96At(page, H.C(...first));
        await round96At(page, H.C(...second), true);
        assert(
          (await page.locator(`[data-preview="${name}"]`).count()) > 0,
          tool + ' shows a useful ghost: ' + name
        );
      }
      await page.click('[data-tool="angleBisector"]');
      await round96At(page, H.C(-0.4, 0.2));
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0, 0.4), true);
      assert(
        (await page.locator('[data-preview="angle-bisector"]').count()) === 1,
        'the third-click angle bisector is previewed'
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await page.click('[data-tool="geodesic"]');
      await round96At(page, H.C(-0.4, 0));
      await round96At(page, H.C(0.4, 0));
      await page.click('[data-tool="hypercycle"]');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0, 0.25), true);
      assert(
        (await page.locator('[data-preview="hypercycle"]').count()) === 2,
        'both hypercycle branches are previewed'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 96 options grow without scrolling or clipping, footer stays visible and HyperFig stays bounded', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      for (const [width, height] of [
        [1024, 768],
        [1280, 800],
        [1440, 900],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height });
        await waitForInteraction(page);
        await page.click('[data-tool="fundamental"]');
        await page.click('[data-tab="group"]');
        for (const source of ['known', 'custom']) {
          await page.selectOption('#domainPreset', source);
          await waitForInteraction(page);
          const q = await page.evaluate(() => {
            const strip = document.getElementById('toolStrip'),
              footer = document.getElementById('status').getBoundingClientRect();
            return {
              overflow:
                strip.scrollWidth > strip.clientWidth ||
                strip.scrollHeight > strip.clientHeight + 1,
              overflowY: getComputedStyle(strip).overflowY,
              footer:
                document.getElementById('status').parentElement.id === 'app' &&
                footer.bottom <= innerHeight + 0.5,
              body: document.body.scrollHeight === innerHeight,
              clipped: [...strip.querySelectorAll('input,select')]
                .filter((e) => e.getBoundingClientRect().width && e.scrollWidth > e.clientWidth + 2)
                .map((e) => e.id),
            };
          });
          assert(
            !q.overflow && q.overflowY === 'visible' && q.footer && q.body && !q.clipped.length,
            `${source} at ${width}: ${JSON.stringify(q)}`
          );
        }
      }
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.click('[data-tool="generalizedTriangle"]');
      const gt = await page.evaluate(() => ({
        h: document.getElementById('toolStrip').getBoundingClientRect().height,
        diagram: document.getElementById('gtDiagram').getBoundingClientRect().width,
        overflow:
          document.getElementById('toolStrip').scrollWidth >
          document.getElementById('toolStrip').clientWidth,
        solve: document.getElementById('gtSolve').getBoundingClientRect().width,
        place: document.getElementById('gtPlaceCentre').getBoundingClientRect().width,
      }));
      assert(
        gt.h < 270 &&
          gt.diagram >= 148 &&
          gt.diagram <= 152 &&
          !gt.overflow &&
          gt.solve > 0 &&
          gt.place > 0,
        'compact generalized-triangle strip keeps Solve/Place visible: ' + JSON.stringify(gt)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  const round96bClick = async (page, coords) => {
    const q = await page.evaluate((coords) => {
      const p = toScreen(H.C(...coords)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, coords);
    await page.mouse.click(q.x, q.y);
    await page.waitForTimeout(110);
  };
  const round96bClickFor = {
    select: [-0.4, 0],
    point: [-0.22, 0.22],
    geodesic: [0.2, 0.15],
    segment: [0.2, 0.15],
    ray: [0.2, 0.15],
    bisector: [0.2, 0.15],
    angleBisector: [0.2, 0.15],
    perpendicular: [0.2, 0.15],
    atDistance: [0.2, 0.15],
    midpoint: [0.2, 0.15],
    circle: [0, 0],
    arc: [0, 0],
    polygon: [-0.3, 0.2],
    regularPolygon: [-0.3, 0.2],
    hypercycle: [0, 0],
    horocycle: [1, 0],
    commonPerp: [0, 0],
    reflect: [-0.4, 0],
    rotate: [-0.4, 0],
    translate: [-0.4, 0],
    newIsometry: [-0.4, 0],
    applyIsometry: [-0.4, 0],
    measure: [-0.4, 0],
    tiling: [0.1, 0.1],
    generalizedTriangle: [0.1, 0.1],
    coordinateGrid: [0.1, 0.1],
    fundamental: [0.1, 0.1],
    text: [0.1, 0.1],
    label: [-0.4, 0],
    delete: [0.4, 0],
  };
  async function round96bSeed(page) {
    await page.evaluate(() => {
      setToolOptionsOpen(true);
      const A = HyperFig.constructPoint(H.C(-0.4, 0)),
        B = HyperFig.constructPoint(H.C(0.4, 0)),
        C = HyperFig.constructPoint(H.C(0, -0.4)),
        D = HyperFig.constructPoint(H.C(0, 0.4)),
        K = HyperFig.constructPoint(H.C(-0.2, 0.3)),
        g1 = HyperFig.newObject('geodesic', { parents: [A.id, B.id] }),
        g2 = HyperFig.newObject('geodesic', { parents: [C.id, D.id] });
      HyperFig.newObject('polygon', { parents: [A.id, B.id, K.id] });
      HyperFig.newObject('isometry', { parents: [g1.id], mode: 'reflect', label: 'R' });
      window.prompt = () => 'renamed';
      HyperFig.commit();
    });
  }

  test('Round 96b every tool has one shared top prompt that changes after a real click at 1024x768', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const tool of await page.evaluate(() => TOOLS.map((t) => t[0]))) {
        await page.goto('file://' + path.join(root, 'hyperfig.html'));
        await page.waitForTimeout(500);
        await round96bSeed(page);
        await page.click(`[data-tool="${tool}"]`);
        if (tool === 'generalizedTriangle')
          for (const [i, v] of [
            ['gtQ0', '4'],
            ['gtQ1', '0.8'],
            ['gtQ2', '0.9'],
          ])
            await page.fill('#' + i, v);
        const before = await page
          .locator('#toolInstruction')
          .evaluate((e) => ({ text: e.textContent, error: e.dataset.error }));
        assert(before.text.trim(), tool + ' has an initial instruction');
        await round96bClick(page, round96bClickFor[tool]);
        const out = await page.evaluate(() => {
          const e = document.getElementById('toolInstruction'),
            r = e.getBoundingClientRect();
          return {
            text: e.textContent,
            x: r.x,
            y: r.y,
            right: r.right,
            bottom: r.bottom,
            footer: document.getElementById('message').textContent,
          };
        });
        assert(
          out.text.trim() && (out.text !== before.text || out.error !== before.error),
          tool + ' advances its shared instruction: ' + JSON.stringify(out)
        );
        assert(
          out.x >= 0 && out.y >= 0 && out.right <= 1024 && out.bottom <= 768,
          tool + ' instruction stays in the viewport: ' + JSON.stringify(out)
        );
        assert(
          !out.text.toLowerCase().includes('error:'),
          tool + ' does not emit an undefined error'
        );
        assert(
          out.x ===
            (await page
              .locator('#toolStrip')
              .evaluate((e) => e.firstElementChild.getBoundingClientRect().x)),
          'first strip line is the shared prompt for ' + tool
        );
        assert(
          (await page
            .locator(
              '#gtStatus:not([hidden]),#domainStatus:not([hidden]),#isoCreatorPrompt:not([hidden]),#isoCreatorError:not([hidden]),#isoApplyPrompt:not([hidden])'
            )
            .count()) === 0,
          'no duplicate legacy instruction is visible for ' + tool
        );
      }
      // An intermediate on-object point is still step one of a geodesic, not completion.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await round96bSeed(page);
      await page.click('[data-tool="geodesic"]');
      await round96bClick(page, [0.2, 0.15]);
      assert(
        (await page.locator('#toolInstruction').textContent()) === 'Now click the second point.',
        'intermediate snapping retains the correct next-point instruction'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 96b errors stay at the top until the next action; the footer keeps only passive results', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.evaluate(() => {
        HyperFig.constructPoint(H.C(0, 0));
        HyperFig.commit();
      });
      await page.click('[data-tool="geodesic"]');
      for (let i = 0; i < 2; i++) await round96bClick(page, [0, 0]);
      let out = await page.evaluate(() => ({
        text: document.getElementById('toolInstruction').textContent,
        error: document.getElementById('toolInstruction').dataset.error,
        footer: document.getElementById('message').textContent,
      }));
      assert(
        out.error === 'true' && /distinct points/.test(out.text) && !out.footer,
        'current error is a coloured top-line warning without a footer duplicate: ' +
          JSON.stringify(out)
      );
      await round96bClick(page, [0.3, 0.1]);
      assert(
        (await page.locator('#toolInstruction').getAttribute('data-error')) === 'false' &&
          (await page.locator('#toolInstruction').textContent()).includes('second point'),
        'the next action clears the error and restores the next instruction'
      );
      await page.click('[data-model="klein"]');
      assert(
        (await page.locator('#message').textContent()) === 'Klein (projective) model' &&
          !(await page.locator('#toolInstruction').textContent()).includes('Klein (projective)'),
        'model information is only in the passive footer'
      );
      const before = await page.locator('#toolInstruction').textContent();
      await page.evaluate(() => copySVGToClipboard());
      assert(
        (await page.locator('#message').textContent()) === 'Copied SVG.' &&
          (await page.locator('#toolInstruction').textContent()) === before &&
          !(await page.locator('#toolInstruction').textContent()).includes('Copied SVG'),
        'short clipboard confirmation is footer-only'
      );
      const footer = await page.evaluate(() => {
        const e = document.getElementById('status'),
          r = e.getBoundingClientRect();
        return { parent: e.parentElement.id, bottom: r.bottom, viewport: innerHeight };
      });
      assert(
        footer.parent === 'app' && footer.bottom === footer.viewport,
        'the bottom bar remains anchored to the viewport bottom: ' + JSON.stringify(footer)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  async function pilot1ClickScreen(page, q) {
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  }
  async function pilot1ClickModel(page, z) {
    const q = await page.evaluate((z) => {
      const p = toScreen(H.C(z[0], z[1])),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await pilot1ClickScreen(page, q);
  }
  async function pilot1ClickPointId(page, id) {
    const q = await page.evaluate((id) => {
      const p = toScreen(resolve(id).point),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, id);
    await pilot1ClickScreen(page, q);
  }
  async function pilot1Point(page, z) {
    const count = await page.evaluate(() => HyperFig.state.objects.length);
    await page.click('[data-tool="point"]');
    await pilot1ClickModel(page, z);
    await page.waitForFunction((n) => HyperFig.state.objects.length > n, count);
    return page.evaluate(() => HyperFig.state.objects.at(-1).id);
  }
  async function pilot1Polygon(page, ids) {
    const count = await page.evaluate(
      () => HyperFig.state.objects.filter((o) => o.type === 'polygon').length
    );
    await page.click('[data-tool="polygon"]');
    for (const id of ids) await pilot1ClickPointId(page, id);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (n) => HyperFig.state.objects.filter((o) => o.type === 'polygon').length > n,
      count
    );
    return page.evaluate(
      () => HyperFig.state.objects.filter((o) => o.type === 'polygon').at(-1).id
    );
  }
  async function pilot1StackingScene(page) {
    const coords = [
        [-0.55, -0.35],
        [0.05, -0.35],
        [-0.25, 0.25],
        [-0.25, -0.2],
        [0.4, -0.2],
        [0.05, 0.4],
        [-0.55, 0.25],
        [0.05, 0.25],
        [-0.25, 0.65],
      ],
      points = [];
    for (const z of coords) points.push(await pilot1Point(page, z));
    return [
      await pilot1Polygon(page, points.slice(0, 3)),
      await pilot1Polygon(page, points.slice(3, 6)),
      await pilot1Polygon(page, points.slice(6, 9)),
    ];
  }
  async function pilot1NudgeScene(page) {
    const A = await pilot1Point(page, [-0.4, -0.15]),
      B = await pilot1Point(page, [0.35, 0.2]);
    await page.click('[data-tool="geodesic"]');
    await pilot1ClickPointId(page, A);
    await pilot1ClickPointId(page, B);
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'geodesic'));
    const g = await page.evaluate(
      () => HyperFig.state.objects.find((o) => o.type === 'geodesic').id
    );
    await page.click('[data-tool="midpoint"]');
    await pilot1ClickPointId(page, A);
    await pilot1ClickPointId(page, B);
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.mode === 'midpoint'));
    const mid = await page.evaluate(
      () => HyperFig.state.objects.find((o) => o.mode === 'midpoint').id
    );
    const count = await page.evaluate(() => HyperFig.state.objects.length),
      z = await page.evaluate((g) => {
        const r = resolve(g);
        return H.geodesicSegmentSamples(r.geo, r.from, r.to, 4)[1];
      }, g);
    await page.click('[data-tool="point"]');
    await pilot1ClickModel(page, [z.x, z.y]);
    await page.waitForFunction((n) => HyperFig.state.objects.length > n, count);
    const C = await page.evaluate(() => HyperFig.state.objects.at(-1).id);
    return { A, B, g, mid, C };
  }
  async function pilot1ScreenPoint(page, id) {
    return page.evaluate((id) => toScreen(pointValue(objectById(id))), id);
  }
  async function pilot1Select(page, ids) {
    await page.evaluate((ids) => {
      HyperFig.selected = new Set(ids);
      setTool('select');
      HyperFig.render();
      document.activeElement?.blur();
    }, ids);
  }

  test('Pilot 1 stacking menus and shortcuts preserve multi-order, history, persistence, SVG and TikZ', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const [p1, p2, p3] = await pilot1StackingScene(page),
        selected = [p1, p2],
        polygons = () =>
          page.evaluate(() =>
            HyperFig.state.objects.filter((o) => o.type === 'polygon').map((o) => o.id)
          );
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'UI creates three polygons in draw order'
      );
      await pilot1Select(page, selected);
      for (const [key, expected, label] of [
        ['Control+]', [p3, p1, p2], 'forward'],
        ['Control+Shift+[', [p1, p2, p3], 'back'],
        ['Control+Shift+]', [p3, p1, p2], 'front'],
        ['Control+[', [p1, p2, p3], 'backward'],
      ]) {
        await page.keyboard.press(key);
        assert(
          JSON.stringify(await polygons()) === JSON.stringify(expected),
          key + ' moves the selection ' + label
        );
      }
      await pilot1Select(page, selected);
      await page.evaluate((ids) => openContextMenu(430, 170, ids), selected);
      for (const id of ['bring-front', 'bring-forward', 'send-backward', 'send-back'])
        assert(
          (await page.locator('#contextMenu [data-ctx="' + id + '"]').count()) === 1,
          'right-click offers ' + id
        );
      await page.click('#contextMenu [data-ctx="bring-forward"]');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'one-step forward preserves selected relative order'
      );
      await page.click('#menuBtn-edit');
      assert(
        await page.locator('#bringFrontBtn').isDisabled(),
        'front is disabled at a no-op extreme'
      );
      await page.click('#sendBackBtn');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'Edit sends the complete multi-selection to the back'
      );
      await page.keyboard.press('Control+Shift+]');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'Ctrl+Shift+] brings the selection to front'
      );
      const noOp = await page.evaluate(() => ({
        history: history.length,
        order: HyperFig.state.objects.map((o) => o.id),
      }));
      await page.keyboard.press('Control+Shift+]');
      assert(
        (await page.evaluate((n) => history.length === n, noOp.history)) &&
          JSON.stringify(await page.evaluate(() => HyperFig.state.objects.map((o) => o.id))) ===
            JSON.stringify(noOp.order),
        'a no-op extreme creates neither an edit nor history'
      );
      await page.keyboard.press('Control+z');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'undo restores the previous stacking'
      );
      await page.keyboard.press('Control+y');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'redo restores the new stacking'
      );
      const frontJson = await page.evaluate(() => saveText());
      await waitAutosave(
        page,
        (r) =>
          r &&
          JSON.stringify(
            JSON.parse(r.scene)
              .objects.filter((o) => o.type === 'polygon')
              .map((o) => o.id)
          ) === JSON.stringify([p3, p1, p2])
      );
      await page.evaluate(() => HyperFig.render());
      const exported = await page.evaluate(
        (ids) => {
          window.confirm = () => true;
          const svg = HyperFig.exportSVG(),
            doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
            order = [...doc.querySelectorAll('#sceneLayer > g > g.object')]
              .map((g) => g.dataset.id)
              .filter((id) => ids.includes(id)),
            tex = HyperFig.exportTikZ(),
            items = HyperFig.exportItems()
              .filter((i) => i.kind === 'polygon' && ids.includes(i.id))
              .map((i) => i.id);
          return {
            svg: order,
            items,
            texAt: [ids[2], ids[0], ids[1]].map((id) => tex.indexOf('(' + id + ')')),
          };
        },
        [p1, p2, p3]
      );
      assert(
        JSON.stringify(exported.svg) === JSON.stringify([p3, p1, p2]) &&
          JSON.stringify(exported.items) === JSON.stringify([p3, p1, p2]),
        'SVG and TikZ items follow canvas stacking: ' + JSON.stringify(exported)
      );
      assert(
        exported.texAt.every((x, i, a) => x >= 0 && (!i || x > a[i - 1])),
        'TikZ source emits fills in the new order: ' + exported.texAt
      );
      await page.evaluate((text) => HyperFigApp.loadScene(text), frontJson);
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p3, p1, p2]),
        'scene JSON load preserves stacking'
      );
      const layer = await page.evaluate(
        ({ p1, p2, p3 }) => {
          HyperFig.state.layers.push({ name: 'Layer 2', visible: true, locked: false });
          objectById(p3).layer = 'Layer 2';
          HyperFig.selected = new Set([p1, p2]);
          const before = HyperFig.state.objects.map((o) => o.id),
            h = history.length,
            changed = stackingOrder('front');
          HyperFig.render();
          return {
            changed,
            same:
              JSON.stringify(before) === JSON.stringify(HyperFig.state.objects.map((o) => o.id)),
            history: h === history.length,
            other: objectById(p3).layer,
            visual: [...document.querySelectorAll('#sceneLayer > g > g.object')]
              .map((g) => g.dataset.id)
              .filter((id) => [p1, p2, p3].includes(id)),
          };
        },
        { p1, p2, p3 }
      );
      assert(
        !layer.changed &&
          layer.same &&
          layer.history &&
          layer.other === 'Layer 2' &&
          JSON.stringify(layer.visual) === JSON.stringify([p1, p2, p3]),
        'stacking respects authoritative layer order and no-op extremes'
      );
      await pilot1Select(page, [p1, p2]);
      await page.keyboard.press('Control+g');
      const group = await page.evaluate(() => {
        const g = HyperFig.state.objects.find((o) => o.type === 'group');
        return { id: g.id, parents: g.parents.slice() };
      });
      await page.keyboard.press('Control+[');
      assert(
        JSON.stringify(await polygons()) === JSON.stringify([p1, p2, p3]),
        'a selected group moves backward as one unit'
      );
      const intact = await page.evaluate((id) => {
        const g = objectById(id);
        return {
          parents: g.parents.slice(),
          polygons: HyperFig.state.objects.filter((o) => o.type === 'polygon').map((o) => o.id),
        };
      }, group.id);
      assert(
        JSON.stringify(intact.parents) === JSON.stringify(group.parents) &&
          JSON.stringify(intact.polygons.slice(0, 2)) === JSON.stringify([p1, p2]),
        'group definitions and member relative order stay intact'
      );
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate(
          ({ id, parents }) => JSON.stringify(objectById(id).parents) === JSON.stringify(parents),
          group
        ),
        'group definition survives stacking undo'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 1 arrow nudges are screen-exact across zooms and models and constraints stay linked', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const ids = await pilot1NudgeScene(page);
      await pilot1Select(page, [ids.g, ids.mid, ids.C]);
      const cases = [
        ['disk', null, 'ArrowRight', 1, 0],
        ['disk', null, 'Shift+ArrowDown', 0, 10],
        ['disk', '#zoomInBtn', 'ArrowUp', 0, -1],
        ['disk', null, 'Shift+ArrowLeft', -10, 0],
        ['klein', '[data-model="klein"]', 'ArrowRight', 1, 0],
        ['klein', null, 'Shift+ArrowUp', 0, -10],
        ['halfplane', '[data-model="halfplane"]', 'ArrowDown', 0, 1],
        ['halfplane', null, 'Shift+ArrowRight', 10, 0],
        ['band', '[data-model="band"]', 'ArrowLeft', -1, 0],
        ['band', null, 'Shift+ArrowDown', 0, 10],
      ];
      for (const [model, control, key, dx, dy] of cases) {
        if (control) await page.click(control);
        await page.evaluate(() => document.activeElement?.blur());
        const before = await pilot1ScreenPoint(page, ids.A);
        await page.keyboard.press(key);
        const after = await pilot1ScreenPoint(page, ids.A);
        close(after.x - before.x, dx, 1e-7, model + ' ' + key + ' x');
        close(after.y - before.y, dy, 1e-7, model + ' ' + key + ' y');
        const linked = await page.evaluate((ids) => {
          const c = objectById(ids.C),
            m = objectById(ids.mid);
          return {
            cMode: c.mode,
            cParents: c.parents.slice(),
            mMode: m.mode,
            mParents: m.parents.slice(),
            cPoint: resolve(ids.C).point,
            mPoint: resolve(ids.mid).point,
          };
        }, ids);
        assert(
          linked.cMode === 'onObject' &&
            JSON.stringify(linked.cParents) === JSON.stringify([ids.g]) &&
            linked.mMode === 'midpoint' &&
            JSON.stringify(linked.mParents) === JSON.stringify([ids.A, ids.B]) &&
            linked.cPoint &&
            linked.mPoint,
          'dependents update without making constrained points free'
        );
      }
      await page.click('#tab-layers');
      await page.locator('#layers .row').first().locator('.iconbtn').nth(1).click();
      const lockedBefore = await page.evaluate(() => HyperFig.snapshot());
      await page.keyboard.press('ArrowRight');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, lockedBefore),
        'locked-layer selections do not nudge or gain history'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 1 nudge bursts coalesce undo/redo and editable targets and modified arrows are guarded', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1100, height: 800 });
      const A = await pilot1Point(page, [0.05, 0.05]);
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        autoFit = false;
        history = [];
        future = [];
      });
      const originalScene = await page.evaluate(() => HyperFig.snapshot()),
        origin = await pilot1ScreenPoint(page, A);
      await page.evaluate(() => {
        for (const [key, repeat] of [
          ['ArrowRight', false],
          ['ArrowDown', true],
        ]) {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true })
          );
          window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
        }
      });
      await page.waitForTimeout(700);
      assert(
        await page.evaluate(() => history.length === 1),
        'rapid mixed and auto-repeat arrows produce one undo entry'
      );
      const firstScene = await page.evaluate(() => HyperFig.snapshot()),
        first = await pilot1ScreenPoint(page, A);
      close(first.x - origin.x, 1, 1e-8);
      close(first.y - origin.y, 1, 1e-8);
      await page.evaluate(() => {
        for (const [key, shiftKey] of [
          ['ArrowLeft', true],
          ['ArrowUp', false],
        ]) {
          window.dispatchEvent(
            new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
          );
          window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
        }
      });
      await page.waitForTimeout(700);
      assert(
        await page.evaluate(() => history.length === 2),
        'a later quiet-separated burst produces a second undo entry'
      );
      const secondScene = await page.evaluate(() => HyperFig.snapshot()),
        second = await pilot1ScreenPoint(page, A);
      close(second.x - origin.x, -9, 1e-8);
      close(second.y - origin.y, 0, 1e-8);
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, firstScene),
        'first undo restores the exact scene after burst one'
      );
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, originalScene),
        'second undo restores the exact original scene'
      );
      await page.keyboard.press('Control+y');
      await page.keyboard.press('Control+y');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, secondScene),
        'redo reaches the exact final scene after burst two'
      );
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'pilotEditableFields';
        host.innerHTML =
          '<input id="pilotInput"><textarea id="pilotTextarea"></textarea><select id="pilotSelect"><option>a</option></select><div id="pilotContent" contenteditable="true" tabindex="0">text</div>';
        document.body.appendChild(host);
      });
      for (const id of ['pilotInput', 'pilotTextarea', 'pilotSelect', 'pilotContent']) {
        const before = await page.evaluate(() => HyperFig.snapshot());
        await page.focus('#' + id);
        await page.keyboard.press('ArrowRight');
        assert(
          await page.evaluate((before) => HyperFig.snapshot() === before, before),
          id + ' does not nudge'
        );
      }
      await page.click('#menuBtn-edit');
      const menuBefore = await page.evaluate(() => HyperFig.snapshot());
      await page.keyboard.press('ArrowDown');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, menuBefore),
        'menu arrow navigation never nudges'
      );
      await page.keyboard.press('Escape');
      await pilot1Select(page, [A]);
      for (const key of ['Control+ArrowRight', 'Meta+ArrowRight', 'Alt+ArrowRight']) {
        const before = await page.evaluate(() => HyperFig.snapshot());
        await page.keyboard.press(key);
        assert(
          await page.evaluate((before) => HyperFig.snapshot() === before, before),
          key + ' is not hijacked'
        );
      }
      const flush = await page.evaluate(() => {
        history = [];
        future = [];
        HyperFig.selected = new Set([HyperFig.state.objects[0].id]);
        setTool('select');
        document.activeElement?.blur();
        return true;
      });
      assert(flush);
      await page.keyboard.press('ArrowRight');
      await page.click('[data-tool="point"]');
      assert(
        await page.evaluate(() => history.length === 1),
        'a tool change flushes the pending burst before the next edit'
      );
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        history = [];
        future = [];
      });
      await page.keyboard.press('ArrowRight');
      const saved = await page.evaluate(() => {
        const text = saveText();
        return {
          history: history.length,
          pending: !!nudgeBurst,
          objects: JSON.parse(text).objects.length,
          text,
        };
      });
      assert(
        saved.history === 0 && saved.pending && saved.objects === 1,
        'passive serialization preserves the pending burst and captures its current objects'
      );
      await page.evaluate(() => {
        window.__pilotExplicitSave = null;
        io.saveText = (name, text) => {
          window.__pilotExplicitSave = { name, text };
        };
      });
      await page.keyboard.press('Control+s');
      const explicit = await page.evaluate(() => ({
        history: history.length,
        pending: !!nudgeBurst,
        download: window.__pilotExplicitSave,
        current: saveText(),
      }));
      assert(
        explicit.history === 1 &&
          !explicit.pending &&
          explicit.download &&
          explicit.download.text === explicit.current,
        'an explicit save still flushes exactly one pending burst before downloading the current scene'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 1 autosave serializes across a continuous nudge burst without splitting undo', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1100, height: 800 });
      const A = await pilot1Point(page, [0.05, 0.05]);
      await pilot1Select(page, [A]);
      await page.evaluate(() => {
        autoFit = false;
      });
      const initial = await page.evaluate(
          (id) => ({
            history: history.length,
            snapshot: HyperFig.snapshot(),
            object: JSON.stringify(objectById(id)),
            autosave: appSettings.autosave,
          }),
          A
        ),
        origin = await pilot1ScreenPoint(page, A);
      assert(initial.autosave, 'the regression runs with autosave enabled');
      // Keep repeats on the browser's event loop so unrelated concurrent browsers cannot inject a false quiet pause.
      await page.evaluate(() => scheduleAutosave());
      const burst = await page.evaluate(
        async ({ id, original }) => {
          const scenes = [];
          let tick = null,
            reads = Promise.resolve();
          const poll = setInterval(() => {
            reads = reads.then(async () => {
              const record = await readAutosave();
              if (!tick && record) {
                const object = JSON.parse(record.scene).objects.find((o) => o.id === id);
                if (object && JSON.stringify(object) !== original)
                  tick = { record, history: history.length, pending: !!nudgeBurst };
              }
            });
          }, 50);
          for (let i = 0; i < 16; i++) {
            for (const type of ['keydown', 'keyup'])
              window.dispatchEvent(
                new KeyboardEvent(type, {
                  key: 'ArrowRight',
                  repeat: i > 0,
                  bubbles: true,
                  cancelable: true,
                })
              );
            scenes.push({ text: saveText(), history: history.length, pending: !!nudgeBurst });
            await new Promise((r) => setTimeout(r, 100));
          }
          await new Promise((r) => setTimeout(r, 700));
          clearInterval(poll);
          await reads;
          return {
            scenes,
            tick,
            history: history.length,
            pending: !!nudgeBurst,
            text: saveText(),
            snapshot: HyperFig.snapshot(),
          };
        },
        { id: A, original: initial.object }
      );
      assert(
        burst.scenes.every((x) => x.history === initial.history && x.pending),
        'passive serialization never commits or finishes the continuous burst'
      );
      assert(
        burst.tick &&
          burst.scenes.some((x) => x.text === burst.tick.record.scene) &&
          burst.tick.record.scene !== burst.scenes.at(-1).text,
        'the ordinary autosave tick stores an intermediate movement snapshot, followed by more of the same burst'
      );
      assert(
        burst.history === initial.history + 1 && !burst.pending,
        'the whole autosave-spanning burst produces exactly one history entry'
      );
      const finalText = burst.text,
        finalScene = burst.snapshot,
        final = await pilot1ScreenPoint(page, A);
      close(final.x - origin.x, 16, 1e-8, 'continuous burst final x');
      close(final.y - origin.y, 0, 1e-8, 'continuous burst final y');
      assert(
        await page.evaluate((text) => saveText() === text, finalText),
        'commit preserves the exact position captured by passive serialization'
      );
      await waitAutosave(page, (r) => r && r.scene === finalText);
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, initial.snapshot),
        'Ctrl+Z restores the exact position before the whole burst'
      );
      await page.keyboard.press('Control+y');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, finalScene),
        'Ctrl+Y restores the exact final position after the whole burst'
      );
      await pilot1Select(page, [A]);
      const separated = await page.evaluate(() => history.length);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
      assert(
        await page.evaluate((n) => history.length === n + 2, separated),
        'a 700 ms quiet pause separates two more bursts into two history entries'
      );
      const recoveryText = await page.evaluate(() => saveText());
      await waitAutosave(page, (r) => r && r.scene === recoveryText);
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.click('#restoreAutosave');
      const recovered = await page.evaluate(() => saveText()),
        expectedRecovery = JSON.parse(recoveryText),
        actualRecovery = JSON.parse(recovered),
        recoveryKeys = [
          ...new Set([...Object.keys(expectedRecovery), ...Object.keys(actualRecovery)]),
        ];
      assert(
        recoveryKeys.every(
          (k) => JSON.stringify(expectedRecovery[k]) === JSON.stringify(actualRecovery[k])
        ),
        'autosave recovery restores every saved field and the latest committed movement without a mixed position'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  const ROUND97_PLAIN = {
    III: [0.7, 0.8, 0.9],
    IIA: [1.2, 1, 0],
    IAA: [1.2, 0, 0],
    AAA: [0, 0, 0],
    IIU: [1.2, 1.2, 0.6],
    IAU: [1.3, 0, 0.7],
    AAU: [0, 0, 0.8],
    IUU: [1.3, 0.7, 0.8],
    AUU: [0, 0.9, 0.9],
    UUU: [0.9, 0.9, 0.9],
  };
  const ROUND97_CROSSED = {
    IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
    IAU: [0.484069476317821, 0, 2.695460885514089],
    AAU: [0, 0, 0.5599247615495088],
    IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
    AUU: [0, 2.8894272916609123, 0.9785840445634558],
    UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
  };

  test('Round 97 every canonical pattern is reachable by HyperFig toggles, with unchanged solutions and a compact live diagram', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      for (const crossed of [false, true])
        for (const [name, input] of Object.entries(ROUND97_PLAIN)) {
          if (crossed && !name.includes('U')) continue;
          const vertices = crossed ? ROUND97_CROSSED[name] : input;
          await page.goto('file://' + path.join(root, 'hyperfig.html'));
          await page.waitForTimeout(500);
          await page.evaluate(() => setToolOptionsOpen(true));
          await page.click('[data-tool="generalizedTriangle"]');
          for (let k = 0; k < 3; k++) {
            await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
            if (name[k] === 'U')
              await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="U"]`).click();
          }
          assert(
            (await page.locator('#gtCrossedRow').isHidden()) === !name.includes('U'),
            `Crossed visibility for ${crossed ? 'crossed' : 'plain'} ${name}`
          );
          if (crossed) await page.locator('#gtCrossed').check();
          for (let k = 0; k < 3; k++) await page.locator('#gtQ' + k).fill(String(vertices[k]));
          await page.locator('#gtSolve').click();
          await waitForInteraction(page);
          const out = await page.evaluate(() => {
            const t = gtriToolState(),
              s = t.result.solutions[0],
              strip = document.getElementById('toolStrip');
            return {
              internal: t.internal,
              crossed: t.crossed,
              diagram: document.getElementById('gtDiagram').dataset.pattern,
              solution: s,
              status: t.result.ok ? null : t.result.error,
              overflow:
                strip.scrollWidth > strip.clientWidth || strip.scrollHeight > strip.clientHeight,
              height: strip.getBoundingClientRect().height,
              top: document.getElementById('toolInstruction').getBoundingClientRect().bottom,
              footer: document.getElementById('status').getBoundingClientRect().bottom,
            };
          });
          const expected = await page.evaluate(
            ([name, crossed, vertices]) =>
              GTRI.solve(
                {
                  name,
                  types: [...name],
                  ideal: [...name].filter((t) => t === 'A').length,
                  dof: 3 - [...name].filter((t) => t === 'A').length,
                  crossable: name.includes('U'),
                },
                crossed,
                vertices
              ).solutions[0],
            [name, crossed, vertices]
          );
          assert(
            out.internal === name && out.crossed === crossed,
            `${crossed ? '×' : ''}${name}: derived state ${JSON.stringify(out)}`
          );
          assert(
            out.diagram === (crossed ? '×' : '') + name,
            `${crossed ? '×' : ''}${name}: live diagram ${out.diagram}`
          );
          assert(
            out.solution &&
              out.solution.quantities.every(
                (v, i) =>
                  v === (expected?.quantities || [])[i] ||
                  (Number.isFinite(v) && Math.abs(v - (expected?.quantities || [])[i]) < 1e-8)
              ),
            `${crossed ? '×' : ''}${name}: solver changed ${JSON.stringify({ actual: out.solution?.quantities, expected: expected?.quantities, status: out.status })}`
          );
          assert(
            !out.overflow && out.height < 270 && out.top <= 768 && out.footer === 768,
            `${crossed ? '×' : ''}${name}: strip grows without scrolling at 1024x768: ${JSON.stringify(out)}`
          );
        }
      // A noncanonical permutation has the same vertex-specific meaning, not an unknown-pattern error.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="generalizedTriangle"]');
      for (let k = 0; k < 3; k++)
        await page
          .locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="${k === 1 ? 'I' : 'U'}"]`)
          .click();
      assert(
        (await page.locator('#gtDiagram').getAttribute('data-pattern')) === 'UIU',
        'UIU is supported by the shared live diagram'
      );
      assert(
        await page.locator('#gtCrossedRow').isVisible(),
        'Crossed is genuinely visible with a Distance vertex'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 97 old pattern share links restore HyperFig controls and inspector edits preserve the solver', async () => {
    const { browser, page, errors } = await launch();
    try {
      for (const [name, crossed] of [
        ['III', false],
        ['IIU', true],
      ]) {
        const values = crossed ? ROUND97_CROSSED.IIU : ROUND97_PLAIN.III,
          base = crossed ? '×IIU' : 'III',
          ideal = crossed ? [] : [2],
          data = { variant: base, pattern: 'III', crossed, ideal, given: values };
        await page.goto(
          'file://' +
            path.join(root, 'hyperfig.html') +
            '#gtri=' +
            encodeURIComponent(JSON.stringify(data))
        );
        await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
        await page.evaluate(() => setToolOptionsOpen(true));
        await page.click('[data-tool="generalizedTriangle"]');
        const out = await page.evaluate(() => {
          const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1),
            data = gtriRead(c.variant, 'gtQ');
          return {
            internal: c.internal,
            read: data.internal,
            crossed: data.crossed,
            diagram: document.getElementById('gtDiagram').dataset.pattern,
            quantities: c.solution.quantities,
            modes: [...document.querySelectorAll('#gtFields [data-gt-mode].active')].map(
              (b) => b.dataset.gtMode
            ),
          };
        });
        const expected = crossed ? 'IIU' : 'IIA';
        assert(
          out.internal === expected && out.read === expected && out.crossed === crossed,
          `${base}: old share link restores mode state: ${JSON.stringify(out)}`
        );
        assert(
          out.modes.join('') === (crossed ? 'IIU' : 'III'),
          `${base}: three toggles follow the original vertices: ${JSON.stringify(out)}`
        );
      }
      // Stored inspector data remains editable: the new checkbox/nonnegative input need not expose signed-distance notation.
      await page.goto(
        'file://' +
          path.join(root, 'hyperfig.html') +
          '#gtri=' +
          encodeURIComponent(
            JSON.stringify({
              variant: 'IIU',
              pattern: 'IIU',
              crossed: false,
              ideal: [],
              given: ROUND97_PLAIN.IIU,
            })
          )
      );
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
      await page.evaluate(() => {
        HyperFig.selected = new Set([
          HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1).id,
        ]);
        HyperFig.commit();
      });
      await page.locator('[data-gt-edit-vertex="0"][data-gt-edit-mode="U"]').click();
      assert(
        await page.locator('#gtEditCrossed').isVisible(),
        'inspector Crossed follows the selected Distance mode'
      );
      await page.evaluate(() => {
        for (const [k, text] of [
          ['.5559299172183692'],
          ['.5237554579300446'],
          ['.6930227666369007'],
        ].entries()) {
          const f = document.getElementById('gtEdit' + k);
          f.value = text[0];
          f.dispatchEvent(new Event('input', { bubbles: true }));
        }
        document.getElementById('gtApply').click();
      });
      const edited = await page.evaluate(() => {
        const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1);
        return { internal: c.internal, quantities: c.solution.quantities };
      });
      assert(
        edited.internal === 'UIU' &&
          Math.abs(edited.quantities[0] - 0.5559299172183692) < 1e-12 &&
          Math.abs(edited.quantities[1] - 0.5237554579300446) < 1e-12 &&
          Math.abs(edited.quantities[2] - 0.6930227666369007) < 1e-12,
        'inspector derives a new U vertex without changing the other data: ' +
          JSON.stringify(edited)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  async function pilot2Screen(page, x, y) {
    return page.evaluate(
      ({ x, y }) => {
        const q = toScreen(H.C(x, y)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      },
      { x, y }
    );
  }
  async function pilot2Click(page, x, y) {
    const q = await pilot2Screen(page, x, y);
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  }
  async function pilot2Move(page, x, y) {
    const q = await pilot2Screen(page, x, y);
    await page.mouse.move(q.x, q.y);
    await waitForInteraction(page);
  }
  async function pilot2Reset(page) {
    await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      fr.state.view.model = 'disk';
      fr.state.view.motion = null;
      fr.selected = new Set();
      history = [];
      future = [];
      steps = [];
      regularPolygonSession = null;
      lastPointer = null;
      renderCache.clear();
      fitView();
      fr.render();
    });
    await page.click('[data-tool="polygon"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.click('#polygonRegularMode');
    await waitForInteraction(page);
  }

  test('Pilot 2 tool ordering, accessible name, compact options and invalid input keep ghosts and scenes empty', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await pilot2Reset(page);
      const initial = await page.evaluate(() => ({
        order: [...document.querySelectorAll('[aria-label="Shapes"] [data-tool]')].map(
          (b) => b.dataset.tool
        ),
        label: document.querySelector('[data-tool="polygon"]').getAttribute('aria-label'),
        mode: document.getElementById('regularPolygonMode').value,
        sides: document.getElementById('regularPolygonSides').value,
        angleHidden: document.getElementById('regularPolygonAngleFields').hidden,
        ghosts: document.querySelectorAll('[data-placement-ghost="regularPolygon"]').length,
        objects: HyperFig.state.objects.length,
        placeHidden: document.getElementById('regularPolygonPlaceCentre').hidden,
        objectsJSON: JSON.stringify(HyperFig.state.objects),
        history: history.length,
      }));
      assert(
        !initial.order.includes('regularPolygon') &&
          initial.order.filter((x) => x === 'polygon').length === 1,
        'one combined Polygon button with no regularPolygon toolbar slot'
      );
      assert(
        initial.label === 'Polygon (vertices or regular) (Y)' &&
          initial.mode === 'vertex' &&
          initial.sides === '5' &&
          initial.angleHidden &&
          !initial.placeHidden,
        'accessible text and default options work before the reserved icon arrives'
      );
      assert(
        initial.ghosts === 1 && initial.objects === 0,
        'the valid at-centre ghost is not a scene object'
      );
      for (const bad of ['2', '5.5', '']) {
        await page.fill('#regularPolygonSides', bad);
        await pilot2Click(page, 0.2, 0.1);
        const out = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          ghosts: document.querySelectorAll(
            '[data-placement-ghost="regularPolygon"],[data-regular-ghost="pointer"]'
          ).length,
          error: document.getElementById('toolInstruction').dataset.error,
          text: document.getElementById('toolInstruction').textContent,
          objectsJSON: JSON.stringify(HyperFig.state.objects),
          history: history.length,
        }));
        assert(
          out.objects === 0 &&
            out.ghosts === 0 &&
            out.error === 'true' &&
            /Sides/.test(out.text) &&
            out.objectsJSON === initial.objectsJSON &&
            out.history === initial.history,
          'invalid Sides ' +
            JSON.stringify(bad) +
            ' creates neither objects nor NaN ghosts: ' +
            JSON.stringify(out)
        );
      }
      await page.fill('#regularPolygonSides', '5');
      await page.selectOption('#regularPolygonMode', 'angle');
      assert(
        await page.isVisible('#regularPolygonAngleFields'),
        'angle mode reveals the angle field'
      );
      for (const bad of ['-0.1', '3*pi/5', '1.9']) {
        await page.fill('#regularPolygonAngle', bad);
        await pilot2Click(page, 0.2, 0.1);
        const out = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          ghosts: document.querySelectorAll(
            '[data-placement-ghost="regularPolygon"],[data-regular-ghost="pointer"]'
          ).length,
          text: document.getElementById('toolInstruction').textContent,
          objectsJSON: JSON.stringify(HyperFig.state.objects),
          history: history.length,
        }));
        assert(
          out.objects === 0 &&
            out.ghosts === 0 &&
            /Interior angle/.test(out.text) &&
            out.objectsJSON === initial.objectsJSON &&
            out.history === initial.history,
          'invalid angle ' + bad + ' is rejected atomically: ' + JSON.stringify(out)
        );
      }
      await page.fill('#regularPolygonAngle', '0');
      await waitForInteraction(page);
      const valid = await page.evaluate(() => ({
        ghost: document.querySelectorAll('[data-placement-ghost="regularPolygon"]').length,
        objects: HyperFig.state.objects.length,
        svg: HyperFig.exportSVG(),
        strip: {
          client: document.getElementById('toolStrip').clientHeight,
          scroll: document.getElementById('toolStrip').scrollHeight,
          clientW: document.getElementById('toolStrip').clientWidth,
          scrollW: document.getElementById('toolStrip').scrollWidth,
        },
      }));
      assert(
        valid.ghost === 1 && valid.objects === 0,
        'angle zero restores a valid ideal at-centre ghost'
      );
      assert(
        !valid.svg.includes('data-placement-ghost') && !valid.svg.includes('data-regular-ghost'),
        'SVG omits both regular-polygon ghosts'
      );
      assert(
        valid.strip.client === valid.strip.scroll && valid.strip.clientW === valid.strip.scrollW,
        'the options strip grows without scrolling'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 2 centre-first real clicks create ordinary linked polygons with exact first vertex and one-step history', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await pilot2Reset(page);
      await pilot2Click(page, 0, 0);
      await pilot2Move(page, 0.35, 0);
      assert(
        (await page.locator('[data-regular-ghost="pointer"]').count()) === 1,
        'a live geodesic ghost follows the prospective first vertex'
      );
      await pilot2Click(page, 0.35, 0);
      const made = await page.evaluate(() => {
        const fr = HyperFig,
          poly = fr.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          snapshot: fr.snapshot(),
          id: poly.id,
          objects: fr.state.objects.map((o) => o.type),
          parents: poly.parents.slice(),
          parentTypes: poly.parents.map((id) => objectById(id).type),
          first: points[0],
          points: points.map((z) => ({ x: z.x, y: z.y })),
          history: history.length,
          selected: [...fr.selected],
        };
      });
      assert(
        made.objects.filter((t) => t === 'point').length === 6 &&
          made.objects.filter((t) => t === 'polygon').length === 1 &&
          made.parents.length === 5 &&
          made.parentTypes.every((t) => t === 'point'),
        'centre + five ordinary vertex points + ordinary polygon only'
      );
      assert(
        made.history === 1 && made.selected.length === 1 && made.selected[0] === made.id,
        'the transaction selects the polygon and adds exactly one undo entry'
      );
      close(made.first.x, 0.35, 2e-6, 'pointer-model first x');
      close(made.first.y, 0, 2e-6, 'pointer-model first y');
      const parents = made.parents.slice();
      await waitAutosave(
        page,
        (r) =>
          r && JSON.parse(r.scene).objects.some((o) => o.id === made.id && o.type === 'polygon')
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'one undo removes centre, all vertices and polygon together'
      );
      await page.evaluate(() => HyperFig.redo());
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, made.snapshot),
        'redo restores the exact transaction'
      );
      const edited = await page.evaluate(
        ({ id, firstId }) => {
          const poly = objectById(id),
            before = HyperFig.snapshot(),
            oldSecond = resolve(poly.parents[1]).point,
            saved = saveText();
          loadScene(saved);
          const loaded = objectById(id);
          if (!loaded || loaded.type !== 'polygon' || loaded.parents.length !== 5)
            throw Error('save/load did not retain the ordinary linked polygon');
          const editBefore = HyperFig.snapshot(),
            point = objectById(firstId);
          point.x = H.Num(0.38);
          point.y = H.Num(0.02);
          HyperFig.commit(editBefore);
          const points = resolve(id).points;
          return { first: points[0], second: points[1], oldSecond, before, saved };
        },
        { id: made.id, firstId: parents[0] }
      );
      close(edited.first.x, 0.38, 1e-14, 'vertex edit propagates');
      close(
        edited.second.x,
        edited.oldSecond.x,
        1e-14,
        'no hidden re-regularization of another vertex'
      );
      const copied = await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        writeClipboard([id]);
        const result = pasteStoredClipboard(),
          polys = HyperFig.state.objects.filter((o) => o.type === 'polygon');
        window.confirm = () => false;
        return {
          ok: result !== false,
          count: polys.length,
          parents: polys.at(-1).parents.slice(),
          svg: HyperFig.exportSVG(),
          tikz: HyperFig.exportTikZ(),
          id,
        };
      }, made.id);
      assert(
        copied.ok && copied.count === 2 && copied.parents.length === 5,
        'copy/paste copies the ordinary polygon and its five vertex links'
      );
      assert(
        copied.svg.includes('data-id="' + made.id + '"') &&
          (copied.tikz.includes('\\hypPolygon') || copied.tikz.includes('\\hypSegment')),
        'ordinary SVG and TikZ contain polygon geometry, with no special regular controller'
      );
      // Existing centre and first-vertex objects are reused exactly in an off-centre construction.
      const existing = await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        history = [];
        future = [];
        steps = [];
        regularPolygonSession = null;
        renderCache.clear();
        const c = HyperFig.constructPoint(H.C(0.1, -0.05), false, false),
          v = HyperFig.constructPoint(H.C(0.42, 0.03), false, false);
        setTool('regularPolygon');
        return { c: c.id, v: v.id };
      });
      await pilot2Click(page, 0.1, -0.05);
      await pilot2Click(page, 0.42, 0.03);
      const off = await page.evaluate(({ c, v }) => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          c,
          v,
          id: poly.id,
          parents: poly.parents.slice(),
          first: points[0],
          history: history.length,
        };
      }, existing);
      assert(
        off.parents[0] === off.v &&
          off.parents.length === 5 &&
          !off.parents.includes(off.c) &&
          off.history === 1,
        'off-centre clicks reuse the chosen first point and do not make the centre a polygon parent'
      );
      close(off.first.x, 0.42, 1e-14, 'off-centre exact first x');
      close(off.first.y, 0.03, 1e-14, 'off-centre exact first y');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          ({ c, v }) => HyperFig.state.objects.length === 2 && !!objectById(c) && !!objectById(v),
          off
        ),
        'off-centre one-step undo retains only the two pre-existing inputs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 2 angle mode uses direction only, accepts degrees, constructs ideals and cancels without partial objects', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await pilot2Reset(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await pilot2Click(page, 0.13, -0.09);
      await pilot2Move(page, 0.42, -0.03);
      assert(
        (await page.locator('[data-regular-ghost="pointer"]').count()) === 1,
        'angle mode has a live direction ghost'
      );
      await pilot2Click(page, 0.42, -0.03);
      const direction = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points,
          centre = resolve(HyperFig.state.objects[0].id).point,
          local = H.mobiusMinus(points[0], centre),
          guide = H.mobiusMinus(H.C(0.42, -0.03), centre);
        return {
          types: HyperFig.state.objects.map((o) => o.type),
          parents: poly.parents.length,
          history: history.length,
          angles: H.polygonAngles(points),
          cross: H.cross(local, guide),
          dot: H.dot(local, guide),
        };
      });
      assert(
        direction.types.filter((t) => t === 'point').length === 6 &&
          direction.types.filter((t) => t === 'polygon').length === 1 &&
          direction.parents === 5 &&
          direction.history === 1,
        'direction-only click leaves centre + five vertices and no helper'
      );
      assert(
        direction.angles.every((a) => Math.abs(a - Math.PI / 2) < 1e-9) && direction.dot > 0,
        'right-angled pentagon follows the chosen ray'
      );
      close(direction.cross, 0, 2e-7, 'first vertex lies on the direction ray');
      await pilot2Reset(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonSides', '8');
      await page.fill('#regularPolygonAngle', '45deg');
      await pilot2Click(page, 0, 0);
      await pilot2Click(page, 0.4, 0.1);
      const degrees = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        return {
          parents: poly.parents.length,
          points: HyperFig.state.objects.filter((o) => o.type === 'point').length,
          angles: H.polygonAngles(resolve(poly.id).points),
        };
      });
      assert(
        degrees.parents === 8 &&
          degrees.points === 9 &&
          degrees.angles.every((a) => Math.abs(a - Math.PI / 4) < 1e-9),
        '45deg constructs the requested regular octagon'
      );
      for (const centre of [
        [0, 0],
        [0.13, -0.09],
      ]) {
        await pilot2Reset(page);
        await page.selectOption('#regularPolygonMode', 'angle');
        await page.fill('#regularPolygonSides', '6');
        await page.fill('#regularPolygonAngle', '0');
        await pilot2Click(page, ...centre);
        await pilot2Click(page, 0.42, -0.03);
        const ideal = await page.evaluate(() => {
          const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
          return {
            count: HyperFig.state.objects.filter((o) => o.type === 'point').length,
            norms: resolve(poly.id).points.map((z) => H.abs(z)),
            flags: poly.parents.map((id) => objectById(id).ideal),
            angles: H.polygonAngles(resolve(poly.id).points),
          };
        });
        assert(
          ideal.count === 7 &&
            ideal.flags.every(Boolean) &&
            ideal.norms.every((r) => Math.abs(r - 1) < 2e-12) &&
            ideal.angles.every((a) => a === 0),
          'angle zero gives six distinct ideal vertices at and off centre'
        );
      }
      await pilot2Reset(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await pilot2Click(page, 0, 0);
      await page.keyboard.down('Alt');
      await pilot2Click(page, 0, 0);
      await page.keyboard.up('Alt');
      const rejected = await page.evaluate(() => ({
        objects: HyperFig.state.objects.length,
        history: history.length,
        steps: steps.length,
        session: !!regularPolygonSession,
        text: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        rejected.objects === 0 &&
          rejected.history === 0 &&
          rejected.steps === 0 &&
          !rejected.session &&
          /direction must differ/.test(rejected.text),
        'coincident direction rolls back the whole attempted construction'
      );
      await pilot2Click(page, 0, 0);
      await page.focus('#regularPolygonAngle');
      await page.keyboard.press('Escape');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.length === 0 &&
            steps.length === 0 &&
            !regularPolygonSession &&
            history.length === 0
        ),
        'Escape rolls back the uncommitted centre and leaves no history or objects'
      );
      await pilot2Click(page, 0, 0);
      await page.click('[data-tool="point"]');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.length === 0 &&
            !regularPolygonSession &&
            document.querySelectorAll(
              '[data-regular-ghost="pointer"],[data-placement-ghost="regularPolygon"]'
            ).length === 0
        ),
        'tool switching clears the pending centre and every regular-polygon ghost'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 2 Place at centre uses radius one or the current angle, is atomic and remains ghost-free in exports', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await pilot2Reset(page);
      const before = await page.evaluate(() => JSON.stringify(HyperFig.state.objects));
      await page.fill('#regularPolygonSides', '7');
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonAngle', 'pi/3');
      assert(
        await page.evaluate(
          (before) => JSON.stringify(HyperFig.state.objects) === before && history.length === 0,
          before
        ),
        'changing n, mode and angle never mutates the scene'
      );
      await page.selectOption('#regularPolygonMode', 'vertex');
      await page.fill('#regularPolygonSides', '5');
      await page.click('#regularPolygonPlaceCentre');
      const centred = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          id: poly.id,
          snapshot: HyperFig.snapshot(),
          radii: points.map((z) => H.dist(H.C(), z)),
          first: points[0],
          count: HyperFig.state.objects.length,
          history: history.length,
          selected: [...HyperFig.selected],
        };
      });
      assert(
        centred.count === 7 && centred.history === 1 && centred.selected[0] === centred.id,
        'Place at centre creates and selects one ordinary transaction'
      );
      assert(
        centred.radii.every((r) => Math.abs(r - 1) < 1e-9),
        'first-vertex placement uses hyperbolic circumradius 1'
      );
      close(centred.first.x, Math.tanh(0.5), 1e-12, 'direction angle zero');
      close(centred.first.y, 0, 1e-12, 'direction lies on positive real ray');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Place at centre has one-step undo'
      );
      await page.evaluate(() => HyperFig.redo());
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, centred.snapshot),
        'Place at centre redo restores the exact objects'
      );
      await pilot2Reset(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonAngle', '0');
      await page.click('#regularPolygonPlaceCentre');
      const ideal = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        window.confirm = () => false;
        return {
          norms: resolve(poly.id).points.map((z) => H.abs(z)),
          count: HyperFig.state.objects.length,
          history: history.length,
          svg: HyperFig.exportSVG(),
          tex: HyperFig.exportTikZ(),
        };
      });
      assert(
        ideal.count === 7 &&
          ideal.history === 1 &&
          ideal.norms.every((r) => Math.abs(r - 1) < 2e-12),
        'angle-zero Place at centre creates an ideal polygon without a direction helper'
      );
      assert(
        !ideal.svg.includes('data-placement-ghost') &&
          !ideal.svg.includes('data-regular-ghost') &&
          (ideal.tex.includes('\\hypPolygon') || ideal.tex.includes('\\hypSegment')),
        'ghosts stay out of SVG while the ordinary polygon reaches SVG and TikZ'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Pilot 3 real Fill > Palette menus export resolved TikZ that compiles', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        history = [];
        future = [];
        steps = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.35, -0.2)),
          B = fr.constructPoint(H.C(0.4, -0.1)),
          K = fr.constructPoint(H.C(0.05, 0.4)),
          poly = fr.newObject('polygon', {
            parents: [A.id, B.id, K.id],
            override: { width: 1.6, dash: '1.2 2', fillOpacity: 0.35 },
          });
        fr.selected = new Set([poly.id]);
        fr.commit();
        fitView();
        fr.render();
        window.confirm = () => false;
        return {
          id: poly.id,
          tex: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          svg: fr.exportSVG(),
          saved: saveText(),
        };
      });
      const ordinary = JSON.parse(setup.saved).objects.find((o) => o.id === setup.id);
      assert(
        ordinary.override.fill === undefined &&
          ordinary.override.width === 1.6 &&
          ordinary.override.dash === '1.2 2',
        'ordinary polygon JSON starts unchanged'
      );
      assert(
        (() => {
          const body = setup.tex.split('\\begin{document}').at(-1),
            slices = [
              ...body.matchAll(
                /^\s*\\(?:hypPolygon|hypSegment)\[main,line width=1\.6pt,dotted\]/gm
              ),
            ];
          return slices.length >= 1 && slices.length <= 3 && !setup.tex.includes('\\fill[');
        })(),
        'ordinary unfilled polygon keeps all three hyperbolic sides and has no authored fill'
      );
      assert(
        setup.svg.includes('class="poly-fill"') && setup.svg.includes('fill="none"'),
        'ordinary SVG fill stays none'
      );
      const capture = () =>
        page.evaluate((id) => {
          const o = objectById(id),
            outline = document.querySelector(`#sceneLayer path.object[data-id="${id}"]`),
            fill = document.querySelector(`#sceneLayer path.poly-fill[data-id="${id}"]`);
          return {
            override: { ...o.override },
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
            saved: saveText(),
            canvas: {
              stroke: outline.getAttribute('stroke'),
              fill: fill.getAttribute('fill'),
              opacity: fill.getAttribute('fill-opacity'),
            },
          };
        }, setup.id);
      const choose = async (n) => {
        const at = await page.evaluate((id) => {
          const r = resolve(id),
            q = toScreen(H.lerp(r.points[0], r.points[1], 0.5)),
            box = document.getElementById('canvas').getBoundingClientRect();
          return { x: box.left + q.x, y: box.top + q.y, pick: HyperFig.objectAtScreenPoint(q) };
        }, setup.id);
        assert(
          at.pick === setup.id,
          'real right-click target is the polygon: ' + JSON.stringify(at)
        );
        await page.mouse.click(at.x, at.y, { button: 'right' });
        await page.waitForSelector('#contextMenu', { state: 'visible' });
        assert(
          (await page.getAttribute('#contextMenu', 'data-for')) === setup.id,
          'context menu targets only the polygon'
        );
        await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: /^Fill$/ })
          .click();
        await page
          .locator('.ctx-submenu [role="menuitem"]')
          .getByText(`Palette ${n}`, { exact: true })
          .click();
        await page.waitForFunction(
          ({ id, n }) =>
            !document.getElementById('contextMenu') &&
            objectById(id).override?.color === `palette:${n - 1}`,
          { id: setup.id, n }
        );
        await waitForInteraction(page);
        return capture();
      };
      const check = (out, n, colour, hex) => {
        const outline = out.tex
            .split('\\begin{document}')
            .at(-1)
            .split('\n')
            .find((l) => l.trim().startsWith('\\hypPolygon[')),
          fill = out.tex.split('\n').find((l) => l.trim().startsWith('\\fill['));
        assert(
          outline &&
            outline.trim().startsWith(`\\hypPolygon[main,${colour},line width=1.6pt,dotted]`) &&
            !outline.includes('fill=palette'),
          `Palette ${n} generated outline: ${outline}`
        );
        assert(
          fill && fill.trim().startsWith(`\\fill[${colour},fill opacity=0.35]`),
          `Palette ${n} generated fill: ${fill}`
        );
        assert(
          out.canvas.stroke === hex &&
            out.canvas.fill === hex &&
            Number(out.canvas.opacity) === 0.35,
          `Palette ${n} canvas: ${JSON.stringify(out.canvas)}`
        );
        assert(
          out.svg.includes(`fill="${hex}"`) && out.svg.includes('fill-opacity="0.35"'),
          `Palette ${n} SVG retains resolved fill`
        );
        const object = JSON.parse(out.saved).objects.find((o) => o.id === setup.id);
        assert(
          object.override.fill === 'palette' &&
            object.override.color === `palette:${n - 1}` &&
            object.override.fillOpacity === 0.35 &&
            object.override.width === 1.6 &&
            object.override.dash === '1.2 2',
          'scene JSON keeps the internal UI state and other overrides'
        );
      };
      check(await choose(1), 1, 'black', '#000000');
      const second = await choose(2);
      check(second, 2, 'red', '#ff0000');
      const optionLines = second.tex.split('\n').filter((l) => /^\\(?:hyp\w+|draw|fill)\[/.test(l));
      assert(
        optionLines.every((l) => !l.includes('fill=palette')),
        'no path option list contains the internal marker: ' + optionLines.join('\n')
      );
      compileTikZ('pilot3-palette-fill', second.tex);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 98 has one version shared by TikZ, SVG, documentation, the changelog and the PR guide', async () => {
    const versionMatches = [...html.matchAll(/const HYPERFIG_VERSION\s*=\s*'([^']+)'/g)];
    assert(
      versionMatches.length === 1 && versionMatches[0][1] === '0.9.0',
      'there is exactly one current application-version declaration'
    );
    const expected = 'HyperFig 0.9.0',
      sources = context.tikzExportSources([], 'disk', 'paper', {
        output: 'standalone',
        macros: 'inline',
        size: 'natural',
      });
    assert(
      sources.tex.startsWith('% ' + expected + '\n'),
      'TikZ starts with the application-version comment'
    );
    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    assert(changelog.startsWith('# Changelog'), 'the file has users as its audience');
    assert(
      changelog.indexOf('## [Unreleased]') < changelog.indexOf('## [0.9.0] - 2026-12-11'),
      'Unreleased comes before dated versions'
    );
    for (const heading of ['### Added', '### Changed', '### Fixed'])
      assert(changelog.includes(heading), heading + ' uses Keep a Changelog style');
    assert(
      !/Round 9[0-9]|Round [1-8][0-9]/.test(changelog),
      'the history is grouped by milestones, not rounds'
    );
    const contributing = fs.readFileSync(path.join(root, 'CONTRIBUTING.md'), 'utf8');
    assert(
      /round-N/.test(contributing) &&
        /Unreleased/.test(contributing) &&
        /outside reviewer or the owner merges/.test(contributing),
      'new rounds have branches, changelog entries and outside review'
    );
    const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
    assert(
      /<footer class="hint"><strong>HyperFig 0\.9\.0<\/strong> · <a href="CHANGELOG\.md">Changelog<\/a>/.test(
        docs
      ),
      'the generated docs footer links the version to its history'
    );
    const { browser, page, errors } = await launch();
    try {
      const svg = await page.evaluate(() => {
        window.confirm = () => true;
        HyperFig.render();
        return HyperFig.exportSVG();
      });
      assert(
        svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' + expected + ' -->\n'),
        'SVG has an XML-valid leading version comment'
      );
      assert(
        svg.includes('data-generator="' + expected + '"') &&
          svg.includes('<metadata>Generated by ' + expected + '</metadata>'),
        'SVG metadata uses the same version'
      );
      await page.goto('file://' + path.join(root, 'docs.html'));
      assert(
        (await page.locator('footer').textContent()).includes(expected),
        'the offline documentation footer shows the version'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 100 Mac shortcut labels, page-reachable commands and persistent plane guidance', async () => {
    const { browser, page, errors } = await launch();
    const point = () =>
      page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0.12, 0.06));
        HyperFig.selected = new Set([o.id]);
        HyperFig.render();
        return HyperFig.state.objects.length;
      });
    const canvasPoint = async () =>
      page.evaluate(() => {
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.53 };
      });
    const pan = async () => {
      const q = await canvasPoint();
      await page.keyboard.down('Space');
      await page.mouse.move(q.x, q.y);
      await page.mouse.down();
      await page.mouse.move(q.x + 28, q.y + 11, { steps: 5 });
      await page.mouse.up();
      await page.keyboard.up('Space');
    };
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await page.reload();
      await page.waitForTimeout(500);
      await page.evaluate(() => {
        for (const key of ['hyperfig.gtriDiagramCollapsed', 'hyperfig.planeGestureHintSeen'])
          localStorage.removeItem(key);
      });
      await page.reload();
      await page.waitForTimeout(500);
      const formatting = await page.evaluate(() => {
        const brackets = ['Ctrl+Shift+]', 'Ctrl+]', 'Ctrl+[', 'Ctrl+Shift+['];
        return {
          mac: IS_MAC_PLATFORM,
          save: formatShortcut('Ctrl+S', true),
          export: formatShortcut('Ctrl+Shift+S', true),
          redo: formatShortcut('Ctrl+Shift+Z / Ctrl+Y', true),
          option: shortcutText('Alt+drag'),
          wheel: shortcutText('Ctrl+wheel'),
          home: formatShortcut('Home'),
          modifiers: formatShortcut('Control+Alt+Shift+S', true),
          windowsSave: formatShortcut('Ctrl+S', false),
          windowsRedo: formatShortcut('Ctrl+Y', false),
          chordBrackets: brackets.map((x) => shortcutChord(x, true)),
          textBrackets: brackets.map((x) => shortcutText(x)),
          windowsBrackets: brackets.map((x) => formatShortcut(x, false)),
          optionBracket: shortcutText('Cmd+Option+Shift+['),
        };
      });
      const expectedBrackets = ['⇧⌘]', '⌘]', '⌘[', '⇧⌘['],
        windowsBrackets = ['Ctrl+Shift+]', 'Ctrl+]', 'Ctrl+[', 'Ctrl+Shift+['];
      assert(
        formatting.mac &&
          formatting.save === '⌘S' &&
          formatting.export === '⇧⌘S' &&
          formatting.redo === '⇧⌘Z' &&
          formatting.option === '⌥-drag' &&
          formatting.wheel === '⌘-scroll' &&
          formatting.home === 'Fn←' &&
          formatting.modifiers === '⌃⌥⇧S',
        'Mac formatter: ' + JSON.stringify(formatting)
      );
      assert(
        formatting.windowsSave === 'Ctrl+S' && formatting.windowsRedo === 'Ctrl+Y',
        'formatter keeps Windows/Linux labels'
      );
      assert(
        JSON.stringify(formatting.chordBrackets) === JSON.stringify(expectedBrackets) &&
          JSON.stringify(formatting.textBrackets) === JSON.stringify(expectedBrackets) &&
          JSON.stringify(formatting.windowsBrackets) === JSON.stringify(windowsBrackets) &&
          formatting.optionBracket === '⌥⇧⌘[',
        'bracket and Option chord formatting: ' + JSON.stringify(formatting)
      );
      const menus = await page.evaluate(() => ({
        newBtn: document.getElementById('newBtn').innerText,
        tikz: document.getElementById('tikzBtn').innerText,
        undo: document.getElementById('undoBtn').getAttribute('aria-label'),
        redo: document.getElementById('redoBtn').getAttribute('aria-label'),
        centre: document.getElementById('centreSelectionBtn').dataset.description,
        appText: document.getElementById('app').innerText,
        documentShortcuts: [...document.querySelectorAll('.shortcut')].map((e) => e.textContent),
        stacking: ['bringFrontBtn', 'bringForwardBtn', 'sendBackwardBtn', 'sendBackBtn'].map(
          (id) => document.getElementById(id).querySelector('.shortcut').textContent
        ),
        altAttributes: [
          ...document.querySelectorAll(
            '[title],[aria-label],[data-description],[data-tip],[data-shortcut]'
          ),
        ].flatMap((e) =>
          ['title', 'aria-label', 'data-description', 'data-tip', 'data-shortcut']
            .map((a) => e.getAttribute(a))
            .filter(Boolean)
            .filter((x) => /Ctrl\+/.test(x))
        ),
      }));
      assert(
        menus.newBtn.includes('⌥N') &&
          menus.tikz.includes('⇧⌘E') &&
          menus.undo === 'Undo (⌘Z)' &&
          menus.redo === 'Redo (⇧⌘Z)',
        'menu promises: ' + JSON.stringify(menus)
      );
      assert(
        JSON.stringify(menus.stacking) === JSON.stringify(['⇧⌘]', '⌘]', '⌘[', '⇧⌘[']),
        're-parented Edit menu has exact Mac bracket labels: ' + JSON.stringify(menus.stacking)
      );
      assert(
        !menus.appText.includes('Ctrl+') &&
          !menus.altAttributes.length &&
          menus.documentShortcuts.every((x) => !x.includes('Ctrl+')),
        'no Ctrl+ text remains in the Mac UI or document-level menus: ' +
          JSON.stringify(menus.altAttributes)
      );
      assert(
        menus.centre.includes('⌥-drag') && menus.centre.includes('Centre on selection'),
        'Centre tooltip advertises the hyperbolic move'
      );
      await page.keyboard.down('Meta');
      await page.keyboard.press('Shift+e');
      await page.keyboard.up('Meta');
      assert(
        await page.locator('#tikzExportDialog').evaluate((e) => e.open),
        'Cmd+Shift+E reaches the TikZ dialog'
      );
      await page.click('#tikzCancel');
      assert((await point()) === 1);
      await page.keyboard.down('Meta');
      await page.keyboard.press('z');
      await page.keyboard.up('Meta');
      assert(await page.evaluate(() => HyperFig.state.objects.length === 0), 'Cmd+Z undoes');
      await page.keyboard.down('Meta');
      await page.keyboard.press('Shift+z');
      await page.keyboard.up('Meta');
      assert(await page.evaluate(() => HyperFig.state.objects.length === 1), 'Cmd+Shift+Z redoes');
      await page.evaluate(() => {
        HyperFig.selected = new Set([HyperFig.state.objects[0].id]);
      });
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Mac delete arrives as Backspace and deletes the selection'
      );
      await point();
      await page.evaluate(() => {
        state.view.cx = 0.37;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', code: 'ArrowLeft' }));
      });
      assert(
        await page.evaluate(() => state.view.cx === 0),
        'Fn+Left arrives as Home and fits the view'
      );
      await pan();
      assert(
        (await page.textContent('#message')) === '⌥-drag moves the plane hyperbolically',
        'Option-drag hint on first pan'
      );
      await page.evaluate(() => passiveMessage('sentinel'));
      await pan();
      assert(
        (await page.textContent('#message')) === 'sentinel',
        'plane gesture hint never repeats within a session'
      );
      assert(
        await page.evaluate(() => localStorage.getItem('hyperfig.planeGestureHintSeen') === '1'),
        'hint is remembered'
      );
      await page.reload();
      await page.waitForTimeout(500);
      assert(
        await page.evaluate(() => planeGestureHintShown),
        'remembered plane hint survives reload'
      );
      const fallback = await browser.newPage();
      await fallback.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'platform', { configurable: true, value: 'iPad' });
      });
      await fallback.goto('file://' + path.join(root, 'hyperfig.html'));
      assert(
        await fallback.evaluate(() => IS_MAC_PLATFORM && shortcutText('Ctrl+wheel') === '⌘-scroll'),
        'Mac detection falls back to navigator.platform / iPad'
      );
      await fallback.close();
      await page.goto('file://' + path.join(root, 'docs.html'));
      await page.waitForTimeout(250);
      const help = await page
        .locator('#shortcuts-application + .shortcut-table')
        .evaluate((table) => ({
          head: [...table.querySelectorAll('th')].map((e) => e.textContent),
          rows: [...table.querySelectorAll('tbody tr')].map((row) => ({
            id: row.id,
            cells: [...row.cells].map((cell) => cell.textContent),
          })),
        }));
      assert(
        JSON.stringify(help.head) ===
          JSON.stringify(['Windows / Linux', 'Mac', 'Action', 'Details']),
        'one two-platform shortcut table: ' + JSON.stringify(help.head)
      );
      const bracketHelp = {
          'Bring to front': ['Ctrl+Shift+]', '⇧⌘]', 'shortcut-global-ctrl-shift-close-bracket'],
          'Bring forward': ['Ctrl+]', '⌘]', 'shortcut-global-ctrl-close-bracket'],
          'Send backward': ['Ctrl+[', '⌘[', 'shortcut-global-ctrl-open-bracket'],
          'Send to back': ['Ctrl+Shift+[', '⇧⌘[', 'shortcut-global-ctrl-shift-open-bracket'],
        },
        seenBracketRows = new Set();
      for (const { id, cells: row } of help.rows) {
        assert(!row[1].includes('Ctrl+'), 'no Ctrl+ in the Mac help column: ' + row.join(' | '));
        if (row[2] === 'Redo')
          assert(row[1] === '⇧⌘Z' && !row[1].includes('⌘Y'), 'Mac Redo uses only ⇧⌘Z');
        if (row[2] === 'New')
          assert(
            row[0] === 'Alt+N' && row[1] === '⌥N' && row[3].startsWith('New scene'),
            'new shortcut conventions in both columns'
          );
        if (row[2] === 'Recentre')
          assert(row[1].includes('Fn+Left (Home)'), 'Mac fit includes Fn+Left');
        const expected = bracketHelp[row[2]];
        if (expected) {
          seenBracketRows.add(row[2]);
          assert(
            row[0] === expected[0] && row[1] === expected[1] && id === expected[2],
            'exact bracket shortcut docs: ' + JSON.stringify({ id, row })
          );
        }
      }
      assert(seenBracketRows.size === 4, 'all four stacking rows are present');
      await page.close();
      const win = await browser.newPage({ viewport: { width: 1024, height: 768 } });
      await win.goto('file://' + path.join(root, 'hyperfig.html'));
      assert(
        await win.evaluate(
          () => !IS_MAC_PLATFORM && formatShortcut('Ctrl+Shift+S') === 'Ctrl+Shift+S'
        ),
        'ordinary platform detection remains unchanged'
      );
      const confirmation = await win.evaluate(() => {
        HyperFig.constructPoint(H.C(0.2, 0));
        window.confirm = () => true;
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', altKey: true })
        );
        return HyperFig.state.objects.length;
      });
      assert(confirmation === 0, 'Alt+N reaches New in the page handler');
      await win.close();
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 100 Mac Alt+N dead-key simulation preserves guards and the TikZ replacement', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await page.reload();
      await page.waitForTimeout(500);
      assert(
        await page.evaluate(() => IS_MAC_PLATFORM),
        'targeted Mac platform simulation is active'
      );
      await page.evaluate(() => {
        window.confirm = () => true;
        HyperFig.constructPoint(H.C(0.2, 0));
        document.activeElement?.blur();
      });
      await page.keyboard.press('Alt+n');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'normal Alt+N reaches New through a real browser key event'
      );
      const out = await page.evaluate(() => {
        const fire = (target, init) => {
            HyperFig.constructPoint(H.C(0.2, 0));
            const before = HyperFig.state.objects.length,
              event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
            target.dispatchEvent(event);
            return {
              before,
              after: HyperFig.state.objects.length,
              prevented: event.defaultPrevented,
            };
          },
          canvas = document.getElementById('canvas');
        const dead = fire(canvas, { key: 'Dead', code: 'KeyN', altKey: true }),
          modified = ['ctrlKey', 'metaKey'].map((mod) =>
            fire(canvas, { key: 'n', code: 'KeyN', altKey: true, [mod]: true })
          );
        const host = document.createElement('div');
        host.innerHTML =
          '<select id="guardSelect"><option>a</option></select><textarea id="guardTextarea"></textarea><div id="guardContent" contenteditable="true" tabindex="0">text</div><div role="dialog"><button id="guardDialogButton">dialog</button></div>';
        document.body.appendChild(host);
        const guarded = [
          '#sceneName',
          '#guardSelect',
          '#guardTextarea',
          '#guardContent',
          '#newBtn',
          '#guardDialogButton',
        ].map((selector) =>
          fire(document.querySelector(selector), { key: 'Dead', code: 'KeyN', altKey: true })
        );
        const oldTikZEvent = new KeyboardEvent('keydown', {
          key: 'T',
          code: 'KeyT',
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(oldTikZEvent);
        return {
          dead,
          modified,
          guarded,
          oldTikZ: {
            open: document.getElementById('tikzExportDialog').open,
            prevented: oldTikZEvent.defaultPrevented,
          },
        };
      });
      assert(
        out.dead.after === 0 && out.dead.prevented,
        'simulated Mac key=Dead, code=KeyN invokes New and prevents browser handling: ' +
          JSON.stringify(out.dead)
      );
      for (const result of [...out.modified, ...out.guarded])
        assert(
          result.after === result.before && !result.prevented,
          'Alt+N does not bypass Ctrl/Meta or editing/menu/dialog guards: ' + JSON.stringify(out)
        );
      assert(
        !out.oldTikZ.open && !out.oldTikZ.prevented,
        'replaced Ctrl+Shift+T does not invoke TikZ'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 107 shared generalized-triangle labels are KaTeX SVG glyphs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => localStorage.removeItem('hyperfig.gtriDiagramCollapsed'));
      await page.reload();
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.waitForFunction(
        () => document.querySelectorAll('#gtDiagram [data-katex="1"]').length === 6
      );
      const labels = await page.evaluate(() =>
        [...document.querySelectorAll('#gtDiagram [data-gd-label]')].map((label) => ({
          name: label.dataset.gdLabel,
          tex: label.dataset.mathSource,
          glyphs: label.querySelectorAll('text').length,
          font: label.querySelector('text')?.getAttribute('font-family'),
          halo: label.getAttribute('stroke-width'),
          foreign: label.querySelector('foreignObject,math') !== null,
        }))
      );
      assert(
        JSON.stringify(labels.map((label) => label.name)) ===
          JSON.stringify(['α', 'β', 'γ', 'a', 'b', 'c'])
      );
      assert(
        JSON.stringify(labels.map((label) => label.tex)) ===
          JSON.stringify(['\\alpha', '\\beta', '\\gamma', 'a', 'b', 'c'])
      );
      for (const label of labels) {
        assert(
          label.glyphs === 1 && label.font === 'KaTeX_Math' && label.halo === '1.1',
          JSON.stringify(label)
        );
        assert(!label.foreign);
      }
      await page.locator('#gtDiagram [data-gd-label="α"]').hover();
      await page.waitForFunction(
        () => document.querySelector('#gtDiagram').dataset.activeFeature === 'α'
      );
      await page.waitForSelector(
        '#gtDiagram .gtri-diagram-feature.is-active[data-gd-feature="α"] .gtri-feature-label'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 100 generalized-triangle floating diagram, compact controls and cleared labels', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => localStorage.removeItem('hyperfig.gtriDiagramCollapsed'));
      await page.reload();
      await page.waitForTimeout(500);
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.waitForTimeout(200);
      for (const theme of ['light', 'dark']) {
        if (theme === 'dark') await page.click('#themeBtn');
        for (const v of [
          { width: 800, height: 600 },
          { width: 1024, height: 768 },
          { width: 1280, height: 800 },
          { width: 1440, height: 900 },
        ]) {
          await page.setViewportSize(v);
          await waitForInteraction(page);
          const out = await page.evaluate(() => {
            const strip = document.getElementById('toolStrip'),
              leaves = [
                ...document.querySelectorAll('#gtFields input,#gtFields button,#gtSolveRow>button'),
              ]
                .filter((e) => {
                  const r = e.getBoundingClientRect();
                  return r.width && r.height;
                })
                .map((e) => ({
                  name: e.id || e.textContent,
                  rect: e.getBoundingClientRect().toJSON(),
                })),
              intersections = [];
            for (let i = 0; i < leaves.length; i++)
              for (let j = i + 1; j < leaves.length; j++) {
                const a = leaves[i].rect,
                  b = leaves[j].rect;
                if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
                  intersections.push([leaves[i].name, leaves[j].name]);
              }
            const panel = document.getElementById('gtDiagramPanel'),
              r = panel.getBoundingClientRect(),
              x = document.getElementById('viewScrollX').getBoundingClientRect(),
              y = document.getElementById('viewScrollY').getBoundingClientRect();
            return {
              parent: panel.parentElement.id,
              position: getComputedStyle(panel).position,
              width: r.width,
              stripHeight: strip.getBoundingClientRect().height,
              overflow: strip.scrollWidth > strip.clientWidth,
              intersections,
              truncated: [...document.querySelectorAll('.gt-mode-toggle button')]
                .filter((b) => b.scrollWidth > b.clientWidth + 1)
                .map((b) => b.textContent),
              top: r.top >= document.getElementById('toolStrip').getBoundingClientRect().bottom,
              clearScrollbars: r.right <= y.left || r.bottom <= x.top,
              background: getComputedStyle(panel).backgroundColor,
              stripBackground: getComputedStyle(strip).backgroundColor,
            };
          });
          assert(
            out.parent === 'canvasWrap' &&
              out.position === 'absolute' &&
              out.width >= 148 &&
              out.width <= 152 &&
              !out.overflow &&
              out.top &&
              out.clearScrollbars,
            `${theme} ${v.width}: detached panel with clear edges: ${JSON.stringify(out)}`
          );
          assert(
            !out.intersections.length && !out.truncated.length,
            `${theme} ${v.width}: no overlap or truncation: ${JSON.stringify(out)}`
          );
          assert(
            out.stripHeight <= (v.width === 800 ? 225 : 180),
            `${theme} ${v.width}: compact strip height ${out.stripHeight}: ${JSON.stringify(out)}`
          );
          assert(out.background === out.stripBackground, theme + ' follows --panel');
        }
      }
      const labels = await page.evaluate(() => {
        const datasets = [
            'III',
            'IIA',
            'IAA',
            'AAA',
            'IIU',
            'IAU',
            'AAU',
            'IUU',
            'AUU',
            'UUU',
            '×IIU',
            '×IAU',
            '×AAU',
            '×IUU',
            '×AUU',
            '×UUU',
          ].map((name) => GTRIDiagram.data(name.replace('×', ''), name.startsWith('×'))),
          turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
          hits = (a, b, box) => {
            const inside = (q) =>
              q.x >= box.left && q.x <= box.right && q.y >= box.top && q.y <= box.bottom;
            if (inside(a) || inside(b)) return true;
            const corners = [
              { x: box.left, y: box.top },
              { x: box.right, y: box.top },
              { x: box.right, y: box.bottom },
              { x: box.left, y: box.bottom },
            ];
            for (let i = 0; i < 4; i++) {
              const c = corners[i],
                q = corners[(i + 1) % 4],
                s1 = turn(a, b, c),
                s2 = turn(a, b, q),
                s3 = turn(c, q, a),
                s4 = turn(c, q, b);
              if (
                s1 === 0 &&
                c.x >= Math.min(a.x, b.x) &&
                c.x <= Math.max(a.x, b.x) &&
                c.y >= Math.min(a.y, b.y) &&
                c.y <= Math.max(a.y, b.y)
              )
                return true;
              if (
                s2 === 0 &&
                q.x >= Math.min(a.x, b.x) &&
                q.x <= Math.max(a.x, b.x) &&
                q.y >= Math.min(a.y, b.y) &&
                q.y <= Math.max(a.y, b.y)
              )
                return true;
              if (s1 * s2 < 0 && s3 * s4 < 0) return true;
            }
            return false;
          };
        const collisions = [];
        for (const d of datasets)
          d.features.forEach((f, i) => {
            const w = f.type === 'side' ? (f.infinite ? 12 : 8) : 7,
              box = {
                left: f.anchor.x - w,
                right: f.anchor.x + w,
                top: f.anchor.y - 7,
                bottom: f.anchor.y + 7,
              };
            const segments = d.corners
              .map((a, j) => [a, d.corners[(j + 1) % d.corners.length]])
              .concat(d.lines.map((l) => [l.a, l.b]));
            if (segments.some(([a, b]) => hits(a, b, box)))
              collisions.push({
                name: f.name,
                box,
                hits: segments.filter(([a, b]) => hits(a, b, box)),
              });
          });
        return { collisions, svg: document.querySelector('#gtDiagram>svg')?.outerHTML };
      });
      assert(
        !labels.collisions.length,
        'no feature label touches a polygon line: ' + JSON.stringify(labels.collisions)
      );
      assert(
        labels.svg.includes('id="gtri-panel-clip"'),
        'construction extensions stay inside the diagram clip'
      );
      await page.click('#gtDiagramCollapse');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('gtDiagram').hidden &&
            localStorage.getItem('hyperfig.gtriDiagramCollapsed') === '1' &&
            document.getElementById('gtDiagramCollapse').getAttribute('aria-expanded') === 'false'
        ),
        'collapse hides and remembers content'
      );
      await page.reload();
      await page.waitForTimeout(500);
      await page.click('[data-tool="generalizedTriangle"]');
      assert(
        await page.evaluate(() => document.getElementById('gtDiagram').hidden),
        'collapsed state survives reload'
      );
      await page.click('#gtDiagramCollapse');
      assert(
        await page.evaluate(() => !document.getElementById('gtDiagram').hidden),
        'collapse control expands the diagram'
      );
      await page.click('[data-tool="select"]');
      assert(
        await page.locator('#gtDiagramPanel').isHidden(),
        'the canvas panel is shown only while the triangle tool is active'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 99 documentation renders every literal math span and cites the bibliography sources', async () => {
    const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
    const sections = [...docs.matchAll(/<section class="doc-section"[^>]*>[\s\S]*?<\/section>/g)];
    assert(sections.length >= 20, 'documentation checks cover every section, not just Isometries');
    for (const [index, section] of sections.entries()) {
      const id = /id="([^"]+)"/.exec(section[0])?.[1] || String(index);
      assert(
        findInvalidInlineMath(section[0]).length === 0,
        'literal TeX/control characters in ' +
          id +
          ': ' +
          findInvalidInlineMath(section[0]).join(' | ')
      );
    }
    const fixtures = [
      '$z mapsto z+t$',
      '$2' + String.fromCharCode(9) + 'times2$',
      '$begin{pmatrix}' + String.fromCharCode(8) + '$',
    ].join('\n');
    assert(
      findInvalidInlineMath(fixtures).length === 3,
      'the validator rejects a bare command, a tab and a backspace in formula text'
    );
    assert(
      !findInvalidInlineMath(String.raw`\newcommand\?`).length,
      'valid formula input is unchanged'
    );
    const generator = fs.readFileSync(path.join(root, 'scripts', 'generate-docs.mjs'), 'utf8');
    assert(
      /section\(\s*'isometries',\s*'Isometries',\s*String\.raw`/.test(generator) &&
        /section\(\s*'grids',\s*'Coordinate grids',\s*String\.raw`/.test(generator),
      'raw rich-text templates preserve TeX slashes'
    );
    assert(
      /const invalidMath\s*=\s*findInvalidInlineMath\(html\);\s*if\s*\(invalidMath\.length\)\s*throw Error/.test(
        generator
      ),
      'generation refuses unsafe literal formula text'
    );
    for (const [id, title] of Object.entries({
      reference_tilings: 'Triangle tilings',
      reference_trigonometry: 'Trigonometry',
      reference_surfaces: 'Surface presets',
      reference_systoles: 'Systoles',
      reference_checking: 'Checking the list',
    }))
      assert(
        docs.includes('id="' + id.replaceAll('_', '-') + '"') &&
          docs.includes('<a href="#' + id.replaceAll('_', '-') + '">' + title + '</a>'),
        title + ' bibliography group'
      );
    for (const citation of [
      'Craig D. Hodgson and Jeffrey R. Weeks',
      'Experimental Mathematics 3 (1994), no. 4, 261–274',
      'Contemporary Mathematics 629 (2014), 77–97',
      'TriangleGroupQuotients101.txt',
      'library.msri.org/books/gt3m',
      'Section 2.4',
    ])
      assert(docs.includes(citation), 'bibliography metadata: ' + citation);
    assert(
      docs.includes('of the deduplication or of geometric side pairings'),
      'verification wording is deduplication'
    );
    assert(!docs.includes('spectral deduplication'), 'outdated spectral wording is absent');
    const bibliographyTitle =
      'Symmetries, isometries and length spectra of closed hyperbolic three-manifolds';
    assert(
      !/\bspectr/i.test(docs.replaceAll(bibliographyTitle, '')),
      'docs mention no prohibited terminology outside the bibliographic title'
    );
    assert(
      !/\bspectr/i.test(
        fs.readFileSync(path.join(root, 'README.md'), 'utf8').replaceAll(bibliographyTitle, '')
      ),
      'README also avoids the removed terminology'
    );
    assert(
      !/\bspectr/i.test(generator.replaceAll(bibliographyTitle, '')),
      'generator text also avoids the removed terminology'
    );
    const appWithoutVendor = html.replace(/<script id="katex-script">[\s\S]*?<\/script>/, '');
    assert(
      !/\bspectr/i.test(appWithoutVendor),
      'app text and comments avoid the prohibited terminology'
    );
    assert(
      appWithoutVendor.includes(
        '// The finite-search bound below is due to Craig D. Hodgson and Jeffrey R. Weeks.'
      ),
      'complete() names the source of its finite systole bound'
    );
    const { browser, page, errors } = await launch();
    try {
      await page.goto('file://' + path.join(root, 'docs.html'));
      const out = await page.evaluate(() => {
        const formulas = [...document.querySelectorAll('.math .katex')],
          isometryList = document.getElementById('isometries-definitions').nextElementSibling,
          referenceGroups = [
            ...document.querySelectorAll(
              '#reference-tilings,#reference-trigonometry,#reference-surfaces,#reference-systoles,#reference-checking'
            ),
          ];
        return {
          formulas: formulas.length,
          zeroWidth: formulas.filter((e) => e.getBoundingClientRect().width <= 0).length,
          isometryFormulas: isometryList.querySelectorAll('.katex').length,
          isometryText: isometryList.textContent,
          gridFormulas: document.getElementById('grids').querySelectorAll('.katex').length,
          groups: referenceGroups.map((e) => ({
            id: e.id,
            sentences: e.nextElementSibling.textContent,
            entries: e.nextElementSibling.nextElementSibling.children.length,
          })),
        };
      });
      assert(
        out.formulas > 40 && out.zeroWidth === 0,
        'every generated KaTeX formula has nonzero rendered width: ' + JSON.stringify(out)
      );
      assert(
        out.isometryFormulas >= 12 && out.gridFormulas >= 10,
        'the previously broken Isometries and grid formulas are actual KaTeX nodes: ' +
          JSON.stringify(out)
      );
      assert(
        out.isometryText.includes('↦') &&
          out.isometryText.includes('∘') &&
          out.isometryText.includes('⋯'),
        'matrix commands map to their mathematical glyphs'
      );
      assert(
        out.groups.length === 5 &&
          out.groups.every((x) => x.sentences.trim().length > 20 && x.entries > 0),
        'each bibliography group has its use sentence and entries: ' + JSON.stringify(out.groups)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 102 Move plane mouse-only toggle matches Alt+drag in all models and cannot construct by clicking', async () => {
    const { browser, page, errors } = await launch();
    const place = async (z = { x: 0.1, y: 0.095 }) =>
      page.evaluate((z) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(H.C(z.x, z.y));
        return { x: r.left + p.x, y: r.top + p.y };
      }, z);
    const drag = async (modifiers) => {
      const p = await place();
      for (const key of modifiers) await page.keyboard.down(key);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      const during = await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor);
      await page.mouse.move(p.x + 23, p.y + 16, { steps: 5 });
      await page.mouse.up();
      for (const key of modifiers.reverse()) await page.keyboard.up(key);
      await waitForInteraction(page);
      return during;
    };
    const reset = async (model) => {
      await page.evaluate((model) => {
        setMovePlane(false);
        setTool('select');
        if (state.view.model !== model) setModel(model);
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.motion = null;
        HyperFig.selected = new Set();
        history = [];
        future = [];
        suppressRecentreClick = false;
        fitView();
        HyperFig.constructPoint(H.C(-0.4, -0.2));
        HyperFig.render();
      }, model);
      await waitForInteraction(page);
    };
    const motion = () => page.evaluate(() => JSON.stringify(HyperFig.state.view.motion || null));
    const historyCount = () => page.evaluate(() => history.length);
    try {
      const control = await page.evaluate(() => {
        const b = document.getElementById('movePlaneBtn'),
          tip = b.dataset.tip;
        return {
          pressed: b.getAttribute('aria-pressed'),
          tip,
          next: b.nextElementSibling.id,
          shortcut: b.dataset.shortcut || null,
          iconId: 'movePlaneBtn',
        };
      });
      assert(
        control.pressed === 'false' && control.next === 'centreSelectionBtn' && !control.shortcut,
        'Move plane is directly left of Centre on selection, off initially, without a key: ' +
          JSON.stringify(control)
      );
      assert(
        control.tip ===
          'Move plane: drag to move the hyperbolic plane; Shift+drag rotates (also Alt+drag with any tool)',
        'exact tooltip: ' + control.tip
      );
      const mac = await browser.newPage();
      await mac.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await mac.goto('file://' + path.join(root, 'hyperfig.html'));
      const macTip = await mac.locator('#movePlaneBtn').getAttribute('data-tip');
      await mac.close();
      assert(macTip.includes('⌥-drag'), 'Mac tooltip retains Option-drag: ' + macTip);
      for (const shift of [false, true])
        for (const model of ['disk', 'klein', 'halfplane', 'band']) {
          await reset(model);
          const modifiers = shift ? ['Alt', 'Shift'] : ['Alt'],
            before = await historyCount();
          await drag(modifiers);
          const expected = await motion(),
            expectedHistory = await historyCount();
          assert(
            expected !== 'null' && expectedHistory === before + 1,
            model + ' Alt+drag moves and adds one undo entry'
          );
          await page.click('#undoBtn');
          assert((await motion()) === 'null', 'Alt+drag undo restores the fitted transform');
          await page.click('#movePlaneBtn');
          assert((await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'true');
          assert(
            (await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor)) === 'grab',
            'grab cursor while enabled'
          );
          await page.evaluate(() => {
            HyperFig.constructPoint(H.C(0.1, 0.095));
            HyperFig.render();
          });
          const buttonBefore = await historyCount();
          const during = await drag(shift ? ['Shift'] : []),
            actual = await motion();
          assert(
            actual === expected,
            model +
              (shift ? ' Shift+drag' : ' drag') +
              ' follows the same view transform as Alt+drag over an object: ' +
              JSON.stringify({ expected, actual })
          );
          assert(during === 'grabbing', model + ' uses grabbing while dragging');
          assert(
            (await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor)) === 'grab',
            'grab cursor returns on release'
          );
          assert(
            (await historyCount()) === buttonBefore + 1,
            'one undo entry per button drag in ' + model
          );
          await page.click('#movePlaneBtn');
          assert(
            (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
            'button toggles off'
          );
        }
      await reset('disk');
      await page.click('[data-tool="point"]');
      await page.click('#movePlaneBtn');
      const startHint = await page.textContent('#message'),
        beforeClick = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          selected: [...HyperFig.selected],
          history: history.length,
          motion: JSON.stringify(state.view.motion || null),
        }));
      assert(
        startHint.includes('Click Move plane, press Escape, or choose a tool to leave'),
        'footer explains once how to leave'
      );
      const p = await place({ x: 0.16, y: 0.07 });
      await page.mouse.click(p.x, p.y);
      await waitForInteraction(page);
      const afterClick = await page.evaluate(() => ({
        objects: HyperFig.state.objects.length,
        selected: [...HyperFig.selected],
        history: history.length,
        motion: JSON.stringify(state.view.motion || null),
        enabled: movePlaneActive,
        hint: document.getElementById('message').textContent,
      }));
      assert(
        JSON.stringify({
          objects: afterClick.objects,
          selected: afterClick.selected,
          history: afterClick.history,
          motion: afterClick.motion,
        }) === JSON.stringify(beforeClick),
        'a click in Move plane mode creates/selects nothing and adds no history: ' +
          JSON.stringify({ beforeClick, afterClick })
      );
      assert(
        afterClick.enabled && afterClick.hint === startHint,
        'no repeated leave instruction after the click'
      );
      await page.keyboard.press('Escape');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'Escape leaves move mode'
      );
      await page.click('#movePlaneBtn');
      await page.focus('#sceneName');
      await page.keyboard.press('Escape');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'Escape also leaves from an input'
      );
      await page.click('#movePlaneBtn');
      await page.click('[data-tool="geodesic"]');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'choosing any tool leaves move mode'
      );
      await page.click('#movePlaneBtn');
      const zoomBefore = await page.evaluate(() => state.view.scale);
      await page.mouse.move(p.x, p.y);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await waitForInteraction(page);
      assert(
        (await page.evaluate(() => state.view.scale)) > zoomBefore,
        'wheel zoom still works in move mode'
      );
      const xy = await page.evaluate(() => ({
        cx: state.view.cx,
        cy: state.view.cy,
        motion: JSON.stringify(state.view.motion || null),
      }));
      await page.keyboard.down('Space');
      await page.mouse.down();
      await page.mouse.move(p.x + 25, p.y + 10, { steps: 4 });
      await page.mouse.up();
      await page.keyboard.up('Space');
      const pan = await page.evaluate(() => ({
        cx: state.view.cx,
        cy: state.view.cy,
        motion: JSON.stringify(state.view.motion || null),
        enabled: movePlaneActive,
      }));
      assert(
        pan.cx !== xy.cx && pan.cy !== xy.cy && pan.motion === xy.motion && pan.enabled,
        'Space+drag remains an ordinary pan in move mode: ' + JSON.stringify({ xy, pan })
      );
      await page.goto('file://' + path.join(root, 'docs.html'));
      const docs = await page.evaluate(() => ({
        getting: document.getElementById('getting-started').textContent,
        move: document.getElementById('models').textContent,
        table: [...document.querySelectorAll('#shortcuts-application + .shortcut-table tbody tr')]
          .map((row) => [...row.cells].map((c) => c.textContent))
          .filter((row) => row[2] === 'Move the plane'),
      }));
      assert(
        docs.getting.includes('Move plane') &&
          docs.move.includes('grab/grabbing') &&
          docs.move.includes('no keyboard shortcut'),
        'Getting started and model documentation describe mouse-only movement'
      );
      assert(
        docs.table.length === 2 &&
          docs.table.some(
            (row) => row[0] === 'Move plane button (no key)' && row[3].includes('Escape')
          ),
        'shortcut table includes the button and modifier route: ' + JSON.stringify(docs.table)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 102 every ordinary curve tool uses the main style and Paper resolves black solid curves', async () => {
    const { browser, page, errors } = await launch();
    const cases = [
      {
        name: 'geodesic',
        tool: 'geodesic',
        type: 'geodesic',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'segment',
        tool: 'segment',
        type: 'segment',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'ray',
        tool: 'ray',
        type: 'ray',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'perpendicular bisector',
        tool: 'bisector',
        type: 'geodesic',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'angle bisector',
        tool: 'angleBisector',
        type: 'geodesic',
        points: [
          [-0.4, -0.1],
          [0, 0],
          [0.35, -0.25],
        ],
      },
      {
        name: 'drop perpendicular',
        tool: 'perpendicular',
        type: 'geodesic',
        axis: true,
        mode: 'perpendicular',
        points: [
          [0.1, 0.4],
          [0, 0],
        ],
      },
      {
        name: 'common perpendicular',
        tool: 'commonPerp',
        type: 'commonPerp',
        axes: 2,
        points: [
          [0, 0],
          [0.2, 0],
        ],
      },
      {
        name: 'arc',
        tool: 'arc',
        type: 'arc',
        axis: true,
        points: [
          [0, 0],
          [-0.3, 0],
          [0.3, 0],
        ],
      },
      {
        name: 'circle',
        tool: 'circle',
        type: 'circle',
        points: [
          [0, 0],
          [0.2, 0.1],
        ],
      },
      {
        name: 'hypercycle',
        tool: 'hypercycle',
        type: 'hypercycle',
        axis: true,
        points: [
          [0, 0],
          [0.1, 0.4],
        ],
      },
      {
        name: 'horocycle',
        tool: 'horocycle',
        type: 'horocycle',
        points: [
          [1, 0],
          [0, 0],
        ],
      },
      {
        name: 'vertices polygon',
        tool: 'polygon',
        type: 'polygon',
        points: [
          [-0.3, -0.1],
          [0.3, -0.1],
          [0.2, 0.3],
          [0.2, 0.3],
        ],
        double: true,
      },
      { name: 'regular polygon', tool: 'polygon', type: 'polygon', regular: true, points: [] },
    ];
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const c of cases) {
        await page.evaluate((c) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.view.model = 'disk';
          fr.state.view.motion = null;
          fr.selected = new Set();
          history = [];
          future = [];
          steps = [];
          regularPolygonSession = null;
          renderCache.clear();
          fr.state.styles = clonePreset('paper');
          fitView();
          const point = (x, y) => fr.constructPoint(H.C(x, y));
          if (c.axis) {
            const a = point(-0.5, 0),
              b = point(0.5, 0);
            fr.newObject('geodesic', { parents: [a.id, b.id] });
          }
          if (c.axes === 2) {
            const a = point(-0.5, 0),
              b = point(0.5, 0),
              d = fr.constructPoint(H.C(Math.cos(Math.PI / 9), Math.sin(Math.PI / 9)), true),
              e = fr.constructPoint(
                H.C(Math.cos((2 * Math.PI) / 9), Math.sin((2 * Math.PI) / 9)),
                true
              );
            fr.newObject('geodesic', { parents: [a.id, b.id] });
            fr.newObject('geodesic', { parents: [d.id, e.id] });
          }
          fr.render();
        }, c);
        await page.click('[data-tool="' + c.tool + '"]');
        if (c.regular) {
          await page.evaluate(() => setToolOptionsOpen(true));
          await page.click('#polygonRegularMode');
          await page.click('#regularPolygonPlaceCentre');
        } else {
          for (const [i, [x, y]] of c.points.entries()) {
            const q = await page.evaluate(
              ({ x, y, i, name }) => {
                const z =
                    name === 'common perpendicular' && i === 1
                      ? H.sampleGeodesic(
                          resolve(HyperFig.state.objects.filter((o) => o.type === 'geodesic')[1].id)
                            .geo
                        )[24]
                      : H.C(x, y),
                  p = toScreen(z),
                  r = document.getElementById('canvas').getBoundingClientRect();
                return { x: p.x + r.left, y: p.y + r.top };
              },
              { x, y, i, name: c.name }
            );
            await page.mouse.click(q.x, q.y);
            await round104WaitForRender(page);
            if (c.double && x === c.points.at(-2)[0] && y === c.points.at(-2)[1]) break;
          }
          if (c.double)
            await page.mouse.click(
              ...Object.values(
                await page.evaluate(
                  ({ x, y }) => {
                    const p = toScreen(H.C(x, y)),
                      r = document.getElementById('canvas').getBoundingClientRect();
                    return { x: p.x + r.left, y: p.y + r.top };
                  },
                  { x: c.points.at(-1)[0], y: c.points.at(-1)[1] }
                )
              ),
              { clickCount: 2 }
            );
        }
        await page.waitForFunction(
          (c) =>
            HyperFig.state.objects.some((o) => o.type === c.type && (!c.mode || o.mode === c.mode)),
          c
        );
        const out = await page.evaluate((c) => {
          const o = HyperFig.state.objects
              .filter((o) => o.type === c.type && (!c.mode || o.mode === c.mode))
              .at(-1),
            paint = o && objectPaint(o);
          return (
            o && {
              type: o.type,
              style: o.style,
              stroke: paint.stroke,
              dash: paint['stroke-dasharray'],
              regular: regularPolygonDescription(o),
            }
          );
        }, c);
        assert(
          out &&
            out.type === c.type &&
            out.style === 'main' &&
            out.stroke === '#000000' &&
            out.dash === 'none',
          c.name + ' creates a black solid main-style curve: ' + JSON.stringify(out)
        );
        if (c.regular)
          assert(
            out.regular === 'Regular, 5 sides',
            'regular polygon identification: ' + JSON.stringify(out)
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 102 Plain is the new-scene default, preserves legacy sheets and exports only black solid geometry', async () => {
    assert(
      Object.keys(PRESETS)[0] === 'plain' && P('DEFAULT_NEW_SCENE_PRESET') === 'plain',
      'Plain is first and controlled by the new-scene default constant'
    );
    for (const [index, key] of KEYS.entries()) {
      const p = PRESETS.plain.styles[key],
        paper = PRESETS.paper.styles[key];
      assert(
        p.color === 'black' && p.dash === '' && p.fill === 'none',
        key + ' is black, solid and unfilled'
      );
      for (const prop of ['width', 'pointSize', 'pointShape', 'labelSize', 'arcRadius'])
        assert(p[prop] === paper[prop], key + ' preserves Paper ' + prop);
    }
    const items = KEYS.map((styleName, i) => ({
      id: styleName,
      kind: 'geodesic',
      geo: H.geodesicFromEndpoints(C(-0.5, -0.4 + i * 0.12), C(0.5, -0.4 + i * 0.12)),
      styleName,
    }));
    const tex = context.tikzDocument(items, 'disk', 'plain');
    assert(
      tex.includes('% Preset Plain') && tex.includes('\\draw[black,line width=.4pt,solid]'),
      'pure plain TikZ contains its own black boundary'
    );
    assert(
      !/\b(?:red|blue|gray|violet|green|orange)(?:![0-9]+)?\b/.test(tex),
      'plain TikZ uses no xcolour name except black'
    );
    assert(!/dash pattern|dashed|dotted|dashdot/.test(tex), 'plain TikZ contains no dash pattern');
    if (latexCheck.status === 0) compileTikZ('round102-plain', tex, true);
    const { browser, page, errors } = await launch();
    try {
      const out = await page.evaluate(() => {
        const fr = HyperFig;
        window.confirm = () => true;
        const initial = {
          preset: fr.state.styles.preset,
          palette: fr.state.styles.palette,
          order: [...document.querySelectorAll('#presetList button')].map((b) => b.textContent),
        };
        fr.state.objects = [];
        const a = fr.constructPoint(H.C(-0.4, -0.1)),
          b = fr.constructPoint(H.C(0.4, 0.2)),
          byStyle = {};
        for (const style of ['main', 'construction', 'accent', 'measure', 'measurement'])
          byStyle[style] = fr.newObject('geodesic', { parents: [a.id, b.id], style });
        const annotation = fr.newObject('measure', {
          parents: [byStyle.main.id],
          mode: 'length',
          style: 'measurement',
          show: true,
          annotateName: true,
        });
        fr.commit();
        fr.render();
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG(),
          doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
          colours = [...doc.querySelectorAll('[stroke],[fill]')].flatMap((e) =>
            [e.getAttribute('stroke'), e.getAttribute('fill')].filter(Boolean)
          );
        return { initial, tex, svg, colours: [...new Set(colours)] };
      });
      assert(
        out.initial.preset === 'plain' &&
          out.initial.order[0] === 'Plain' &&
          JSON.stringify(out.initial.palette) === JSON.stringify(PRESETS.paper.palette),
        'new app starts in Plain, listed first, with the Paper palette'
      );
      assert(
        out.colours.every((c) => ['none', 'black', '#000000', '#ffffff', '#fff'].includes(c)),
        'Plain SVG has white background and black paint only: ' + JSON.stringify(out.colours)
      );
      assert(
        !/stroke-dasharray="(?!none)[1-9]/.test(out.svg),
        'Plain SVG has no nonempty dash pattern'
      );
      assert(
        !/\b(?:red|blue|gray|green|violet|orange)(?:![0-9]+)?\b/.test(out.tex),
        'browser plain TikZ uses no other xcolour name'
      );
      const legacy = await page.evaluate(() => {
        const saved = JSON.parse(saveText());
        saved.styles.preset = 'paper';
        saved.styles.styles.measurement.color = 'red!70!black';
        loadScene(JSON.stringify(saved));
        const stored = HyperFig.state.styles.preset;
        delete saved.styles;
        loadScene(JSON.stringify(saved));
        return { stored, missing: HyperFig.state.styles.preset };
      });
      assert(
        legacy.stored === 'paper' && legacy.missing === 'paper',
        'stored styles survive, while an absent stylesheet keeps the Paper fallback: ' +
          JSON.stringify(legacy)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 102 combined Polygon keeps both modes, remembers Regular and supports legacy tool names and scenes', async () => {
    const { browser, page, errors } = await launch();
    try {
      assert(
        (await page.locator('[data-tool="polygon"]').count()) === 1 &&
          (await page.locator('[data-tool="regularPolygon"]').count()) === 0,
        'one Polygon button and no Regular polygon toolbar slot'
      );
      const label = await page.locator('[data-tool="polygon"]').getAttribute('aria-label');
      assert(label === 'Polygon (vertices or regular) (Y)', 'accessible combined Polygon name');
      await page.click('[data-tool="polygon"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('#polygonVerticesMode');
      assert(
        (await page.locator('#regularPolygonToolOptions').isHidden()) &&
          (await page.locator('#regularPolygonPlaceCentre').isHidden()),
        'Vertices hides regular controls'
      );
      assert(
        (await page.locator('#toolInstruction').textContent()).includes('Click the first vertex')
      );
      const point = async (x, y) => {
        const q = await page.evaluate(
          ({ x, y }) => {
            const p = toScreen(H.C(x, y)),
              r = document.getElementById('canvas').getBoundingClientRect();
            return { x: p.x + r.left, y: p.y + r.top };
          },
          { x, y }
        );
        await page.mouse.click(q.x, q.y);
        await waitForInteraction(page);
      };
      for (const [x, y] of [
        [-0.3, -0.1],
        [0.3, -0.1],
        [0.2, 0.3],
      ])
        await point(x, y);
      await page.keyboard.press('Enter');
      assert(
        await page.evaluate(() =>
          HyperFig.state.objects.some((o) => o.type === 'polygon' && !o.regular)
        ),
        'Vertices still constructs an ordinary polygon'
      );
      await page.click('#polygonRegularMode');
      assert(
        (await page.locator('#regularPolygonToolOptions').isVisible()) &&
          (await page.locator('#regularPolygonPlaceCentre').isVisible()),
        'Regular exposes construction, Sides and Place at centre'
      );
      assert(
        (await page.locator('#polygonRegularMode').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#polygonVerticesMode').getAttribute('aria-pressed')) === 'false',
        'segmented button state follows the mode'
      );
      await page.click('[data-tool="point"]');
      await page.keyboard.press('y');
      assert(
        await page.evaluate(() => tool === 'polygon' && polygonMode === 'regular'),
        'Y opens the remembered regular mode'
      );
      await page.click('#regularPolygonPlaceCentre');
      const made = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'polygon' && o.regular),
          scene = JSON.parse(saveText());
        const legacy = scene.objects.find((o) => o.type === 'polygon' && o.regular);
        delete legacy.regular;
        delete legacy.n;
        return {
          type: o.type,
          n: o.n,
          count: resolve(o.id).points.length,
          old: scene,
          style: o.style,
        };
      });
      assert(
        made.type === 'polygon' && made.n === 5 && made.count === 5 && made.style === 'main',
        'Regular produces the same five-sided ordinary polygon'
      );
      await page.evaluate(() => HyperFig.updateInspector());
      assert(
        (await page.locator('#polygonInspectorKind').textContent()) === 'Regular, 5 sides',
        'inspector identifies a regular polygon'
      );
      const restoredId = await page.evaluate((old) => {
        loadScene(JSON.stringify(old));
        return HyperFig.state.objects.filter((o) => o.type === 'polygon').at(-1).id;
      }, made.old);
      await page.click('[data-tab="objects"]');
      await page.click(`#objectList .obj[data-id="${restoredId}"]`);
      await page.click('#tab-selection');
      await page.waitForSelector('#polygonInspectorKind', { state: 'attached' });
      assert(
        (await page.locator('#polygonInspectorKind').textContent()) === 'Regular, 5 sides',
        'a saved regular polygon loads with the same geometry and inspector identification'
      );
      await page.evaluate(() => setTool('regularPolygon'));
      assert(
        await page.evaluate(() => tool === 'polygon' && polygonMode === 'regular'),
        'legacy setTool aliases to Regular mode'
      );
      await page.reload();
      await page.waitForTimeout(500);
      await page.keyboard.press('y');
      assert(
        await page.evaluate(
          () =>
            tool === 'polygon' &&
            polygonMode === 'regular' &&
            localStorage.getItem('hyperfig.polygonMode') === 'regular'
        ),
        'Regular is remembered across reloads'
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html') + '?tool=regularPolygon');
      await page.waitForTimeout(400);
      assert(
        await page.evaluate(() => polygonMode === 'regular'),
        'old URL tool name opens Regular mode'
      );
      await page.evaluate(() => {
        localStorage.setItem('hyperfig.currentTool', 'regularPolygon');
        localStorage.removeItem('hyperfig.polygonMode');
        location.href = 'hyperfig.html';
      });
      await page.waitForTimeout(500);
      assert(
        await page.evaluate(() => polygonMode === 'regular'),
        'old tool preference opens Regular mode'
      );
      await page.evaluate(() => {
        localStorage.removeItem('hyperfig.currentTool');
      });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 105 one Tiling button preserves both constructions and all legacy entry paths', async () => {
    const { browser, page, errors } = await launch();
    try {
      const metadata = await page.evaluate(
        (tessellationIcon) => ({
          count: TOOLS.length,
          tiling: document.querySelectorAll('[data-tool="tiling"]').length,
          optionGroups: document.querySelectorAll('[data-options-for="tiling"]').length,
          old: document.querySelectorAll('[data-tool="tessellation"],[data-tool="triangleTiling"]')
            .length,
          sharedIcon: ICONS.tiling === tessellationIcon,
          sources: [...document.getElementById('domainPreset').options].map((o) => o.value),
        }),
        iconData.icons.tessellation
      );
      assert(
        metadata.count === 29 &&
          metadata.tiling === 1 &&
          metadata.optionGroups === 1 &&
          metadata.old === 0 &&
          metadata.sharedIcon &&
          metadata.sources.join(',') === 'known,custom',
        'one shared icon/tool, 29 total and only two new Group sources: ' + JSON.stringify(metadata)
      );
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="tiling"]');
      for (const [id, value] of [
        ['tessP', '5'],
        ['tessQ', '4'],
        ['tessLayers', '1'],
      ])
        await page.fill('#' + id, value);
      await page.click('#tessPlaceCentre');
      await page.click('#tilingTrianglesMode');
      for (const [id, value] of [
        ['triP', '2'],
        ['triQ', '4'],
        ['triR', '5'],
        ['triLayers', '1'],
      ])
        await page.fill('#' + id, value);
      await page.selectOption('#triDraw', 'both');
      await page.selectOption('#triColour', 'checkerboard');
      await page.check('#triSwap');
      await page.click('#triPlaceCentre');
      const created = await page.evaluate(() => {
        const regular = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
          triangle = HyperFig.state.objects.find((o) => o.type === 'triangleTiling');
        return {
          plain: HyperFigApp.getScene(),
          regular: { p: val(regular.p), q: val(regular.q), layers: val(regular.layers) },
          triangle: {
            p: val(triangle.p),
            q: val(triangle.q),
            r: val(triangle.r),
            layers: val(triangle.layers),
            draw: triangle.draw,
            colouring: triangle.colouring,
            shadeABC: triangle.shadeABC,
            triangles: resolve(triangle.id).tiling.triangles.length,
            polygons: resolve(triangle.id).tiling.polygons.length,
          },
        };
      });
      assert(
        JSON.stringify(created.regular) === JSON.stringify({ p: 5, q: 4, layers: 1 }) &&
          created.triangle.p === 2 &&
          created.triangle.q === 4 &&
          created.triangle.r === 5 &&
          created.triangle.layers === 1 &&
          created.triangle.draw === 'both' &&
          created.triangle.colouring === 'checkerboard' &&
          created.triangle.shadeABC &&
          created.triangle.triangles === 10 &&
          created.triangle.polygons === 1,
        'both original constructions, colouring, layers and both mode: ' +
          JSON.stringify(created.triangle)
      );
      for (const oldName of ['tessellation', 'triangleTiling']) {
        const history = await page.evaluate((oldName) => {
          const data = HyperFigApp.getScene();
          data.tool = oldName;
          HyperFigApp.loadScene(JSON.stringify(data));
          return { tool, mode: tilingMode };
        }, oldName);
        assert(
          history.tool === 'tiling' && history.mode === oldName,
          'saved tool IDs map to Tiling with unchanged mode: ' + oldName
        );
        await page.goto('file://' + path.join(root, 'hyperfig.html') + '?tool=' + oldName);
        await page.waitForFunction(
          (oldName) => tool === 'tiling' && tilingMode === oldName,
          oldName
        );
        await page.evaluate(() => setToolOptionsOpen(true));
        assert(
          await page
            .locator(
              '#tiling' + (oldName === 'tessellation' ? 'TessellationMode' : 'TrianglesMode')
            )
            .isVisible(),
          'old URL tool aliases activate Tiling: ' + oldName
        );
        await page.evaluate((oldName) => {
          localStorage.setItem('hyperfig.currentTool', oldName);
          location.href = 'hyperfig.html';
        }, oldName);
        await page.waitForFunction(
          (oldName) => tool === 'tiling' && tilingMode === oldName,
          oldName
        );
      }
      const link = await page.evaluate((data) => {
        data.tool = 'triangleTiling';
        HyperFigApp.loadScene(JSON.stringify(data));
        return shareSceneLink();
      }, created.plain);
      await page.evaluate(() => (window.confirm = () => true));
      await page.goto(link);
      await page.waitForFunction(() => tool === 'tiling' && tilingMode === 'triangleTiling');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.some((o) => o.type === 'tessellation') &&
            HyperFig.state.objects.some((o) => o.type === 'triangleTiling')
        ),
        'compressed legacy scene links keep both objects and their original tool mode'
      );
      const legacyReflections = await page.evaluate(() => {
        for (const o of HyperFig.state.objects) {
          if (o.type === 'tessellation' || o.type === 'triangleTiling') o.visible = false;
        }
        const pq = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pq',
          kind: 'reflection',
          p: 5,
          q: 4,
          layers: 1,
        });
        const pqr = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pqr',
          kind: 'reflection',
          p: 2,
          q: 4,
          r: 5,
          layers: 1,
        });
        return { pq: resolve(pq.id), pqr: resolve(pqr.id), objects: saveText() };
      });
      assert(
        legacyReflections.pq.kind === 'tessellation' &&
          legacyReflections.pqr.kind === 'triangleTiling',
        'removed Group sources still load their saved geometry'
      );
      await page.evaluate((scene) => {
        HyperFigApp.loadScene(scene);
        const o = HyperFig.state.objects.find((o) => o.preset === 'pq');
        HyperFig.selected = new Set([o.id]);
        setTool('fundamental');
      }, legacyReflections.objects);
      await round104SettleView(page);
      assert(
        (await page.locator('#domainPreset').inputValue()) === 'pq' &&
          (await page.locator('#domainPreset option[value="pq"]').count()) === 1,
        'a legacy source remains readable as the current source rather than a new choice'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 105 Group type uses resolved generators and updates custom orientability', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      await page.selectOption('#triangleSurface', 'T2.1');
      await round104SettleView(page);
      await page.locator('#canvas').click();
      await page.evaluate(() => {
        const bolza = HyperFig.state.objects[0];
        HyperFig.selected = new Set([bolza.id]);
        showTab('group');
        HyperFig.render();
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('Fuchsian')
      );
      assert(
        (await page.textContent('#groupTypeInfo')) === 'Group: Fuchsian (orientation-preserving).',
        'Bolza reads as an orientation-preserving Fuchsian group'
      );
      const bolzaMaps = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return {
          generators: r.generators.map((generator) => ({
            reflected: generator.map.reflection,
            kind: ISO.info(generator.map).kind,
          })),
          pairErrors: r.pairs.map((pair) =>
            Math.max(
              H.dist(
                ISO.apply(pair.map, r.domain[pair.source]),
                r.domain[(pair.target + 1) % r.domain.length]
              ),
              H.dist(
                ISO.apply(pair.map, r.domain[(pair.source + 1) % r.domain.length]),
                r.domain[pair.target]
              )
            )
          ),
        };
      });
      assert(
        bolzaMaps.generators.length === 8 &&
          bolzaMaps.generators.every((g) => !g.reflected && g.kind === 'hyperbolic') &&
          bolzaMaps.pairErrors.every((error) => error < 1e-10),
        'all eight T2.1 generators are holomorphic hyperbolics with reversed endpoint order'
      );
      await page.waitForFunction(() => {
        const element = document.getElementById('groupTypeInfo');
        return (
          element &&
          element.offsetParent !== null &&
          element.parentElement.id === 'groupPanel' &&
          element.previousElementSibling?.contains(document.getElementById('groupDomainPicker'))
        );
      });
      const bolzaVisible = await page.locator('#groupTypeInfo').evaluate((element) => ({
        parent: element.parentElement.id,
        visible: element.offsetParent !== null,
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        afterPicker: element.previousElementSibling.contains(
          document.getElementById('groupDomainPicker')
        ),
      }));
      assert(
        bolzaVisible.parent === 'groupPanel' &&
          bolzaVisible.visible &&
          bolzaVisible.afterPicker &&
          bolzaVisible.width > 0 &&
          bolzaVisible.height > 0,
        'the group type is visible in the Group tab under Working domain: ' +
          JSON.stringify(bolzaVisible)
      );
      await page.evaluate(() => {
        const points = HyperDomain.preset('bolza').points,
          vertices = points.map((z) => HyperFig.constructPoint(z)),
          polygon = HyperFig.newObject('polygon', {
            parents: vertices.map((o) => o.id),
          }),
          domain = HyperFig.newObject('fundamental', {
            parents: [polygon.id],
            preset: 'custom',
            kind: 'surface',
            layers: 1,
            sidePairs: [
              [0, 4],
              [1, 5],
              [2, 6],
              [3, 7],
            ].map(([source, target]) => ({ source, target, reflected: true })),
          });
        HyperFig.selected = new Set([domain.id]);
        renderGroupPanel();
        HyperFig.render();
        Object.assign(window, { round105Polygon: polygon.id, round105Domain: domain.id });
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('orientable, genus 2')
      );
      const preserving = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects.find((o) => o.preset === 'custom').id);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          visible: document.getElementById('groupTypeInfo').offsetParent !== null,
          height: document.getElementById('groupTypeInfo').getBoundingClientRect().height,
          flags: HyperFig.state.objects
            .find((o) => o.preset === 'custom')
            .sidePairs.map((pair) => pair.reflected),
          generators: r.generators.map((generator) => ({
            reflected: generator.map.reflection,
            kind: ISO.info(generator.map).kind,
          })),
          validation: r.validation,
        };
      });
      assert(
        preserving.type === 'Group: Fuchsian (orientation-preserving) · orientable, genus 2.' &&
          preserving.visible &&
          preserving.height > 0 &&
          preserving.flags.every((flag) => flag) &&
          preserving.generators.every((g) => !g.reflected && g.kind === 'hyperbolic') &&
          preserving.validation.valid &&
          preserving.validation.type === 'closed' &&
          preserving.validation.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7),
        'unflipped pairings are validated holomorphic generators of an orientable surface'
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.round105Polygon]);
        setTool('fundamental');
      });
      await page.selectOption('#domainPreset', 'custom');
      await round104SettleView(page);
      await page.locator('[data-glue-arrow="0"]').first().click();
      await page.waitForFunction(
        () => !HyperFig.state.objects.find((o) => o.preset === 'custom').sidePairs[0].reflected
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.round105Domain]);
        showTab('group');
        renderGroupPanel();
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('non-orientable, genus 4')
      );
      const flipped = await page.evaluate(() => {
        const r = resolve(window.round105Domain);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          reflected: r.pairs.map((pair) => pair.map.reflection),
          kind: ISO.info(r.pairs[0].map).kind,
          validation: r.validation,
          area: H.polygonArea(r.domain),
          start: ISO.apply(r.pairs[0].map, r.domain[0]),
          end: ISO.apply(r.pairs[0].map, r.domain[1]),
          expectedStart: r.domain[4],
          expectedEnd: r.domain[5],
        };
      });
      assert(
        flipped.type ===
          'Group: Contains orientation-reversing elements · non-orientable, genus 4.' &&
          flipped.reflected[0] &&
          flipped.reflected.slice(1).every((value) => !value) &&
          flipped.kind === 'glide' &&
          flipped.validation.valid &&
          flipped.validation.type === 'closed' &&
          flipped.validation.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7) &&
          Math.abs(flipped.area - 4 * Math.PI) < 1e-8 &&
          H.dist(flipped.start, flipped.expectedStart) < 1e-10 &&
          H.dist(flipped.end, flipped.expectedEnd) < 1e-10,
        'a flipped pair is anti-holomorphic A→C, B→D on a validated non-orientable genus-4 surface'
      );
      const restoredOrientable = await page.evaluate(() => {
        const data = HyperFigApp.getScene();
        data.objects = [];
        data.nextId = 1;
        HyperFigApp.loadScene(JSON.stringify(data));
        const points = HyperDomain.preset('bolza').points,
          vertices = points.map((z) => HyperFig.constructPoint(z)),
          polygon = HyperFig.newObject('polygon', {
            parents: vertices.map((o) => o.id),
          }),
          domain = HyperFig.newObject('fundamental', {
            parents: [polygon.id],
            preset: 'custom',
            kind: 'surface',
            layers: 1,
            sidePairs: [
              [0, 4],
              [1, 5],
              [2, 6],
              [3, 7],
            ].map(([source, target]) => ({ source, target, reflected: true })),
          });
        HyperFig.selected = new Set([domain.id]);
        showTab('group');
        HyperFig.render();
        const resolved = resolve(domain.id);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          cycles: resolved.validation.cycles,
          area: H.polygonArea(resolved.domain),
          validation: resolved.validation,
        };
      });
      assert(
        restoredOrientable.validation.type === 'closed' &&
          restoredOrientable.validation.valid &&
          restoredOrientable.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7),
        'the restored octagon is a closed surface with 2π cycles'
      );
      assert(
        Math.abs(restoredOrientable.area - 4 * Math.PI) < 1e-8 &&
          restoredOrientable.type ===
            'Group: Fuchsian (orientation-preserving) · orientable, genus 2.',
        'orientable genus is 1 − χ/2 = 1 + Area/(4π) = 2'
      );
      const restoredVisible = await page.locator('#groupTypeInfo').evaluate((element) => ({
        visible: element.offsetParent !== null,
        height: element.getBoundingClientRect().height,
      }));
      assert(
        restoredVisible.visible && restoredVisible.height > 0,
        'the restored gluing type and genus remain visible in the Group tab'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 102 scrollbars have no native appearance and flat track colour at all four pixels of both ends', async () => {
    const { browser, page, errors } = await launch(),
      probes = [];
    try {
      await fs.promises.mkdir(path.join(root, '.scratch', 'round102'), { recursive: true });
      for (const size of [
        { width: 800, height: 600 },
        { width: 1440, height: 900 },
      ])
        for (const theme of ['light', 'dark'])
          for (const zoomed of [false, true]) {
            await page.setViewportSize(size);
            if ((await page.evaluate(() => HyperFig.state.theme)) !== theme)
              await page.click('#themeBtn');
            if (zoomed) {
              const r = await page.locator('#canvas').boundingBox();
              await page.keyboard.down('Control');
              await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
              await page.mouse.wheel(0, -80);
              await page.keyboard.up('Control');
              await waitForInteraction(page);
            }
            await page.evaluate(() => document.activeElement?.blur());
            for (const axis of ['X', 'Y']) {
              const id = 'viewScroll' + axis + 'Input',
                input = page.locator('#' + id),
                computed = await input.evaluate((e) => ({
                  appearance: getComputedStyle(e).appearance,
                  webkit: getComputedStyle(e).webkitAppearance,
                  track: getComputedStyle(e).getPropertyValue('--line').trim(),
                  thumb: getComputedStyle(e, '::-webkit-slider-thumb').borderRadius,
                }));
              assert(
                computed.appearance === 'none' && computed.webkit === 'none',
                id + ' computes native appearance:none: ' + JSON.stringify(computed)
              );
              const file = path.join(
                root,
                '.scratch',
                'round102',
                'scroll-' + size.width + '-' + theme + (zoomed ? '-zoom' : '') + '-' + axis + '.png'
              );
              await input.screenshot({ path: file });
              probes.push({ ...computed, file, size: size.width, theme, zoomed, axis });
            }
          }
      await fs.promises.writeFile(
        path.join(root, '.scratch', 'round102', 'scrollbar-probes.json'),
        JSON.stringify(probes, null, 2)
      );
      const pixel = spawnSync(
        'python3',
        [
          '-c',
          `import json,re
from pathlib import Path
from PIL import Image
probes=json.loads(Path('.scratch/round102/scrollbar-probes.json').read_text())
for p in probes:
 value=p['track'].strip()
 match=re.fullmatch(r'#([0-9a-fA-F]{6})',value) or re.fullmatch(r'rgba?\\\\(([^)]+)\\\\)',value)
 assert match,value
 if value.startswith('#'): expected=tuple(int(match.group(1)[i:i+2],16) for i in (0,2,4))
 else:
  parts=[float(x.strip()) for x in match.group(1).split(',')];expected=tuple(round(x) for x in parts[:3])
 image=Image.open(p['file']).convert('RGB');w,h=image.size;y0,y1=max(0,round(h/2)-2),min(h,round(h/2)+2);x0,x1=max(0,round(w/2)-2),min(w,round(w/2)+2)
 if w>h: regions=[image.crop((0,y0,min(4,w),y1)),image.crop((max(0,w-4),y0,w,y1))]
 else: regions=[image.crop((x0,0,x1,min(4,h))),image.crop((x0,max(0,h-4),x1,h))]
 difference=max(abs(pixel-expected[i]) for region in regions for rgb in region.getdata() for i,pixel in enumerate(rgb))
 assert difference==0,{'file':p['file'],'expected':expected,'difference':difference}
print(len(probes),'bar images passed both endpoint probes')`,
        ],
        { cwd: root, encoding: 'utf8', timeout: 30000 }
      );
      assert(
        pixel.status === 0,
        'scrollbar endpoint pixel probe: ' + (pixel.stdout || '') + (pixel.stderr || '')
      );
      await page.evaluate(() => {
        setModel('disk');
        fitView();
      });
      for (const axis of ['X', 'Y']) {
        const r = await page.locator('#viewScroll' + axis + 'Input').boundingBox(),
          x = r.x + r.width / 2,
          y = r.y + r.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + (axis === 'X' ? 40 : 0), y + (axis === 'Y' ? 40 : 0), {
          steps: 6,
        });
        await page.mouse.up();
        await waitForInteraction(page);
        const result = await page.evaluate(
          (axis) => ({
            model: axis === 'X' ? state.view.cx : state.view.cy,
            value: Number(document.getElementById('viewScroll' + axis + 'Input').value),
            thumb: parseFloat(
              document
                .getElementById('viewScroll' + axis)
                .style.getPropertyValue('--thumb-position')
            ),
            mode:
              axis === 'Y'
                ? getComputedStyle(document.getElementById('viewScrollYInput')).writingMode
                : 'horizontal-tb',
          }),
          axis
        );
        assert(
          result.model > 0 && result.value > 500 && result.thumb > 50,
          'native ' +
            axis +
            ' scrollbar drag updates model, value and handle: ' +
            JSON.stringify(result)
        );
        if (axis === 'X') await page.evaluate(() => fitView());
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  const round103RegularPolygon = async (page) => {
    await page.click('[data-tool="polygon"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.click('#polygonRegularMode');
    await page.click('#regularPolygonPlaceCentre');
    await page.click('#tab-selection');
    await page.selectOption('#ovFill', 'light');
    await waitForInteraction(page);
    return page.evaluate(() => HyperFig.state.objects.find((o) => o.type === 'polygon').id);
  };

  test('Round 103 right-click opens a filled polygon context menu in the interior and on its edge', async () => {
    const { browser, page, errors } = await launch();
    try {
      const polygon = await round103RegularPolygon(page);
      await page.click('[data-tool="select"]');
      const position = await page.evaluate((id) => {
        const r = resolve(id),
          sum = r.points.reduce((a, z) => H.add(a, z), H.C()),
          centre = H.scale(sum, 1 / r.points.length),
          interior = H.add(centre, H.scale(H.sub(r.points[0], centre), 0.3)),
          edge = H.lerp(r.points[0], r.points[1], 0.5),
          a = toScreen(interior),
          b = toScreen(edge),
          rect = document.getElementById('canvas').getBoundingClientRect();
        return {
          interior: { x: rect.left + a.x, y: rect.top + a.y },
          edge: { x: rect.left + b.x, y: rect.top + b.y },
          count: HyperFig.state.objects.length,
        };
      }, polygon);
      await page.mouse.click(position.interior.x, position.interior.y, { button: 'right' });
      await waitForInteraction(page);
      assert(
        await page.locator('#contextMenu').count(),
        'right-click inside a filled polygon opens its context menu'
      );
      assert(
        await page.evaluate((id) => selected.has(id), polygon),
        'the interior click targets the polygon'
      );
      await page.evaluate(() => closeContextMenu());
      await page.mouse.click(position.edge.x, position.edge.y, { button: 'right' });
      await waitForInteraction(page);
      assert(await page.locator('#contextMenu').count(), 'the polygon edge keeps its context menu');
      assert(
        (await page.evaluate(() => HyperFig.state.objects.length)) === position.count,
        'context clicks create no objects'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 103 right-click never creates objects in any tool, including Polygon', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => TOOLS.map((entry) => entry[0]));
      for (const id of ids) {
        await page.click(`[data-tool="${id}"]`);
        const before = await page.evaluate(() => ({
          objects: JSON.stringify(HyperFig.state.objects),
          steps: steps.length,
          history: history.length,
        }));
        const rect = await page.locator('#canvas').boundingBox();
        await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2, {
          button: 'right',
        });
        await waitForInteraction(page);
        const after = await page.evaluate(() => ({
          objects: JSON.stringify(HyperFig.state.objects),
          steps: steps.length,
          history: history.length,
        }));
        assert(
          JSON.stringify(before) === JSON.stringify(after),
          'right-click creates nothing in ' + id
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

  test('Round 103 editable SVG preserves the scene and picture, rejects unsafe files and keeps Save format', async () => {
    const { browser, page, errors } = await launch();
    try {
      await round103RegularPolygon(page);
      await page.fill('#sceneName', 'Editable ]]> <script>window.__svgExecuted = true;</script>');
      await page.evaluate(() => {
        document.getElementById('sceneName').blur();
        window.confirm = () => true;
        window.__downloads = [];
        io.saveText = (name, text, type) => window.__downloads.push({ name, text, type });
        io.openText = (accept, callback) => (window.__openRequest = { accept, callback });
      });
      await page.click('#menuBtn-file');
      await page.click('#saveAsBtn');
      assert(
        JSON.stringify(
          await page.locator('input[name="saveAsFormat"]').evaluateAll((inputs) =>
            inputs.map((input) => ({
              value: input.value,
              label: input.closest('label').textContent.trim(),
            }))
          )
        ) ===
          JSON.stringify([
            { value: 'json', label: 'HyperFig scene (.json)' },
            { value: 'svg', label: 'Editable SVG (.svg)' },
          ]),
        'Save As offers exactly scene JSON and editable SVG'
      );
      await page.click('#saveAsDownload');
      const jsonDownload = await page.evaluate(() => window.__downloads.at(-1));
      assert(jsonDownload.type === 'application/json' && jsonDownload.name.endsWith('.json'));
      await page.click('#menuBtn-file');
      await page.click('#saveAsBtn');
      await page.check('input[name="saveAsFormat"][value="svg"]');
      await page.click('#saveAsDownload');
      const round = await page.evaluate(() => {
        const editable = window.__downloads.at(-1),
          normal = exportSVG(),
          doc = new DOMParser().parseFromString(editable.text, 'image/svg+xml'),
          scenes = doc.getElementsByTagNameNS('https://hyperfig.app/ns/scene/1', 'scene');
        if (!(editable.type === 'image/svg+xml' && editable.name.endsWith('.svg')))
          throw Error('editable SVG download and MIME type');
        if (!(scenes.length === 1 && scenes[0].getAttribute('version') === '1'))
          throw Error('one scene element');
        const embeddedJSON = scenes[0].textContent,
          scene = JSON.parse(embeddedJSON);
        scenes[0].parentElement.remove();
        const paper = new DOMParser().parseFromString(normal, 'image/svg+xml'),
          serializer = new XMLSerializer();
        return {
          editable: editable.text,
          embeddedJSON,
          scene,
          pictureMatches:
            serializer.serializeToString(paper.documentElement) ===
            serializer.serializeToString(doc.documentElement),
          paperHasScene: normal.includes('hyperfig:scene'),
          documentJSON: saveText(),
        };
      });
      assert(round.pictureMatches, 'removing scene metadata leaves the ordinary SVG picture');
      assert(!round.paperHasScene, 'Export → SVG remains free of embedded scene data');
      assert(JSON.stringify(round.scene) === JSON.stringify(JSON.parse(round.documentJSON)));
      assert(
        round.embeddedJSON.includes(']]>') && round.scene.name.includes('<script>'),
        'CDATA preserves delimiters and markup-looking text'
      );
      await page.click('#menuBtn-file');
      await page.click('#openBtn');
      const accept = await page.evaluate(() => window.__openRequest.accept);
      assert(accept.includes('.json') && accept.includes('.svg'), 'Open accepts both file formats');
      const reopened = await page.evaluate((source) => {
        window.__openRequest.callback(source, 'editable.svg');
        return { format: activeFileFormat, scene: saveText() };
      }, round.editable);
      assert(reopened.format === 'svg', 'opening editable SVG remembers its format');
      assert(
        JSON.stringify(JSON.parse(reopened.scene)) === JSON.stringify(round.scene),
        'scene → editable SVG → Open returns identical scene JSON'
      );
      await page.keyboard.press('Control+s');
      const repeat = await page.evaluate(() => {
        const download = window.__downloads.at(-1),
          doc = new DOMParser().parseFromString(download.text, 'image/svg+xml'),
          scene = doc.getElementsByTagNameNS('https://hyperfig.app/ns/scene/1', 'scene')[0];
        return { download, embedded: scene && JSON.parse(scene.textContent), current: saveText() };
      });
      assert(repeat.download.type === 'image/svg+xml' && !repeat.download.name.endsWith('.json'));
      assert(JSON.stringify(repeat.embedded) === JSON.stringify(JSON.parse(repeat.current)));
      await page.click('#menuBtn-file');
      await page.click('#openBtn');
      const jsonOpen = await page.evaluate((source) => {
        window.__openRequest.callback(source, 'scene.json');
        return { format: activeFileFormat, scene: saveText() };
      }, jsonDownload.text);
      assert(jsonOpen.format === 'json', 'JSON still opens through the same scene loader');
      assert(
        JSON.stringify(JSON.parse(jsonOpen.scene)) === JSON.stringify(JSON.parse(jsonDownload.text))
      );
      const rejected = await page.evaluate((source) => {
        const before = saveText(),
          foreign = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
          tampered = source.replace('"version": 1', '"version": 9'),
          malicious = source.replace(
            '</svg>',
            '<script>window.__svgExecuted = true;</script></svg>'
          ),
          html = source.replace(
            '</svg>',
            '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="window.__svgExecuted = true"/></body></foreignObject></svg>'
          ),
          report = {};
        for (const [name, text] of Object.entries({ foreign, tampered, malicious, html })) {
          window.__openRequest.callback(text, name + '.svg');
          report[name] = {
            message: document.getElementById('toolInstruction').textContent,
            unchanged: saveText() === before,
          };
        }
        return { report, executed: !!window.__svgExecuted };
      }, round.editable);
      assert(
        rejected.report.foreign.message.includes('does not contain an editable HyperFig scene')
      );
      assert(rejected.report.tampered.message.includes('Not a HyperFig v1 scene'));
      assert(rejected.report.malicious.message.includes('active or HTML content'));
      assert(rejected.report.html.message.includes('active or HTML content'));
      assert(
        Object.values(rejected.report).every((entry) => entry.unchanged) && !rejected.executed,
        'rejected SVG neither changes the scene nor executes markup'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
}

async function round107Launch() {
  const { chromium } = await import(playwright),
    browser = await chromium.launch({ args: ['--no-sandbox'] }),
    page = await browser.newPage({ viewport: { width: 1024, height: 768 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await throttleBrowserPage(page);
  await page.goto('file://' + path.join(root, 'hyperfig.html'));
  await page.waitForFunction(() => window.HyperFig && HyperFig.state);
  await page.evaluate(() => HyperFig.syncUI());
  await page.evaluate(() => document.fonts.ready);
  return { browser, page, errors };
}

test('Round 107 direct trims use arbitrary curve points, retain styles and undo atomically', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z) => {
    const at = await page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(at.x, at.y);
  };
  const reset = async (withDependent = false) =>
    page.evaluate((withDependent) => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      fr.state.view.motion = null;
      history = [];
      future = [];
      steps = [];
      fr.state.view.model = 'disk';
      trimSession = null;
      selected = new Set();
      closeContextMenu();
      renderCache.clear();
      fitView();
      const a = fr.constructPoint(H.C(-0.5, 0)),
        b = fr.constructPoint(H.C(0.5, 0)),
        geo = fr.newObject('geodesic', {
          parents: [a.id, b.id],
          style: 'accent',
          override: { width: 1.6 },
        });
      selected = new Set([geo.id]);
      if (withDependent) fr.newObject('hypercycle', { parents: [geo.id], distance: H.Num(0.3) });
      fr.commit();
      fr.render();
      return { geo: geo.id };
    }, withDependent);
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    let ids = await reset(true);
    await page.evaluate((id) => beginTrim(id, true, []), ids.geo);
    await clickModel([0.1, 0]);
    await clickModel([-0.15, 0]);
    let result = await page.evaluate(() => ({
      original: objectById('o3'),
      trimmed: state.objects
        .filter((o) => o.type === 'ray')
        .map((o) => ({
          id: o.id,
          points: o.parents.map((id) => resolve(id).point),
          width: o.override.width,
          style: o.style,
        })),
      history: history.length,
    }));
    assert(
      result.original && !result.original.visible,
      'dependent geodesic is hidden, not deleted'
    );
    assert(
      result.trimmed.length === 1 &&
        result.trimmed[0].width === 1.6 &&
        result.trimmed[0].style === 'accent'
    );
    assert(
      Math.abs(result.trimmed[0].points[0].x - 0.1) < 1e-3 &&
        Math.abs(result.trimmed[0].points[1].x + 0.15) < 1e-3
    );
    const historyBeforeUndo = result.history;
    await page.evaluate(() => HyperFig.undo());
    assert(result.history === historyBeforeUndo, 'the trim supplies its undo step');
    assert(
      await page.evaluate(
        () => objectById('o3')?.visible && !state.objects.some((o) => o.type === 'ray')
      ),
      'one undo restores the geodesic and removes the trimped points and ray'
    );

    await reset();
    await page.evaluate(() => {
      openContextMenu(400, 400, ['o3']);
    });
    await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Trim to segment…' }).click();
    await clickModel([-0.25, 0]);
    await clickModel([0.05, 0]);
    assert(
      await page.evaluate(() => {
        const s = state.objects.find((o) => o.type === 'segment');
        return (
          s &&
          Math.abs(resolve(s.parents[0]).point.x + 0.25) < 1e-3 &&
          Math.abs(resolve(s.parents[1]).point.x - 0.05) < 1e-3
        );
      }),
      'menu trim to segment projects clicks onto the geodesic'
    );

    await reset();
    await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      const a = fr.constructPoint(H.C(-0.5, 0)),
        m = fr.constructPoint(H.C(0.1, 0)),
        f = fr.constructPoint(H.C(1, 0), true);
      fr.newObject('geodesic', { parents: [a.id, f.id], style: 'accent' });
      fr.selected = new Set();
      renderCache.clear();
      fitView();
      fr.render();
      beginTrim(state.objects.find((o) => o.type === 'geodesic').id, false, [m.id, f.id]);
      return a.id && m.id;
    });
    assert(
      await page.evaluate(() => {
        const s = state.objects.find((o) => o.type === 'segment');
        return s && s.parents.some((id) => Math.abs(H.abs(resolve(id).point) - 1) < 1e-3);
      }),
      'ideal endpoints can terminate a trimmed geodesic'
    );

    await reset();
    const beforeCancel = await page.evaluate(() => ({
      count: state.objects.length,
      history: history.length,
    }));
    await page.evaluate(() => beginTrim('o3'));
    await clickModel([-0.1, 0]);
    await page.keyboard.press('Escape');
    assert(
      await page.evaluate(
        (before) => state.objects.length === before.count && history.length === before.history,
        beforeCancel
      ),
      'Escape leaves no trim operation'
    );

    await reset();
    await page.evaluate(() => {
      const f = HyperFig.constructPoint(H.C(0.1, 0));
      selected = new Set(['o3', f.id]);
      openContextMenu(400, 400, ['o3', f.id]);
    });
    await page.locator('#contextMenu .ctx-item').filter({ hasText: /^Trim/ }).click();
    if (await page.locator('.ctx-submenu [data-ctx="trim-0"]').count())
      await page.locator('.ctx-submenu [data-ctx="trim-0"]').click();
    const stillTrimming = await page.evaluate(() => !!trimSession);
    if (stillTrimming) await clickModel([0, 0]);
    const shortcut = await page.evaluate((pending) => {
      const segment = state.objects.find((o) => o.type === 'segment');
      return {
        pending,
        points: segment ? segment.parents.map((id) => resolve(id).point.x) : [],
      };
    }, stillTrimming);
    assert(
      shortcut.points.length === 2 &&
        shortcut.points.some((x) => Math.abs(x - 0.1) < 1e-3) &&
        shortcut.points.some((x) => Math.abs(x - (shortcut.pending ? 0 : -0.5)) < 5e-3),
      'selected-point trim: ' + JSON.stringify(shortcut)
    );
    fs.mkdirSync(path.join(root, '.scratch', 'round107'), { recursive: true });
    await page.screenshot({
      path: path.join(root, '.scratch', 'round107', 'trim-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 trim accepts existing points in either order, including polygon vertices', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z) => {
    const at = await page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(at.x, at.y);
  };
  try {
    for (const mode of ['segment', 'ray'])
      for (const variant of ['existing-first', 'curve-first', 'both-existing', 'polygon']) {
        const ids = await page.evaluate((withPolygon) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.view.model = 'disk';
          fr.state.view.motion = null;
          history = [];
          future = [];
          steps = [];
          trimSession = null;
          selected = new Set();
          closeContextMenu();
          renderCache.clear();
          const a = fr.constructPoint(H.C(-0.5, 0.1)),
            b = fr.constructPoint(H.C(0.5, -0.1)),
            c = fr.constructPoint(H.C(0, 0.5)),
            middle = fr.constructPoint(H.C(0, 0)),
            geo = fr.newObject('geodesic', { parents: [a.id, b.id] });
          if (withPolygon) fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
          selected = new Set([geo.id]);
          fr.commit();
          fitView();
          fr.render();
          return { a: a.id, b: b.id, middle: middle.id, geo: geo.id };
        }, variant === 'polygon');
        const baseline = await page.evaluate(() => ({
          objects: JSON.stringify(state.objects),
          history: history.length,
        }));
        await page.evaluate((id) => openContextMenu(400, 400, [id]), ids.geo);
        await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: `Trim to ${mode}…` })
          .click();
        const expected =
          variant === 'polygon'
            ? [{ id: ids.a }, { id: ids.b }]
            : variant === 'both-existing'
              ? [{ id: ids.a }, { id: ids.middle }]
              : variant === 'existing-first'
                ? [{ id: ids.b }, { point: [0.25, -0.05] }]
                : [{ point: [0.25, -0.05] }, { id: ids.middle }];
        for (let i = 0; i < 2; i++) {
          const item = expected[i],
            z = item.id
              ? await page.evaluate((id) => {
                  const p = resolve(id).point;
                  return [p.x, p.y];
                }, item.id)
              : item.point;
          await clickModel(z);
          if (i === 0)
            assert(
              await page.evaluate(
                (expectedRay) =>
                  trimSession && trimSession.points.length === 1 && trimSession.ray === expectedRay,
                mode === 'ray'
              ),
              `${mode}/${variant}: the first click changes the endpoint, not the operation`
            );
        }
        const result = await page.evaluate(
          ({ type, expected }) => {
            const trimmed = state.objects.find((o) => o.type === type);
            return {
              trimmed: trimmed
                ? {
                    parents: trimmed.parents,
                    points: trimmed.parents.map((id) => resolve(id).point),
                  }
                : null,
              pending: !!trimSession,
              history: history.length,
              polygonIntact:
                !state.objects.some((o) => o.type === 'polygon') ||
                state.objects.filter((o) => o.type === 'polygon').every((o) => o.visible),
            };
          },
          { type: mode, expected }
        );
        assert(result.trimmed && !result.pending, `${mode}/${variant}: trim completes`);
        assert(
          result.trimmed.parents.length === 2 &&
            result.trimmed.points.every((p, i) =>
              expected[i].id
                ? result.trimmed.parents[i] === expected[i].id
                : Math.hypot(p.x - expected[i].point[0], p.y - expected[i].point[1]) < 0.005
            ),
          `${mode}/${variant}: existing IDs and projected points are preserved in click order`
        );
        assert(result.polygonIntact, `${mode}/${variant}: a shared polygon remains visible`);
        assert(
          result.history === baseline.history + 1,
          `${mode}/${variant}: the two-end trim commits exactly once`
        );
        await page.locator('#undoBtn').click();
        assert(
          await page.evaluate(
            (before) =>
              JSON.stringify(state.objects) === before.objects && history.length === before.history,
            baseline
          ),
          `${mode}/${variant}: one undo restores the complete original scene`
        );
      }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 repeated and bulk polygon interior angles work with one-step undo', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickVertex = async (index) => {
    const point = await page.evaluate((index) => {
      const polygon = HyperFig.state.objects.find((o) => o.type === 'polygon'),
        p = toScreen(resolve(polygon.parents[index]).point),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, index);
    await page.mouse.click(point.x, point.y);
  };
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
      const fr = HyperFig,
        A = fr.constructPoint(H.C(-0.4, 0.2)),
        B = fr.constructPoint(H.C(0.4, -0.1)),
        P = fr.constructPoint(H.C(0.1, 0.4));
      fr.newObject('polygon', { parents: [A.id, B.id, P.id] });
      fr.commit();
      fr.render();
    });
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    await page
      .evaluate(() => {
        const p = HyperFig.state.objects.find((o) => o.type === 'polygon');
        const q = toScreen(centroid(resolve(p.id).points));
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      })
      .then((p) => page.mouse.click(p.x, p.y));
    await clickVertex(0);
    await clickVertex(1);
    assert(
      await page.evaluate(() => {
        const angles = state.objects.filter(
          (o) => o.type === 'measure' && measureData(o).kind === 'angle'
        );
        return (
          angles.length === 2 &&
          JSON.stringify(angles[0].parents) !== JSON.stringify(angles[1].parents)
        );
      }),
      'successive polygon vertices retain the polygon as measurement parent'
    );
    const previousAnglesCount = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'measure').length
    );
    await page.evaluate(() => {
      selected = new Set(['o4']);
      openContextMenu(400, 400, ['o4']);
    });
    await page
      .locator('#contextMenu .ctx-item')
      .filter({ hasText: 'Show all interior angles' })
      .click();
    assert(
      await page.evaluate(() => {
        const angles = state.objects.filter(
          (o) => o.type === 'measure' && measureData(o).kind === 'angle'
        );
        return angles.length === 5 && angles.every((o) => o.show);
      }),
      'bulk command adds one shown measurement at every vertex'
    );
    await page.screenshot({
      path: path.join(root, '.scratch', 'round107', 'polygon-angles-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    await page.evaluate(() => HyperFig.undo());
    assert(
      await page.evaluate(
        (count) => state.objects.filter((o) => o.type === 'measure').length === count,
        previousAnglesCount
      ),
      'one undo removes every angle from the bulk command'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 compact strips, SVG margin precision and list-icon accessibility', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    for (const model of ['disk', 'klein']) {
      await page.evaluate((model) => setModel(model), model);
      await page.click('[data-tool="fundamental"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      const height = await page.evaluate(
        () => document.getElementById('toolStrip').getBoundingClientRect().height
      );
      assert(height < 145, `${model} Group option strip is compact: ${height}`);
    }
    await page.click('[data-tool="generalizedTriangle"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.locator('#gtQ0').fill('acosh(2)+pi/7');
    const compact = await page.evaluate(() => ({
      height: document.getElementById('toolStrip').getBoundingClientRect().height,
      fields: [...document.querySelectorAll('#gtFields input')].map((e) => ({
        id: e.id,
        width: e.getBoundingClientRect().width,
        visible: e.clientWidth >= e.scrollWidth || e.id !== 'gtQ0',
      })),
      modes: [...document.querySelectorAll('#gtFields .gt-mode-toggle')].length,
    }));
    assert(compact.height <= 180, 'strip is at most approximately 170px: ' + compact.height);
    assert(
      compact.fields.every((f) => f.width > 140 && f.visible),
      'exact expression and two-row inputs are visible: ' + JSON.stringify(compact)
    );
    assert(compact.modes === 3, 'per-vertex mode choices stay linked to the three quantities');
    await page.screenshot({
      path: path.join(root, '.scratch', 'round107', 'group-triangle-1024.jpg'),
      type: 'jpeg',
      quality: 82,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    assert(
      await page
        .locator('#gtQ0')
        .evaluate((e) => e.clientWidth >= e.scrollWidth && e.getBoundingClientRect().width > 140),
      'exact expression also fits at 1440'
    );
    await page.click('[data-tab="settings"]');
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
      const d = HyperFig.newObject('fundamental', {
        parents: [],
        preset: 'bolza',
        kind: 'surface',
        layers: 1,
      });
      HyperFig.newObject('wrappedGeodesic', {
        parents: ['o5', d.id],
        word: 'a b A B',
        pieces: [],
        length: 0,
      });
      HyperFig.selected = new Set([d.id, HyperFig.state.objects.at(-1).id]);
      showTab('group');
    });
    const overflow = await page.evaluate(() => {
      const panel = document.getElementById('panel-group');
      return [...panel.querySelectorAll('input,select')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.id);
    });
    assert(
      !overflow.length,
      'Group fields fit at narrow inspector width: ' + JSON.stringify(overflow)
    );
    await page.click('[data-tool="tiling"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    assert(
      await page
        .locator('#tilingTessellationMode')
        .evaluate((e) => getComputedStyle(e).fontSize === '12px'),
      'tiling switch has 12px text'
    );
    assert(
      await page.evaluate(
        () => appSettings.export.svgMarginPx !== 7.56 && appSettings.export.svgMarginPx > 7.559
      )
    );
    assert(
      (await page.locator('#prefSvgMargin').inputValue()) === '7.56',
      'displayed SVG margin is rounded only for editing'
    );
    await page.waitForTimeout(150);
    await page.locator('#prefSvgMargin').focus();
    await page.locator('#prefSvgMargin').evaluate((input) => {
      input.value = '3.25';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    // The exact value must survive the ordinary change event alone.
    assert(
      await page.evaluate(() => appSettings.export.svgMarginPx === 3.25),
      'typed SVG margin is stored exactly'
    );
    await page.evaluate(() => {
      HyperFig.constructPoint(H.C(0.1, 0.1));
      HyperFig.state.layers.push({ name: 'Layer 2', visible: true, locked: false });
      renderLayers();
    });
    const layerNames = await page
      .locator('#layers button.iconbtn')
      .evaluateAll((bs) =>
        bs.map((b) => [b.title, b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])
      );
    assert(layerNames.some((x) => x[0] === 'Hide Layer 2' && x[1] === x[0] && x[2] === 'true'));
    assert(layerNames.some((x) => x[0] === 'Lock Layer 2' && x[1] === x[0] && x[2] === 'false'));
    const objectButtons = await page.locator('#objectList [data-icon-action]').evaluateAll((bs) =>
      bs.map((b) => ({
        action: b.dataset.iconAction,
        title: b.title,
        pressed: b.getAttribute('aria-pressed'),
      }))
    );
    assert(
      objectButtons.some(
        (b) => b.action === 'visibility' && b.title === 'Hide A' && b.pressed === 'true'
      )
    );
    assert(
      objectButtons.some(
        (b) => b.action === 'lock' && b.title === 'Lock A' && b.pressed === 'false'
      )
    );
    await page.click('[data-tab="layers"]');
    await page.locator('#layers button[aria-label="Hide Layer 2"]').click();
    assert(
      (await page
        .locator('#layers button[aria-label="Show Layer 2"]')
        .getAttribute('aria-pressed')) === 'false'
    );
    await page.locator('#layers button[aria-label="Lock Layer 2"]').click();
    assert(
      (await page
        .locator('#layers button[aria-label="Unlock Layer 2"]')
        .getAttribute('aria-pressed')) === 'true'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 107 band/half-plane boundaries, wheel direction and move-plane fidelity', async () => {
  const { browser, page, errors } = await round107Launch();
  const absolute = async (z) =>
    page.evaluate((z) => {
      const p = toScreen(H.C(...z)),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y, model: fromScreen(p) };
    }, z);
  const dragAndCheck = async (dx, dy, shift = false) => {
    const start = await absolute([0.24, 0.08]);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
    const end = await absolute([0.24, 0.08]);
    if (shift) await page.keyboard.up('Shift');
    await page.mouse.up();
    assert(
      Math.hypot(end.x - (start.x + dx), end.y - (start.y + dy)) <= 1.5,
      'grabbed point stays within 1.5px: ' + JSON.stringify({ start, end, dx, dy })
    );
    assert(
      Math.abs(end.model.x - start.model.x) < 1e-9 && Math.abs(end.model.y - start.model.y) < 1e-9,
      'grabbed model point is preserved'
    );
  };
  try {
    await page.setViewportSize({ width: 1024, height: 768 });
    const boundary = await page.evaluate(() => {
      const motion = ISO.compose(
        ISO.rotation(H.C(), 0.2),
        ISO.translation(H.geodesicFromPoints(H.C(), H.C(0.3, 0)), 0.35)
      );
      HyperFig.state.view.motion = motion;
      HyperFig.state.view.model = 'band';
      HyperFig.render();
      return [...document.querySelectorAll('[data-boundary]')].map((e) =>
        Number(e.getAttribute('y1'))
      );
    });
    const expected = await page.evaluate(() =>
      [-Math.PI / 2, Math.PI / 2].map((y) => screenFromModel(H.C(0, y)).y)
    );
    assert(
      boundary.length === 2 && expected.every((y, i) => Math.abs(boundary[i] - y) < 1e-8),
      'band bounds stay on their chart lines under rotation and translation: ' +
        JSON.stringify({ boundary, expected })
    );
    await page.evaluate(() => {
      HyperFig.state.view.model = 'halfplane';
      HyperFig.render();
    });
    const axis = await page.locator('[data-boundary="1"]').getAttribute('y1');
    close(
      Number(axis),
      await page.evaluate(() => screenFromModel(H.C(0, 0)).y),
      1e-8,
      'half-plane real axis'
    );
    await page.evaluate(() => {
      HyperFig.state.view.motion = null;
      HyperFig.state.view.model = 'disk';
      fitView();
      HyperFig.render();
    });
    const before = await page.evaluate(() => toScreen(H.C()).x);
    await page.evaluate(() =>
      document.getElementById('canvas').dispatchEvent(
        new WheelEvent('wheel', {
          deltaX: 40,
          clientX: 430,
          clientY: 350,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    close(
      await page.evaluate(() => toScreen(H.C()).x),
      before - 40,
      1e-8,
      'positive horizontal wheel delta'
    );
    const beforeY = await page.evaluate(() => toScreen(H.C()).y);
    await page.evaluate(() =>
      document.getElementById('canvas').dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: 40,
          clientX: 430,
          clientY: 350,
          bubbles: true,
          cancelable: true,
        })
      )
    );
    close(
      await page.evaluate(() => toScreen(H.C()).y),
      beforeY - 40,
      1e-8,
      'positive vertical wheel delta'
    );
    await page.click('#movePlaneBtn');
    await dragAndCheck(110, -65);
    await dragAndCheck(-85, 52);
    await dragAndCheck(85, 80, true);
    await page.evaluate(() => {
      HyperFig.state.view.model = 'band';
      fitView();
      HyperFig.render();
    });
    await dragAndCheck(-120, 30);
    await dragAndCheck(75, -55);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 right-click places the last free-polygon vertex and closes', async () => {
  const { browser, page, errors } = await round107Launch();
  const screen = async (z) =>
    page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        p = toScreen(H.C(...z));
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
  const clickModel = async (z, button = 'left') => {
    const q = await screen(z);
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  };
  const reset = async ({ existing = null, regular = false } = {}) => {
    await page.evaluate(
      ({ existing, regular }) => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        history = [];
        future = [];
        steps = [];
        selected = new Set();
        polyCursor = null;
        regularPolygonSession = null;
        closeContextMenu();
        renderCache.clear();
        setMovePlane(false);
        setPolygonMode(regular ? 'regular' : 'vertices');
        setTool('polygon');
        fitView();
        const point = existing ? fr.constructPoint(H.C(...existing)) : null;
        fr.render();
        return point?.id || null;
      },
      { existing, regular }
    );
    await waitForInteraction(page);
  };
  const triangle = [
    [-0.45, -0.25],
    [0.2, -0.3],
    [0.3, 0.25],
  ];
  const last = [-0.25, 0.05];
  const polygon = () =>
    page.evaluate(() => {
      const p = state.objects.find((o) => o.type === 'polygon');
      return p
        ? {
            parents: p.parents,
            points: p.parents.map((id) => ({
              id,
              point: resolve(id).point,
              ideal: !!objectById(id).ideal,
              abs: H.abs(resolve(id).point),
            })),
          }
        : null;
    });
  try {
    await reset();
    for (const z of triangle) await clickModel(z);
    const beforeCloseHistory = await page.evaluate(() => history.length);
    await clickModel(last, 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    let result = await polygon();
    assert(result.parents.length === 4, 'right-click creates a four-vertex polygon');
    const pixelError =
      Math.hypot(result.points.at(-1).point.x - last[0], result.points.at(-1).point.y - last[1]) *
      (await page.evaluate(() => state.view.scale));
    assert(
      pixelError <= Math.SQRT2,
      'the last vertex matches the right-click at screen-pixel precision: ' +
        JSON.stringify({ pixelError, result })
    );
    assert(
      await page.evaluate(
        () => !document.getElementById('contextMenu') && tool === 'polygon' && steps.length === 0
      ),
      'no menu opens and the tool is ready for a new polygon'
    );
    assert(
      (await page.evaluate(() => history.length)) === beforeCloseHistory + 2,
      'placing the last point and closing make two undo entries, as left-click plus Enter does'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => !state.objects.some((o) => o.type === 'polygon'));
    assert(
      (await page.evaluate(() => state.objects.length)) === 4,
      'one undo removes only the polygon and retains the final point, just like left-click plus Enter'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(
      (before) =>
        state.objects.length === 3 &&
        state.objects.every((o) => o.type === 'point') &&
        history.length === before,
      beforeCloseHistory
    );
    assert(true, 'the second undo removes the final point and retains the first three');

    const existingId = await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      steps = [];
      const p = fr.constructPoint(H.C(0.4, -0.25));
      fitView();
      fr.render();
      return p.id;
    });
    await waitForInteraction(page);
    for (const z of triangle) await clickModel(z);
    await clickModel([0.4, -0.25], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(result.parents.at(-1) === existingId, 'right-click reuses an existing point');
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'point').length)) === 4,
      'reusing the point creates no duplicate'
    );

    await reset();
    for (const z of triangle) await clickModel(z);
    const first = await screen(triangle[0]);
    await page.mouse.click(first.x + 4, first.y + 2, { button: 'right' });
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(result.parents.length === 3, 'near the first vertex only closes: no duplicate');

    await reset();
    for (const z of triangle) await clickModel(z);
    await clickModel([0, 1], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    result = await polygon();
    assert(
      result.parents.length === 4 &&
        result.points.at(-1).ideal &&
        Math.abs(result.points.at(-1).abs - 1) < 1e-7,
      'a right-click on the boundary creates an ideal last vertex: ' + JSON.stringify(result)
    );

    await reset();
    await clickModel(triangle[0]);
    await clickModel(triangle[1], 'right');
    await page.waitForFunction(
      () =>
        steps.length === 2 &&
        !state.objects.some((o) => o.type === 'polygon') &&
        document
          .getElementById('toolInstruction')
          .textContent.includes('A polygon needs at least three vertices')
    );
    assert(
      !(await page.locator('#contextMenu').count()),
      'insufficient right-click closes neither polygon nor progress, and opens no menu'
    );
    await clickModel(triangle[2]);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    assert(
      (await polygon()).parents.length === 3,
      'the in-progress two points survive until Enter'
    );

    await reset({ existing: [0.1, -0.25] });
    await clickModel([0.1, -0.25], 'right');
    await page.waitForSelector('#contextMenu');
    assert(
      (await page.evaluate(() => steps.length)) === 0,
      'right-click before any vertex opens the menu'
    );

    await reset({ regular: true });
    await clickModel([0, 0]);
    await clickModel([-0.3, 0.2], 'right');
    await page.waitForFunction(
      () => regularPolygonSession && steps.length === 1 && !document.getElementById('contextMenu')
    );
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'polygon').length)) === 0,
      'regular-polygon right-click keeps its prior behaviour: no last vertex and no closure'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 Backspace removes a pending vertex without losing polygon history', async () => {
  const { browser, page, errors } = await round107Launch();
  const triangle = [
    [-0.45, -0.25],
    [0.2, -0.3],
    [0.3, 0.25],
  ];
  const clickModel = async (z, button = 'left') => {
    const p = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        s = toScreen(H.C(...z));
      return { x: r.left + s.x, y: r.top + s.y };
    }, z);
    await page.mouse.click(p.x, p.y, { button });
    await waitForInteraction(page);
  };
  const reset = async ({ existing = null, reuse = null } = {}) => {
    const ids = await page.evaluate(
      ({ existing, reuse }) => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.state.view.model = 'disk';
        history = [];
        future = [];
        steps = [];
        polygonCreatedPoints = [];
        polygonUndoContext = null;
        selected = new Set();
        closeContextMenu();
        renderCache.clear();
        setPolygonMode('vertices');
        setTool('polygon');
        let original = null;
        if (existing) original = fr.constructPoint(H.C(...existing));
        const old = reuse ? fr.constructPoint(H.C(...reuse)) : null;
        if (original) selected = new Set([original.id]);
        fitView();
        fr.render();
        return { original: original?.id || null, old: old?.id || null };
      },
      { existing, reuse }
    );
    await waitForInteraction(page);
    return ids;
  };
  const pending = () =>
    page.evaluate(() => ({
      steps: [...steps],
      points: state.objects.filter((o) => o.type === 'point').map((o) => o.id),
      polygons: state.objects.filter((o) => o.type === 'polygon').length,
      history: history.length,
      future: future.length,
      missing: steps.filter((id) => !objectById(id)),
    }));
  try {
    await reset();
    await clickModel(triangle[0]);
    await clickModel(triangle[1]);
    const beforeThird = await page.evaluate(() => snapshot());
    await clickModel(triangle[2]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 2);
    assert(
      (await pending()).points.length === 2 && !(await page.evaluate(() => objectById('o3'))),
      'Backspace removes the third pending vertex and its newly created point'
    );
    assert(
      (await page.evaluate(() => snapshot())) === beforeThird,
      'Backspace restores the scene exactly as it was before that click'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => state.objects.filter((o) => o.type === 'point').length === 1);
    assert(
      (await pending()).steps.length === 1,
      'ordinary undo keeps only the valid first pending vertex'
    );
    await page.keyboard.press('Control+Shift+z');
    await page.waitForFunction(() => state.objects.filter((o) => o.type === 'point').length === 2);
    assert(
      (await pending()).missing.length === 0 && (await pending()).steps.length === 2,
      'undo and redo retain valid pending IDs without recreating orphan points'
    );
    await clickModel(triangle[2], 'right');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    assert(
      await page.evaluate(() => {
        const polygon = state.objects.find((o) => o.type === 'polygon');
        return (
          polygon.parents.length === 3 &&
          steps.length === 0 &&
          !document.getElementById('contextMenu')
        );
      }),
      'Backspace followed by right-click completion creates a correct triangle'
    );

    const reusable = await reset({ reuse: [0.4, -0.25] });
    for (const z of triangle) await clickModel(z);
    await clickModel([0.4, -0.25]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 3);
    assert(
      await page.evaluate((id) => !!objectById(id), reusable.old),
      'Backspace preserves a point which existed before the click'
    );

    await reset();
    await clickModel(triangle[0]);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () =>
        steps.length === 0 &&
        state.objects.length === 0 &&
        document.getElementById('toolInstruction').textContent.includes('Polygon cancelled')
    );
    assert(!errors.length, errors.join(' | '));

    const selectedScene = await reset({ existing: null });
    await page.evaluate(() => {
      const fr = HyperFig,
        a = fr.constructPoint(H.C(-0.6, -0.1)),
        b = fr.constructPoint(H.C(0.6, -0.1)),
        geo = fr.newObject('geodesic', { parents: [a.id, b.id] });
      selected = new Set([geo.id]);
      fitView();
      fr.render();
      window.__protectedObject = geo.id;
    });
    for (const z of triangle) await clickModel(z);
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => steps.length === 2);
    assert(
      await page.evaluate(() => !!objectById(window.__protectedObject)),
      'Backspace during a polygon does not delete the object selected beforehand'
    );

    const selectedId = await page.evaluate(() => {
      setTool('select');
      const p = HyperFig.constructPoint(H.C(0.1, 0.3));
      selected = new Set([p.id]);
      steps = [];
      HyperFig.render();
      return p.id;
    });
    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), selectedId);
    assert(true, 'with no polygon in progress, ordinary selection deletion is unchanged');

    await reset();
    await clickModel(triangle[0]);
    const compact = await page.evaluate(() => {
      const strip = document.getElementById('toolStrip');
      return {
        mentionsBackspace: nextToolInstruction().includes('Backspace removes last'),
        noOverflow: strip.scrollWidth <= strip.clientWidth,
        viewport: innerWidth,
      };
    });
    assert(
      compact.mentionsBackspace && compact.noOverflow && compact.viewport === 1024,
      JSON.stringify(compact)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 Backspace preserves committed edits after polygon vertices', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z, button = 'left') => {
    const p = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        s = toScreen(H.C(...z));
      return { x: r.left + s.x, y: r.top + s.y };
    }, z);
    await page.mouse.click(p.x, p.y, { button });
    await waitForInteraction(page);
  };
  try {
    await page.evaluate(() => {
      HyperFig.state.objects = [];
      HyperFig.state.nextId = 1;
      history = [];
      future = [];
      steps = [];
      polygonCreatedPoints = [];
      polygonUndoContext = null;
      setPolygonMode('vertices');
      setTool('polygon');
      fitView();
      HyperFig.render();
    });
    await waitForInteraction(page);
    for (const z of [
      [-0.4, -0.2],
      [0.35, -0.25],
    ])
      await clickModel(z);
    const ids = await page.evaluate(() => ({
      first: state.objects[0].id,
      second: state.objects[1].id,
    }));
    await page.evaluate((id) => {
      HyperFig.selected = new Set([id]);
      HyperFig.updateInspector();
    }, ids.first);
    const label = page.locator('#inspector > label:first-child input');
    await label.fill('Q');
    await label.press('Tab');
    await page.waitForFunction((id) => objectById(id).label === 'Q', ids.first);
    assert((await page.evaluate(() => history.length)) === 3, 'the rename is a committed edit');

    const centreBefore = await page.evaluate(() => history.length);
    await page.locator('#centreSelectionBtn').click();
    await page.waitForFunction(
      (before) => history.length > before && !centreAnimation,
      centreBefore
    );
    assert(
      await page.evaluate(() => objectById(state.objects[0].id).label === 'Q'),
      'Centre on selection commits without altering the rename'
    );

    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), ids.second);
    assert(
      await page.evaluate(
        (id) => objectById(id).label === 'Q' && steps.length === 1 && future.length === 0,
        ids.first
      ),
      'the other edit survives and Backspace deletes the point without leaving an orphan'
    );
    const centro = await page.evaluate(() => ({ ...state.view.motion }));
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id) !== null, ids.second);
    assert(
      await page.evaluate(
        ({ first, second, motion }) => {
          const a = objectById(first);
          return (
            a.label === 'Q' &&
            steps.length === 2 &&
            steps[0] === first &&
            steps[1] === second &&
            state.objects.every((o) => o.type === 'point' || !o.parents.includes(second)) &&
            JSON.stringify(state.view.motion) === JSON.stringify(motion)
          );
        },
        { first: ids.first, second: ids.second, motion: centro }
      ),
      'undo restores the point and pending prefix while retaining the rename and view change'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 109 Backspace keeps edit identity when history is capped', async () => {
  const { browser, page, errors } = await round107Launch();
  const clickModel = async (z) => {
    const q = await page.evaluate((z) => {
      const r = document.getElementById('canvas').getBoundingClientRect(),
        p = toScreen(H.C(...z));
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  };
  try {
    await page.evaluate(() => {
      HyperFig.state.objects = [];
      HyperFig.state.nextId = 1;
      history = [];
      future = [];
      steps = [];
      polygonCreatedPoints = [];
      polygonUndoContext = null;
      setTool('point');
      fitView();
      HyperFig.render();
    });
    await clickModel([-0.45, 0.2]);
    await page.evaluate(() => {
      for (let i = 0; i < 110; i++) {
        const before = snapshot();
        state.objects[0].label = 'L' + i;
        commit(before);
      }
    });
    assert(
      (await page.evaluate(() => history.length)) === 100,
      'the fixture is at the 100-entry history cap'
    );
    await page.click('[data-tool="polygon"]');
    await waitForInteraction(page);
    const vertices = [
      [-0.4, -0.2],
      [0.35, -0.25],
    ];
    for (const z of vertices) await clickModel(z);
    const ids = await page.evaluate(() => ({
      original: state.objects.find((o) => o.label === 'L109').id,
      first: steps[0],
      second: steps[1],
    }));
    await page.evaluate((id) => {
      HyperFig.selected = new Set([id]);
      HyperFig.updateInspector();
    }, ids.original);
    const label = page.locator('#inspector > label:first-child input');
    await label.fill('Q');
    await label.press('Tab');
    await page.waitForFunction(
      (id) => objectById(id).label === 'Q' && history.length === 100,
      ids.original
    );
    await page.locator('#tab-selection').click();
    await page.waitForFunction(() => !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
    await page.keyboard.press('Backspace');
    await page.waitForFunction((id) => !objectById(id), ids.second);
    assert(
      await page.evaluate(
        ({ original, first, second }) =>
          objectById(original).label === 'Q' &&
          steps.length === 1 &&
          steps[0] === first &&
          !objectById(second) &&
          future.length === 0,
        ids
      ),
      'the cap does not make Backspace undo the rename or leave an orphan point'
    );
    await page.keyboard.press('Control+z');
    await page.waitForFunction((id) => objectById(id) !== null, ids.second);
    assert(
      await page.evaluate(
        ({ original, first, second }) =>
          objectById(original).label === 'Q' &&
          steps.length === 2 &&
          steps[0] === first &&
          steps[1] === second,
        ids
      ),
      'undo restores the deleted point and prefix while retaining the rename'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

async function round110Screen(page, z, button = null) {
  const q = await page.evaluate((z) => {
    const r = document.getElementById('canvas').getBoundingClientRect(),
      p = toScreen(H.C(...z));
    return { x: r.left + p.x, y: r.top + p.y };
  }, z);
  await page.mouse.move(q.x, q.y);
  if (button) {
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  }
  return q;
}
async function round110AtObject(page, id, button = null) {
  const q = await page.evaluate((id) => {
    const r = document.getElementById('canvas').getBoundingClientRect(),
      p = toScreen(worldResult(resolve(id)).point);
    return { x: r.left + p.x, y: r.top + p.y };
  }, id);
  await page.mouse.move(q.x, q.y);
  if (button) {
    await page.mouse.click(q.x, q.y, { button });
    await waitForInteraction(page);
  }
  return q;
}
async function round110Reset(page, model = 'disk') {
  await page.evaluate((model) => {
    HyperFig.state.objects = [];
    HyperFig.state.nextId = 1;
    HyperFig.state.view.model = model;
    delete HyperFig.state.view.motion;
    history = [];
    future = [];
    steps = [];
    selected = new Set();
    polygonCreatedPoints = [];
    polygonUndoContext = null;
    pastePlacement = null;
    trimSession = null;
    closeContextMenu();
    renderCache.clear();
    setTool('select');
    fitView();
    HyperFig.render();
  }, model);
  await waitForInteraction(page);
}
function round110Sources(page) {
  return page.evaluate(() => {
    const fr = HyperFig,
      a = fr.constructPoint(H.C(-0.35, -0.2)),
      b = fr.constructPoint(H.C(0.4, -0.15)),
      c = fr.constructPoint(H.C(0.05, 0.35)),
      p = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
    fr.selected = new Set([p.id]);
    fr.render();
    return {
      polygon: p.id,
      points: p.parents,
      coordinates: p.parents.map((id) => resolve(id).point),
      snapshot: snapshot(),
    };
  });
}
async function round110CopyTriangle(page, target) {
  await page.keyboard.press('Control+c');
  await round110Screen(page, target);
  await page.keyboard.press('Control+v');
  await page.waitForFunction(() => !!pastePlacement);
}
function round110Lengths(page, ids) {
  return page.evaluate(
    (ids) =>
      ids.map((id, i) => {
        const a = resolve(id).point,
          b = resolve(ids[(i + 1) % ids.length]).point;
        return H.dist(a, b);
      }),
    ids
  );
}
function round110MappedPoints(page, coordinates) {
  return page.evaluate((coordinates) => {
    const t = diskTranslation(pastePlacement.reference, pastePlacement.cursor);
    return coordinates.map((z) => ISO.apply(t, z));
  }, coordinates);
}
function round110PointError(page, ids, expected) {
  return page.evaluate(
    ({ ids, expected }) =>
      Math.max(
        ...ids.map((id, i) => {
          const p = resolve(id).point;
          return H.dist(p, expected[i]);
        })
      ),
    { ids, expected }
  );
}

test('Round 110 Shift+C recentres at the pointer and keeps construction state', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const point = await page.evaluate(() => HyperFig.constructPoint(H.C(-0.45, 0.1)).id);
    await round110Screen(page, [-0.45, 0.1]);
    const before = await page.evaluate(() => JSON.stringify(state.view.motion || null));
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    const centred = await page.evaluate((id) => {
      const s = toScreen(worldResult(resolve(id)).point),
        c = toScreen(H.C());
      return { distance: Math.hypot(s.x - c.x, s.y - c.y), history: history.length };
    }, point);
    assert(
      centred.distance < 1,
      'Shift+C places the point at the view centre: ' + JSON.stringify(centred)
    );
    assert(centred.history > 0, 'centring commits one undoable change');
    await page.keyboard.press('Control+z');
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion || null))) === before,
      'one undo restores the previous view motion'
    );

    await page.evaluate(() => {
      setPolygonMode('vertices');
      setTool('polygon');
    });
    for (const z of [
      [-0.45, -0.2],
      [0.4, -0.2],
    ])
      await round110Screen(page, z, 'left');
    await round110Screen(page, [0.05, -0.3], null);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    assert(
      (await page.evaluate(() => steps.length)) === 2,
      'two polygon vertices survive recentring'
    );
    await round110Screen(page, [0.05, 0.3], 'left');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
    const third = await page.evaluate(() => {
      const p = state.objects.find((o) => o.type === 'polygon').parents[2];
      return resolve(p).point;
    });
    assert(
      Math.hypot(third.x - 0.05, third.y - 0.3) < 0.005,
      'the third vertex lands at the visible clicked spot'
    );

    await round110Reset(page);
    await round110Screen(page, [1, 0]);
    const boundaryBefore = await page.evaluate(() => JSON.stringify(state.view.motion || null));
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() =>
      document.getElementById('toolInstruction').textContent.includes('inside the boundary')
    );
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion || null))) === boundaryBefore,
      'a boundary pointer makes no view motion'
    );
    await round110Screen(page, [-0.3, 0]);
    await page.keyboard.press('c');
    await page.waitForFunction(() => tool === 'circle', 'plain C still selects Circle');
    const input = await page.evaluate(() => {
      const p = HyperFig.constructPoint(H.C(0.2, 0.1));
      HyperFig.selected = new Set([p.id]);
      HyperFig.updateInspector();
      return p.id;
    });
    const field = page.locator('#inspector > label:first-child input');
    await field.fill('ab');
    await field.press('Shift+C');
    assert((await field.inputValue()) === 'abC', 'Shift+C in a text field types C');

    for (const model of ['halfplane', 'band']) {
      await round110Reset(page, model);
      const id = await page.evaluate(() => HyperFig.constructPoint(H.C(-0.3, 0.2)).id);
      const base = await page.evaluate(() => sceneMotion());
      const target = await page.evaluate((id) => sceneMotionPoint(resolve(id).point), id);
      await round110AtObject(page, id);
      await page.keyboard.press('Shift+C');
      await page.waitForFunction(() => !centreAnimation);
      const expected = await page.evaluate(
        ({ base, target }) => ({ a: diskTranslation(target, H.C()), base }),
        { base, target }
      );
      const actual = await page.evaluate(() => state.view.motion);
      const matrixError = Math.max(
        Math.abs(actual.a.x - expected.a.a.x),
        Math.abs(actual.a.y - expected.a.a.y),
        Math.abs(actual.b.x - expected.a.b.x),
        Math.abs(actual.b.y - expected.a.b.y)
      );
      assert(matrixError < 0.001, `${model}: cursor recentring matches the selection centre`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 CTRL/Cmd+V places a ghost at the pointer and commits once', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const source = await round110Sources(page);
    const before = source;
    await page.keyboard.press('Control+Shift+C');
    assert(
      await page.evaluate((id) => readClipboard().selected.includes(id), before.polygon),
      'Ctrl/Cmd+Shift+C keeps its existing copy behaviour'
    );
    const original = await round110Lengths(page, before.points);
    await page.evaluate(() => setTool('point'));
    await round110CopyTriangle(page, [0.1, -0.1]);
    await round110Screen(page, [0.35, -0.25]);
    assert(
      (await page.evaluate(() => !!pastePlacement)) &&
        (await page.evaluate(() =>
          Math.hypot(pastePlacement.cursor.x - 0.35, pastePlacement.cursor.y + 0.25)
        )) < 1e-5,
      'the ghost follows the raw pointer without snapping'
    );
    const placedExpected = await round110MappedPoints(page, source.coordinates);
    await round110Screen(page, [0.35, -0.25], 'left');
    await page.waitForFunction(
      (sourceId) =>
        !pastePlacement && state.objects.some((o) => o.type === 'polygon' && o.id !== sourceId),
      before.polygon
    );
    const pasted = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return {
        id: p.id,
        points: p.parents,
        centre: centreTarget(p.parents),
        selected: [...selected],
        history: history.length,
        tool,
      };
    });
    const lengths = await round110Lengths(page, pasted.points);
    for (let i = 0; i < original.length; i++)
      assert(Math.abs(original[i] - lengths[i]) < 1e-9, `triangle side ${i} stays congruent`);
    assert(
      (await round110PointError(page, pasted.points, placedExpected)) < 1e-9,
      'the source reference centroid is carried to the pointer without distorting the copy'
    );
    assert(
      pasted.selected.includes(pasted.id) && pasted.tool === 'point',
      'the copy is selected and the previous tool is restored'
    );
    await page.keyboard.press('Control+z');
    assert(
      (await page.evaluate(() => snapshot())) === source.snapshot,
      'one undo removes the whole paste'
    );

    await round110CopyTriangle(page, [-0.15, -0.2]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot());
        const before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'Escape restores the scene objects and parameters'
    );

    await round110CopyTriangle(page, [-0.25, -0.2]);
    await round110Screen(page, [-0.25, -0.2], 'right');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot()),
          before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'right-click restores the original objects and parameters'
    );
    assert(!(await page.locator('#contextMenu').count()), 'right-click cancellation opens no menu');

    const baselineHistory = await page.evaluate(() => ({
      history: [...history],
      future: [...future],
      motion: JSON.stringify(state.view.motion || null),
    }));
    await round110CopyTriangle(page, [0.1, 0.1]);
    await page.click('[data-tool="circle"]');
    await page.waitForFunction(() => !pastePlacement);
    assert(
      await page.evaluate((baseline) => {
        const same = JSON.parse(snapshot()),
          before = JSON.parse(baseline);
        delete same.view;
        delete before.view;
        return JSON.stringify(same) === JSON.stringify(before);
      }, source.snapshot),
      'a tool change restores the original objects and parameters'
    );
    const unchangedCancelState = await page.evaluate(() => ({
      history: [...history],
      future: [...future],
      motion: JSON.stringify(state.view.motion || null),
    }));
    assert(
      JSON.stringify(unchangedCancelState) === JSON.stringify(baselineHistory),
      'tool-change cancellation also preserves history and view motion'
    );

    await round110Reset(page);
    const inPlaceSource = await round110Sources(page);
    await page.keyboard.press('Control+Shift+C');
    await page.click('#menuBtn-edit');
    await page.click('#pastePlaceBtn');
    await page.waitForFunction(
      () => !pastePlacement && state.objects.filter((o) => o.type === 'polygon').length > 1
    );
    const inPlace = await page.evaluate((sourceId) => {
      const copy = state.objects.filter((o) => o.type === 'polygon' && o.id !== sourceId).at(-1);
      return { id: copy.id, points: copy.parents };
    }, inPlaceSource.polygon);
    assert(
      JSON.stringify(await round110Lengths(page, inPlace.points)) === JSON.stringify(original),
      'Paste in place retains the original triangle sides'
    );
    await page.click('#menuBtn-edit');
    await page.locator('#pasteBtn').click();
    await page.waitForFunction(() => state.objects.filter((o) => o.type === 'polygon').length > 2);
    const menuPaste = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return { id: p.id, points: p.parents };
    });
    assert(
      JSON.stringify(await round110Lengths(page, menuPaste.points)) === JSON.stringify(original),
      'the menu Paste button preserves in-place geometry'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 paste respects view motion and ideal points', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    const movedSource = await round110Sources(page);
    await round110Screen(page, [-0.35, -0.2]);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    await round110CopyTriangle(page, [-0.15, -0.05]);
    await round110Screen(page, [0.4, 0.2]);
    const movedExpected = await round110MappedPoints(page, movedSource.coordinates);
    await round110Screen(page, [0.4, 0.2], 'left');
    await page.waitForFunction(() => !pastePlacement);
    const moved = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'polygon').at(-1);
      return {
        points: p.parents,
        centre: centreTarget(p.parents),
        ideal: p.parents.map((id) => objectById(id).ideal),
      };
    });
    assert(
      (await round110PointError(page, moved.points, movedExpected)) < 1e-9,
      'the source reference centroid remains under the pointer after view motion'
    );

    await round110Reset(page);
    const ideal = await page.evaluate(() => {
      const fr = HyperFig,
        a = fr.constructPoint(H.C(-0.4, -0.2)),
        b = fr.constructPoint(H.C(0.35, -0.25)),
        c = fr.constructPoint(H.C(0, 1), true),
        p = fr.newObject('polygon', { parents: [a.id, b.id, c.id] });
      fr.selected = new Set([p.id]);
      fr.render();
      return c.id;
    });
    await round110CopyTriangle(page, [0.05, -0.15]);
    await round110Screen(page, [0.05, -0.15], 'left');
    await page.waitForFunction(() => !pastePlacement);
    const copiedIdeal = await page.evaluate(() => {
      const p = state.objects.filter((o) => o.type === 'point' && o.ideal);
      return p.map((o) => ({ ideal: o.ideal, radius: H.abs(resolve(o.id).point) }));
    });
    assert(
      copiedIdeal.length > 0 && copiedIdeal.every((p) => p.ideal && Math.abs(p.radius - 1) < 1e-7),
      'ideal points remain ideal after placement'
    );

    await round110Reset(page);
    await round110Screen(page, [-0.4, 0]);
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => history.length === 0);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 110 Shift+C preserves Backspace history and view motion', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round110Reset(page);
    await page.evaluate(() => {
      setPolygonMode('vertices');
      setTool('polygon');
    });
    for (const z of [
      [-0.4, -0.2],
      [0.35, -0.25],
    ])
      await round110Screen(page, z, 'left');
    await round110Screen(page, [0.0, 0.2]);
    await page.keyboard.press('Shift+C');
    await page.waitForFunction(() => !centreAnimation);
    const motion = await page.evaluate(() => JSON.stringify(state.view.motion));
    await page.keyboard.press('Backspace');
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'point').length === 1 && steps.length === 1
    );
    assert(
      (await page.evaluate(() => JSON.stringify(state.view.motion))) === motion,
      'Backspace removes the last vertex without undoing recentring'
    );
    assert(
      (await page.evaluate(() => steps.length)) === 1,
      'one pending vertex remains after Backspace'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('rendered TikZ geometry matches main in all four models', () => {
  const comparison = spawnSync(process.execPath, ['scripts/tikz-compare.mjs'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 180000,
    env: {
      ...process.env,
      HYPERFIG_COMPARE_DIR: path.join(root, '.scratch', 'tikz-geometry'),
      HYPERFIG_COMPARE_ONLY: '',
    },
  });
  console.log(comparison.stdout.trim());
  assert(
    comparison.status === 0,
    'rendered TikZ comparison: ' + comparison.stderr + comparison.stdout
  );
});

if (testConcurrency)
  while (pendingTests.length) {
    const tasks = pendingTests.splice(0, testConcurrency).map((task) => task());
    await Promise.all(tasks);
  }
await Promise.all(pendingTests);
console.log(`\n${passed} checks passed; ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
