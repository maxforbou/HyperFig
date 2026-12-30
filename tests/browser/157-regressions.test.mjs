import { answerDialog, assert, clickModel, editInspectorLabel, fs, H, launchPage, path, root, settleView, spawnSync, test, testDirectory, waitAutosave, waitForInteraction } from '../lib/harness.mjs';

async function newScene(page) {
  await page.click('#menuBtn-file');
  await page.click('#newBtn');
  if (await page.locator('#appPopover').count()) await answerDialog(page, 'discard');
  await waitForInteraction(page);
}

async function triangleTilingAtCentre(page, p, q, r, radius) {
  await page.click('[data-tool="tiling"]');
  await page.click('#tilingTrianglesMode');
  await page.selectOption('#triExtent', 'radius');
  for (const [id, value] of [['triP', p], ['triQ', q], ['triR', r], ['triRadius', radius]]) {
    const field = page.locator('#' + id);
    await field.click();
    await field.press('Control+a');
    await field.press('Backspace');
    await field.pressSequentially(String(value));
  }
  await page.click('#triPlaceCentre');
  await page.waitForFunction(() => {
    const o = state.objects.find((x) => x.type === 'triangleTiling');
    return o && tool === 'select' && selected.has(o.id);
  });
  return page.evaluate(() => state.objects.find((x) => x.type === 'triangleTiling').id);
}

async function dragTriangleTilingBody(page, id, dx, dy) {
  const at = await page.evaluate((id) => {
    const r = resolve(id), points = r.tiling.polygons[0].points,
      point = toScreen(points.reduce((sum, p) => H.add(sum, H.scale(p, 1 / points.length)), H.C())),
      rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  }, id);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 5 });
  await page.mouse.up();
  await waitForInteraction(page);
}

test('157.1 half-plane triangle tilings survive repeated body drags and isolated draw failures', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [p, q, r, radius] of [[2, 3, 7, 3.4], [2, 3, 7, 3.75], [2, 3, 7, 5], [2, 5, 5, 3.75]]) {
      await newScene(page);
      await page.click('[data-model="halfplane"]');
      await settleView(page);
      const id = await triangleTilingAtCentre(page, p, q, r, radius);
      for (let i = 0; i < 20; i++) {
        const before = errors.length;
        await dragTriangleTilingBody(page, id, i % 2 ? 34 : -34, i % 2 ? 8 : -8);
        assert(errors.length === before, `${p},${q},${r} radius ${radius} drag ${i + 1}: ${errors.slice(before).join(' | ')}`);
        assert(await page.evaluate((id) => {
          const o = objectById(id);
          return o && resolve(id).kind === 'triangleTiling' && screenPaths.has(id) && document.querySelectorAll('#sceneLayer .object').length > 0;
        }, id), `${p},${q},${r} radius ${radius} remains drawn after drag ${i + 1}`);
      }
    }
    await newScene(page);
    await page.click('[data-tool="point"]');
    await page.mouse.click(700, 450);
    await page.mouse.click(800, 450);
    const isolated = await page.evaluate(() => {
      const points = state.objects.filter((o) => o.type === 'point'), id = points[0].id, other = points[1].id;
      const original = addLabel;
      window.__round157RestoreDraw = () => { addLabel = original; };
      addLabel = (o, ...args) => {
        if (o.id === id) throw Error('Points are collinear');
        return original(o, ...args);
      };
      render();
      render();
      return { id, other, status: document.getElementById('message').textContent, point: !!document.querySelector(`[data-id="${other}"]`) };
    });
    assert(isolated.point, 'another object still draws when one object throws');
    assert((isolated.status.match(/Points are collinear/g) || []).length === 1, isolated.status);
    await page.evaluate(() => window.__round157RestoreDraw());
  } finally {
    await browser.close();
  }
}, { timeoutMs: 900000, exclusive: true });

async function generalizedTriangleAtCentre(page) {
  await page.click('[data-tool="generalizedTriangle"]');
  for (let i = 0; i < 3; i++) {
    const field = page.locator('#gtQ' + i);
    await field.click();
    await field.press('Control+a');
    await field.press('Backspace');
    await field.pressSequentially('pi/3');
  }
  await page.click('#gtSolve');
  await page.click('#gtPlaceCentre');
  await page.waitForFunction(() => state.objects.some((o) => o.type === 'gtri'));
  await page.click('[data-tool="select"]');
  return page.evaluate(() => state.objects.find((o) => o.type === 'gtri').id);
}

async function gtriBodyPoint(page, id) {
  return page.evaluate(() => {
    const controller = state.objects.find((o) => o.type === 'gtri'),
      polygon = state.objects.find((o) => o.groupId === controller.id && o.type === 'polygon'),
      points = resolve(polygon.id).points,
      point = toScreen(points.reduce((sum, p) => H.add(sum, H.scale(p, 1 / points.length)), H.C())),
      rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  });
}

async function dragGtriBody(page, id, dx, dy) {
  const at = await gtriBodyPoint(page, id);
  await page.mouse.click(at.x, at.y);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 3 });
  await page.mouse.up();
  await waitForInteraction(page);
}

