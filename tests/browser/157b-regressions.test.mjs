import { answerDialog, assert, clickModel, editInspectorLabel, fs, H, launchPage, path, root, settleView, spawnSync, test, testDirectory, waitAutosave, waitForInteraction } from '../lib/harness.mjs';

async function newScene(page) {
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  await waitForInteraction(page);
}

function compileTikzSvg(name, source) {
  const directory = testDirectory(name), tex = directory + '/' + name + '.tex', pdf = tex.replace(/\.tex$/, '.pdf'), svg = tex.replace(/\.tex$/, '.svg');
  fs.writeFileSync(tex, source);
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', tex], { cwd: testDirectory(name), encoding: 'utf8' });
  assert(latex.status === 0, (latex.stdout || latex.stderr).slice(-2500));
  const converted = spawnSync('pdftocairo', ['-svg', pdf, svg], { encoding: 'utf8' });
  assert(converted.status === 0, converted.stderr);
  return fs.readFileSync(svg, 'utf8');
}

function pdfPageSize(name) {
  const pdf = testDirectory(name) + '/' + name + '.pdf', info = spawnSync('pdfinfo', [pdf], { encoding: 'utf8' });
  assert(info.status === 0, info.stderr);
  const match = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info.stdout);
  assert(match, info.stdout);
  return { width: Number(match[1]), height: Number(match[2]) };
}

async function idealGeodesicInHalfPlane(page) {
  await page.click('[data-tool="geodesic"]');
  await clickModel(page, H.C(0, 0));
  await clickModel(page, H.C(1, 0));
  await page.click('[data-model="halfplane"]');
  await settleView(page);
}

async function buildPerpendicularTriangle(page, a, x) {
  await page.click('[data-tool="geodesic"]');
  await clickModel(page, H.C(-0.6, -0.35));
  await clickModel(page, H.C(0.6, -0.35));
  await page.click('[data-tool="point"]');
  await clickModel(page, a);
  await page.click('[data-tool="perpendicular"]');
  await clickModel(page, a);
  await clickModel(page, H.C(0.2, -0.35));
  const setup = await page.evaluate((a) => {
    const g = state.objects.find((o) => o.type === 'geodesic');
    return { foot: H.pointToGeodesic(a, resolve(g.id).geo).foot, carrier: g.id };
  }, a);
  await page.click('[data-tool="polygon"]');
  await clickModel(page, setup.foot);
  await clickModel(page, a);
  const third = await page.evaluate((x) => H.pointToGeodesic(H.C(x, -0.35), resolve(state.objects.find((o) => o.type === 'geodesic').id).geo).foot, x);
  await clickModel(page, third);
  await clickModel(page, setup.foot);
  await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
  return page.evaluate(() => state.objects.find((o) => o.type === 'polygon').id);
}

async function polygonBodyClick(page, id, button = 'left', edge = false) {
  const at = await page.evaluate(({ id, edge }) => {
    const points = resolve(id).points;
    let z = edge ? null : points.reduce((sum, p) => H.add(sum, H.scale(p, 1 / points.length)), H.C());
    if (edge) {
      for (let i = 1; i < 20 && !z; i++)
        for (let j = 1; j < 20 - i && !z; j++) {
          const q = H.add(H.scale(points[0], 1 - (i + j) / 20), H.add(H.scale(points[1], i / 20), H.scale(points[2], j / 20)));
          if (objectAtScreenPoint(toScreen(q)) === id) z = q;
        }
    }
    const point = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  }, { id, edge });
  await page.mouse.click(at.x, at.y, { button });
}

async function automaticPlacementFixture(page) {
  await newScene(page);
  const polygon = await buildPerpendicularTriangle(page, H.C(0, 0.45), 0.72);
  await polygonBodyClick(page, polygon, 'right');
  await page.click('[data-ctx="polygon-all-angles"]');
  await waitForInteraction(page);
  const id = await page.evaluate(() => state.objects.find((o) => o.type === 'measure').id);
  await page.click('[data-tool="select"]');
  await waitForInteraction(page);
  await settleView(page);
  const placement = await page.evaluate((id) => objectById(id).labelPlacement, id);
  assert(placement, 'the fixture has one stored automatic placement');
  return { id, placement };
}

async function dragAutomaticLabel(page, id, expected) {
  const selector = `[data-measure-label="${id}"]`;
  await page.locator(selector).waitFor({ state: 'visible' });
  const box = await page.locator(selector).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 83, box.y + box.height / 2 + 37, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((id) => objectById(id).labelOffset && !objectById(id).labelPlacement, id);
  const saved = await page.evaluate((id) => objectById(id).automaticLabelPlacement, id);
  assert(JSON.stringify(saved) === JSON.stringify(expected), 'drag stores the exact prior automatic placement');
}

async function resetAndCheckAutomaticLabel(page, id, expected, route) {
  await page.locator(`[data-measure-label="${id}"]`).dblclick();
  await waitForInteraction(page);
  const restored = await page.evaluate((id) => objectById(id).labelPlacement, id);
  assert(JSON.stringify(restored) === JSON.stringify(expected), `${route}: Reset restores the complete stored placement`);
}

