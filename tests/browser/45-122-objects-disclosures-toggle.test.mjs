import { round137UseCoronas } from '../lib/harness.mjs';
import { C, H, assert, close, context, fs, path, round104SettleView, spawnSync, test, testDirectory, testFile, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { round107Launch } from './45-105-one-tiling-button.test.mjs';
import { round122ClickModel, round122ClickObject, round122NoPreview } from './45-120-helper-geodesics-select.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { round119CanvasPoint } from './45-118b-letter-f-has.test.mjs';
import { round118Place } from './45-116-reflex-labels-sector.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Round 122 Objects disclosures toggle by click, Enter and Space and reset with the scene', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('button.tool[data-tool="point"]');
    await round122ClickModel(page, H.C(-0.15, 0.1));
    await round122ClickModel(page, H.C(0.2, 0.15));
    await page.click('button.tool[data-tool="select"]');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+g');
    await page.click('#tab-objects');
    const summary = page.locator('#objectList details.obj-group > summary').first();
    const state = (expected, message) =>
      waitForState(
        page,
        (expected) =>
          document.querySelector('#objectList details.obj-group > summary')?.parentElement.open ===
          expected,
        expected,
        message,
        () => document.querySelector('#objectList details.obj-group > summary')?.parentElement.open
      );
    await state(true, 'new group starts expanded');
    await summary.click({ position: { x: 8, y: 8 } });
    await state(false, 'mouse click collapses');
    await summary.focus();
    await page.keyboard.press('Enter');
    await state(true, 'Enter expands');
    await page.keyboard.press('Space');
    await state(false, 'Space collapses');
    await page.evaluate(() => updateObjectList());
    await state(false, 'collapsed state survives rendering the current scene');
    const saved = await page.evaluate(() => saveText());
    await page.evaluate((scene) => loadScene(scene), saved);
    await page.click('#tab-objects');
    await state(true, 'reset map starts reopened after scene load');
    await summary.click({ position: { x: 8, y: 8 } });
    await state(false, 'the newly loaded disclosure is also clickable');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 122 polygon angle rows identify vertices and highlight the chosen vertex', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
    });
    await page.click('button.tool[data-tool="point"]');
    await round122ClickModel(page, H.C(-0.6, 0.5));
    await round122ClickModel(page, H.C(-0.35, 0.55));
    await page.click('button.tool[data-tool="measure"]');
    await round122ClickModel(page, H.C(-0.6, 0.5));
    await round122ClickModel(page, H.C(-0.35, 0.55));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => state.objects.some((o) => o.type === 'measure'));
    const preserved = await page.evaluate(() =>
      measureText(
        state.objects.find((o) => o.type === 'measure'),
        measureData(state.objects.find((o) => o.type === 'measure'))
      )
    );
    await page.click('button.tool[data-tool="polygon"]');
    await round122ClickModel(page, H.C(-0.3, -0.2));
    await round122ClickModel(page, H.C(0.25, -0.15));
    const third = await round119CanvasPoint(page, H.C(0.05, 0.3));
    await page.mouse.click(third.x, third.y);
    await page.keyboard.press('Enter');
    await waitForInteraction(page);
    const polygon = await page.evaluate(() => state.objects.find((o) => o.type === 'polygon').id);
    const inside = await round119CanvasPoint(page, H.C(0, -1 / 60));
    await page.evaluate(
      ({ x, y }) =>
        openCanvasContextMenu({
          clientX: x,
          clientY: y,
          button: 2,
          preventDefault() {},
          stopPropagation() {},
        }),
      inside
    );
    await page.locator('[data-ctx="polygon-all-angles"]').click();
    await page.click('#tab-measurements');
    await waitForState(
      page,
      () => document.querySelectorAll('#measureList .mrow').length === 4,
      null,
      'two labelled-point distance plus three polygon angles',
      () => ({
        count: document.querySelectorAll('#measureList .mrow').length,
        text: document.getElementById('measureList').textContent,
      })
    );
    const rows = page.locator('#measureList .mrow');
    const measures = await page.evaluate(
      (polygon) =>
        state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => ({
            id: o.id,
            name: measurementName(measureData(o).kind, measureData(o).labels),
            value: measureData(o).value,
            parents: o.parents,
            angle:
              o.parents[0] === polygon ||
              (objectById(polygon).parents.includes(o.parents[0]) && o.parents.length === 3),
            items:
              o.parents.length === 3
                ? annotationItems(o, 'disk', true)
                    .filter((item) => item.kind === 'label')
                    .map((item) => item.text)
                : [],
          })),
      polygon
    );
    assert(
      /d\(A,B\)/.test(preserved),
      'ordinary point labels retain their mathematical names: ' + preserved
    );
    const angles = measures.filter((m) => m.angle);
    const expected = await page.evaluate((id) => H.polygonAngles(resolve(id).points), polygon);
    assert(
      angles.length === 3 && angles.every((m) => /^∠ vertex [123] of /.test(m.name)),
      'each angle name identifies its defining vertex: ' + JSON.stringify(measures)
    );
    const rowText = await rows.evaluateAll((rows) => rows.map((row) => row.textContent).join(' '));
    assert(!/P;P,P|∠\(P;/.test(rowText), 'there is no repeated unnamed P placeholder');
    for (const m of angles) {
      assert(
        m.items.length === 1 && !m.items[0].includes('vertex') && !m.items[0].includes('∠'),
        'unnamed helpers leave only the numeric value on the figure: ' + JSON.stringify(m.items)
      );
      await page.click('#tab-measurements');
      await page.locator(`[data-measure="${m.id}"]`).click({ position: { x: 8, y: 8 } });
      await waitForInteraction(page);
      await waitForState(
        page,
        ({ id, vertex }) =>
          selected.size === 1 &&
          selected.has(id) &&
          !!document.querySelector(
            `[data-highlight-for="${vertex}"] [data-highlight-kind="point-halo"]`
          ),
        { id: m.id, vertex: m.parents[1] },
        'each selected row highlights its own vertex',
        ({ id, vertex }) => ({
          selection: [...selected],
          expected: id,
          halo: !!document.querySelector(
            `[data-highlight-for="${vertex}"] [data-highlight-kind="point-halo"]`
          ),
        })
      );
      const expectedIndex = await page.evaluate(
        ({ polygon, parents }) => objectById(polygon).parents.indexOf(parents[1]),
        { polygon, parents: m.parents }
      );
      assert(
        Math.abs(m.value - expected[expectedIndex]) < 1e-11,
        'angle preserves the true polygon value'
      );
    }
    const paper = await page.evaluate(() => exportTikZ());
    assert(
      !paper.includes('P;P,P') && !paper.includes('vertex 1 of'),
      'TikZ likewise omits fake repeated names and unreadable generated object names'
    );
    fs.mkdirSync(testDirectory('round122-print'), { recursive: true });
    await page.click('#tab-measurements');
    await waitForInteraction(page);
    await page.locator('#panel-measurements').screenshot({
      path: testFile('round122', 'polygon-angle-rows.jpeg'),
      type: 'jpeg',
      quality: 85,
    });
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 122 Ctrl+P prints only the figure on one A4 page', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.addInitScript(() => {
      window.__nativePrintCalls = 0;
      window.print = () => {
        window.__nativePrintCalls++;
      };
    });
    await page.reload();
    await page.waitForFunction(() => window.HyperFig?.state);
    await page.evaluate(() => document.fonts.ready);
    await page.setViewportSize({ width: 1440, height: 900 });
    await round104SettleView(page);
    await round118Place(page, 'stick');
    await page.keyboard.press('Control+p');
    const frame = await page.waitForSelector('iframe', { state: 'attached', timeout: 3000 });
    // The iframe is attached before its srcdoc has loaded; wait for the figure inside it.
    await (await frame.contentFrame()).waitForSelector('svg', { state: 'attached', timeout: 3000 });
    const report = await frame.evaluate((node) => ({
      calls: window.__nativePrintCalls,
      frameCalls: node.contentWindow.__nativePrintCalls,
      srcdoc: node.srcdoc,
      aspect: (() => {
        const svg = node.contentDocument.querySelector('svg'),
          box = svg.getBoundingClientRect();
        return {
          source: svg.viewBox.baseVal.width / svg.viewBox.baseVal.height,
          actual: box.width / box.height,
        };
      })(),
    }));
    assert(
      Math.abs(report.aspect.source - report.aspect.actual) < 1e-4,
      'print scales the SVG without distortion: ' + JSON.stringify(report.aspect)
    );
    assert(
      report.calls === 0 && report.frameCalls === 1,
      'Ctrl+P invokes print on the cleaned figure iframe, not the editor'
    );
    assert(
      !report.srcdoc.includes('id="tools"') && !report.srcdoc.includes('id="side"'),
      'print document excludes the application chrome'
    );
    assert(
      !/data-(?:helper|edit)-handle|data-preview|data-selection-highlight/.test(report.srcdoc),
      'print SVG excludes helpers and transient drawing overlays'
    );
    const preview = await browser.newPage();
    await preview.setContent(report.srcdoc, { waitUntil: 'load' });
    const folder = testFile('round122', 'logs');
    fs.mkdirSync(folder, { recursive: true });
    const pdf = path.join(folder, 'print-after.pdf');
    await preview.pdf({
      path: pdf,
      format: 'A4',
      landscape: true,
      preferCSSPageSize: false,
      printBackground: true,
      margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    });
    const info = spawnSync('pdfinfo', [pdf], { encoding: 'utf8' }).stdout;
    assert(/^Pages:\s+1$/m.test(info), 'figure preview is a single A4 page: ' + info);
    const text = spawnSync('pdftotext', [pdf, '-'], { encoding: 'utf8' }).stdout;
    assert(
      !/HyperFig|Select|Objects|Isometries|Export/.test(text),
      'printed page contains no editor controls: ' + text
    );
    const png = path.join(folder, 'print-preview.png');
    const raster = spawnSync(
      'pdftocairo',
      ['-singlefile', '-scale-to', '1200', '-png', pdf, png.slice(0, -4)],
      { encoding: 'utf8' }
    );
    assert(raster.status === 0, raster.stderr);
    fs.mkdirSync(testDirectory('round122-print'), { recursive: true });
    const jpeg = await import('node:child_process').then(({ spawnSync }) =>
      spawnSync(
        'python3',
        [
          '-c',
          "from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert('RGB'); im.save(sys.argv[2], quality=85)",
          png,
          testFile('round122', 'print-preview-page.jpeg'),
        ],
        { encoding: 'utf8' }
      )
    );
    assert(jpeg.status === 0, jpeg.stderr);
    await preview.close();
    await page.emulateMedia({ media: 'print' });
    const appPdf = path.join(folder, 'print-main-app.pdf');
    await page.pdf({
      path: appPdf,
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    });
    const appInfo = spawnSync('pdfinfo', [appPdf], { encoding: 'utf8' }).stdout;
    const appText = spawnSync('pdftotext', [appPdf, '-'], { encoding: 'utf8' }).stdout;
    assert(
      /^Pages:\s+1$/m.test(appInfo),
      'the main-app print fallback is also one page: ' + appInfo
    );
    assert(
      !/HyperFig|Select|Objects|Isometries|Export/.test(appText),
      'the print stylesheet hides every editor control: ' + appText
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 122b grouped Reflect Rotate and Translate previews draw every member on one mouse move', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
    });
    await round104SettleView(page);
    await page.click('#menuBtn-insert');
    await page.click('#insertFigureMenu');
    await page.locator('[data-insert-figure="stick"]').click();
    await page.locator('#figureSize').fill('1');
    await page.locator('#figureSize').press('Tab');
    await round122ClickModel(page, H.C(-0.3, 0));
    await page.click('button.tool[data-tool="geodesic"]');
    await round122ClickModel(page, H.C(0.35, -0.65));
    await round122ClickModel(page, H.C(0.35, 0.65));
    const setup = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        member: group.parents.find((id) => objectById(id).type === 'segment'),
        axis: state.objects.find((o) => o.type === 'geodesic').id,
        saved: saveText(),
        paths: group.parents.filter((id) => objectById(id).visible).length,
        pointGhosts: group.parents.filter((id) => !objectById(id).visible).length,
      };
    });
    assert(setup.paths === 14, 'the fixture has 14 drawable limbs and head paths');
    fs.mkdirSync(testFile('round122b'), { recursive: true });
    for (const [mode, quantity] of [
      ['reflect', ''],
      ['rotate', 'pi/3'],
      ['translate', '0.4'],
    ]) {
      await page.evaluate((saved) => loadScene(saved), setup.saved);
      await waitForInteraction(page);
      const before = await page.evaluate(() => ({
        objects: state.objects.length,
        history: history.length,
      }));
      await page.click(`button.tool[data-tool="${mode}"]`);
      if (quantity) {
        await page.fill('#quantity', quantity);
        await page.locator('#quantity').press('Tab');
      }
      await round122ClickObject(page, setup.member, 20);
      const target =
        mode === 'rotate'
          ? await round119CanvasPoint(page, H.C(0, 0))
          : await page.evaluate((id) => {
              const z = samplesFor(resolve(id))[0][20],
                p = toScreen(z),
                r = document.getElementById('canvas').getBoundingClientRect();
              return { x: r.left + p.x, y: r.top + p.y };
            }, setup.axis);
      // Exactly one real mouse move onto the final target, with no wiggle or forced hover.
      await page.mouse.move(target.x, target.y);
      await waitForInteraction(page);
      const paths = page.locator(`[data-preview="${mode}"]`);
      const pathData = await paths.evaluateAll((nodes) =>
        nodes.map((node) => ({
          tag: node.tagName.toLowerCase(),
          dash: node.getAttribute('stroke-dasharray'),
          d: node.getAttribute('d'),
        }))
      );
      assert(
        (await page.evaluate(() => steps.length)) === 1,
        mode + ' is still waiting for its final click'
      );
      assert(
        pathData.length === setup.paths + setup.pointGhosts,
        mode + ' resolves each group member separately: ' + JSON.stringify(pathData)
      );
      const limbs = pathData.filter((p) => p.tag === 'path');
      assert(
        limbs.length === setup.paths &&
          limbs.every((p) => p.d && p.d.length > 100 && p.dash === '5 4'),
        mode +
          ' previews all 14 real dashed limbs and the head: ' +
          JSON.stringify({ limbs: limbs.length, pointGhosts: setup.pointGhosts })
      );
      const after = await page.evaluate(() => ({
        objects: state.objects.length,
        history: history.length,
      }));
      assert(
        after.objects === before.objects && after.history === before.history,
        mode + ' leaves scene and history unchanged'
      );
      await page.locator('#canvasWrap').screenshot({
        path: testFile('round122b', mode + '-preview.jpeg'),
        type: 'jpeg',
        quality: 85,
      });
      await page.keyboard.press('Escape');
      await round122NoPreview(page);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round122bAngleFixture(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    appSettings.helperPoints = 'hidden';
    HyperFig.syncUI();
    window.confirm = () => true;
  });
  await round104SettleView(page);
  await page.click('button.tool[data-tool="polygon"]');
  for (const z of [
    [0.1, -0.2],
    [0.65, -0.25],
    [0.4, 0.25],
  ])
    await round122ClickModel(page, H.C(...z));
  await page.keyboard.press('Enter');
  const inside = await round119CanvasPoint(page, H.C(0.35, -0.1));
  const polygon = await page.evaluate(() => state.objects.find((o) => o.type === 'polygon').id);
  await page.evaluate(({ inside, polygon }) => openContextMenu(inside.x, inside.y, [polygon]), {
    inside,
    polygon,
  });
  await page.locator('[data-ctx="polygon-all-angles"]').click();
  await page.click('button.tool[data-tool="geodesic"]');
  await round122ClickModel(page, H.C(-0.55, 0.1));
  await round122ClickModel(page, H.C(-0.05, 0.1));
  await page.click('button.tool[data-tool="measure"]');
  await round122ClickModel(page, H.C(-0.55, 0.1));
  await round122ClickModel(page, H.C(-0.05, 0.1));
  await page.keyboard.press('Enter');
  await page.selectOption('#measureMode', 'area');
  await round122ClickObject(page, polygon, 20);
  await page.click('#tab-measurements');
  if (await page.locator('.measure-name:not(:checked)').count())
    await page.locator('.measure-name:not(:checked)').first().check();
  await waitForInteraction(page);
  const firstAngle = await page.evaluate(
    () => state.objects.find((o) => o.type === 'measure' && measureData(o).kind === 'angle')?.id
  );
  assert(firstAngle, 'bulk polygon angles created a real measurement');
  await page.waitForSelector(`[data-measure="${firstAngle}"]`, { state: 'attached' });
  await page.locator(`[data-measure="${firstAngle}"]`).click({ position: { x: 8, y: 8 } });
  await page.evaluate(() => {
    window.prompt = () => '\\alpha';
    setLabelDialog();
  });
  await page.click('#tab-measurements');
  assert(
    (await page.evaluate(() => state.objects.filter((o) => o.show).length)) === 5,
    'three angles, one distance and one area measurement are shown'
  );
}

