import { root } from '../lib/harness.mjs';
import { useCoronas } from '../lib/harness.mjs';
import { C, H, assert, close, githubTestAnnotation, path, settleView, test, waitForInteraction } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { M, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { checkRightAngleMarks } from './45-126-ordinary-right-angle.test.mjs';
import { clickObject } from './45-122-objects-disclosures-toggle.test.mjs';
import { clickObjectAtIndex, objectPointAtIndex } from './45-120-helper-geodesics-select.test.mjs';
import { placeFigure } from './45-116-reflex-labels-sector.test.mjs';

test("GTRI labels and crossed fills agree on screen and in every export model", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const result = await page.evaluate(async () => {
      let seed = 0x128c0ffee;
      const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296,
        variants = [];
      for (const p of GTRI.patterns)
        for (const crossed of [false, true])
          if (!crossed || p.crossable) variants.push({ p, crossed });
      let inputs = 0,
        placements = 0,
        modelExports = 0,
        pngs = 0;
      const failure = (variant, message) => {
        throw Error(`${variant.crossed ? '×' : ''}${variant.p.name}: ${message}`);
      };
      for (const variant of variants) {
        const { p, crossed } = variant,
          tag = `${crossed ? '×' : ''}${p.name}`,
          examples = [];
        const representative = GTRIDiagram.figure(p.name, crossed),
          crossedBaseline = {
            IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
            IAU: [0.484069476317821, 0, 2.695460885514089],
            AAU: [0, 0, 0.5599247615495088],
            IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
            AUU: [0, 2.8894272916609123, 0.9785840445634558],
            UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
          },
          baseValues = crossed ? crossedBaseline[p.name] : representative.vertices;
        for (let attempt = 0; examples.length < 3 && attempt < 160; attempt++) {
          const values = p.types.map((type, i) => {
            if (type === 'A') return 0;
            const base = baseValues[i];
            return attempt === 0
              ? base
              : Math.max(
                  0.035,
                  Math.min(type === 'I' ? 3.08 : 3.1, base * (0.78 + 0.48 * random()))
                );
          });
          const solved = GTRI.solve(p, crossed, values);
          if (
            solved.ok &&
            solved.solutions.length &&
            (p.name === 'AAA' ||
              !examples.some((e) => e.every((v, i) => Math.abs(v - values[i]) < 1e-8)))
          )
            examples.push(values);
        }
        if (examples.length !== 3) failure(variant, `only ${examples.length} valid inputs`);
        for (const [sample, given] of examples.entries()) {
          state.objects = [];
          state.nextId = 1;
          renderCache.clear();
          const placed = gtriPlace(
            {
              variant: tag,
              base: p.name,
              crossed,
              ideal: p.types.flatMap((t, i) => (t === 'A' ? [i] : [])),
              internal: p.name,
              given: given
                .map((x) => H.Num(x))
                .concat([null, null, null])
                .slice(0, 6),
              solutionIndex: 0,
            },
            H.C()
          );
          if (!placed.ok) failure(variant, placed.error);
          state.view.scale = 217.85;
          const controller = state.objects.find((o) => o.type === 'gtri');
          render();
          inputs++;
          const measures = state.objects.filter(
              (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName
            ),
            finiteMeasures = measures.filter((o) => measureData(o).kind !== 'unsupported');
          // This older stress matrix checks shared centres and every export/fill model.
          // Round 139 owns the automatic long-label packing matrix; use short names here.
          for (const m of measures) {
            m.label = m.gtriName;
            m.annotateName = false;
          }
          render();
          for (const m of measures) {
            const d = measureData(m);
            if (d.kind === 'length') {
              if (!(d.value >= 0)) failure(variant, `negative ${m.partKey} measurement`);
              const measured = d.segment
                ? H.dist(...d.segment)
                : d.path
                  ? H.dist(d.path[0], d.path.at(-1))
                  : d.value;
              if (Number.isFinite(d.value) && Math.abs(d.value - measured) > 1e-9)
                failure(variant, `${m.partKey} differs from measured geometry`);
            }
          }
          if (!finiteMeasures.length) {
            if (document.querySelectorAll('.tex-measure').length)
              failure(variant, 'infinite/hidden values produced labels');
            continue;
          }
          for (const tex of [false, true]) {
            const layout = gtriLabelLayout(finiteMeasures[0], measureData(finiteMeasures[0]), tex),
              screenLayout = gtriLabelLayout(
                finiteMeasures[0],
                measureData(finiteMeasures[0]),
                false
              );
            if (!layout || !layout.placed.length) failure(variant, 'empty layout');
            for (const a of layout.placed) {
              if (!Number.isFinite(a.p.x) || !Number.isFinite(a.p.y) || a.value < 0)
                failure(
                  variant,
                  `sample ${sample} ${JSON.stringify(given)} unsafe ${a.label.key} at export=${tex}: ${a.value}`
                );
              if (tex && !!a.pinned !== !!layout.diagnostics.pinned?.includes(a.label.key))
                failure(variant, `${a.label.key}: inconsistent pinned diagnostic`);
              if (tex && !a.pinned && !layout.diagnostics.unpinned?.includes(a.label.key))
                failure(variant, `${a.label.key}: absent unpinned diagnostic`);
              if (
                a.pinned &&
                Math.hypot(
                  a.p.x - screenLayout.positions[a.label.key].x,
                  a.p.y - screenLayout.positions[a.label.key].y
                ) > 1e-12
              )
                failure(variant, `${a.label.key}: pinned export centre differs from canvas`);
              {
                for (const b of layout.placed)
                  if (a.label.key < b.label.key && GTRIDiagram.boxesOverlap(a.box, b.box))
                    failure(
                      variant,
                      `${a.label.key}/${b.label.key} overlap at export=${tex}: ${a.value}/${b.value}`
                    );
                for (const q of layout.vertices)
                  if (
                    q.x >= a.box.x0 - 1e-9 &&
                    q.x <= a.box.x1 + 1e-9 &&
                    q.y >= a.box.y0 - 1e-9 &&
                    q.y <= a.box.y1 + 1e-9
                  )
                    failure(variant, `${a.label.key} contains a vertex/crossing at export=${tex}`);
              }
              if (!tex && a.label.kind === 'angle' && a.stage < 4) {
                const d = a.label,
                  at = d.at,
                  dir = Math.atan2(a.p.y - at.y, a.p.x - at.x),
                  a0 = Math.atan2(d.tangents[0].y, d.tangents[0].x),
                  a1 = Math.atan2(d.tangents[1].y, d.tangents[1].x),
                  delta = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)),
                  theta = Math.abs(delta),
                  required = d.width / (2 * Math.max(1e-8, Math.sin(theta / 2))),
                  r = d.arcRadius,
                  sharp = Math.max(r + d.height, required) > 1.5 * (r + d.height),
                  mid = a0 + delta / 2 + (sharp ? Math.PI : 0),
                  difference = Math.abs(Math.atan2(Math.sin(dir - mid), Math.cos(dir - mid)));
                if ((!sharp && difference > theta / 2 + 0.08) || (sharp && difference > 0.15))
                  failure(variant, `${d.key} is outside its required angle sector`);
              }
              placements++;
            }
          }
          // The visible KaTeX overlay is centred at the same model point, not at its west/bottom edge.
          for (const m of finiteMeasures.filter((o) => o.show)) {
            const d = measureData(m),
              p = measurementLabelPoint(m, d, 'disk', false),
              expected = toScreen(p),
              overlay = document.querySelector(`.tex-measure[data-measure-label="${m.id}"]`);
            if (!overlay) failure(variant, `${m.partKey} has no on-screen overlay`);
            const box = overlay.getBoundingClientRect(),
              canvas = document.getElementById('canvas').getBoundingClientRect();
            if (
              Math.hypot(
                box.left + box.width / 2 - canvas.left - expected.x,
                box.top + box.height / 2 - canvas.top - expected.y
              ) > 1.75
            )
              failure(variant, `${m.partKey} overlay is not centre anchored`);
            const estimate = gtriLabelLayout(m, d, false).boxes[m.partKey],
              actualWidth = box.width / state.view.scale,
              actualHeight = box.height / state.view.scale;
            if (
              !estimate ||
              actualWidth - (estimate.x1 - estimate.x0) > 1e-9 ||
              actualHeight - (estimate.y1 - estimate.y0) > 1e-9
            )
              failure(
                variant,
                `${m.partKey} layout box does not enclose visible paint: ${JSON.stringify({ estimate, actualWidth, actualHeight })}`
              );
          }
          if (sample === 0) {
            for (const model of ['disk', 'halfplane', 'band', 'klein']) {
              setModel(model);
              render();
              for (const m of finiteMeasures.filter((o) => o.show))
                for (const tex of [false, true]) {
                  const item = annotationItems(m, model, tex).find((x) => x.kind === 'label');
                  if (
                    !item ||
                    item.anchor !== 'center' ||
                    !Number.isFinite(item.point.x) ||
                    !Number.isFinite(item.point.y)
                  )
                    failure(variant, `${model}/${tex} label anchor`);
                }
              const svg = exportSvgSkeleton();
              if (svg.querySelectorAll('[data-gtri-region-fill]').length !== (crossed ? 1 : 0))
                failure(variant, `${model} SVG crossed region count`);
              const tikz = exportTikZ();
              if (
                (tikz.match(/% GTRI crossed region \(single fill\)/g) || []).length !==
                (crossed ? 1 : 0)
              )
                failure(variant, `${model} TikZ crossed region count`);
              const contentBox = tikzExportContentBox(model, false),
                M = (z) =>
                  model === 'klein'
                    ? H.klein(z)
                    : model === 'halfplane'
                      ? H.uhp(z)
                      : model === 'band'
                        ? H.band(z)
                        : z;
              for (const m of finiteMeasures.filter((o) => o.show)) {
                const layout = gtriLabelLayout(m, measureData(m), true),
                  entry = layout.placed.find((candidate) => candidate.label.key === m.partKey),
                  b = layout.boxes[m.partKey];
                if (!b) continue;
                for (const q of [
                  { x: b.x0, y: b.y0 },
                  { x: b.x1, y: b.y0 },
                  { x: b.x1, y: b.y1 },
                  { x: b.x0, y: b.y1 },
                ]) {
                  const p = entry?.orbital && model === 'klein' ? q : M(q);
                  if (
                    p.x < contentBox.x0 - 1e-9 ||
                    p.x > contentBox.x1 + 1e-9 ||
                    p.y < contentBox.y0 - 1e-9 ||
                    p.y > contentBox.y1 + 1e-9
                  )
                    failure(variant, `${model}/${m.partKey} label extent is clipped by TikZ crop: ${JSON.stringify({ p, q, contentBox, box: b, orbital: entry?.orbital, wrapped: entry?.wrapped })}`);
                }
              }
              modelExports++;
            }
            setModel('disk');
            state.view.scale = 217.85;
            render();
            if (crossed) {
              window.confirm = () => true;
              const png = await exportPNG(1, 'white');
              if (!(png.width > 0 && png.height > 0 && png.blob.size > 100))
                failure(variant, 'PNG did not rasterize');
              pngs++;
            }
          }
          // Hidden values are omitted from the search, and a dragged centre offset survives a full solve/reconcile.
          const visible = finiteMeasures.filter((o) => o.show),
            hidden = visible.at(-1);
          hidden.show = false;
          render();
          const withoutHidden = gtriLabelLayout(
            finiteMeasures[0],
            measureData(finiteMeasures[0]),
            false
          );
          if (withoutHidden.placed.some((x) => x.label.key === hidden.partKey))
            failure(variant, 'hidden label still reserves a competing spot');
          hidden.show = true;
          const dragged = visible[0],
            before = { x: 0.023, y: -0.031 };
          dragged.labelOffset = { ...before };
          delete dragged.labelPosition;
          gtriReconcile(controller);
          render();
          const restored = state.objects.find((o) => o.id === dragged.id);
          if (
            !restored ||
            restored.labelOffset?.x !== before.x ||
            restored.labelOffset?.y !== before.y
          )
            failure(variant, 'drag offset lost on re-solve');
          const item = annotationItems(restored, 'disk', true).find((x) => x.kind === 'label');
          if (item.anchor !== 'center' || item.paperFixedLabel)
            failure(variant, 'dragged centre offset changed export frame');
        }
      }
      return { variants: variants.length, inputs, placements, modelExports, pngs };
    });
    assert(result.variants === 16, JSON.stringify(result));
    assert(
      result.inputs === 48 && result.modelExports === 64 && result.pngs === 6,
      JSON.stringify(result)
    );
    assert(!errors.length, errors.join(' | '));
    console.log('  Round 128 matrix:', JSON.stringify(result));
  } finally {
    await browser.close();
  }
}, 600000);

