import { C, H, assert, close, fs, launch, os, path, root, round104SettleView, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 93 persistent defaults, export/import/reset and scene LaTeX isolation', async () => {
    const { browser, page, errors } = await launch();
    const change = async (id, type = 'fill', value) => {
      const loc = page.locator('#' + id);
      if (type === 'select') await loc.selectOption(value);
      else if (type === 'check') {
        if (value) await loc.check();
        else await loc.uncheck();
      } else {
        await loc.fill(value);
        await loc.press('Tab');
      }
    };
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.click('#tab-settings');
      const baseline = await page.evaluate(() => {
        localStorage.removeItem(EXPORT_PREFS_KEY);
        localStorage.removeItem(TIKZ_PREFS_KEY);
        return JSON.stringify({ styles: state.styles, latex: currentLatex() });
      });
      for (const [id, value] of Object.entries({
        prefModel: 'klein',
        prefTheme: 'dark',
        prefAngleUnit: 'degrees',
        prefExportOutput: 'picture',
        prefExportMacros: 'sty',
        prefExportSize: 'width',
        prefPointShape: 'square',
      }))
        await change(id, 'select', value);
      for (const [id, value] of Object.entries({
        prefDecimals: '4',
        prefPointSize: '4.5',
        prefWidth: '1.1',
        prefLabelSize: '16',
        prefMainColour: '#123456',
        prefAccentColour: '#a01020',
        prefMeasureColour: '#ff00aa',
        prefExportWidth: '7cm',
        prefExportMargin: '3mm',
        prefSvgMargin: '10',
        latexPreamble: '\\usepackage{amssymb}',
        latexMacros: '\\newcommand{\\Lsys}{L_{\\mathrm{sys}}}',
      }))
        await change(id, 'fill', value);
      for (const id of ['prefSnap', 'prefAutosave', 'prefExportBoundary'])
        await change(id, 'check', false);
      const controlled = await page.evaluate(() => ({
        saved: JSON.parse(localStorage.getItem(APP_SETTINGS_KEY)),
        unchanged: JSON.stringify({ styles: state.styles, latex: currentLatex() }),
        exportPrefs,
        tikzPrefs,
      }));
      assert(
        controlled.saved.model === 'klein' &&
          controlled.saved.autosave === false &&
          controlled.saved.style.width === 1.1 &&
          controlled.saved.export.output === 'picture' &&
          controlled.saved.latex.macros.includes('\\Lsys'),
        'all controls write persistent global settings: ' + JSON.stringify(controlled.saved)
      );
      assert(
        controlled.unchanged === baseline,
        'editing global defaults does not change current scene styles or macros'
      );
      assert(
        controlled.exportPrefs.boundary === false &&
          controlled.exportPrefs.margin === '3mm' &&
          controlled.exportPrefs.svgMarginPx === 10 &&
          controlled.tikzPrefs.output === 'picture' &&
          controlled.tikzPrefs.macros === 'sty' &&
          controlled.tikzPrefs.size === 'width' &&
          controlled.tikzPrefs.width === '7cm',
        'new export defaults replace older export-local preferences'
      );
      await page.evaluate(() => openTikZExport());
      const choices = await page.evaluate(() =>
        Object.fromEntries(
          ['tikzOutput', 'tikzMacros', 'tikzSize', 'tikzWidth', 'tikzMargin'].map((id) => [
            id,
            document.getElementById(id).value,
          ])
        )
      );
      await page.evaluate(() => document.getElementById('tikzExportDialog').close());
      assert(
        JSON.stringify(choices) ===
          JSON.stringify({
            tikzOutput: 'picture',
            tikzMacros: 'sty',
            tikzSize: 'width',
            tikzWidth: '7cm',
            tikzMargin: '3mm',
          }),
        JSON.stringify(choices)
      );
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#exportAppSettings'),
      ]);
      const exported = testFile('round93-settings-export.json');
      await download.saveAs(exported);
      const fromFile = JSON.parse(fs.readFileSync(exported, 'utf8'));
      assert(
        fromFile.latex.macros === controlled.saved.latex.macros && fromFile.export.width === '7cm',
        'Export settings writes the stored global JSON'
      );
      await page.reload();
      await page.waitForFunction(
        () => window.HyperFig && appSettings.export.width === '7cm' && state.view.model === 'klein'
      );
      const reloaded = await page.evaluate(() => ({
        model: state.view.model,
        theme: state.theme,
        angle: state.angleUnit,
        decimals: state.decimals,
        snap: state.snap,
        autosave: appSettings.autosave,
        styles: state.styles,
        latex: currentLatex(),
        tex: HyperFig.exportTikZ(),
      }));
      assert(
        reloaded.model === 'klein' &&
          reloaded.theme === 'dark' &&
          reloaded.angle === 'degrees' &&
          reloaded.decimals === 4 &&
          !reloaded.snap &&
          !reloaded.autosave,
        'new scene reads display and editing defaults after reload'
      );
      assert(
        reloaded.styles.styles.main.color === '#123456' &&
          reloaded.styles.styles.main.width === 1.1 &&
          reloaded.styles.styles.main.pointSize === 4.5 &&
          reloaded.styles.styles.main.pointShape === 'square',
        'new scene receives global styles'
      );
      assert(
        reloaded.latex.preamble.includes('amssymb') &&
          reloaded.latex.macros.includes('\\Lsys') &&
          reloaded.tex.includes('\\usepackage{amssymb}') &&
          reloaded.tex.includes('\\newcommand{\\Lsys}'),
        'ordinary TikZ export uses scene macros and preamble'
      );
      const macro = await page.evaluate(() => ({
        good: katexRender('\\Lsys', false),
        warning: document.getElementById('latexMacroWarning').textContent,
      }));
      assert(
        !macro.good.warning && !macro.warning,
        'new-scene macros render in KaTeX and supported syntax has no warning'
      );
      await page.click('#tab-settings');
      await change('latexMacros', 'fill', '\\newcommand{\\Other}{X}');
      const isolation = await page.evaluate(() => {
        const saved = saveText(),
          original = currentLatex().macros;
        startNewAutosave();
        const fresh = currentLatex().macros;
        loadScene(saved);
        return {
          original,
          fresh,
          loaded: currentLatex().macros,
          good: katexRender('\\Lsys', false).warning,
          other: katexRender('\\Other', false).warning,
        };
      });
      assert(
        isolation.original.includes('\\Lsys') &&
          isolation.fresh.includes('\\Other') &&
          !isolation.fresh.includes('\\Lsys') &&
          isolation.loaded.includes('\\Lsys'),
        JSON.stringify(isolation)
      );
      assert(
        !isolation.good && !!isolation.other,
        'loaded scene retains old macros instead of adopting changed globals'
      );
      await page.click('#resetAppSettings');
      const reset = await page.evaluate(() => ({
        app: appSettings,
        exportPrefs,
        tikzPrefs,
        scene: currentLatex(),
      }));
      assert(
        reset.app.model === 'disk' &&
          reset.app.autosave &&
          reset.app.style.width === 0.6 &&
          reset.app.export.output === 'standalone' &&
          reset.exportPrefs.boundary &&
          reset.tikzPrefs.output === 'standalone' &&
          reset.scene.macros.includes('\\Lsys'),
        'reset restores globals and export choices but does not alter the open scene: ' +
          JSON.stringify(reset)
      );
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.click('#importAppSettings'),
      ]);
      await chooser.setFiles(exported);
      await page.waitForFunction(
        () => appSettings.export.width === '7cm' && appSettings.latex.macros.includes('\\Lsys')
      );
      const imported = await page.evaluate(() =>
        JSON.parse(localStorage.getItem(APP_SETTINGS_KEY))
      );
      assert(
        imported.export.output === 'picture' &&
          imported.style.main === '#123456' &&
          imported.export.margin === '3mm',
        'Import settings restores complete JSON to persistent globals'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 94 labelled GTRI diagrams cover every type and link matching fields in both apps', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="generalizedTriangle"]');
      const rows = [];
      for (const name of await page.evaluate(() => GTRI.patterns.map((p) => p.name)))
        for (const crossed of [false, true]) {
          const p = await page.evaluate((name) => GTRI.patterns.find((p) => p.name === name), name);
          if (crossed && !p.crossable) continue;
          rows.push(
            await page.evaluate(
              ([name, crossed]) => {
                const d = GTRIDiagram.data(name, crossed),
                  svg = GTRIDiagram.svg(name, crossed);
                return {
                  name: (crossed ? '×' : '') + name,
                  types: [...name],
                  marks: d.marks.map((m) => m.kind),
                  names: d.features.map((f) => f.name),
                  finite: d.f.detG < 0,
                  crossings: d.f.crossings,
                  angles: (svg.match(/gtri-angle/g) || []).length,
                  cusps: (svg.match(/gtri-cusp/g) || []).length,
                  dashes: (svg.match(/stroke-dasharray="4 2.7"/g) || []).length,
                };
              },
              [name, crossed]
            )
          );
        }
      assert(rows.length === 16, '16 plain/crossed figures, including all ten named patterns');
      for (const row of rows) {
        assert(
          row.name && row.names.join('') === 'αβγabc',
          'labels match quantity fields: ' + row.name
        );
        assert(row.finite, 'engine figure is realizable: ' + row.name);
        assert(
          row.marks.filter((x) => x === 'side').length === 3,
          'three side labels: ' + row.name
        );
        const vertexTypes = row.name.replace('×', '').slice(0, 3);
        assert(
          row.angles === vertexTypes.split('').filter((x) => x === 'I').length,
          'angle arcs: ' + row.name
        );
        assert(
          row.cusps === vertexTypes.split('').filter((x) => x === 'A').length,
          'ideal cusps: ' + row.name
        );
        assert(
          row.dashes === vertexTypes.split('').filter((x) => x === 'U').length,
          'dashed perpendiculars: ' + row.name
        );
        if (row.name.startsWith('×'))
          assert(row.crossings.some(Boolean), 'genuine crossing: ' + row.name);
      }
      const shown = await page.evaluate(() =>
        GTRI_VARIANTS.map((v) => {
          gtriChooseVariant(v);
          return {
            variant: v,
            pattern: document.getElementById('gtDiagram').dataset.pattern,
            labels: [...document.querySelectorAll('#gtDiagram [data-gd-label]')].map(
              (x) => x.dataset.mathText || x.textContent
            ),
            fields: [...document.querySelectorAll('#gtFields label')]
              .filter((x) => getComputedStyle(x).display !== 'none')
              .map((x) => x.querySelector('input').dataset.gdFeature),
          };
        })
      );
      for (const row of shown) {
        assert(
          row.pattern === row.variant,
          'every picker variant shows its engine diagram: ' + JSON.stringify(row)
        );
        assert(
          row.labels.length === 6 && row.fields.every((x) => row.labels.includes(x)),
          'each visible field is explicit in its diagram: ' + JSON.stringify(row)
        );
      }
      await page.evaluate(() => gtriChooseVariant('IUU'));
      await page.hover('#gtQ0');
      assert(
        (await page.locator('#gtDiagram').getAttribute('data-active-feature')) === 'α',
        'field hover highlights diagram feature'
      );
      await page.locator('#gtDiagram [data-gd-label="α"]').first().hover();
      assert(
        (await page.locator('#gtQ0').getAttribute('data-highlighted')) === 'true',
        'diagram hover highlights its field'
      );
      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      await page.waitForFunction(
        () => document.querySelector('#gtriPanelDiagram [data-gd-label]') !== null
      );
      await page.hover('#q0');
      assert(
        (await page.locator('#gtriPanelDiagram').getAttribute('data-active-feature')) === 'α',
        'HyperTrig field hover'
      );
      await page.locator('#gtriPanelDiagram [data-gd-label="α"]').first().hover();
      assert(
        (await page.locator('#q0').getAttribute('data-highlighted')) === 'true',
        'HyperTrig diagram-to-field hover'
      );
      const sz = await page.locator('#gtriPanelDiagram').boundingBox();
      assert(
        sz.width >= 140 && sz.width <= 190,
        'readable approximately 160 px layout: ' + JSON.stringify(sz)
      );
      await page.fill('#q0', '0');
      await page.press('#q0', 'Tab');
      assert(
        (await page.locator('#gtriPanelDiagram').getAttribute('data-pattern')) === 'AUU',
        'ideal field changes the diagram to its internal type'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 94 Place at centre works in every model and undoes once without preview leakage', async () => {
    const { browser, page, errors } = await launch();
    const mean = (points) => ({
      x: points.reduce((s, q) => s + q.x, 0) / points.length,
      y: points.reduce((s, q) => s + q.y, 0) / points.length,
    });
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      let cases = 0;
      for (const model of ['disk', 'halfplane', 'band', 'klein'])
        for (const kind of ['tessellation', 'triangleTiling', 'domainSurface', 'coordinateGrid']) {
          await page.evaluate(() => {
            HyperFig.state.objects = [];
            HyperFig.state.nextId = 1;
            history = [];
            future = [];
            renderCache.clear();
            HyperFig.selected = new Set();
            HyperFig.state.view.motion = null;
            syncUI();
            HyperFig.render();
          });
          await page.click(`[data-model="${model}"]`);
          let button;
          if (kind.startsWith('domain')) {
            await page.click('[data-tool="fundamental"]');
            await page.selectOption('#domainPreset', 'known');
            button = 'domainPlaceCentre';
          } else {
            if (kind === 'tessellation' || kind === 'triangleTiling') {
              await page.click('[data-tool="tiling"]');
              await page.click(
                kind === 'tessellation' ? '#tilingTessellationMode' : '#tilingTrianglesMode'
              );
            } else await page.click(`[data-tool="${kind}"]`);
            button =
              kind === 'tessellation'
                ? 'tessPlaceCentre'
                : kind === 'triangleTiling'
                  ? 'triPlaceCentre'
                  : 'gridPlaceCentre';
            if (kind === 'coordinateGrid') await page.selectOption('#gridMode', 'polar');
          }
          await page.waitForFunction(
            () => document.querySelector('[data-placement-ghost] path'),
            null,
            { timeout: 5000 }
          );
          const preview = await page.evaluate(() => ({
            ids: HyperFig.state.objects.map((o) => o.id),
            next: HyperFig.state.nextId,
            ghost: document.querySelectorAll('[data-placement-ghost] path').length,
          }));
          assert(
            preview.ids.length === 0 && preview.next === 1,
            'hover made no object or changed nextId: ' + JSON.stringify(preview)
          );
          assert(preview.ghost > 0, kind + ' has a ghost in ' + model);
          await page.click(`#${button}`);
          await page.waitForFunction(() => HyperFig.state.objects.length > 0);
          const result = await page.evaluate((kind) => {
            const os = HyperFig.state.objects,
              o = os.find(
                (object) => object.type === (kind === 'domainSurface' ? 'fundamental' : kind)
              ),
              r = resolve(o.id);
            if (kind === 'coordinateGrid')
              return { kind: o.type, points: [pointValue(os[0])], history: history.length };
            const points =
              r.kind === 'tessellation'
                ? r.tessellation.polygons[0]
                : r.kind === 'triangleTiling'
                  ? r.kind === 'triangleTiling' && r.tiling
                    ? r.tiling.polygons[0].points
                    : r.polygons[0]
                  : r.kind === 'domain'
                    ? r.domain
                    : [];
            return { kind: o.type, result: r.kind, points, history: history.length };
          }, kind);
          assert(result.history === 1, 'one snapshot for ' + kind + ' in ' + model);
          const centre = mean(result.points);
          assert(
            centre && Math.abs(centre.x) < 2e-8 && Math.abs(centre.y) < 2e-8,
            `${model} ${kind} is centred: ${JSON.stringify(centre)}`
          );
          await page.keyboard.press('Control+z');
          assert(
            await page.evaluate(
              () =>
                HyperFig.state.objects.length === 0 &&
                HyperFig.state.nextId === 1 &&
                history.length === 0
            ),
            model + ' ' + kind + ' is one undo, including any centre point'
          );
          cases++;
        }
      assert(cases === 16, 'four tool workflows in all four models');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 95 sources, Advanced options and style-only Selection are explicit', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      assert(
        JSON.stringify(await page.locator('#domainPreset option').allTextContents()) ===
          JSON.stringify(['Known surface', 'Glue my own polygon'])
      );
      await page.selectOption('#domainPreset', 'known');
      assert(
        (await page.isVisible('#triangleSurfaceFields')) &&
          !(await page.isVisible('#domainCustomGuide')) &&
          !(await page.isVisible('#domainPqrFields'))
      );
      await page.selectOption('#knownFamily', 'regularPolygon');
      assert(
        (await page.isVisible('#regularPolygonFields')) &&
          !(await page.isVisible('#triangleChoiceFields'))
      );
      await page.selectOption('#domainPreset', 'custom');
      assert(
        !(await page.isVisible('#domainCustomGuide')) &&
          !(await page.isVisible('#triangleSurfaceFields')),
        'custom-pairing controls are collapsed under Advanced'
      );
      await page.locator('#domainAdvanced summary').click();
      assert(
        await page.isVisible('#domainCustomGuide'),
        'Advanced reveals custom-pairing controls'
      );
      await page.selectOption('#domainKind', 'saved');
      assert(
        (await page.isVisible('#domainSavedRow')) &&
          (await page.evaluate(
            () =>
              document.querySelector('#domainSavedRow').closest('details').id === 'domainAdvanced'
          ))
      );
      assert(
        (await page.locator('#domainPqrFields, #domainRLabel').count()) === 0,
        'the removed reflection parameter controls are gone from new scenes'
      );
      assert(
        await page.evaluate(
          () =>
            TAB_IDS.includes('group') &&
            document.querySelector('[data-panel="group"]') &&
            TOOLS.find((t) => t[0] === 'fundamental')[1] === 'Group action' &&
            ICONS.fundamental
        )
      );
      await page.click('[data-tab="group"]');
      assert(
        await page.evaluate(
          () =>
            !!document.querySelector('#groupPanel') &&
            !document.querySelector('#inspector #groupWordInput') &&
            !document.querySelector('#inspector #clipToDomain') &&
            !document.querySelector('#inspector #createOrbit')
        )
      );
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      await page.click('#canvas', { position: { x: 450, y: 320 } });
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'fundamental')
      );
      const domainId = await page.evaluate(
        () => HyperFig.state.objects.find((o) => o.type === 'fundamental').id
      );
      await page.click('[data-tab="group"]');
      await page.selectOption('#groupDomainPicker', domainId);
      await page.selectOption('#domainPanelLabels', 'letters');
      await round104SettleView(page);
      await page.locator('[data-group-letter="a"]').first().click();
      assert(
        (await page.locator('#groupWordInput').inputValue()).endsWith(' a'),
        'clicking a side letter inserts it into the axis word: ' +
          JSON.stringify({
            value: await page.locator('#groupWordInput').inputValue(),
            selected: await page.evaluate(() => [...selected]),
            panel: await page.locator('#groupPanel').textContent(),
          })
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 95 custom gluing guides and edits real side pairs', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        renderCache.clear();
        const pts = HyperDomain.preset('bolza').points,
          ids = pts.map((z) => HyperFig.constructPoint(z, false, true).id),
          poly = HyperFig.newObject('polygon', { parents: ids });
        HyperFig.selected = new Set([poly.id]);
        setToolOptionsOpen(true);
        HyperFig.commit();
      });
      await page.waitForTimeout(500);
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'custom');
      const side = async (i) => {
        const at = await page.evaluate((i) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'polygon'),
            r = resolve(o.id),
            a = r.points[i],
            b = r.points[(i + 1) % r.points.length];
          return toScreen(H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24)[12]);
        }, i);
        await page.locator('#canvas').click({ position: at });
        await page.waitForTimeout(160);
      };
      await side(0);
      assert((await page.locator('#domainStatus').textContent()).includes('Side a = 1'));
      await side(4);
      await page.waitForFunction(() => document.querySelectorAll('[data-glue-arrow]').length === 2);
      let report = await page.evaluate(() => ({
        pair: HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs[0],
        dashed: document.querySelectorAll('[data-glue-unpaired="true"]').length,
        status: document.getElementById('domainStatus').textContent,
      }));
      assert(
        report.pair.source === 0 &&
          report.pair.target === 4 &&
          report.pair.reflected &&
          report.dashed === 6 &&
          /1 pairs; 6 unpaired sides/.test(report.status),
        'colours, free-side counts and side a/b workflow'
      );
      await page.locator('[data-glue-arrow="0"]').first().click();
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs[0].reflected ===
            false
        ),
        'arrow flips the identification'
      );
      await page.locator('#domainAdvanced summary').click();
      await page.click('#domainUndoPair');
      await page.waitForFunction(() =>
        document.getElementById('domainStatus').textContent.includes('0 pairs; 8 unpaired sides')
      );
      assert(
        await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'fundamental').sidePairs.length === 0
        ),
        'last pair is undone'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 95 Show all systoles creates ordinary persistent objects with measured counts', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => setToolOptionsOpen(true));
      for (const [id, length, count] of [
        ['T2.1', 3.057141839, 12],
        ['T3.1', 3.9359462488, 21],
        ['T3.3', 3.983304782, 24],
        ['T4.2', 4.60318331, 20],
        ['T7.1', 5.7962988907, 126],
      ]) {
        await page.evaluate(() => {
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.selected = new Set();
          renderCache.clear();
          syncDomainOptions();
          HyperFig.render();
        });
        await page.click('[data-tool="fundamental"]');
        await page.selectOption('#domainPreset', 'known');
        await page.selectOption('#knownFamily', 'triangleSurface');
        await page.selectOption('#triangleGenus', id[1]);
        await page.selectOption('#triangleSurface', id);
        await page.click('#canvas', { position: { x: 450, y: 320 } });
        await page.click('[data-tab="group"]');
        const start = Date.now();
        await page.click('#showAllSystoles', { timeout: 180000 });
        const elapsed = Date.now() - start,
          first = await page.evaluate(
            () => HyperFig.state.objects.find((o) => o.mode === 'matrixAxis').id
          );
        await page.evaluate((id) => {
          HyperFig.selected = new Set([id]);
          showTab('selection');
          renderCache.clear();
          HyperFig.render();
        }, first);
        await page.waitForTimeout(180);
        await page.selectOption('#ovDash', '5 3');
        const label = page
          .locator('#inspector label')
          .filter({ hasText: 'Label' })
          .locator('input')
          .first();
        await label.fill('systole');
        await label.press('Tab');
        const report = await page.evaluate(() => {
          const curves = HyperFig.state.objects.filter((o) => o.mode === 'matrixAxis'),
            one = curves[0],
            plain = JSON.parse(saveText());
          loadScene(JSON.stringify(plain));
          const loaded = HyperFig.state.objects.filter((o) => o.mode === 'matrixAxis'),
            result = loaded.map((o) => resolve(o.id));
          return {
            created: curves.length,
            loaded: loaded.length,
            length: Math.min(...result.map((r) => r.length)),
            valid: result.every((r) => r.ok && r.lengthError < 2e-5),
            showLength: curves.every((o) => o.showLength === false),
            plain: plain.objects
              .filter((o) => o.mode === 'matrixAxis')
              .every((o) => typeof o.matrix.a.x === 'number' && typeof o.matrix.b.y === 'number'),
            styled: one.override?.dash === '5 3',
            label: one.label,
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
          };
        });
        assert(
          report.created === count && report.loaded === count,
          id + ' created and restored ' + report.created + ' objects'
        );
        close(report.length, length, 3e-8, id + ' length from created objects');
        assert(
          report.valid &&
            report.showLength &&
            report.plain &&
            report.styled &&
            report.label === 'systole',
          id + ' ordinary editable objects: ' + JSON.stringify(report)
        );
        assert(!/-length/.test(report.tex), 'no automatic length list or spectrum labels');
        assert(
          report.tex.includes('systole') && report.svg.includes('<svg'),
          id + ' ordinary label and export paths'
        );
        if (id === 'T7.1') {
          console.log(`   Round 95 Show all systoles, Macbeath browser timing: ${elapsed} ms`);
          compileTikZ('round95-macbeath-systoles', report.tex, true);
        }
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export const round96At = async (page, z, hover = false) => {
    await waitForInteraction(page);
    const at = await page.evaluate((z) => {
      const p = toScreen(z),
        r = document.getElementById('canvas').getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    }, z);
    if (hover) await page.mouse.move(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await waitForInteraction(page);
  };

test('Round 96 automatic distance waits for Enter/Escape or a third point, with persistent visibility controls', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.evaluate(() => {
        const fr = HyperFig;
        window.__r96points = [
          fr.constructPoint(H.C(0, 0)),
          fr.constructPoint(H.C(0.3, 0)),
          fr.constructPoint(H.C(0, 0.3)),
          fr.constructPoint(H.C(0.3, 0.0)),
        ];
        fr.commit();
      });
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      let got = await page.evaluate(() => ({
        ids: [...steps],
        measures: HyperFig.state.objects.filter((o) => o.type === 'measure').length,
        preview: document.querySelectorAll('[data-preview="distance"]').length,
        prompt: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        got.measures === 0 &&
          got.preview === 1 &&
          got.ids.length === 2 &&
          got.prompt.includes('Enter for the distance'),
        'two points stay an ephemeral pending distance: ' + JSON.stringify(got)
      );
      await page.keyboard.press('Enter');
      await waitForInteraction(page);
      got = await page.evaluate(() => {
        const m = HyperFig.state.objects.at(-1);
        return {
          id: m.id,
          value: measureData(m).value,
          expected: H.dist(H.C(0, 0), H.C(0.3, 0)),
          show: m.show,
          preview: document.querySelectorAll('[data-preview="distance"]').length,
        };
      });
      assert(
        Math.abs(got.value - got.expected) < 2e-7 && got.show && got.preview === 0,
        'Enter commits the right disk distance, visibly: ' + JSON.stringify(got)
      );
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      const before = await page.evaluate(
        () => HyperFig.state.objects.filter((o) => o.type === 'measure').length
      );
      await page.keyboard.press('Escape');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          (before) =>
            tool === 'select' &&
            HyperFig.state.objects.filter((o) => o.type === 'measure').length === before + 1 &&
            document.querySelectorAll('[data-preview="distance"]').length === 0,
          before
        ),
        'Escape commits distance and returns to Select'
      );
      await page.click('[data-tool="measure"]');
      await selectRound96MeasureMode(page, 'auto');
      for (const z of [H.C(0, 0.3), H.C(0, 0), H.C(0.3, 0)]) await round96At(page, z);
      got = await page.evaluate(() => {
        const m = HyperFig.state.objects.at(-1);
        return { type: m.type, value: measureData(m).value, parents: m.parents };
      });
      assert(
        got.type === 'measure' && Math.abs(got.value - (3 * Math.PI) / 2) < 1e-8,
        'automatic third point gives the counterclockwise sector at the second: ' +
          JSON.stringify(got)
      );
      await page.click('[data-tab="settings"]');
      await page.uncheck('#prefShowNewMeasurements');
      assert(
        await page.evaluate(() => !appSettings.showNewMeasurements),
        'preference disables new figure annotations'
      );
      await page.reload();
      await page.waitForTimeout(550);
      assert(
        await page.evaluate(
          () =>
            !appSettings.showNewMeasurements &&
            !document.getElementById('prefShowNewMeasurements').checked
        ),
        'visibility preference persists through reload'
      );
      await page.evaluate(() => {
        const fr = HyperFig;
        fr.constructPoint(H.C(0, 0));
        fr.constructPoint(H.C(0.3, 0));
        fr.commit();
      });
      await page.click('[data-tool="measure"]');
      await round96At(page, H.C(0, 0));
      await round96At(page, H.C(0.3, 0));
      await page.keyboard.press('Enter');
      got = await page.evaluate(() => HyperFig.state.objects.at(-1));
      assert(
        got.type === 'measure' && got.show === false,
        'new measurement honours the off preference'
      );
      await page.evaluate(() => {
        for (const o of HyperFig.state.objects) if (o.type === 'measure') o.show = false;
        HyperFig.commit();
      });
      await page.click('[data-tab="measurements"]');
      await page.click('#showAllMeasurements');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.filter((o) => o.type === 'measure').length > 0 &&
            HyperFig.state.objects.filter((o) => o.type === 'measure').every((o) => o.show)
        ),
        'Show all on figure reveals every stored measurement'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export async function selectRound96MeasureMode(page, mode) {
    await page.selectOption('#measureMode', mode);
  }

export async function round96PolygonAngle(page) {
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.evaluate(() => {
      const fr = HyperFig;
      fr.state.objects = [];
      fr.state.nextId = 1;
      const A = fr.constructPoint(H.C(-0.4, -0.2)),
        B = fr.constructPoint(H.C(0.45, -0.25)),
        C = fr.constructPoint(H.C(0.05, 0.45));
      fr.newObject('polygon', { parents: [A.id, B.id, C.id] });
      fr.commit();
    });
    await page.waitForTimeout(250);
    await page.click('[data-tool="measure"]');
    await page.selectOption('#measureMode', 'angle');
    await round96At(page, H.C(0.0333333333, 0));
    await round96At(page, H.C(0.45, -0.25));
    return page.evaluate(() => {
      const m = HyperFig.state.objects.at(-1),
        p = HyperFig.state.objects.find((o) => o.type === 'polygon');
      return {
        mode: m.mode,
        value: measureData(m).value,
        expected: HyperGeometry.polygonAngles(resolve(p.id).points)[1],
      };
    });
  }