async function checkGtriInspectorStable(page, groupedPart, errors) {
  const id = await generalizedTriangleAtCentre(page), at = await gtriBodyPoint(page, id);
  errors.length = 0;
  if (groupedPart) {
    await page.keyboard.down('Alt');
    await page.mouse.click(at.x, at.y);
    await page.keyboard.up('Alt');
    assert(await page.evaluate((id) => editTargets().some((o) => o.groupId === id), id), 'a grouped part is selected');
  }
  await dragGtriBody(page, id, 8, 0);
  const before = await page.locator('#inspector *').count();
  for (let i = 0; i < 19; i++) await dragGtriBody(page, id, i % 2 ? 2 : -2, 0);
  const after = await page.locator('#inspector *').count();
  assert(after === before, `${groupedPart ? 'grouped part' : 'controller'}: ${before} elements after one update, ${after} after twenty`);
  await page.locator('#gtEdit0').click();
  await page.locator('#gtEdit0').press('End');
  await page.locator('#gtEdit0').pressSequentially('0');
  await page.evaluate(() => updateInspector());
  assert(await page.evaluate(() => document.activeElement?.id === 'gtEdit0' && document.activeElement.value.endsWith('0')), 'focused generalized-triangle field keeps focus and draft text');
}

test('157.2 generalized-triangle inspector stays bounded and preserves focused drafts', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await checkGtriInspectorStable(page, false, errors);
    await newScene(page);
    await checkGtriInspectorStable(page, true, errors);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

function compileTikzSvg(name, source) {
  const directory = testDirectory(name), tex = directory + '/' + name + '.tex', pdf = tex.replace(/\.tex$/, '.pdf'), svg = tex.replace(/\.tex$/, '.svg');
  fs.writeFileSync(tex, source);
  const latex = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', tex], { cwd: testDirectory(name), encoding: 'utf8' });
  assert(latex.status === 0, (latex.stdout || latex.stderr).slice(-2500));
  const converted = spawnSync('pdftocairo', ['-svg', pdf, svg], { encoding: 'utf8' });
  assert(converted.status === 0, converted.stderr);
  return fs.readFileSync(svg, 'utf8');
}

function compiledPathSegments(svg) {
  let count = 0;
  for (const match of svg.matchAll(/<path[^>]* d="([^"]+)"/g)) {
    const commands = match[1].match(/[MLC]/g) || [];
    if (commands.filter((c) => c !== 'M').length > 0) count++;
  }
  return count;
}

test('157.3 band-model tiling TikZ draws connected tile edges and readable comments', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [p, q, r] of [[5, 4, null], [7, 3, null], [2, 3, 7]]) {
      await newScene(page);
      await page.click('[data-model="band"]');
      if (r === null) {
        await page.click('[data-tool="tiling"]');
        await page.click('#tilingTessellationMode');
        await page.selectOption('#tessExtent', 'radius');
        for (const [id, value] of [['tessP', p], ['tessQ', q], ['tessRadius', 1]]) {
          const field = page.locator('#' + id);
          await field.click();
          await field.press('Control+a');
          await field.press('Backspace');
          await field.pressSequentially(String(value));
        }
        await page.click('#tessPlaceCentre');
      } else await triangleTilingAtCentre(page, p, q, r, 1);
      await page.waitForFunction(() => state.objects.some((o) => ['tessellation', 'triangleTiling'].includes(o.type)));
      const source = await page.evaluate(() => makeTikZSources({ output: 'standalone', macros: 'inline', size: 'natural', boundary: true }).tex);
      const svg = compileTikzSvg(`157-3-${p}-${q}-${r || 'regular'}`, source);
      assert(compiledPathSegments(svg) >= 12, `${p},${q},${r || ''}: only ${compiledPathSegments(svg)} compiled path segments`);
      assert(!source.includes('[object Object]'), 'tiling comments contain readable parameter values');
      assert(source.includes('--'), 'sampled tile coordinates are joined with --');
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function clickPointId(page, id) {
  const at = await page.evaluate((id) => {
    const p = toScreen(resolve(id).point), rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + p.x, y: rect.top + p.y };
  }, id);
  await page.mouse.click(at.x, at.y);
  await waitForInteraction(page);
}

async function idealGeodesicInHalfPlane(page) {
  await page.click('[data-tool="geodesic"]');
  await clickModel(page, H.C(0, 0));
  await clickModel(page, H.C(1, 0));
  await page.click('[data-model="halfplane"]');
  await settleView(page);
}

function pdfPageSize(name) {
  const pdf = testDirectory(name) + '/' + name + '.pdf', info = spawnSync('pdfinfo', [pdf], { encoding: 'utf8' });
  assert(info.status === 0, info.stderr);
  const match = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info.stdout);
  assert(match, info.stdout);
  return { width: Number(match[1]), height: Number(match[2]) };
}

