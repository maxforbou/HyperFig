import { C, DOMAIN, H, ISO, TRIANGLE, TRIANGLE_DATA, assert, close, fs, launch, path, root, spawnSync, test, testFile } from '../lib/harness.mjs';
import { M, compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

export function round77Dirichlet(p, q, r, rels) {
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

export function round77SourceMatch(actual, data, target, label) {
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

export function round77AxisSystole(data) {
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
        await page.click('[data-tool="fundamental"]');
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
        .filter({ hasText: 'Coronas (nonempty kernel)' })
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
        await page.click('[data-tool="fundamental"]');
        await page.selectOption('#domainPreset', 'known');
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
      fs.mkdirSync(testFile('triangle'), { recursive: true });
      fs.writeFileSync(testFile('triangle', 'browser-times.json'), JSON.stringify(times, null, 1));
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