test('157.9 stored automatic placements survive open, restore, link and Undo+Redo', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const { id, placement } = await automaticPlacementFixture(page);
    await dragAutomaticLabel(page, id, placement);
    const scene = await page.evaluate(() => saveText());
    const chooser = page.waitForEvent('filechooser');
    await page.click('#menuBtn-file');
    await page.click('#openBtn');
    await (await chooser).setFiles({ name: 'round157-9.json', mimeType: 'application/json', buffer: Buffer.from(scene) });
    await answerDialog(page, 'discard');
    await waitForInteraction(page);
    await resetAndCheckAutomaticLabel(page, id, placement, 'Open');

    await dragAutomaticLabel(page, id, placement);
    await page.click('#undoBtn');
    await waitForInteraction(page);
    const undone = await page.evaluate((id) => objectById(id).labelPlacement, id);
    assert(JSON.stringify(undone) === JSON.stringify(placement), 'Undo restores the automatic placement');
    await page.click('#redoBtn');
    await page.waitForFunction((id) => objectById(id).labelOffset && !objectById(id).labelPlacement, id);
    await resetAndCheckAutomaticLabel(page, id, placement, 'Undo+Redo');

    await dragAutomaticLabel(page, id, placement);
    const recovery = await page.evaluate(() => saveText());
    await waitAutosave(page, (r) => r && r.scene === recovery);
    await page.reload();
    await page.waitForSelector('#autosaveBanner', { state: 'visible' });
    await page.click('#restoreAutosave');
    await waitForInteraction(page);
    await resetAndCheckAutomaticLabel(page, id, placement, 'autosave Restore');

    await dragAutomaticLabel(page, id, placement);
    await page.evaluate(() => {
      copyText = async (text) => {
        window.__round157ShareLink = text;
        return true;
      };
    });
    await page.click('#menuBtn-export');
    await page.click('#shareBtn');
    await page.waitForFunction(() => window.__round157ShareLink);
    const link = await page.evaluate(() => window.__round157ShareLink),
      linked = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    try {
      await linked.goto(link);
      await linked.waitForFunction(() => window.HyperFig?.state?.objects.some((o) => o.type === 'measure'));
      await waitForInteraction(linked);
      await resetAndCheckAutomaticLabel(linked, id, placement, 'shared link');
    } finally {
      await linked.close();
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function pngPointSpan(page, scale) {
  return page.evaluate(async (scale) => {
    const { blob } = await exportPNG(scale, 'white'),
      bitmap = await createImageBitmap(blob),
      canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const point = toScreen(resolve(state.objects[0].id).point),
      viewBox = new DOMParser().parseFromString(exportSVG(), 'image/svg+xml').documentElement.getAttribute('viewBox').split(/\s+/).map(Number),
      cx = Math.round((point.x - viewBox[0]) * scale), cy = Math.round((point.y - viewBox[1]) * scale),
      radius = 7 * scale;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, count = 0;
    const pixels = context.getImageData(cx - radius, cy - radius, 2 * radius + 1, 2 * radius + 1).data;
    for (let y = -radius; y <= radius; y++)
      for (let x = -radius; x <= radius; x++) {
        const i = ((y + radius) * (2 * radius + 1) + x + radius) * 4;
        if (pixels[i] > 250 || pixels[i + 1] > 250 || pixels[i + 2] > 250) continue;
        count++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    return { x: (x1 - x0 + 1) / scale, y: (y1 - y0 + 1) / scale, count, cx, cy, radius, width: bitmap.width, height: bitmap.height, viewBox };
  }, scale);
}

test('157.10 SVG and PNG preserve point-label offsets and point sizes', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    for (const shape of ['disk', 'circle', 'square', 'cross']) {
      await page.click('#tab-settings');
      await page.locator('#prefPointSize').fill('5');
      await page.locator('#prefPointSize').press('Tab');
      await page.selectOption('#prefPointShape', shape);
      await newScene(page);
      await page.click('[data-tool="point"]');
      await clickModel(page, H.C(0.2, 0.1));
      await waitForInteraction(page);
      const result = await page.evaluate(() => {
        const o = state.objects[0],
          offset = objectLabelOffset(o),
          point = toScreen(resolve(o.id).point),
          source = exportSVG(),
          doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
          group = doc.querySelector(`g.textbox[data-id="${o.id}-label"]`),
          match = /translate\((-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)\)/.exec(group?.getAttribute('transform') || ''),
          mark = doc.querySelector(`.point[data-id="${o.id}"]`),
          cross = mark?.tagName === 'g';
        return {
          label: match ? { x: Number(match[1]), y: Number(match[2]) } : null,
          expected: { x: point.x + offset.dist * Math.cos(offset.angle), y: point.y + offset.dist * Math.sin(offset.angle) },
          radius: mark?.getAttribute('r'),
          width: mark?.getAttribute('width'),
          cross,
          crossSpan: cross ? Math.abs(Number(mark.querySelector('line').getAttribute('x2')) - Number(mark.querySelector('line').getAttribute('x1'))) : null,
          parserError: !!doc.querySelector('parsererror'),
        };
      });
      assert(!result.parserError && result.label, `${shape}: exported SVG contains the flattened point label`);
      assert(Math.hypot(result.label.x - result.expected.x, result.label.y - result.expected.y) < 0.02, `${shape}: SVG label offset ${JSON.stringify(result)}`);
      if (result.cross) assert(Math.abs(result.crossSpan - 10) < 1e-9, `${shape}: SVG cross diameter ${result.crossSpan}`);
      else if (result.width) assert(Math.abs(Number(result.width) - 10) < 1e-9, `${shape}: SVG square diameter ${result.width}`);
      else assert(Math.abs(Number(result.radius) - 5) < 1e-9, `${shape}: SVG radius ${result.radius}`);
      for (const scale of [1, 2, 4]) {
        const span = await pngPointSpan(page, scale);
        assert(span.x >= 9 && span.x <= 12.5 && span.y >= 9 && span.y <= 12.5, `${shape}: PNG scale ${scale} dot span ${JSON.stringify(span)}`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function replacePointCoordinate(page, axis, value) {
  const input = page.locator('#inspector label').filter({ hasText: `${axis} (disk formula)` }).locator('input');
  await input.click();
  await input.press('Control+a');
  await input.press('Backspace');
  await input.pressSequentially(String(value));
  await input.press('Tab');
  await waitForInteraction(page);
}

async function placeExactUnlabelledPoint(page, z) {
  await page.click('[data-tool="point"]');
  await clickModel(page, H.C());
  await replacePointCoordinate(page, 'x', z.x);
  await replacePointCoordinate(page, 'y', z.y);
  await editInspectorLabel(page, '');
  await waitForInteraction(page);
}

test('157.11 fixed-width half-plane and band TikZ include the real-axis range', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const model of ['halfplane', 'band']) {
      await newScene(page);
      await page.click(`[data-model="${model}"]`);
      await settleView(page);
      const points = model === 'halfplane'
        ? [H.fromUhp(H.C(-8, 2)), H.fromUhp(H.C(12, 1))]
        : [H.fromBand(H.C(-8, 0.5)), H.fromBand(H.C(8, -0.2))];
      for (const z of points) await placeExactUnlabelledPoint(page, z);
      const result = await page.evaluate((model) => ({
        box: tikzExportContentBox(model, true),
        tex: makeTikZSources({ output: 'standalone', macros: 'inline', size: 'width', width: '8cm', boundary: true }).tex,
      }), model);
      const expected = model === 'halfplane' ? [-8, 12] : [-8, 8];
      assert(Math.abs(result.box.x0 - expected[0]) < 1e-8 && Math.abs(result.box.x1 - expected[1]) < 1e-8, `${model}: content range ${JSON.stringify(result.box)}`);
      if (model === 'halfplane')
        assert(/\(-8,0\)\s*-- \(12,0\)/.test(result.tex), 'half-plane real axis spans -8 to 12');
      else
        for (const y of ['-1.5708', '1.5708'])
          assert(result.tex.includes(`(-8,${y})`) && new RegExp(`-- \\(8,${y}\\)`).test(result.tex), `band real-axis line at ${y} spans -8 to 8`);
      compileTikzSvg(`157-11-${model}`, result.tex);
      const size = pdfPageSize(`157-11-${model}`), width = (8 * 72.27) / 2.54;
      assert(size.width >= width - 0.5 && size.width <= width + 3, `${model}: fixed width ${size.width} pt, expected about ${width} pt`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function altPlaneGesture157(page, start, end, rotate = false) {
  const points = await page.evaluate(({ start, end }) => {
    const rect = document.getElementById('canvas').getBoundingClientRect(),
      client = (z) => {
        const p = toScreen(z);
        return { x: rect.left + p.x, y: rect.top + p.y };
      };
    return { start: client(start), end: client(end) };
  }, { start, end });
  await page.keyboard.down('Alt');
  if (rotate) await page.keyboard.down('Shift');
  await page.mouse.move(points.start.x, points.start.y);
  await page.mouse.down();
  await page.mouse.move(points.end.x, points.end.y, { steps: 7 });
  await page.mouse.up();
  if (rotate) await page.keyboard.up('Shift');
  await page.keyboard.up('Alt');
  await waitForInteraction(page);
}

test('157.13 outside-disk Alt+drag uses capped pointer displacement and preserves rotation', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  const origin = () => page.evaluate(() => toScreen(H.C()));
  try {
    for (const model of ['disk', 'klein']) {
      await newScene(page);
      await page.click(`[data-model="${model}"]`);
      const before = await origin();
      assert(await page.evaluate(() => {
        const rect = document.getElementById('canvas').getBoundingClientRect();
        return H.abs(rawFromScreen({ x: 300 - rect.left, y: 150 - rect.top })) > 1;
      }), `${model}: fixture starts outside`);
      await page.keyboard.down('Alt');
      await page.mouse.move(300, 150);
      await page.mouse.down();
      await page.mouse.move(340, 200, { steps: 7 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      await waitForInteraction(page);
      const after = await origin();
      assert(Math.hypot(after.x - before.x - 40, after.y - before.y - 50) < 0.02, `${model}: 40,50 displacement ${JSON.stringify({ before, after })}`);
      await newScene(page);
      const cappedBefore = await origin();
      await page.keyboard.down('Alt');
      await page.mouse.move(300, 150);
      await page.mouse.down();
      await page.mouse.move(900, 150, { steps: 7 });
      await page.mouse.up();
      await page.keyboard.up('Alt');
      await waitForInteraction(page);
      const cappedAfter = await origin(), cap = 0.9 * await page.evaluate(() => state.view.scale);
      assert(Math.hypot(cappedAfter.x - cappedBefore.x - cap, cappedAfter.y - cappedBefore.y) < 0.02, `${model}: capped displacement ${JSON.stringify({ cappedBefore, cappedAfter, cap })}`);
    }
    for (const [start, end, rotate] of [
      [H.C(-0.3, -0.2), H.C(0.3, 0.2), false],
      [H.C(-1.3, -0.4), H.C(1.2, 0.3), true],
    ]) {
      await newScene(page);
      const count = await page.evaluate(() => state.objects.length);
      await altPlaneGesture157(page, start, end, rotate);
      const result = await page.evaluate(({ start, end, count }) => {
        const clamp = (z) => H.abs(z) > 0.999999 ? H.scale(z, 0.999999 / H.abs(z)) : z,
          expectedStart = clamp(start), expectedEnd = clamp(end),
          actualEnd = sceneMotionPoint(expectedStart),
          m = sceneMotion();
        return {
          error: H.abs(H.sub(actualEnd, expectedEnd)),
          finite: m && [m.a.x, m.a.y, m.b.x, m.b.y].every(Number.isFinite),
          objects: state.objects.length,
          expectedObjects: count,
          actualEnd,
          expectedEnd,
        };
      }, { start, end, count });
      assert(result.finite && result.objects === result.expectedObjects, `${rotate ? 'rotation' : 'inside translation'} stays finite and creates no objects`);
      assert(result.error < 0.02, `${rotate ? 'rotation' : 'inside translation'} keeps the prior behaviour: ${JSON.stringify(result)}`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function regularTileScreenPoint(page, id) {
  return page.evaluate((id) => {
    const paths = screenPaths.get(id) || [],
      rect = document.getElementById('canvas').getBoundingClientRect(),
      existing = state.objects.filter((o) => o.type === 'point').map((o) => toScreen(resolve(o.id).point));
    const diagnostics = [];
    for (const [index, polygon] of paths.entries()) {
      const centre = polygon.reduce((sum, p) => H.add(sum, H.scale(p, 1 / polygon.length)), H.C()),
        candidates = [centre];
      for (const vertex of polygon) candidates.push(H.add(H.scale(centre, 0.5), H.scale(vertex, 0.5)));
      for (const z of candidates) {
        const local = toScreen(z);
        if (local.x < 20 || local.y < 20 || local.x > rect.width - 20 || local.y > rect.height - 20) continue;
        diagnostics.push({ index, local, object: objectAtScreenPoint(local), pick: pickAtScreenPoint(local), label: labelObjectAtScreenPoint(local), nearest: Math.min(...existing.map((p) => Math.hypot(p.x - local.x, p.y - local.y))) });
        if (labelObjectAtScreenPoint(local)) continue;
        if (existing.some((p) => Math.hypot(p.x - local.x, p.y - local.y) < 18)) continue;
        if (objectAtScreenPoint(local) === id && pickAtScreenPoint(local) === id)
          return { x: rect.left + local.x, y: rect.top + local.y, local, z };
      }
    }
    throw Error('No unobscured regular-tile interior is available: ' + JSON.stringify(diagnostics.slice(0, 20)));
  }, id);
}

test('157.12 regular tilings drag by tile interiors and Alt+drag', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const alt of [false, true]) {
      await newScene(page);
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTessellationMode');
      await page.selectOption('#tessExtent', 'coronas');
      await page.locator('#tessLayers').fill('2');
      await page.click('#tessPlaceCentre');
      await page.waitForFunction(() => {
        const o = state.objects.find((x) => x.type === 'tessellation');
        return o && tool === 'select' && selected.has(o.id);
      });
      const id = await page.evaluate(() => state.objects.find((o) => o.type === 'tessellation').id);
      await waitForInteraction(page);
      await settleView(page);
      const at = await regularTileScreenPoint(page, id),
        before = await page.evaluate((id) => ({
          centre: resolve(objectById(id).parents[0]).point,
          motion: state.view.motion,
        }), id);
      if (alt) await page.keyboard.down('Alt');
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.mouse.move(at.x + 35, at.y - 20, { steps: 6 });
      await page.mouse.up();
      if (alt) await page.keyboard.up('Alt');
      await waitForInteraction(page);
      const after = await page.evaluate((id) => ({
        centre: resolve(objectById(id).parents[0]).point,
        motion: state.view.motion,
        selected: [...selected],
        geometryError: Math.max(...worldResult(resolve(id)).tessellation.polygons.flatMap((polygon, i) =>
          polygon.map((z, j) => H.dist(z, screenPaths.get(id)[i][j]))
        )),
      }), id);
      assert(H.dist(after.centre, before.centre) > 1e-4, `${alt ? 'Alt+drag' : 'drag'} moves the tiling centre`);
      assert(JSON.stringify(after.motion) === JSON.stringify(before.motion), `${alt ? 'Alt+drag' : 'drag'} does not move the plane`);
      assert(after.selected.includes(id), `${alt ? 'Alt+drag' : 'drag'} selects the tiling`);
      assert(after.geometryError < 1e-10, `${alt ? 'Alt+drag' : 'drag'} keeps rendered and resolved tiles together`);
      const moved = await regularTileScreenPoint(page, id);
      await page.mouse.click(moved.x, moved.y);
      await waitForInteraction(page);
      assert(await page.evaluate((id) => selected.has(id), id), 'the moved tile interior remains clickable');
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function clickFirstPoint(page, button = 'left') {
  const at = await page.evaluate(() => {
    const o = state.objects.find((o) => o.type === 'point'),
      p = toScreen(resolve(o.id).point), rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + p.x, y: rect.top + p.y };
  });
  await page.mouse.click(at.x, at.y, { button });
  await waitForInteraction(page);
}

test('157.14 locked layers block context-menu and Delete-tool deletion', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.click('[data-tool="point"]');
    await clickModel(page, H.C(0.2, 0.1));
    await page.click('#tab-layers');
    await waitForInteraction(page);
    await page.locator('#layers button[aria-label="Lock Layer 1"]').click();
    await clickFirstPoint(page, 'right');
    await page.locator('[data-ctx="delete"]').click();
    assert(await page.evaluate(() => state.objects.some((o) => o.type === 'point')), 'context Delete preserves the locked point');
        const lockStatus = await page.evaluate(() => JSON.stringify({
      message: document.getElementById('message').textContent,
      instruction: document.getElementById('toolInstruction').textContent,
      selected: [...selected],
      context: contextIds(),
      targets: editTargets().map((o) => o.id),
    }));
    assert(/Layer is locked/.test(lockStatus), 'context Delete explains the lock: ' + lockStatus);
    await page.click('[data-tool="delete"]');
    await clickFirstPoint(page);
    assert(await page.evaluate(() => state.objects.some((o) => o.type === 'point')), 'Delete tool preserves the locked point');
        const deleteStatus = await page.evaluate(() => document.getElementById('message').textContent + ' | ' + document.getElementById('toolInstruction').textContent);
    assert(/Layer is locked/.test(deleteStatus), 'Delete tool explains the lock: ' + deleteStatus);
    await page.click('#tab-layers');
    await page.locator('#layers button[aria-label="Unlock Layer 1"]').click();
    await page.click('[data-tool="delete"]');
    await clickFirstPoint(page);
    assert(await page.evaluate(() => !state.objects.some((o) => o.type === 'point')), 'unlocking permits deletion again');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.15 canvas clicks commit fields and remove their focus', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.locator('#sceneName').click();
    await page.locator('#sceneName').press('Control+a');
    await page.locator('#sceneName').pressSequentially('Focus-test');
    await page.click('[data-tool="point"]');
    await clickModel(page, H.C(0.1, 0.1));
    const named = await page.evaluate(() => ({
      name: state.name,
      focused: document.activeElement.id,
    }));
    assert(named.name === 'Focus-test' && named.focused !== 'sceneName', `Scene name did not commit and blur: ${JSON.stringify(named)}`);
    await replacePointCoordinate(page, 'x', 0.25);
    const input = page.locator('#inspector label').filter({ hasText: 'x (disk formula)' }).locator('input');
    await input.click();
    await input.press('Control+a');
    await input.press('Backspace');
    await input.pressSequentially('0.3');
    await clickModel(page, H.C(-0.2, 0.1));
    const edited = await page.evaluate(() => ({
      x: val(state.objects[0].x),
      focusedTag: document.activeElement.tagName,
      points: state.objects.filter((o) => o.type === 'point').length,
    }));
    assert(Math.abs(edited.x - 0.3) < 1e-12 && edited.focusedTag !== 'INPUT', `coordinate field did not commit and blur: ${JSON.stringify(edited)}`);
    assert(edited.points === 2, 'the canvas click still creates the new point');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.16 scene-name spaces survive editing and trim on blur', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.locator('#sceneName').click();
    await page.locator('#sceneName').press('Control+a');
    await page.locator('#sceneName').pressSequentially('  My figure  ');
    const draft = await page.evaluate(() => ({ name: state.name, input: document.getElementById('sceneName').value }));
    assert(draft.name === '  My figure  ' && draft.input === '  My figure  ', `draft spaces were trimmed early: ${JSON.stringify(draft)}`);
    await page.click('[data-tool="select"]');
    await page.mouse.click(500, 400);
    const blurred = await page.evaluate(() => ({
      name: state.name,
      input: document.getElementById('sceneName').value,
      focused: document.activeElement.id,
    }));
    assert(blurred.name === 'My figure' && blurred.input === 'My figure' && blurred.focused !== 'sceneName', `blur did not trim once: ${JSON.stringify(blurred)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.17 Label tool applies to the highlighted object', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.click('[data-tool="point"]');
    await clickModel(page, H.C(-0.3, 0));
    await clickModel(page, H.C(0.3, 0));
    for (let i = 0; i < 2; i++) {
      await page.click('[data-tool="geodesic"]');
      await clickModel(page, H.C(-0.3, 0));
      await clickModel(page, H.C(0.3, 0));
    }
    const ids = await page.evaluate(() => state.objects.filter((o) => o.type === 'geodesic').map((o) => o.id)),
      midpoint = await page.evaluate(() => {
        const p = toScreen(H.C()), rect = document.getElementById('canvas').getBoundingClientRect();
        return { x: rect.left + p.x, y: rect.top + p.y };
      });
    await page.click('[data-tool="label"]');
    await page.mouse.move(midpoint.x, midpoint.y);
    await waitForInteraction(page);
    for (let i = 0; i < 3; i++) {
      if (await page.evaluate((id) => hoverCandidate === id, ids[0])) break;
      await page.keyboard.press('Space');
    }
    assert(await page.evaluate((id) => hoverCandidate === id, ids[0]), 'Space highlights the first coincident geodesic');
    await page.mouse.click(midpoint.x, midpoint.y);
    await answerDialog(page, 'marked');
    const labels = await page.evaluate((ids) => ids.map((id) => objectById(id).label), ids);
    assert(labels[0] === 'marked' && labels[1] === '', `Label did not use the highlighted geodesic: ${JSON.stringify(labels)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.18 measurement names use actual geodesic ownership and endpoint order', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await newScene(page);
    await page.click('[data-tool="point"]');
    for (const z of [H.C(-0.3, 0), H.C(0.3, 0), H.C(0, 0.4)]) await clickModel(page, z);
    await page.click('[data-tool="geodesic"]');
    await clickModel(page, H.C(-0.3, 0));
    await clickModel(page, H.C(0.3, 0));
    await page.click('[data-tool="select"]');
    for (const z of [H.C(-0.3, 0), H.C(0.3, 0), H.C(0, 0.4)]) {
      await clickModel(page, z);
      await editInspectorLabel(page, '');
    }
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'length');
    await clickModel(page, H.C());
    await page.selectOption('#measureMode', 'auto');
    await clickModel(page, H.C(0.3, 0));
    await clickModel(page, H.C(-0.3, 0));
    await page.keyboard.press('Enter');
    await clickModel(page, H.C(0, 0.4));
    await clickModel(page, H.C());
    const rows = await page.evaluate(() => state.objects.filter((o) => o.type === 'measure').map((o) => ({
      parents: o.parents,
      kind: measureData(o).kind,
      labels: measureData(o).labels,
      name: measurementName(measureData(o).kind, measureData(o).labels),
    })));
    const length = rows.find((row) => row.kind === 'length'),
      reversed = rows.find((row) => row.kind === 'distance' && row.parents.length === 2 && row.parents[0] === 'o2' && row.parents[1] === 'o1'),
      pointGeo = rows.find((row) => row.kind === 'distance' && row.parents.includes('o3'));
    assert(length && JSON.stringify(length.labels) === JSON.stringify(['g1']), `length names: ${JSON.stringify(rows)}`);
    assert(reversed && reversed.name === 'd(endpoint 2 of g1,endpoint 1 of g1)', `reversed endpoint names: ${JSON.stringify(rows)}`);
    assert(pointGeo && pointGeo.name === 'd(#1,g1)', `point-to-geodesic name: ${JSON.stringify(rows)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.19 HyperTrig presets use fractions, preserve hand-off and clear stale highlight', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.click('[data-pattern="IIU"]');
    const plain = await page.locator('.quantity').evaluateAll((inputs) => inputs.map((input) => input.value));
    assert(JSON.stringify(plain.slice(0, 3)) === JSON.stringify(['6/5', '6/5', '3/5']), `plain preset floats: ${JSON.stringify(plain)}`);
    const popupPromise = page.waitForEvent('popup');
    await page.click('#openHyperFig');
    const popup = await popupPromise;
    await popup.waitForFunction(() => window.HyperFig?.state.objects.some((o) => o.type === 'gtri'));
    const handoff = await popup.evaluate(() => {
      const controller = HyperFig.state.objects.find((o) => o.type === 'gtri');
      return { internal: controller.internal, given: controller.given.map((e) => e && HyperGeometry.pretty(e)) };
    });
    await popup.close();
    assert(handoff.internal === 'IIU' && JSON.stringify(handoff.given.slice(0, 3)) === JSON.stringify(['6/5', '6/5', '3/5']), `hand-off fractions: ${JSON.stringify(handoff)}`);
    await page.click('[data-pattern="×IIU"]');
    const crossed = await page.locator('.quantity').evaluateAll((inputs) => inputs.map((input) => input.value));
    assert(JSON.stringify(crossed.slice(0, 3)) === JSON.stringify(['2/25', 'pi-151/50', '173/100']), `crossed preset floats: ${JSON.stringify(crossed)}`);
    await page.click('[data-pattern="IIU"]');
    await page.locator('#q0').fill('1');
    const highlight = await page.evaluate(() => ({
      active: document.querySelectorAll('.pattern.active').length,
      picker: window.currentPicker,
    }));
    assert(highlight.active === 0 && highlight.picker === null, `stale preset highlight: ${JSON.stringify(highlight)}`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function bandFitScene(page, kind) {
  await newScene(page);
  if (kind === 'polygon') {
    await page.click('[data-tool="polygon"]');
    for (const z of [H.C(-0.25, -0.1), H.C(0.25, -0.1), H.C(0, 0.3), H.C(-0.25, -0.1)])
      await clickModel(page, z);
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
  } else {
    await page.click('[data-tool="generalizedTriangle"]');
    for (let i = 0; i < 3; i++) {
      await page.locator(`[data-gt-mode-vertex="${i}"][data-gt-mode="I"]`).click();
      await page.locator('#gtQ' + i).fill('1');
    }
    await page.click('#gtSolve');
    await page.click('#gtPlaceCentre');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'gtri'));
    await page.click('[data-tool="select"]');
  }
  await page.click('[data-model="band"]');
  await settleView(page);
  return page.evaluate(() => {
    const { w, h } = size();
    return {
      scale: state.view.scale,
      w,
      h,
      ys: [-Math.PI / 2, Math.PI / 2].map((y) => screenFromModel(H.C(0, y)).y),
    };
  });
}

async function placeExactGeodesic(page, a, b) {
  await placeExactUnlabelledPoint(page, a);
  await placeExactUnlabelledPoint(page, b);
  await page.click('[data-tool="geodesic"]');
  await clickModel(page, a);
  await clickModel(page, b);
}

async function isolatedPointScene(page, kind = 'ordinary') {
  await newScene(page);
  if (kind === 'ideal') {
    await page.click('[data-tool="point"]');
    await clickModel(page, H.C(0, 1));
    await placeExactUnlabelledPoint(page, H.C(0.1, 0.2));
    await page.click('[data-tool="geodesic"]');
    await clickModel(page, H.C(0, 1));
    await clickModel(page, H.C(0.1, 0.2));
    await placeExactUnlabelledPoint(page, H.fromUhp(H.C(8, 1)));
  } else {
    await placeExactGeodesic(page, H.C(0.1, 0.2), H.C(0.62, 0.6));
    await placeExactUnlabelledPoint(page, H.C(-0.2, 0));
    await placeExactUnlabelledPoint(page, kind === 'band' ? H.fromBand(H.C(4, 0)) : H.C(0.1, -0.3));
  }
}

async function checkFinitePointsInside(page, label, records) {
  for (const phase of ['switch', 'fit']) {
    if (phase === 'fit') await page.click('#fitBtn');
    await settleView(page);
    const result = await page.evaluate(() => ({
      points: state.objects.filter((o) => o.type === 'point' && o.visible && layerOK(o) && !o.ideal).map((o) => ({
        id: o.id,
        ...toScreen(resolve(o.id).point),
      })),
      w: size().w,
      h: size().h,
      boundaries: state.view.model === 'band' ? [-Math.PI / 2, Math.PI / 2].map((y) => screenFromModel(H.C(0, y)).y) : null,
    }));
    for (const point of result.points)
      assert(
        point.x >= 5 && point.x <= result.w - 5 && point.y >= 5 && point.y <= result.h - 5,
        `${label}/${phase}: finite point is not at least 5 px inside: ${JSON.stringify({ point, result })}`
      );
    if (result.boundaries)
      assert(result.boundaries.every((y) => y >= 0 && y <= result.h), `${label}/${phase}: band boundary clipped ${JSON.stringify(result)}`);
    records.push({ label, phase, ...result });
  }
}

for (const kind of ['ordinary', 'ideal', 'band']) {
  test(`157.20 ${kind} isolated finite points stay inside the fitted window`, async () => {
    const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
    const records = [];
    try {
      await isolatedPointScene(page, kind);
      await page.click(`[data-model="${kind === 'band' ? 'band' : 'halfplane'}"]`);
      await checkFinitePointsInside(page, kind, records);
      console.log(`157.20 ${kind} isolated-point fit ` + JSON.stringify(records));
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  }, { timeoutMs: 300000, exclusive: true });
}

async function onePointViewSequence(page, model) {
  await page.setViewportSize({ width: 1400, height: 900 });
  await newScene(page);
  await placeExactUnlabelledPoint(page, H.C(-0.4, -0.2));
  await page.click(`[data-model="${model}"]`);
  const records = [];
  for (const phase of ['switch', 'fit', 'resize']) {
    if (phase === 'fit') await page.click('#fitBtn');
    if (phase === 'resize') await page.setViewportSize({ width: 1200, height: 800 });
    await settleView(page);
    records.push({ phase, ...(await page.evaluate(() => ({ scale: state.view.scale, cx: state.view.cx, cy: state.view.cy }))) });
  }
  return records;
}

test('157.20 one-point default window matches 85e6e79 after model, fit and resize', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    const source = spawnSync('git', ['show', '85e6e79199bed7abccfe3eed4c02ff7d4621d65d:hyperfig.html'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
    });
    assert(source.status === 0, source.stderr);
    const file = testDirectory('157d-main85') + '/hyperfig.html';
    fs.writeFileSync(file, source.stdout);
    const baseline = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await baseline.goto('file://' + file);
    await baseline.waitForFunction(() => window.HyperFig?.state);
    try {
      for (const model of ['halfplane', 'band']) {
        const before = await onePointViewSequence(baseline, model),
          after = await onePointViewSequence(page, model);
        assert(before.length === after.length && before.length === 3, `${model}: incomplete view sequence`);
        for (let i = 0; i < before.length; i++) {
          assert(Math.abs(after[i].scale - before[i].scale) <= before[i].scale * 0.01, `${model}/${after[i].phase}: scale ${JSON.stringify({ before: before[i], after: after[i] })}`);
          assert(Math.abs(after[i].cx - before[i].cx) < 1e-9 && Math.abs(after[i].cy - before[i].cy) < 1e-9, `${model}/${after[i].phase}: centre ${JSON.stringify({ before: before[i], after: after[i] })}`);
        }
        const expected = model === 'halfplane' ? 203.8 : 194.7;
        assert(Math.abs(after[0].scale - expected) < 0.5, `${model}: default scale ${after[0].scale}, expected ${expected}`);
        console.log(`157.20 ${model} one-point view ` + JSON.stringify({ before, after }));
      }
    } finally {
      await baseline.close();
    }
    await newScene(page);
    await placeExactUnlabelledPoint(page, H.C(0.62, 0.6));
    await placeExactUnlabelledPoint(page, H.C(0.6, -0.5));
    await page.click('[data-model="halfplane"]');
    await checkFinitePointsInside(page, 'points-only outside default', []);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.20 Fit keeps half-plane and band boundaries visible', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const model of ['halfplane', 'band']) {
      await newScene(page);
      if (model === 'halfplane') await idealGeodesicInHalfPlane(page);
      else await page.click(`[data-model="${model}"]`);
      await placeExactUnlabelledPoint(page, model === 'halfplane' ? H.fromUhp(H.C(0, 100)) : H.fromBand(H.C(8, 0)));
      await page.click('#fitBtn');
      await settleView(page);
      const ranges = await page.evaluate((model) => {
        const { w, h } = size();
        return model === 'halfplane'
          ? { y: screenFromModel(H.C(0, 0)).y, w, h }
          : {
              ys: [-Math.PI / 2, Math.PI / 2].map((y) => screenFromModel(H.C(0, y)).y),
              xs: [-5, 5].map((x) => screenFromModel(H.C(x, 0)).x),
              w,
              h,
            };
      }, model);
      if (model === 'halfplane')
        assert(ranges.y >= 0 && ranges.y <= ranges.h, `half-plane real axis is outside the fitted view: ${JSON.stringify(ranges)}`);
      else
        assert(ranges.ys.every((y) => y >= 0 && y <= ranges.h), `band horizontal boundaries are clipped: ${JSON.stringify(ranges)}`);
    }
    const baselineSource = spawnSync('git', ['show', '61d3d492ea5d378cc01785847755095d36118ceb:hyperfig.html'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
    });
    assert(baselineSource.status === 0, baselineSource.stderr);
    const baselineFile = testDirectory('157b-main') + '/hyperfig.html';
    fs.writeFileSync(baselineFile, baselineSource.stdout);
    const baseline = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await baseline.goto('file://' + baselineFile);
    await baseline.waitForFunction(() => window.HyperFig?.state);
    const comparisons = [];
    try {
      for (const kind of ['polygon', 'gtri']) {
        const before = await bandFitScene(baseline, kind),
          after = await bandFitScene(page, kind);
        assert(
          Math.abs(after.scale - before.scale) <= before.scale * 0.01,
          `${kind}: band scale differs from main: ${JSON.stringify({ before, after })}`
        );
        for (const [label, fit] of [['main', before], ['current', after]])
          assert(
            fit.ys.every((y) => y >= 0 && y <= fit.h),
            `${kind}/${label}: a band boundary is clipped: ${JSON.stringify(fit)}`
          );
        comparisons.push({ kind, mainScale: before.scale, currentScale: after.scale });
      }
    } finally {
      await baseline.close();
    }
    console.log('157.20 band scales ' + JSON.stringify(comparisons));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

test('157.21 documentation uses current menus, model order, theta, Measure and Styles text', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    const docs = fs.readFileSync('docs.html', 'utf8');
    assert(docs.includes('Disk → half-plane → band → Klein'), 'documentation has the actual model cycle');
    assert(docs.includes('<strong>New isometry</strong> in the <strong>Isometries</strong> tab'), 'documentation names the Isometries tab');
    assert(!docs.includes('in Transform opens') && !docs.includes('or Transform group'), 'documentation has no obsolete Transform menu');
    assert(docs.includes('Each measurement is a row in the <strong>Measure</strong> tab'), 'documentation names the Measure tab');
    assert(docs.includes('<strong>Marks</strong> in Select, Styles and the measurement style'), 'documentation names Select and Styles');
    assert(docs.includes('<code>\\theta</code>'), 'documentation includes the theta command');
    assert(docs.includes('Or toggle Move plane in the top bar'), 'documentation names Move plane in the top bar');
    assert(docs.includes('<strong>Centre on selection</strong> in the top bar'), 'documentation names Centre on selection in the top bar');
    assert(!docs.includes('View → Move plane') && !docs.includes('View → Centre on selection'), 'documentation has no obsolete View menu');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });
