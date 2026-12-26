import { C, H, P, assert, close, context, fs, geo, githubTestAnnotation, html, path, root, settleView, spawnSync, test, testDirectory, testFile, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { compareStars } from './45-131-isometry-controls-words.test.mjs';
import { finishSceneOpen, useCoronas } from '../lib/harness.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { rightOnObject } from './45-111-free-polygon-previews.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { clickObject } from './45-122-objects-disclosures-toggle.test.mjs';
import { canvasPointForFigure } from './45-118b-letter-f-has.test.mjs';

test("radius UI, exact expressions, legacy JSON and filtered exports", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('[data-tool="tiling"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.click('#tilingTessellationMode');
    assert((await page.locator('#tessExtent').inputValue()) === 'radius', 'fresh P,Q uses radius');
    assert((await page.locator('#tessRadius').inputValue()) === '3.75', 'default radius is 3.75');
    assert(await page.locator('#tessLayers').isHidden(), 'corona input is hidden in radius mode');
    await page.click('#tessPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'tessellation'));
    let setup = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'tessellation');
      return {
        id: o.id,
        extent: o.extent,
        radius: val(o.radius),
        layers: val(o.layers),
        polygons: resolve(o.id).tessellation.polygons.length,
      };
    });
    assert(
      setup.extent === 'radius' &&
        setup.radius === 3.75 &&
        setup.layers === 3 &&
        setup.polygons === 232,
      'fresh regular tiling keeps its old layers and produces the default radius: ' +
        JSON.stringify(setup)
    );
    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTessellationMode');
    await useCoronas(page);
    assert(
      await page.locator('#tessRadius').isHidden(),
      'the radius field is hidden in corona mode'
    );

    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTrianglesMode');
    await useCoronas(page, true);
    await page.fill('#triLayers', '2');
    await page.locator('#triLayers').press('Tab');
    await waitForInteraction(page);
    await page.selectOption('#triExtent', 'radius');
    await waitForInteraction(page);
    assert(
      (await page.locator('#triRadiusHint').textContent()) === '0.954045 of disk radius',
      'the radius hint reports the radial fraction, not the hyperbolic distance'
    );
    await page.click('#triPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'triangleTiling'));
    assert(
      await page.evaluate(() => {
        const o = state.objects.find((o) => o.type === 'triangleTiling');
        return o.extent === 'radius' && resolve(o.id).tiling.polygons.length === 232;
      }),
      'triangle defaults and its preserved legacy coronas are independent'
    );

    // Exact input is a tool action; exporting below inspects its resulting ordinary object.
    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTrianglesMode');
    await page.fill('#triRadius', 'log(2)');
    await waitForInteraction(page);
    assert(
      (await page.locator('#triRadiusHint').textContent()) === '0.333333 of disk radius',
      'tanh(log(2)/2) is displayed as 1/3 of the disk radius'
    );
    await page.click('#triPlaceCentre');
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'triangleTiling').length === 2
    );
    const exact = await page.evaluate(() => {
      const o = state.objects.filter((o) => o.type === 'triangleTiling').at(-1);
      return {
        id: o.id,
        radius: o.radius,
        pretty: H.pretty(o.radius),
        count: resolve(o.id).tiling.polygons.length,
      };
    });
    assert(
      exact.pretty === 'log 2' && exact.count === 8,
      'exact radius survives as an expression: ' + JSON.stringify(exact)
    );
    const radiusScene = await page.evaluate(() => saveText());
    const exportReport = await page.evaluate((id) => {
      const o = objectById(id),
        r = resolve(id),
        items = exportItems(),
        tiles = items.filter(
          (item) => item.id.startsWith(id + '-triangle-') && !item.id.includes('-edge-')
        );
      return {
        polygons: r.tiling.polygons.length,
        triangles: r.tiling.triangles.length,
        tiles: tiles.length,
        indices: tiles.map((item) => item.id.slice(id.length + 10)),
        records: [
          ...r.tiling.automatonRecords
            .flat()
            .reduce((groups, record) => {
              if (!groups.has(record.starKey)) groups.set(record.starKey, []);
              groups.get(record.starKey).push(record.starKey);
              return groups;
            }, new Map())
            .values(),
        ],
        keys: r.tiling.polygonLayers.flat().map((tile) => tile.starKey),
        svg: exportSVG(),
        tex: tikzExportSources(exportItems(), state.view.model, state.styles, {
          output: 'standalone',
          macros: 'inline',
          size: 'width',
          width: '10cm',
        }).tex,
        editable: exportEditableSVG(),
      };
    }, exact.id);
    assert(exportReport.tiles === exportReport.triangles, 'only filtered triangles are exported');
    assert(
      exportReport.keys.every((key, i) =>
        exportReport.records[i].every((record) => record === key)
      ),
      'ordinary automaton records still accompany their retained stars in export: ' +
        JSON.stringify({
          keys: exportReport.keys,
          lengths: exportReport.records.map((records) => records.length),
        })
    );
    assert(
      new Set(exportReport.indices).size === exportReport.tiles,
      'each exported triangle has a distinct ordinary record index: ' +
        JSON.stringify(exportReport.indices)
    );
    assert(
      exportReport.svg.includes('hyperfig') === false &&
        exportReport.editable.includes('hyperfig:scene'),
      'paper and editable SVG retain their formats'
    );
    assert(
      exportReport.tex.includes('tik') && exportReport.tex.length > 100,
      'TikZ export uses the filtered result'
    );
    const latexFile = testFile('round137-radius.tex');
    fs.writeFileSync(latexFile, exportReport.tex);
    const latex = spawnSync(
      'pdflatex',
      ['-interaction=nonstopmode', '-halt-on-error', path.basename(latexFile)],
      { cwd: path.dirname(latexFile), encoding: 'utf8', timeout: 120000 }
    );
    assert(latex.status === 0, 'radius-filtered standalone TikZ compiles: ' + latex.stdout);

    await page.click('#tab-selection');
    await page.waitForSelector('#inspector #tilingExtent');
    await page.selectOption('#inspector #tilingExtent', 'coronas');
    await page.waitForFunction(
      (id) => objectById(id).extent === 'coronas' && resolve(id).tiling.polygons.length === 8,
      exact.id
    );
    await page.click('#undoBtn');
    await page.waitForFunction(
      (id) => objectById(id).extent === 'radius' && resolve(id).tiling.polygons.length === 8,
      exact.id
    );
    await page.click('#redoBtn');
    await page.waitForFunction(
      (id) => objectById(id).extent === 'coronas' && resolve(id).tiling.polygons.length === 8,
      exact.id
    );
    await page.evaluate((id) => {
      selected = new Set([id]);
      setTool('select');
      $('tab-selection').click();
      updateInspector();
    }, exact.id);
    await page.waitForSelector('#inspector #tilingExtent');
    await page.selectOption('#inspector #tilingExtent', 'radius');
    await page.locator('#inspector #tilingExtent').press('Tab');
    await waitForInteraction(page);
    await page.locator('#inspector #tilingRadius').waitFor({ state: 'visible' });
    await page.fill('#inspector #tilingRadius', 'log(2)');
    await page.locator('#inspector #tilingRadius').press('Tab');
    await waitForInteraction(page);
    assert(
      await page.evaluate((id) => H.pretty(objectById(id).radius) === 'log 2', exact.id),
      'the exact inspector editor keeps log(2)'
    );
    await page.click('#tab-selection');

    await rightOnObject(page, exact.id);
    await page.waitForSelector('[data-ctx="extent-coronas"]');
    await page.click('[data-ctx="extent-coronas"]');
    await page.waitForFunction((id) => objectById(id).extent === 'coronas', exact.id);
    await rightOnObject(page, exact.id);
    await page.click('[data-ctx="extent-radius"]');
    await page.waitForFunction((id) => objectById(id).extent === 'radius', exact.id);
    await page.click('#undoBtn');
    await page.waitForFunction((id) => objectById(id).extent === 'coronas', exact.id);
    await page.click('#redoBtn');
    await page.waitForFunction((id) => objectById(id).extent === 'radius', exact.id);
    await rightOnObject(page, exact.id);
    assert(
      (await page.locator('[data-ctx="add-corona"]').getAttribute('title')) ===
        'Switch Extent to Coronas before changing coronas.' &&
        (await page.locator('[data-ctx="add-corona"]').isDisabled()),
      'radius corona actions explain the required switch instead of changing it silently'
    );
    await page.keyboard.press('Escape');
    assert(
      await page.evaluate((id) => objectById(id).extent === 'radius', exact.id),
      'the disabled action leaves the extent unchanged'
    );

    const radiusOpen = page.evaluate((text) => openSceneText(text, 'round137-radius.json'), radiusScene);
    await finishSceneOpen(page, radiusOpen);
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'triangleTiling').length === 2
    );
    let loaded = await page.evaluate(() =>
      state.objects
        .filter((o) => ['tessellation', 'triangleTiling'].includes(o.type))
        .map((o) => ({
          type: o.type,
          extent: o.extent,
          radius: val(o.radius),
          pretty: H.pretty(o.radius),
          polygons:
            o.type === 'tessellation'
              ? resolve(o.id).tessellation.polygons.length
              : resolve(o.id).tiling.polygons.length,
        }))
    );
    assert(
      loaded.every((o) => o.extent === 'radius' && o.polygons > 0),
      'new JSON reopens both radius objects'
    );
    assert(
      loaded[1].radius === 3.75 && loaded[2].pretty === 'log 2',
      'new JSON retains both exact radius expressions: ' + JSON.stringify(loaded)
    );
    const coronaScene = await page.evaluate((id) => {
      objectById(id).extent = 'coronas';
      commit();
      return saveText();
    }, exact.id);
    const coronaOpen = page.evaluate((text) => openSceneText(text, 'round137-coronas.json'), coronaScene);
    await finishSceneOpen(page, coronaOpen);
    assert(
      await page.evaluate(
        (id) => objectById(id).extent === 'coronas' && resolve(id).tiling.polygons.length === 8,
        exact.id
      ),
      'corona JSON round-trips its legacy count and added mode'
    );

    const legacy = await page.evaluate((text) => {
      const scene = JSON.parse(text);
      scene.objects = scene.objects.filter((o) =>
        ['tessellation', 'triangleTiling'].includes(o.type)
      );
      for (const o of scene.objects) {
        delete o.extent;
        delete o.radius;
        o.layers = H.Num(o.type === 'tessellation' ? 3 : 2);
      }
      return JSON.stringify(scene);
    }, coronaScene);
    const legacyOpen = page.evaluate((text) => openSceneText(text, 'round137-legacy.json'), legacy);
    await finishSceneOpen(page, legacyOpen);
    const old = await page.evaluate(() =>
      state.objects
        .filter((o) => ['tessellation', 'triangleTiling'].includes(o.type))
        .map((o) => ({
          type: o.type,
          hasExtent: 'extent' in o,
          hasRadius: 'radius' in o,
          layers: val(o.layers),
          count:
            o.type === 'tessellation'
              ? resolve(o.id).tessellation.polygons.length
              : resolve(o.id).tiling.polygons.length,
        }))
    );
    assert(
      old.every((o) => !o.hasExtent && !o.hasRadius) &&
        old[0].count === 29 &&
        old[1].count === 8 &&
        old[0].layers === 3 &&
        old[1].layers === 2,
      'old JSON without new keys remains in Coronas with its old layers: ' + JSON.stringify(old)
    );

    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTessellationMode');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.selectOption('#tessExtent', 'radius');
    await page.fill('#tessRadius', '1000000');
    await page.waitForFunction(() => $('tessCount').dataset.error === 'true');
    assert(
      (await page.textContent('#tessCount')).includes('reduce Coronas'),
      'large radius keeps the normal cap error'
    );
    assert(!errors.length, errors.join(' | '));
    console.log(
      '   Round 137 export evidence: ' +
        JSON.stringify({
          polygons: exportReport.polygons,
          triangles: exportReport.triangles,
          exported: exportReport.tiles,
          old,
        })
    );
  } finally {
    await browser.close();
  }
});

