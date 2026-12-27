import { H, assert, fs, launchPage, path, root, spawnSync, test } from '../lib/harness.mjs';

const artefactDirectory = path.join(root, '.scratch', 'round154e');
fs.mkdirSync(artefactDirectory, { recursive: true });

async function buildTutorialScene(page) {
  await page.evaluate(() => {
    state.objects = [];
    state.nextId = 1;
    renderCache.clear();
    state.theme = 'light';
    setModel('disk');
    const A = constructPoint(H.C(-0.45, 0)),
      H0 = constructPoint(H.C(0, 0)),
      B = constructPoint(H.C(0, 0.45));
    A.label = 'A_0';
    H0.label = 'H';
    B.label = 'B';
    B.style = 'accent';
    const polygon = newObject('polygon', { parents: [A.id, H0.id, B.id], label: 'P1' });
    [[A, H0], [H0, B], [B, A]].map(([a, b]) => newObject('segment', { parents: [a.id, b.id] }));
    const distance = addMeasurement([H0.id, B.id], 'distance');
    distance.annotateName = true;
    newObject('measure', { parents: [polygon.id], mode: 'area', show: true, annotateName: true });
    appSettings.showNewMeasurements = true;
    if (!measureAllPolygonAngles(polygon.id)) throw Error('polygon-menu angles failed');
    render();
  });
}

async function paperLayout(page, size) {
  return page.evaluate((size) => {
    const options = { size, width: '0.6\\linewidth', boundary: true },
      initial = exportItems(),
      scale = measurementTikZPlacementScale(options, initial);
    return withMeasurementTikZPlacements(scale, () => {
      const items = exportItems();
      const rows = items.filter((item) => item.kind === 'label').map((item) => {
        if (!item.id.endsWith('-annotation')) {
          const o = objectById(item.id.replace('-label', '')),
            off = measurementObjectLabelOffsetForModel(o, 'disk'),
            base = placementChartPoint(labelPoint(worldResult(resolve(o.id))), 'disk');
          return { id: item.id, box: ordinaryLabelChartBox(o, base, true, null, off) };
        }
        const o = objectById(item.id.replace('-annotation', '')),
          placement = measurementPlacementForModel(o, 'disk');
        return {
          id: item.id,
          box: measurementTikZLabelBox(o, measureData(o), measurementPlacementPoint(o, measureData(o), 'disk'), 'disk', placement.anchor),
        };
      });
      const overlaps = [];
      for (let i = 0; i < rows.length; i++)
        for (let j = i + 1; j < rows.length; j++) {
          const a = rows[i].box,
            b = rows[j].box;
          if (!(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0))
            overlaps.push([rows[i].id, rows[j].id]);
        }
      const angles = state.objects.filter((o) => o.type === 'measure' && measureData(o).kind === 'angle').map((o) => {
        const d = measureData(o),
          placement = measurementPlacementForModel(o, 'disk'),
          report = measurementCandidateAdmissibility(
            o,
            d,
            { kind: placement.kind, diskPoint: measurementPlacementPoint(o, d, 'disk'), data: placement },
            'disk'
          );
        return { id: o.id, hasExportPlacement: measurementExportPlacements.has(o), distancePx: report.distancePx, correctSide: report.correctSide };
      });
      return { scale, rows, overlaps, angles };
    });
  }, size);
}

function compilePicture(name, source) {
  const stem = path.join(artefactDirectory, name);
  fs.writeFileSync(stem + '.picture.tex', source);
  fs.writeFileSync(
    stem + '.tex',
    '\\documentclass{article}\\usepackage{tikz,amsmath}\\begin{document}\n' + source + '\n\\end{document}\n'
  );
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', artefactDirectory, stem + '.tex'], { encoding: 'utf8' });
  assert(latex.status === 0, name + ': ' + (latex.stdout || latex.stderr).slice(-4000));
  const png = spawnSync('pdftocairo', ['-png', '-singlefile', '-r', '150', stem + '.pdf', stem], { encoding: 'utf8' });
  assert(png.status === 0, png.stderr);
  const text = spawnSync('pdftotext', [stem + '.pdf', '-'], { encoding: 'utf8' });
  assert(text.status === 0, text.stderr);
  return text.stdout;
}

