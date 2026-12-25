import { C, H, assert, close, failed, fs, path, pathToFileURL, root, round104SettleView, spawnSync, test, testDirectory, testFile, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { round107Launch } from './45-105-one-tiling-button.test.mjs';
import { round124Click, round124ColourPixels, round124ContextAction, round124PixelFile, round124Settle, round124Tiling, round124TilingContext } from './45-122-objects-disclosures-toggle.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { round120NewScene } from './45-118b-letter-f-has.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { round118Place } from './45-116-reflex-labels-sector.test.mjs';
import { round122ClickModel, round122ClickObject } from './45-120-helper-geodesics-select.test.mjs';

test('Round 124 tiling overrides agree on canvas, SVG, editable SVG, PNG and TikZ', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const layers of [1, 2]) {
      const id = await round124Tiling(page, layers);
      const before = round124ColourPixels(await round124PixelFile(page, 'tiling-before-' + layers));
      await round124ContextAction(page, 'Fill', 'Palette 3');
      const after = round124ColourPixels(await round124PixelFile(page, 'tiling-palette-' + layers));
      assert(
        after.blue > before.blue,
        'Palette 3 visibly changes tile pixels: ' + JSON.stringify({ before, after })
      );
      await round124TilingContext(page, id);
      await round124ContextAction(page, 'Fill', 'light');
      const palette = await page.evaluate((id) => {
        const o = objectById(id),
          spec = tilingFirstFill(o);
        return { color: spec.color, opacity: spec.opacity, override: o.override };
      }, id);
      assert(
        palette.override.fill === 'light' &&
          palette.color === '#0000ff' &&
          Math.abs(palette.opacity - 0.16) < 1e-12,
        'Fill > light retains the chosen palette colour and opacity: ' + JSON.stringify(palette)
      );
      await round124TilingContext(page, id);
      await round124ContextAction(page, 'Fill', 'Palette 3');
      const exports = await page.evaluate((id) => {
        const o = objectById(id),
          spec = tilingFirstFill(o);
        return {
          spec,
          cells: [...document.querySelectorAll('.tiling-tile[data-tiling-fill="first"]')].map((e) =>
            e.getAttribute('fill')
          ),
          canvasOpacity: [
            ...document.querySelectorAll('.tiling-tile[data-tiling-fill="first"]'),
          ].map((e) => e.getAttribute('fill-opacity')),
          svg: exportSVG(),
          editable: exportEditableSVG(),
          tex: exportTikZ(),
        };
      }, id);
      assert(
        exports.cells.length === 1 && exports.cells.every((fill) => fill === '#0000ff'),
        'all tiles use the selected fill colour on the current canvas: ' + exports.cells.length
      );
      const svgChecks = await page.evaluate(
        ({ svg, editable, expectedTiles }) => {
          const result = {};
          for (const [kind, source] of [
            ['SVG', svg],
            ['editable SVG', editable],
          ]) {
            const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
              fills = [...doc.querySelectorAll('.tiling-tile[data-tiling-fill="first"]')],
              outlines = [...doc.querySelectorAll('.tiling-tile[data-tile-kind="regular"]')];
            result[kind] = {
              parserError: !!doc.querySelector('parsererror'),
              fillCount: fills.length,
              colours: fills.map((e) => e.getAttribute('fill')),
              opacities: fills.map((e) => e.getAttribute('fill-opacity')),
              outlineCount: outlines.length,
              outlineFills: outlines.map((e) => e.getAttribute('fill')),
              emptyPaths: fills.concat(outlines).filter((e) => !e.getAttribute('d')).length,
              expectedTiles,
            };
          }
          return result;
        },
        { svg: exports.svg, editable: exports.editable, expectedTiles: layers === 1 ? 1 : 8 }
      );
      for (const [kind, check] of Object.entries(svgChecks)) {
        assert(!check.parserError, kind + ' remains well formed');
        assert(
          check.fillCount === 1 &&
            check.outlineCount === 1 &&
            check.colours.every((fill) => fill === '#0000ff') &&
            check.opacities.every((opacity) => opacity === '0.16') &&
            check.outlineFills.every((fill) => fill === 'none') &&
            check.emptyPaths === 0,
          kind + ' preserves every palette fill and tile outline: ' + JSON.stringify(check)
        );
      }
      const tileFills = exports.tex.match(/\\fill\[blue,fill opacity=0\.16\]/g) || [],
        tileOutlines = exports.tex.match(/\\draw\[hypArcStyle,/g) || [],
        expectedTiles = layers === 1 ? 1 : 8;
      assert(
        tileFills.length === expectedTiles && tileOutlines.length === expectedTiles,
        'TikZ fills and outlines every tile with palette 3: ' +
          JSON.stringify({ fills: tileFills.length, outlines: tileOutlines.length, expectedTiles })
      );
      const texFile = testFile('round124', 'tiling-' + layers + '.tex');
      fs.writeFileSync(texFile, exports.tex);
      const compile = spawnSync(
        'pdflatex',
        [
          '-interaction=nonstopmode',
          '-halt-on-error',
          '-output-directory',
          path.dirname(texFile),
          texFile,
        ],
        { encoding: 'utf8' }
      );
      assert(compile.status === 0, 'tiling TikZ compiles: ' + compile.stdout.slice(-4000));
      const png = round124ColourPixels(await round124PixelFile(page, 'tiling-combined-' + layers));
      assert(png.blue > 0, 'PNG includes the visible palette fill: ' + JSON.stringify(png));
      await page.click('#tab-objects');
      const row = page.locator('#objectList .obj[data-id="' + id + '"]').first();
      assert(
        (await row.count()) === 1,
        'Objects lists the complete tiling for whole-object styling'
      );
      await row.click();
      await page.waitForFunction((id) => selected.has(id), id);
      await page.click('#tab-selection');
      await page.selectOption('#ovFill', 'light');
      await page.locator('#ovFillColor').evaluate((input) => {
        input.value = '#ff0000';
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const red = await page.evaluate((id) => tilingFirstFill(objectById(id)).color, id);
      assert(red === '#ff0000', 'Selection Fill and Colour apply to the whole tiling');
      const whole = await page.evaluate(() => exportTikZ());
      assert(whole.includes('fill[red,fill opacity=0.16]'), 'TikZ uses the whole-tiling red fill');
      const redPixels = round124ColourPixels(
        await round124PixelFile(page, 'tiling-selection-red-' + layers)
      );
      assert(
        redPixels.red > 0,
        'PNG contains the whole-tiling Selection red: ' + JSON.stringify(redPixels)
      );
      await round120NewScene(page);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 124 ideal and mixed polygon angle names follow true vertex IDs and row changes', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [config, positions] of [
      [
        'ideal',
        [
          { x: 0, y: 1 },
          { x: -0.866025403784, y: -0.5 },
          { x: 0.866025403784, y: -0.5 },
        ],
      ],
      [
        'mixed',
        [
          { x: -1, y: 0 },
          { x: 0.1, y: 0 },
          { x: 0, y: 1 },
        ],
      ],
    ]) {
      await page.click('button.tool[data-tool="polygon"]');
      for (const z of positions) await round124Click(page, z);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => state.objects.some((o) => o.type === 'polygon'));
      const id = await page.evaluate(() => state.objects.find((o) => o.type === 'polygon').id);
      await page.evaluate((id) => openContextMenu(700, 400, [id]), id);
      await page.locator('[data-ctx="polygon-all-angles"]').click();
      await page.click('#tab-measurements');
      const names = await page.evaluate(() =>
        state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => measurementName(measureData(o).kind, measureData(o).labels))
      );
      assert(
        JSON.stringify(names) ===
          JSON.stringify([1, 2, 3].map((i) => `∠ vertex ${i} of polygon o4`)),
        config + ' uses 1,2,3 rather than repeating a boundary vertex: ' + JSON.stringify(names)
      );
      const ids = await page.evaluate(() =>
        state.objects.filter((o) => o.type === 'measure').map((o) => o.id)
      );
      await page.evaluate((ids) => openContextMenu(700, 400, ids), ids);
      await page.locator('[data-ctx="send-back"]').click();
      await page.click('#tab-measurements');
      await page.waitForFunction(() => !renderQueued && !renderDirty && !centreAnimation);
      const reordered = await page.evaluate(() =>
        state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => measurementName(measureData(o).kind, measureData(o).labels))
      );
      assert(
        JSON.stringify(reordered) === JSON.stringify(names),
        'reordering does not change vertex names'
      );
      await page.locator(`[data-measure="${ids[1]}"] .measure-del`).click();
      const remaining = await page.evaluate(() =>
        state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => measurementName(measureData(o).kind, measureData(o).labels))
      );
      assert(
        remaining.length === 2 && new Set(remaining).size === 2,
        'deleting a row does not change other vertex names: ' + JSON.stringify(remaining)
      );
      await round120NewScene(page);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 124 helper-only autosave does not offer empty restoration', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
    });
    await page.click('button.tool[data-tool="circle"]');
    await round124Click(page, H.C(0, 0));
    assert((await page.evaluate(() => autosaveSceneIsMeaningful({ scene: saveText() }))) === false);
    await page.evaluate(() => flushAutosave());
    await page.reload();
    await page.waitForFunction(() => window.HyperFig?.state);
    await page.waitForFunction(() => !document.getElementById('contextMenu'));
    assert(
      (await page.locator('#autosaveBanner').isVisible()) === false,
      'a hidden centre helper is not offered as a recoverable drawing'
    );
    assert((await page.evaluate(() => restorePending)) === null, 'nothing pending for Restore');
    await page.evaluate(() => constructPoint(H.C(0.1, 0.1)));
    await page.evaluate(() => HyperFig.commit());
    await page.evaluate(() => flushAutosave());
    await page.reload();
    await page.waitForFunction(() => window.HyperFig?.state);
    await page.waitForFunction(() => !document.getElementById('autosaveBanner').hidden);
    assert(true, 'an actual visible object remains restorable');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 124 generated documentation has no placeholders and rejects injected ones', async () => {
  const committed = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    readable = committed
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ');
  assert(
    !/(?<![A-Za-z0-9_=])(?:undefined|null|NaN)\b/i.test(readable),
    'committed documentation has no placeholder literals'
  );
  assert(
    readable.includes('Show all interior angles'),
    'Quick start names the polygon angle action'
  );
  const folder = testDirectory('round124-docs'),
    generated = path.join(folder, 'docs.html'),
    generatorPath = path.join(root, 'scripts', 'generate-docs.mjs'),
    appPath = path.join(root, 'hyperfig.html'),
    normal = spawnSync(process.execPath, [generatorPath, appPath, generated], {
      cwd: root,
      encoding: 'utf8',
    });
  assert(
    normal.status === 0,
    'documentation builds without a local package cache: ' + normal.stderr
  );
  assert(
    fs.readFileSync(generated, 'utf8') === committed,
    'generator output is deterministic with the committed offline KaTeX bundle'
  );
  let source = fs.readFileSync(generatorPath, 'utf8');
  for (const module of ['docs-math.mjs', 'docs-katex.mjs'])
    source = source.replace(
      `from './${module}'`,
      `from ${JSON.stringify(pathToFileURL(path.join(root, 'scripts', module)).href)}`
    );
  assert(
    source.includes('Generated documentation contains placeholder text'),
    'the generator has the guard'
  );
  const injected = source.replace(
    'function section(id, title, body) {',
    'notes.segment = undefined;\nHINTS.segment = undefined;\nfunction section(id, title, body) {'
  );
  assert(injected !== source, 'negative validation fixture injects a missing note');
  const script = path.join(folder, 'generate-docs-invalid-run.mjs');
  fs.writeFileSync(script, injected);
  const failed = spawnSync(
    process.execPath,
    [script, appPath, path.join(folder, 'invalid-docs.html')],
    {
      cwd: root,
      encoding: 'utf8',
    }
  );
  assert(
    failed.status !== 0 && failed.stderr.includes('placeholder text'),
    'placeholder regeneration fails: ' + failed.stderr + failed.stdout
  );
});

