import { C, H, KEYS, P, PRESETS, assert, close, context, findInvalidInlineMath, fs, geo, html, launchPage, path, root, waitForRender, test, waitForInteraction } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 99 documentation renders every literal math span and cites the bibliography sources', async () => {
    const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8');
    const sections = [...docs.matchAll(/<section class="doc-section"[^>]*>[\s\S]*?<\/section>/g)];
    assert(sections.length >= 20, 'documentation checks cover every section, not just Isometries');
    for (const [index, section] of sections.entries()) {
      const id = /id="([^"]+)"/.exec(section[0])?.[1] || String(index);
      assert(
        findInvalidInlineMath(section[0]).length === 0,
        'literal TeX/control characters in ' +
          id +
          ': ' +
          findInvalidInlineMath(section[0]).join(' | ')
      );
    }
    const fixtures = [
      '$z mapsto z+t$',
      '$2' + String.fromCharCode(9) + 'times2$',
      '$begin{pmatrix}' + String.fromCharCode(8) + '$',
    ].join('\n');
    assert(
      findInvalidInlineMath(fixtures).length === 3,
      'the validator rejects a bare command, a tab and a backspace in formula text'
    );
    assert(
      !findInvalidInlineMath(String.raw`\newcommand\?`).length,
      'valid formula input is unchanged'
    );
    const generator = fs.readFileSync(path.join(root, 'scripts', 'generate-docs.mjs'), 'utf8');
    assert(
      /section\(\s*'isometries',\s*'Isometries',\s*String\.raw`/.test(generator) &&
        /section\(\s*'grids',\s*'Coordinate grids',\s*String\.raw`/.test(generator),
      'raw rich-text templates preserve TeX slashes'
    );
    assert(
      /const invalidMath\s*=\s*findInvalidInlineMath\(html\);\s*if\s*\(invalidMath\.length\)\s*throw Error/.test(
        generator
      ),
      'generation refuses unsafe literal formula text'
    );
    for (const [id, title] of Object.entries({
      reference_tilings: 'Triangle tilings',
      reference_trigonometry: 'Trigonometry',
      reference_surfaces: 'Surface presets',
      reference_systoles: 'Systoles',
      reference_checking: 'Checking the list',
    }))
      assert(
        docs.includes('id="' + id.replaceAll('_', '-') + '"') &&
          docs.includes('<a href="#' + id.replaceAll('_', '-') + '">' + title + '</a>'),
        title + ' bibliography group'
      );
    for (const citation of [
      'Craig D. Hodgson and Jeffrey R. Weeks',
      'Experimental Mathematics 3 (1994), no. 4, 261–274',
      'Contemporary Mathematics 629 (2014), 77–97',
      'TriangleGroupQuotients101.txt',
      'library.msri.org/books/gt3m',
      'Section 2.4',
    ])
      assert(docs.includes(citation), 'bibliography metadata: ' + citation);
    assert(
      docs.includes('of the deduplication or of geometric side pairings'),
      'verification wording is deduplication'
    );
    assert(!docs.includes('spectral deduplication'), 'outdated spectral wording is absent');
    const bibliographyTitle =
      'Symmetries, isometries and length spectra of closed hyperbolic three-manifolds';
    assert(
      !/\bspectr/i.test(docs.replaceAll(bibliographyTitle, '')),
      'docs mention no prohibited terminology outside the bibliographic title'
    );
    assert(
      !/\bspectr/i.test(
        fs
          .readFileSync(path.join(root, 'README.md'), 'utf8')
          .replace(/\s+/g, ' ')
          .replaceAll(bibliographyTitle, '')
          .replaceAll('Geometry and Spectra of Compact Riemann Surfaces', '')
      ),
      'README also avoids the removed terminology'
    );
    assert(
      !/\bspectr/i.test(generator.replaceAll(bibliographyTitle, '')),
      'generator text also avoids the removed terminology'
    );
    const appWithoutVendor = html.replace(/<script id="katex-script">[\s\S]*?<\/script>/, '');
    assert(
      !/\bspectr/i.test(appWithoutVendor),
      'app text and comments avoid the prohibited terminology'
    );
    assert(
      appWithoutVendor.includes(
        '// The finite-search bound below is due to Craig D. Hodgson and Jeffrey R. Weeks.'
      ),
      'complete() names the source of its finite systole bound'
    );
    const { browser, page, errors } = await launchPage();
    try {
      await page.goto('file://' + path.join(root, 'docs.html'));
      const out = await page.evaluate(() => {
        const formulas = [...document.querySelectorAll('.math .katex')],
          isometryList = document.getElementById('isometries-definitions').nextElementSibling,
          referenceGroups = [
            ...document.querySelectorAll(
              '#reference-tilings,#reference-trigonometry,#reference-surfaces,#reference-systoles,#reference-checking'
            ),
          ];
        return {
          formulas: formulas.length,
          zeroWidth: formulas.filter((e) => e.getBoundingClientRect().width <= 0).length,
          isometryFormulas: isometryList.querySelectorAll('.katex').length,
          isometryText: isometryList.textContent,
          gridFormulas: document.getElementById('grids').querySelectorAll('.katex').length,
          groups: referenceGroups.map((e) => ({
            id: e.id,
            sentences: e.nextElementSibling.textContent,
            entries: e.nextElementSibling.nextElementSibling.children.length,
          })),
        };
      });
      assert(
        out.formulas > 40 && out.zeroWidth === 0,
        'every generated KaTeX formula has nonzero rendered width: ' + JSON.stringify(out)
      );
      assert(
        out.isometryFormulas >= 12 && out.gridFormulas >= 10,
        'the previously broken Isometries and grid formulas are actual KaTeX nodes: ' +
          JSON.stringify(out)
      );
      assert(
        out.isometryText.includes('↦') &&
          out.isometryText.includes('∘') &&
          out.isometryText.includes('⋯'),
        'matrix commands map to their mathematical glyphs'
      );
      assert(
        out.groups.length === 5 &&
          out.groups.every((x) => x.sentences.trim().length > 20 && x.entries > 0),
        'each bibliography group has its use sentence and entries: ' + JSON.stringify(out.groups)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 102 Move plane mouse-only toggle matches Alt+drag in all models and cannot construct by clicking', async () => {
    const { browser, page, errors } = await launchPage();
    const place = async (z = { x: 0.1, y: 0.095 }) =>
      page.evaluate((z) => {
        const r = document.getElementById('canvas').getBoundingClientRect(),
          p = toScreen(H.C(z.x, z.y));
        return { x: r.left + p.x, y: r.top + p.y };
      }, z);
    const drag = async (modifiers) => {
      const p = await place();
      for (const key of modifiers) await page.keyboard.down(key);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      const during = await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor);
      await page.mouse.move(p.x + 23, p.y + 16, { steps: 5 });
      await page.mouse.up();
      for (const key of modifiers.reverse()) await page.keyboard.up(key);
      await waitForInteraction(page);
      return during;
    };
    const reset = async (model) => {
      await page.evaluate((model) => {
        setMovePlane(false);
        setTool('select');
        if (state.view.model !== model) setModel(model);
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        HyperFig.state.view.motion = null;
        HyperFig.selected = new Set();
        history = [];
        future = [];
        suppressRecentreClick = false;
        fitView();
        HyperFig.constructPoint(H.C(-0.4, -0.2));
        HyperFig.render();
      }, model);
      await waitForInteraction(page);
    };
    const motion = () => page.evaluate(() => JSON.stringify(HyperFig.state.view.motion || null));
    const historyCount = () => page.evaluate(() => history.length);
    try {
      const control = await page.evaluate(() => {
        const b = document.getElementById('movePlaneBtn'),
          tip = b.dataset.tip;
        return {
          pressed: b.getAttribute('aria-pressed'),
          tip,
          next: b.nextElementSibling.id,
          shortcut: b.dataset.shortcut || null,
          iconId: 'movePlaneBtn',
        };
      });
      assert(
        control.pressed === 'false' && control.next === 'centreSelectionBtn' && !control.shortcut,
        'Move plane is directly left of Centre on selection, off initially, without a key: ' +
          JSON.stringify(control)
      );
      assert(
        control.tip ===
          'Move plane: drag to move the hyperbolic plane; Shift+drag rotates (also Alt+drag with any tool)',
        'exact tooltip: ' + control.tip
      );
      const mac = await browser.newPage();
      await mac.addInitScript(() => {
        Object.defineProperty(navigator, 'userAgentData', {
          configurable: true,
          value: { platform: 'Mac OS' },
        });
      });
      await mac.goto('file://' + path.join(root, 'hyperfig.html'));
      const macTip = await mac.locator('#movePlaneBtn').getAttribute('data-tip');
      await mac.close();
      assert(macTip.includes('⌥-drag'), 'Mac tooltip retains Option-drag: ' + macTip);
      for (const shift of [false, true])
        for (const model of ['disk', 'halfplane', 'band', 'klein']) {
          await reset(model);
          const modifiers = shift ? ['Alt', 'Shift'] : ['Alt'],
            before = await historyCount();
          await drag(modifiers);
          const expected = await motion(),
            expectedHistory = await historyCount();
          assert(
            expected !== 'null' && expectedHistory === before + 1,
            model + ' Alt+drag moves and adds one undo entry'
          );
          await page.click('#undoBtn');
          await waitForInteraction(page);
          assert((await motion()) === 'null', 'Alt+drag undo restores the fitted transform');
          await page.click('#movePlaneBtn');
          assert((await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'true');
          assert(
            (await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor)) === 'grab',
            'grab cursor while enabled'
          );
          await page.evaluate(() => {
            HyperFig.constructPoint(H.C(0.1, 0.095));
            HyperFig.render();
          });
          const buttonBefore = await historyCount();
          const during = await drag(shift ? ['Shift'] : []),
            actual = await motion();
          assert(
            actual === expected,
            model +
              (shift ? ' Shift+drag' : ' drag') +
              ' follows the same view transform as Alt+drag over an object: ' +
              JSON.stringify({ expected, actual })
          );
          assert(during === 'grabbing', model + ' uses grabbing while dragging');
          assert(
            (await page.locator('#canvas').evaluate((e) => getComputedStyle(e).cursor)) === 'grab',
            'grab cursor returns on release'
          );
          assert(
            (await historyCount()) === buttonBefore + 1,
            'one undo entry per button drag in ' + model
          );
          await page.click('#movePlaneBtn');
          assert(
            (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
            'button toggles off'
          );
        }
      await reset('disk');
      await page.click('[data-tool="point"]');
      await page.click('#movePlaneBtn');
      const startHint = await page.textContent('#message'),
        beforeClick = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          selected: [...HyperFig.selected],
          history: history.length,
          motion: JSON.stringify(state.view.motion || null),
        }));
      assert(
        startHint.includes('Click Move plane, press Escape, or choose a tool to leave'),
        'footer explains once how to leave'
      );
      const p = await place({ x: 0.16, y: 0.07 });
      await page.mouse.click(p.x, p.y);
      await waitForInteraction(page);
      const afterClick = await page.evaluate(() => ({
        objects: HyperFig.state.objects.length,
        selected: [...HyperFig.selected],
        history: history.length,
        motion: JSON.stringify(state.view.motion || null),
        enabled: movePlaneActive,
        hint: document.getElementById('message').textContent,
      }));
      assert(
        JSON.stringify({
          objects: afterClick.objects,
          selected: afterClick.selected,
          history: afterClick.history,
          motion: afterClick.motion,
        }) === JSON.stringify(beforeClick),
        'a click in Move plane mode creates/selects nothing and adds no history: ' +
          JSON.stringify({ beforeClick, afterClick })
      );
      assert(
        afterClick.enabled && afterClick.hint === startHint,
        'no repeated leave instruction after the click'
      );
      await page.keyboard.press('Escape');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'Escape leaves move mode'
      );
      await page.click('#movePlaneBtn');
      await page.focus('#sceneName');
      await page.keyboard.press('Escape');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'Escape also leaves from an input'
      );
      await page.click('#movePlaneBtn');
      await page.click('[data-tool="geodesic"]');
      assert(
        (await page.locator('#movePlaneBtn').getAttribute('aria-pressed')) === 'false',
        'choosing any tool leaves move mode'
      );
      await page.click('#movePlaneBtn');
      const zoomBefore = await page.evaluate(() => state.view.scale);
      await page.mouse.move(p.x, p.y);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await waitForInteraction(page);
      assert(
        (await page.evaluate(() => state.view.scale)) > zoomBefore,
        'wheel zoom still works in move mode'
      );
      const xy = await page.evaluate(() => ({
        cx: state.view.cx,
        cy: state.view.cy,
        motion: JSON.stringify(state.view.motion || null),
      }));
      await page.keyboard.down('Space');
      await page.mouse.down();
      await page.mouse.move(p.x + 25, p.y + 10, { steps: 4 });
      await page.mouse.up();
      await page.keyboard.up('Space');
      const pan = await page.evaluate(() => ({
        cx: state.view.cx,
        cy: state.view.cy,
        motion: JSON.stringify(state.view.motion || null),
        enabled: movePlaneActive,
      }));
      assert(
        pan.cx !== xy.cx && pan.cy !== xy.cy && pan.motion === xy.motion && pan.enabled,
        'Space+drag remains an ordinary pan in move mode: ' + JSON.stringify({ xy, pan })
      );
      await page.goto('file://' + path.join(root, 'docs.html'));
      const docs = await page.evaluate(() => ({
        getting: document.getElementById('getting-started').textContent,
        move: document.getElementById('models').textContent,
        table: [...document.querySelectorAll('#shortcuts-application + .shortcut-table tbody tr')]
          .map((row) => [...row.cells].map((c) => c.textContent))
          .filter((row) => row[2] === 'Move the plane'),
      }));
      assert(
        docs.getting.includes('Move plane') &&
          docs.move.includes('grab/grabbing') &&
          docs.move.includes('no keyboard shortcut'),
        'Getting started and model documentation describe mouse-only movement'
      );
      assert(
        docs.table.length === 2 &&
          docs.table.some(
            (row) => row[0] === 'Move plane button (no key)' && row[3].includes('Escape')
          ),
        'shortcut table includes the button and modifier route: ' + JSON.stringify(docs.table)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 102 every ordinary curve tool uses the main style and Paper resolves black solid curves', async () => {
    const { browser, page, errors } = await launchPage();
    const cases = [
      {
        name: 'geodesic',
        tool: 'geodesic',
        type: 'geodesic',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'segment',
        tool: 'segment',
        type: 'segment',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'ray',
        tool: 'ray',
        type: 'ray',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'perpendicular bisector',
        tool: 'bisector',
        type: 'geodesic',
        points: [
          [-0.25, -0.1],
          [0.3, 0.2],
        ],
      },
      {
        name: 'angle bisector',
        tool: 'angleBisector',
        type: 'geodesic',
        points: [
          [-0.4, -0.1],
          [0, 0],
          [0.35, -0.25],
        ],
      },
      {
        name: 'drop perpendicular',
        tool: 'perpendicular',
        type: 'geodesic',
        axis: true,
        mode: 'perpendicular',
        points: [
          [0.1, 0.4],
          [0, 0],
        ],
      },
      {
        name: 'common perpendicular',
        tool: 'commonPerp',
        type: 'commonPerp',
        axes: 2,
        points: [
          [0, 0],
          [0.2, 0],
        ],
      },
      {
        name: 'arc',
        tool: 'arc',
        type: 'arc',
        axis: true,
        points: [
          [0, 0],
          [-0.3, 0],
          [0.3, 0],
        ],
      },
      {
        name: 'circle',
        tool: 'circle',
        type: 'circle',
        points: [
          [0, 0],
          [0.2, 0.1],
        ],
      },
      {
        name: 'hypercycle',
        tool: 'hypercycle',
        type: 'hypercycle',
        axis: true,
        points: [
          [0, 0],
          [0.1, 0.4],
        ],
      },
      {
        name: 'horocycle',
        tool: 'horocycle',
        type: 'horocycle',
        points: [
          [1, 0],
          [0, 0],
        ],
      },
      {
        name: 'vertices polygon',
        tool: 'polygon',
        type: 'polygon',
        points: [
          [-0.3, -0.1],
          [0.3, -0.1],
          [0.2, 0.3],
          [0.2, 0.3],
        ],
        double: true,
      },
      { name: 'regular polygon', tool: 'polygon', type: 'polygon', regular: true, points: [] },
    ];
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const c of cases) {
        await page.evaluate((c) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          fr.state.view.model = 'disk';
          fr.state.view.motion = null;
          fr.selected = new Set();
          history = [];
          future = [];
          steps = [];
          regularPolygonSession = null;
          renderCache.clear();
          fr.state.styles = clonePreset('paper');
          fitView();
          const point = (x, y) => fr.constructPoint(H.C(x, y));
          if (c.axis) {
            const a = point(-0.5, 0),
              b = point(0.5, 0);
            fr.newObject('geodesic', { parents: [a.id, b.id] });
          }
          if (c.axes === 2) {
            const a = point(-0.5, 0),
              b = point(0.5, 0),
              d = fr.constructPoint(H.C(Math.cos(Math.PI / 9), Math.sin(Math.PI / 9)), true),
              e = fr.constructPoint(
                H.C(Math.cos((2 * Math.PI) / 9), Math.sin((2 * Math.PI) / 9)),
                true
              );
            fr.newObject('geodesic', { parents: [a.id, b.id] });
            fr.newObject('geodesic', { parents: [d.id, e.id] });
          }
          fr.render();
        }, c);
        await page.click('[data-tool="' + c.tool + '"]');
        if (c.regular) {
          await page.evaluate(() => setToolOptionsOpen(true));
          await page.click('#polygonRegularMode');
          await page.click('#regularPolygonPlaceCentre');
        } else {
          for (const [i, [x, y]] of c.points.entries()) {
            const q = await page.evaluate(
              ({ x, y, i, name }) => {
                const z =
                    name === 'common perpendicular' && i === 1
                      ? H.sampleGeodesic(
                          resolve(HyperFig.state.objects.filter((o) => o.type === 'geodesic')[1].id)
                            .geo
                        )[24]
                      : H.C(x, y),
                  p = toScreen(z),
                  r = document.getElementById('canvas').getBoundingClientRect();
                return { x: p.x + r.left, y: p.y + r.top };
              },
              { x, y, i, name: c.name }
            );
            await page.mouse.click(q.x, q.y);
            await waitForRender(page);
            if (c.double && x === c.points.at(-2)[0] && y === c.points.at(-2)[1]) break;
          }
          if (c.double)
            await page.mouse.click(
              ...Object.values(
                await page.evaluate(
                  ({ x, y }) => {
                    const p = toScreen(H.C(x, y)),
                      r = document.getElementById('canvas').getBoundingClientRect();
                    return { x: p.x + r.left, y: p.y + r.top };
                  },
                  { x: c.points.at(-1)[0], y: c.points.at(-1)[1] }
                )
              ),
              { clickCount: 2 }
            );
        }
        await page.waitForFunction(
          (c) =>
            HyperFig.state.objects.some((o) => o.type === c.type && (!c.mode || o.mode === c.mode)),
          c
        );
        const out = await page.evaluate((c) => {
          const o = HyperFig.state.objects
              .filter((o) => o.type === c.type && (!c.mode || o.mode === c.mode))
              .at(-1),
            paint = o && objectPaint(o);
          return (
            o && {
              type: o.type,
              style: o.style,
              stroke: paint.stroke,
              dash: paint['stroke-dasharray'],
              regular: regularPolygonDescription(o),
            }
          );
        }, c);
        assert(
          out &&
            out.type === c.type &&
            out.style === 'main' &&
            out.stroke === '#000000' &&
            out.dash === 'none',
          c.name + ' creates a black solid main-style curve: ' + JSON.stringify(out)
        );
        if (c.regular)
          assert(
            out.regular === 'Regular, 5 sides',
            'regular polygon identification: ' + JSON.stringify(out)
          );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 102 Plain is the new-scene default, preserves legacy sheets and exports only black solid geometry', async () => {
    assert(
      Object.keys(PRESETS)[0] === 'plain' && P('DEFAULT_NEW_SCENE_PRESET') === 'plain',
      'Plain is first and controlled by the new-scene default constant'
    );
    for (const [index, key] of KEYS.entries()) {
      const p = PRESETS.plain.styles[key],
        paper = PRESETS.paper.styles[key];
      assert(
        p.color === 'black' && p.dash === '' && p.fill === 'none',
        key + ' is black, solid and unfilled'
      );
      for (const prop of ['width', 'pointSize', 'pointShape', 'labelSize', 'arcRadius'])
        assert(p[prop] === paper[prop], key + ' preserves Paper ' + prop);
    }
    const items = KEYS.map((styleName, i) => ({
      id: styleName,
      kind: 'geodesic',
      geo: H.geodesicFromEndpoints(C(-0.5, -0.4 + i * 0.12), C(0.5, -0.4 + i * 0.12)),
      styleName,
    }));
    const tex = context.tikzDocument(items, 'disk', 'plain');
    assert(
      tex.includes('% Preset Plain') && tex.includes('\\draw[black,line width=.4pt,solid]'),
      'pure plain TikZ contains its own black boundary'
    );
    assert(
      !/\b(?:red|blue|gray|violet|green|orange)(?:![0-9]+)?\b/.test(tex),
      'plain TikZ uses no xcolour name except black'
    );
    assert(!/dash pattern|dashed|dotted|dashdot/.test(tex), 'plain TikZ contains no dash pattern');
    if (latexCheck.status === 0) compileTikZ('round102-plain', tex, true);
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = HyperFig;
        window.confirm = () => true;
        const initial = {
          preset: fr.state.styles.preset,
          palette: fr.state.styles.palette,
          order: [...document.querySelectorAll('#presetList button')].map((b) => b.textContent),
        };
        fr.state.objects = [];
        const a = fr.constructPoint(H.C(-0.4, -0.1)),
          b = fr.constructPoint(H.C(0.4, 0.2)),
          byStyle = {};
        for (const style of ['main', 'construction', 'accent', 'measure', 'measurement'])
          byStyle[style] = fr.newObject('geodesic', { parents: [a.id, b.id], style });
        const annotation = fr.newObject('measure', {
          parents: [byStyle.main.id],
          mode: 'length',
          style: 'measurement',
          show: true,
          annotateName: true,
        });
        fr.commit();
        fr.render();
        const tex = fr.exportTikZ(),
          svg = fr.exportSVG(),
          doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
          colours = [...doc.querySelectorAll('[stroke],[fill]')].flatMap((e) =>
            [e.getAttribute('stroke'), e.getAttribute('fill')].filter(Boolean)
          );
        return { initial, tex, svg, colours: [...new Set(colours)] };
      });
      assert(
        out.initial.preset === 'plain' &&
          out.initial.order[0] === 'Plain' &&
          JSON.stringify(out.initial.palette) === JSON.stringify(PRESETS.paper.palette),
        'new app starts in Plain, listed first, with the Paper palette'
      );
      assert(
        out.colours.every((c) => ['none', 'black', '#000000', '#ffffff', '#fff'].includes(c)),
        'Plain SVG has white background and black paint only: ' + JSON.stringify(out.colours)
      );
      assert(
        !/stroke-dasharray="(?!none)[1-9]/.test(out.svg),
        'Plain SVG has no nonempty dash pattern'
      );
      assert(
        !/\b(?:red|blue|gray|green|violet|orange)(?:![0-9]+)?\b/.test(out.tex),
        'browser plain TikZ uses no other xcolour name'
      );
      const legacy = await page.evaluate(() => {
        const saved = JSON.parse(saveText());
        saved.styles.preset = 'paper';
        saved.styles.styles.measurement.color = 'red!70!black';
        loadScene(JSON.stringify(saved));
        const stored = HyperFig.state.styles.preset;
        delete saved.styles;
        loadScene(JSON.stringify(saved));
        return { stored, missing: HyperFig.state.styles.preset };
      });
      assert(
        legacy.stored === 'paper' && legacy.missing === 'paper',
        'stored styles survive, while an absent stylesheet keeps the Paper fallback: ' +
          JSON.stringify(legacy)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 102 combined Polygon keeps both modes, remembers Regular and supports legacy tool names and scenes', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      assert(
        (await page.locator('[data-tool="polygon"]').count()) === 1 &&
          (await page.locator('[data-tool="regularPolygon"]').count()) === 0,
        'one Polygon button and no Regular polygon toolbar slot'
      );
      const label = await page.locator('[data-tool="polygon"]').getAttribute('aria-label');
      assert(label === 'Polygon (vertices or regular) (Y)', 'accessible combined Polygon name');
      await page.click('[data-tool="polygon"]');
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('#polygonVerticesMode');
      assert(
        (await page.locator('#regularPolygonToolOptions').isHidden()) &&
          (await page.locator('#regularPolygonPlaceCentre').isHidden()),
        'Vertices hides regular controls'
      );
      assert(
        (await page.locator('#toolInstruction').textContent()).includes('Click the first vertex')
      );
      const point = async (x, y) => {
        const q = await page.evaluate(
          ({ x, y }) => {
            const p = toScreen(H.C(x, y)),
              r = document.getElementById('canvas').getBoundingClientRect();
            return { x: p.x + r.left, y: p.y + r.top };
          },
          { x, y }
        );
        await page.mouse.click(q.x, q.y);
        await waitForInteraction(page);
      };
      for (const [x, y] of [
        [-0.3, -0.1],
        [0.3, -0.1],
        [0.2, 0.3],
      ])
        await point(x, y);
      await page.keyboard.press('Enter');
      assert(
        await page.evaluate(() =>
          HyperFig.state.objects.some((o) => o.type === 'polygon' && !o.regular)
        ),
        'Vertices still constructs an ordinary polygon'
      );
      await page.click('#polygonRegularMode');
      assert(
        (await page.locator('#regularPolygonToolOptions').isVisible()) &&
          (await page.locator('#regularPolygonPlaceCentre').isVisible()),
        'Regular exposes construction, Sides and Place at centre'
      );
      assert(
        (await page.locator('#polygonRegularMode').getAttribute('aria-pressed')) === 'true' &&
          (await page.locator('#polygonVerticesMode').getAttribute('aria-pressed')) === 'false',
        'segmented button state follows the mode'
      );
      await page.click('[data-tool="point"]');
      await page.keyboard.press('y');
      assert(
        await page.evaluate(() => tool === 'polygon' && polygonMode === 'regular'),
        'Y opens the remembered regular mode'
      );
      await page.click('#regularPolygonPlaceCentre');
      const made = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((o) => o.type === 'polygon' && o.regular),
          scene = JSON.parse(saveText());
        const legacy = scene.objects.find((o) => o.type === 'polygon' && o.regular);
        delete legacy.regular;
        delete legacy.n;
        return {
          type: o.type,
          n: o.n,
          count: resolve(o.id).points.length,
          old: scene,
          style: o.style,
        };
      });
      assert(
        made.type === 'polygon' && made.n === 5 && made.count === 5 && made.style === 'main',
        'Regular produces the same five-sided ordinary polygon'
      );
      await page.evaluate(() => HyperFig.updateInspector());
      assert(
        (await page.locator('#polygonInspectorKind').textContent()) === 'Regular, 5 sides',
        'inspector identifies a regular polygon'
      );
      const restoredId = await page.evaluate((old) => {
        loadScene(JSON.stringify(old));
        return HyperFig.state.objects.filter((o) => o.type === 'polygon').at(-1).id;
      }, made.old);
      await page.click('[data-tab="objects"]');
      await page.click(`#objectList .obj[data-id="${restoredId}"]`);
      await page.click('#tab-selection');
      await page.waitForSelector('#polygonInspectorKind', { state: 'attached' });
      assert(
        (await page.locator('#polygonInspectorKind').textContent()) === 'Regular, 5 sides',
        'a saved regular polygon loads with the same geometry and inspector identification'
      );
      await page.evaluate(() => setTool('regularPolygon'));
      assert(
        await page.evaluate(() => tool === 'polygon' && polygonMode === 'regular'),
        'legacy setTool aliases to Regular mode'
      );
      await page.reload();
      await page.waitForTimeout(500);
      await page.keyboard.press('y');
      assert(
        await page.evaluate(
          () =>
            tool === 'polygon' &&
            polygonMode === 'regular' &&
            localStorage.getItem('hyperfig.polygonMode') === 'regular'
        ),
        'Regular is remembered across reloads'
      );
      await page.goto('file://' + path.join(root, 'hyperfig.html') + '?tool=regularPolygon');
      await page.waitForTimeout(400);
      assert(
        await page.evaluate(() => polygonMode === 'regular'),
        'old URL tool name opens Regular mode'
      );
      await page.evaluate(() => {
        localStorage.setItem('hyperfig.currentTool', 'regularPolygon');
        localStorage.removeItem('hyperfig.polygonMode');
        location.href = 'hyperfig.html';
      });
      await page.waitForTimeout(500);
      assert(
        await page.evaluate(() => polygonMode === 'regular'),
        'old tool preference opens Regular mode'
      );
      await page.evaluate(() => {
        localStorage.removeItem('hyperfig.currentTool');
      });
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