test('157.4 half-plane ideal geodesics keep finite fit and bounded compiled exports', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const grid of [false, true]) {
      await newScene(page);
      await idealGeodesicInHalfPlane(page);
      if (grid) {
        await page.click('[data-tool="coordinateGrid"]');
        await page.click('#gridPlaceCentre');
        await settleView(page);
      }
      const share = await page.evaluate(() => state.view.scale / fitScale());
      assert(share > 0.35, `finite content fills too little of the half-plane view: ${share}`);
      for (const [size, width] of [['natural', undefined], ['width', '8cm']]) {
        const name = `157-4-${grid ? 'grid' : 'plain'}-${size}`,
          source = await page.evaluate(({ size, width }) => makeTikZSources({ output: 'standalone', macros: 'inline', size, width, boundary: true }).tex, { size, width });
        compileTikzSvg(name, source);
        const pageSize = pdfPageSize(name);
        assert(pageSize.height <= 2.1 * pageSize.width, `${name}: ${pageSize.width} x ${pageSize.height} pt`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function beginIsoMode(page, mode) {
  await page.click('#tab-isometries');
  await page.click('#addIsometry');
  await page.click(`[data-iso-mode="${mode}"]`);
}

async function isoClickPoint(page, z) {
  await clickModel(page, z);
}

async function typedAndPointOrderedIsometry(page, mode, typedFirst) {
  await beginIsoMode(page, mode);
  const points = mode === 'rotate' ? [H.C(), H.C(0.3, 0), H.C(0, 0.4)] : [H.C(-0.3, 0), H.C(0.3, 0)];
  if (typedFirst) {
    await page.locator('#isoCreatorParam').click();
    await page.locator('#isoCreatorParam').press('Control+a');
    await page.locator('#isoCreatorParam').press('Backspace');
    await page.locator('#isoCreatorParam').pressSequentially('0.7');
  }
  for (const z of points) await isoClickPoint(page, z);
  if (!typedFirst) {
    await page.locator('#isoCreatorParam').click();
    await page.locator('#isoCreatorParam').press('Control+a');
    await page.locator('#isoCreatorParam').press('Backspace');
    await page.locator('#isoCreatorParam').pressSequentially('0.7');
  }
  const prompt = await page.locator('#isoCreatorPrompt').textContent() + ' ' + await page.locator('#toolInstruction').textContent();
  assert(/Using|using/.test(prompt), 'prompt identifies the value in use: ' + prompt);
  await page.click('#isoCreatorSave');
  return page.evaluate((mode) => {
    const o = state.objects.filter((x) => x.type === 'isometry' && x.mode === mode).at(-1);
    return { parents: o.parents, angle: o.angle && val(o.angle), distance: o.distance && val(o.distance), prompt: document.getElementById('toolInstruction').textContent };
  }, mode);
}

test('157.5 isometry creator honours the last typed value or point selection', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const mode of ['translate', 'glide', 'rotate']) {
      await newScene(page);
      for (const z of [H.C(-0.3, 0), H.C(0.3, 0), H.C(0, 0.4)]) {
        await page.click('[data-tool="point"]');
        await clickModel(page, z);
      }
      const typedLast = await typedAndPointOrderedIsometry(page, mode, false);
      assert(Math.abs((mode === 'rotate' ? typedLast.angle : typedLast.distance) - 0.7) < 1e-12, `${mode}: typed last value ${JSON.stringify(typedLast)}`);
      assert(typedLast.parents.length === 1, `${mode}: typed value uses only the axis/centre`);
      const pointsLast = await typedAndPointOrderedIsometry(page, mode, true);
      assert(Math.abs((mode === 'rotate' ? pointsLast.angle : pointsLast.distance) - 0.7) > 1e-6, `${mode}: later points replace the typed value`);
      assert(pointsLast.parents.length === (mode === 'rotate' ? 3 : 3), `${mode}: point construction is retained`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

const GREEK_LABELS = [
  'alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','omicron','pi','rho','sigma','tau','upsilon','phi','chi','psi','omega',
  'Alpha','Beta','Gamma','Delta','Epsilon','Zeta','Eta','Theta','Iota','Kappa','Lambda','Mu','Nu','Xi','Omicron','Pi','Rho','Sigma','Tau','Upsilon','Phi','Chi','Psi','Omega',
];

test('157.6 every Greek point label compiles in measurement names', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    await page.click('[data-tool="point"]');
    await clickModel(page, H.C());
    await clickModel(page, H.C(0.4, 0));
    for (const name of GREEK_LABELS) {
      await page.click('[data-tool="label"]');
      await clickPointId(page, 'o2');
      await answerDialog(page, '$\\' + name + '$');
      await page.click('[data-tool="measure"]');
      await clickPointId(page, 'o1');
      await clickPointId(page, 'o2');
      await page.keyboard.press('Enter');
      await page.locator('.mrow').last().locator('.measure-name').check();
      const emitted = await page.evaluate(() => annotationItems(state.objects.filter((o) => o.type === 'measure').at(-1), 'disk', true).at(-1)?.text || '');
      assert(!/[αβγ]/.test(emitted), name + ': ' + emitted);
    }
    for (const output of ['standalone', 'picture']) {
      const body = await page.evaluate((output) => makeTikZSources({ output, macros: 'inline', size: 'natural', boundary: true }).tex, output),
        source = output === 'standalone' ? body : '\\documentclass{article}\\usepackage{tikz,amsmath}\\begin{document}\n' + body + '\n\\end{document}\n';
      compileTikzSvg('157-6-' + output, source);
      assert(!/[αβγ]/.test(body), output + ' contains a raw Greek letter');
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function labelCurve(page, id, point, label) {
  await page.click('[data-tool="label"]');
  await clickModel(page, point);
  await answerDialog(page, label);
  assert(await page.evaluate(({ id, label }) => objectById(id).label === label, { id, label }), 'curve receives the label');
}

test('157.7 labelled curves draw and drag labels in every model', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const kind of ['geodesic', 'segment', 'ray', 'circle', 'hypercycle']) {
      await newScene(page);
      await settleView(page);
      let id;
      if (kind === 'hypercycle') {
        await page.click('[data-tool="geodesic"]');
        await clickModel(page, H.C(-0.4, 0));
        await clickModel(page, H.C(0.4, 0));
        await page.click('[data-tool="hypercycle"]');
        await clickModel(page, H.C());
        await clickModel(page, H.C(0, 0.25));
      } else {
        await page.click(`[data-tool="${kind}"]`);
        const first = kind === 'circle' ? H.C() : H.C(-0.4, 0);
        await clickModel(page, first);
        await clickModel(page, kind === 'circle' ? H.C(0.3, 0) : H.C(0.4, 0));
      }
      id = await page.evaluate((kind) => state.objects.find((o) => o.type === kind).id, kind);
      const point = await page.evaluate((id) => {
        const r = resolve(id);
        if (r.kind === 'circle') return H.add(r.circle.center, H.C(0, r.circle.radius));
        if (r.kind === 'hypercycle') return samplesFor(r)[0][12];
        return H.C(0.2, 0);
      }, id);
      await labelCurve(page, id, point, kind === 'geodesic' ? 'g1' : 'c1');
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        await page.click(`[data-model="${model}"]`);
        await waitForInteraction(page);
        assert(await page.locator(`#labelLayer .tex-object-label[data-id="${id}"]`).count() === 1, `${kind} has a canvas label in ${model}`);
        assert(await page.evaluate((id) => state.objects.filter((o) => ['geodesic','segment','ray','circle','hypercycle'].includes(o.type) && o.id !== id).every((o) => !o.label && !document.querySelector(`#labelLayer .tex-object-label[data-id="${o.id}"]`)), id), 'unlabelled curves still show no label');
        await page.click('[data-tool="select"]');
        await waitForInteraction(page);
        const before = await page.evaluate((id) => objectById(id).labelOffset || null, id),
          box = await page.locator(`#labelLayer .tex-object-label[data-id="${id}"]`).boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 10, { steps: 4 });
        await page.mouse.up();
        await waitForInteraction(page);
        const after = await page.evaluate((id) => objectById(id).labelOffset || null, id);
        assert(after && JSON.stringify(after) !== JSON.stringify(before), `${kind} label drags in ${model}`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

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
    const point = toScreen(z),
      rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + point.x, y: rect.top + point.y };
  }, { id, edge });
  await page.mouse.click(at.x, at.y, { button });
}

test('157.8 perpendicular precision, shared area outline and identity classification', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [a, x] of [[H.C(0, 0.45), 0.72], [H.C(0, 0.35), 0.5]]) {
      await newScene(page);
      const polygon = await buildPerpendicularTriangle(page, a, x);
      await polygonBodyClick(page, polygon, 'right');
      await page.click('[data-ctx="polygon-all-angles"]');
      const values = await page.evaluate(() => state.objects.filter((o) => o.type === 'measure').map((o) => ({ value: measureData(o).value, square: usesRightAngleSquare(o, measureData(o)) })));

      assert(values.some((row) => Math.abs(row.value - Math.PI / 2) < 1e-9 && row.square), JSON.stringify(values));
    }
    await newScene(page);
    const areaPolygon = await buildPerpendicularTriangle(page, H.C(-0.18, 0.53), 0.72);
    await page.evaluate(() => {
      selected = new Set(['o3']);
      openContextMenu(300, 300, ['o3']);
    });
    await page.click('[data-ctx="hide"]');
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'auto');
    await polygonBodyClick(page, areaPolygon, 'left', true);
    await waitForInteraction(page);
    await page.click('[data-model="halfplane"]');
    await settleView(page);
    const paths = await page.evaluate((id) => ({
      polygon: document.querySelector(`#sceneLayer path.object[data-id="${id}"]`)?.getAttribute('d'),
      annotation: document.querySelector('#sceneLayer path.annotation')?.getAttribute('d'),
    }), areaPolygon);

    assert(paths.polygon && paths.polygon === paths.annotation, 'area fill and outline use the same exact path');
    await beginIsoMode(page, 'matrix');
    await page.click('#isoCreatorSave');
    await waitForInteraction(page);
    const detail = await page.locator('#inspector').textContent();
    assert(detail.includes('Type: identity'), detail);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });

async function placeDefaultTriangleTiling(page, p, q, r) {
  await page.click('[data-tool="tiling"]');
  await page.click('#tilingTrianglesMode');
  for (const [id, value] of [['triP', p], ['triQ', q], ['triR', r]]) {
    const field = page.locator('#' + id);
    await field.click();
    await field.press('Control+a');
    await field.press('Backspace');
    await field.pressSequentially(String(value));
  }
  await page.click('#triPlaceCentre');
  await page.waitForFunction(() => {
    const o = state.objects.find((x) => x.type === 'triangleTiling');
    return o && tool === 'select' && selected.has(o.id);
  });
  return page.evaluate(() => state.objects.find((x) => x.type === 'triangleTiling').id);
}

async function triangleScreenPoint(page, id, kind = 'triangle', index = null) {
  return page.evaluate(({ id, kind, index }) => {
    const paths = screenPaths.get(id) || [],
      metadata = screenTileMetadata.get(id) || [],
      rect = document.getElementById('canvas').getBoundingClientRect(),
      existing = state.objects.filter((o) => o.type === 'point').map((o) => toScreen(resolve(o.id).point)),
      indices = index === null
        ? metadata.map((m, i) => [m, i]).filter(([m]) => m.kind === kind).map(([, i]) => i)
        : [metadata.findIndex((m) => m.kind === kind && m.index === index)];
    let fallback = null;
    for (const tileIndex of indices) {
      const tile = paths[tileIndex],
        sourceIndex = metadata[tileIndex].index,
        source = (kind === 'triangle' ? resolve(id).tiling.triangles : resolve(id).tiling.polygons)[sourceIndex],
        centre = source.center || tile.reduce((sum, p) => H.add(sum, H.scale(p, 1 / tile.length)), H.C()),
        candidates = [centre];
      if (tile.length === 3)
        for (const weights of [[0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6], [1 / 3, 1 / 3, 1 / 3]])
          candidates.push(H.add(
            H.scale(tile[0], weights[0]),
            H.add(H.scale(tile[1], weights[1]), H.scale(tile[2], weights[2]))
          ));
      for (const z of candidates) {
        const local = toScreen(z);
        if (local.x < 20 || local.y < 20 || local.x > rect.width - 20 || local.y > rect.height - 20) continue;
        fallback ||= { local, tileIndex, z };
        if (document.elementFromPoint(rect.left + local.x, rect.top + local.y)?.closest('#labelLayer')) continue;
        if (existing.some((p) => Math.hypot(p.x - local.x, p.y - local.y) < 18)) continue;
        if (objectAtScreenPoint(local) === id && tilingTileAtPoint(id, local))
          return { x: rect.left + local.x, y: rect.top + local.y, local, tileIndex, z };
      }
    }
    if (!fallback) throw Error('No displayed triangle interior is available for picking');
    return { x: rect.left + fallback.local.x, y: rect.top + fallback.local.y, local: fallback.local, tileIndex: fallback.tileIndex, z: fallback.z };
  }, { id, kind, index });
}

async function checkTriangleMotion(page, id, label) {
  await waitForInteraction(page);
  const result = await page.evaluate((id) => {
    const raw = resolve(id),
      r = worldResult(raw),
      paths = screenPaths.get(id) || [],
      metadata = screenTileMetadata.get(id) || [];
    let worst = 0,
      compared = 0,
      firstD = '';
    for (const [i, m] of metadata.entries()) {
      const source = (m.kind === 'triangle' ? raw.tiling.triangles : raw.tiling.polygons)[m.index]?.points,
        world = (m.kind === 'triangle' ? r.tiling.triangles : r.tiling.polygons)[m.index]?.points;
      if (!source || !paths[i] || source.length !== paths[i].length) return { missing: m };
      for (let j = 0; j < source.length; j++) {
        worst = Math.max(worst, H.dist(source[j], paths[i][j]));
        compared++;
      }
      if (!firstD) firstD = tilingPathD(tilingSides(world, state.view.model), true);
    }
    const drawn = [...document.querySelectorAll(`#sceneLayer [data-id="${id}"]`)].some((e) =>
      (e.getAttribute('d') || '').includes(firstD)
    );
    return { worst, compared, drawn, motion: state.view.motion };
  }, id);
  assert(!result.missing && result.compared > 0, `${label}: every displayed tile has transformed source geometry: ${JSON.stringify(result)}`);
  assert(result.worst < 1e-10, `${label}: scene-space picking vertex error ${result.worst}`);
  assert(result.drawn, `${label}: the SVG canvas path uses the transformed tile`);
}

async function dragPlane157(page, button, rotate = false) {
  const gesture = await page.evaluate(({ rotate, button }) => {
    const rect = document.getElementById('canvas').getBoundingClientRect(),
      candidates = [
        H.C(-0.3, -0.2), H.C(-0.65, -0.35), H.C(0.65, -0.35),
        H.C(-0.65, 0.35), H.C(0.65, 0.35), H.C(-0.85, -0.7),
        H.C(0.85, -0.7), H.C(-0.85, 0.7), H.C(0.85, 0.7),
        H.C(0, -0.85), H.C(0, 0.85), H.C(-0.9, 0), H.C(0.9, 0),
      ];
    let start = null;
    for (const z of candidates) {
      const local = toScreen(z);
      if (local.x < 25 || local.y < 25 || local.x > rect.width - 25 || local.y > rect.height - 25) continue;
      {
        start = { z, local };
        break;
      }
    }
    if (!start)
      for (let y = 40; y < rect.height - 40 && !start; y += 55)
        for (let x = 40; x < rect.width - 40 && !start; x += 55) {
          const local = { x, y }, z = fromScreen(local);
          if (!objectAtScreenPoint(local)) start = { z, local };
        }
    if (!start) {
      const samples = [];
      for (let y = 40; y < Math.min(rect.height - 40, 300); y += 55)
        for (let x = 40; x < Math.min(rect.width - 40, 400); x += 55) {
          const local = { x, y };
          samples.push({ x, y, id: objectAtScreenPoint(local), z: fromScreen(local) });
        }
      throw Error('No empty Alt-drag start: ' + JSON.stringify(samples));
    }
    const endZ = rotate ? H.rot(start.z, Math.PI / 2) : H.C(0.3, 0.2),
      end = toScreen(endZ),
      client = (p) => ({ x: rect.left + p.x, y: rect.top + p.y });
    return { start: client(start.local), end: client(end) };
  }, { rotate, button });
  assert(gesture, 'an empty canvas point is available for the plane gesture');
  if (button) {
    await page.click('#movePlaneBtn');
    if (rotate) await page.keyboard.down('Shift');
  } else {
    await page.click('#movePlaneBtn');
    await page.keyboard.down('Alt');
    if (rotate) await page.keyboard.down('Shift');
  }
  await page.mouse.move(gesture.start.x, gesture.start.y);
  await page.mouse.down();
  await page.mouse.move(gesture.end.x, gesture.end.y, { steps: 8 });
  await page.mouse.up();
  if (button) {
    if (rotate) await page.keyboard.up('Shift');
  } else {
    if (rotate) await page.keyboard.up('Shift');
    await page.keyboard.up('Alt');
  }
  await waitForInteraction(page);
}

async function placePointOnTriangleVertex(page, id) {
  const candidate = await page.evaluate((id) => {
    const rect = document.getElementById('canvas').getBoundingClientRect(),
      existing = state.objects.filter((o) => o.type === 'point').map((o) => toScreen(resolve(o.id).point)),
      paths = screenPaths.get(id) || [];
    for (const [i, branch] of paths.entries())
      for (const [j, z] of branch.entries()) {
        const local = toScreen(z);
        if (local.x < 30 || local.y < 30 || local.x > rect.width - 30 || local.y > rect.height - 30) continue;
        if (existing.some((p) => Math.hypot(p.x - local.x, p.y - local.y) < 24)) continue;
        if (labelObjectAtScreenPoint(local)) continue;
        if (document.elementFromPoint(rect.left + local.x, rect.top + local.y)?.closest('#labelLayer')) continue;
        return { x: rect.left + local.x, y: rect.top + local.y, branch: i, vertex: j, z };
      }
    return null;
  }, id);
  assert(candidate, 'a visible tiling vertex is available for point placement');
  await page.click('[data-tool="point"]');
  await waitForInteraction(page);
  Object.assign(candidate, await page.evaluate((z) => {
    const p = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + p.x, y: rect.top + p.y };
  }, candidate.z));
  const covered = await page.evaluate((z) => {
    const local = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
    return !!labelObjectAtScreenPoint(local) ||
      !!document.elementFromPoint(rect.left + local.x, rect.top + local.y)?.closest('#labelLayer');
  }, candidate.z);
  if (covered) return placePointOnTriangleVertex(page, id);
  const preClick = await page.evaluate((z) => {
    const local = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
    return {
      local,
      object: objectAtScreenPoint(local),
      pick: pickAtScreenPoint(local),
      hit: document.elementFromPoint(rect.left + local.x, rect.top + local.y)?.outerHTML.slice(0, 220),
    };
  }, candidate.z);
  if (await page.evaluate(() => suppressRecentreClick)) {
    await page.mouse.click(candidate.x, candidate.y);
    await waitForInteraction(page);
  }
  const before = await page.evaluate(() => state.objects.map((o) => o.id));
  await page.mouse.click(candidate.x, candidate.y);
  await waitForInteraction(page);
  const pointId = await page.evaluate((before) => {
    const o = state.objects.find((x) => !before.includes(x.id) && x.type === 'point');
    return o?.id || null;
  }, before);
  const placementState = await page.evaluate((before) => ({
    tool,
    movePlaneActive,
    suppressRecentreClick,
    shapePlacement: shapePlacementEnabled(),
    dialog: Dialogs.isOpen(),
    instruction: document.getElementById('toolInstruction').textContent,
    created: state.objects.filter((x) => !before.includes(x.id)).map((x) => ({ id: x.id, type: x.type, mode: x.mode, parents: x.parents })),
  }), before);
  assert(pointId, `clicking the drawn vertex creates a point: ${JSON.stringify({ candidate, preClick, placementState })}`);
  const attached = await page.evaluate(({ pointId, id, z }) => {
    const expected = toScreen(z), actual = toScreen(resolve(pointId).point);
    return {
      parent: objectById(pointId).parents[0] === id,
      error: H.dist(resolve(pointId).point, z),
      screenError: Math.hypot(expected.x - actual.x, expected.y - actual.y),
    };
  }, { pointId, id, z: candidate.z });
  assert(attached.parent && attached.screenError < 0.02, `point snaps to the displayed tiling vertex: ${JSON.stringify(attached)}`);
  return { pointId, branch: candidate.branch, vertex: candidate.vertex };
}

