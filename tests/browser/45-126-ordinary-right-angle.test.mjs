import { C, H, assert, close, finishSceneOpen, fs, geo, path, root, settleView, spawnSync, test, testDirectory, testFile, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("ordinary right-angle marks, persistence and every export route", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await settleView(page);
    const click = async (z) => {
      const p = await page.evaluate((z) => {
        const p = toScreen(z),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      }, z);
      await page.mouse.click(p.x, p.y);
      await page.waitForTimeout(80);
    };
    await page.click('[data-tool="point"]');
    for (const z of [H.C(0.6, 0), H.C(), H.C(0, 0.6)]) await click(z);
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    for (const z of [H.C(0.6, 0), H.C(), H.C(0, 0.6)]) await click(z);
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'measure'));
    await page.click('#tab-selection');
    await page.waitForFunction(() => {
      const measurement = state.objects.find((o) => o.type === 'measure');
      return (
        measurement && selected.has(measurement.id) && document.getElementById('rightAngleMark')
      );
    });
    await settleView(page);
    assert(
      (await page.locator('#rightAngleMark').inputValue()) === 'square',
      'new angles default to square'
    );
    const before = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'measure'),
        d = measureData(o),
        items = annotationItems(o),
        arc = items.find((i) => i.kind === 'angleArc');
      return {
        value: d.value,
        points: arc.points.length,
        three: !!arc.rightAngle,
        label: items.find((i) => i.kind === 'label').point,
        scene: saveText(),
        canvas: [...document.querySelectorAll('path.annotation')].map((e) => e.getAttribute('d')),
      };
    });
    close(before.value, Math.PI / 2, 1e-14);
    assert(
      before.points === 3 &&
        before.three &&
        before.canvas.some((d) => (d.match(/L/g) || []).length === 2),
      'canvas shows one three-point square'
    );
    await page.selectOption('#rightAngleMark', 'arc');
    await page.waitForFunction(
      () => state.objects.find((o) => o.type === 'measure')?.rightAngleMark === 'arc'
    );
    const override = await page.evaluate(async () => {
      const o = state.objects.find((o) => o.type === 'measure'),
        squareItems = annotationItems(o, state.view.model, true);
      return {
        option: o.rightAngleMark,
        arc: squareItems.find((i) => i.kind === 'angleArc'),
        tex: tikzExportSources(exportItems(), state.view.model, state.styles, {
          output: 'standalone',
          macros: 'inline',
          size: 'natural',
        }).tex,
        scene: saveText(),
        svg: exportEditableSVG(),
      };
    });
    assert(
      override.option === 'arc' && !override.arc.rightAngle && override.arc.points.length > 3,
      'arc override replaces the square'
    );
    assert(
      override.tex.includes('plot[smooth]'),
      'arc override retains the ordinary smooth-arc TikZ route'
    );
    const legacyOpen = page.evaluate((data) => openSceneText(data.scene, 'old-scene.json'), before);
    await finishSceneOpen(page, legacyOpen);
    const legacy = await page.evaluate(() => {
      const o = state.objects.find((o) => o.type === 'measure'),
        arc = annotationItems(o).find((i) => i.kind === 'angleArc');
      return {
        property: o.rightAngleMark,
        right: arc.rightAngle,
        points: arc.points.length,
        label: annotationItems(o).find((i) => i.kind === 'label').point,
      };
    });
    assert(
      legacy.property === undefined && legacy.right && legacy.points === 3,
      'an older scene without the option defaults to square'
    );
    assert(
      JSON.stringify(legacy.label) === JSON.stringify(before.label),
      'switching decoration does not move the numeric label'
    );
    const restoredOpen = page.evaluate((data) => openSceneText(data, 'right-angle.svg'), override.svg);
    await finishSceneOpen(page, restoredOpen);
    const restored = await page.evaluate(async () => {
      const o = state.objects.find((o) => o.type === 'measure'),
        arc = annotationItems(o).find((i) => i.kind === 'angleArc');
      const framePrints = [];
      window.__round126Print = framePrints;
      printFigure();
      const frame = document.querySelector('iframe');
      frame.contentWindow.print = () => framePrints.push(true);
      return {
        option: o.rightAngleMark,
        right: arc.rightAngle,
        arcPoints: arc.points.length,
        serialized: JSON.parse(saveText()).objects.find((x) => x.id === o.id).rightAngleMark,
      };
    });
    const printFrame = page.frames().find((frame) => frame.parentFrame() === page.mainFrame());
    assert(printFrame, 'the print iframe is attached');
    await printFrame.waitForSelector('svg path.annotation');
    await page.evaluate(() => {
      const frame = document.querySelector('iframe');
      frame.contentWindow.print = () => window.__round126Print.push(true);
      frame.onload();
    });
    restored.paths = await printFrame.evaluate(
      () =>
        [...document.querySelectorAll('path.annotation')].filter(
          (e) => (e.getAttribute('d').match(/L/g) || []).length > 3
        ).length
    );
    restored.printed = await page.evaluate(() => {
      document.querySelector('iframe').remove();
      return window.__round126Print.length;
    });
    restored.png = await page.evaluate(async () => {
      const png = await exportPNG(1, 'white');
      return [png.width, png.height];
    });
    assert(
      restored.option === 'arc' &&
        restored.serialized === 'arc' &&
        !restored.right &&
        restored.arcPoints > 3,
      'editable SVG restores the per-measurement arc override'
    );
    assert(
      restored.png.every((n) => n > 0),
      'PNG rasterizes the exported annotation'
    );
    assert(
      restored.printed === 1 && restored.paths > 0,
      'the print frame contains the same angle-arc export'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("generalized-triangle markers survive inspector changes, undo and paper export", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    await settleView(page);
    const all = await page.evaluate(() => {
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
      };
      const crossed = {
        IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
        IAU: [0.484069476317821, 0, 2.695460885514089],
        AAU: [0, 0, 0.5599247615495088],
        IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
        AUU: [0, 2.8894272916609123, 0.9785840445634558],
        UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
      };
      let figures = 0;
      for (const p of GTRI.patterns)
        for (const cr of [false, true]) {
          if (cr && !p.crossable) continue;
          for (let right = -1; right < 3; right++) {
            if (right >= 0 && p.types[right] !== 'I') continue;
            const v =
              p.name === 'III' && right >= 0
                ? [0.55, 0.55, 0.55]
                : [...(cr ? crossed : plain)[p.name]];
            if (right >= 0) v[right] = Math.PI / 2;
            const f = GTRI.figure({ pattern: p, crossed: cr, gramCrossed: cr, vertices: v });
            const d = GTRIDiagram.data(p.name, cr, { figure: f });
            const expected = 2 * p.types.filter((t) => t === 'U').length + (right >= 0 ? 1 : 0);
            if (d.rightMarks.length !== expected || d.f !== f)
              throw Error(
                `${cr ? '×' : ''}${p.name}:${right}: ${d.rightMarks.length} != ${expected}`
              );
            for (const m of d.rightMarks)
              if (m.points.length !== 3) throw Error(m.key + ' is not a three-point square');
            figures++;
          }
        }
      return figures;
    });
    assert(
      all === 30,
      'all ten patterns and six crossed variants have plain and all 14 ordinary-right shared renderer checks'
    );
    await page.click('[data-tool="generalizedTriangle"]');
    await page.click('#gtSolve');
    await page.waitForFunction(() => window.__gtriTool?.result?.ok);
    await page.click('#gtPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'gtri'));
    await page.click('#tab-selection');
    assert(await page.locator('#gtriRightAngleMarks').isChecked(), 'the group toggle defaults on');
    const minimalSource = await page.evaluate(() => {
      const vertex = H.C(),
        leg = (2.5 / 30) * 0.7,
        item = {
          id: 'round126-square',
          kind: 'angleArc',
          rightAngle: true,
          paperFixed: true,
          vertex,
          points: [
            { x: 0, y: 0 },
            { x: 0, y: leg },
            { x: leg, y: leg },
          ],
          styleName: 'measurement',
        };
      return tikzExportSources([item], 'disk', state.styles, {
        output: 'standalone',
        macros: 'inline',
        size: 'width',
        width: '4.2cm',
      }).tex;
    });
    const minimalFile = testFile('round126-square-only.tex');
    fs.writeFileSync(minimalFile, minimalSource);
    const minimalLatex = spawnSync(
      'pdflatex',
      ['-interaction=nonstopmode', '-halt-on-error', 'round126-square-only.tex'],
      { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
    );
    if (!(minimalLatex.error && minimalLatex.error.code === 'ENOENT')) {
      assert(
        minimalLatex.status === 0,
        `standalone right-angle square compiles
${minimalLatex.stdout}
${minimalLatex.stderr}`
      );
      const svgFile = testFile('round126-square-only.svg');
      const raster = spawnSync(
        'pdftocairo',
        ['-svg', testFile('round126-square-only.pdf'), svgFile],
        { encoding: 'utf8' }
      );
      assert(raster.status === 0, raster.stderr);
      const svg = fs.readFileSync(svgFile, 'utf8'),
        marker = [...svg.matchAll(/<path[^>]*>/g)].find(
          (m) =>
            m[0].includes('stroke') &&
            (m[0].match(/\sd="[^"]+"/)?.[0].match(/ L/g) || []).length === 2
        );
      assert(marker, 'a real stroked marker appears in the rendered PDF');
      const d = marker[0].match(/\sd="([^"]+)"/)[1],
        numbers = d.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi).map(Number);
      assert(numbers.length >= 6, 'the PDF path connects the three square points: ' + d);
      const xs = numbers.filter((_, i) => i % 2 === 0),
        ys = numbers.filter((_, i) => i % 2 === 1),
        expectedLeg = ((2.5 / 30) * 0.7 * 3 * 72) / 2.54;
      close(Math.max(...xs) - Math.min(...xs), expectedLeg, 0.03);
      close(Math.max(...ys) - Math.min(...ys), expectedLeg, 0.03);
    }
    const hex = await page.evaluate(() => {
      state.styles = clonePreset('paper');
      state.styles.styles.measurement.arcRadius = H.Num(2.5);
      HyperFig.commit();
      const objects = state.objects.filter((o) => o.type === 'rightAngleMarker');
      const marks = objects.map((o) => {
        const d = measureData(o),
          square = exportItems().find((i) => i.id === o.id + '-arc0');
        const a = square.points[0],
          c = square.points[2];
        return {
          value: d.value,
          radius: d.arcRadiusMm,
          three: square.points.length,
          dot: d.tangents[0].x * d.tangents[1].x + d.tangents[0].y * d.tangents[1].y,
          leg: Math.hypot(c.x - square.vertex.x, c.y - square.vertex.y),
          style: square.styleName,
          labelItems: exportItems().filter((i) => i.id.startsWith(o.id + '-')).length,
        };
      });
      return {
        marks,
        tex: tikzExportSources(exportItems(), state.view.model, state.styles, {
          output: 'standalone',
          macros: 'inline',
          size: 'width',
          width: '4.2cm',
        }).tex,
        svg: exportSVG(),
        editable: exportEditableSVG(),
        scene: saveText(),
      };
    });
    assert(hex.marks.length === 6, 'UUU gives six perpendicular-foot markers');
    for (const m of hex.marks) {
      close(m.value, Math.PI / 2, 1e-14);
      close(m.dot, 0, 1e-12);
      close(m.radius, 2.5, 1e-12);
      close(m.leg, (2.5 / 30) * 0.7, 1e-9);
      assert(
        m.three === 3 && m.style === 'measurement' && m.labelItems === 1,
        'one measurement-styled square and no foot label'
      );
    }
    assert(
      hex.svg !== hex.editable && hex.editable.includes('hyperfig:scene'),
      'ordinary and editable SVG preserve their separate roles'
    );
    const grab = await page.evaluate(() => {
      const part = state.objects.find(
          (o) => o.groupId && o.type === 'arc' && o.partKey.startsWith('side')
        ),
        z = resolve(part.id).points[Math.floor(resolve(part.id).points.length / 2)],
        q = toScreen(z),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + q.x, y: r.top + q.y };
    });
    await page.click('[data-tool="select"]');
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x + 36, grab.y + 18, { steps: 5 });
    await page.mouse.up();
    await waitForInteraction(page);
    const moved = await page.evaluate(() => {
      const controller = state.objects.find((o) => o.type === 'gtri');
      return state.objects
        .filter((o) => o.type === 'rightAngleMarker')
        .map((o) => ({
          expected: gtriApply(controller.transform, o.geoFoot),
          actual: measureData(o).at,
        }));
    });
    assert(moved.length === 6, 'the group retains all six markers during a drag');
    for (const m of moved) {
      assert(
        H.dist(m.actual, m.expected) < 1e-12,
        'a moved square follows its transformed foot: ' + JSON.stringify(m)
      );
      assert(
        H.dist(m.actual, moved[0].actual) > 1e-5 ||
          Math.abs(m.expected.x) + Math.abs(m.expected.y) > 1e-9,
        'the group actually moved'
      );
    }
    const file = testFile('round126-hexagon.tex');
    fs.writeFileSync(file, hex.tex);
    const latex = spawnSync(
      'pdflatex',
      ['-interaction=nonstopmode', '-halt-on-error', 'round126-hexagon.tex'],
      { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
    );
    if (!(latex.error && latex.error.code === 'ENOENT'))
      assert(latex.status === 0, '4.2 cm hexagon compiles\n' + latex.stdout + '\n' + latex.stderr);
    await page.uncheck('#gtriRightAngleMarks');
    await waitForInteraction(page);
    let toggle = await page.evaluate(() => ({
      count: state.objects.filter((o) => o.type === 'rightAngleMarker').length,
      on: state.objects.find((o) => o.type === 'gtri').rightAngleMarks,
      scene: saveText(),
    }));
    assert(toggle.count === 0 && toggle.on === false, 'the checkbox removes all dedicated markers');
    await page.click('#undoBtn');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        () =>
          state.objects.filter((o) => o.type === 'rightAngleMarker').length === 6 &&
          state.objects.find((o) => o.type === 'gtri').rightAngleMarks !== false
      ),
      'Undo restores all six markers and the group toggle'
    );
    await page.click('#redoBtn');
    await waitForInteraction(page);
    assert(
      await page.evaluate(
        () => state.objects.filter((o) => o.type === 'rightAngleMarker').length === 0
      ),
      'Redo removes them again'
    );
    await page.click('#undoBtn');
    await waitForInteraction(page);
    const hexOpen = page.evaluate((scene) => openSceneText(scene, 'right-hexagon.json'), hex.scene);
    await finishSceneOpen(page, hexOpen);
    assert(
      await page.evaluate(
        () =>
          state.objects.filter((o) => o.type === 'rightAngleMarker').length === 6 &&
          state.objects.find((o) => o.type === 'gtri').rightAngleMarks !== false
      ),
      'scene reload retains the default-on group setting and exact feet'
    );
    await page.click('[data-tool="generalizedTriangle"]');
    for (const [k, mode] of ['I', 'I', 'U'].entries())
      await page.click(`[data-gt-mode-vertex="${k}"][data-gt-mode="${mode}"]`);
    for (const [k, value] of ['1', 'pi/2', '0.5'].entries()) await page.fill('#gtQ' + k, value);
    await page.click('#gtSolve');
    await page.waitForFunction(() => window.__gtriTool?.result?.ok);
    await page.click('#gtPlaceCentre');
    await page.click('#tab-selection');
    await page.uncheck('#gtriRightAngleMarks');
    await waitForInteraction(page);
    await page.evaluate(() => {
      const c = state.objects.filter((o) => o.type === 'gtri').at(-1);
      for (const o of state.objects.filter((o) => o.groupId === c.id && o.type === 'measure')) {
        const d = measureData(o);
        if (d.kind === 'angle' && Math.abs(d.value - Math.PI / 2) <= 1e-9) o.rightAngleMark = 'arc';
      }
    });
    assert(
      await page.evaluate(() => {
        const c = state.objects.filter((o) => o.type === 'gtri').at(-1),
          rightAngles = state.objects.filter(
            (o) =>
              o.groupId === c.id &&
              o.type === 'measure' &&
              measureData(o).kind === 'angle' &&
              Math.abs(measureData(o).value - Math.PI / 2) <= 1e-9
          );
        return (
          rightAngles.length === 1 &&
          state.objects.filter((o) => o.groupId === c.id && o.type === 'rightAngleMarker')
            .length === 0 &&
          rightAngles.every((o) => !annotationItems(o).some((i) => i.kind === 'angleArc')) &&
          rightAngles.every(
            (o) => annotationItems(o).filter((i) => i.kind === 'label').length === 1
          )
        );
      }),
      'the Gtir toggle hides right arcs as well as squares while retaining numeric labels'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function checkRightAngleMarks(scope) {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const svgPage = await browser.newPage();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });

    const uri = 'file://' + path.join(root, 'hyperfig.html');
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
    };
    const crossed = {
      IIU: [0.5, 0.5, 2.42],
      IAU: [0.484069476317821, 0, 2.695460885514089],
      AAU: [0, 0, 1.2],
      IUU: [0.35, 2.4, 1.3],
      AUU: [0, 2.8894272916609123, 0.9785840445634558],
      UUU: [1.6, 0.55, 0.55],
    };
    let fixture = 0;
    async function place(name, values, cr = false) {
      await page.goto(
        uri +
          '?fixture=' +
          scope +
          '-' +
          ++fixture +
          '#gtri=' +
          encodeURIComponent(
            JSON.stringify({
              variant: (cr ? '×' : '') + name,
              pattern: name,
              given: values,
            })
          )
      );
      await page.waitForFunction(
        ({ name, cr, values }) => {
          const c = state.objects.filter((o) => o.type === 'gtri').at(-1);
          return (
            c?.internal === name &&
            !!c.crossed === cr &&
            c.solutionIndex === 0 &&
            c.given
              .slice(0, 3)
              .every(
                (e, i) => e != null && Math.abs(val(e) - H.evalExpr(H.parseExpr(values[i]))) < 1e-12
              )
          );
        },
        { name, cr, values }
      );
      await settleView(page);
      await waitForInteraction(page);
    }
    async function model(name) {
      await page.click(
        '#' +
          {
            disk: 'modelDisk',
            klein: 'modelKlein',
            halfplane: 'modelHalf',
            band: 'modelBand',
          }[name]
      );
      await waitForInteraction(page);
    }
    // Use the polygon and the finite-side targets, not just a plausible right angle.
    const patterns = await page.evaluate(() =>
      GTRI.patterns.map((p) => ({ name: p.name, crossable: p.crossable, types: p.types }))
    );
    async function inspect(expected, label, sizeLimited = false) {
      const result = await page.evaluate(() => {
        function winding(poly, q) {
          let turns = 0;
          for (let k = 0; k < poly.length; k++) {
            const a = poly[k],
              b = poly[(k + 1) % poly.length];
            let d = Math.atan2(b.y - q.y, b.x - q.x) - Math.atan2(a.y - q.y, a.x - q.x);
            while (d > Math.PI) d -= 2 * Math.PI;
            while (d <= -Math.PI) d += 2 * Math.PI;
            turns += d;
          }
          return turns / (2 * Math.PI);
        }
        const c = state.objects.filter((o) => o.type === 'gtri').at(-1),
          area = state.objects.find((o) => o.groupId === c.id && o.partKey === 'area'),
          boundary = [],
          exported = exportItems(),
          marks = [];
        if (area) {
          const vertices = resolve(area.id).points;
          for (const [k, a] of vertices.entries()) {
            const b = vertices[(k + 1) % vertices.length];
            for (const q of H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 64).slice(
              1,
              -1
            ))
              boundary.push(state.view.model === 'disk' ? q : modelPoint(q));
          }
        }
        for (const o of state.objects.filter(
          (o) => o.groupId === c.id && o.type === 'rightAngleMarker'
        )) {
          const d = measureData(o),
            points = rightAngleMarkerPath(d.at, d.tangents, d.arcRadius, d.squareLegLimit),
            at = state.view.model === 'disk' ? d.at : modelPoint(d.at),
            corner = state.view.model === 'disk' ? points[1] : modelPoint(points[1]),
            targets = o.geoLegTargets || gtriFootLegTargets(c, o),
            cos = targets
              ? d.tangents.map((t, i) =>
                  H.dot(
                    H.unit(t),
                    H.unit(
                      H.tangentAt(
                        resolve(o.parents[i]).geo,
                        d.at,
                        gtriApply(c.transform || gtriIdentity(), targets[i])
                      )
                    )
                  )
                )
              : [],
            dExpected = pathD(points, false, state.view.model === 'klein'),
            squareExport = exported.find((item) => item.id === o.id + '-arc0'),
            legacyTangents = gtriAngleTangents(
              o,
              d.at,
              o.parents.map((id) => {
                const g = resolve(id).geo;
                return H.tangentAt(g, d.at, g.endpoints[1]);
              })
            ),
            legacyPoints = rightAngleMarkerPath(d.at, legacyTangents, d.arcRadius),
            legacyCorner =
              state.view.model === 'disk' ? legacyPoints[1] : modelPoint(legacyPoints[1]);
          marks.push({
            key: o.partKey,
            stored: !!o.geoLegTargets,
            cos,
            cornerWinding: winding(boundary, corner),
            diagonalWinding: winding(boundary, {
              x: (at.x + corner.x) / 2,
              y: (at.y + corner.y) / 2,
            }),
            dot: H.dot(H.unit(d.tangents[0]), H.unit(d.tangents[1])),
            finite: points.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)),
            svg:
              [...document.querySelectorAll('#canvas path.annotation')].filter(
                (path) => path.getAttribute('d') === dExpected
              ).length === 1,
            exported:
              squareExport?.rightAngle === true &&
              squareExport.points.length === 3 &&
              squareExport.styleName === 'measurement' &&
              squareExport.points.every(
                (q, i) =>
                  H.abs(H.sub(q, state.view.model === 'disk' ? points[i] : modelPoint(points[i]))) <
                  1e-12
              ),
            leg: d.squareLegLimit,
            nominalLeg: d.arcRadius * 0.7,
            legacyOutside: Math.abs(winding(boundary, legacyCorner)) < 1e-7,
          });
        }
        return { pattern: c.internal, crossed: c.crossed, marks };
      });
      assert(result.marks.length === expected, `${label}: wrong U-foot square count`);
      for (const mark of result.marks) {
        assert(
          mark.stored &&
            mark.finite &&
            mark.exported &&
            mark.svg &&
            mark.cos.length === 2 &&
            mark.cos.every((x) => x > 0.99),
          `${label}/${mark.key}: tangent, stored target or export: ${JSON.stringify(mark)}`
        );
        assert(Math.abs(mark.dot) < 1e-9, `${label}/${mark.key}: not orthogonal`);
        if (!sizeLimited)
          assert(
            Math.abs(mark.cornerWinding) > 1e-7 && Math.abs(mark.diagonalWinding) > 1e-7,
            `${label}/${mark.key}: wrong quadrant or outside lobe: ${JSON.stringify(mark)}`
          );
      }
      return result;
    }
    let modelCases = 0;
    if (scope === 'plain' || scope === 'crossed')
      for (const p of patterns)
        for (const cr of [false, true]) {
          if ((scope === 'crossed') !== cr || (cr && !p.crossable)) continue;
          const values = [...(cr ? crossed : plain)[p.name]];
          await place(
            p.name,
            values.map((value, i) => (p.types[i] === 'A' ? '0' : String(value))),
            cr
          );
          for (const name of ['disk', 'halfplane', 'band', 'klein']) {
            await model(name);
            await inspect(
              2 * p.types.filter((t) => t === 'U').length,
              `${cr ? '×' : ''}${p.name}/${name}`
            );
            modelCases++;
          }
        }
    if (scope === 'plain' || scope === 'crossed')
      assert(
        modelCases === (scope === 'plain' ? 40 : 24),
        'every requested pattern uses all four models'
      );

    // This older crossed IIU is deliberately retained as a size-limit witness. The nominal
    // 0.7r square falls outside one lobe; the two-incident-side clamp keeps the actual square in it.
    const limitedAngles = [0.9484137640859333, 0.5280696046195387, 1.377275444257306];
    if (scope === 'crossed') await place('IIU', limitedAngles.map(String), true);
    if (scope === 'crossed')
      for (const chart of ['disk', 'halfplane', 'band', 'klein']) {
        await model(chart);
        const limited = await inspect(2, `size-limited crossed IIU/${chart}`, true);
        assert(
          limited.marks.every(
            (m) => Math.abs(m.cornerWinding) > 1e-7 && Math.abs(m.diagonalWinding) > 1e-7
          ),
          `size-limited crossed IIU/${chart}: clamped square is not contained by its lobe`
        );
        assert(
          limited.marks.filter((m) => m.legacyOutside).length === 1,
          `size-limited crossed IIU/${chart}: the nominal overflow fixture has changed`
        );
      }
    if (scope === 'plain' || scope === 'crossed') {
      assert(!errors.length, errors.join(' | '));
      return;
    }

    const exact = [
      ['IIU', [0.5, 0.5, 2.42], 2, 2],
      ['UUU', [1.6, 0.55, 0.55], 6, 4],
      ['IUU', [0.35, 2.4, 1.3], 4, 1],
    ];
    if (scope === 'examples')
      for (const [name, values, count, oldBad] of exact) {
        await place(name, values.map(String), true);
        for (const chart of ['disk', 'halfplane', 'band', 'klein']) {
          await model(chart);
          const result = await inspect(count, `counterexample ×${name}/${chart}`);
          if (chart === 'disk')
            assert(
              result.marks.length > 0 &&
                result.marks.filter((m) => m.legacyOutside).length === oldBad,
              `×${name}: the former carrier/centroid rule must reproduce ${oldBad} bad squares`
            );
          if (chart === 'disk' || chart === 'klein') {
            const screenshot = testFile(`round126b-${name}-${chart}.jpg`);
            await page.locator('#canvas').screenshot({
              path: screenshot,
              type: 'jpeg',
              quality: 82,
            });
            assert(
              fs.statSync(screenshot).size < 100000,
              'screenshot respects the review size limit'
            );
            const svg = await page.evaluate(() => exportSVG());
            fs.writeFileSync(testFile(`round126b-${name}-${chart}.svg`), svg);
            await svgPage.setContent(svg);
            assert(
              (await svgPage.locator('parsererror').count()) === 0 &&
                (await svgPage.locator('svg path.annotation').count()) > 0,
              `×${name}/${chart} produces parseable SVG with annotations`
            );
            const tex = await page.evaluate(() => exportTikZ()),
              file = `round126b-${name}-${chart}.tex`;
            fs.writeFileSync(testFile(file), tex);
            const latex = spawnSync(
              'pdflatex',
              ['-interaction=nonstopmode', '-halt-on-error', file],
              { cwd: testDirectory(), encoding: 'utf8', timeout: 120000 }
            );
            if (!(latex.error && latex.error.code === 'ENOENT'))
              assert(
                latex.status === 0,
                `×${name}/${chart} compiles\n${latex.stdout}\n${latex.stderr}`
              );
          }
        }
      }

    const controls = [
      ['IUU', ['1.5', '0.4', '0.4'], 4],
      ['IIU', ['1', '0.9', '0.45'], 2],
      ['UUU', ['0.45', '0.45', '0.45'], 6],
      ['IIU', ['0.7', 'pi/2', '0.5'], 2],
      ['IUU', ['pi/2', '0.5', '0.5'], 4],
    ];
    if (scope === 'examples')
      for (const [name, values, count] of controls) {
        await place(name, values);
        for (const chart of ['disk', 'halfplane', 'band', 'klein']) {
          await model(chart);
          await inspect(count, `plain control ${name} [${values}]/${chart}`);
        }
      }

    if (scope === 'examples') {
      assert(!errors.length, errors.join(' | '));
      return;
    }

    await place('IIU', exact[0][1].map(String), true);
    const persistence = await page.evaluate(() => {
      const c = state.objects.find((o) => o.type === 'gtri'),
        marks = state.objects.filter((o) => o.groupId === c.id && o.type === 'rightAngleMarker'),
        tangents = marks.map((o) => measureData(o).tangents),
        saved = JSON.parse(saveText());
      for (const [i, o] of marks.entries()) {
        delete o.geoLegTargets;
        const restored = gtriFootLegTargets(c, o),
          actual = measureData(o).tangents;
        if (restored.length !== 2 || actual.some((t, j) => H.dist(t, tangents[i][j]) > 1e-12))
          return { fallback: false };
      }
      return {
        fallback: true,
        persisted: saved.objects
          .filter((o) => o.type === 'rightAngleMarker')
          .every((o) => o.geoLegTargets?.length === 2),
      };
    });
    assert(persistence.fallback, 'saved scenes without targets rebuild the finite-side targets');
    assert(persistence.persisted, 'ordinary scene JSON retains both geometric leg targets');
    await page.click('#gtApply');
    await waitForInteraction(page);
    await inspect(2, 'fallback after inspector reconciliation');

    await place('IIU', exact[0][1].map(String), true);
    await page.click('[data-tool="select"]');
    await waitForInteraction(page);
    await settleView(page);
    await inspect(2, 'crossed group before dragging');
    const grab = await page.evaluate(() => {
      const part = state.objects.find(
          (o) => o.groupId && o.type === 'arc' && o.partKey.startsWith('side')
        ),
        points = screenPaths.get(part.id)[0],
        q = toScreen(points[Math.floor(points.length / 2)]),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + q.x, y: r.top + q.y };
    });
    await page.mouse.move(grab.x, grab.y);
    await page.mouse.down();
    await page.mouse.move(grab.x + 4, grab.y + 2, { steps: 5 });
    await page.mouse.up();
    await waitForInteraction(page);
    assert(
      await page.evaluate(() => {
        const c = state.objects.find((o) => o.type === 'gtri');
        return Math.abs(c.transform.b.x) + Math.abs(c.transform.b.y) > 1e-5;
      }),
      'the crossed generalized-triangle group really moved'
    );
    // Translation can make the fixed-size square exceed a lobe even though its transport
    // and finite-side directions remain correct. The unchanged matrix owns the fit assertion.
    await inspect(2, 'crossed group after dragging', true);
    await page.click('#undoBtn');
    await waitForInteraction(page);
    await inspect(2, 'crossed group after undo');
    await page.click('#redoBtn');
    await waitForInteraction(page);
    await inspect(2, 'crossed group after redo', true);
    await place('IIU', exact[0][1].map(String), true);
    await page.click('#tab-selection');
    await page.uncheck('#gtriRightAngleMarks');
    await waitForInteraction(page);
    assert(
      !(await page.locator('#gtriRightAngleMarks').isChecked()) &&
        (await page.evaluate(
          () => state.objects.filter((o) => o.type === 'rightAngleMarker').length
        )) === 0,
      'the inspector hides crossed U-foot squares'
    );
    await page.click('#undoBtn');
    await waitForInteraction(page);
    await inspect(2, 'crossed squares restored after undo');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await svgPage.close();
    await browser.close();
  }
}
