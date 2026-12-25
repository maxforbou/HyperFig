import { eq } from '../lib/harness.mjs';
import { C, GRID, H, ISO, P, assert, assertSameLayers, assertUniqueTiles, assertVertexTouch, close, context, coronaOracle, fs, geo, html, path, pilot2RegularCheck, root, sideMidpoint, spawnSync, test, testFile, vm } from '../lib/harness.mjs';

test('Round 102b formatting is enforced', () => {
  const npm = fs.existsSync(testFile('node', 'bin', 'npm'))
    ? testFile('node', 'bin', 'npm')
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

test('Round 151 budgets and duplicate declarations are enforced', () => {
  const result = spawnSync(process.execPath, ['scripts/check-budgets.mjs'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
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
  const synced = spawnSync(process.execPath, ['scripts/build-hyperfig.mjs', '--check'], {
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
    assert(got.branch === 'triangle-group', `${p},${q}: wrong generator branch`);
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
    [() => H.triangleTiling(5, 5, 5, 5), /200,000/],
    [() => H.regularTiling(3, 7, 12), /200,000/],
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