test("fan colouring matches the independent checker", () => {
  for (const [P, Q, R] of [
    [2, 3, 7],
    [3, 5, 7],
    [13, 13, 13],
  ]) {
    const layers = R === 7 && P === 3 ? 3 : 2,
      got = H.triangleTiling(P, Q, R, layers),
      actual = got.triangles.map((tile) => tile.shaded),
      independent = H.checkerTriangleColours(got.triangles);
    assert(independent !== null, 'matched kite pairs should be bipartite');
    assert(
      JSON.stringify(actual) === JSON.stringify(independent),
      `direct kite parity differs from checker at (${P},${Q},${R})`
    );
  }
});

test("direct states carry exact parent words through corona seven for smaller families", () => {
  for (const [P, Q, R] of [
    [2, 3, 7],
    [2, 7, 3],
    [3, 7, 2],
    [4, 3, 3],
  ]) {
    const got = H.triangleTiling(P, Q, R, 7),
      seed = got.polygonLayers[0][0],
      expected = H.tileCoronaLayers(
        { points: seed.points, center: H.C() },
        P === 2 ? Q : Array.from({ length: 2 * R }, (_, i) => (i % 2 ? Q : P)),
        7
      );
    const errors = compareStars(got.polygonLayers, expected, `(${P},${Q},${R}) at 7`);
    console.log(
      `   (${P},${Q},${R}) at 7: ${got.polygons.length} stars; centre ${errors.maxCentre.toExponential(3)}, point ${errors.maxPoint.toExponential(3)}`
    );
  }
});