test('Round 122b unnamed annotation values never acquire a dangling equals in any export', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await round122bAngleFixture(page);
    for (const display of ['exact', 'decimal']) {
      for (const nameOn of [true, false]) {
        await page.click('#tab-settings');
        await page.selectOption('#valueLabels', display);
        await page.click('#tab-measurements');
        for (const checkbox of await page.locator('.measure-name').all())
          if ((await checkbox.isChecked()) !== nameOn) await checkbox.setChecked(nameOn);
        await waitForInteraction(page);
        const reports = await page.evaluate(() => {
          const measurements = state.objects.filter((o) => o.type === 'measure'),
            out = [];
          for (const target of measurements) {
            for (const o of measurements) o.show = o === target;
            commit();
            render();
            const d = measureData(target),
              label = annotationItems(target, 'disk', true).find((item) => item.kind === 'label'),
              svgLabel = annotationItems(target, 'disk', false).find(
                (item) => item.kind === 'label'
              );
            out.push({
              id: target.id,
              kind: d.kind,
              named: !!target.label,
              annotateName: target.annotateName,
              bare:
                !target.label &&
                target.parents.some(
                  (id) => objectById(id)?.type === 'point' && !objectById(id).label
                ),
              custom: measurementCustomLabel(target, d),
              label: label.text,
              screenTex: svgLabel.screenTex,
              result: measureResult(target),
              canvas: document.querySelector(`[data-measure-label="${target.id}"]`)?.textContent,
              svg: exportSVG(),
              editable: exportEditableSVG(),
              tex: exportTikZ(),
            });
          }
          for (const o of measurements) o.show = true;
          commit();
          return out;
        });
        for (const m of reports) {
          const context = JSON.stringify({
            display,
            nameOn,
            kind: m.kind,
            named: m.named,
            annotateName: m.annotateName,
            label: m.label,
            canvas: m.canvas,
          });
          const texts = [m.canvas, m.label, m.screenTex, m.svg, m.editable, m.tex];
          if (m.bare) {
            for (const text of texts)
              assert(
                text && !/(?:^|\s)=\s*-?(?:\d|\.\d|\\(?:frac|pi|infty))/.test(text),
                'unnamed helper is a bare value everywhere: ' + context
              );
            for (const text of [m.canvas, m.label, m.screenTex, m.result.tex])
              assert(
                text && !text.includes('='),
                'unnamed helper has no name/value presentation: ' + context
              );
          } else if (m.named && m.custom) {
            for (const text of [m.canvas, m.label, m.screenTex, m.svg, m.editable, m.tex]) {
              const alpha = text.includes('\\alpha') || text.includes('α'),
                exported = [m.svg, m.editable, m.tex].includes(text);
              assert(
                nameOn
                  ? alpha && text.includes('=')
                  : alpha &&
                      (!exported || !/(?:^|\s)=\s*-?(?:\d|\.\d|\\(?:frac|pi|infty))/.test(text)),
                'custom label follows the name switch in every output: ' + context
              );
            }
          }
          for (const text of [m.canvas, m.label, m.screenTex, m.svg, m.editable, m.tex])
            assert(!/^\s*=\s*/.test(text), 'no dangling equals starts the annotation: ' + context);
          if (
            (display === 'exact' && nameOn && m.kind === 'angle' && m.named) ||
            (display === 'decimal' && !nameOn && m.kind === 'distance' && m.bare)
          ) {
            const folder = testFile('round122b', 'logs');
            fs.mkdirSync(folder, { recursive: true });
            const source = path.join(
              folder,
              'annotation-' + display + '-' + nameOn + '-' + m.kind + '.tex'
            );
            fs.writeFileSync(source, m.tex);
            const compiled = spawnSync(
              'pdflatex',
              ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', folder, source],
              { encoding: 'utf8' }
            );
            assert(
              compiled.status === 0,
              'TikZ annotation export compiles: ' + compiled.stdout.slice(-6000)
            );
          }
        }
        console.log(
          'annotation-label matrix ' +
            display +
            ' / name=' +
            nameOn +
            ': ' +
            reports.length +
            ' measurements x 3 export formats'
        );
      }
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

export async function round124Settle(page) {
  await round104SettleView(page);
}

export async function round124Click(page, z) {
  await round104SettleView(page);
  const p = await round119CanvasPoint(page, z);
  await page.mouse.click(p.x, p.y);
  await waitForInteraction(page);
}

export async function round124ObjectClick(page, id, index = 20) {
  return round122ClickObject(page, id, index);
}

export async function round124TilingContext(page, id) {
  await page.evaluate((id) => {
    selected = new Set([id]);
    openContextMenu(700, 390, [id]);
  }, id);
  await page.waitForFunction(
    (id) => document.getElementById('contextMenu')?.dataset.for === id,
    id
  );
}

export async function round124ContextAction(page, parent, child) {
  await page.locator('.ctx-item', { hasText: parent }).first().click();
  if (child) await page.locator('.ctx-submenu .ctx-item', { hasText: child }).first().click();
  await waitForInteraction(page);
}

export async function round124Tiling(page, layers = 2) {
  await page.click('button.tool[data-tool="tiling"]');
  await page.click('#tilingTessellationMode');
  await page.fill('#tessP', '7');
  await page.fill('#tessQ', '3');
  await round137UseCoronas(page);
  await page.fill('#tessLayers', String(layers));
  await round124Click(page, H.C(0.1, 0.02));
  const id = await page.evaluate(() => state.objects.find((o) => o.type === 'tessellation').id);
  await round124TilingContext(page, id);
  return id;
}

export async function round124PixelFile(page, name, scale = 2) {
  const bytes = await page.evaluate(
    async (scale) =>
      Array.from(new Uint8Array(await (await exportPNG(scale, 'white')).blob.arrayBuffer())),
    scale
  );
  const target = testFile('round124', name + '.png');
  fs.writeFileSync(target, Buffer.from(bytes));
  return target;
}

export function round124ColourPixels(file) {
  const stats = spawnSync(
    'python3',
    [
      '-c',
      "from PIL import Image;import json,sys;im=Image.open(sys.argv[1]).convert('RGB');n=im.width*im.height;g=sum(b>r+30 for r,g,b in im.getdata());r=sum(r>b+30 for r,g,b in im.getdata());print(json.dumps({'blue':g,'red':r,'n':n}))",
      file,
    ],
    { encoding: 'utf8' }
  );
  assert(stats.status === 0, stats.stderr);
  return JSON.parse(stats.stdout);
}

test('Round 124 circle radius and formula validation protects inputs and every exporter', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
      window.confirm = () => true;
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await round124Settle(page);
    await page.click('button.tool[data-tool="circle"]');
    await page.fill('#quantity', '0.5');
    await page.locator('#quantity').press('Tab');
    await round124Click(page, H.C(0, 0));
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'circle').length)) === 1
    );
    for (const bad of ['0', '-1', 'pi/0']) {
      await page.fill('#quantity', bad);
      await page.locator('#quantity').evaluate((input) => {
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.locator('#quantity').press('Tab');
      const state = await page.evaluate(() => ({
        field: document.getElementById('quantity').value,
        hint: document.getElementById('toolInstruction').textContent,
        circles: state.objects.filter((o) => o.type === 'circle').length,
      }));
      assert(
        state.field === '0.5' && /positive and finite/.test(state.hint) && state.circles === 1,
        'invalid radius preserves the last valid value and circle: ' +
          JSON.stringify({ bad, state })
      );
      const rejection = await page.evaluate((bad) => {
        const input = document.getElementById('quantity'),
          saved = input.value;
        input.value = bad;
        try {
          exactQuantity(1, { positive: true, label: 'Circle radius' });
          return '';
        } catch (error) {
          return error.message;
        } finally {
          input.value = saved;
        }
      }, bad);
      assert(/positive and finite/.test(rejection), 'construction also rejects ' + bad);
      await round124Click(page, H.C(0.1, 0));
      const circles = await page.evaluate(() =>
        state.objects.filter((o) => o.type === 'circle').map((o) => val(o.radius))
      );
      assert(
        circles.length === 2 && circles.every((r) => Number.isFinite(r) && r > 0),
        bad + ' leaves the restored valid radius usable: ' + JSON.stringify(circles)
      );
      await page.keyboard.press('Control+z');
      assert(
        (await page.evaluate(() => state.objects.filter((o) => o.type === 'circle').length)) === 1,
        'the valid test circle is undone before the next invalid input'
      );
    }
    for (const [tool, quantity, expect] of [
      ['atDistance', 'pi/0', 'Distance'],
      ['atDistance', '-1', 'Distance'],
      ['translate', 'pi/0', 'Quantity'],
      ['rotate', 'pi/0', 'Quantity'],
    ]) {
      await page.click(`button.tool[data-tool="${tool}"]`);
      const before = await page.evaluate(() => state.objects.length),
        rejection = await page.evaluate(
          ({ quantity, positive, label }) => {
            const input = document.getElementById('quantity'),
              saved = input.value;
            input.value = quantity;
            try {
              exactQuantity(1, { positive, label });
              return '';
            } catch (error) {
              return error.message;
            } finally {
              input.value = saved;
            }
          },
          { quantity, positive: tool === 'atDistance', label: expect }
        );
      assert(
        rejection.includes(expect) && /finite|positive/.test(rejection),
        tool + ' construction rejects ' + quantity + ': ' + rejection
      );
      if (quantity.includes('/0')) {
        await page.fill('#quantity', quantity);
        await page.locator('#quantity').evaluate((input) => {
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        assert(
          /finite/.test(await page.locator('#toolInstruction').textContent()),
          tool + ' field change reports its non-finite value'
        );
      }
      assert(
        (await page.evaluate(() => state.objects.length)) === before,
        tool + ' commits nothing while rejecting ' + quantity
      );
    }
    await page.click('button.tool[data-tool="newIsometry"]');
    await page.locator('[data-iso-mode="matrix"]').click();
    await page.fill('#isoCreatorM0', 'pi/0');
    await page.click('#isoCreatorSave');
    await waitForInteraction(page);
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'isometry').length)) === 0,
      'non-finite matrix entry never saves a matrix isometry'
    );
    assert(
      (await page.locator('#isoCreatorError').textContent()).includes('finite'),
      'matrix error is visible and identifies a finite-value requirement'
    );
    const persistedMatrices = await page.evaluate(() => {
      const good = { a: { x: 1, y: 0 }, b: { x: 0, y: 0 }, c: { x: 0, y: 0 }, d: { x: 1, y: 0 } },
        bad = { ...good, a: { x: H.parseExpr('pi/0'), y: 0 } },
        check = (matrix) => {
          try {
            validateMatrixInput(matrix);
            return '';
          } catch (error) {
            return error.message;
          }
        };
      return {
        nested: check([
          [H.Num(1), H.Num(0)],
          [H.Num(0), H.Num(1)],
        ]),
        wrapped: check(good),
        nonfinite: check(bad),
      };
    });
    assert(
      !persistedMatrices.nested &&
        !persistedMatrices.wrapped &&
        /finite/.test(persistedMatrices.nonfinite),
      'export validation accepts both saved matrix shapes but rejects non-finite entries: ' +
        JSON.stringify(persistedMatrices)
    );
    await page.click('button.tool[data-tool="coordinateGrid"]');
    await page.fill('#gridN', '-1');
    await page.fill('#gridK', '2.5');
    await round124Click(page, H.C(0, 0));
    assert(
      (await page.evaluate(
        () => state.objects.filter((o) => o.type === 'coordinateGrid').length
      )) === 0,
      'negative or non-integer grid counts are rejected'
    );
    const gridFormulaError = await page.evaluate(() => {
      try {
        finiteNonnegativeInteger('pi/0', 'Count');
        return '';
      } catch (error) {
        return error.message;
      }
    });
    assert(/finite/.test(gridFormulaError), 'non-finite grid expressions are rejected');
    await page.click('button.tool[data-tool="polygon"]');
    await page.click('#polygonRegularMode');
    await page.fill('#regularPolygonSides', '3.5');
    const regularError = await page.locator('#toolInstruction').textContent();
    assert(
      regularError.includes('integer'),
      'regular polygon side count is an integer, not a rounded number'
    );
    await page.selectOption('#regularPolygonMode', 'angle');
    await page.fill('#regularPolygonAngle', 'pi/0');
    await round124Click(page, H.C(0, 0));
    assert(
      (await page.evaluate(() => state.objects.filter((o) => o.type === 'polygon').length)) === 0,
      'non-finite regular polygon angle cannot produce geometry'
    );
    const legacy = await page.evaluate(() => {
      const point = constructPoint(H.C(0.1, 0.1)),
        circle = newObject('circle', { parents: [point.id], radius: H.parseExpr('pi/0') });
      HyperFig.commit();
      const result = {};
      for (const fn of ['exportSVG', 'exportEditableSVG', 'exportTikZ']) {
        try {
          window[fn]();
          result[fn] = 'emitted';
        } catch (error) {
          result[fn] = error.message;
        }
      }
      return result;
    });
    for (const value of Object.values(legacy)) {
      assert(
        value !== 'emitted',
        'legacy non-finite values are not replaced by zero: ' + JSON.stringify(legacy)
      );
      assert(/finite|positive/.test(value), 'exporter explains the invalid value: ' + value);
    }
    const pngError = await page.evaluate(async () => {
      try {
        await exportPNG(1, 'white');
        return 'emitted';
      } catch (e) {
        return e.message;
      }
    });
    assert(/finite|positive/.test(pngError), 'PNG path has the same rejection: ' + pngError);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