test('Round 124 finite horocycle label follows its point in all four models', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await round124Settle(page);
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
      window.confirm = () => true;
    });
    await page.click('button.tool[data-tool="point"]');
    await round124Click(page, H.C(0, 0));
    await page.click('button.tool[data-tool="horocycle"]');
    await round124Click(page, H.C(1, 0));
    await round124Click(page, H.C(0, 0));
    const id = await page.evaluate(
      () => state.objects.find((o) => o.type === 'point' && o.label).id
    );
    for (const model of ['disk', 'halfplane', 'band', 'klein']) {
      await page.click(`[data-model="${model}"]`);
      await round124Settle(page);
      const label = await page.locator(`.tex-object-label[data-id="${id}"]`);
      assert(
        (await label.count()) === 1 && (await label.isVisible()),
        model + ' keeps the finite point label visible'
      );
      assert((await label.textContent()) === 'A', model + ' preserves the point label text');
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 124 HyperTrig direct Gram construction supplies identities', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.waitForFunction(() => window.GTRIPage?.state());
    await page.locator('[data-vertex-mode="0"][data-mode="I"]').click();
    await page.locator('[data-vertex-mode="1"][data-mode="U"]').click();
    await page.locator('[data-vertex-mode="2"][data-mode="U"]').click();
    await page.fill('#q0', '0');
    await page.fill('#q1', '1');
    await page.fill('#q2', '1.2');
    await page.click('#solveBtn');
    await page.waitForFunction(() =>
      window.GTRIPage.state().status.includes('direct Gram construction')
    );
    const identities = await page.locator('#identities .identity').allTextContents();
    assert(
      identities.some((text) => /cosh a/.test(text) && /sinh β.*sinh γ/.test(text)),
      'direct Gram shows a cosine identity: ' + JSON.stringify(identities)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 124 transformed-copy names are live panel-only descriptions', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
      window.confirm = () => true;
    });
    await round104SettleView(page);
    await round118Place(page, 'stick');
    const setup = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        source: group.id,
        member: group.parents.find((id) => objectById(id).type === 'segment'),
      };
    });
    const setLabel = async (id, text) => {
      await page.click('button.tool[data-tool="select"]');
      await round122ClickObject(page, id, 32);
      const input = page
        .locator('#inspector label')
        .filter({ hasText: 'Label' })
        .locator('input')
        .first();
      assert(await input.isVisible(), 'the target has a visible Label editor');
      await input.fill(text);
      await input.press('Tab');
      await waitForInteraction(page);
    };
    await page.click('button.tool[data-tool="geodesic"]');
    await round122ClickModel(page, H.C(-0.65, 0));
    await round122ClickModel(page, H.C(0.65, 0));
    const mirror = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'geodesic').at(-1).id
    );
    await setLabel(mirror, 'g');
    await page.click('button.tool[data-tool="reflect"]');
    await round122ClickObject(page, setup.member, 20);
    await round122ClickObject(page, mirror, 24);
    await page.waitForFunction(
      (source) => state.objects.filter((o) => o.sourceGroup === source).length === 1,
      setup.source
    );
    await page.click('button.tool[data-tool="point"]');
    await round122ClickModel(page, H.C(0.55, 0.45));
    const centre = await page.evaluate(
      () =>
        state.objects.filter((o) => o.type === 'point' && o.visible && !o.parents.length).at(-1).id
    );
    await setLabel(centre, 'C');
    await page.click('button.tool[data-tool="rotate"]');
    await page.fill('#quantity', 'pi/5');
    await page.locator('#quantity').press('Tab');
    await round122ClickObject(page, setup.member, 20);
    await round122ClickObject(page, centre);
    await page.waitForFunction(
      (source) => state.objects.filter((o) => o.sourceGroup === source).length === 2,
      setup.source
    );
    const copies = await page.evaluate((source) => {
      const groups = state.objects.filter((o) => o.sourceGroup === source);
      return Object.fromEntries(
        groups.map((group) => {
          const image = group.parents.map(objectById).find((o) => o.type === 'image');
          return [image.mode, { group: group.id, member: image.id, label: group.label }];
        })
      );
    }, setup.source);
    assert(
      copies.reflect?.label === 'Stick figure′' && copies.rotate?.label === 'Stick figure′',
      'the drawing labels retain their original prime-only names'
    );
    await page.click('#tab-objects');
    const objectRows = await page.locator('#objectList .obj-group summary').allTextContents();
    for (const expected of [
      'Stick figure′ — reflection in g',
      'Stick figure′ — rotation about C by π/5',
    ])
      assert(
        objectRows.some((text) => text.includes(expected)),
        'Objects distinguishes the two copies: ' + JSON.stringify(objectRows)
      );
    for (const [mode, expected] of [
      ['reflect', 'Stick figure′ — reflection in g'],
      ['rotate', 'Stick figure′ — rotation about C by π/5'],
    ]) {
      const button = page.locator(
        `#objectList [data-object-id="${copies[mode].group}"][data-icon-action="visibility"]`
      );
      assert(
        (await button.getAttribute('aria-label')).includes(expected),
        mode + ' row-button accessible name includes the transformation'
      );
    }
    for (const [mode, expected] of [
      ['reflect', 'Stick figure′ — reflection in g'],
      ['rotate', 'Stick figure′ — rotation about C by π/5'],
    ]) {
      await page.locator(`#objectList .obj[data-id="${copies[mode].member}"]`).click();
      await page.click('#tab-group');
      assert(
        (await page.locator('#figureGroupInfo h3').textContent()) === expected,
        'Group tab shows the same transformation-aware name'
      );
      await page.click('#tab-objects');
    }
    await setLabel(mirror, 'h');
    await setLabel(centre, 'B');
    await page.click('#tab-objects');
    const renamed = await page.locator('#objectList .obj-group summary').allTextContents();
    for (const expected of [
      'Stick figure′ — reflection in h',
      'Stick figure′ — rotation about B by π/5',
    ])
      assert(
        renamed.some((text) => text.includes(expected)),
        'reference renames update the panel without changing geometry labels: ' +
          JSON.stringify(renamed)
      );
    const exported = await page.evaluate(() => ({
      json: saveText(),
      svg: exportEditableSVG(),
      tex: exportTikZ(),
      canvas: document.getElementById('canvas').outerHTML,
    }));
    for (const [kind, text] of Object.entries(exported))
      assert(
        !text.includes('Stick figure′ —') && !text.includes('reflection in h'),
        kind + ' contains drawing data and labels, not panel-only descriptions'
      );
    await page.evaluate((json) => loadScene(json), exported.json);
    await page.click('#tab-objects');
    let rows = await page.locator('#objectList .obj-group summary').allTextContents();
    assert(
      rows.some((text) => text.includes('reflection in h')) &&
        rows.some((text) => text.includes('rotation about B by π/5')),
      'JSON restoration recomputes the descriptions from linked scene data'
    );
    await page.evaluate((svg) => openSceneText(svg, 'copies.svg'), exported.svg);
    await page.click('#tab-objects');
    rows = await page.locator('#objectList .obj-group summary').allTextContents();
    assert(
      rows.some((text) => text.includes('reflection in h')) &&
        rows.some((text) => text.includes('rotation about B by π/5')),
      'editable-SVG restoration also recomputes the descriptions'
    );
    await page.click('button.tool[data-tool="select"]');
    await round122ClickObject(page, centre);
    await page.click('button.tool[data-tool="reflect"]');
    await round122ClickObject(page, centre);
    await round122ClickObject(page, mirror, 24);
    await page.waitForFunction(
      (id) =>
        objectById(id)?.type === 'point' &&
        state.objects.some(
          (o) => o.sourceType === 'point' && o.mode === 'reflect' && o.parents[0] === id
        ),
      centre
    );
    const singleReflection = await page.evaluate(
      (id) =>
        state.objects.find(
          (o) => o.sourceType === 'point' && o.mode === 'reflect' && o.parents[0] === id
        ).id,
      centre
    );
    await page.click('#tab-objects');
    assert(
      (await page
        .locator(`#objectList .obj[data-id="${singleReflection}"] .name`)
        .textContent()) === 'B′ — reflection in h',
      'a single transformed object carries the description in Objects'
    );
    await page.click('button.tool[data-tool="select"]');
    await round122ClickObject(page, centre);
    await page.click('button.tool[data-tool="translate"]');
    await page.fill('#quantity', '0.8');
    await page.locator('#quantity').press('Tab');
    await round122ClickObject(page, centre);
    await round122ClickObject(page, mirror, 24);
    await page.waitForFunction(
      (id) =>
        state.objects.some(
          (o) => o.sourceType === 'point' && o.mode === 'translate' && o.parents[0] === id
        ),
      centre
    );
    const singleTranslation = await page.evaluate(
      (id) =>
        state.objects.find(
          (o) => o.sourceType === 'point' && o.mode === 'translate' && o.parents[0] === id
        ).id,
      centre
    );
    await page.click('#tab-objects');
    await waitForState(
      page,
      ({ id, expected }) =>
        document.querySelector(`#objectList .obj[data-id="${id}"] .name`)?.textContent === expected,
      { id: singleTranslation, expected: 'B′ — translation along h by 0.8' },
      'the translation uses the mirror label and ordinary numeric display',
      ({ id }) => ({
        text: document.querySelector(`#objectList .obj[data-id="${id}"] .name`)?.textContent,
        objects: document.getElementById('objectList').textContent,
      })
    );
    await page.click('button.tool[data-tool="newIsometry"]');
    await round122ClickObject(page, mirror, 24);
    await page.click('#isoCreatorSave');
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'isometry').length === 1
    );
    const isometry = await page.evaluate(() => state.objects.find((o) => o.type === 'isometry').id);
    await page.click('#tab-isometries');
    const isoName = page.locator(`.isometry-row[data-isometry-id="${isometry}"] .isometry-name`);
    await isoName.fill('T');
    await isoName.press('Tab');
    await waitForInteraction(page);
    await page.click('button.tool[data-tool="select"]');
    await round122ClickObject(page, setup.member, 20);
    await page.click('button.tool[data-tool="applyIsometry"]');
    await page.fill('#isoApplyCopies', '2');
    await page.click('#isoApplyNow');
    await page.waitForFunction(
      (source) => state.objects.some((o) => o.sourceGroup === source && o.power === 2),
      setup.source
    );
    await page.click('#tab-objects');
    await waitForState(
      page,
      () => {
        const texts = [...document.querySelectorAll('#objectList .obj-group summary')].map(
          (e) => e.textContent
        );
        return ['Stick figure′ — T', 'Stick figure″ — T²'].every((expected) =>
          texts.some((text) => text.includes(expected))
        );
      },
      null,
      'saved-isometry names and powers distinguish its copies',
      () =>
        [...document.querySelectorAll('#objectList .obj-group summary')].map((e) => e.textContent)
    );
    const savedCopies = await page.locator('#objectList .obj-group summary').allTextContents();
    for (const expected of ['Stick figure′ — T', 'Stick figure″ — T²'])
      assert(
        savedCopies.some((text) => text.includes(expected)),
        'saved-isometry names and powers distinguish its copies: ' + JSON.stringify(savedCopies)
      );
    await page.click('#tab-isometries');
    await isoName.fill('U');
    await isoName.press('Tab');
    await waitForInteraction(page);
    await page.click('#tab-objects');
    await waitForState(
      page,
      () =>
        [...document.querySelectorAll('#objectList .obj-group summary')].some((e) =>
          e.textContent.includes('Stick figure″ — U²')
        ),
      null,
      'renaming a saved isometry updates its powered-copy descriptions',
      () =>
        [...document.querySelectorAll('#objectList .obj-group summary')].map((e) => e.textContent)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 125 copy-name fallbacks never show internal identifiers', async () => {
  const { browser, page, errors } = await round107Launch();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      appSettings.helperPoints = 'hidden';
      HyperFig.syncUI();
      window.confirm = () => true;
    });
    await round104SettleView(page);
    await round118Place(page, 'stick');
    const setup = await page.evaluate(() => {
      const group = state.objects.find((o) => o.figureKind === 'stick');
      return {
        group: group.id,
        member: group.parents.find((id) => objectById(id).type === 'segment'),
      };
    });
    await page.click('button.tool[data-tool="geodesic"]');
    await round122ClickModel(page, H.C(-0.65, 0));
    await round122ClickModel(page, H.C(0.65, 0));
    const axis = await page.evaluate(
      () => state.objects.filter((o) => o.type === 'geodesic').at(-1).id
    );
    await page.click('button.tool[data-tool="reflect"]');
    await round122ClickObject(page, setup.member, 20);
    await round122ClickObject(page, axis, 48);
    await page.click('button.tool[data-tool="rotate"]');
    await page.fill('#quantity', 'pi/5');
    await page.locator('#quantity').press('Tab');
    await round122ClickObject(page, setup.member, 20);
    // Deliberately leave the centre helper unnamed and hidden.
    await round122ClickModel(page, H.C(0.55, 0.45));
    await page.click('button.tool[data-tool="translate"]');
    await page.fill('#quantity', '0.8');
    await page.locator('#quantity').press('Tab');
    await round122ClickObject(page, setup.member, 20);
    await round122ClickObject(page, axis, 48);
    await page.waitForFunction(
      (source) =>
        ['reflect', 'rotate', 'translate'].every((mode) =>
          state.objects.some(
            (o) =>
              o.sourceGroup === source && o.parents.map(objectById).some((x) => x.mode === mode)
          )
        ),
      setup.group
    );
    await page.click('#tab-objects');
    const rows = await page.locator('#objectList .obj-group summary').allTextContents();
    for (const expected of [
      'Stick figure′ — reflection in the geodesic',
      'Stick figure′ — rotation about a point by π/5',
      'Stick figure′ — translation along a geodesic by 0.8',
    ])
      assert(
        rows.some((text) => text.includes(expected)),
        expected + ': ' + JSON.stringify(rows)
      );
    const singleNames = await page.locator('#objectList .obj[data-id] .name').allTextContents();
    assert(
      singleNames.filter((text) => /reflection in the geodesic/.test(text)).length > 0 &&
        singleNames.filter((text) => text.includes(' — ')).every((text) => !/\bo\d+\b/.test(text)),
      'unnamed single images also avoid internal IDs: ' + JSON.stringify(singleNames)
    );
    await page.click('#tab-group');
    assert(
      (await page.locator('#figureGroupInfo h3').textContent()) ===
        'Stick figure′ — translation along a geodesic by 0.8',
      'the Group tab uses the same unnamed-axis fallback'
    );
    await page.click('button.tool[data-tool="newIsometry"]');
    await round122ClickObject(page, axis, 48);
    await page.click('#isoCreatorSave');
    await page.waitForFunction(
      () => state.objects.filter((o) => o.type === 'isometry').length === 1
    );
    await page.click('button.tool[data-tool="select"]');
    await round122ClickObject(page, setup.member, 20);
    await page.click('button.tool[data-tool="applyIsometry"]');
    await page.click('#isoApplyNow');
    await page.waitForFunction(
      (source) => state.objects.some((o) => o.sourceGroup === source && o.isometryId),
      setup.group
    );
    // loadScene supplies its normal automatic name even to an unnamed legacy isometry.
    await page.evaluate(() => {
      const scene = JSON.parse(saveText());
      scene.objects.find((o) => o.type === 'isometry').label = '';
      loadScene(JSON.stringify(scene));
    });
    await page.click('#tab-objects');
    const display = await page.evaluate(() => {
      const iso = state.objects.find((o) => o.type === 'isometry'),
        normalized = iso.label;
      try {
        iso.label = '';
        const group = state.objects.find((o) => o.sourceGroup && o.isometryId === iso.id);
        return { normalized, fallback: transformedDisplayName(group) };
      } finally {
        iso.label = normalized;
      }
    });
    assert(display.normalized && !/\bo\d+\b/.test(display.normalized), display.normalized);
    assert(
      display.fallback === 'Stick figure′ — saved isometry' && !/\bo\d+\b/.test(display.fallback),
      'the computed unnamed-isometry fallback is also readable: ' + JSON.stringify(display)
    );
    const legacyNames = await page.locator('#objectList .obj-group summary').allTextContents();
    assert(
      !legacyNames.some((text) => /\bo\d+\b/.test(text)),
      'normalized and fallback names contain no internal IDs: ' + JSON.stringify(legacyNames)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
