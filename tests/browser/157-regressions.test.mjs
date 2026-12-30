import { answerDialog, assert, clickModel, fs, H, launchPage, settleView, spawnSync, test, testDirectory, waitForInteraction } from '../lib/harness.mjs';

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
