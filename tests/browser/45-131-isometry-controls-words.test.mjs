import { C, H, P, assert, close, path, root, test, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

export async function squareCheck(scope) {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(async (scope) => {
      const examples = [
          ['UUU', [0.45, 0.45, 0.45], false, 'UUU-short'],
          ['IUU', [1.5, 0.4, 0.4], false, 'IUU-short'],
          ['IUU', [Math.PI / 2, 0.5, 0.5], false, 'IUU-touch'],
          ['IIU', [0.7, Math.PI / 2, 0.5], false, 'IIU-touch'],
        ],
        failures = [],
        measured = [],
        compiled = [];
      const baseline = {
        IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
        IAU: [0.484069476317821, 0, 2.695460885514089],
        AAU: [0, 0, 0.5599247615495088],
        IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
        AUU: [0, 2.8894272916609123, 0.9785840445634558],
        UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
      };
      function intersects(a, b) {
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
            if (t >= -1e-10 && t <= 1 + 1e-10 && u >= -1e-10 && u <= 1 + 1e-10) return true;
          }
        }
        return false;
      }
      function place(name, given, crossed, tag, selectRight = false) {
        const p = GTRI.patterns.find((x) => x.name === name);
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        const placed = gtriPlace(
          {
            variant: (crossed ? '×' : '') + name,
            base: name,
            crossed,
            ideal: p.types.flatMap((t, i) => (t === 'A' ? [i] : [])),
            internal: name,
            given: given.map(H.Num).concat([null, null, null]).slice(0, 6),
            solutionIndex: 0,
          },
          H.C()
        );
        if (!placed.ok) throw Error(tag + ': ' + placed.error);
        if (
          selectRight &&
          !state.objects.some(
            (o) =>
              o.type === 'rightAngleMarker' ||
              (o.gtriName &&
                o.type === 'measure' &&
                Math.abs(measureData(o).value - Math.PI / 2) < 1e-9)
          )
        )
          throw Error(tag + ': no right angle');
        state.styles.styles.measurement.arcRadius = 2.5;
        for (const m of state.objects.filter((o) => o.gtriName)) {
          m.label = m.gtriName;
          m.annotateName = false;
        }
        render();
        const scenario = { tag, widths: [], longNominal: 0 };
        function check(tex, width) {
          const measures = state.objects.filter((o) => o.gtriName && o.type === 'measure'),
            squares = state.objects
              .filter((o) => o.type === 'rightAngleMarker')
              .map((marker) => {
                try {
                  const d = measureData(marker);
                  return {
                    id: marker.id,
                    at: d.at,
                    leg: d.squareLegLimit,
                    lengths: d.rightLegLengths,
                    path: angleDecorationPaths(d, 'square', true, false)[0],
                  };
                } catch (error) {
                  throw Error(
                    `${tag}/${marker.partKey}: marker read failed: ${error.message}; parents=${JSON.stringify(marker.parents)}`,
                    { cause: error }
                  );
                }
              });
          for (const a of squares)
            for (const b of squares)
              if (
                a.id < b.id &&
                H.abs(H.sub(a.at, b.at)) > 1e-9 &&
                (!a.path?.length || !b.path?.length
                  ? (() => {
                      throw Error(`${tag}: missing ${a.id}/${b.id}`);
                    })()
                  : intersects(a.path, b.path))
              )
                failures.push(`${tag}/${tex}/${width}: ${a.id} intersects ${b.id}`);
          for (const m of measures.filter(
            (o) => Math.abs(measureData(o).value - Math.PI / 2) < 1e-9
          )) {
            m.rightAngleMark = 'square';
            let d, square;
            try {
              d = measureData(m);
              square = angleDecorationPaths(d, 'square', true, false)[0];
            } catch (error) {
              throw Error(
                `${tag}/${m.partKey}: ${error.message}; parents=${JSON.stringify(m.parents)}`,
                { cause: error }
              );
            }
            const nominal = (2.5 / 30) * 0.7,
              actual = square?.length ? d.squareLegLimit : null;
            if (actual === null) {
              failures.push(`${tag}/${tex}/${width}: missing square at ${m.partKey}`);
              continue;
            }
            if (actual > nominal + 1e-9) failures.push(`${tag}/${tex}/${width}: oversized square`);
            if (actual === nominal) scenario.longNominal++;
            m.rightAngleMark = 'arc';
            const arc = (() => {
                try {
                  return angleDecorationPaths(measureData(m), m.rightAngleMark, false, false)[0];
                } catch (error) {
                  throw Error(
                    `${tag}/${m.partKey}: arc decoration failed: ${JSON.stringify({ kind: d.kind, at: d.at, value: d.value, arc: d.arc, tangents: d.tangents, parents: m.parents })}`,
                    { cause: error }
                  );
                }
              })(),
              arcRadius = arc?.length ? d.arcRadius : null;
            if (arcRadius === null) {
              failures.push(`${tag}/${tex}/${width}: missing arc at ${m.partKey}`);
              continue;
            }
            if (arcRadius > 2.5 / 30 + 1e-9) failures.push(`${tag}/${tex}/${width}: oversized arc`);
          }
          if (tex) {
            const svg = exportSVG();
            for (const scale of [3, 4.2, 8]) {
              const result = makeTikZSources({
                output: 'standalone',
                macros: 'inline',
                size: 'width',
                width: scale + 'cm',
                boundary: true,
              });
              scenario.widths.push(scale);
              if (
                /NaN|Infinity/.test(svg.replace(/data:[^"'()\s]+/g, '')) ||
                /NaN|Infinity/.test(result.tex)
              )
                failures.push(`${tag}/${width}: invalid export`);
            }
          }
        }
        try {
          check(false, 'canvas');
          check(true, 'paper');
        } catch (error) {
          throw Error(`${tag}: ${error.message}`, { cause: error });
        }
        measured.push(scenario);
      }
      for (const example of scope === 'special' ? examples : []) place(...example, true);
      for (const p of GTRI.patterns)
        for (const crossed of scope === 'crossed'
          ? [true]
          : scope === 'plain'
            ? [false]
            : [false, true])
          if (!crossed || p.crossable) {
            const f = GTRIDiagram.figure(p.name, crossed);
            place(
              p.name,
              crossed ? baseline[p.name] : f.vertices,
              crossed,
              (crossed ? '×' : '') + p.name
            );
          }
      if (scope === 'special') place('IUU', [Math.PI / 2, 0.5, 0.5], false, 'extra-right', true);
      return { failures, measured, patterns: GTRI.patterns.length };
    }, scope);
    assert(report.patterns === 10, JSON.stringify(report.patterns));
    assert(!report.failures.length, report.failures.slice(0, 20).join('\n'));
    if (scope === 'special')
      assert(
        report.measured.some((x) => x.longNominal > 0),
        'no nominal-size long-side square retained'
      );
    console.log('  Round 129 square/arc evidence:', JSON.stringify(report.measured));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}

for (const scope of ['special', 'plain', 'crossed'])
  test(`Round 129 square size and label gaps (${scope})`, () => squareCheck(scope));

test('Round 131 isometry controls use words and wait for explicit Save', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.click('[data-tool="newIsometry"]');
    for (const word of [
      'Reflection',
      'Rotation',
      'Translation',
      'Glide reflection',
      'Parabolic',
      'Composition',
      'Inverse',
      'Matrix',
    ])
      assert(
        (await page.locator('[data-iso-mode]').allTextContents()).some((text) =>
          text.includes(word)
        ),
        word
      );
    assert(
      (await page.locator('label[for="isoApplyCopies"]').textContent()) === 'Number of copies',
      'copy count is labelled in words'
    );
    const point = await page.evaluate(() => {
      const r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const before = await page.evaluate(
      () => HyperFig.state.objects.filter((o) => o.type === 'isometry').length
    );
    await page.mouse.click(point.x, point.y);
    await page.mouse.click(point.x + 35, point.y + 25);
    assert(
      (await page.getAttribute('#toolStrip', 'data-tool')) === 'newIsometry',
      'construction remains pending until Save'
    );
    assert(
      (await page.evaluate(
        () => HyperFig.state.objects.filter((o) => o.type === 'isometry').length
      )) === before,
      'nothing is saved before explicit Save'
    );
    await page.fill('#isoCreatorName', 'Reviewed mirror');
    await page.click('#isoCreatorSave');
    assert(
      (await page.getAttribute('#toolStrip', 'data-tool')) === 'select',
      'Save completes the tool'
    );
    assert(
      (await page.evaluate(
        () =>
          HyperFig.state.objects.filter(
            (o) => o.type === 'isometry' && o.label === 'Reviewed mirror'
          ).length
      )) === 1,
      'explicit Save commits the reviewed name'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export function compareTileLayers(actual, expected, label) {
  const eps = 1e-9;
  function close(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y) <= eps;
  }
  function bins(tiles) {
    const map = new Map();
    for (const [index, tile] of tiles.entries()) {
      const c = H.tileCentre(tile.points || tile),
        key = Math.floor(c.x / eps) + ',' + Math.floor(c.y / eps);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({ index, c });
    }
    return map;
  }
  function lookup(map, c, remove) {
    const x = Math.floor(c.x / eps),
      y = Math.floor(c.y / eps);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const [n, entry] of (map.get(i + ',' + j) || []).entries())
          if (close(c, entry.c)) {
            if (remove) map.get(i + ',' + j).splice(n, 1);
            return entry.index;
          }
    return -1;
  }
  const left = bins(actual.flat()),
    right = bins(expected.flat());
  for (const tile of actual.flat())
    assert(
      lookup(left, H.tileCentre(tile.points || tile), true) >= 0,
      label + ': duplicate tile centre'
    );
  assert(actual.length === expected.length, label + ': corona count');
  for (let n = 0; n < actual.length; n++) {
    const available = bins(expected[n]);
    assert(
      actual[n].length === expected[n].length,
      `${label}: corona ${n + 1} has ${actual[n].length}/${expected[n].length} tiles`
    );
    for (const tile of actual[n])
      assert(
        lookup(available, H.tileCentre(tile.points || tile), true) >= 0,
        `${label}: unmatched tile in corona ${n + 1}`
      );
    assert(
      [...available.values()].every((entries) => !entries.length),
      `${label}: missing tiles in corona ${n + 1}`
    );
  }
}

export function compareStars(actual, expected, label) {
  const eps = 1e-9;
  assert(actual.length === expected.length, `${label}: corona count`);
  let maxCentre = 0,
    maxPoint = 0;
  const words = new Set();
  for (let n = 0; n < actual.length; n++) {
    assert(
      actual[n].length === expected[n].length,
      `${label}: corona ${n + 1} count ${actual[n].length}/${expected[n].length}`
    );
    const bins = new Map(),
      used = new Set();
    for (const [index, tile] of expected[n].entries()) {
      const c = tile.center,
        key = Math.floor(c.x / eps) + ',' + Math.floor(c.y / eps);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push({ index, c });
    }
    for (const tile of actual[n]) {
      assert(!words.has(tile.starKey), `${label}: duplicate star word`);
      words.add(tile.starKey);
      const c = tile.center,
        x = Math.floor(c.x / eps),
        y = Math.floor(c.y / eps);
      let match = -1,
        best = Infinity;
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++)
          for (const entry of bins.get(i + ',' + j) || []) {
            if (used.has(entry.index)) continue;
            const distance = H.abs(H.sub(c, entry.c));
            if (distance < best) {
              best = distance;
              match = entry.index;
            }
          }
      assert(match >= 0 && best <= eps, `${label}: unmatched centre ${best}`);
      used.add(match);
      maxCentre = Math.max(maxCentre, best);
      const expectedPoints = expected[n][match].points,
        usedPoints = new Set();
      assert(tile.points.length === expectedPoints.length, `${label}: boundary vertex count`);
      for (const point of tile.points) {
        let nearest = -1,
          distance = Infinity;
        for (let k = 0; k < expectedPoints.length; k++) {
          if (usedPoints.has(k)) continue;
          const current = H.abs(H.sub(point, expectedPoints[k]));
          if (current < distance) {
            distance = current;
            nearest = k;
          }
        }
        assert(nearest >= 0 && distance <= eps, `${label}: unmatched boundary point ${distance}`);
        usedPoints.add(nearest);
        maxPoint = Math.max(maxPoint, distance);
      }
    }
    assert(used.size === expected[n].length, `${label}: missing oracle tiles`);
  }
  return { maxCentre, maxPoint };
}

test('Round 135c every valid ordered triple and regular family matches the oracle without tables', () => {
  function permutations(values) {
    const out = [];
    function visit(prefix, rest) {
      if (!rest.length) {
        out.push(prefix);
        return;
      }
      for (let i = 0; i < rest.length; i++)
        visit(prefix.concat(rest[i]), rest.slice(0, i).concat(rest.slice(i + 1)));
    }
    visit([], values);
    return out;
  }
  const seen = new Set();
  let cases = 0,
    maxCentre = 0,
    maxPoint = 0;
  const closureCounts = new Map(),
    closureChecked = new Set();
  function checkClosure(P, Q, R) {
    const key = `${P},${Q},${R}`;
    if (closureChecked.has(key)) return;
    closureChecked.add(key);
    const closure = H.coronaStateClosure(P, Q, R, 4);
    assert(closure.complete, `${key}: no state closure; ${JSON.stringify(closure)}`);
    assert(!closure.conflicts.length, `${key}: conflicting transitions`);
    assert(
      closure.maximumOccupancy <= 3,
      `${key}: unexpected occupancy ${closure.maximumOccupancy}`
    );
    closureCounts.set(
      closure.saturatedCorona,
      (closureCounts.get(closure.saturatedCorona) || 0) + 1
    );
  }
  for (const triple of [
    [2, 3, 7],
    [2, 3, 8],
    [2, 4, 5],
    [2, 5, 5],
    [3, 3, 4],
    [3, 4, 5],
    [4, 4, 4],
    [2, 4, 6],
    [2, 3, 9],
    [2, 3, 11],
    [2, 4, 7],
    [3, 5, 7],
    [4, 5, 6],
    [2, 5, 6],
    [5, 2, 4],
    [3, 3, 7],
    [5, 5, 5],
    [2, 3, 13],
    [2, 3, 25],
    [2, 17, 3],
    [7, 2, 11],
    [13, 13, 13],
  ])
    for (const [P, Q, R] of permutations(triple)) {
      const key = `${P},${Q},${R}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const seed = H.triangleTiling(P, Q, R, 1, false).polygonLayers[0][0],
        orders = P === 2 ? Q : Array.from({ length: 2 * R }, (_, i) => (i % 2 ? Q : P));
      let expected;
      const target = ['2,3,7', '2,7,3', '3,7,2', '4,3,3'].includes(key) ? 6 : 4;
      for (let depth = target; depth >= 1; depth--)
        try {
          expected = H.tileCoronaLayers({ points: seed.points, center: H.C() }, orders, depth);
          break;
        } catch (error) {
          if (depth === 1) throw error;
        }
      while (expected.flat().length * 2 * R > 200000) expected.pop();
      const got = H.triangleTiling(P, Q, R, expected.length),
        errors = compareStars(got.polygonLayers, expected, key);
      maxCentre = Math.max(maxCentre, errors.maxCentre);
      maxPoint = Math.max(maxPoint, errors.maxPoint);
      if (expected.length < target) {
        let message = '';
        try {
          H.triangleTiling(P, Q, R, expected.length + 1);
        } catch (error) {
          message = error.message;
        }
        assert(/reduce Coronas/.test(message), `${key}: ${message}`);
      }
      checkClosure(P, Q, R);
      cases++;
    }
  for (const [p, q] of [
    [3, 7],
    [7, 3],
    [4, 5],
    [5, 4],
    [3, 8],
    [8, 3],
    [4, 6],
    [5, 6],
    [6, 5],
    [3, 11],
    [3, 20],
    [20, 3],
  ]) {
    let expected;
    for (let depth = 4; depth >= 1; depth--)
      try {
        expected = H.regularCoronaTiling(p, q, depth, true);
        break;
      } catch (error) {
        if (depth === 1) throw error;
      }
    while (expected.flat().length * 2 * p > 200000) expected.pop();
    if (expected.length < 4) {
      let message = '';
      try {
        H.triangleTiling(2, q, p, expected.length + 1);
      } catch (error) {
        message = error.message;
      }
      assert(/reduce Coronas/.test(message), `{${p},${q}}: ${message}`);
    }
    const got = H.regularTiling(p, q, expected.length);
    assert(got.branch === 'triangle-group', `{${p},${q}} generator branch`);
    compareTileLayers(got.layers, expected, `{${p},${q}}`);
    const errors = compareStars(
      H.triangleTiling(2, q, p, expected.length).polygonLayers,
      expected,
      `{${p},${q}}`
    );
    maxCentre = Math.max(maxCentre, errors.maxCentre);
    checkClosure(2, q, p);
    maxPoint = Math.max(maxPoint, errors.maxPoint);
    cases++;
  }
  assert(cases === 114, `${cases} cases`);
  console.log(
    `   Round 136: 114/114 matches, max centre ${maxCentre.toExponential(3)}, max point ${maxPoint.toExponential(3)};
` +
      `closure checked for ${closureChecked.size} ordered triples, saturation histogram ${JSON.stringify(Object.fromEntries(closureCounts))}`
  );
});

export function regularCentre(points) {
  function bisector(a, b) {
    const carrier = H.geodesicFromPoints(a, b),
      midpoint = H.geodesicMidpoint(carrier, a, b),
      normalPoint = H.rotatePoint(carrier.endpoints[0], midpoint, Math.PI / 2);
    return H.geodesicFromPoints(midpoint, normalPoint);
  }
  const second = Math.max(1, Math.round(points.length / 3)),
    third = Math.max(second + 1, Math.round((2 * points.length) / 3)),
    centre = H.geodesicIntersection(
      bisector(points[0], points[second]),
      bisector(points[second], points[third])
    );
  assert(centre, 'a regular polygon has a bisector intersection at its hyperbolic centre');
  return centre;
}

test('Round 138 exact polygon distance distinguishes full geodesics from edges', () => {
  const segmentA = H.C(0.2709597367419339, 0.1304873319336851),
    segmentB = H.C(0.06692152840391205, 0.29320237339850147),
    sampledGeodesic = H.geodesicFromPoints(segmentA, segmentB),
    sampledFoot = H.pointToGeodesic(H.C(), sampledGeodesic).foot;
  assert(
    sampledFoot.x > segmentB.x && sampledFoot.x < segmentA.x,
    'the projection must be inside this edge: ' + JSON.stringify(sampledFoot)
  );
  close(H.distanceToGeodesicSegment(H.C(), segmentA, segmentB), H.dist(H.C(), sampledFoot), 1e-13);

  const root = H.triangleTiling(2, 3, 7, 1, true).polygons[0],
    neighbour = H.triangleTilingCoronas(2, 3, 7, 2, true).polygonLayers[1][0],
    tileRadius = H.coronaRadiusCircumradius(root);
  assert(
    H.distanceToTilingPolygon(root.center, root) === 0,
    'the tiling centre is inside the root'
  );
  const d = H.distanceToTilingPolygon(root.center, neighbour),
    lower = H.dist(root.center, neighbour.center) - tileRadius;
  assert(
    lower < 0.5 && d > 0.5,
    `circumcircle-only counterexample: ${JSON.stringify({ lower, d })}`
  );
  assert(
    !H.triangleTiling(2, 3, 7, 1, true, 0.5).polygons.some(
      (tile) => tile.starKey === neighbour.starKey
    )
  );
  const zero = H.triangleTiling(2, 3, 7, 1, true, 0);
  assert(
    zero.polygons.length === 0 && zero.stoppingCorona === 1,
    'strict distance admits no tile at radius zero'
  );
});

for (const { P, Q, R, regular, family } of [
  { P: 2, Q: 3, R: 7, family: '(2,3,7)' },
  { P: 7, Q: 3, R: 2, family: '(7,3,2)' },
  { P: 3, Q: 4, R: 5, family: '(3,4,5)' },
  { P: 4, Q: 4, R: 4, family: '(4,4,4)' },
  { P: 2, Q: 3, R: 11, family: '(2,3,11)' },
  { P: 13, Q: 13, R: 13, family: '(13,13,13)' },
  { P: 3, Q: 7, R: 9, family: '(3,7,9)' },
  { P: 2, Q: 7, R: 3, regular: [3, 7], family: '{3,7}' },
  { P: 2, Q: 3, R: 7, regular: [7, 3], family: '{7,3}' },
  { P: 2, Q: 4, R: 5, regular: [5, 4], family: '{5,4}' },
]) {
  test(`Round 138 exact radius and stopping for ${family}`, () => {
    const summary = [],
      samples = [];
    for (const rho of [0.5, 1.5, 2.5, 3.75, 4.5]) {
      const make = () =>
        regular
          ? H.regularTiling(regular[0], regular[1], 1, rho)
          : H.triangleTiling(P, Q, R, 1, true, rho);
      let got;
      try {
        if (rho === 3.75) make();
        got = make();
      } catch (error) {
        assert(/reduce Coronas/.test(error.message), family + ': ' + error.message);
        summary.push({ rho, cap: error.message });
        continue;
      }
      if (rho === 3.75) {
        const timings = [];
        for (let repeat = 0; repeat < 3; repeat++) {
          const before = performance.now();
          make();
          timings.push(performance.now() - before);
        }
        timings.sort((a, b) => a - b);
        samples.push(timings[1]);
        const medianLimit = process.env.CI ? 250 : 150;
        assert(
          timings[1] < medianLimit,
          `${family}: default-radius median ${JSON.stringify(timings)} ms`
        );
      }
      const root = H.triangleTilingCoronas(P, Q, R, 1, false).polygonLayers[0][0],
        tileRadius = H.coronaRadiusCircumradius(root),
        orders = P === 2 ? Q : Array.from({ length: 2 * R }, (_, i) => (i % 2 ? Q : P));
      let oracle;
      try {
        oracle = H.tileCoronaLayers(root, orders, got.stoppingCorona + 1, 100000);
      } catch (error) {
        assert(/reduce Coronas/.test(error.message), family + ': ' + error.message);
        summary.push({ rho, oracleCap: true, kept: got.polygons.length });
        continue;
      }
      const exactLayers = [],
        oldExtra = [];
      for (const [level, layer] of oracle.entries()) {
        const old = layer.filter((tile) => H.dist(root.center, tile.center) - tileRadius < rho),
          exact = layer.filter((tile) => H.distanceToTilingPolygon(root.center, tile) < rho);
        oldExtra.push(old.length - exact.length);
        assert(oldExtra.at(-1) >= 0, 'circumradius is only a rejection prefilter');
        exactLayers.push(exact);
        if (level + 1 >= got.stoppingCorona)
          assert(
            exact.length === 0,
            `${family} at ${rho}: next corona ${level + 1} meets the ball`
          );
      }
      const centreOf = regular ? regularCentre : (tile) => tile.center,
        key = (point) => [point.x, point.y].map((v) => Math.round(v * 1e8)).join(','),
        actualLayers = regular ? got.layers : got.polygonLayers;
      for (const [level, layer] of actualLayers.entries()) {
        const actual = (regular ? got.layers[level] : layer).map((tile) =>
            key(regular ? centreOf(tile) : tile.center)
          ),
          expected = exactLayers[level].map((tile) => key(tile.center));
        actual.sort();
        expected.sort();
        assert(
          JSON.stringify(actual) === JSON.stringify(expected),
          `${family} at ${rho}, corona ${level + 1}: kept sets differ by rounded centre`
        );
      }
      for (const tile of oracle[0])
        for (const point of regular ? got.layers[0] : got.polygonLayers[0])
          close(H.dist(regular ? centreOf(point) : point.center, root.center), 0, 1e-8);
      const drops = oldExtra.reduce((sum, n) => sum + n, 0);
      summary.push({
        rho,
        kept: got.polygons.length,
        round137Extra: drops,
        stopping: got.stoppingCorona,
      });
    }
    console.log(
      `   ${family}: exact radius cases and medians ${JSON.stringify({ summary, samples })}`
    );
    assert(summary.length === 5 && samples.length === 1, 'five radii and a default timing median');
  });
}

test('Round 137 negative radius and regular extent validation stay explicit', () => {
  for (const fn of [
    () => H.triangleTiling(2, 3, 7, 1, true, -1),
    () => H.regularTiling(3, 7, 1, -1),
    () => H.regularTiling(3, 7, 0),
  ]) {
    let message = '';
    try {
      fn();
    } catch (error) {
      message = error.message;
    }
    assert(message.length > 0, 'invalid input must be rejected');
  }
});

test('Round 138 inspector selects refresh dependent fields while focused', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const fixture = await page.evaluate(() => {
      const tiling = HyperFig.newObject('triangleTiling', {
        parents: [],
        p: H.Num(2),
        q: H.Num(3),
        r: H.Num(7),
        layers: H.Num(2),
        extent: 'coronas',
      });
      const isometry = HyperFig.newObject('isometry', {
        parents: [],
        mode: 'matrix',
        matrix: [
          [H.Num(2), H.Num(0)],
          [H.Num(0), H.Num(0.5)],
        ],
        matrixChart: 'uhp',
      });
      const centre = HyperFig.constructPoint(H.C()),
        grid = HyperFig.newObject('coordinateGrid', {
          parents: [centre.id],
          mode: 'polar',
          ...gridOptions('polar'),
        });
      return { tiling: tiling.id, isometry: isometry.id, grid: grid.id };
    });
    async function selectObject(id, selector) {
      await page.evaluate((id) => {
        selected = new Set([id]);
        setTool('select');
        $('tab-selection').click();
        updateInspector();
      }, id);
      await page.locator(selector).waitFor({ state: 'visible' });
      await page.locator(selector).focus();
    }
    const labels = () =>
      page
        .locator('#inspector label')
        .evaluateAll((nodes) => nodes.map((node) => node.firstChild.textContent));
    await selectObject(fixture.tiling, '#inspector #tilingExtent');
    await page.selectOption('#inspector #tilingExtent', 'radius');
    await page.waitForSelector('#inspector #tilingRadius', { state: 'visible' });
    assert(
      (await page.evaluate(() => document.activeElement.id)) === 'tilingExtent',
      'Extent can remain focused while Radius appears immediately'
    );
    await page.selectOption('#inspector #tilingExtent', 'coronas');
    await page.waitForFunction(() => !document.getElementById('tilingRadius'));
    assert(
      (await page.evaluate(() => document.activeElement.id)) === 'tilingExtent',
      'Coronas removes Radius without any other click'
    );

    await selectObject(fixture.isometry, '#inspector #isometryMatrixChart');
    assert(
      (await labels()).includes('Matrix [1,1] (half-plane)'),
      'half-plane matrix fields are shown'
    );
    await page.selectOption('#inspector #isometryMatrixChart', 'disk');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#inspector label')].some(
        (label) => label.firstChild.textContent === 'Im a (disk)'
      )
    );
    assert((await labels()).includes('Re a (disk)'), 'disk matrix fields appear immediately');
    assert(
      await page.evaluate(() =>
        state.objects
          .find((o) => o.id === 'o2')
          .matrixImag.flat()
          .every((e) => H.isNumericExpr(e))
      ),
      'imaginary entries are valid persistent expression nodes'
    );
    assert(
      (await page.evaluate(() => document.activeElement.id)) === 'isometryMatrixChart',
      'matrix chart refresh preserves focus'
    );
    await page.selectOption('#inspector #isometryMatrixChart', 'uhp');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#inspector label')].some(
        (label) => label.firstChild.textContent === 'Matrix [1,1] (half-plane)'
      )
    );
    assert(!(await labels()).includes('Re a (disk)'), 'half-plane fields replace disk fields');

    await selectObject(fixture.grid, '#inspector #coordinateGridMode');
    assert(
      (await labels()).some((text) => text.startsWith('Start angle')),
      'polar shows its start angle'
    );
    await page.selectOption('#inspector #coordinateGridMode', 'fermi');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#inspector label')].some(
        (label) => label.firstChild.textContent === 'Step along axis'
      )
    );
    assert(
      !(await labels()).some((text) => text.startsWith('Start angle')),
      'Fermi removes the polar start angle'
    );
    assert(
      (await page.evaluate(() => document.activeElement.id)) === 'coordinateGridMode',
      'coordinate-grid mode preserves focus'
    );
    await page.selectOption('#inspector #coordinateGridMode', 'polar');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#inspector label')].some((label) =>
        label.firstChild.textContent.startsWith('Start angle')
      )
    );
    assert(!(await labels()).includes('Step along axis'), 'polar hides the Fermi-only field');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
