import { C, H, assert, close, context, fs, geo, launchPage, path, root, settleView, spawnSync, test, testFile, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('TikZ dialog disables Margin with the boundary on and TeX width in natural mode', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => openTikZExport());
      let fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        fields.width && fields.margin,
        'natural size with boundary on disables both fields: ' + JSON.stringify(fields)
      );
      await page.uncheck('#tikzBoundary');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        fields.width && !fields.margin,
        'boundary off enables only margin: ' + JSON.stringify(fields)
      );
      await page.selectOption('#tikzSize', 'width');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        !fields.width && !fields.margin,
        'width and boundary off enable both fields: ' + JSON.stringify(fields)
      );
      await page.check('#tikzBoundary');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(
        !fields.width && fields.margin,
        'width mode keeps width enabled and disables margin: ' + JSON.stringify(fields)
      );
      await page.selectOption('#tikzSize', 'natural');
      fields = await page.evaluate(() => ({
        width: tikzWidth.disabled,
        margin: tikzMargin.disabled,
      }));
      assert(fields.width && fields.margin, 'returning to natural disables width again');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('TikZ dialog remembers choices, owns keyboard, downloads package files, and copies only the picture in sty mode', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => {
        window.__downloads = [];
        io.saveText = (name, text, type) => window.__downloads.push({ name, text, type });
      });
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      assert(
        (await page.evaluate(() => document.activeElement.id)) === 'tikzOutput',
        'dialog focuses its first option'
      );
      await page.selectOption('#tikzOutput', 'picture');
      await page.selectOption('#tikzMacros', 'sty');
      await page.selectOption('#tikzSize', 'width');
      await page.fill('#tikzWidth', '8cm');
      await page.click('#tikzDownload');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      let downloads = await page.evaluate(() => window.__downloads);
      assert(
        downloads.length === 2 &&
          downloads[0].name === 'hyperfig-figure.tex' &&
          downloads[1].name === 'hyperfig.sty',
        'package download pair: ' + JSON.stringify(downloads.map((x) => x.name))
      );
      assert(
        downloads[0].text.includes('% needs \\usepackage{hyperfig}') &&
          !downloads[0].text.includes('\\documentclass'),
        'picture-only package source'
      );
      assert(
        downloads[1].text.includes('\\ProvidesPackage{hyperfig}'),
        'proper downloaded package'
      );
      const remembered = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('hyperfig.tikzExport'))
      );
      assert(
        remembered.output === 'picture' &&
          remembered.macros === 'sty' &&
          remembered.size === 'width' &&
          remembered.width === '8cm',
        'localStorage choices: ' + JSON.stringify(remembered)
      );

      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      assert(
        (await page.inputValue('#tikzOutput')) === 'picture' &&
          (await page.inputValue('#tikzMacros')) === 'sty' &&
          (await page.inputValue('#tikzSize')) === 'width' &&
          (await page.inputValue('#tikzWidth')) === '8cm',
        'dialog restores choices'
      );
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        document.execCommand = (cmd) => {
          if (cmd === 'copy') {
            window.__clipboard = document.activeElement.value;
            return true;
          }
          return false;
        };
      });
      await page.click('#tikzCopy');
      await page.waitForFunction(() => typeof window.__clipboard === 'string');
      const clipboard = await page.evaluate(() => window.__clipboard);
      assert(
        clipboard.includes('% needs \\usepackage{hyperfig}') &&
          !clipboard.includes('\\ProvidesPackage') &&
          !clipboard.includes('\\documentclass'),
        'sty clipboard copies only picture: ' + clipboard.slice(0, 150)
      );
      assert(
        (await page.textContent('#message')).includes('Copied TikZ picture'),
        'package-only copy is explained without duplicating the current tool prompt'
      );
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);

      await page.click('[data-tool="point"]');
      await page.locator('#canvas').click();
      await settleView(page);
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      await page.selectOption('#tikzOutput', 'standalone');
      await page.selectOption('#tikzMacros', 'inline');
      await page.selectOption('#tikzSize', 'natural');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      downloads = await page.evaluate(() => window.__downloads);
      assert(
        downloads.length === 3 &&
          downloads[2].name === 'hyperfig-figure.tex' &&
          downloads[2].text.includes('\\documentclass[tikz,border=4pt]{standalone}') &&
          downloads[2].text.includes('\\providecommand{\\hypPoint}'),
        'Enter downloads inline standalone'
      );
      await page.keyboard.press('Control+Shift+E');
      await page.waitForFunction(() => document.getElementById('tikzExportDialog').open);
      await page.click('#tikzCancel');
      await page.waitForFunction(() => !document.getElementById('tikzExportDialog').open);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Help and ? open offline docs in noopener tabs; docs search filters tools and sections', async () => {
    const { browser, page, errors } = await launchPage(),
      external = [],
      popupErrors = [];
    try {
      await page.context().route(/^https?:\/\//, (route) => {
        external.push(route.request().url());
        return route.abort();
      });
      await page.evaluate(() => {
        window.__docsOpens = [];
        const open = window.open;
        window.open = function (...args) {
          window.__docsOpens.push(args);
          return open.apply(this, args);
        };
      });
      await page.click('#themeBtn'); // docs use the same saved theme, then fall back to prefers-color-scheme
      const openFrom = async (selector) => {
        const waiting = page.waitForEvent('popup');
        await page.click(selector);
        const popup = await waiting;
        popup.on('pageerror', (e) => popupErrors.push(e.message));
        await popup.waitForLoadState('domcontentloaded');
        return popup;
      };
      await page.click('#menuBtn-help');
      const doc = await openFrom('#docsBtn');
      assert(
        doc.url() === 'file://' + path.join(root, 'docs.html'),
        'Documentation URL: ' + doc.url()
      );
      assert(
        await doc.evaluate(() => window.opener === null),
        'Documentation retains window.opener'
      );
      assert(
        await doc.evaluate(
          () => document.documentElement.dataset.theme === 'dark' && document.fonts.size === 20
        ),
        'saved dark theme and 20 bundled fonts'
      );
      await doc.fill('#docSearch', 'horocycle');
      await doc.waitForFunction(
        () =>
          !document.getElementById('tool-horocycle').hidden &&
          document.getElementById('tool-point').hidden
      );
      const filtered = await doc.evaluate(() => ({
        sections: [...document.querySelectorAll('main .doc-section')]
          .filter((x) => !x.hidden)
          .map((x) => x.id),
        tools: [...document.querySelectorAll('main .tool')]
          .filter((x) => !x.hidden)
          .map((x) => x.id),
      }));
      assert(
        filtered.tools.length === 2 &&
          filtered.tools.includes('tool-horocycle') &&
          filtered.tools.includes('tool-coordinateGrid'),
        'tool filtering: ' + JSON.stringify(filtered)
      );
      assert(
        filtered.sections.includes('tools-curves') &&
          !filtered.sections.includes('getting-started'),
        'section filtering: ' + JSON.stringify(filtered)
      );
      await doc.fill('#docSearch', 'no-such-feature-123');
      assert(
        await doc.evaluate(
          () =>
            !document.getElementById('empty').hidden &&
            [...document.querySelectorAll('main .doc-section')].every((x) => x.hidden)
        ),
        'empty search result'
      );
      await doc.close();

      await page.click('#menuBtn-help');
      const shortcuts = await openFrom('#shortcutsBtn');
      assert(
        new URL(shortcuts.url()).hash === '#shortcuts',
        'Keyboard shortcuts URL: ' + shortcuts.url()
      );
      assert(
        await shortcuts.evaluate(
          () => window.opener === null && document.getElementById('shortcuts')
        ),
        'shortcuts anchor and noopener'
      );
      await shortcuts.close();

      const waitingQuestion = page.waitForEvent('popup');
      await page.keyboard.press('?');
      const question = await waitingQuestion;
      await question.waitForLoadState('domcontentloaded');
      assert(
        new URL(question.url()).hash === '#shortcuts',
        '? must open #shortcuts: ' + question.url()
      );
      assert(await question.evaluate(() => window.opener === null), '? tab retains window.opener');
      await question.close();
      const calls = await page.evaluate(() => window.__docsOpens);
      assert(
        calls.length === 3 && calls.every((x) => x[1] === '_blank' && x[2] === 'noopener'),
        'window.open arguments: ' + JSON.stringify(calls)
      );
      assert(
        calls[0][0] === 'docs.html' &&
          calls[1][0] === 'docs.html#shortcuts' &&
          calls[2][0] === 'docs.html#shortcuts',
        JSON.stringify(calls)
      );

      await page.goto('file://' + path.join(root, 'hypertrig.html'));
      const gtriDoc = await openFrom('#helpLink');
      assert(
        new URL(gtriDoc.url()).hash === '#gtriangles',
        'generalized-triangle Help anchor: ' + gtriDoc.url()
      );
      assert(
        await gtriDoc.evaluate(
          () => window.opener === null && document.getElementById('gtriangles')
        ),
        'HyperTrig Help is a noopener documentation tab'
      );
      await gtriDoc.close();
      assert(external.length === 0, 'external requests: ' + JSON.stringify(external));
      assert(!errors.length && !popupErrors.length, [...errors, ...popupErrors].join(' | '));
    } finally {
      await browser.close();
    }
  });

