import { waitForState } from '../lib/harness.mjs';
import { C, H, assert, close, geo, path, root, test } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("nonconvex polygons and exact arcs", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      const vertices = [H.C(0.5, 0), H.C(0, 0.5), H.C(0.1, 0), H.C(0, -0.5)],
        polygon = newObject('polygon', {
          parents: vertices.map((z) => newObject('point', { staticPoint: z }).id),
        }),
        reflex = addPolygonVertexAngle(polygon.id, polygon.parents[2]),
        centre = newObject('point', { staticPoint: H.C() }),
        circle = newObject('circle', { parents: [centre.id], radius: H.Num(1) }),
        at = (angle, radius = 0.35) =>
          newObject('point', {
            staticPoint: H.C(radius * Math.cos(angle), radius * Math.sin(angle)),
          }),
        arc = newObject('arc', {
          parents: [circle.id, at(-0.35).id, at(0.35).id],
        }),
        quarter = newObject('arc', {
          parents: [circle.id, at(0).id, at(Math.PI / 2).id],
        }),
        axisObject = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)),
        }),
        hypercycle = newObject('hypercycle', { parents: [axisObject.id], distance: H.Num(0.5) }),
        hyperA = newObject('point', { staticPoint: H.C(-0.4133, 0.2051) }),
        hyperB = newObject('point', { staticPoint: H.C(0.4133, 0.2051) }),
        hyperArc = newObject('arc', { parents: [hypercycle.id, hyperA.id, hyperB.id] }),
        xi = H.C(1, 0),
        horoData = H.horocycle(xi, H.C(0.2, 0.3)),
        horoObject = newObject('horocycle', {
          parents: [
            newObject('point', { staticPoint: xi }).id,
            newObject('point', { staticPoint: H.C(0.2, 0.3) }).id,
          ],
        }),
        horoAt = (angle) =>
          newObject('point', {
            staticPoint: H.add(
              horoData.center,
              H.C(horoData.radius * Math.cos(angle), horoData.radius * Math.sin(angle))
            ),
          }),
        horoArc = newObject('arc', { parents: [horoObject.id, horoAt(-0.4).id, horoAt(0.4).id] }),
        measure = (o) =>
          measureData(newObject('measure', { parents: [o.id], mode: 'length', show: true })),
        ar = resolve(arc.id),
        hr = resolve(hyperArc.id),
        hor = resolve(horoArc.id),
        footA = H.pointToGeodesic(hr.from, axisObject && resolve(axisObject.id).geo).foot,
        footB = H.pointToGeodesic(hr.to, resolve(axisObject.id).geo).foot,
        wa = H.uhp(H.mul(H.conj(xi), hor.from)),
        wb = H.uhp(H.mul(H.conj(xi), hor.to));
      return {
        angles: H.polygonAngles(vertices),
        area: H.polygonArea(vertices),
        reflex: measureData(reflex),
        arc: { from: ar.from, to: ar.to, span: ar.arcRadius, length: measure(arc).value },
        quarterLength: measure(quarter).value,
        hyper: {
          from: hr.from,
          to: hr.to,
          kind: hr.arcKind,
          span: hr.arcRadius,
          actual: measure(hyperArc).value,
          expected: Math.cosh(0.5) * H.dist(footA, footB),
        },
        horo: {
          actual: measure(horoArc).value,
          expected: Math.abs(wa.x - wb.x) / wa.y,
          span: hor.arcRadius,
        },
      };
    });
    const expectedAngles = [
      1.080839000541168, 0.3929823361426461, 3.636300564733439, 0.3929823361426461,
    ];
    report.angles.forEach((x, i) => close(x, expectedAngles[i], 1e-12, 'polygon angle ' + i));
    close(report.area, 0.7800810696196869, 1e-12, 'nonconvex area');
    close(report.reflex.value, 3.636300564733439, 1e-12, 'reflex measurement');
    assert(
      report.reflex.angleOrder === 'ccw' && report.reflex.arc.length,
      'reflex arc uses the large sector'
    );
    close(report.arc.span, 0.7, 1e-12, 'short arc span');
    close(report.arc.from.x, Math.tanh(0.5) * Math.cos(0.35), 1e-12, 'exact projected endpoint x');
    close(report.arc.from.y, -Math.tanh(0.5) * Math.sin(0.35), 1e-12, 'exact projected endpoint y');
    close(report.arc.length, Math.sinh(1) * 0.7, 1e-12, 'circle arc length');
    close(report.quarterLength, (Math.sinh(1) * Math.PI) / 2, 1e-12, 'open quarter-circle length');
    assert(
      report.hyper.kind === 'hypercycle' && report.hyper.from.y > 0 && report.hyper.to.y > 0,
      'hypercycle branch'
    );
    close(report.hyper.actual, report.hyper.expected, 1e-10, 'hypercycle length');
    close(report.horo.actual, report.horo.expected, 1e-10, 'horocycle length');
    close(report.horo.span, 0.8, 1e-12, 'horocycle short span');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("gluing topology, Dirichlet centres and vertex coronas", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      const reverse = (n) => HyperDomain.oppositeRecipe(n),
        direct = (n) => reverse(n).map(([s, t]) => [s, t, 'direct']),
        validate = (n, angle, recipes) => {
          const points = HyperDomain.regularPolygon(n, angle);
          return HyperDomain.validateSurface(points, HyperDomain.makePairs(points, recipes));
        },
        hexCone = validate(6, Math.PI / 3, reverse(6)),
        squareCone = validate(4, Math.PI / 4, reverse(4)),
        badCone = validate(8, Math.PI / 2, reverse(8)),
        smallCone = validate(4, Math.PI / 3, reverse(4)),
        directHex = validate(6, Math.PI / 2, direct(6)),
        directOct = validate(8, Math.PI / 4, direct(8)),
        centres = ['p', 'q', 'r'].map((centre) => {
          const d = HyperTriangle.domain('T2.1', centre);
          let residual = 0;
          for (let i = 0; i < d.klein.length; i++)
            residual = Math.max(residual, Math.abs(H.dot(d.klein[i], d.sides[i].u) - d.sides[i].h));
          const pairs = HyperDomain.makePairs(
            d.points,
            d.pairing.map((target, source) => [source, target, 'reverse']).filter(([s, t]) => s < t)
          );
          return {
            centre,
            sides: d.points.length,
            residual,
            validation: HyperDomain.validateSurface(d.points, pairs),
          };
        }),
        bolza = HyperDomain.preset('bolza'),
        domain = { domain: bolza.points, pairs: bolza.pairs, preset: 'bolza' },
        macbeath = HyperTriangle.domain('T7.1', 'p'),
        macbeathPairs = HyperDomain.makePairs(
          macbeath.points,
          macbeath.pairing
            .map((target, source) => [source, target, 'reverse'])
            .filter(([s, t]) => s < t)
        ),
        corona2 = groupOrbitRecords(domain, 2, 'corona').length,
        corona3 = groupOrbitRecords(domain, 3, 'corona').length,
        word3 = groupOrbitRecords(domain, 3, 'word').length;
      state.objects = [];
      state.nextId = 1;
      const surface = newObject('fundamental', {
          preset: 'triangleSurface',
          kind: 'surface',
          layers: 1,
          triangleId: 'T3.1',
          triangleActionId: 'T3.1',
        }),
        before = state.objects.filter((o) => o.type === 'fundamental').length,
        tiling = createTriangleActionTiling(surface.id, 'T3.1');
      return {
        hexCone,
        squareCone,
        badCone,
        smallCone,
        directHex,
        directOct,
        centres,
        macbeath: {
          fallback: macbeath.fallback,
          recentred: macbeath.recentred,
          validation: HyperDomain.validateSurface(macbeath.points, macbeathPairs),
        },
        corona2,
        corona3,
        word3,
        before,
        after: state.objects.filter((o) => o.type === 'fundamental').length,
        clip: tiling.clipId,
        surface: surface.id,
      };
    });
    assert(
      report.hexCone.valid && report.hexCone.type === 'orbifold',
      JSON.stringify(report.hexCone)
    );
    assert(report.hexCone.orientable && report.hexCone.genus === 1, 'orientable cone genus');
    assert(JSON.stringify(report.hexCone.orders) === '[2,2]', 'hexagon cone orders');
    assert(
      report.squareCone.valid &&
        report.squareCone.genus === 1 &&
        report.squareCone.orders.join(',') === '2',
      'square orbifold'
    );
    assert(
      !report.badCone.valid && report.badCone.type === 'warning',
      '4π is not an orbifold cone'
    );
    assert(
      report.badCone.text ===
        'Not a hyperbolic surface or orbifold: vertex cycle 1 sums to 4π (more than 2π).',
      'an excessive vertex cycle does not name a surface: ' + report.badCone.text
    );
    assert(
      !report.smallCone.valid &&
        report.smallCone.text.startsWith('Not a hyperbolic surface or orbifold:') &&
        report.smallCone.text.includes('needs 2π/k') &&
        !report.smallCone.text.includes('closed surface'),
      'a non-2π/k sum below 2π keeps the cone wording: ' + report.smallCone.text
    );
    assert(report.directHex.valid && !report.directHex.orientable, 'direct hexagon orientability');
    assert(
      report.directHex.genus === 1 && report.directHex.orders.join(',') === '2,2,2',
      'projective-plane cones'
    );
    assert(
      JSON.stringify(report.directHex.cycles.map((c) => c.vertices)) ===
        JSON.stringify([
          [0, 3],
          [1, 4],
          [2, 5],
        ]),
      'direct vertex cycles: ' + JSON.stringify(report.directHex.cycles)
    );
    assert(
      report.directOct.valid && !report.directOct.orientable,
      'direct octagon is a valid non-orientable orbifold'
    );
    assert(report.directOct.orders.join(',') === '4,4,4,4', 'π/2 = 2π/4 gives four order-4 cones');
    for (const row of report.centres) {
      assert(row.residual < 1e-9, row.centre + ' Dirichlet residual ' + row.residual);
      assert(row.validation.valid && row.validation.genus === 2, row.centre + ' surface pairing');
    }
    assert(report.centres.map((x) => x.sides).join(',') === '14,18,8', 'centre side counts');
    assert(
      report.macbeath.fallback && report.macbeath.recentred && report.macbeath.validation.valid,
      'T7.1/p is explicitly recentred, not falsely called Dirichlet'
    );
    assert(report.corona2 === 49 && report.corona3 === 1681, 'vertex-corona counts');
    assert(report.word3 === 65, 'word-length convention remains distinct');
    assert(
      report.before === 1 && report.after === 1 && report.clip === report.surface,
      'Klein tiling reuses its domain: ' + JSON.stringify(report)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 240000);