test("real label dragging survives solve and keeps centre-anchored exports", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const target = new URL('./hyperfig.html', import.meta.url);
    target.hash =
      '#gtri=' +
      encodeURIComponent(
        JSON.stringify({
          variant: '×IIU',
          pattern: 'IIU',
          given: ['0.5', '0.5', '2.42'],
          crossed: true,
        })
      );
    await page.goto(target.href.replace(/^.*hyperfig\.html/, 'file://' + path.join(root, 'hyperfig.html')));
    await page.waitForFunction(
      () => document.querySelectorAll('#labelLayer .tex-measure').length === 6
    );
    await page.locator('[data-tool="select"]').click();
    await waitForInteraction(page);
    await page.evaluate(() => document.fonts.ready);
    await waitForInteraction(page);
    const setup = await page.evaluate(() => {
      const controller = state.objects.find((o) => o.type === 'gtri'),
        measurement = state.objects.find((o) => o.gtriName === 'α');
      return {
        id: measurement.id,
        controller: controller.id,
        revision: controller.gtriRevision || 0,
      };
    });
    const selector = `#labelLayer .tex-measure[data-measure-label="${setup.id}"]`;
    await page.waitForFunction((selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box && box.width > 0 && box.height > 0;
    }, selector);
    const box = await page.locator(selector).boundingBox();
    assert(box, 'draggable generalized-triangle angle label');
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 170, from.y - 95, { steps: 15 });
    await page.mouse.up();
    await page.waitForFunction(
      (id) => state.objects.find((o) => o.id === id)?.labelOffset,
      setup.id
    );
    const read = (id) =>
      page.evaluate((id) => {
        const measurement = state.objects.find((o) => o.id === id),
          item = annotationItems(measurement, 'disk', true).find((it) => it.kind === 'label');
        return {
          offset: { ...measurement.labelOffset },
          point: { ...item.point },
          anchor: item.anchor,
          negative: state.objects
            .filter((o) => o.gtriName)
            .some((o) => Number.isFinite(measureData(o).value) && measureData(o).value < 0),
          panel: document.getElementById('measureList').textContent,
        };
      }, id);
    const before = await read(setup.id);
    assert(before.offset.x !== undefined && before.offset.y !== undefined);
    assert(before.anchor === 'center', 'the dragged label is centre anchored');
    await page.locator('#gtApply').click();
    await page.waitForFunction(
      ({ id, revision }) => (state.objects.find((o) => o.id === id)?.gtriRevision || 0) > revision,
      { id: setup.controller, revision: setup.revision }
    );
    await waitForInteraction(page);
    const after = await read(setup.id);
    assert(
      JSON.stringify(after.offset) === JSON.stringify(before.offset),
      'the centre offset survives re-solving'
    );
    assert(
      Math.hypot(after.point.x - before.point.x, after.point.y - before.point.y) < 1e-10,
      'the model-coordinate centre survives re-solving'
    );
    assert(after.anchor === 'center', 'the re-solved label stays centre anchored');
    assert(!after.negative, 'crossed side values stay positive after re-solving');
    assert(!/[abc](?:\\?\s*)=\s*[-−]/.test(after.panel), 'Objects panel contains a signed side');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("TikZ centres match canvas and crossed fills match plain pixels", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const cases = [
      ['III', [0.5, 0.6, 0.7], false, null],
      ['IIU', [1.2, 1.2, 0.6], false, null],
      ['IUU', [1.3, 0.7, 0.8], false, null],
      ['UUU', [0.9, 0.9, 0.9], false, null],
      ['III', [0.5, 0.6, Math.PI / 2], false, 2],
      ['IIU', [1.2, Math.PI / 2, 0.6], false, 1],
      ['IUU', [1.3, Math.PI / 2, 0.8], false, 1],
      ['IIU', [0.5, 0.5, 2.42], true, null],
      ['IUU', [0.35, 2.4, 1.3], true, null],
      ['UUU', [1.6, 0.55, 0.55], true, null],
    ];
    const report = await page.evaluate(async (cases) => {
      const results = [],
        output = {
          output: 'standalone',
          macros: 'inline',
          boundary: true,
        };
      const centres = () => {
        const tex = makeTikZSources(output).tex,
          parsed = [
            ...tex.matchAll(
              /\\hypLabelA\[measurementLabel(?:,[^\]]*)?\]\s*\{([^{}]+)\}\s*\{([^{}]+)\}\s*\{center\}/g
            ),
          ];
        const c = state.objects.find((o) => o.type === 'gtri'),
          measures = state.objects.filter((o) => o.groupId === c.id && o.gtriName && o.show);
        if (parsed.length !== measures.length)
          throw Error(`expected ${measures.length} GTRI labels, got ${parsed.length}`);
        const cname = c.internal;
        measures.forEach((m, i) => {
          const canvas = measurementLabelPoint(m, measureData(m), state.view.model, false),
            x = Number(parsed[i][1]),
            y = Number(parsed[i][2]);
          const data = measureData(m),
            paper = gtriLabelLayout(m, data, true),
            entry = paper.placed.find((item) => item.label.key === m.partKey);
          if (!entry) throw Error(`${cname}/${m.partKey}: missing paper placement`);
          if (entry.pinned && Math.hypot(x - canvas.x, y - canvas.y) > 1e-6)
            throw Error(
              `${cname}/${m.partKey}: pinned canvas ${JSON.stringify(canvas)} != export ${JSON.stringify({ x, y })}`
            );
          if (
            !!entry.pinned !== !!paper.diagnostics.pinned?.includes(m.partKey) ||
            (!entry.pinned && !paper.diagnostics.unpinned?.includes(m.partKey))
          )
            throw Error(`${cname}/${m.partKey}: inconsistent paper diagnostics`);
          if (entry.value < 0 || !Number.isFinite(entry.value))
            throw Error(`${cname}/${m.partKey}: unsafe paper placement`);
          const paperBox =
            state.view.model === 'klein' ? entry.box.modelBoxes?.[0]?.box || entry.box : entry.box;
          if (
            !entry.orbital &&
            Number.isFinite(data.value) &&
            [
              [paperBox.x0, paperBox.y0],
              [paperBox.x0, paperBox.y1],
              [paperBox.x1, paperBox.y0],
              [paperBox.x1, paperBox.y1],
            ].some(([qx, qy]) => Math.hypot(qx, qy) > 1 + 1e-8)
          )
            throw Error(`${cname}/${m.partKey}: paper box outside disk`);
          const paperPaths =
              state.view.model === 'klein'
                ? paper.chartBoundary.find((chart) => chart.key === 'klein').paths
                : paper.boundary,
            paperGap = (0.6 * 96) / 25.4 / ((3 * 96) / 2.54);
          if (!entry.exception)
            for (const path of paperPaths)
              for (let j = 1; j < path.length; j++) {
                const distance = GTRIDiagram.boxSegmentDistance(paperBox, path[j - 1], path[j]);
                if (entry.stage < 4 && distance < paperGap - 1e-12)
                  throw Error(
                    `${cname}/${m.partKey}: paper path collision ${JSON.stringify({ distance, paperGap, model: state.view.model, stage: entry.stage, pinned: entry.pinned, p: entry.p, box: paperBox, value: entry.value, a: path[j - 1], b: path[j] })}`
                  );
              }
          for (const other of paper.placed)
            if (entry.label.key < other.label.key) {
              const otherBox =
                state.view.model === 'klein'
                  ? other.box.modelBoxes?.[0]?.box || other.box
                  : other.box;
              if (GTRIDiagram.boxesOverlap(paperBox, otherBox))
                throw Error(`${cname}/${m.partKey}: paper overlap with ${other.label.key}`);
            }
          if (
            (state.view.model === 'disk' || state.view.model === 'klein') &&
            !entry.orbital &&
            Math.hypot(x, y) >= 1 + 1e-9 &&
            !gtriLabelLayout(m, measureData(m), false).placed.find(
              (entry) => entry.label.key === m.partKey
            )?.label.sharp
          )
            throw Error(`${cname}/${m.partKey}: label centre outside boundary`);
        });
        return measures.map((m, i) => ({
          key: m.partKey,
          canvas: measurementLabelPoint(m, measureData(m), state.view.model, false),
          exported: { x: Number(parsed[i][1]), y: Number(parsed[i][2]) },
          pinned: !!gtriLabelLayout(m, measureData(m), true).placed.find(
            (entry) => entry.label.key === m.partKey
          )?.pinned,
        }));
      };
      for (const [pattern, given, crossed, right] of cases) {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        const variant = (crossed ? '×' : '') + pattern;
        location.hash =
          '#gtri=' +
          encodeURIComponent(
            JSON.stringify({
              variant,
              pattern,
              given: given.map(String),
              crossed,
            })
          );
        if (!gtriOpenHash()) throw Error(`${variant}: hash did not open`);
        state.styles.styles.measurement.arcRadius = 2.5;
        const c = state.objects.find((o) => o.type === 'gtri');
        if (right !== null) {
          const index = c.solutions.findIndex(
            (s) => Math.abs(s.quantities[right] - Math.PI / 2) < 1e-12
          );
          if (index < 0) throw Error(`${variant}: no right-angle solution`);
          c.solutionIndex = index;
          gtriReconcile(c);
        }
        for (const m of state.objects.filter((o) => o.groupId === c.id && o.gtriName)) {
          m.label = { α: '\\alpha', β: '\\beta', γ: '\\gamma' }[m.gtriName] || m.gtriName;
          m.annotateName = false;
        }
        for (const model of ['disk', 'halfplane', 'band', 'klein']) {
          setModel(model);
          state.view.scale = 217.85;
          render();
          for (const [size, width] of [
            ['natural', null],
            ['width', '3cm'],
            ['width', '4.2cm'],
            ['width', '8cm'],
          ]) {
            Object.assign(output, { size, width });
            results.push({ variant, model, size, width, labels: centres() });
          }
        }
      }
      const fills = [];
      for (const crossed of [false, true]) {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        setModel('disk');
        const pattern = 'IIU',
          given = crossed ? [0.5, 0.5, 2.42] : [1.2, 1.2, 0.6],
          placed = gtriPlace(
            {
              variant: (crossed ? '×' : '') + pattern,
              base: pattern,
              crossed,
              ideal: [],
              internal: pattern,
              given: given.map(H.Num).concat([null, null, null]),
              solutionIndex: 0,
            },
            H.C()
          );
        if (!placed.ok) throw Error(placed.error);
        render();
        const c = state.objects.find((o) => o.type === 'gtri'),
          area = state.objects.find((o) => o.groupId === c.id && o.partKey === 'area');
        const svg = exportSvgSkeleton(), // SVG uses the same fill paint as the PNG renderer.
          region = svg.querySelector('[data-gtri-region-fill]'),
          poly = svg.querySelector('.poly-fill'),
          style = [poly?.getAttribute('fill'), Number(poly?.getAttribute('fill-opacity'))];
        if (crossed && !region) throw Error('crossed SVG region missing');
        const tex = makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '4.2cm',
            boundary: true,
          }).tex,
          texFill = /\\fill\[([^,\]]+),fill opacity=([\d.]+)\]/.exec(tex);
        for (const o of state.objects) o.visible = o === area;
        render();
        const png = await exportPNG(1, 'white'),
          bitmap = await createImageBitmap(png.blob),
          raster = document.createElement('canvas');
        raster.width = png.width;
        raster.height = png.height;
        const ctx = raster.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        const data = ctx.getImageData(0, 0, raster.width, raster.height).data,
          hist = new Map();
        for (let i = 0; i < data.length; i += 4) {
          const pixel = [data[i], data[i + 1], data[i + 2], data[i + 3]],
            key = pixel.join(',');
          if (key === '255,255,255,255' || key === '0,0,0,0') continue;
          hist.set(key, (hist.get(key) || 0) + 1);
        }
        const dominant = [...hist.entries()].sort((a, b) => b[1] - a[1])[0];
        if (!dominant) throw Error('no non-background fill pixels');
        fills.push({ crossed, style, texFill: texFill?.slice(1), pixel: dominant[0] });
      }
      return { results, fills };
    }, cases);
    assert(report.results.length === 160, JSON.stringify(report.results.length));
    assert(report.fills.length === 2, JSON.stringify(report.fills));
    const [plain, crossed] = report.fills;
    assert(
      JSON.stringify(plain.style) === JSON.stringify(crossed.style),
      'plain/crossed SVG fill paint mismatch: ' + JSON.stringify(report.fills)
    );
    assert(
      JSON.stringify(plain.texFill) === JSON.stringify(crossed.texFill),
      'plain/crossed TikZ fill paint mismatch: ' + JSON.stringify(report.fills)
    );
    assert(
      plain.pixel === crossed.pixel,
      'plain/crossed PNG fill pixel mismatch: ' + JSON.stringify(report.fills)
    );
    console.log('  Round 128b fill evidence:', JSON.stringify(report.fills));
    const pinned = report.results.reduce(
        (sum, result) => sum + result.labels.filter((label) => label.pinned).length,
        0
      ),
      unpinned = report.results.reduce((sum, result) => sum + result.labels.length, 0) - pinned;
    assert(pinned + unpinned === 960, 'all four model and width-mode label centres are checked');
    console.log('  Round 140 TikZ centre placements:', JSON.stringify({ pinned, unpinned }));
    githubTestAnnotation(
      'notice',
      'Round 140 TikZ centre placements',
      JSON.stringify({ pinned, unpinned })
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 600000);