test('standard colours reach overrides, recent swatches, TikZ and SVG; legacy sheets stay saved', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.styles = clonePreset('paper');
        const A = fr.constructPoint(H.C(-0.3, 0)),
          B = fr.constructPoint(H.C(0.3, 0.2)),
          g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.4) }),
          m = fr.newObject('measure', { parents: [A.id, B.id], show: true, mode: 'distance' });
        fr.render();
        window.confirm = () => true;
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG();
        fr.selected = new Set([hc.id]);
        fr.updateInspector();
        return {
          hc: hc.id,
          tex,
          svg,
          titles: [
            ...document.querySelectorAll('#inspector .ovpalette:not(.recent-colours) .sw'),
          ].map((b) => b.title),
        };
      });
      assert(
        setup.titles.join('|') === 'black|red|blue|green!60!black|orange|violet|gray|white',
        'default palette and xcolor tooltips: ' + setup.titles
      );
      assert(
        setup.tex.includes('hypHypercycleStyle/.style={draw=blue'),
        'default hypercycle TikZ is draw=blue'
      );
      assert(
        setup.tex.includes('measurement/.style={draw=red!70!black') &&
          setup.tex.includes('measurementLabel/.style={text=red!70!black'),
        'measurement TikZ uses red!70!black'
      );
      assert(
        setup.svg.includes('stroke="#000000"') && setup.svg.includes('#b30000'),
        'SVG resolves default curve black and measurement colours'
      );
      await page.fill('#ovColorText', '#1F77B4');
      await page.locator('#ovColorText').press('Tab');
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === '#1f77b4',
        'hex input accepts and normalizes uppercase and optional hash'
      );
      await page.fill('#ovColorText', 'green!60!black');
      await page.locator('#ovColorText').press('Tab');
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === 'green!60!black',
        'xcolor expression is stored exactly'
      );
      const recent = await page.evaluate(() => {
        applyObjectColour([HyperFig.selected.values().next().value], 'red!70!black');
        for (let i = 1; i <= 9; i++)
          applyObjectColour([HyperFig.selected.values().next().value], '#0' + i + '0000');
        return {
          values: recentColours(),
          buttons: document.querySelectorAll('#ovRecentColours .sw').length,
        };
      });
      assert(
        recent.values.length === 8 &&
          recent.values[0] === '#090000' &&
          recent.values.at(-1) === '#020000' &&
          recent.buttons <= 8,
        'most recent eight colours, newest first, no ninth entry: ' + JSON.stringify(recent)
      );
      await page.fill('#ovColorText', 'not-a-colour');
      await page.locator('#ovColorText').press('Tab');
      await page.waitForFunction(() =>
        document.getElementById('toolInstruction').textContent.includes('Invalid colour')
      );
      assert(
        (await page.textContent('#toolInstruction')).includes('Invalid colour'),
        'invalid input explains the accepted colour syntax'
      );
      assert(
        (await page.evaluate((id) => objectById(id).override.color, setup.hc)) === '#090000',
        'invalid input does not change the object colour'
      );
      const legacy = await page.evaluate(() => {
        const fr = HyperFig,
          scene = HyperFigApp.getScene();
        scene.styles.styles.main.color = '#20242a';
        scene.styles.styles.construction.color = '#7a828c';
        scene.styles.styles.accent.color = '#1769aa';
        scene.styles.styles.measure.color = '#a33a16';
        scene.styles.styles.measurement.color = '#a33a16';
        const saved = JSON.stringify(scene.styles);
        HyperFigApp.loadScene(JSON.stringify(scene));
        const unchanged = JSON.stringify(fr.state.styles) === saved,
          tex = fr.exportTikZ(),
          clipped = {
            version: 1,
            name: 'Clipped',
            objects: [],
            nextId: 1,
            view: { model: 'disk' },
          };
        HyperFigApp.loadScene(JSON.stringify(clipped));
        return {
          unchanged,
          oldRgb: tex.includes('{rgb,255:red,32;green,36;blue,42}'),
          clippedDefault: fr.state.styles.styles.main.color,
          clippedPreset: fr.state.styles.preset,
        };
      });
      assert(
        legacy.unchanged && legacy.oldRgb,
        'legacy scene styles and their RGB TikZ are unchanged: ' + JSON.stringify(legacy)
      );
      assert(
        legacy.clippedDefault === 'black' && legacy.clippedPreset === 'paper',
        'a clipped scene with no explicit styles gets the new defaults'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('parameters update only dependents, save, undo once per drag/play and export frame ZIPs', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.click('#tab-settings');
      await page.click('#addParameter');
      await page.fill('#paramValue0', '0.2');
      await page.locator('#paramValue0').press('Tab');
      const setup = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.2, 0)),
          D = fr.constructPoint(H.C(-0.2, 0.1)),
          E = fr.constructPoint(H.C(0.3, 0.3));
        fr.newObject('geodesic', { parents: [D.id, E.id] });
        const c = fr.newObject('circle', { parents: [A.id], radius: H.parseExpr('acosh(2)+t') });
        fr.commit();
        fr.render();
        return {
          id: c.id,
          other: fr.state.objects.find((o) => o.type === 'geodesic').id,
          before: history.length,
        };
      });
      await page.locator('#paramSlider0').evaluate((el) => {
        el.value = '0.6';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await waitForInteraction(page);
      const live = await page.evaluate(
        ({ id, other, before }) => {
          const fr = HyperFig,
            scene = JSON.parse(saveText());
          return {
            radius: fr.resolve(id).radius,
            expected: Math.acosh(2) + 0.6,
            history: history.length - before,
            sameParameter: scene.parameters[0].name === 't' && scene.parameters[0].value.v === 0.6,
            saved: scene,
            otherId: other,
          };
        },
        { ...setup }
      );
      close(live.radius, live.expected, 1e-12, 'slider updates acosh(2)+t');
      assert(live.history === 1, 'one undo step per slider drag');
      assert(live.sameParameter, 'parameter and current value save to JSON');
      await page.evaluate(() => HyperFig.undo());
      close(
        await page.evaluate(() => parameterValues().t),
        0.2,
        1e-12,
        'undo restores value before drag'
      );
      const roundtrip = await page.evaluate((saved) => {
        HyperFigApp.loadScene(JSON.stringify(saved));
        const fr = HyperFig,
          c = fr.state.objects.find((o) => o.type === 'circle');
        return {
          params: fr.state.parameters,
          radius: fr.resolve(c.id).radius,
          expr: H.pretty(c.radius),
        };
      }, live.saved);
      assert(
        roundtrip.params.length === 1 &&
          roundtrip.radius === live.expected &&
          roundtrip.expr === 'acosh 2 + t',
        'save/load preserves parameters and expressions'
      );
      await page.fill('#angleSnap', 't/4');
      await page.locator('#angleSnap').press('Tab');
      close(
        await page.evaluate(() => objectNumber(HyperFig.state.angleSnap)),
        0.15,
        1e-12,
        'angle snapping evaluates t/4'
      );
      await page.fill('#angleSnap', '2*t');
      await page.locator('#angleSnap').press('Tab');
      const settings = await page.evaluate(() => ({
        angle: objectNumber(HyperFig.state.angleSnap),
        saved: JSON.parse(saveText()),
      }));
      close(settings.angle, 1.2, 1e-12, 'angle snapping evaluates 2*t');
      assert(settings.saved.angleSnap.k === 'op', 'angle-snap expressions persist in JSON');
      const playBefore = await page.evaluate(() => ({
        value: parameterValues().t,
        history: history.length,
      }));
      await page.click('#paramPlay0');
      await page.waitForTimeout(220);
      const running = await page.evaluate(() => ({
        running: parameterAnimations.size,
        history: history.length,
      }));
      assert(running.running === 1, 'play button starts animation');
      await page.click('#paramPlay0');
      const stopped = await page.evaluate(() => ({
        running: parameterAnimations.size,
        history: history.length,
        value: parameterValues().t,
      }));
      assert(
        stopped.running === 0 &&
          stopped.history === running.history + 1 &&
          stopped.value !== playBefore.value &&
          running.history === playBefore.history,
        'pause creates one history step, not one per animation tick: ' +
          JSON.stringify({ playBefore, running, stopped })
      );
      const frames = await page.evaluate(async () => {
        window.confirm = () => true;
        const before = parameterValues().t,
          tikz = await exportAnimationFrames('t', 4, 'tikz'),
          svg = await exportAnimationFrames('t', 4, 'svg'),
          header = (b) =>
            b
              .slice(0, 4)
              .arrayBuffer()
              .then((a) => [...new Uint8Array(a)]);
        return {
          tikCount: tikz.count,
          tikFiles: tikz.files,
          tikHeader: await header(tikz.blob),
          wrapper: tikz.files.at(-1).data,
          svgCount: svg.count,
          svgFiles: svg.files.map((f) => f.name),
          svgHeader: await header(svg.blob),
          tikzZip: await tikz.blob.arrayBuffer().then((a) => [...new Uint8Array(a)]),
          svgZip: await svg.blob.arrayBuffer().then((a) => [...new Uint8Array(a)]),
          before,
          after: parameterValues().t,
        };
      });
      assert(
        frames.tikCount === 5 &&
          frames.tikFiles.length === 5 &&
          frames.tikFiles.at(-1).name === 'beamer.tex' &&
          frames.wrapper.includes('\\foreach') &&
          frames.wrapper.includes('documentclass{beamer}') &&
          frames.wrapper.includes('{000,001,002,003}'),
        'four TikZ frames plus beamer wrapper: ' + frames.tikFiles
      );
      assert(
        frames.svgCount === 4 &&
          frames.svgFiles.length === 4 &&
          frames.svgFiles.every((n, i) => n === `frame-00${i}.svg`),
        'four SVG frames: ' + frames.svgFiles
      );
      const frameDir = testFile('round50-frame-check');
      fs.mkdirSync(frameDir, { recursive: true });
      for (const file of frames.tikFiles)
        fs.writeFileSync(path.join(frameDir, file.name), file.data);
      const beamer = spawnSync(
        'latexmk',
        ['-pdf', '-interaction=nonstopmode', '-halt-on-error', '-outdir=out', 'beamer.tex'],
        { cwd: frameDir, encoding: 'utf8', timeout: 120000 }
      );
      assert(
        beamer.status === 0,
        'beamer wrapper compiles generated frames: ' + beamer.stdout + beamer.stderr
      );
      assert(fs.existsSync(path.join(frameDir, 'out', 'beamer.pdf')), 'beamer PDF exists');
      assert(
        frames.tikHeader.join(',') === '80,75,3,4' && frames.svgHeader.join(',') === '80,75,3,4',
        'valid ZIP signatures'
      );
      assert(frames.before === frames.after, 'frame export restores current parameter value');
      for (const [format, values] of [
        ['svg', frames.svgZip],
        ['tikz', frames.tikzZip],
      ]) {
        const bytes = Buffer.from(values),
          file = testFile('round67-frames-' + format + '.zip');
        fs.writeFileSync(file, bytes);
        const eocd = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
        assert(eocd >= 0, format + ': end record exists');
        const centralOffset = bytes.readUInt32LE(eocd + 16),
          centralSize = bytes.readUInt32LE(eocd + 12),
          count = bytes.readUInt16LE(eocd + 10);
        assert(
          centralOffset + centralSize === eocd,
          format + ': central-directory offset and size match the actual end position'
        );
        let at = centralOffset;
        for (let i = 0; i < count; i++) {
          assert(
            bytes.readUInt32LE(at) === 0x02014b50,
            format + ': central entry ' + i + ' is 46-byte aligned'
          );
          const nameLength = bytes.readUInt16LE(at + 28),
            extraLength = bytes.readUInt16LE(at + 30),
            commentLength = bytes.readUInt16LE(at + 32),
            local = bytes.readUInt32LE(at + 42);
          assert(
            bytes.readUInt32LE(local) === 0x04034b50,
            format + ': central entry ' + i + ' points to its local header'
          );
          at += 46 + nameLength + extraLength + commentLength;
        }
        assert(at === eocd, format + ': all central records accounted for');
        const reader = spawnSync(
          'python3',
          [
            '-c',
            "import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); bad=z.testzip(); print(json.dumps({'bad':bad,'entries':z.namelist()}));sys.exit(1 if bad else 0)",
            file,
          ],
          { encoding: 'utf8' }
        );
        assert(reader.status === 0, format + ': Python zipfile: ' + reader.stdout + reader.stderr);
        assert(
          reader.stdout.includes('"bad": null'),
          format + ': every entry passes CRC parsing: ' + reader.stdout
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('band model maps all object paths, boundaries and exports consistently', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = HyperFig,
          A = fr.constructPoint(H.C(-0.25, 0.1)),
          B = fr.constructPoint(H.C(0.35, 0.2)),
          K = fr.constructPoint(H.C(0.1, 0.4)),
          D = fr.constructPoint(H.C(-0.5, 0)),
          E = fr.constructPoint(H.C(0.5, 0)),
          xi = fr.constructPoint(H.C(1, 0), true),
          g = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          hc = fr.newObject('hypercycle', { parents: [g.id], distance: H.Num(0.25) }),
          circle = fr.newObject('circle', { parents: [A.id], radius: H.Num(0.6) }),
          horo = fr.newObject('horocycle', { parents: [xi.id, A.id] }),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, K.id] }),
          tiling = fr.newObject('triangleTiling', { p: 2, q: 3, r: 7, layers: 1 }),
          grid = fr.newObject('coordinateGrid', {
            mode: 'polar',
            parents: [A.id],
            space: H.Num(0.3),
            second: H.Num(0.5),
            n: 1,
            k: 4,
            start: H.Num(0),
          });
        setModel('band');
        fr.render();
        window.confirm = () => true;
        const items = fr.exportItems(),
          tex = fr.exportTikZ(),
          svg = fr.exportSVG(),
          sampled = tilingSides(fr.resolve(tiling.id).tiling.triangles[0].points, 'band'),
          geo = H.sampleGeodesic(fr.resolve(g.id).geo, 24).map(H.band),
          roundtrip = geo.map((p) => H.fromBand(p));
        return {
          model: fr.state.view.model,
          items: items.length,
          paths: items.filter((x) => x.kind === 'path').length,
          tileSampled: sampled.every(
            (s) =>
              s.kind === 'tileSamples' && s.points.every((p) => Math.abs(p.y) < Math.PI / 2 + 1e-8)
          ),
          finite: items.every(
            (x) => !x.points || x.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
          ),
          tex,
          svg,
          boundaries: document.querySelectorAll('[data-boundary]').length,
          geo,
          roundtrip,
          nativeCircle: tex.includes('\\hypCircle['),
        };
      });
      assert(out.model === 'band' && out.boundaries === 2, 'fourth view has two boundary lines');
      assert(
        out.geo.every((p) => Math.abs(p.y) < 1e-8 && Number.isFinite(p.x) && Number.isFinite(p.y)),
        'axis geodesic is horizontal with finite sampled chart values'
      );
      for (const p of [out.geo[0], out.geo.at(-1)])
        assert(Math.abs(p.y) < 1e-8, 'geodesic approaches the correct boundary line y=0');
      assert(
        out.tileSampled && out.finite && out.paths >= 5,
        'geodesics, circles, hypercycles, horocycles, tilings and grids use finite sampled band paths'
      );
      assert(
        out.tex.includes('band model') &&
          out.tex.includes('1.5708') &&
          out.tex.includes('\\clip (-5,-1.5708) rectangle (5,1.5708)'),
        'TikZ band boundaries and clipping'
      );
      assert(!out.nativeCircle, 'band circles use sampled paths, not the Poincaré-circle macro');
      assert(
        out.svg.includes('<svg') && out.svg.includes('data-generator="HyperFig 1.1.0"'),
        'SVG band export exists'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-band-model', out.tex, true);
      await page.evaluate(() => {
        setModel('disk');
        document.activeElement.blur();
      });
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'halfplane',
        'M disk to half-plane'
      );
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'band',
        'M half-plane to band'
      );
      await page.keyboard.press('m');
      assert((await page.evaluate(() => HyperFig.state.view.model)) === 'klein', 'M band to Klein');
      await page.keyboard.press('m');
      assert(
        (await page.evaluate(() => HyperFig.state.view.model)) === 'disk',
        'M Klein back to disk'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('PNG scales and backgrounds, clipboard actions and compressed scene links', async () => {
    const { browser, page, errors } = await launchPage();
    let other;
    try {
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.constructPoint(H.C(0.2, 0.1));
        window.confirm = () => true;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (text) => (window.__clip = text) },
          configurable: true,
        });
        return {
          w: svgDimensionsFromExport(fr.exportSVG()).width,
          h: svgDimensionsFromExport(fr.exportSVG()).height,
        };
      });
      const transparent = await page.evaluate(async () => {
        const r = await exportPNG(1, 'transparent');
        return {
          w: r.width,
          h: r.height,
          signature: [...new Uint8Array(await r.blob.slice(0, 8).arrayBuffer())],
        };
      });
      assert(
        transparent.w === Math.round(setup.w) && transparent.h === Math.round(setup.h),
        'PNG 1× retains SVG dimensions'
      );
      assert(transparent.signature.join(',') === '137,80,78,71,13,10,26,10', 'PNG file signature');
      const white = await page.evaluate(async () => {
        const r = await exportPNG(2, 'white'),
          bitmap = await createImageBitmap(r.blob),
          canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const c = canvas.getContext('2d');
        c.drawImage(bitmap, 0, 0);
        return { w: r.width, h: r.height, pixel: [...c.getImageData(0, 0, 1, 1).data] };
      });
      assert(
        white.w === Math.round(setup.w * 2) && white.h === Math.round(setup.h * 2),
        'PNG 2× doubles dimensions'
      );
      assert(white.pixel.join(',') === '255,255,255,255', 'white background is opaque');
      const svg = await page.evaluate(async () => {
        await copySVGToClipboard();
        return window.__clip;
      });
      assert(
        svg.includes('<svg') && svg.includes('data-generator="HyperFig 1.1.0"'),
        'Copy SVG puts standalone SVG on the clipboard'
      );
      assert(
        (await page.locator('#copyTikZBtn').count()) === 1,
        'Export menu has a Copy TikZ action'
      );
      await page.evaluate(async () => {
        await copyTikZ();
      });
      const tikz = await page.evaluate(() => window.__clip);
      assert(
        tikz.includes('\\hypPoint') && tikz.includes('\\tikzset{main/.style={draw=black'),
        'Export menu Copy TikZ puts current document on the clipboard'
      );
      const shared = await page.evaluate(async () => {
        const link = await shareSceneLink();
        return { link, clip: window.__clip };
      });
      assert(shared.link === shared.clip, 'Copy link returns the copied URL');
      assert(shared.link.includes('#scene='), 'share URL carries compressed scene data');
      other = await browser.newPage();
      await other.goto(shared.link);
      await other.waitForFunction(() => HyperFig.state.objects.length === 1);
      assert(
        await other.evaluate(() => {
          const p = HyperFig.resolve(HyperFig.state.objects[0].id).point;
          return p.x === 0.2 && p.y === 0.1;
        }),
        'opening a shared link restores the exact point'
      );
      const repeated = await other.evaluate(async () => {
        const json = saveText(),
          compressed = await transformDeflate(new TextEncoder().encode(json)),
          decoded = new TextDecoder().decode(await transformDeflate(compressed, true));
        return decoded === json;
      });
      assert(repeated, 'deflate round trip preserves JSON byte for byte');
      assert(!errors.length, errors.join(' | '));
    } finally {
      if (other) await other.close();
      await browser.close();
    }
  });