async function checkVertexAttachment(page, id, attachment, label) {
  const error = await page.evaluate(({ id, attachment }) => {
    const z = screenPaths.get(id)[attachment.branch][attachment.vertex],
      expected = toScreen(z),
      actual = toScreen(resolve(attachment.pointId).point);
    return Math.hypot(expected.x - actual.x, expected.y - actual.y);
  }, { id, attachment });
  assert(error < 0.02, `${label}: vertex and attached point differ by ${error} px`);
}

async function checkTriangleExports(page, id, name, compile = true) {
  const result = await page.evaluate((id) => {
    const world = worldResult(resolve(id)).tiling.triangles[0].points,
      expected = tilingSides(world, state.view.model),
      item = exportItems().find((x) => x.id === id + '-triangle-0');
    let sideError = 0;
    for (let i = 0; i < expected.length; i++)
      for (const key of ['a', 'b']) sideError = Math.max(sideError, H.dist(expected[i][key], item.sides[i][key]));
    const expectedD = tilingPathD(expected, true),
      svg = exportSVG(),
      doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
      svgPaths = [...doc.querySelectorAll('path')];
    return {
      sideError,
      svgMatch: svgPaths.some((e) => (e.getAttribute('d') || '').includes(expectedD)),
      parserError: !!doc.querySelector('parsererror'),
      tex: makeTikZSources({ output: 'standalone', macros: 'inline', size: 'natural', boundary: true }).tex,
    };
  }, id);
  assert(result.sideError < 1e-9, `${name}: canvas and TikZ side error ${result.sideError}`);
  assert(!result.parserError && result.svgMatch, `${name}: SVG contains the transformed canvas tile`);
  if (compile && !name.includes('-halfplane')) compileTikzSvg(name, result.tex);
}