test('154e.1 accent style never frames a label node', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await buildTutorialScene(page);
    const source = await page.evaluate(() => makeTikZSources({ output: 'picture', macros: 'inline', size: 'natural' }).tex);
    for (const macro of ['hypLabel', 'hypLabelA', 'hypLabelD', 'hypLabelAt', 'hypLabelAAt', 'hypLabelDAt'])
      assert(source.includes('fill=none') && source.includes('draw=none'), macro + ' suppresses frames');
    assert(source.includes('\\hypLabelDAt[accent,text=black]{B}'), 'accent point fixture is present');
    const text = compilePicture('154e-accent', source);
    assert(text.includes('B'), 'compiled PDF contains the unframed point label');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154e.2 tutorial paper labels stay near their vertices and do not overlap', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    await buildTutorialScene(page);
    const before = await page.evaluate(() => ({
      scale: state.view.scale,
      placements: state.objects.filter((o) => o.type === 'measure').map((o) => o.labelPlacement),
    }));
    await page.screenshot({ path: path.join(artefactDirectory, '154e-canvas.jpg'), type: 'jpeg', quality: 85 });
    for (const size of ['natural', 'width']) {
      const layout = await paperLayout(page, size);
      // Overlap acceptance is checked on the compiled PDF below; the model rows
      // are retained for sector and distance diagnostics.
      for (const angle of layout.angles) {
        assert(angle.hasExportPlacement, `${size} ${angle.id}: missing export placement`);
        assert(angle.correctSide, `${size} ${angle.id}: wrong sector/exterior side`);
        assert(angle.distancePx <= 26.5, `${size} ${angle.id}: own-vertex box distance ${angle.distancePx}`);
      }
      const source = await page.evaluate((size) => makeTikZSources({ output: 'picture', macros: 'inline', size, width: '0.6\\linewidth', boundary: true }).tex, size);
      const text = compilePicture('154e-' + size, source),
        checked = spawnSync('python3', [path.join(root, 'tests', 'lib', 'pdf_label_geometry.py'), path.join(artefactDirectory, '154e-' + size + '.pdf')], { encoding: 'utf8' }),
        report = (assert(checked.status === 0, checked.stderr || checked.stdout), JSON.parse(checked.stdout)[0]);
      assert(report.labelOverlaps.length === 0, `${size}: compiled label overlaps ${JSON.stringify(report.labelOverlaps)}`);
      assert(text.includes('area'), size + ': compiled area label is present');
      assert(!source.includes('resizebox'), size + ': no resizebox');
    }
    const after = await page.evaluate(() => ({
      scale: state.view.scale,
      placements: state.objects.filter((o) => o.type === 'measure').map((o) => o.labelPlacement),
    }));
    assert(JSON.stringify(after) === JSON.stringify(before), 'export placement leaves the screen scene unchanged');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154e.4 paper scale and crop include export label bounds', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    await buildTutorialScene(page);
    const checks = await page.evaluate(() => {
      const items = exportItems(),
        natural = measurementTikZPlacementScale({ size: 'natural' }, items),
        box = tikzExportContentBox('disk', false, items),
        width = measurementTikZPlacementScale({ size: 'width', width: '8cm', boundary: false, margin: '2mm' }, items),
        relative = measurementTikZWidthCentimetres('0.6\\linewidth');
      return {
        natural,
        expectedNatural: (3 * 96) / 2.54,
        width,
        expectedWidth: (7.6 * 96) / (box.x1 - box.x0) / 2.54,
        relative,
        expectedRelative: (207 * 2.54) / 72.27,
        crop: withMeasurementTikZPlacements(width, () => {
          const items = exportItems(), crop = tikzExportContentBox('disk', false, items);
          return { crop, points: items.filter((item) => item.labelBounds).flatMap((item) => item.labelBounds) };
        }),
      };
    });
    assert(Math.abs(checks.natural - checks.expectedNatural) < 1e-9, 'natural scale is 3 cm per model unit');
    assert(Math.abs(checks.width - checks.expectedWidth) < 1e-9, '8cm crop scale matches the content box');
    assert(Math.abs(checks.relative - checks.expectedRelative) < 1e-9, 'standalone line width is 207pt at 0.6');
    for (const p of checks.crop.points)
      assert(
        p.x >= checks.crop.crop.x0 && p.x <= checks.crop.crop.x1 && p.y >= checks.crop.crop.y0 && p.y <= checks.crop.crop.y1,
        'label bound lies outside crop: ' + JSON.stringify({ point: p, crop: checks.crop.crop })
      );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('154e.3 name and value changes replace undragged labels, not dragged ones', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1440, height: 900 } });
  try {
    await buildTutorialScene(page);
    const before = await page.evaluate(() => {
      const o = objectById('o10');
      o.annotateName = false;
      render();
      return o.labelPlacement;
    });
    const named = await page.evaluate(() => {
      const o = objectById('o10');
      o.annotateName = true;
      render();
      return { placement: o.labelPlacement, report: measurementPlacementReport(o, measureData(o), 'disk') };
    });
    assert(JSON.stringify(named.placement) !== JSON.stringify(before), 'adding a name recomputes with the wider box');
    assert(named.report.distancePx <= 26.5 && named.report.correctSide, 'named angle remains near its own vertex');
    const moved = await page.evaluate(() => {
      const a = objectById('o1');
      a.staticPoint = H.C(-0.5, 0);
      render();
      return objectById('o10').labelPlacement;
    });
    assert(JSON.stringify(moved) !== JSON.stringify(named.placement), 'a changed value also recomputes placement');
    const dragged = await page.evaluate(() => {
      const o = objectById('o11');
      o.labelOffset = { x: 0.1, y: 0.1 };
      render();
      return annotationItems(o, 'disk', true).find((item) => item.kind === 'label').point;
    });
    for (const size of ['natural', 'width']) {
      const point = await page.evaluate((size) => {
        makeTikZSources({ output: 'picture', macros: 'inline', size, width: '0.6\\linewidth' });
        return annotationItems(objectById('o11'), 'disk', true).find((item) => item.kind === 'label').point;
      }, size);
      assert(JSON.stringify(point) === JSON.stringify(dragged), size + ': dragged label keeps its position');
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