for (const [scope, name] of [
  ['plain', 'plain representatives in four models'],
  ['crossed', 'crossed representatives in four models and the fixed-size limit'],
  ['examples', 'counterexample exports and plain controls'],
  ['interaction', 'target persistence, fallback, dragging, undo and visibility'],
])
  test(
    `Right-angle mark export and controls (${name})`,
    () => checkRightAngleMarks(scope),
    name.startsWith('counterexample') ? 1200000 : 600000
  );

test("real pointer drags move tiling parents and whole stick figures only", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await settleView(page);
    await page.click('[data-tool="tiling"]');
    await page.click('#tilingTrianglesMode');
    await useCoronas(page, true);
    await page.fill('#triLayers', '1');
    await clickObject(page, H.C());
    const setup = await page.evaluate(() => {
      const tiling = state.objects.find((o) => o.type === 'triangleTiling');
      return {
        id: tiling.id,
        centre: tiling.parents[0],
        direction: tiling.parents[1],
        before: resolve(tiling.id).tiling.triangles[0].points,
      };
    });
    assert(
      await page.evaluate((id) => tool === 'select' && selected.has(id), setup.id),
      'a completed tiling is selected by Select'
    );
    const centrePoint = await objectPointAtIndex(page, setup.centre);
    const oldCentre = await page.evaluate((id) => resolve(id).point, setup.centre);
    await page.mouse.move(centrePoint.x, centrePoint.y);
    await page.mouse.down();
    await page.mouse.move(centrePoint.x + 70, centrePoint.y + 24, { steps: 10 });
    await page.mouse.up();
    await waitForInteraction(page);
    const moved = await page.evaluate(
      (id) => ({
        centre: resolve(objectById(id).parents[0]).point,
        points: resolve(id).tiling.triangles[0].points,
      }),
      setup.id
    );
    assert(H.dist(oldCentre, moved.centre) > 0.15, 'actual pointer moves the defining centre');
    assert(
      JSON.stringify(setup.before) !== JSON.stringify(moved.points),
      'tiling follows its parent'
    );
    assert(
      H.dist(moved.centre, moved.points[2]) < 1e-9,
      'the seed vertex follows that exact centre'
    );
    await page.keyboard.press('Control+z');
    close((await page.evaluate((id) => resolve(id).point, setup.centre)).x, oldCentre.x, 1e-10);

    await page.click('[data-tool="point"]');
    await clickObject(page, H.C(0.4, 0.13));
    const free = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'point' && !o.parents.length).at(-1).id
    );
    await page.click('[data-tool="select"]');
    const freeAt = await objectPointAtIndex(page, free),
      freeBefore = await page.evaluate((id) => resolve(id).point, free);
    await page.mouse.move(freeAt.x, freeAt.y);
    await page.mouse.down();
    await page.mouse.move(freeAt.x + 35, freeAt.y + 18, { steps: 6 });
    await page.mouse.up();
    await waitForInteraction(page);
    assert(
      H.dist(freeBefore, await page.evaluate((id) => resolve(id).point, free)) > 0.05,
      'other objects still drag with a tiling present'
    );
    const panBefore = await page.evaluate(() => ({ ...state.view })),
      box = await page.locator('#canvas').boundingBox();
    await page.mouse.move(box.x + 55, box.y + 55);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(box.x + 105, box.y + 90, { steps: 6 });
    await page.mouse.up({ button: 'middle' });
    await waitForInteraction(page);
    assert(
      JSON.stringify(panBefore) !== JSON.stringify(await page.evaluate(() => ({ ...state.view }))),
      'view dragging still works'
    );

    await page.evaluate(() => startNewAutosave());
    await settleView(page);
    await placeFigure(page, 'stick');
    const stick = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        group: group.id,
        member: group.parents.find((id) => objectById(id).type === 'segment'),
        centre: resolve(group.figureCentre).point,
        visible: group.parents.filter(
          (id) => objectById(id).type === 'point' && objectById(id).visible
        ).length,
        handles: document.querySelectorAll('[data-edit-handle],[data-helper-handle]').length,
      };
    });
    assert(stick.visible === 0 && stick.handles === 0, 'no normal-selection joints appear');
    await clickObjectAtIndex(page, stick.member, 20);
    assert(
      await page.evaluate((id) => selectionTopUnits([...selected]).join() === id, stick.group),
      'part click selects the whole group'
    );
    const at = await objectPointAtIndex(page, stick.member, 20);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 42, at.y + 21, { steps: 8 });
    await page.mouse.up();
    await waitForInteraction(page);
    const movedStick = await page.evaluate(
      (id) => resolve(objectById(id).figureCentre).point,
      stick.group
    );
    assert(H.dist(stick.centre, movedStick) > 0.1, 'part drag moves the complete figure');
    await clickObjectAtIndex(page, stick.member, 20);
    await page.keyboard.press('Delete');
    assert(
      await page.evaluate(() => !state.objects.some((o) => o.figureKind === 'stick')),
      'Delete removes the whole figure'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