test("generation is coordinate-free and the source has no precomputed tables", () => {
  for (const [P, Q, R] of [
    [2, 3, 9],
    [2, 3, 11],
    [3, 5, 7],
    [4, 5, 6],
    [3, 11, 2],
    [13, 3, 2],
    [6, 4, 2],
  ]) {
    let depth = 6;
    for (; depth > 1; depth--)
      try {
        H.coronaStarLayers(P, Q, R, depth);
        break;
      } catch (error) {
        assert(/reduce Coronas/.test(error.message), error.message);
      }
    const generated = H.coronaStarLayers(P, Q, R, depth);
    for (let n = 0; n < generated.records.length; n++) {
      const parents = new Set(
        generated.records[n - 1]?.map((record) => JSON.stringify(record.seq))
      );
      for (const record of generated.records[n]) {
        assert(
          Object.keys(record).sort().join(',') === 'a,arcLen,arcStart,k,parent,seq',
          'pure generation returned geometry'
        );
        assert(
          record.seq.every(
            ([kind, power]) =>
              Number.isInteger(kind) &&
              kind >= 1 &&
              kind <= 3 &&
              Number.isInteger(power) &&
              power > 0
          ),
          'exact word record'
        );
        if (!n) assert(record.parent === null, 'root parent');
        else
          assert(
            parents.has(JSON.stringify(record.parent)),
            'designated parent is in the preceding layer'
          );
      }
    }
  }
  const source = html.match(/\/\/ ==== GEOMETRY[\s\S]*?\/\/ ==== END GEOMETRY ====/)[0],
    begin = source.indexOf('  function coronaStarLayers'),
    end = source.indexOf('  function triangleTiling', begin),
    pure = source.slice(begin, end),
    previous = spawnSync('git', ['show', '8ac45c8:src/hyperfig/app/03-geometry.js'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 2 * 1024 * 1024,
    });
  assert(begin >= 0 && end > begin, 'pure generator source span');
  assert(
    !/Math\.(?:cos|sin|tan|exp|log|sqrt|atan2|hypot|acosh)|\bdisk\b|\bmm\b|\bpoints?\b|\bcenter\b|tileCorona|regularCorona|JSON\.parse|CORONA_STATE_TABLES/.test(
      pure
    ),
    'pure span must not contain coordinates, oracle calls, or table parsing'
  );
  assert(
    !source.includes('CORONA_STATE_TABLES') &&
      !source.includes('No certified boundary-state table'),
    'the 135b lookup tables must not survive'
  );
  assert(previous.status === 0, previous.stderr || 'could not read base geometry');
  const growth = source.split('\n').length - previous.stdout.split('\n').length;
  assert(growth < 600, `03-geometry.js grew by ${growth} lines`);
  assert(
    !/tileBudgetCoronaLayers|geometric-bfs|vertex-budget/.test(source),
    'no production fallback remains'
  );
});

