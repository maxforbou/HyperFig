import { useCoronas } from '../lib/harness.mjs';
import { C, H, assert, close, fs, geo, githubTestAnnotation, hasNonfiniteExportText, path, root, settleView, spawnSync, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { placeFigure } from './45-116-reflex-labels-sector.test.mjs';
import { clickModel, clickObjectAtIndex } from './45-120-helper-geodesics-select.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { clickObject } from './45-122-objects-disclosures-toggle.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 129 directed repeated translations compose numerically and legacy scenes stay fixed', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await placeFigure(page, 'stick');
    const original = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        id: group.id,
        member: group.parents.find((id) => objectById(id).type === 'segment'),
        centre: resolve(group.figureCentre).point,
      };
    });
    await page.click('[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.62, 0));
    await clickModel(page, H.C(0.62, 0));
    const axis = await page.evaluate(() => state.objects.find((o) => o.type === 'geodesic').id);
    assert(
      await page.evaluate((id) => {
        const g = objectById(id),
          f = H.canonical(resolve(id).directedGeo || resolve(id).geo);
        return f.phi(resolve(g.parents[0]).point).x < f.phi(resolve(g.parents[1]).point).x;
      }, axis),
      'geodesic parameter order is P→Q'
    );
    await page.click('[data-tool="translate"]');
    await waitForInteraction(page);
    assert(
      (await page.locator('[data-geodesic-arrow]').count()) > 0,
      'active orientation tool paints arrowheads'
    );
    let expected = original.centre,
      previous = original;
    for (const distance of [0.4, 0.4, 0.25]) {
      await page.fill('#quantity', String(distance));
      await page.locator('#quantity').press('Tab');
      await clickObjectAtIndex(page, previous.member, 20);
      if (distance === 0.4 && previous.id === original.id)
        assert(
          await page.evaluate(() => nextToolInstruction().includes('from A to B')),
          'hint uses actual P and Q names'
        );
      await clickObjectAtIndex(page, axis, 3);
      const copy = await page.evaluate((source) => {
        const g = state.objects
          .filter((o) => o.figureKind === 'stick' && o.sourceGroup === source)
          .at(-1);
        return (
          g && {
            id: g.id,
            source: g.sourceGroup,
            member: g.parents.find((id) => objectById(id).sourceType === 'segment'),
            centre: resolve(g.figureCentre).point,
          }
        );
      }, previous.id);
      assert(
        copy && copy.member,
        'every repeated translation creates the complete next group: ' +
          JSON.stringify({ copy, axis, previous })
      );
      expected = await page.evaluate(
        ({ point, axis, distance }) =>
          H.translatePoint(point, resolve(axis).directedGeo || resolve(axis).geo, distance),
        { point: expected, axis, distance }
      );
      close(expected.x, copy.centre.x, 1e-9, 'translation x');
      close(expected.y, copy.centre.y, 1e-9, 'translation y');
      previous = copy;
    }
    const sum = await page.evaluate(
      ({ point, axis }) =>
        H.translatePoint(point, resolve(axis).directedGeo || resolve(axis).geo, 1.05),
      { point: original.centre, axis }
    );
    close(previous.centre.x, sum.x, 1e-9, 'two equal and one different translations add');
    close(previous.centre.y, sum.y, 1e-9);
    assert(
      await page.evaluate((id) => selectionTopUnits([...selected]).join() === id, previous.id),
      'new group identity owns selection'
    );
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+Shift+z');
    close(
      (await page.evaluate((id) => resolve(objectById(id).figureCentre).point, previous.id)).x,
      previous.centre.x,
      1e-10,
      'undo/redo keeps the exact copied object'
    );

    const legacy = await page.evaluate(() => {
      const scene = JSON.parse(JSON.stringify(state));
      scene.objects = [];
      scene.nextId = 1;
      for (const o of scene.objects) delete o.directedPtoQ;
      delete scene.orientedGeodesics;
      return scene;
    });
    // A minimal pre-Round-129 scene, deliberately without direction metadata.
    legacy.objects = [
      {
        id: 'p',
        type: 'point',
        parents: [],
        x: H.Num(-0.55),
        y: H.Num(0),
        label: 'P',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
      },
      {
        id: 'q',
        type: 'point',
        parents: [],
        x: H.Num(0.55),
        y: H.Num(0),
        label: 'Q',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
      },
      {
        id: 's',
        type: 'point',
        parents: [],
        x: H.Num(0),
        y: H.Num(0),
        label: 'S',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
      },
      {
        id: 'g',
        type: 'geodesic',
        parents: ['p', 'q'],
        label: 'g',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
      },
      {
        id: 'i',
        type: 'image',
        parents: ['s', 'g'],
        sourceType: 'point',
        mode: 'translate',
        distance: H.Num(0.4),
        label: 'S′',
        visible: true,
        layer: 'Layer 1',
        style: 'main',
      },
    ];
    legacy.nextId = 5;
    await page.evaluate((scene) => loadScene(JSON.stringify(scene)), legacy);
    const preserved = await page.evaluate(() => ({
      point: resolve('i').point,
      distance: val(objectById('i').distance),
      geo: resolve('g').geo,
      directedGeo: resolve('g').directedGeo,
    }));
    close(preserved.point.x, -Math.tanh(0.2), 1e-10, 'legacy translated position is unchanged');
    assert(
      preserved.distance < 0 && preserved.directedGeo.endpoints[0].x > 0,
      'migration flips only the legacy signed use'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 129 every grid type has worded controls and real one-shot builders return to Select', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const expected = {
      polar: ['Radius step', 'Circles', 'Rays', 'Start angle'],
      fermi: ['Offset step', 'Step along axis', 'Offsets per side', 'Cross-geodesics per side'],
      horocyclic: [
        'Offset step',
        'Step along horocycle',
        'Horocycles per side',
        'Geodesics per side',
      ],
    };
    for (const mode of ['polar', 'fermi', 'horocyclic']) {
      await page.click('[data-tool="coordinateGrid"]');
      await page.selectOption('#gridMode', mode);
      const labels = await page
        .locator(
          'label[for="gridSpace"],label[for="gridSecond"],label[for="gridN"],label[for="gridK"],label[for="gridStart"]'
        )
        .evaluateAll((nodes) => nodes.filter((n) => !n.hidden).map((n) => n.textContent));
      assert(
        JSON.stringify(labels) === JSON.stringify(expected[mode]),
        mode + ' toolbar words: ' + JSON.stringify(labels)
      );
      assert(
        await page.locator('#gridSpace').getAttribute('title'),
        'descriptive tooltip retained'
      );
      if (mode === 'polar') await clickObject(page, H.C(0.05, 0.05));
      else if (mode === 'fermi') {
        await page.click('[data-tool="geodesic"]');
        await clickObject(page, H.C(-0.5, 0));
        await clickObject(page, H.C(0.5, 0));
        const axis = await page.evaluate(
          () => state.objects.filter((o) => o.type === 'geodesic').at(-1).id
        );
        await page.click('[data-tool="coordinateGrid"]');
        await page.selectOption('#gridMode', 'fermi');
        await clickObjectAtIndex(page, axis, 20);
        await clickObjectAtIndex(page, axis, 20);
      } else {
        await clickObject(page, H.C(0, 1));
        await page.waitForFunction(() => tool === 'coordinateGrid' && steps.length === 1);
        await clickObject(page, H.C(0, 1));
      }
      await page.waitForFunction(
        () =>
          tool === 'select' &&
          state.objects.some((o) => o.type === 'coordinateGrid' && selected.has(o.id))
      );
      const grid = await page.evaluate(() => ({
        id: state.objects.filter((o) => o.type === 'coordinateGrid').at(-1).id,
        selected: [...selected],
        tool,
        instruction: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        grid.tool === 'select' && grid.selected.join() === grid.id,
        mode + ' is a selected one-shot result: ' + JSON.stringify(grid)
      );
      await page.click('#tab-selection');
      const inspector = await page.locator('#inspector').textContent();
      for (const label of expected[mode])
        assert(inspector.includes(label), mode + ' inspector has ' + label);
      assert(
        !/(?:Radius step r|Offset step h|Axis spacing s|Horocycle spacing s|Number of circles n|Geodesics k)/.test(
          inspector
        ),
        'no old symbolic inspector labels'
      );
      await page.evaluate((id) => openContextMenu(700, 350, [id]), grid.id);
      await page.locator('#contextMenu .ctx-item').filter({ hasText: 'Grid settings' }).click();
      const contextWords = await page.locator('.ctx-submenu .ctx-item').allTextContents();
      assert(
        JSON.stringify(contextWords) === JSON.stringify(expected[mode]),
        mode + ' context words: ' + JSON.stringify(contextWords)
      );
      await page.keyboard.press('Escape');
    }
    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTessellationMode');
    await useCoronas(page);
    await page.fill('#tessLayers', '1');
    await clickObject(page, H.C());
    assert(
      await page.evaluate(
        () =>
          tool === 'select' &&
          state.objects.some((o) => o.type === 'tessellation' && selected.has(o.id))
      ),
      'tiling one-shot'
    );
    await page.click('[data-tool="fundamental"]');
    await page.selectOption('#domainPreset', 'known');
    await clickObject(page, H.C());
    assert(
      await page.evaluate(
        () =>
          tool === 'select' &&
          state.objects.some((o) => o.type === 'fundamental' && selected.has(o.id))
      ),
      'triangle-group surface one-shot'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 129 spinner previews update each step within typical frame budget and cache geometry', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const reports = [];
    for (const kind of ['polar', 'regular', 'triangle']) {
      await page.evaluate(() => startNewAutosave());
      const id = kind === 'polar' ? 'gridK' : kind === 'regular' ? 'tessLayers' : 'triLayers';
      await page.click(kind === 'polar' ? '[data-tool="coordinateGrid"]' : '[data-tool="tiling"]');
      if (kind !== 'polar') {
        await page.click(kind === 'regular' ? '#tilingTessellationMode' : '#tilingTrianglesMode');
        await useCoronas(page, kind === 'triangle');
      }
      if (kind === 'regular') {
        await page.fill('#tessP', '7');
        await page.fill('#tessQ', '3');
      }
      if (kind === 'triangle') {
        await page.fill('#triP', '2');
        await page.fill('#triQ', '3');
        await page.fill('#triR', '7');
      }
      await page.evaluate(() => {
        window.__r129calls = [];
        tilingPreviewGeometryCache.clear();
        for (const name of ['regularTiling', 'triangleTiling'])
          if (!HyperGeometry[name].__r129wrapped) {
            const original = HyperGeometry[name],
              wrapped = function (...args) {
                window.__r129calls.push([name, ...args]);
                return original(...args);
              };
            wrapped.__r129wrapped = true;
            HyperGeometry[name] = wrapped;
          }
      });
      await page.fill('#' + id, kind === 'polar' ? '8' : '2');
      await page.locator('#' + id).press('Tab');
      await waitForInteraction(page);
      await page.evaluate(() => {
        window.__r129calls = [];
      });
      const steps = [];
      for (const target of kind === 'polar' ? [9, 10, 11, 12] : [3, 4, 3, 4]) {
        const start = Date.now(),
          previous = steps.at(-1)?.target;
        await page.locator('#' + id).press(previous && target < previous ? 'ArrowDown' : 'ArrowUp');
        await waitForInteraction(page);
        steps.push({
          target,
          ms: Date.now() - start,
          paths: await page
            .locator('[data-placement-ghost] path')
            .evaluateAll((paths) =>
              paths.reduce(
                (sum, path) => sum + (path.getAttribute('d').match(/M/g) || []).length,
                0
              )
            ),
          domPaths: await page.locator('[data-placement-ghost] path').count(),
        });
      }
      const ordered = steps.map((s) => s.ms).sort((a, b) => a - b),
        median = (ordered[ordered.length / 2 - 1] + ordered[ordered.length / 2]) / 2;
      reports.push({ kind, steps, median, calls: await page.evaluate(() => window.__r129calls) });
      assert(median < 100, kind + ' typical update exceeds 100 ms: ' + JSON.stringify(steps));
      assert(
        steps.every((s) => s.ms < 180),
        kind + ' missed the visible update frame budget: ' + JSON.stringify(steps)
      );
      if (kind === 'regular') assert(steps.at(-1).paths === 85, '{7,3} 2→4 previews every corona');
      if (kind === 'triangle')
        assert(steps.at(-1).paths === 1190, '(2,3,7) 2→4 previews every triangle');
      if (kind !== 'polar')
        assert(steps.at(-1).domPaths === 1, kind + ' batches all outlines in one SVG path');
      if (kind === 'polar')
        assert(steps.at(-1).paths === 14, 'ray spinner 8→12 changes each preview');
      if (kind !== 'polar') {
        const calls = reports
          .at(-1)
          .calls.filter((c) => c[0] === (kind === 'regular' ? 'regularTiling' : 'triangleTiling'));
        const signatures = calls.map((c) => JSON.stringify(c));
        assert(
          new Set(signatures).size === signatures.length &&
            calls.some((c) => c[kind === 'regular' ? 3 : 4] === 4),
          kind + ' never recomputes an identical corona: ' + JSON.stringify(calls)
        );
      }
    }
    console.log('  Round 129 spinner timings:', JSON.stringify(reports));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 129 verifies exact band formulas, adaptive exports and visible clipping', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.click('[data-model="band"]');
    await settleView(page);
    const report = await page.evaluate(() => {
      let residual = 0,
        distanceError = 0,
        rootError = 0;
      for (let i = 0; i < 720; i++) {
        const theta = (i * Math.PI) / 360,
          w = H.bandCirclePoint(0.3, -0.4, 1.1, theta),
          q = H.bandCirclePoint(0.3, -0.4, 1.1, theta + 0.003);
        residual = Math.max(residual, Math.abs(H.bandCircleResidual(w, 0.3, -0.4, 1.1)));
        distanceError = Math.max(
          distanceError,
          Math.abs(H.dist(H.fromBand(w), H.fromBand(q)) - H.bandDistance(w, q))
        );
      }
      for (const [m, R] of [
        [0, 1],
        [1.3, 2.2],
        [-0.8, 1.1],
      ])
        for (let i = -80; i <= 80; i++) {
          const y = (i * Math.PI) / 180;
          for (const branch of [-1, 1]) {
            const x = H.bandGeodesicX(m, R, y, branch);
            if (!Number.isFinite(x)) continue;
            const root = Math.sqrt(Math.max(0, m * m * Math.sin(y) ** 2 - m * m + R * R));
            rootError = Math.max(
              rootError,
              Math.abs(Math.exp(x) - (-m * Math.sin(y) + branch * root))
            );
          }
        }
      const centre = HyperFig.constructPoint(H.C()),
        grid = HyperFig.newObject('coordinateGrid', {
          mode: 'polar',
          parents: [centre.id],
          space: H.Num(1.2),
          second: H.Num(0.5),
          n: 1,
          k: 8,
          start: H.Num(0),
        });
      renderCache.clear();
      render();
      const item = resolve(grid.id).items[0],
        samples = gridItemSamples(item),
        screen = samples.map((z) => screenFromModel(H.band(z))),
        c = H.band(item.center),
        distance = (p, a, b) => {
          const dx = b.x - a.x,
            dy = b.y - a.y,
            d = dx * dx + dy * dy,
            t = d ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d)) : 0;
          return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
        };
      let deviation = 0;
      for (let k = 0; k <= 1440; k++) {
        const w = H.bandCirclePoint(c.x, c.y, item.radius, (k * Math.PI) / 720),
          s = screenFromModel(w);
        let best = Infinity;
        for (let i = 1; i < screen.length; i++)
          best = Math.min(best, distance(s, screen[i - 1], screen[i]));
        deviation = Math.max(deviation, best);
        residual = Math.max(residual, Math.abs(H.bandCircleResidual(w, c.x, c.y, item.radius)));
      }
      const bandX = samples.map(H.band).map((w) => w.x),
        { w: width } = size(),
        margin = 3 / state.view.scale;
      return {
        residual,
        distanceError,
        rootError,
        deviation,
        samples: samples.length,
        svg: exportSVG(),
        tikz: exportTikZ(),
        bandX,
        within: bandX.every(
          (x) =>
            x >= state.view.cx - width / (2 * state.view.scale) - margin &&
            x <= state.view.cx + width / (2 * state.view.scale) + margin
        ),
      };
    });
    assert(report.residual < 1e-9, 'circle equation: ' + report.residual);
    assert(
      report.distanceError < 1e-9 && report.rootError < 1e-9,
      'true model distance/positive roots'
    );
    assert(report.deviation <= 0.5, 'adaptive default-zoom polyline: ' + JSON.stringify(report));
    assert(
      report.within && !hasNonfiniteExportText(report.svg) && !hasNonfiniteExportText(report.tikz),
      'finite clipped SVG/TikZ geometry'
    );
    fs.writeFileSync(testFile('round129', 'band.svg'), report.svg);
    fs.writeFileSync(testFile('round129', 'band.tex'), report.tikz);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 129 sixteen variants and ten sheets keep actual label paint clear in canvas and exports', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      const failures = [],
        checked = [],
        exports = [],
        paperPlacements = [];
      const crossedBaseline = {
        IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
        IAU: [0.484069476317821, 0, 2.695460885514089],
        AAU: [0, 0, 0.5599247615495088],
        IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
        AUU: [0, 2.8894272916609123, 0.9785840445634558],
        UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
      };
      const sheets = [
        ['III', [0.45, 0.6, Math.PI / 2], false],
        ['IIU', [1.2, 1.2, 0.6], false],
        ['IUU', [1.3, 0.7, 0.8], false],
        ['UUU', [0.9, 0.9, 0.9], false],
        ['III', [0.5, 0.6, Math.PI / 2], false],
        ['IIU', [1.2, Math.PI / 2, 0.6], false],
        ['IUU', [1.3, Math.PI / 2, 0.8], false],
        ['IIU', [0.5, 0.5, 2.42], true],
        ['IUU', [0.35, 2.4, 1.3], true],
        ['UUU', [1.6, 0.55, 0.55], true],
      ];
      function place(name, given, crossed, tag) {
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
            given: given
              .map((x) => H.Num(x))
              .concat([null, null, null])
              .slice(0, 6),
            solutionIndex: 0,
          },
          H.C()
        );
        if (!placed.ok) {
          failures.push(tag + ': ' + placed.error);
          return;
        }
        for (const m of state.objects.filter((o) => o.gtriName && o.type === 'measure')) {
          m.label = m.gtriName;
          m.annotateName = false;
          m.arcRadius = 2.5;
          delete m.labelOffset;
        }
        renderCache.clear();
        render();
        const measures = state.objects.filter((o) => o.gtriName && o.type === 'measure'),
          controller = state.objects.find((o) => o.type === 'gtri');
        const inside = (q, b) =>
          q.x >= b.x0 - 1e-10 && q.x <= b.x1 + 1e-10 && q.y >= b.y0 - 1e-10 && q.y <= b.y1 + 1e-10;
        for (const tex of [false, true]) {
          const layout = gtriLabelLayout(measures[0], measureData(measures[0]), tex),
            screen = gtriLabelLayout(measures[0], measureData(measures[0]), false);
          for (const a of layout.placed) {
            const centre = screen.positions[a.label.key];
            if (a.pinned && Math.hypot(a.p.x - centre.x, a.p.y - centre.y) > 1e-12)
              failures.push(`${tag}/${a.label.key}: pinned canvas/export centre mismatch`);
            if (tex)
              paperPlacements.push({
                tag,
                key: a.label.key,
                pinned: !!a.pinned,
                stage: a.stage,
                fontScale: a.fontScale,
                wrapped: a.wrapped,
              });
            for (const b of layout.placed)
              if (a.label.key < b.label.key && GTRIDiagram.boxesOverlap(a.box, b.box))
                failures.push(`${tag}/${tex}/${a.label.key}/${b.label.key}: label overlap`);
            for (const q of layout.crossings)
              if (inside(q, a.box))
                failures.push(
                  `${tag}/${tex}/${a.label.key}: crossing collision ${JSON.stringify(q)}`
                );
            const markers = measures
              .filter((m) => measureData(m).kind === 'angle')
              .flatMap((m) =>
                angleDecorationPaths(
                  measureData(m),
                  m.rightAngleMark,
                  usesRightAngleSquare(m, measureData(m)),
                  gtriRightAngleHidden(m, measureData(m))
                )
              );
            markers.push(
              ...state.objects
                .filter((m) => m.type === 'rightAngleMarker')
                .flatMap((m) =>
                  angleDecorationPaths(
                    measureData(m),
                    m.rightAngleMark,
                    true,
                    gtriRightAngleHidden(m, measureData(m))
                  )
                )
            );
            for (const path of markers)
              for (let i = 1; i < path.length; i++)
                if (
                  !a.exception &&
                  GTRIDiagram.boxSegmentDistance(a.box, path[i - 1], path[i]) < 1e-12
                )
                  failures.push(`${tag}/${tex}/${a.label.key}: marker collision`);
            const sidePaths = layout.boundary;
            const gap = (0.6 * 96) / 25.4 / (tex ? (3 * 96) / 2.54 : state.view.scale);
            for (const path of sidePaths)
              for (let i = 1; i < path.length; i++) {
                const distance = GTRIDiagram.boxSegmentDistance(a.box, path[i - 1], path[i]);
                if (!a.exception && a.stage < 4 && distance < gap - 1e-12)
                  failures.push(`${tag}/${tex}/${a.label.key}: side gap below 0.6mm (${gap})`);
                if (a.stage === 4 && distance < 1e-12)
                  failures.push(`${tag}/${tex}/${a.label.key}: final-fallback side collision`);
              }
          }
        }
        const tikz = exportTikZ();
        for (const output of [exportSVG(), tikz])
          if (/NaN|Infinity/.test(output.replace(/data:[^"'()\s]+/g, '')))
            failures.push(tag + ': invalid export');
        if (/\$[αβγ]\$/.test(tikz)) failures.push(tag + ': raw Unicode Greek in TikZ math');
        for (const width of [3, 4.2, 8])
          exports.push({
            tag,
            width,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'width',
              width: width + 'cm',
              boundary: true,
            }).tex,
          });
        checked.push(tag);
      }
      const variants = [];
      for (const p of GTRI.patterns)
        for (const crossed of [false, true])
          if (!crossed || p.crossable) variants.push([p, crossed]);
      for (const [p, crossed] of variants) {
        const figure = GTRIDiagram.figure(p.name, crossed),
          given = crossed ? crossedBaseline[p.name] : figure.vertices;
        place(p.name, given, crossed, (crossed ? '×' : '') + p.name);
      }
      sheets.forEach(([name, given, crossed], i) =>
        place(name, given, crossed, 'sheet' + (i + 1) + '-' + (crossed ? '×' : '') + name)
      );
      return {
        variants: variants.length,
        sheets: sheets.length,
        checked: checked.length,
        failures,
        exports,
        paperPlacements,
      };
    });
    assert(
      report.variants === 16 && report.sheets === 10 && report.checked === 26,
      JSON.stringify(report)
    );
    assert(!report.failures.length, report.failures.slice(0, 20).join('\n'));
    assert(report.exports.length === 78, 'three TikZ widths for all 26 cases');
    const pinned = report.paperPlacements.filter((entry) => entry.pinned).length,
      unpinned = report.paperPlacements.length - pinned;
    assert(
      report.paperPlacements.length > 0 &&
        report.paperPlacements.every(
          (entry) => entry.stage >= 1 && entry.stage <= 4 && typeof entry.wrapped === 'boolean'
        ),
      'paper placements retain valid stage and wrapping metadata'
    );
    console.log('  Round 140 stress paper placements:', JSON.stringify({ pinned, unpinned }));
    for (const [index, item] of report.exports.entries()) {
      assert(!hasNonfiniteExportText(item.tex), `${item.tag}/${item.width}: invalid export`);
      const texPath = testFile('round129-label-gap', `case-${index}-${item.width}cm.tex`);
      fs.writeFileSync(texPath, item.tex);
      const result = spawnSync(
        'pdflatex',
        ['-interaction=nonstopmode', '-halt-on-error', path.basename(texPath)],
        { cwd: path.dirname(texPath), encoding: 'utf8', timeout: 120000 }
      );
      if (result.error?.code === 'ENOENT') break;
      assert(
        result.status === 0,
        `${item.tag}/${item.width}cm TikZ compile: ${result.stdout?.slice(-2500)} ${result.stderr}`
      );
    }
    githubTestAnnotation(
      'notice',
      'Round 140 stress paper placements',
      JSON.stringify({ pinned, unpinned })
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
