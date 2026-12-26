import { settleView } from '../lib/harness.mjs';
import { C, H, answerDialog, assert, close, context, fs, html, launchPage, path, root, test, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("152.14 real Fill > Palette menus change fill only and export resolved TikZ", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      const setup = await page.evaluate(() => {
        const fr = HyperFig;
        fr.state.objects = [];
        fr.state.nextId = 1;
        fr.selected = new Set();
        history = [];
        future = [];
        steps = [];
        renderCache.clear();
        const A = fr.constructPoint(H.C(-0.35, -0.2)),
          B = fr.constructPoint(H.C(0.4, -0.1)),
          K = fr.constructPoint(H.C(0.05, 0.4)),
          poly = fr.newObject('polygon', {
            parents: [A.id, B.id, K.id],
            override: { width: 1.6, dash: '1.2 2', fillOpacity: 0.35 },
          });
        fr.selected = new Set([poly.id]);
        fr.commit();
        fitView();
        fr.render();
        window.confirm = () => false;
        return {
          id: poly.id,
          tex: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex,
          svg: fr.exportSVG(),
          saved: saveText(),
        };
      });
      const ordinary = JSON.parse(setup.saved).objects.find((o) => o.id === setup.id);
      assert(
        ordinary.override.fill === undefined &&
          ordinary.override.width === 1.6 &&
          ordinary.override.dash === '1.2 2',
        'ordinary polygon JSON starts unchanged'
      );
      assert(
        (() => {
          const body = setup.tex.split('\\begin{document}').at(-1),
            slices = [
              ...body.matchAll(
                /^\s*\\(?:hypPolygon|hypSegment)\[main,line width=1\.6pt,dotted\]/gm
              ),
            ];
          return slices.length >= 1 && slices.length <= 3 && !setup.tex.includes('\\fill[');
        })(),
        'ordinary unfilled polygon keeps all three hyperbolic sides and has no authored fill'
      );
      assert(
        setup.svg.includes('class="poly-fill"') && setup.svg.includes('fill="none"'),
        'ordinary SVG fill stays none'
      );
      const capture = () =>
        page.evaluate((id) => {
          const o = objectById(id),
            outline = document.querySelector(`#sceneLayer path.object[data-id="${id}"]`),
            fill = document.querySelector(`#sceneLayer path.poly-fill[data-id="${id}"]`);
          return {
            override: { ...o.override },
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: HyperFig.exportSVG(),
            saved: saveText(),
            canvas: {
              stroke: outline.getAttribute('stroke'),
              fill: fill.getAttribute('fill'),
              opacity: fill.getAttribute('fill-opacity'),
            },
          };
        }, setup.id);
      const choose = async (n) => {
        const at = await page.evaluate((id) => {
          const r = resolve(id),
            q = toScreen(H.lerp(r.points[0], r.points[1], 0.5)),
            box = document.getElementById('canvas').getBoundingClientRect();
          return { x: box.left + q.x, y: box.top + q.y, pick: HyperFig.objectAtScreenPoint(q) };
        }, setup.id);
        assert(
          at.pick === setup.id,
          'real right-click target is the polygon: ' + JSON.stringify(at)
        );
        await page.mouse.click(at.x, at.y, { button: 'right' });
        await page.waitForSelector('#contextMenu', { state: 'visible' });
        assert(
          (await page.getAttribute('#contextMenu', 'data-for')) === setup.id,
          'context menu targets only the polygon'
        );
        await page
          .locator('#contextMenu .ctx-item')
          .filter({ hasText: /^Fill$/ })
          .click();
        await page
          .locator('.ctx-submenu [role="menuitem"]')
          .getByText(`Palette ${n}`, { exact: true })
          .click();
        await page.waitForFunction(
          ({ id, n }) =>
            !document.getElementById('contextMenu') &&
            objectById(id).override?.fillColor === `palette:${n - 1}`,
          { id: setup.id, n }
        );
        await waitForInteraction(page);
        return capture();
      };
      const check = (out, n, colour, hex, strokeHex) => {
        const outline = out.tex
            .split('\\begin{document}')
            .at(-1)
            .split('\n')
            .find((l) => l.trim().startsWith('\\hypPolygon[')),
          fill = out.tex.split('\n').find((l) => l.trim().startsWith('\\fill['));
        assert(
          outline &&
            outline.trim().startsWith('\\hypPolygon[main,line width=1.6pt,dotted]') &&
            !outline.includes('fill=palette'),
          `Palette ${n} generated outline: ${outline}`
        );
        assert(
          fill && fill.trim().startsWith(`\\fill[${colour},fill opacity=0.35]`),
          `Palette ${n} generated fill: ${fill}`
        );
        assert(
          out.canvas.stroke === strokeHex &&
            out.canvas.fill === hex &&
            Number(out.canvas.opacity) === 0.35,
          `Palette ${n} canvas: ${JSON.stringify(out.canvas)}`
        );
        assert(
          out.svg.includes(`fill="${hex}"`) && out.svg.includes('fill-opacity="0.35"'),
          `Palette ${n} SVG retains resolved fill`
        );
        const object = JSON.parse(out.saved).objects.find((o) => o.id === setup.id);
        assert(
          object.override.fill === 'palette' &&
            object.override.fillColor === `palette:${n - 1}` &&
            object.override.color === undefined &&
            object.override.fillOpacity === 0.35 &&
            object.override.width === 1.6 &&
            object.override.dash === '1.2 2',
          'scene JSON keeps the internal UI state and other overrides'
        );
      };
      check(await choose(1), 1, 'black', '#000000', '#000000');
      const second = await choose(2);
      check(second, 2, 'red', '#ff0000', '#000000');
      const optionLines = second.tex.split('\n').filter((l) => /^\\(?:hyp\w+|draw|fill)\[/.test(l));
      assert(
        optionLines.every((l) => !l.includes('fill=palette')),
        'no path option list contains the internal marker: ' + optionLines.join('\n')
      );
      compileTikZ('pilot3-palette-fill', second.tex);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("has one version shared by TikZ, SVG, documentation, the changelog and the PR guide", async () => {
    const versionMatches = [...html.matchAll(/const HYPERFIG_VERSION\s*=\s*'([^']+)'/g)];
    assert(
      versionMatches.length === 1 && versionMatches[0][1] === '1.1.0',
      'there is exactly one current application-version declaration'
    );
    const expected = 'HyperFig 1.1.0',
      sources = context.tikzExportSources([], 'disk', 'paper', {
        output: 'standalone',
        macros: 'inline',
        size: 'natural',
      });
    assert(
      sources.tex.startsWith('% ' + expected + '\n'),
      'TikZ starts with the application-version comment'
    );
    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    assert(changelog.startsWith('# Changelog'), 'the file has users as its audience');
    assert(
      changelog.indexOf('## [Unreleased]') <
        changelog.search(/^## \[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}$/m),
      'Unreleased comes before dated versions'
    );
    for (const heading of ['### Added', '### Changed', '### Fixed'])
      assert(changelog.includes(heading), heading + ' uses Keep a Changelog style');
    assert(
      !/Round 9[0-9]|Round [1-8][0-9]/.test(changelog),
      'the history is grouped by milestones, not rounds'
    );
    const contributing = fs.readFileSync(path.join(root, 'CONTRIBUTING.md'), 'utf8');
    assert(
      /round-N/.test(contributing) &&
        /Unreleased/.test(contributing) &&
        /outside reviewer checks the round/.test(contributing),
      'new rounds have branches, changelog entries and outside review'
    );
    const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
    assert(
      /<footer class="hint"><strong>HyperFig 1\.1\.0<\/strong> · <a href="CHANGELOG\.md">Changelog<\/a>/.test(
        docs
      ),
      'the generated docs footer links the version to its history'
    );
    const { browser, page, errors } = await launchPage();
    try {
      const svg = await page.evaluate(() => {
        window.confirm = () => true;
        HyperFig.render();
        return HyperFig.exportSVG();
      });
      assert(
        svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' + expected + ' -->\n'),
        'SVG has an XML-valid leading version comment'
      );
      assert(
        svg.includes('data-generator="' + expected + '"') &&
          svg.includes('<metadata>Generated by ' + expected + '</metadata>'),
        'SVG metadata uses the same version'
      );
      await page.goto('file://' + path.join(root, 'docs.html'));
      assert(
        (await page.locator('footer').textContent()).includes(expected),
        'the offline documentation footer shows the version'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("Mac shortcut labels, page-reachable commands and persistent plane guidance", async () => {
    const { browser, page, errors } = await launchPage();
    const point = () =>
      page.evaluate(() => {
        const o = HyperFig.constructPoint(H.C(0.12, 0.06));
        HyperFig.selected = new Set([o.id]);
        HyperFig.render();
        return HyperFig.state.objects.length;
      });
    const canvasPoint = async () =>
      page.evaluate(() => {
        const r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.53 };
      });
    const pan = async () => {
      const q = await canvasPoint();
      await page.keyboard.down('Space');
      await page.mouse.move(q.x, q.y);
      await page.mouse.down();
      await page.mouse.move(q.x + 28, q.y + 11, { steps: 5 });
      await page.mouse.up();
      await page.keyboard.up('Space');
    };
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await page.reload();
      await settleView(page);
      await page.evaluate(() => {
        for (const key of ['hyperfig.gtriDiagramCollapsed', 'hyperfig.planeGestureHintSeen'])
          localStorage.removeItem(key);
      });
      await page.reload();
      await settleView(page);
      const formatting = await page.evaluate(() => {
        const brackets = ['Ctrl+Shift+]', 'Ctrl+]', 'Ctrl+[', 'Ctrl+Shift+['];
        return {
          mac: IS_MAC_PLATFORM,
          save: formatShortcut('Ctrl+S', true),
          export: formatShortcut('Ctrl+Shift+S', true),
          redo: formatShortcut('Ctrl+Shift+Z / Ctrl+Y', true),
          option: shortcutText('Alt+drag'),
          wheel: shortcutText('Ctrl+wheel'),
          home: formatShortcut('Home'),
          modifiers: formatShortcut('Control+Alt+Shift+S', true),
          windowsSave: formatShortcut('Ctrl+S', false),
          windowsRedo: formatShortcut('Ctrl+Y', false),
          chordBrackets: brackets.map((x) => shortcutChord(x, true)),
          textBrackets: brackets.map((x) => shortcutText(x)),
          windowsBrackets: brackets.map((x) => formatShortcut(x, false)),
          optionBracket: shortcutText('Cmd+Option+Shift+['),
        };
      });
      const expectedBrackets = ['⇧⌘]', '⌘]', '⌘[', '⇧⌘['],
        windowsBrackets = ['Ctrl+Shift+]', 'Ctrl+]', 'Ctrl+[', 'Ctrl+Shift+['];
      assert(
        formatting.mac &&
          formatting.save === '⌘S' &&
          formatting.export === '⇧⌘S' &&
          formatting.redo === '⇧⌘Z' &&
          formatting.option === '⌥-drag' &&
          formatting.wheel === '⌘-scroll' &&
          formatting.home === 'Fn←' &&
          formatting.modifiers === '⌃⌥⇧S',
        'Mac formatter: ' + JSON.stringify(formatting)
      );
      assert(
        formatting.windowsSave === 'Ctrl+S' && formatting.windowsRedo === 'Ctrl+Y',
        'formatter keeps Windows/Linux labels'
      );
      assert(
        JSON.stringify(formatting.chordBrackets) === JSON.stringify(expectedBrackets) &&
          JSON.stringify(formatting.textBrackets) === JSON.stringify(expectedBrackets) &&
          JSON.stringify(formatting.windowsBrackets) === JSON.stringify(windowsBrackets) &&
          formatting.optionBracket === '⌥⇧⌘[',
        'bracket and Option chord formatting: ' + JSON.stringify(formatting)
      );
      const menus = await page.evaluate(() => ({
        newBtn: document.getElementById('newBtn').innerText,
        tikz: document.getElementById('tikzBtn').innerText,
        undo: document.getElementById('undoBtn').getAttribute('aria-label'),
        redo: document.getElementById('redoBtn').getAttribute('aria-label'),
        centre: document.getElementById('centreSelectionBtn').dataset.description,
        appText: document.getElementById('app').innerText,
        documentShortcuts: [...document.querySelectorAll('.shortcut')].map((e) => e.textContent),
        stacking: ['bringFrontBtn', 'bringForwardBtn', 'sendBackwardBtn', 'sendBackBtn'].map(
          (id) => document.getElementById(id).querySelector('.shortcut').textContent
        ),
        altAttributes: [
          ...document.querySelectorAll(
            '[title],[aria-label],[data-description],[data-tip],[data-shortcut]'
          ),
        ].flatMap((e) =>
          ['title', 'aria-label', 'data-description', 'data-tip', 'data-shortcut']
            .map((a) => e.getAttribute(a))
            .filter(Boolean)
            .filter((x) => /Ctrl\+/.test(x))
        ),
      }));
      assert(
        menus.newBtn.includes('⌥N') &&
          menus.tikz.includes('⇧⌘E') &&
          menus.undo === 'Undo (⌘Z)' &&
          menus.redo === 'Redo (⇧⌘Z)',
        'menu promises: ' + JSON.stringify(menus)
      );
      assert(
        JSON.stringify(menus.stacking) === JSON.stringify(['⇧⌘]', '⌘]', '⌘[', '⇧⌘[']),
        're-parented Edit menu has exact Mac bracket labels: ' + JSON.stringify(menus.stacking)
      );
      assert(
        !menus.appText.includes('Ctrl+') &&
          !menus.altAttributes.length &&
          menus.documentShortcuts.every((x) => !x.includes('Ctrl+')),
        'no Ctrl+ text remains in the Mac UI or document-level menus: ' +
          JSON.stringify(menus.altAttributes)
      );
      assert(
        menus.centre.includes('⌥-drag') && menus.centre.includes('Centre on selection'),
        'Centre tooltip advertises the hyperbolic move'
      );
      await page.keyboard.down('Meta');
      await page.keyboard.press('Shift+e');
      await page.keyboard.up('Meta');
      assert(
        await page.locator('#tikzExportDialog').evaluate((e) => e.open),
        'Cmd+Shift+E reaches the TikZ dialog'
      );
      await page.click('#tikzCancel');
      assert((await point()) === 1);
      await page.keyboard.down('Meta');
      await page.keyboard.press('z');
      await page.keyboard.up('Meta');
      assert(await page.evaluate(() => HyperFig.state.objects.length === 0), 'Cmd+Z undoes');
      await page.keyboard.down('Meta');
      await page.keyboard.press('Shift+z');
      await page.keyboard.up('Meta');
      assert(await page.evaluate(() => HyperFig.state.objects.length === 1), 'Cmd+Shift+Z redoes');
      await page.evaluate(() => {
        HyperFig.selected = new Set([HyperFig.state.objects[0].id]);
      });
      await page.keyboard.press('Backspace');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Mac delete arrives as Backspace and deletes the selection'
      );
      await point();
      await page.evaluate(() => {
        state.view.cx = 0.37;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', code: 'ArrowLeft' }));
      });
      assert(
        await page.evaluate(() => state.view.cx === 0),
        'Fn+Left arrives as Home and fits the view'
      );
      await pan();
      assert(
        (await page.textContent('#message')) === '⌥-drag moves the plane hyperbolically',
        'Option-drag hint on first pan'
      );
      await page.evaluate(() => passiveMessage('sentinel'));
      await pan();
      assert(
        (await page.textContent('#message')) === 'sentinel',
        'plane gesture hint never repeats within a session'
      );
      assert(
        await page.evaluate(() => localStorage.getItem('hyperfig.planeGestureHintSeen') === '1'),
        'hint is remembered'
      );
      await page.reload();
      await settleView(page);
      assert(
        await page.evaluate(() => planeGestureHintShown),
        'remembered plane hint survives reload'
      );
      const fallback = await browser.newPage();
      await fallback.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'platform', { configurable: true, value: 'iPad' });
      });
      await fallback.goto('file://' + path.join(root, 'hyperfig.html'));
      assert(
        await fallback.evaluate(() => IS_MAC_PLATFORM && shortcutText('Ctrl+wheel') === '⌘-scroll'),
        'Mac detection falls back to navigator.platform / iPad'
      );
      await fallback.close();
      await page.goto('file://' + path.join(root, 'docs.html'));
      await settleView(page);
      const help = await page
        .locator('#shortcuts-application + .shortcut-table')
        .evaluate((table) => ({
          head: [...table.querySelectorAll('th')].map((e) => e.textContent),
          rows: [...table.querySelectorAll('tbody tr')].map((row) => ({
            id: row.id,
            cells: [...row.cells].map((cell) => cell.textContent),
          })),
        }));
      assert(
        JSON.stringify(help.head) ===
          JSON.stringify(['Windows / Linux', 'Mac', 'Action', 'Details']),
        'one two-platform shortcut table: ' + JSON.stringify(help.head)
      );
      const bracketHelp = {
          'Bring to front': ['Ctrl+Shift+]', '⇧⌘]', 'shortcut-global-ctrl-shift-close-bracket'],
          'Bring forward': ['Ctrl+]', '⌘]', 'shortcut-global-ctrl-close-bracket'],
          'Send backward': ['Ctrl+[', '⌘[', 'shortcut-global-ctrl-open-bracket'],
          'Send to back': ['Ctrl+Shift+[', '⇧⌘[', 'shortcut-global-ctrl-shift-open-bracket'],
        },
        seenBracketRows = new Set();
      for (const { id, cells: row } of help.rows) {
        assert(!row[1].includes('Ctrl+'), 'no Ctrl+ in the Mac help column: ' + row.join(' | '));
        if (row[2] === 'Redo')
          assert(row[1] === '⇧⌘Z' && !row[1].includes('⌘Y'), 'Mac Redo uses only ⇧⌘Z');
        if (row[2] === 'New')
          assert(
            row[0] === 'Alt+N' && row[1] === '⌥N' && row[3].startsWith('New scene'),
            'new shortcut conventions in both columns'
          );
        if (row[2] === 'Recentre')
          assert(row[1].includes('Fn+Left (Home)'), 'Mac fit includes Fn+Left');
        const expected = bracketHelp[row[2]];
        if (expected) {
          seenBracketRows.add(row[2]);
          assert(
            row[0] === expected[0] && row[1] === expected[1] && id === expected[2],
            'exact bracket shortcut docs: ' + JSON.stringify({ id, row })
          );
        }
      }
      assert(seenBracketRows.size === 4, 'all four stacking rows are present');
      await page.close();
      const win = await browser.newPage({ viewport: { width: 1024, height: 768 } });
      await win.goto('file://' + path.join(root, 'hyperfig.html'));
      assert(
        await win.evaluate(
          () => !IS_MAC_PLATFORM && formatShortcut('Ctrl+Shift+S') === 'Ctrl+Shift+S'
        ),
        'ordinary platform detection remains unchanged'
      );
      await win.evaluate(() => {
        HyperFig.constructPoint(H.C(0.2, 0));
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', altKey: true })
        );
      });
      await answerDialog(win, 'discard');
      assert((await win.evaluate(() => HyperFig.state.objects.length)) === 0, 'Alt+N reaches New in the page handler');
      await win.close();
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("Mac Alt+N dead-key simulation preserves guards and the TikZ replacement", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await page.reload();
      await settleView(page);
      assert(
        await page.evaluate(() => IS_MAC_PLATFORM),
        'targeted Mac platform simulation is active'
      );
      await page.evaluate(() => {
        HyperFig.constructPoint(H.C(0.2, 0));
        document.activeElement?.blur();
      });
      await page.keyboard.press('Alt+n');
      await answerDialog(page, 'discard');
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'normal Alt+N reaches New through a real browser key event'
      );
      const out = await page.evaluate(() => {
        const fire = (target, init) => {
            HyperFig.constructPoint(H.C(0.2, 0));
            const before = HyperFig.state.objects.length,
              event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
            target.dispatchEvent(event);
            return {
              before,
              after: HyperFig.state.objects.length,
              prevented: event.defaultPrevented,
            };
          },
          canvas = document.getElementById('canvas');
        const dead = fire(canvas, { key: 'Dead', code: 'KeyN', altKey: true }),
          modified = ['ctrlKey', 'metaKey'].map((mod) =>
            fire(canvas, { key: 'n', code: 'KeyN', altKey: true, [mod]: true })
          );
        const host = document.createElement('div');
        host.innerHTML =
          '<select id="guardSelect"><option>a</option></select><textarea id="guardTextarea"></textarea><div id="guardContent" contenteditable="true" tabindex="0">text</div><div role="dialog"><button id="guardDialogButton">dialog</button></div>';
        document.body.appendChild(host);
        const guarded = [
          '#sceneName',
          '#guardSelect',
          '#guardTextarea',
          '#guardContent',
          '#newBtn',
          '#guardDialogButton',
        ].map((selector) =>
          fire(document.querySelector(selector), { key: 'Dead', code: 'KeyN', altKey: true })
        );
        const oldTikZEvent = new KeyboardEvent('keydown', {
          key: 'T',
          code: 'KeyT',
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(oldTikZEvent);
        return {
          dead,
          modified,
          guarded,
          oldTikZ: {
            open: document.getElementById('tikzExportDialog').open,
            prevented: oldTikZEvent.defaultPrevented,
          },
        };
      });
      await answerDialog(page, 'discard');
      assert(
        out.dead.prevented && (await page.evaluate(() => HyperFig.state.objects.length)) === 0,
        'simulated Mac key=Dead, code=KeyN invokes New and prevents browser handling: ' +
          JSON.stringify(out.dead)
      );
      for (const result of [...out.modified, ...out.guarded])
        assert(
          result.after === result.before && result.prevented,
          'the open in-app dialog blocks subsequent global key events: ' + JSON.stringify(out)
        );
      assert(
        !out.oldTikZ.open && out.oldTikZ.prevented,
        'the open dialog blocks the replaced Ctrl+Shift+T shortcut without invoking TikZ'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("shared generalized-triangle labels are KaTeX SVG glyphs", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => localStorage.removeItem('hyperfig.gtriDiagramCollapsed'));
      await page.reload();
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.waitForFunction(
        () => document.querySelectorAll('#gtDiagram [data-katex="1"]').length === 6
      );
      const labels = await page.evaluate(() =>
        [...document.querySelectorAll('#gtDiagram [data-gd-label]')].map((label) => ({
          name: label.dataset.gdLabel,
          tex: label.dataset.mathSource,
          glyphs: label.querySelectorAll('text').length,
          font: label.querySelector('text')?.getAttribute('font-family'),
          halo: label.getAttribute('stroke-width'),
          foreign: label.querySelector('foreignObject,math') !== null,
        }))
      );
      assert(
        JSON.stringify(labels.map((label) => label.name)) ===
          JSON.stringify(['α', 'β', 'γ', 'a', 'b', 'c'])
      );
      assert(
        JSON.stringify(labels.map((label) => label.tex)) ===
          JSON.stringify(['\\alpha', '\\beta', '\\gamma', 'a', 'b', 'c'])
      );
      for (const label of labels) {
        assert(
          label.glyphs === 1 && label.font === 'KaTeX_Math' && label.halo === '1.1',
          JSON.stringify(label)
        );
        assert(!label.foreign);
      }
      await page.locator('#gtDiagram [data-gd-label="α"]').hover();
      await page.waitForFunction(
        () => document.querySelector('#gtDiagram').dataset.activeFeature === 'α'
      );
      await page.waitForSelector(
        '#gtDiagram .gtri-diagram-feature.is-active[data-gd-feature="α"] .gtri-feature-label'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("generalized-triangle floating diagram, compact controls and cleared labels", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => localStorage.removeItem('hyperfig.gtriDiagramCollapsed'));
      await page.reload();
      await settleView(page);
      await page.click('[data-tool="generalizedTriangle"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.waitForTimeout(200);
      for (const theme of ['light', 'dark']) {
        if (theme === 'dark') await page.click('#themeBtn');
        for (const v of [
          { width: 800, height: 600 },
          { width: 1024, height: 768 },
          { width: 1280, height: 800 },
          { width: 1440, height: 900 },
        ]) {
          await page.setViewportSize(v);
          await waitForInteraction(page);
          const out = await page.evaluate(() => {
            const strip = document.getElementById('toolStrip'),
              leaves = [
                ...document.querySelectorAll('#gtFields input,#gtFields button,#gtSolveRow>button'),
              ]
                .filter((e) => {
                  const r = e.getBoundingClientRect();
                  return r.width && r.height;
                })
                .map((e) => ({
                  name: e.id || e.textContent,
                  rect: e.getBoundingClientRect().toJSON(),
                })),
              intersections = [];
            for (let i = 0; i < leaves.length; i++)
              for (let j = i + 1; j < leaves.length; j++) {
                const a = leaves[i].rect,
                  b = leaves[j].rect;
                if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
                  intersections.push([leaves[i].name, leaves[j].name]);
              }
            const panel = document.getElementById('gtDiagramPanel'),
              r = panel.getBoundingClientRect(),
              x = document.getElementById('viewScrollX').getBoundingClientRect(),
              y = document.getElementById('viewScrollY').getBoundingClientRect();
            return {
              parent: panel.parentElement.id,
              position: getComputedStyle(panel).position,
              width: r.width,
              stripHeight: strip.getBoundingClientRect().height,
              overflow: strip.scrollWidth > strip.clientWidth,
              intersections,
              truncated: [...document.querySelectorAll('.gt-mode-toggle button')]
                .filter((b) => b.scrollWidth > b.clientWidth + 1)
                .map((b) => b.textContent),
              top: r.top >= document.getElementById('toolStrip').getBoundingClientRect().bottom,
              clearScrollbars: r.right <= y.left || r.bottom <= x.top,
              background: getComputedStyle(panel).backgroundColor,
              stripBackground: getComputedStyle(strip).backgroundColor,
            };
          });
          assert(
            out.parent === 'canvasWrap' &&
              out.position === 'absolute' &&
              out.width >= 148 &&
              out.width <= 152 &&
              !out.overflow &&
              out.top &&
              out.clearScrollbars,
            `${theme} ${v.width}: detached panel with clear edges: ${JSON.stringify(out)}`
          );
          assert(
            !out.intersections.length && !out.truncated.length,
            `${theme} ${v.width}: no overlap or truncation: ${JSON.stringify(out)}`
          );
          assert(
            out.stripHeight <= (v.width === 800 ? 225 : 180),
            `${theme} ${v.width}: compact strip height ${out.stripHeight}: ${JSON.stringify(out)}`
          );
          assert(out.background === out.stripBackground, theme + ' follows --panel');
        }
      }
      const labels = await page.evaluate(() => {
        const datasets = [
            'III',
            'IIA',
            'IAA',
            'AAA',
            'IIU',
            'IAU',
            'AAU',
            'IUU',
            'AUU',
            'UUU',
            '×IIU',
            '×IAU',
            '×AAU',
            '×IUU',
            '×AUU',
            '×UUU',
          ].map((name) => GTRIDiagram.data(name.replace('×', ''), name.startsWith('×'))),
          turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
          hits = (a, b, box) => {
            const inside = (q) =>
              q.x >= box.left && q.x <= box.right && q.y >= box.top && q.y <= box.bottom;
            if (inside(a) || inside(b)) return true;
            const corners = [
              { x: box.left, y: box.top },
              { x: box.right, y: box.top },
              { x: box.right, y: box.bottom },
              { x: box.left, y: box.bottom },
            ];
            for (let i = 0; i < 4; i++) {
              const c = corners[i],
                q = corners[(i + 1) % 4],
                s1 = turn(a, b, c),
                s2 = turn(a, b, q),
                s3 = turn(c, q, a),
                s4 = turn(c, q, b);
              if (
                s1 === 0 &&
                c.x >= Math.min(a.x, b.x) &&
                c.x <= Math.max(a.x, b.x) &&
                c.y >= Math.min(a.y, b.y) &&
                c.y <= Math.max(a.y, b.y)
              )
                return true;
              if (
                s2 === 0 &&
                q.x >= Math.min(a.x, b.x) &&
                q.x <= Math.max(a.x, b.x) &&
                q.y >= Math.min(a.y, b.y) &&
                q.y <= Math.max(a.y, b.y)
              )
                return true;
              if (s1 * s2 < 0 && s3 * s4 < 0) return true;
            }
            return false;
          };
        const collisions = [];
        for (const d of datasets)
          d.features.forEach((f, i) => {
            const w = f.type === 'side' ? (f.infinite ? 12 : 8) : 7,
              box = {
                left: f.anchor.x - w,
                right: f.anchor.x + w,
                top: f.anchor.y - 7,
                bottom: f.anchor.y + 7,
              };
            const segments = d.corners
              .map((a, j) => [a, d.corners[(j + 1) % d.corners.length]])
              .concat(d.lines.map((l) => [l.a, l.b]));
            if (segments.some(([a, b]) => hits(a, b, box)))
              collisions.push({
                name: f.name,
                box,
                hits: segments.filter(([a, b]) => hits(a, b, box)),
              });
          });
        return { collisions, svg: document.querySelector('#gtDiagram>svg')?.outerHTML };
      });
      assert(
        !labels.collisions.length,
        'no feature label touches a polygon line: ' + JSON.stringify(labels.collisions)
      );
      assert(
        labels.svg.includes('id="gtri-panel-clip"'),
        'construction extensions stay inside the diagram clip'
      );
      await page.click('#gtDiagramCollapse');
      assert(
        await page.evaluate(
          () =>
            document.getElementById('gtDiagram').hidden &&
            localStorage.getItem('hyperfig.gtriDiagramCollapsed') === '1' &&
            document.getElementById('gtDiagramCollapse').getAttribute('aria-expanded') === 'false'
        ),
        'collapse hides and remembers content'
      );
      await page.reload();
      await settleView(page);
      await page.click('[data-tool="generalizedTriangle"]');
      assert(
        await page.evaluate(() => document.getElementById('gtDiagram').hidden),
        'collapsed state survives reload'
      );
      await page.click('#gtDiagramCollapse');
      assert(
        await page.evaluate(() => !document.getElementById('gtDiagram').hidden),
        'collapse control expands the diagram'
      );
      await page.click('[data-tool="select"]');
      assert(
        await page.locator('#gtDiagramPanel').isHidden(),
        'the canvas panel is shown only while the triangle tool is active'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