test("placed-tiling rendering batches paths and reads canvas size once", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await settleView(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const results = [];
    for (const { triangle, p, q, r } of [
      { triangle: true, p: 2, q: 3, r: 7 },
      { triangle: false, p: 7, q: 3, r: null },
      { triangle: false, p: 3, q: 7, r: null },
    ]) {
      await page.click('[data-tool="tiling"]');
      await page.click(triangle ? '#tilingTrianglesMode' : '#tilingTessellationMode');
      const cases = [];
      for (const layers of [5, 6, 7]) {
        await page.click('[data-tool="tiling"]');
        await page.click(triangle ? '#tilingTrianglesMode' : '#tilingTessellationMode');
        await page.evaluate(() => setToolOptionsOpen(true));
        await page.locator(triangle ? '#triP' : '#tessP').waitFor({ state: 'visible' });
        await page.keyboard.press('Control+a');
        await page.keyboard.press('Delete');
        if (triangle) {
          if (r) {
            for (const [id, value] of [
              ['triP', p],
              ['triQ', q],
              ['triR', r],
            ])
              await page.locator('#' + id).fill(String(value));
            await page.selectOption('#triColour', 'checkerboard');
          } else {
            await page.locator('#triP').fill(String(p));
            await page.locator('#triQ').fill(String(q));
            await page.locator('#triR').fill(String(r));
          }
          await useCoronas(page, true);
          await page.locator('#triLayers').fill(String(layers));
          await settleView(page);
          await page.click('#triPlaceCentre');
        } else {
          await page.locator('#tessP').fill(String(p));
          await page.locator('#tessQ').fill(String(q));
          await useCoronas(page);
          await page.locator('#tessLayers').fill(String(layers));
          await settleView(page);
          await page.click('#tessPlaceCentre');
        }
        await page.waitForFunction(() => tool === 'select');
        const sample = await page.evaluate(
          async ({ triangle, layers }) => {
            const timings = [];
            for (let run = 0; run < 9; run++) {
              const rect = Element.prototype.getBoundingClientRect;
              let reads = 0;
              Element.prototype.getBoundingClientRect = function (...args) {
                reads++;
                return rect.apply(this, args);
              };
              const start = performance.now();
              render();
              const ms = performance.now() - start;
              Element.prototype.getBoundingClientRect = rect;
              timings.push({ ms, reads });
            }
            const o = state.objects.find(
                (o) => o.type === (triangle ? 'triangleTiling' : 'tessellation')
              ),
              r = resolve(o.id),
              centre = triangle
                ? H.tileCentre(r.tiling.triangles[0].points)
                : H.tileCentre(r.tessellation.polygons[0]),
              hit = tilingTileAtPoint(o.id, toScreen(centre), triangle ? 'triangle' : 'regular'),
              paths = document.querySelectorAll('#sceneLayer .tiling-tile').length,
              edges = document.querySelectorAll('#sceneLayer .tiling-edge').length;
            return { timings, paths, edges, hit, branches: screenPaths.get(o.id).length };
          },
          { triangle, layers }
        );
        cases.push({ layers, ...sample });
      }
      results.push({ triangle, p, q, r, cases });
    }
    for (const { triangle, cases } of results) {
      for (const { layers, timings, paths, edges, branches, hit } of cases) {
        const times = timings.map((x) => x.ms).sort((a, b) => a - b),
          median = times[Math.floor(times.length / 2)];
        assert(
          timings.every((x) => x.reads > 0 && x.reads <= 2),
          `${triangle ? 'triangle' : 'regular'}/${layers}: rectangle reads ${JSON.stringify(timings)}`
        );
        assert(
          (triangle ? paths <= 3 : paths <= 2) && edges <= 2,
          'tiling paths are batched by role rather than emitted per tile'
        );
        assert(
          branches > 1 &&
            hit &&
            hit.kind === (triangle ? 'triangle' : 'regular') &&
            hit.index === 0,
          'individual tile identity remains available by geometric hit testing'
        );
        if (layers === 6)
          // Hosted runners vary well above the original 150 ms margin; retain
          // the functional linear-time regression check without a retry loop.
          assert(median < 200, `${triangle ? 'triangle' : 'regular'} 6 coronas: ${median} ms`);
        if (layers === 7)
          // Retain a finite slowdown cap, but measure a median over more runs so one
          // busy CI renderer does not decide the result. The ratios check growth for free.
          assert(median < 600, `${triangle ? 'triangle' : 'regular'} 7 coronas: ${median} ms`);
      }
      const ratio =
        cases[1].timings.map((x) => x.ms).sort((a, b) => a - b)[4] /
        cases[0].timings.map((x) => x.ms).sort((a, b) => a - b)[4];
      assert(ratio < 4, `6/5 corona ratio must be linear-ish: ${ratio}`);
      const sevenOverSix =
        cases[2].timings.map((x) => x.ms).sort((a, b) => a - b)[4] /
        cases[1].timings.map((x) => x.ms).sort((a, b) => a - b)[4];
      assert(sevenOverSix < 5, `7/6 corona ratio must be linear-ish: ${sevenOverSix}`);
    }
    console.log('  Round 134 render samples: ' + JSON.stringify(results));
    githubTestAnnotation(
      'notice',
      'Round 140 corona timings',
      JSON.stringify(
        results.map(({ triangle, p, q, r, cases }) => ({
          family: triangle ? `(${p},${q},${r})` : `{${p},${q}}`,
          mediansMs: cases.map((entry) => entry.timings.map((x) => x.ms).sort((a, b) => a - b)[4]),
          sevenOverSix:
            cases[2].timings.map((x) => x.ms).sort((a, b) => a - b)[4] /
            cases[1].timings.map((x) => x.ms).sort((a, b) => a - b)[4],
        }))
      )
    );
    const motion = await page.evaluate(() => {
      const old = { ...state.view };
      const t = performance.now();
      state.view.cx += 0.005;
      state.view.cy -= 0.003;
      render();
      const panMs = performance.now() - t;
      state.view.scale *= 1.08;
      render();
      state.view = old;
      return { panMs, paths: document.querySelectorAll('#sceneLayer .tiling-tile').length };
    });
    assert(motion.panMs < 400, 'the final tiling pans and zooms without a long render');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("arrow apex follows the defining P to Q direction", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  async function check(type) {
    const result = await page.evaluate((type) => {
      const arrow = document.querySelector(`[data-geodesic-arrow="${type}"]`),
        n = arrow
          ?.getAttribute('d')
          .match(/-?\d+(?:\.\d+)?/g)
          ?.map(Number);
      if (!n) return null;
      let a, b;
      if (type === 'preview') {
        a = toScreen(resolve(steps[0]).point);
        b = toScreen(fromScreen(lastPointer));
      } else {
        const geo = state.objects.find((o) => o.type === 'geodesic'),
          r = resolve(geo.id);
        a = toScreen(r.from);
        b = toScreen(r.to);
      }
      const tip = { x: n[0] - (n[2] + n[4]) / 2, y: n[1] - (n[3] + n[5]) / 2 };
      return {
        dot: tip.x * (b.x - a.x) + tip.y * (b.y - a.y),
        tip,
        a,
        b,
        d: arrow.getAttribute('d'),
      };
    }, type);
    assert(
      result && result.dot > 0,
      type + ' arrow must point from P to Q: ' + JSON.stringify(result)
    );
  }
  try {
    for (const model of ['disk', 'halfplane', 'band', 'klein'])
      for (const leftToRight of [true, false]) {
        await page.goto('file://' + path.join(root, 'hyperfig.html'));
        await page.waitForFunction(() => window.HyperFig && HyperFig.state);
        await page.evaluate((model) => setModel(model), model);
        await settleView(page);
        const first = H.C(leftToRight ? -0.35 : 0.35, model === 'disk' ? 0 : 0.12),
          second = H.C(leftToRight ? 0.35 : -0.35, model === 'disk' ? 0 : 0.05);
        await page.click('button.tool[data-tool="geodesic"]');
        await clickObject(page, first);
        await page.mouse.move(...Object.values(await canvasPointForFigure(page, second)));
        await page.locator('[data-geodesic-arrow="preview"]').waitFor({ state: 'attached' });
        await check('preview');
        await clickObject(page, second);
        for (const tool of ['translate', 'newIsometry', 'atDistance']) {
          await page.click(`[data-tool="${tool}"]`);
          await page.locator('[data-geodesic-arrow="axis"]').first().waitFor({ state: 'attached' });
          await check('axis');
        }
      }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function gtriExport(page, name, given, crossed = false) {
  return page.evaluate(
    ({ name, given, crossed }) => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      const p = GTRI.patterns.find((x) => x.name === name),
        placed = gtriPlace(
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
      if (!placed.ok) throw Error(name + ': ' + placed.error);
      for (const m of state.objects.filter((o) => o.gtriName)) {
        m.label = m.gtriName;
        m.annotateName = false;
      }
      render();
      const labelChecks = [];
      for (const m of state.objects.filter((o) => o.type === 'measure' && o.gtriName)) {
        const d = measureData(m),
          pos = gtriLabelPlacement(m, d, false),
          layout = gtriLabelLayout(m, d, false),
          box = layout.boxes[m.partKey],
          value = layout.placed.find((entry) => entry.label.key === m.partKey)?.value,
          orbital = !!layout.placed.find((entry) => entry.label.key === m.partKey)?.orbital,
          sidePoint = d.path?.[Math.floor(d.path.length / 2)];
        let sideDistance = null;
        if (pos && d.path?.length > 1) {
          sideDistance = Infinity;
          for (let i = 1; i < d.path.length; i++) {
            const u = H.unit(H.sub(d.path[i], d.path[i - 1])),
              v = H.sub(pos, d.path[i - 1]),
              t = Math.max(0, Math.min(1, H.dot(v, u) / H.abs2(u))),
              q = H.add(d.path[i - 1], H.scale(u, t));
            sideDistance = Math.min(sideDistance, H.abs(H.sub(pos, q)));
          }
        }
        labelChecks.push({
          name: m.gtriName,
          infinite: d.value === Infinity,
          value,
          orbital,
          maxNorm: box
            ? Math.max(
                ...[
                  [box.x0, box.y0],
                  [box.x0, box.y1],
                  [box.x1, box.y0],
                  [box.x1, box.y1],
                ].map(([x, y]) => Math.hypot(x, y))
              )
            : null,
          sideDistance,
          box,
          sidePoint,
        });
      }
      return {
        labelChecks,
        documents: [3, 4.2, 8].map((width) => ({
          width,
          orbitalRing: exportItems().some((item) => item.orbital),
          tex: tikzExportSources(exportItems(), 'disk', state.styles, {
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: width + 'cm',
            boundary: true,
          }).tex,
        })),
      };
    },
    { name, given, crossed }
  );
}

test("generalized triangle labels stay near the model and width crops keep all glyphs", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const cases = [
    ['III', [0.45, 0.6, Math.PI / 2], false],
    ['IIU', [1, 0.9, 0.45], false],
    ['IUU', [1.5, 0.4, 0.4], false],
    ['UUU', [0.45, 0.45, 0.45], false],
    ['IIA', [0.6, 0.8, 0], false],
    ['IAA', [1.2, 0, 0], false],
    ['AAA', [0, 0, 0], false],
    ['IIU', [0.9484137640859333, 0.5280696046195387, 1.377275444257306], true],
    ['IUU', [0.6, 2.2, 1], true],
    ['UUU', [1.6, 0.55, 0.55], true],
  ];
  try {
    for (const [name, given, crossed] of cases) {
      const { documents, labelChecks } = await gtriExport(page, name, given, crossed);
      for (const label of labelChecks) {
        if (label.sideDistance !== null && !label.orbital)
          assert(
            label.sideDistance <=
              5 * Math.max(label.box.x1 - label.box.x0, label.box.y1 - label.box.y0),
            `${crossed ? 'crossed ' : ''}${name}/${label.name}: label is not near its side: ${JSON.stringify(label)}`
          );
      }
      for (const label of labelChecks) {
        assert(
          Number.isFinite(label.value) && label.value >= 0,
          `${crossed ? 'crossed ' : ''}${name}/${label.name}: label placement is unsafe: ${JSON.stringify(label)}`
        );
        if (!label.infinite)
          assert(
            label.maxNorm <= 1 + 1e-9,
            `${crossed ? 'crossed ' : ''}${name}/${label.name}: label box exceeds the model: ${JSON.stringify(label)}`
          );
      }
      if (name === 'III' && !crossed) {
        const noBoundary = await page.evaluate(
          () =>
            makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: '8cm',
              boundary: false,
            }).tex
        );
        if (noBoundary.includes('\\hypBoxMidX'))
          assert(
            noBoundary.includes('[xshift=-0.5*(8cm)') &&
              noBoundary.includes('[xshift=0.5*(8cm)') &&
              !noBoundary.includes('xshift=-0.5*(8cm)-2*(2mm)'),
            'boundary-off orbital bounds centre the content with the configured margin'
          );
        else
          assert(
            noBoundary.includes('\\pgfmathsetmacro{\\hypWidthScale}{((8cm)-2*(2mm))/') &&
              !noBoundary.includes('xshift=-0.5*(8cm)'),
            'boundary-off ordinary crop uses its content width and two margins'
          );
        fs.writeFileSync(testFile('round141-boundary-off-8cm.tex'), noBoundary);
        const uncropped = spawnSync(
          'pdflatex',
          ['-interaction=nonstopmode', '-halt-on-error', 'round141-boundary-off-8cm.tex'],
          {
            cwd: testDirectory(),
            encoding: 'utf8',
            timeout: 120000,
          }
        );
        assert(
          uncropped.status === 0,
          `Round 141 boundary-off TikZ: ${uncropped.stdout}\n${uncropped.stderr}`
        );
      }
      for (const { width, tex, orbitalRing } of documents) {
        const base = `round133-${crossed ? 'crossed-' : ''}${name}-${width}`;
        fs.writeFileSync(testFile(base + '.tex'), tex);
        const compiled = spawnSync(
          'pdflatex',
          ['-interaction=nonstopmode', '-halt-on-error', base + '.tex'],
          {
            cwd: testDirectory(),
            encoding: 'utf8',
            timeout: 120000,
          }
        );
        assert(compiled.status === 0, `${base}: ${compiled.stdout}\n${compiled.stderr}`);
        const bbox = spawnSync('pdftotext', ['-bbox', testFile(base + '.pdf'), '-'], {
          encoding: 'utf8',
        });
        assert(bbox.status === 0, bbox.stderr);
        const pageMatch = /<page width="([\d.]+)" height="([\d.]+)">/.exec(bbox.stdout);
        assert(pageMatch, base + ': no page extent in pdftotext -bbox output');
        const [pageWidth, pageHeight] = pageMatch.slice(1).map(Number),
          out = [];
        if (orbitalRing)
          assert(
            Math.abs(pageWidth - (width * 72) / 2.54) < 0.01,
            `${base}: full-ring width ${pageWidth}bp, expected ${(width * 72) / 2.54}bp`
          );
        for (const match of bbox.stdout.matchAll(
          /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]*)<\/word>/g
        )) {
          const [x0, y0, x1, y1] = match.slice(1, 5).map(Number);
          if (x0 < -0.05 || y0 < -0.05 || x1 > pageWidth + 0.05 || y1 > pageHeight + 0.05)
            out.push({ text: match[5], x0, y0, x1, y1, pageWidth, pageHeight });
        }
        assert(!out.length, `${base}: glyphs lie outside the PDF: ${JSON.stringify(out)}`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
