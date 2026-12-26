import { C, GRID, H, ISO, P, assert, close, createHash, finishSceneOpen, geo, root, settleView, spawnSync, test, testFile } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { clickModel } from './45-120-helper-geodesics-select.test.mjs';

test("exact-tangent ring labels preserve fced269 layouts and backgrounds", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } }),
    // Round 145 exact carrier tangents refine angle positions without changing the fced269 layout.
    expected = {
      'III/disk': {
        paper: [
          ['angle0', -0.6214222099459825, -0.30583561939780335, true],
          ['measure-side2', -0.045292254788476774, -0.6673854364347002, true],
          ['angle1', 0.4864584745175487, -0.4079293968922725, true],
          ['measure-side0', 0.6686695612298834, 0.03744325305413533, true],
          ['angle2', 0.3306999654909209, 0.5016497293649385, true],
          ['measure-side1', -0.5570809359944904, 0.3843588467892306, true],
        ],
        screen: [
          ['angle0', -0.1487631450471219, -0.0717593089769005, false],
          ['measure-side2', -0.07607133336297456, -0.21901486305783624, false],
          ['angle1', 0.11336218792846398, -0.07308171241573866, false],
          ['measure-side0', 0.07038049542918502, 0.007211520257120022, false],
          ['angle2', 0.021375681565520527, 0.09523757923412879, false],
          ['measure-side1', -0.12257662932184409, 0.0032386769134199467, false],
        ],
      },
      'IUU/disk': {
        paper: [
          ['angle0', -0.7123159476931156, -0.014158515988094644, true],
          ['measure-side2', -0.5002915875586248, -0.5886273777182383, true],
          ['measure-perp1', 0.3954158849292825, -0.8366129959018411, true],
          ['measure-side0', 0.8253086258298582, 0.02762172058851099, true],
          ['measure-perp2', 0.5875862387379652, 0.8519556790022308, true],
          ['measure-side1', -0.2749855488659394, 0.7088729712772637, true],
        ],
        screen: [
          ['angle0', -0.21036039144271967, 0.026250690925485258, false],
          ['measure-side0', 0.22227791804506386, -0.06779883823064822, false],
          ['measure-side1', -0.06858695164114684, 0.17905108699506134, false],
          ['measure-perp1', 0.23685918150485097, -0.4283959951457118, false],
          ['measure-side2', -0.14067098661496208, -0.12354617412513888, false],
          ['measure-perp2', 0.32691175240929204, 0.5101387594333597, false],
        ],
      },
      'UUU/disk': {
        paper: [
          ['measure-side1', -0.5487375174231957, -0.3559474013095914, true],
          ['measure-perp2', -0.02329376974646671, -0.8173354077823949, true],
          ['measure-side0', 0.5528462889134583, -0.35815376500258284, true],
          ['measure-perp1', 0.7273388333633166, 0.38906756153450733, true],
          ['measure-side2', -0.021875246528171233, 0.6487307605381882, true],
          ['measure-perp0', -0.7289557123809475, 0.3900686906374081, true],
        ],
        screen: [
          ['measure-side0', 0.21381952026305462, -0.1234487575818711, false],
          ['measure-perp0', -0.5263663734354339, 0.30389776739531466, false],
          ['measure-side1', -0.21410613772058928, -0.12505233538311558, false],
          ['measure-perp1', 0.5263663734354338, 0.3038977673953147, false],
          ['measure-side2', -0.0005383319120402437, 0.304126807411748, false],
          ['measure-perp2', 0.0003982958734331433, -0.550331767130817, false],
        ],
      },
      'III/klein': {
        paper: [
          ['angle0', -0.9846953787304026, -0.4722755172705535, true],
          ['measure-side2', -0.13925328464356307, -1.0219327410961643, true],
          ['angle1', 0.7329596501799222, -0.6923303493713671, true],
          ['measure-side0', 1.0210598509298678, 0.07206984986404233, true],
          ['angle2', 0.4589544727665371, 0.819591170199514, true],
          ['measure-side1', -0.8814659421435462, 0.5524982559174033, true],
        ],
        screen: [
          ['angle0', -0.19969745462732222, -0.174962097494646, false],
          ['measure-side2', -0.04795165826700485, -0.12304984926376072, false],
          ['angle1', 0.09407685960124179, -0.09492352289852546, false],
          ['measure-side0', 0.11884538294408012, 0.01950601813904128, false],
          ['angle2', 0.02968235795801625, 0.12747808166889762, false],
          ['measure-side1', -0.11312923737075288, 0.06567226431574957, false],
        ],
      },
    };
  async function exportCase(variant, model, options = {}) {
    return page.evaluate(
      ({ variant, model, scale, hard, alternateBackground }) => {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        setModel('disk');
        gtriChooseVariant(hard ? '×IIU' : variant);
        const config = hard
          ? {
              variant: '×IIU',
              base: 'IIU',
              crossed: true,
              ideal: [],
              internal: 'IIU',
              given: [0.5, 0.5, 2.42].map(H.Num).concat([null, null, null]),
            }
          : gtriRead(variant, 'gtQ');
        const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
        if (!placed.ok) throw Error(placed.error);
        setModel(model);
        if (scale) state.view.scale = scale;
        else fitView();
        if (alternateBackground) state.styles = STYLE_PRESETS.colour;
        render();
        const controller = state.objects.find((o) => o.type === 'gtri'),
          measurements = state.objects.filter(
            (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
          ),
          measurement = measurements[0],
          summarize = (layout) =>
            layout.placed.map((entry) => [entry.label.key, entry.p.x, entry.p.y, !!entry.orbital]),
          paper = summarize(gtriLabelLayout(measurement, measureData(measurement), true)),
          screen = summarize(gtriLabelLayout(measurement, measureData(measurement), false)),
          tex = tikzExportSources(exportItems(), model, state.styles, {
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          calls = new Map(
            [
              ...tex.matchAll(
                /% (o\d+) measurement label\n[\s\S]*?\\hypLabelA(?:At)?\[([\s\S]*?)\]\s*\{/g
              ),
            ].map((match) => [match[1], match[2]])
          ),
          labels = measurements.map((o) => ({
            key: o.partKey,
            orbital: !!annotationItems(o, model, true).find((item) => item.kind === 'label')
              ?.orbital,
            options: calls.get(o.id) || null,
          }));
        window.confirm = () => true;
        const svg = exportSVG(),
          doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
          svgLabels = measurements.map((o) => ({
            key: o.partKey,
            orbital: !!annotationItems(o, model, false).find((item) => item.kind === 'label')
              ?.orbital,
            background: !!doc.querySelector(
              `[data-id="${o.id}-annotation"] [data-label-background="gtri-ring"]`
            ),
          }));
        return {
          paper,
          screen,
          labels,
          tex,
          svgLabels,
          svgBackgrounds: doc.querySelectorAll('[data-label-background="gtri-ring"]').length,
          svgParserErrors: doc.querySelectorAll('parsererror').length,
        };
      },
      { variant, model, ...options }
    );
  }
  function assertBaseline(actual, expected, label) {
    assert(actual.length === expected.length, `${label}: label count differs from fced269`);
    for (let i = 0; i < expected.length; i++) {
      assert(actual[i][0] === expected[i][0], `${label}: label ${i} key differs from fced269`);
      close(
        actual[i][1],
        expected[i][1],
        1e-12,
        `${label}/${actual[i][0]}: x differs from fced269`
      );
      close(
        actual[i][2],
        expected[i][2],
        1e-12,
        `${label}/${actual[i][0]}: y differs from fced269`
      );
      assert(actual[i][3] === expected[i][3], `${label}/${actual[i][0]}: ring status differs`);
    }
  }
  try {
    for (const [variant, model] of [
      ['III', 'disk'],
      ['IUU', 'disk'],
      ['UUU', 'disk'],
      ['III', 'klein'],
    ]) {
      const result = await exportCase(variant, model),
        baseline = expected[`${variant}/${model}`];
      assertBaseline(result.paper, baseline.paper, `${variant}/${model}/paper`);
      assertBaseline(result.screen, baseline.screen, `${variant}/${model}/screen`);
      for (const label of result.labels) {
        assert(label.options, `${variant}/${model}/${label.key}: missing TikZ node`);
        assert(
          label.options.includes('fill=white') === label.orbital,
          `${variant}/${model}/${label.key}: TikZ background does not match ring status`
        );
      }
      assert(
        result.svgBackgrounds === 0 && result.svgLabels.every((label) => !label.background),
        `${variant}/${model}: inside SVG labels must not have background boxes`
      );
      assert(result.svgParserErrors === 0, `${variant}/${model}: SVG parse error`);
    }
    const ringSvg = await exportCase('×IIU', 'klein', { hard: true, scale: 40 });
    assert(
      ringSvg.svgLabels.every((label) => label.orbital && label.background) &&
        ringSvg.svgBackgrounds === 6,
      'every automatic ring label has an SVG background box'
    );
    const coloured = await exportCase('III', 'disk', { alternateBackground: true });
    assert(
      coloured.labels.every((label) =>
        label.options.includes('fill={rgb,255:red,255;green,253;blue,246}')
      ),
      'TikZ uses the export background colour instead of forcing white'
    );
    compileTikZ('round143-colour-background', coloured.tex, true);
    const inside = await exportCase('III', 'halfplane');
    assert(
      inside.labels.every((label) => label.options),
      'inside TikZ nodes are present'
    );
    assert(
      inside.labels.every((label) => !label.orbital && !label.options.includes('fill=')),
      'inside TikZ labels have no background box'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 600000);

test('rendered TikZ geometry matches main in all four models', () => {
  const comparison = spawnSync(process.execPath, ['scripts/tikz-compare.mjs'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 180000,
    env: {
      ...process.env,
      HYPERFIG_COMPARE_DIR: testFile('tikz-geometry'),
      HYPERFIG_COMPARE_ONLY: '',
    },
  });
  console.log(comparison.stdout.trim());
  assert(
    comparison.status === 0,
    'rendered TikZ comparison: ' + comparison.stderr + comparison.stdout
  );
});

test("legacy grid fields load without snapping or persistence", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.click('#tab-settings');
    const controls = await page.evaluate(() => ({
      grid: !!document.getElementById('gridSelect'),
      step: !!document.getElementById('gridStep'),
      svg: document.querySelector('label[for="svgBackground"]').textContent,
      pref: document.querySelector('label[for="prefSvgBackground"]').textContent,
    }));
    assert(!controls.grid && !controls.step, 'Settings removes Grid and Grid spacing');
    assert(controls.svg === 'SVG background' && controls.pref === 'SVG background', 'SVG labels');
    await page.evaluate(() => {
      const settings = defaultAppSettings();
      settings.grid = 'euclidean';
      settings.gridStep = 't/4';
      localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
    });
    await page.reload();
    await page.waitForFunction(() => window.HyperFig?.state);
    const loaded = await page.evaluate(() => {
      const scene = JSON.parse(saveText());
      scene.grid = 'euclidean';
      scene.gridStep = 't/4';
      scene.parameters = [{ name: 't', value: H.Num(0.6) }];
      loadScene(JSON.stringify(scene));
      return { grid: state.grid, step: state.gridStep };
    });
    assert(loaded.grid === undefined && loaded.step === undefined, 'legacy fields are ignored');
    await page.click('button.tool[data-tool="point"]');
    const expected = [
      { x: 0.13, y: 0.11 },
      { x: 0.41, y: 0.27 },
    ];
    for (const z of expected) await clickModel(page, H.C(z.x, z.y));
    const points = await page.evaluate(() =>
      state.objects
        .filter((o) => o.type === 'point')
        .map((o) => ({ x: objectNumber(o.x), y: objectNumber(o.y) }))
    );
    assert(points.length === expected.length, 'both distinct points were placed');
    for (let i = 0; i < expected.length; i++) {
      close(points[i].x, expected[i].x, 1e-6, 'clicked x without grid snapping');
      close(points[i].y, expected[i].y, 1e-6, 'clicked y without grid snapping');
    }
    const saved = await page.evaluate(() => JSON.parse(saveText()));
    assert(
      !Object.hasOwn(saved, 'grid') && !Object.hasOwn(saved, 'gridStep'),
      'saving omits both legacy fields'
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("SVG white background is exact, editable and persistent without changing defaults", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await settleView(page);
    const baseline = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      state.view.model = 'disk';
      state.styles = clonePreset('paper');
      state.theme = 'light';
      const a = newObject('point', { staticPoint: H.C(-0.3, 0), label: '' }),
        b = newObject('point', { staticPoint: H.C(0.3, 0.1), label: '' });
      newObject('geodesic', { parents: [a.id, b.id] });
      syncUI();
      render();
      exportPrefs.svgBackground = 'transparent';
      return { svg: exportSVG(), settings: JSON.stringify(defaultAppSettings()) };
    });
    assert(
      createHash('sha256').update(baseline.svg).digest('hex') ===
        'af7ca7d220a18c16bf6b7f5642e117a3803bfcec13ca5b46e235bb988dd9a980',
      'Transparent remains byte-identical to main: ' +
        createHash('sha256').update(baseline.svg).digest('hex')
    );
    assert(
      createHash('sha256').update(baseline.settings).digest('hex') ===
        '0a104bd87a149eb4edb95b3a17eb85fe9d2bf0ee18a6fe57c0e1231de949a235',
      'default persistent settings remain byte-identical to main'
    );
    for (const model of ['disk', 'halfplane', 'band', 'klein'])
      for (const preset of ['paper', 'plain'])
        for (const theme of ['light', 'dark']) {
          const report = await page.evaluate(
            ({ model, preset, theme }) => {
              state.objects = [];
              state.nextId = 1;
              state.view.model = model;
              state.styles = clonePreset(preset);
              state.theme = theme;
              const a = newObject('point', { staticPoint: H.C(-0.3, 0), label: '' }),
                b = newObject('point', { staticPoint: H.C(0.3, 0.1), label: '' });
              newObject('geodesic', { parents: [a.id, b.id] });
              exportPrefs.boundary = model !== 'disk';
              exportPrefs.svgMarginPx = 7;
              exportPrefs.svgBackground = 'transparent';
              syncUI();
              render();
              const transparent = exportSVG();
              exportPrefs.svgBackground = 'white';
              const white = exportSVG(),
                doc = new DOMParser().parseFromString(white, 'image/svg+xml'),
                rect = doc.querySelector('[data-export-background]'),
                defs = doc.querySelector('defs');
              return {
                transparent,
                white,
                viewBox: doc.documentElement.getAttribute('viewBox').split(/\s+/).map(Number),
                count: doc.querySelectorAll('[data-export-background]').length,
                firstAfterDefs: defs?.nextElementSibling === rect,
                rect: rect && {
                  x: Number(rect.getAttribute('x')),
                  y: Number(rect.getAttribute('y')),
                  width: Number(rect.getAttribute('width')),
                  height: Number(rect.getAttribute('height')),
                  fill: rect.getAttribute('fill'),
                },
              };
            },
            { model, preset, theme }
          );
          const label = `${model}/${preset}/${theme}`;
          assert(!report.transparent.includes('data-export-background'), label + ' transparent');
          assert(report.count === 1 && report.firstAfterDefs, label + ' one rect after defs');
          assert(
            JSON.stringify(report.rect) ===
              JSON.stringify({
                x: report.viewBox[0],
                y: report.viewBox[1],
                width: report.viewBox[2],
                height: report.viewBox[3],
                fill: '#ffffff',
              }),
            label +
              ' rect matches final viewBox: ' +
              JSON.stringify({ rect: report.rect, viewBox: report.viewBox })
          );
        }
    const roundTripPromise = page.evaluate(async () => {
      state.objects = [];
      state.nextId = 1;
      const a = newObject('point', { staticPoint: H.C(-0.3, 0), label: '' }),
        b = newObject('point', { staticPoint: H.C(0.3, 0.1), label: '' });
      newObject('geodesic', { parents: [a.id, b.id] });
      exportPrefs.svgBackground = 'white';
      const before = saveText(),
        count = state.objects.length,
        svg = exportEditableSVG();
      await openSceneText(svg, 'editable.svg');
      return { before, after: saveText(), count, afterCount: state.objects.length };
    });
    await finishSceneOpen(page, roundTripPromise);
    const roundTrip = await roundTripPromise;
    assert(
      roundTrip.before === roundTrip.after && roundTrip.count === roundTrip.afterCount,
      'editable White SVG loads exactly the original scene without a rect object'
    );
    await page.click('#tab-settings');
    await page.selectOption('#svgBackground', 'white');
    await page.reload();
    await page.waitForFunction(() => window.HyperFig?.state);
    assert(
      (await page.locator('#svgBackground').inputValue()) === 'white' &&
        (await page.evaluate(() => exportPrefs.svgBackground)) === 'white',
      'SVG background persists across reload'
    );
    await page.selectOption('#prefSvgBackground', 'white');
    await page.evaluate(() => {
      window.__settingsJson = '';
      window.__oldSaveText = io.saveText;
      io.saveText = (name, text) => {
        window.__settingsJson = text;
      };
    });
    await page.click('#exportAppSettings');
    await page.evaluate(() => {
      io.saveText = window.__oldSaveText;
      appSettings.export.svgBackground = 'transparent';
      exportPrefs.svgBackground = 'transparent';
      io.openText = (accept, callback) => callback(window.__settingsJson);
    });
    await page.click('#importAppSettings');
    const imported = await page.evaluate(() => ({
      persistent: appSettings.export.svgBackground,
      current: exportPrefs.svgBackground,
      control: document.getElementById('svgBackground').value,
      prefControl: document.getElementById('prefSvgBackground').value,
    }));
    assert(
      imported.persistent === 'white' &&
        imported.current === 'white' &&
        imported.control === 'white' &&
        imported.prefControl === 'white',
      'settings export/import carries White through both preference stores and controls: ' +
        JSON.stringify(imported)
    );
    const png = await page.evaluate(async () => {
      exportPrefs.svgBackground = 'white';
      const pixel = async (background) => {
        const result = await exportPNG(1, background),
          bitmap = await createImageBitmap(result.blob),
          canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        return { background: result.background, rgba: [...ctx.getImageData(0, 0, 1, 1).data] };
      };
      return { transparent: await pixel('transparent'), white: await pixel('white') };
    });
    assert(
      png.transparent.background === 'transparent' && png.transparent.rgba[3] === 0,
      'PNG transparent choice is independent of SVG White: ' + JSON.stringify(png.transparent)
    );
    assert(
      png.white.background === 'white' &&
        png.white.rgba.slice(0, 3).every((v) => v === 255) &&
        png.white.rgba[3] === 255,
      'PNG White choice still paints white: ' + JSON.stringify(png.white)
    );
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("exported SVG resolves all CSS colours in every model, preset and theme", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    let cases = 0;
    for (const model of ['disk', 'halfplane', 'band', 'klein'])
      for (const preset of ['paper', 'plain'])
        for (const theme of ['light', 'dark']) {
          const report = await page.evaluate(
            ({ model, preset, theme }) => {
              renderCache.clear();
              state.objects = [];
              state.nextId = 1;
              state.view.model = model;
              state.styles = clonePreset(preset);
              state.theme = theme;
              const centre = constructPoint(H.C()),
                ideal = constructPoint(H.C(1, 0));
              newObject('geodesic', { parents: [centre.id, ideal.id] });
              selected = new Set();
              syncUI();
              render();
              const svg = exportSVG(),
                doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
                expectedDisk = getComputedStyle(document.documentElement)
                  .getPropertyValue('--disk')
                  .trim();
              return {
                svg,
                expectedDisk,
                parseError: doc.querySelector('parsererror')?.textContent || '',
                boundaries: [...doc.querySelectorAll('[data-boundary]')].map((e) => ({
                  tag: e.tagName,
                  stroke: e.getAttribute('stroke'),
                  validColour: CSS.supports('color', e.getAttribute('stroke') || ''),
                })),
                idealFills: [...doc.querySelectorAll(`[data-id="${ideal.id}"]`)].map((e) =>
                  e.getAttribute('fill')
                ),
              };
            },
            { model, preset, theme }
          );
          const label = `${model}/${preset}/${theme}`;
          assert(!report.parseError, label + ' SVG parses: ' + report.parseError);
          assert(!report.svg.includes('var(--'), label + ' contains no CSS variables');
          assert(
            report.boundaries.length === (model === 'band' ? 2 : 1),
            label + ' has its model boundary'
          );
          for (const boundary of report.boundaries) {
            assert(
              boundary.stroke && boundary.stroke !== 'none' && boundary.validColour,
              label + ' has a concrete boundary stroke: ' + JSON.stringify(boundary)
            );
            if (preset === 'paper')
              assert(
                boundary.stroke === report.expectedDisk,
                label +
                  ' boundary uses the shown theme colour: ' +
                  JSON.stringify({ actual: boundary.stroke, expected: report.expectedDisk })
              );
          }
          if (model === 'disk' || model === 'klein')
            assert(
              report.idealFills.some(Boolean) && report.idealFills.filter(Boolean).every(Boolean),
              label + ' ideal-point fill is concrete: ' + JSON.stringify(report.idealFills)
            );
          cases++;
        }
    assert(cases === 16, 'all model/preset/theme combinations ran');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("isometries: fixed points, glide data, composition and stable matrices", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      const g = H.geodesicFromPoints(H.C(-0.5, 0), H.C(0.5, 0)),
        parabolic = [1, Math.PI / 2, -0.7].map((angle) => {
          const xi = H.rot(H.C(1), angle),
            P = ISO.parabolic(xi, 0.8),
            z = H.C(0.17, -0.23);
          return {
            fixedError: H.abs(H.sub(ISO.apply(P, xi), xi)),
            moved: H.abs(H.sub(ISO.apply(P, z), z)),
            otherFixedError: H.abs(H.sub(ISO.apply(P, H.neg(xi)), H.neg(xi))),
          };
        }),
        glideLengths = [1, 0.3, 2, 5].map((expected) => ({
          expected,
          actual: ISO.info(ISO.glide(g, expected)).length,
        })),
        longLengths = [20, 30, 40, 50, 60].map((expected) => ({
          expected,
          actual: ISO.info(ISO.translation(g, expected)).length,
        })),
        glide = ISO.glide(g, 1.515109),
        inverseGlide = ISO.inverse(glide),
        anti = ISO.fromUhpMatrix([
          [1, 0],
          [0, -1],
        ]),
        anti2 = ISO.fromUhpMatrix([
          [2, 1],
          [1, -1],
        ]),
        u = H.C(0.4, 1.2),
        antiExpected = H.fromUhp(
          H.div(H.add(H.mul(H.C(2), H.conj(u)), H.C(1)), H.sub(H.conj(u), H.C(1)))
        ),
        rotation = ISO.rotation(H.C(), Math.PI / 2),
        translation = ISO.translation(g, 1),
        composition = (() => {
          const r = newObject('point', { staticPoint: H.C() }),
            axis = newObject('geodesic', { parents: [], staticGeo: g }),
            ro = newObject('isometry', {
              mode: 'rotate',
              parents: [r.id],
              angle: H.Num(Math.PI / 2),
            }),
            tr = newObject('isometry', {
              mode: 'translate',
              parents: [axis.id],
              distance: H.Num(1),
            }),
            co = newObject('isometry', { mode: 'compose', components: [ro.id, tr.id] });
          return { map: resolve(co.id).transform, rotation: ro.id, translation: tr.id };
        })(),
        z = H.C(0.2, 0.1),
        directed = transformResult({ geo: g, directedGeo: g }, (q) => ISO.apply(rotation, q)),
        A = H.C(-0.3, 0.2),
        B = H.C(0.4, 0.1),
        axisGeo = H.geodesicFromPoints(A, B),
        p = newObject('point', { staticPoint: A }),
        q = newObject('point', { staticPoint: B }),
        axis = newObject('geodesic', { parents: [p.id, q.id], directedPtoQ: true }),
        signed = signedAxisDistance(resolve(axis.id).directedGeo || resolve(axis.id).geo, A, B),
        pointGlide = newObject('isometry', {
          mode: 'glide',
          parents: [axis.id, p.id, q.id],
          distance: H.Num(signed),
        }),
        beforeEdit = resolve(pointGlide.id).transform;
      pointGlide.distance = H.Num(1);
      pointGlide.distanceEdited = true;
      renderCache.clear();
      const afterEdit = resolve(pointGlide.id).transform;
      return {
        parabolic,
        glideLengths,
        longLengths,
        glide: {
          info: ISO.info(glide),
          inverseMatrix: ISO.info(inverseGlide).matrix,
          inverseError: H.abs(H.sub(ISO.apply(ISO.compose(glide, inverseGlide), z), z)),
        },
        anti: {
          mapError: H.abs(H.sub(ISO.apply(anti, H.C(0.2, 0.3)), H.C(0.2, -0.3))),
          kind: ISO.info(anti).kind,
          map2Error: H.abs(H.sub(ISO.apply(anti2, H.fromUhp(u)), antiExpected)),
        },
        composition: {
          actual: ISO.apply(composition.map, z),
          expected: ISO.apply(rotation, ISO.apply(translation, z)),
          wrong: ISO.apply(translation, ISO.apply(rotation, z)),
        },
        directed: directed.directedGeo,
        pointGlide: {
          signed,
          expected: H.dist(A, B),
          mapError: H.abs(H.sub(ISO.apply(beforeEdit, A), B)),
          editedLength: ISO.info(afterEdit).length,
          editedTravel: signedAxisDistance(
            resolve(axis.id).directedGeo || axisGeo,
            A,
            ISO.apply(afterEdit, A)
          ),
          description: isometryDescription(pointGlide),
        },
      };
    });
    assert(report.parabolic.length === 3);
    for (const row of report.parabolic) {
      assert(
        row.fixedError < 1e-12 && row.moved > 1e-3 && row.otherFixedError > 1e-3,
        JSON.stringify(row)
      );
    }
    for (const row of [...report.glideLengths, ...report.longLengths])
      close(row.actual, row.expected, 1e-10, 'translation length');
    close(report.glide.info.length, 1.515109, 1e-12, 'glide length');
    close(Math.abs(report.glide.info.trace), 1.6642419499089147, 1e-12, 'glide trace');
    assert(report.glide.info.reflection && report.glide.inverseError < 1e-10, 'glide inverse');
    assert(
      JSON.stringify(report.glide.info.matrix) !== JSON.stringify(report.glide.inverseMatrix),
      'glide and inverse have different half-plane matrices'
    );
    assert(report.anti.mapError < 1e-12 && report.anti.map2Error < 1e-10, 'PGL maps');
    assert(report.anti.kind === 'reflection', 'negative-determinant conjugation is a reflection');
    assert(
      H.abs(H.sub(report.composition.actual, report.composition.expected)) < 1e-12,
      'displayed composition order'
    );
    assert(
      H.abs(H.sub(report.composition.actual, report.composition.wrong)) > 0.1,
      'composition is noncommutative'
    );
    assert(
      Math.abs(report.directed.endpoints[0].x) < 1e-12 &&
        Math.abs(report.directed.endpoints[0].y + 1) < 1e-12,
      'directedGeo transforms'
    );
    close(report.pointGlide.signed, 1.5151085888737112, 1e-10, 'signed point-defined glide');
    close(
      report.pointGlide.expected,
      Math.abs(report.pointGlide.signed),
      1e-12,
      'independent glide distance'
    );
    assert(report.pointGlide.mapError < 1e-10, 'point-defined glide maps P to Q');
    close(report.pointGlide.editedLength, 1, 1e-12, 'edited glide length');
    close(report.pointGlide.editedTravel, 1, 1e-10, 'edited glide moves by typed length');
    assert(report.pointGlide.description.startsWith('1'), report.pointGlide.description);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test("exact constructions, transformed axes and curve snapping", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const report = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      const A = constructPoint(H.C(0.5, 0.3)),
        B = constructPoint(H.C(-0.2, 0.6)),
        g = newObject('geodesic', { parents: [A.id, B.id] }),
        ray = newObject('ray', {
          parents: [A.id, g.id],
          mode: 'angleFrom',
          angle: H.Num(Math.PI / 3),
          direction: 1,
        }),
        geodesic = newObject('geodesic', {
          parents: [A.id, g.id],
          mode: 'angleFrom',
          angle: H.Num(Math.PI / 2),
          direction: 1,
        }),
        rr = resolve(ray.id),
        gr = resolve(geodesic.id),
        base = resolve(g.id).geo,
        angle = (r, expected) => {
          const t0 = H.tangentAt(r.geo, r.from, r.through || r.to),
            tb = H.tangentAt(base, resolve(A.id).point, base.endpoints[1]);
          return Math.atan2(H.cross(tb, t0), H.dot(tb, t0));
        },
        perpendicular = resolve(
          newObject('geodesic', { parents: [A.id, g.id], mode: 'perpendicular' }).id
        ),
        U = constructPoint(H.C(-0.4, 0)),
        V = constructPoint(H.C()),
        W = constructPoint(H.C(0.4, 0)),
        bisector = resolve(
          newObject('geodesic', { parents: [U.id, V.id, W.id], mode: 'angleBisector' }).id
        ),
        off = constructPoint(H.C(0.3, 0.4)),
        diameter = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)),
        }),
        distanceObject = newObject('point', {
          parents: [off.id, diameter.id],
          mode: 'atDistance',
          distance: H.Num(0.5),
        }),
        distance = resolve(distanceObject.id).point,
        carrier = resolve(diameter.id).geo,
        foot = H.pointToGeodesic(resolve(off.id).point, carrier).foot,
        basePoint = H.translatePoint(H.pointToGeodesic(H.C(), base).foot, base, 0.8),
        fermi = GRID.fermi(base, 0.25, 2, 0.5, 2, basePoint),
        P = constructPoint(H.C(0.5, 0.1)),
        Q = constructPoint(H.C(-0.5, 0.1)),
        start = constructPoint(H.C(0, 0.1)),
        clickGeodesic = newObject('geodesic', { parents: [P.id, Q.id] }),
        clickDirection = rayOrientationFromClick(clickGeodesic.id, start.id, H.C(-0.3, 0.1)),
        centre = constructPoint(H.C()),
        imageSource = newObject('geodesic', { parents: [U.id, W.id] }),
        image = newObject('image', {
          mode: 'rotate',
          parents: [imageSource.id, centre.id],
          angle: H.Num(Math.PI / 2),
        }),
        imagePoint = newObject('point', {
          parents: [centre.id, image.id],
          mode: 'atDistance',
          distance: H.Num(1),
        }),
        imageResult = resolve(image.id),
        pasted = newObject('geodesic', {
          parents: [],
          staticGeo: H.geodesicFromPoints(H.C(-0.5, 0.3), H.C(0.4, 0.5)),
        });
      pastePointTransform(pasted, H.C(), H.C(0.3, -0.4));
      const circle = resolve(
          newObject('circle', { parents: [], staticPoints: [H.C(0.3, 0.2)], radius: H.Num(1.5) }).id
        ),
        snappedCircle = projectPointOntoResult(H.C(0.9, 0.7), circle),
        axis = H.geodesicFromPoints(H.C(-1, 0), H.C(1, 0)),
        hc = { kind: 'hypercycle', hypercycle: H.hypercycle(axis, 0.5) },
        snappedHypercycle = projectPointOntoResult(H.C(0.2, 0.4), hc),
        horo = { kind: 'horocycle', horocycle: H.horocycle(H.C(1, 0), H.C(0.2, 0.3)) },
        snappedHorocycle = projectPointOntoResult(H.C(0.4, 0.2), horo),
        zero = newObject('hypercycle', { parents: [diameter.id], distance: H.Num(0) }),
        smallFoot = H.pointToGeodesic(H.C(1e-7, 1e-7), carrier).foot,
        tile = [H.C(-0.0892, 0.6212), H.C(0.0678, -0.6531), H.C(0.0382, 0.4966)],
        tilePoint = H.C(-0.2457, 0.2998),
        tileDistance = H.distanceToTilingPolygon(tilePoint, tile);
      return {
        rayAngle: angle(rr),
        geodesicAngle: angle(gr),
        perpendicular: {
          kind: perpendicular.kind,
          error: perpendicular.error,
          dot: (() => {
            const p = resolve(A.id).point,
              t0 = H.tangentAt(perpendicular.geo, p, perpendicular.to),
              t1 = H.tangentAt(base, p, base.endpoints[1]);
            return H.dot(t0, t1) / (H.abs(t0) * H.abs(t1));
          })(),
        },
        bisector: bisector.geo,
        signedDistance: signedAxisDistance(carrier, foot, distance),
        fermiErrors: fermi.items
          .filter((x) => x.perpendicular)
          .map((x) => H.dist(x.point, H.pointToGeodesic(x.point, x.geo).foot)),
        clickDirection,
        image: {
          endpoints: imageResult.directedGeo.endpoints,
          actual: resolve(imagePoint.id).point,
          expected: H.translatePoint(H.C(), imageResult.directedGeo, 1),
        },
        pasted: pasted.staticGeo,
        snappedCircle: {
          point: snappedCircle,
          error: Math.abs(H.dist(snappedCircle, H.C(0.3, 0.2)) - 1.5),
        },
        snappedHypercycle: hc.hypercycle.branches.map((branch) =>
          Math.abs(H.abs(H.sub(snappedHypercycle, branch.c)) - branch.r)
        ),
        snappedHorocycle: Math.abs(
          H.abs(H.sub(snappedHorocycle, horo.horocycle.center)) - horo.horocycle.radius
        ),
        zero: resolve(zero.id),
        smallFoot,
        tileDistance,
      };
    });
    close(report.rayAngle, Math.PI / 3, 1e-12, 'exact ray angle');
    close(report.geodesicAngle, Math.PI / 2, 1e-12, 'exact geodesic angle');
    assert(
      report.perpendicular.kind === 'geodesic' && !report.perpendicular.error,
      'perpendicular on carrier'
    );
    close(report.perpendicular.dot, 0, 1e-10, 'perpendicular tangent');
    assert(
      report.bisector.diameter && Math.abs(report.bisector.endpoints[0].x) < 1e-12,
      'straight bisector is perpendicular'
    );
    close(report.signedDistance, 0.5, 1e-12, 'off-axis distance from exact foot');
    assert(
      report.fermiErrors.every((x) => x < 1e-10),
      'Fermi perpendiculars pass through their marks'
    );
    assert(report.clickDirection === -1, 'click selects the same base direction as the resolver');
    assert(
      Math.abs(report.image.endpoints[0].x) < 1e-12 &&
        Math.abs(report.image.endpoints[0].y - 1) < 1e-12,
      'image directedGeo'
    );
    assert(
      H.abs(H.sub(report.image.actual, report.image.expected)) < 1e-12,
      'distance uses the transformed axis'
    );
    const direct = H.geodesicFromPoints(...report.pasted.endpoints);
    close(report.pasted.c.x, direct.c.x, 1e-10, 'pasted carrier centre');
    close(report.pasted.c.y, direct.c.y, 1e-10, 'pasted carrier centre y');
    close(report.pasted.r, direct.r, 1e-10, 'pasted carrier radius');
    assert(report.snappedCircle.error < 1e-12, 'exact circle snap');
    assert(Math.min(...report.snappedHypercycle) < 1e-12, 'exact hypercycle snap');
    assert(report.snappedHorocycle < 1e-12, 'exact horocycle snap');
    assert(
      report.zero.kind === 'error' && /nonzero/.test(report.zero.error),
      'zero hypercycle rejected'
    );
    assert(H.abs(H.sub(report.smallFoot, H.C(1e-7, 0))) < 1e-16, 'stable small-coordinate foot');
    close(report.tileDistance, 0.4483, 5e-4, 'Klein polygon distance');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