test("dark ink, unconditional export content and ideal handoff", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      const A = constructPoint(H.C(-0.3, 0.1)),
        B = constructPoint(H.C(0.35, 0.2)),
        C = constructPoint(H.C(0.1, -0.25)),
        polygon = newObject('polygon', { parents: [A.id, B.id, C.id] }),
        grid = newObject('coordinateGrid', {
          mode: 'polar',
          parents: [C.id],
          space: H.Num(0.5),
          start: H.Num(0),
          n: H.Num(2),
          k: H.Num(4),
        });
      state.theme = 'dark';
      render();
      const dark = {
        main: objectPaint(polygon, 'dark').stroke,
        measure: objectPaint({ style: 'measurement' }, 'dark').stroke,
        boundary: document.querySelector('[data-boundary]').getAttribute('stroke'),
      };
      state.theme = 'light';
      window.confirm = () => {
        throw Error('export must not depend on confirm()');
      };
      const svg = exportSVG(),
        light = objectPaint(polygon, 'light').stroke,
        small = H.geodesicFromPoints(H.C(1e-7, 0), H.C(0, 1e-7));
      return { dark, light, small, svg, gridResult: resolve(grid.id) };
    });
    const luminance = (hex) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    assert(
      luminance(report.dark.main) >= 180 && luminance(report.dark.measure) >= 180,
      JSON.stringify(report.dark)
    );
    assert(report.dark.main === report.dark.boundary, 'boundary uses the same screen ink');
    assert(report.light === '#000000', 'light exports keep their original ink');
    assert(
      !report.small.diameter && Math.abs(H.orthogonalResidual(report.small)) < 1e-10,
      'small non-diameter points still construct a geodesic'
    );
    assert(
      report.gridResult.kind === 'coordinateGrid' && report.svg.includes('B</text>'),
      'grid and labels are exported without confirm(): ' + JSON.stringify(report.gridResult)
    );
    await page.goto(
      'file://' +
        path.join(root, 'hyperfig.html') +
        '#gtri=' +
        encodeURIComponent(
          JSON.stringify({
            variant: 'III',
            pattern: 'III',
            crossed: false,
            ideal: [0],
            given: ['0', 'pi/3', 'pi/4', null, null, null],
          })
        )
    );
    await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
    const handoff = await page.evaluate(() =>
      HyperFig.state.objects
        .filter((o) => o.type === 'measure' && o.gtriName)
        .map((o) => ({ name: o.gtriName, value: measureData(o).value }))
    );
    assert(
      handoff.filter((x) => x.value === Infinity).length === 2,
      'ideal handoff has two infinite sides'
    );
    assert(
      handoff.some((x) => Number.isFinite(x.value)),
      'handoff keeps its finite side'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("bisectors, angle values, readable names and common perpendiculars", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      state.decimals = 4;
      const A = constructPoint(H.C(0, 0)),
        B = constructPoint(H.C(0.8, 0)),
        bisector = newObject('geodesic', { parents: [A.id, B.id], mode: 'bisector' }),
        br = resolve(bisector.id),
        f = H.canonical(br.geo),
        equidistant = [0, 0.4, -0.7].map((t) => {
          const p = f.inv(H.C(Math.tanh(t), 0));
          return Math.abs(H.dist(p, resolve(A.id).point) - H.dist(p, resolve(B.id).point));
        }),
        angles = [Math.atan(2), 2.5, 3.1006].map((expected, i) => {
          const V = constructPoint(H.C()),
            X = constructPoint(H.C(0.3, 0)),
            Y = constructPoint(H.scale(H.rot(H.C(0.3, 0), expected), 1)),
            m = newObject('measure', { parents: [Y.id, V.id, X.id], mode: 'angle', show: true });
          return { expected, actual: measureData(m).value };
        }),
        s1 = newObject('segment', { parents: [A.id, B.id] }),
        s2 = newObject('segment', { parents: [A.id, B.id] }),
        r1 = newObject('ray', { parents: [A.id, B.id] }),
        r2 = newObject('ray', { parents: [A.id, B.id] }),
        names = [s1, s2, r1, r2].map((o) => measureLabelOf(o.id, null, 0)),
        L = 1.433301,
        x = Math.tanh(L / 4),
        orthogonal = (x) => {
          const c = (1 + x * x) / (2 * x),
            r = Math.sqrt(c * c - 1);
          return H.geodesicFromPoints(H.C(c, r), H.C(c, -r));
        },
        g1 = newObject('geodesic', { parents: [], staticGeo: orthogonal(-x) }),
        g2 = newObject('geodesic', { parents: [], staticGeo: orthogonal(x) }),
        cp = newObject('commonPerp', { parents: [g1.id, g2.id] }),
        cpr = resolve(cp.id),
        meeting = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(0, -1), H.C(0, 1)),
        }),
        asymptotic = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(1, 0), H.C(0, 1)),
        }),
        realAxis = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)),
        }),
        noCp = [meeting, asymptotic].map((other) => {
          const o = newObject('commonPerp', { parents: [realAxis.id, other.id] });
          return resolve(o.id);
        });
      selected = new Set([cp.id]);
      commit();
      render();
      const tex = makeTikZSources({
        output: 'standalone',
        macros: 'inline',
        size: 'natural',
        boundary: true,
      }).tex;
      return {
        centre: br.geo.c,
        radius: br.geo.r,
        equidistant,
        angles,
        names,
        cp: { kind: cpr.kind, cause: cpr.cause, distance: cpr.distance, feet: cpr.feet },
        noCp: noCp.map((r) => ({ kind: r.kind, cause: r.cause, distance: r.distance })),
        tex,
      };
    });
    close(report.centre.x, 1.25, 1e-12, 'bisector centre');
    close(report.centre.y, 0, 1e-12, 'bisector centre on the real axis');
    close(report.radius, 0.75, 1e-12, 'bisector radius');
    assert(
      report.equidistant.every((x) => x < 1e-10),
      'bisector equidistance: ' + report.equidistant
    );
    for (const row of report.angles) close(row.actual, row.expected, 1e-12, 'three-point angle');
    assert(
      JSON.stringify(report.names) === JSON.stringify(['s1', 's2', 'r1', 'r2']),
      'readable segment and ray names: ' + JSON.stringify(report.names)
    );
    assert(
      report.cp.kind === 'commonPerp' && report.cp.cause === 'ultraparallel',
      'resolved common perpendicular'
    );
    close(report.cp.distance, 1.433301, 1e-10, 'common perpendicular value');
    close(
      H.dist(report.cp.feet[0], report.cp.feet[1]),
      1.433301,
      1e-10,
      'common perpendicular feet'
    );
    assert(
      JSON.stringify(report.noCp.map((r) => [r.kind, r.cause, r.distance])) ===
        JSON.stringify([
          ['commonPerp', 'intersecting', 0],
          ['commonPerp', 'asymptotic', 0],
        ]),
      'explicit no-common-perpendicular causes: ' + JSON.stringify(report.noCp)
    );
    assert(/\\hypDiameter/.test(report.tex), 'common perpendicular is exported to TikZ');
    compileTikZ('round146-common-perpendicular', report.tex, true);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("generalized triangles propagate infinity and reject degeneracy", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      const plain = {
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
        },
        rows = [];
      for (const [name, values] of Object.entries(plain)) {
        state.objects = [];
        state.nextId = 1;
        const ideal = [...name].flatMap((t, i) => (t === 'A' ? [i] : [])),
          placed = gtriPlace(
            {
              base: name,
              internal: name,
              ideal,
              given: values.map(H.Num),
              crossed: false,
            },
            H.C()
          ),
          measurements = state.objects.filter(
            (o) => o.type === 'measure' && o.partKey?.startsWith('measure-side')
          ),
          expected = [0, 1, 2].map((i) => [1, 2].some((step) => name[(i + step) % 3] === 'A')),
          labels = measurements.map((m) => ({
            key: m.partKey,
            value: measureData(m).value,
            text: annotationItems(m, 'disk', false).find((it) => it.kind === 'label')?.text,
            tex: annotationItems(m, 'disk', true).find((it) => it.kind === 'label')?.text,
          }));
        rows.push({ name, ok: placed.ok, error: placed.error, expected, labels });
      }
      gtriFillForm({
        variant: 'IIA',
        internal: 'IIA',
        base: 'III',
        crossed: false,
        given: [1.2, 1, 0, null, null, 0.8].map((x) => (x === null ? null : H.Num(x))),
      });
      const fields = Array.from({ length: 6 }, (_, i) => {
          const input = $('gtQ' + i);
          return {
            id: input.id,
            disabled: input.disabled,
            visible: input.closest('.gt-unit').style.display !== 'none',
          };
        }),
        pattern = GTRI.patterns.find((p) => p.name === 'III'),
        degenerate = GTRI.solve(pattern, false, [Math.PI / 3, Math.PI / 3, Math.PI / 3]),
        near = GTRI.solve(pattern, false, [Math.PI / 3, Math.PI / 3, Math.PI / 3 - 1e-13]),
        valid = GTRI.solve(pattern, false, [Math.PI / 3, Math.PI / 3, Math.PI / 3 - 1e-6]),
        zero = GTRI.solve(
          GTRI.patterns.find((p) => p.name === 'UUU'),
          false,
          [0, 1, 1]
        ),
        diagrams = GTRI.patterns.map((p) => ({
          name: p.name,
          errors: GTRIDiagram.data(p.name, false)
            .features.filter((f) => f.location === 'angle')
            .map((f) => Math.hypot(f.anchor.x - f.vertex.x, f.anchor.y - f.vertex.y)),
        }));
      return { rows, fields, degenerate, near, valid: valid.ok, zero, diagrams };
    });
    for (const row of report.rows) {
      assert(row.ok, row.name + ' placement: ' + row.error);
      row.labels.forEach((label, i) => {
        if (row.expected[i]) {
          assert(label.value === Infinity, row.name + ' side ' + i + ' must be infinite');
          assert(label.text.includes('∞'), row.name + ' canvas infinity label: ' + label.text);
          assert(label.tex.includes('\\infty'), row.name + ' TikZ infinity label: ' + label.tex);
        } else
          assert(Number.isFinite(label.value) && label.value > 0, row.name + ' finite side ' + i);
      });
    }
    assert(
      report.fields.every((f) => f.visible),
      'all six GTRI fields remain visible'
    );
    assert(
      JSON.stringify(report.fields.map((f) => f.disabled)) ===
        JSON.stringify([false, false, false, true, true, false]),
      'only sides incident on an ideal vertex are disabled: ' + JSON.stringify(report.fields)
    );
    assert(
      !report.degenerate.ok && !report.near.ok,
      'angle sums at or numerically at pi are rejected'
    );
    assert(report.valid, 'a genuinely smaller angle sum remains realizable');
    assert(!report.zero.ok, 'zero input sides are rejected');
    assert(
      report.diagrams.every((d) => d.errors.every((x) => x < 1e-12)),
      'angle anchors are their vertices: ' + JSON.stringify(report.diagrams)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("point validation, tool quantities, gluing and inverse labels", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      const p = constructPoint(H.C(0.2, 0.1));
      selected = new Set([p.id]);
      commit();
      render();
      window.__round146Point = p.id;
    });
    const xField = page
      .locator('#inspector label')
      .filter({ hasText: 'x (disk formula)' })
      .locator('input');
    const before = await page.evaluate(() => ({
      x: val(objectById(window.__round146Point).x),
      y: val(objectById(window.__round146Point).y),
      history: history.length,
    }));
    await xField.fill('2');
    await xField.evaluate((input) => {
      input.value = '2';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await waitForState(page, () => document.getElementById('toolInstruction').textContent.includes('must lie in the disk'), undefined, 'out-of-disk coordinate rejected');
    const rejected = await page.evaluate(() => {
      const o = objectById(window.__round146Point);
      return {
        x: val(o.x),
        y: val(o.y),
        point: resolve(o.id).point,
        value: [...document.querySelectorAll('#inspector label')]
          .find((l) => l.textContent.includes('x (disk formula)'))
          ?.querySelector('input').value,
        history: history.length,
        message: $('toolInstruction').textContent,
        placeholder: [...document.querySelectorAll('#inspector label')]
          .find((l) => l.textContent.includes('x (disk formula)'))
          ?.querySelector('input').placeholder,
      };
    });
    assert(
      rejected.x === before.x && rejected.y === before.y,
      'outside coordinates are not committed'
    );
    assert(
      rejected.point.x === before.x && rejected.point.y === before.y,
      'outside static point is unchanged'
    );
    assert(
      rejected.history === before.history && /must lie in the disk/.test(rejected.message),
      JSON.stringify(rejected)
    );
    close(
      Number(rejected.value || rejected.placeholder),
      before.x,
      1e-10,
      'rejected coordinate readout is restored'
    );
    const yField = page
      .locator('#inspector label')
      .filter({ hasText: 'y (disk formula)' })
      .locator('input');
    await yField.fill('0.25');
    await yField.evaluate((input) => {
      input.value = '0.25';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(
      () => Math.abs(val(objectById(window.__round146Point).y) - 0.25) < 1e-12
    );
    const accepted = await page.evaluate(() => {
      const o = objectById(window.__round146Point);
      return {
        x: val(o.x),
        y: val(o.y),
        point: resolve(o.id).point,
        value: [...document.querySelectorAll('#inspector label')]
          .find((l) => l.textContent.includes('y (disk formula)'))
          ?.querySelector('input').value,
        placeholder: [...document.querySelectorAll('#inspector label')]
          .find((l) => l.textContent.includes('y (disk formula)'))
          ?.querySelector('input').placeholder,
      };
    });
    assert(accepted.x === before.x && accepted.y === 0.25, 'valid coordinate is committed');
    assert(
      accepted.point.x === before.x && accepted.point.y === 0.25,
      'valid static point is updated'
    );
    assert(accepted.value === '1/4', 'valid coordinate readout: ' + JSON.stringify(accepted));
    await page.click('[data-tool="atDistance"]');
    await page.fill('#quantity', 'log(2)');
    await page.click('[data-tool="geodesic"]');
    assert((await page.inputValue('#quantity')) === '', 'tool change clears Exact quantity');
    const other = await page.evaluate(() => {
      const domain = HyperDomain.preset('bolza'),
        partial = HyperDomain.validateSurface(domain.points, domain.pairs.slice(0, 1)),
        full = HyperDomain.validateSurface(domain.points, domain.pairs),
        d = newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          sideLabels: 'letters',
          sideNumbers: domain.sideNumbers,
          layers: 1,
        });
      selected = new Set([d.id]);
      commit();
      render();
      showTab('group');
      renderGroupPanel();
      return {
        partial,
        full: { valid: full.valid, type: full.type },
        labels: domainSideLabelData(d, resolve(d.id)).map((l) => l.text),
        tex: domainSideLabelData(d, resolve(d.id)).map((l) => domainLetterText(l.text)),
        visual: $('labelLayer').textContent,
        orientation: [...$('domainPanelOrientation').options].map((o) => o.textContent),
        orientationLabel: $('domainPanelOrientation').closest('label').textContent,
      };
    });
    assert(
      !other.partial.valid &&
        other.partial.type === 'partial' &&
        other.partial.text === 'partial gluing: 1 of 4 pairs',
      'partial gluing wording: ' + JSON.stringify(other.partial)
    );
    assert(other.full.valid && other.full.type === 'closed', 'complete gluing is still closed');
    assert(
      other.labels.some((x) => x.includes('⁻¹')),
      'test includes inverse side labels'
    );
    assert(
      other.tex.every((x) => !x.includes('⁻¹')),
      'canvas and export use the same TeX labels'
    );
    assert(
      !/[{}]/.test(other.visual),
      'rendered inverse labels have no visible braces: ' + other.visual
    );
    assert(
      other.orientationLabel.startsWith('Side identification'),
      'side-identification control name'
    );
    assert(
      JSON.stringify(other.orientation) ===
        JSON.stringify(['reverse endpoints (holomorphic)', 'direct endpoints (anti-holomorphic)']),
      'side-identification options: ' + JSON.stringify(other.orientation)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("Bolza systoles, both routes, word axes and partial traces", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      const routes = [];
      for (const preset of ['triangleSurface', 'bolza']) {
        state.objects = [];
        state.nextId = 1;
        selected = new Set();
        renderCache.clear();
        const d = newObject('fundamental', {
            preset,
            kind: 'surface',
            triangleId: preset === 'triangleSurface' ? 'T2.1' : undefined,
            sideLabels: 'numbers',
            sideNumbers: HyperDomain.preset('bolza').sideNumbers,
            layers: 1,
          }),
          made = createSystoles(d.id, true),
          curves = state.objects.filter((o) => o.type === 'wrappedGeodesic'),
          domain = resolve(d.id),
          radius = Math.max(...domain.domain.map(H.abs)),
          rows = curves.map((o) => {
            const r = resolve(o.id);
            return {
              id: o.id,
              ok: r.ok,
              closed: r.closed,
              length: r.length,
              trace: r.traceLength,
              error: r.lengthError,
              pieces: r.pieces?.map((p) => ({
                entry: p.entrySide,
                exit: p.exitSide,
                a: p.a,
                b: p.b,
                length: p.length,
                max: Math.max(...p.points.map(H.abs)),
              })),
            };
          }),
          sideRows = rows.slice(-4).map((row) => {
            const p = row.pieces[0],
              nearest = (z) => {
                let best = 0;
                for (let i = 1; i < domain.domain.length; i++)
                  if (H.abs(H.sub(z, domain.domain[i])) < H.abs(H.sub(z, domain.domain[best])))
                    best = i;
                return best;
              },
              a = nearest(p.a),
              b = nearest(p.b),
              side = (a + 1) % 8 === b ? a : (b + 1) % 8 === a ? b : -1;
            return {
              id: row.id,
              side,
              expected: side < 0 ? null : [(side + 1) % 8, (side + 7) % 8].sort((x, y) => x - y),
              actual: [p.entry, p.exit].sort((x, y) => x - y),
              vertexError: Math.min(
                H.abs(H.sub(p.a, domain.domain[a])),
                H.abs(H.sub(p.b, domain.domain[b]))
              ),
            };
          });
        routes.push({ preset, created: made.length, radius, rows, sideRows });
      }
      state.objects = [];
      state.nextId = 1;
      const d = newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          sideLabels: 'numbers',
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
          layers: 1,
        }),
        axes = [];
      for (const word of ['a b A B', 'abAB', '1 2 3 4', '1 1']) {
        const o = createAxisObject(d.id, word, { cap: 200, showLength: true }),
          r = o && resolve(o.id);
        axes.push({
          word,
          created: !!o,
          ok: r?.ok,
          pieces: r?.pieces.length,
          length: r?.length,
          trace: r?.traceLength,
          primitive: r?.primitive,
          message: $('toolInstruction').textContent,
        });
      }
      render();
      const tile = rotateTilingData(H.regularTiling(8, 3, 1), {
          angle: -Math.PI / 8,
          centre: H.C(),
        }).polygons[0],
        mid = (i) =>
          H.geodesicMidpoint(
            H.geodesicFromPoints(tile[i], tile[(i + 1) % 8]),
            tile[i],
            tile[(i + 1) % 8]
          ),
        source = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(mid(0), mid(1)),
        }),
        partialObject = createWrappedObject(source.id, d.id, { cap: 2 }),
        partial = partialObject && resolve(partialObject.id);
      render();
      return {
        routes,
        axes,
        primitiveVisual: $('canvas').textContent,
        partial: {
          created: !!partialObject,
          ok: partial?.ok,
          pieces: partial?.pieces.length,
          error: partial?.error,
          paths: document.querySelectorAll(`[data-id="${partialObject?.id}"]`).length,
        },
      };
    });
    for (const route of report.routes) {
      assert(
        route.created === 12 && route.rows.length === 12,
        route.preset + ' creates 12 systoles'
      );
      for (const row of route.rows) {
        assert(row.ok && row.closed, route.preset + ' ' + row.id + ' closes');
        close(row.length, 3.057141838961995, 2e-10, route.preset + ' ' + row.id + ' length');
        close(row.trace, 3.057141838961995, 2e-10, route.preset + ' ' + row.id + ' trace');
        assert(row.error < 1e-8, route.preset + ' ' + row.id + ' length agreement');
        assert(
          row.pieces.every((p) => p.max <= route.radius + 1e-8),
          route.preset + ' ' + row.id + ' stays inside the closed octagon'
        );
      }
      for (const row of route.sideRows) {
        assert(
          row.side >= 0 && row.vertexError < 1e-8,
          route.preset + ' side endpoints: ' + JSON.stringify(row)
        );
        assert(
          JSON.stringify(row.actual) === JSON.stringify(row.expected),
          route.preset + ' incident entry/exit sides: ' + JSON.stringify(row)
        );
      }
    }
    const expected = {
      'a b A B': [4, 7.595691830410981],
      abAB: [4, 7.595691830410981],
      '1 2 3 4': [4, 9.988094636653813],
      '1 1': [1, 3.057141838961995],
    };
    for (const axis of report.axes) {
      assert(
        axis.created && axis.ok && axis.pieces === expected[axis.word][0],
        JSON.stringify(axis)
      );
      close(axis.length, expected[axis.word][1], 1e-9, axis.word + ' length');
    }
    const power = report.axes.find((a) => a.word === '1 1');
    assert(power.primitive, '1 1 is explicitly marked as a powered word');
    close(power.trace, 6.114283677924007, 1e-10, '1 1 translation length');
    assert(
      /primitive length/.test(power.message) && /translation length/.test(power.message),
      power.message
    );
    assert(report.primitiveVisual.includes('primitive'), 'canvas labels the primitive length');
    assert(
      report.partial.created &&
        report.partial.ok === false &&
        report.partial.pieces === 2 &&
        /did not close after 2 pieces/.test(report.partial.error) &&
        report.partial.paths > 0,
      'nonclosure keeps and draws two partial pieces: ' + JSON.stringify(report.partial)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 240000);