async function dragTriangleCentreHandle(page, id) {
  const centreId = await page.evaluate((id) => objectById(id).parents[0], id);
  const handle = page.locator(`[data-helper-handle="${centreId}"]`);
  assert(await handle.count() === 1, 'the selected tiling exposes its centre handle');
  const at = await handle.evaluate((e) => {
    const rect = document.getElementById('canvas').getBoundingClientRect();
    return { x: rect.left + Number(e.getAttribute('cx')), y: rect.top + Number(e.getAttribute('cy')) };
  });
  const before = await page.evaluate((id) => resolve(id).point, centreId);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 14, at.y + 9, { steps: 5 });
  await page.mouse.up();
  await waitForInteraction(page);
  const moved = await page.evaluate(({ centreId, before }) => H.dist(resolve(centreId).point, before), { centreId, before });
  assert(moved > 1e-4, `centre handle drag moves the tiling centre: ${moved}`);
}

test('157.22 moving and rotating the plane keeps triangle tilings, picking and exports together', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [p, q, r] of [[2, 3, 7], [2, 4, 5]]) {
      for (const model of ['disk', 'halfplane', 'band', 'klein']) {
        const label = `(${p},${q},${r})/${model}`;
        await newScene(page);
        await page.click(`[data-model="${model}"]`);
        await settleView(page);
        const id = await placeDefaultTriangleTiling(page, p, q, r);
        await page.click('[data-tool="point"]');
        await clickModel(page, H.C());
        await dragPlane157(page, true);
        await checkTriangleMotion(page, id, `${label}/Move plane`);
        const centreError = await page.evaluate((id) => {
          const o = objectById(id), centre = resolve(o.parents[0]).point,
            point = state.objects.find((x) => x.type === 'point' && H.dist(resolve(x.id).point, H.C()) < 1e-9);
          const a = toScreen(centre), b = toScreen(resolve(point.id).point);
          return Math.hypot(a.x - b.x, a.y - b.y);
        }, id);
        assert(centreError < 0.02, `${label}/Move plane: centre point and tiling centre stay together`);
        await checkTriangleExports(page, id, `157-22-${p}-${q}-${r}-${model}-move`);
        const attachment = await placePointOnTriangleVertex(page, id);
        await dragPlane157(page, false);
        await checkTriangleMotion(page, id, `${label}/Alt-drag`);
        await checkVertexAttachment(page, id, attachment, `${label}/Alt-drag`);
        await checkTriangleExports(page, id, `157-22-${p}-${q}-${r}-${model}-alt`, false);
        await page.keyboard.press('Control+z');
        await waitForInteraction(page);
        await dragPlane157(page, true, true);
        await checkTriangleMotion(page, id, `${label}/rotation`);
        await checkVertexAttachment(page, id, attachment, `${label}/rotation`);
        await checkTriangleExports(page, id, `157-22-${p}-${q}-${r}-${model}`);

        await page.click('[data-tool="select"]');
        await waitForInteraction(page);
        await settleView(page);
        await page.evaluate(() => window.scrollTo({ top: 0, left: 0 }));
        const tile = await triangleScreenPoint(page, id);
        const picking = await page.evaluate(({ id, local }) => ({
          object: objectAtScreenPoint(local),
          tile: tilingTileAtPoint(id, local),
          local,
          view: state.view,
          motion: state.view.motion,
        }), { id, local: tile.local });
        picking.samples = tile.samples;
        assert(picking.object === id && !!picking.tile, `${label}: picking finds the displayed tile interior: ${JSON.stringify(picking)}`);
        await page.mouse.move(tile.x, tile.y);
        await waitForInteraction(page);
        const clickTile = await page.evaluate(({ z, tileIndex }) => {
          const local = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
          return { x: rect.left + local.x, y: rect.top + local.y, local, tileIndex, z };
        }, tile);
        await page.evaluate(() => {
          window.__15722down = null;
          document.getElementById('canvas').addEventListener('pointerdown', (ev) => {
            window.__15722down = { local: pointerPos(ev), pick: pickAtScreenPoint(pointerPos(ev)) };
          }, { once: true });
        });
        await page.mouse.click(clickTile.x, clickTile.y);
        await waitForInteraction(page);
        const selectedState = await page.evaluate(({ id, local, x, y }) => ({
          selected: [...selected],
          pick: pickAtScreenPoint(local),
          object: objectAtScreenPoint(local),
          hit: document.elementFromPoint(x, y)?.outerHTML.slice(0, 180),
          down: window.__15722down,
          wanted: { x, y, local },
        }), { id, local: clickTile.local, x: clickTile.x, y: clickTile.y });
        assert(selectedState.selected.includes(id), `${label}: clicking the displayed tile selects it: ${JSON.stringify(selectedState)}`);
        const centreBefore = await page.evaluate((id) => resolve(objectById(id).parents[0]).point, id),
          dragTile = await page.evaluate(({ z, tileIndex }) => {
            const local = toScreen(z), rect = document.getElementById('canvas').getBoundingClientRect();
            return { x: rect.left + local.x, y: rect.top + local.y, local, tileIndex, z };
          }, clickTile);
        await page.mouse.move(dragTile.x, dragTile.y);
        await page.mouse.down();
        await page.mouse.move(dragTile.x + 18, dragTile.y - 11, { steps: 5 });
        await page.mouse.up();
        await waitForInteraction(page);
        assert(await page.evaluate(({ id, before }) => H.dist(resolve(objectById(id).parents[0]).point, before) > 1e-4, { id, before: centreBefore }), `${label}: dragging the displayed tile moves its centre`);
        await checkTriangleMotion(page, id, `${label}/body drag`);
        await dragTriangleCentreHandle(page, id);
        await checkTriangleMotion(page, id, `${label}/centre handle`);

        await page.click('[data-tool="tiling"]');
        await page.click('#tilingTrianglesMode');
        await waitForInteraction(page);
        const ghost = await page.evaluate(() => {
          const preview = previewShapeAtCentre(),
            expected = tilingGhostPathD(worldResult(preview.result).tiling, 'triangleTiling'),
            actual = document.querySelector('[data-placement-ghost="tiling"] path')?.getAttribute('d');
          return { expected, actual };
        });
        assert(ghost.actual === ghost.expected, `${label}: placement ghost follows the moved plane`);
        const origin = await page.evaluate(() => {
          const p = toScreen(H.C()), rect = document.getElementById('canvas').getBoundingClientRect();
          return { x: rect.left + p.x, y: rect.top + p.y };
        });
        if (await page.evaluate(() => suppressRecentreClick)) {
          await page.mouse.click(origin.x, origin.y);
          await waitForInteraction(page);
        }
        await page.mouse.click(origin.x, origin.y);
        await page.waitForFunction(() => state.objects.filter((o) => o.type === 'triangleTiling').length === 2);
        await waitForInteraction(page);
        const placed = await page.evaluate(() => state.objects.filter((o) => o.type === 'triangleTiling').at(-1).id);
        await checkTriangleMotion(page, placed, `${label}/placement click`);
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 900000, exclusive: true });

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

