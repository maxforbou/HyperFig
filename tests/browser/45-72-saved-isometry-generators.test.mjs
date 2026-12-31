import { C, DOMAIN, H, ISO, assert, close, fs, geo, launchPage, path, settleView, test, testFile, waitForInteraction, waitForState } from '../lib/harness.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("saved-isometry generators include inverses and legacy fundamental scenes stay reflection groups", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      const iso = await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        setToolOptionsOpen(true);
        const centre = HyperFig.constructPoint(H.C()),
          iso = HyperFig.newObject('isometry', {
            mode: 'rotate',
            parents: [centre.id],
            angle: H.Num(0.4),
          });
        syncDomainOptions();
        HyperFig.render();
        return iso.id;
      });
      await page.evaluate((iso) => {
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'g2',
          kind: 'saved',
          layers: 2,
          generators: [iso],
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        HyperFig.render();
      }, iso);
      const saved = await page.evaluate(() => {
        const o = HyperFig.state.objects.find((x) => x.type === 'fundamental'),
          r = resolve(o.id);
        return {
          kind: r.kind,
          counts: r.levels.map((x) => x.length),
          generators: r.generators.length,
          text: r.validation.text,
        };
      });
      assert(
        saved.kind === 'domain' &&
          JSON.stringify(saved.counts) === '[1,2]' &&
          saved.generators === 2 &&
          /with inverses/.test(saved.text),
        'saved map expands in both directions: ' + JSON.stringify(saved)
      );
      const legacy = await page.evaluate(() => {
        let scene = HyperFigApp.getScene();
        scene.objects = [];
        scene.nextId = 1;
        HyperFigApp.loadScene(JSON.stringify(scene));
        const pts = [
            [-0.4, -0.2],
            [0.5, -0.2],
            [0.3, 0.4],
            [-0.2, 0.3],
          ].map((z) => H.C(...z)),
          ids = pts.map((z) => HyperFig.constructPoint(z, false, true).id),
          poly = HyperFig.newObject('polygon', { parents: ids });
        scene = HyperFigApp.getScene();
        scene.objects.push({
          id: 'old-domain',
          type: 'fundamental',
          label: '',
          visible: true,
          layer: 'Layer 1',
          style: 'construction',
          parents: [poly.id],
          depth: 1,
        });
        HyperFigApp.loadScene(JSON.stringify(scene));
        const r = resolve('old-domain');
        return {
          kind: r.kind,
          count: r.tessellation?.polygons.length,
          error: r.error,
          tool: TOOLS.find((x) => x[0] === 'fundamental')[1],
          id: TOOLS.find((x) => x[0] === 'fundamental')[0],
        };
      });
      assert(
        legacy.kind === 'tessellation' && legacy.count === 5 && !legacy.error,
        'old depth-based reflection scene: ' + JSON.stringify(legacy)
      );
      assert(
        legacy.id === 'fundamental' && legacy.tool === 'Group action',
        'ID retained and display renamed'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("inspector propagation, small-tile suppression and all arrow labels compile", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        setToolOptionsOpen(true);
        const o = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'bolza',
          kind: 'surface',
          layers: 2,
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        HyperFig.selected = new Set([o.id]);
        syncDomainOptions(o);
        setTool('fundamental');
        HyperFig.render();
      });
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'g3';
        o.sideNumbers = HyperDomain.preset('g3').sideNumbers;
        syncDomainOptions(o);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.updateInspector();
      });
      let out = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return { kind: r.kind, counts: r.levels.map((x) => x.length) };
      });
      assert(
        out.kind === 'domain' && JSON.stringify(out.counts) === '[1,120]',
        'Tool options preset edit'
      );
      await page.locator('#domainAdvanced summary').click();
      await page.selectOption('#domainKind', 'reflection');
      await page.click('[data-tab="group"]');
      out = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return { kind: r.kind, count: r.tessellation.polygons.length };
      });
      assert(
        out.kind === 'tessellation' && out.count === 13,
        'reflections use the current preset polygon'
      );
      await page.selectOption('#domainKind', 'surface');
      await page.locator('#domainKind').evaluate((element) => element.blur());
      await settleView(page);
      await page.locator('#domainPanelLabels').press('End');
      await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'none');
      await page.waitForFunction(() => document.querySelectorAll('.tex-object-label').length === 0);
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'klein';
        o.sideNumbers = HyperDomain.preset('klein').sideNumbers;
        syncDomainOptions(o);
        renderCache.clear();
        HyperFig.commit();
        HyperFig.updateInspector();
      });
      await settleView(page);
      await page.locator('#domainPanelLabels').press('Home');
      await page.waitForFunction(() => HyperFig.state.objects[0].sideLabels === 'numbers');
      await page.waitForFunction(
        () => document.querySelectorAll('.tex-object-label').length === 14
      );
      const layer = page
        .locator('#groupDomainWorkspace label')
        .filter({ hasText: 'Coronas' })
        .locator('input');
      await layer.fill('3');
      await layer.press('Tab');
      await page.waitForFunction(() => resolve(HyperFig.state.objects[0].id).levels.length === 3);
      out = await page.evaluate(() =>
        resolve(HyperFig.state.objects[0].id).levels.map((x) => x.length)
      );
      assert(JSON.stringify(out) === '[1,70,4060]', 'Group-tab layer edit: ' + JSON.stringify(out));
      const layers = await page.evaluate(() => {
        const d = HyperDomain.preset('g3'),
          scale = HyperFig.state.view.scale,
          normal = HyperDomain.genericLayers(
            d.points,
            [...HyperDomain.augmentPairs(d.points, d.pairs).values()],
            3
          ).map((x) => x.length);
        HyperFig.state.view.scale = 1e-8;
        const tiny = HyperDomain.genericLayers(
          d.points,
          [...HyperDomain.augmentPairs(d.points, d.pairs).values()],
          3
        ).map((x) => x.length);
        HyperFig.state.view.scale = scale;
        return { normal, tiny };
      });
      assert(
        JSON.stringify(layers.normal) === '[1,12,132]' && JSON.stringify(layers.tiny) === '[1]',
        'screen-diameter suppression: ' + JSON.stringify(layers)
      );
      await page.evaluate(() => {
        const o = HyperFig.state.objects[0];
        o.preset = 'bolza';
        o.layers = 1;
        o.sideLabels = 'arrows';
        objectNumber(o.layers);
        renderCache.clear();
        HyperFig.render();
      });
      for (const family of [1, 2, 3]) {
        const tex = await page.evaluate((family) => {
          const o = HyperFig.state.objects[0];
          o.arrowClass = family;
          renderCache.clear();
          HyperFig.render();
          return makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'natural',
            boundary: true,
          }).tex;
        }, family);
        assert(!/\\hypLabel\[construction\]/.test(tex), 'domain side labels must not be framed');
        if (latexCheck.status === 0) compileTikZ('hyperfig-r72-arrows-' + family, tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("aligned domain filling stops at the first empty layer and exports exact clipped arcs", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          p: '7',
          q: '3',
          labels: 16,
          layers: [1, 7, 21, 28],
          tiles: 57,
          manual: 8,
          numbers: [5, 3, 6, 4, 7, 5, 1, 6, 2, 7, 3, 1, 4, 2],
        },
        {
          preset: 'bolza',
          p: '8',
          q: '3',
          labels: 10,
          layers: [1, 8, 8],
          tiles: 17,
          manual: 9,
          numbers: [3, 4, 1, 2, 3, 4, 1, 2],
        },
      ]) {
        await page.evaluate(() => {
          renderCache.clear();
          history = [];
          future = [];
          HyperFig.state.objects = [];
          HyperFig.state.nextId = 1;
          HyperFig.state.view.motion = null;
          HyperFig.selected = new Set();
          setToolOptionsOpen(true);
          window.confirm = () => true;
          HyperFig.render();
        });
        let actions = 0;
        const tool = async (id) => {
            actions++;
            if (id === 'tessellation') {
              await page.click('[data-tool="tiling"]');
              if (await page.evaluate(() => tilingMode !== 'tessellation'))
                await page.click('#tilingTessellationMode');
            } else await page.click(`[data-tool="${id}"]`);
          },
          select = async (id, value) => {
            actions++;
            await page.selectOption('#' + id, value);
            await waitForInteraction(page);
          },
          fill = async (id, value) => {
            actions++;
            await page.fill('#' + id, value);
            await waitForInteraction(page);
          },
          canvas = async () => {
            actions++;
            await page.click('#canvas', { position: { x: 450, y: 320 } });
            await page.waitForFunction(() =>
              HyperFig.state.objects.some(
                (o) => o.type === 'tessellation' && resolve(o.id)?.tessellation?.polygons?.length
              )
            );
          };
        await page.evaluate((cfg) => {
          const o = HyperFig.newObject('fundamental', {
            parents: [],
            preset: cfg.preset,
            kind: 'surface',
            layers: 1,
            sideLabels: 'numbers',
            sideNumbers: HyperDomain.preset(cfg.preset).sideNumbers,
          });
          HyperFig.selected = new Set([o.id]);
          syncDomainOptions(o);
          HyperFig.render();
        }, cfg);
        await waitForInteraction(page);
        await tool('tessellation');
        await fill('tessP', cfg.p);
        await fill('tessQ', cfg.q);
        await select('tessExtent', 'coronas');
        await fill('tessLayers', '2');
        await canvas();
        const domain = await page.evaluate(
          () => HyperFig.state.objects.find((o) => o.type === 'fundamental').id
        );
        await page.click('[data-tab="group"]');
        await page.waitForFunction(
          (id) =>
            [...(document.getElementById('clipToDomain')?.options || [])].some(
              (option) => option.value === id
            ),
          domain
        );
        await waitForInteraction(page);
        await select('clipToDomain', domain);
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.tiles
        );
        assert(actions <= 15, cfg.preset + ' took ' + actions + ' actions');
        console.log(`   Round 75 ${cfg.preset} acceptance: ${actions} user actions`);
        assert(await page.isChecked('#fillDomain'), cfg.preset + ' Fill domain defaults on');
        assert(
          await page.isEnabled('#fillDomain'),
          cfg.preset + ' Fill domain is enabled with a clip'
        );
        await page.uncheck('#fillDomain');
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.manual
        );
        const manual = await page.evaluate(({ p, q }) => {
          const o = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            actual = resolve(o.id).tessellation,
            expected = HyperGeometry.regularTiling(Number(p), Number(q), 2),
            turn = tilingRotation(o, resolve(o.clipId).domain),
            aligned = rotateTilingData(expected, turn);
          return {
            same: JSON.stringify(actual.polygons) === JSON.stringify(aligned.polygons),
            layers: actual.layers.map((x) => x.length),
            fill: actual.domainFill ?? null,
          };
        }, cfg);
        assert(
          manual.same &&
            !manual.fill &&
            JSON.stringify(manual.layers) === JSON.stringify([1, cfg.manual - 1]),
          cfg.preset +
            ' unchecked Fill domain preserves manual Coronas exactly: ' +
            JSON.stringify(manual)
        );
        await page.check('#fillDomain');
        await page.waitForFunction(
          (expected) =>
            resolve(HyperFig.state.objects.find((o) => o.type === 'tessellation').id).tessellation
              .polygons.length === expected,
          cfg.tiles
        );
        const out = await page.evaluate(() => {
          HyperFig.render();
          const tiling = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
            domain = HyperFig.state.objects.find((o) => o.type === 'fundamental'),
            r = resolve(tiling.id),
            dr = resolve(domain.id),
            items = HyperFig.exportItems(),
            tiles = items.filter((x) => x.id.startsWith(tiling.id + '-tile-')),
            paths = [
              ...document.querySelectorAll(`[data-id="${tiling.id}"][data-tile-kind="regular"]`),
            ].map((e) => e.getAttribute('d')),
            round = (z, n) => z.x.toFixed(n) + ',' + z.y.toFixed(n),
            next = HyperGeometry.regularTiling(
              objectNumber(tiling.p),
              objectNumber(tiling.q),
              r.tessellation.layers.length + 1
            ).layers.at(-1);
          return {
            tiling: tiling.id,
            clip: tiling.clipId,
            layers: r.tessellation.layers.map((x) => x.length),
            count: r.tessellation.polygons.length,
            nextEmpty: next.every((tile) => !geodesicPolygonsMeet(tile, dr.points)),
            group: document.querySelector(`g[data-id="${tiling.id}"]`)?.getAttribute('clip-path'),
            labels: document.querySelectorAll('.tex-object-label').length,
            sideLabels: domainSideLabelData(domain, dr)
              .sort((a, b) => a.side - b.side)
              .map((x) => x.text),
            canvasTiles: (screenTileMetadata.get(tiling.id) || []).length,
            svgTileArcs: (screenTileMetadata.get(tiling.id) || []).length,
            exports: tiles.length,
            exact: tiles.every(
              (x) =>
                x.kind === 'tilePolygon' &&
                x.outline &&
                x.sides.every((s) => s.kind === 'tileArc' || s.kind === 'tileLine')
            ),
            sampled: tiles.filter(
              (x) => x.kind === 'path' || x.sides?.some((s) => s.kind === 'tileSamples')
            ).length,
            motion: (() => {
              state.view.motion = ISO.rotation(H.C(), 0.31);
              renderCache.clear();
              HyperFig.render();
              const d = document
                  .querySelector(`[data-id="${tiling.id}"][data-tile-kind="regular"]`)
                  .getAttribute('d'),
                m = /^M([\d.-]+) ([\d.-]+)/.exec(d),
                q = screenFromModel(chartPoint(sceneMotionPoint(r.tessellation.polygons[0][0]))),
                ok =
                  m && Math.abs(Number(m[1]) - q.x) < 0.011 && Math.abs(Number(m[2]) - q.y) < 0.011;
              state.view.motion = null;
              renderCache.clear();
              HyperFig.render();
              return !!ok;
            })(),
            joins2: tiles.every((item) =>
              item.sides.every(
                (s, i) => round(s.b, 2) === round(item.sides[(i + 1) % item.sides.length].a, 2)
              )
            ),
            joins6: tiles.every((item) =>
              item.sides.every(
                (s, i) => round(s.b, 6) === round(item.sides[(i + 1) % item.sides.length].a, 6)
              )
            ),
            shared: [2, 6].every((n) => {
              const vertices = new Map();
              for (const item of tiles)
                for (const s of item.sides)
                  for (const z of [s.a, s.b]) {
                    const key = round(z, 9),
                      values = vertices.get(key) || new Set();
                    values.add(round(z, n));
                    vertices.set(key, values);
                  }
              return [...vertices.values()].every((v) => v.size === 1);
            }),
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
          out.clip === domain &&
            out.group === 'url(#domainClip-' + out.tiling + ')' &&
            out.svg.includes('id="domainClip-' + out.tiling + '"'),
          cfg.preset + ' real SVG clip'
        );
        assert(
          out.labels === cfg.labels &&
            JSON.stringify(out.sideLabels) === JSON.stringify(cfg.numbers.map(String)),
          cfg.preset +
            ' paper side labels: count=' +
            out.labels +
            ' values=' +
            JSON.stringify(out.sideLabels)
        );
        assert(
          out.count === cfg.tiles &&
            out.canvasTiles === cfg.tiles &&
            out.exports === cfg.tiles &&
            JSON.stringify(out.layers) === JSON.stringify(cfg.layers) &&
            out.nextEmpty,
          cfg.preset + ' filled layers: ' + JSON.stringify(out)
        );
        assert(
          out.exact &&
            out.sampled === 0 &&
            out.motion &&
            out.svgTileArcs === cfg.tiles &&
            out.joins2 &&
            out.joins6 &&
            out.shared,
          cfg.preset + ' exact SVG tile paths and shared endpoints'
        );
        assert(
          (out.tex.match(/arc\[radius=/g) || []).length >= cfg.tiles &&
            out.tex.includes('\\clip plot coordinates'),
          cfg.preset + ' TikZ exact arcs and clip'
        );
        fs.writeFileSync(testFile('hyperfig-r75-' + cfg.preset + '.svg'), out.svg);
        await page.screenshot({
          path: testFile('hyperfig-r75-' + cfg.preset + '.png'),
        });
        if (latexCheck.status === 0) compileTikZ('hyperfig-r75-' + cfg.preset, out.tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("diameter intersections return the root on the finite side and Klein has a top side", () => {
    for (const p of ['klein', 'bolza']) {
      const d = DOMAIN.preset(p);
      assert(
        d.pairs.every((pair) => d.sideNumbers[pair.source] === d.sideNumbers[pair.target]),
        p + ' paper numbers mark the actual paired sides'
      );
      if (p === 'klein') {
        const mid = H.geodesicMidpoint(
          H.geodesicFromPoints(d.points[0], d.points[1]),
          d.points[0],
          d.points[1]
        );
        close(mid.x, 0, 1e-12, 'top side midpoint x');
        assert(mid.y > 0.7, 'top side is horizontal and at the top: ' + JSON.stringify(mid));
        assert(
          d.points.some((z) => Math.abs(z.y) < 1e-12 && z.x > 0),
          'Klein has a domain vertex at angle 0'
        );
      }
    }
    const d = DOMAIN.preset('bolza'),
      g = H.geodesicFromPoints(
        C(0.3826834323650896, -0.9238795325112868),
        C(-0.3826834323650896, 0.9238795325112868)
      );
    let found = 0;
    for (let i = 0; i < d.points.length; i++) {
      const a = d.points[i],
        b = d.points[(i + 1) % d.points.length],
        q = H.geodesicIntersection(g, H.geodesicFromPoints(a, b));
      if (q && H.dist(a, q) + H.dist(q, b) <= H.dist(a, b) + 1e-8) found++;
    }
    assert(found === 2, 'diameter meets opposite domain sides exactly twice: ' + found);
    const a = d.points[0],
      b = d.points[1],
      q = H.geodesicIntersection(g, H.geodesicFromPoints(a, b));
    assert(
      q && Math.abs(q.x + 0.246292857752354) < 1e-9 && Math.abs(q.y - 0.59460355750136) < 1e-9,
      'diameter root lies on side 0, not its reflected extension: ' + JSON.stringify(q)
    );
  });

test("paper curves close with exact piece and trace lengths and save every link", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const cfg of [
        {
          preset: 'klein',
          curves: [
            { word: 'g', target: 3.93594624883033, pieces: 1, sides: [[2, 2]] },
            {
              word: 'B f',
              target: 5.20801725234382,
              pieces: 2,
              sides: [
                [1, 3],
                [3, 1],
              ],
              rightPiece: 1,
            },
          ],
        },
        {
          preset: 'bolza',
          curves: [
            { word: 'd', target: 3.057141838962, pieces: 1, sides: [[2, 2]] },
            { word: 'd C b A', target: 4.89690489535615, pieces: 1, fallback: true },
            {
              word: 'a D',
              target: 5.82807077544181,
              pieces: 2,
              sides: [
                [2, 3],
                [3, 2],
              ],
            },
          ],
        },
      ]) {
        const out = await page.evaluate((cfg) => {
          const fr = HyperFig;
          fr.state.objects = [];
          fr.state.nextId = 1;
          renderCache.clear();
          fr.selected = new Set();
          window.confirm = () => true;
          const domain = fr.newObject('fundamental', {
              preset: cfg.preset,
              kind: 'surface',
              layers: 1,
              sideLabels: 'numbers',
            }),
            tiling = fr.newObject('tessellation', {
              p: cfg.preset === 'klein' ? 7 : 8,
              q: 3,
              layers: 2,
              clipId: domain.id,
              fillDomain: true,
            }),
            curves = [];
          for (const [i, item] of cfg.curves.entries()) {
            const a = axisFromWord(domain.id, item.word),
              src = fr.newObject('geodesic', { parents: [], staticGeo: a.geo, visible: false }),
              o = item.fallback
                ? createAxisObject(domain.id, item.word, { showLength: false })
                : createWrappedObject(src.id, domain.id, { showLength: false }),
              colours =
                cfg.preset === 'klein' ? ['#0000ff', '#ff0000'] : ['#0000ff', '#ff0000', '#008000'];
            o.style = 'main';
            o.override = { color: colours[i], width: 2 };
            renderCache.clear();
            const r = fr.resolve(o.id);
            curves.push({
              id: o.id,
              closed: r.closed,
              pieces: r.pieces.length,
              length: r.length,
              trace: r.traceLength,
              error: r.lengthError,
              fallback: !!r.axisFallback,
              diameter: r.pieces[0].geo.diameter,
              sides: r.pieces.map((p) => [
                resolve(domain.id).sideNumbers[p.entrySide],
                resolve(domain.id).sideNumbers[p.exitSide],
              ]),
              centres: r.pieces.map((p) => [(p.a.x + p.b.x) / 2, (p.a.y + p.b.y) / 2]),
              sourceHidden: !fr.state.objects.find((x) => x.id === src.id)?.visible,
            });
          }
          fr.selected = new Set();
          renderCache.clear();
          fr.render();
          const before = curves.map((x) => x.id);
          return {
            curves,
            invariance: tilingGroupCheck(tiling),
            tex: makeTikZSources({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }).tex,
            svg: fr.exportSVG(),
            roundtrip: (() => {
              const saved = saveText();
              loadScene(saved);
              return before.map((id) => {
                const r = resolve(id);
                return { pieces: r.pieces.length, length: r.length, trace: r.traceLength };
              });
            })(),
          };
        }, cfg);
        assert(
          out.invariance.valid && out.invariance.error < 1e-9,
          cfg.preset + ' invariant orientation'
        );
        assert(
          out.curves.every((x) => x.sourceHidden),
          cfg.preset + ' source axes remain hidden'
        );
        out.curves.forEach((x, i) => {
          const expected = cfg.curves[i];
          close(
            x.length,
            expected.target,
            1e-9,
            cfg.preset + ' ' + expected.word + ' piece length'
          );
          close(x.trace, expected.target, 1e-9, cfg.preset + ' ' + expected.word + ' trace length');
          close(x.error, 0, 1e-9, cfg.preset + ' ' + expected.word + ' agreement');
          assert(
            x.closed && x.pieces === expected.pieces && x.fallback === !!expected.fallback,
            `${cfg.preset} ${expected.word} pieces/fallback: ${JSON.stringify(x)}`
          );
          if (expected.sides)
            assert(
              JSON.stringify(x.sides) === JSON.stringify(expected.sides),
              `${cfg.preset} ${expected.word} paper sides: ${JSON.stringify(x.sides)}`
            );
          if (expected.rightPiece !== undefined)
            assert(
              x.centres[expected.rightPiece][0] > 0.79,
              `${cfg.preset} ${expected.word} short piece lies near the right`
            );
        });
        if (cfg.preset === 'bolza')
          assert(out.curves[1].diameter, 'red Bolza is a diameter through vertices');
        assert(
          out.roundtrip.every(
            (r, i) =>
              r.pieces === out.curves[i].pieces &&
              Math.abs(r.length - out.curves[i].length) < 1e-12 &&
              Math.abs(r.trace - out.curves[i].trace) < 1e-12
          ),
          'save/load preserves all curves'
        );
        assert(
          out.svg.includes('data-generator="HyperFig 1.1.0"') &&
            out.tex.includes('draw[hypArcStyle'),
          'SVG/TikZ contain wrapped paths'
        );
        fs.writeFileSync(testFile('round76-' + cfg.preset + '.tex'), out.tex);
        fs.writeFileSync(testFile('round76-' + cfg.preset + '.svg'), out.svg);
        await page.screenshot({
          path: testFile('round76-' + cfg.preset + '.png'),
        });
        if (latexCheck.status === 0) compileTikZ('round76-' + cfg.preset, out.tex, true);
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test("menu wrapping, cap and vertex diagnostics, axis words and linked group orbits work", async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => {
        renderCache.clear();
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        const domain = HyperFig.newObject('fundamental', {
          preset: 'bolza',
          kind: 'surface',
          layers: 1,
          sideLabels: 'numbers',
          sideNumbers: HyperDomain.preset('bolza').sideNumbers,
        });
        const axis = axisFromWord(domain.id, 'a'),
          source = HyperFig.newObject('geodesic', { parents: [], staticGeo: axis.geo });
        HyperFig.selected = new Set([source.id]);
        HyperFig.commit();
        HyperFig.render();
        window.__ids = { domain: domain.id, source: source.id };
      });
      assert(
        (await page.locator('#continuePairings').count()) === 1,
        'Group offers Continue through pairings'
      );
      await page.click('[data-tab="group"]');
      await page.click('#continuePairings');
      await page.waitForFunction(() =>
        HyperFig.state.objects.some((o) => o.type === 'wrappedGeodesic')
      );
      assert(
        await page.evaluate(
          () => resolve(HyperFig.state.objects.find((o) => o.type === 'wrappedGeodesic').id).closed
        ),
        'panel creates the closed curve'
      );
      const menu = await page.evaluate(() => {
        const source = window.__ids.source,
          ids = objectById(source)
            ? [source]
            : [HyperFig.state.objects.find((o) => o.type === 'geodesic').id];
        HyperFig.selected = new Set(ids);
        openContextMenu(innerWidth / 2, innerHeight / 2, ids);
        return !!document.querySelector('[data-ctx="continue-pairings"]');
      });
      assert(menu, 'right-click offers Continue through pairings');
      await page.evaluate(() => closeContextMenu());
      const failures = await page.evaluate(() => {
        const d = objectById(window.__ids.domain),
          tile = rotateTilingData(H.regularTiling(8, 3, 1), { angle: -Math.PI / 8, centre: H.C() })
            .polygons[0],
          mid = (i) =>
            H.geodesicMidpoint(
              H.geodesicFromPoints(tile[i], tile[(i + 1) % 8]),
              tile[i],
              tile[(i + 1) % 8]
            ),
          src = HyperFig.newObject('geodesic', {
            parents: [],
            staticGeo: H.geodesicFromPoints(mid(0), mid(1)),
          }),
          before = HyperFig.state.objects.length,
          capped = createWrappedObject(src.id, d.id, { cap: 2 }),
          vertical = HyperFig.newObject('geodesic', {
            parents: [],
            staticGeo: H.geodesicFromPoints(H.C(0, -1), H.C(0, 1)),
          }),
          vertex = createWrappedObject(vertical.id, d.id);
        return {
          capped: !!capped,
          vertex: !!vertex,
          before,
          after: HyperFig.state.objects.length,
          message: document.getElementById('toolInstruction').textContent,
        };
      });
      assert(
        failures.capped &&
          !failures.vertex &&
          failures.after === failures.before + 2 &&
          /vertex|undefined/i.test(failures.message),
        'nonclosure keeps its partial trace and a vertex hit creates no object: ' +
          JSON.stringify(failures)
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.__ids.domain]);
        HyperFig.render();
      });
      await page.click('[data-tab="group"]');
      await page.fill('#groupWordInput', 'd C b A');
      await settleView(page);
      await page.click('#groupWordAxis');
      await waitForState(
        page,
        () => HyperFig.state.objects.some((o) => o.type === 'wrappedGeodesic' && o.axisFallback),
        null,
        'word panel creates the vertex diameter by axis',
        () => ({
          word: document.getElementById('groupWordInput')?.value,
          message: document.getElementById('toolInstruction')?.textContent,
          objects: HyperFig.state.objects.map((o) => ({ id: o.id, type: o.type, word: o.word, axisFallback: o.axisFallback })),
        })
      );
      assert(
        await page.evaluate(() => {
          const o = HyperFig.state.objects.find(
              (o) => o.type === 'wrappedGeodesic' && o.axisFallback
            ),
            r = o && resolve(o.id);
          return r?.pieces.length === 1 && Math.abs(r.length - 4.89690489535615) < 1e-9;
        }),
        'word panel creates the vertex diameter by axis'
      );
      const orbit = await page.evaluate(() => {
        const src = HyperFig.constructPoint(H.C(0.1, 0.05)),
          controller = createOrbit(src.id, window.__ids.domain, {
            depth: 2,
            mode: 'corona',
            clipMode: 'domain',
          }),
          children = HyperFig.state.objects.filter((o) => o.orbitId === controller.id),
          identity = children.find((o) => !o.word.length),
          before = resolve(identity.id).point;
        src.x = numberExpr(0.2);
        src.y = numberExpr(0.1);
        renderCache.clear();
        const moved = resolve(identity.id).point,
          saved = saveText();
        loadScene(saved);
        return {
          children: children.length,
          linked: H.abs(H.sub(before, moved)) > 1e-8,
          clipped: children.every((o) => o.clipId === window.__ids.domain),
          loaded: HyperFig.state.objects.filter((o) => o.orbitId === controller.id).length,
        };
      });
      assert(
        orbit.children === 49 && orbit.linked && orbit.clipped && orbit.loaded === 49,
        'linked and clipped orbit survives save/load: ' + JSON.stringify(orbit)
      );
      const misc = await page.evaluate(() => {
        const d = objectById(window.__ids.domain),
          before = HyperFig.state.objects.length,
          invalid = createAxisObject(d.id, 'a A'),
          axis = createAxisObject(d.id, 'a', { lifts: true, liftLayers: 2, showLength: false }),
          r = axis && resolve(axis.id);
        return {
          invalid: !!invalid,
          after: HyperFig.state.objects.length - before,
          lifted: r?.liftBranches.length || 0,
        };
      });
      assert(
        !misc.invalid && misc.after === 1 && misc.lifted > 0,
        'elliptic word is rejected and optional lifts render'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