test('157.13 outside-disk Alt+drag clamps translation and rotation endpoints', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1400, height: 900 } });
  try {
    for (const [start, end, rotate] of [
      [H.C(-1.3, -0.4), H.C(1.2, 0.3), false],
      [H.C(-1.3, -0.4), H.C(0.3, 0.2), false],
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
      assert(result.finite && result.objects === result.expectedObjects, `${rotate ? 'rotation' : 'translation'} stays finite and creates no objects`);
      assert(result.error < 0.02, `${rotate ? 'rotation' : 'translation'} uses clamped endpoints: ${JSON.stringify(result)}`);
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
    assert(reversed && reversed.name === 'd(endpoint 2 of geodesic o4,endpoint 1 of geodesic o4)', `reversed endpoint names: ${JSON.stringify(rows)}`);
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
    assert(JSON.stringify(crossed.slice(0, 3)) === JSON.stringify(['2/25', '151/50', '173/100']), `crossed preset floats: ${JSON.stringify(crossed)}`);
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
      else {
        assert(ranges.ys.every((y) => y >= 0 && y <= ranges.h), `band horizontal boundaries are clipped: ${JSON.stringify(ranges)}`);
        assert(ranges.xs.every((x) => x >= 0 && x <= ranges.w), `band real-axis endpoints are clipped: ${JSON.stringify(ranges)}`);
      }
    }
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
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, { timeoutMs: 300000, exclusive: true });
