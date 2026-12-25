import { round137UseCoronas } from '../lib/harness.mjs';
import { C, H, ISO, assert, chromium, close, fs, html, iconData, launch, path, playwright, root, round104SettleView, spawnSync, test, testContext, testFile, throttleBrowserPage, waitForInteraction } from '../lib/harness.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';

test('Round 105 one Tiling button preserves both constructions and all legacy entry paths', async () => {
    const { browser, page, errors } = await launch();
    try {
      const metadata = await page.evaluate(
        (tessellationIcon) => ({
          count: TOOLS.length,
          tiling: document.querySelectorAll('[data-tool="tiling"]').length,
          optionGroups: document.querySelectorAll('[data-options-for="tiling"]').length,
          old: document.querySelectorAll('[data-tool="tessellation"],[data-tool="triangleTiling"]')
            .length,
          sharedIcon: ICONS.tiling === tessellationIcon,
          sources: [...document.getElementById('domainPreset').options].map((o) => o.value),
        }),
        iconData.icons.tessellation
      );
      assert(
        metadata.count === 29 &&
          metadata.tiling === 1 &&
          metadata.optionGroups === 1 &&
          metadata.old === 0 &&
          metadata.sharedIcon &&
          metadata.sources.join(',') === 'known,custom',
        'one shared icon/tool, 29 total and only two new Group sources: ' + JSON.stringify(metadata)
      );
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="tiling"]');
      await round137UseCoronas(page);
      for (const [id, value] of [
        ['tessP', '5'],
        ['tessQ', '4'],
        ['tessLayers', '1'],
      ])
        await page.fill('#' + id, value);
      await page.click('#tessPlaceCentre');
      await page.click('[data-tool="tiling"]');
      await page.click('#tilingTrianglesMode');
      await round137UseCoronas(page, true);
      for (const [id, value] of [
        ['triP', '2'],
        ['triQ', '4'],
        ['triR', '5'],
        ['triLayers', '1'],
      ])
        await page.fill('#' + id, value);
      await page.selectOption('#triDraw', 'both');
      await page.selectOption('#triColour', 'checkerboard');
      await page.check('#triSwap');
      await page.click('#triPlaceCentre');
      const created = await page.evaluate(() => {
        const regular = HyperFig.state.objects.find((o) => o.type === 'tessellation'),
          triangle = HyperFig.state.objects.find((o) => o.type === 'triangleTiling');
        return {
          plain: HyperFigApp.getScene(),
          regular: { p: val(regular.p), q: val(regular.q), layers: val(regular.layers) },
          triangle: {
            p: val(triangle.p),
            q: val(triangle.q),
            r: val(triangle.r),
            layers: val(triangle.layers),
            draw: triangle.draw,
            colouring: triangle.colouring,
            shadeABC: triangle.shadeABC,
            triangles: resolve(triangle.id).tiling.triangles.length,
            polygons: resolve(triangle.id).tiling.polygons.length,
          },
        };
      });
      assert(
        JSON.stringify(created.regular) === JSON.stringify({ p: 5, q: 4, layers: 1 }) &&
          created.triangle.p === 2 &&
          created.triangle.q === 4 &&
          created.triangle.r === 5 &&
          created.triangle.layers === 1 &&
          created.triangle.draw === 'both' &&
          created.triangle.colouring === 'checkerboard' &&
          created.triangle.shadeABC &&
          created.triangle.triangles === 10 &&
          created.triangle.polygons === 1,
        'both original constructions, colouring, layers and both mode: ' +
          JSON.stringify(created.triangle)
      );
      for (const oldName of ['tessellation', 'triangleTiling']) {
        const history = await page.evaluate((oldName) => {
          const data = HyperFigApp.getScene();
          data.tool = oldName;
          HyperFigApp.loadScene(JSON.stringify(data));
          return { tool, mode: tilingMode };
        }, oldName);
        assert(
          history.tool === 'tiling' && history.mode === oldName,
          'saved tool IDs map to Tiling with unchanged mode: ' + oldName
        );
        await page.goto('file://' + path.join(root, 'hyperfig.html') + '?tool=' + oldName);
        await page.waitForFunction(
          (oldName) => tool === 'tiling' && tilingMode === oldName,
          oldName
        );
        await page.evaluate(() => setToolOptionsOpen(true));
        assert(
          await page
            .locator(
              '#tiling' + (oldName === 'tessellation' ? 'TessellationMode' : 'TrianglesMode')
            )
            .isVisible(),
          'old URL tool aliases activate Tiling: ' + oldName
        );
        await page.evaluate((oldName) => {
          localStorage.setItem('hyperfig.currentTool', oldName);
          location.href = 'hyperfig.html';
        }, oldName);
        await page.waitForFunction(
          (oldName) => tool === 'tiling' && tilingMode === oldName,
          oldName
        );
      }
      const link = await page.evaluate((data) => {
        data.tool = 'triangleTiling';
        HyperFigApp.loadScene(JSON.stringify(data));
        return shareSceneLink();
      }, created.plain);
      await page.evaluate(() => (window.confirm = () => true));
      await page.goto(link);
      await page.waitForFunction(() => tool === 'tiling' && tilingMode === 'triangleTiling');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.some((o) => o.type === 'tessellation') &&
            HyperFig.state.objects.some((o) => o.type === 'triangleTiling')
        ),
        'compressed legacy scene links keep both objects and their original tool mode'
      );
      const legacyReflections = await page.evaluate(() => {
        for (const o of HyperFig.state.objects) {
          if (o.type === 'tessellation' || o.type === 'triangleTiling') o.visible = false;
        }
        const pq = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pq',
          kind: 'reflection',
          p: 5,
          q: 4,
          layers: 1,
        });
        const pqr = HyperFig.newObject('fundamental', {
          parents: [],
          preset: 'pqr',
          kind: 'reflection',
          p: 2,
          q: 4,
          r: 5,
          layers: 1,
        });
        return { pq: resolve(pq.id), pqr: resolve(pqr.id), objects: saveText() };
      });
      assert(
        legacyReflections.pq.kind === 'tessellation' &&
          legacyReflections.pqr.kind === 'triangleTiling',
        'removed Group sources still load their saved geometry'
      );
      await page.evaluate((scene) => {
        HyperFigApp.loadScene(scene);
        const o = HyperFig.state.objects.find((o) => o.preset === 'pq');
        HyperFig.selected = new Set([o.id]);
        setTool('fundamental');
      }, legacyReflections.objects);
      await round104SettleView(page);
      assert(
        (await page.locator('#domainPreset').inputValue()) === 'pq' &&
          (await page.locator('#domainPreset option[value="pq"]').count()) === 1,
        'a legacy source remains readable as the current source rather than a new choice'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 105 Group type uses resolved generators and updates custom orientability', async () => {
    const { browser, page, errors } = await launch();
    try {
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="fundamental"]');
      await page.selectOption('#domainPreset', 'known');
      await page.selectOption('#knownFamily', 'triangleSurface');
      await page.selectOption('#triangleSurface', 'T2.1');
      await round104SettleView(page);
      await page.locator('#canvas').click();
      await page.evaluate(() => {
        const bolza = HyperFig.state.objects[0];
        HyperFig.selected = new Set([bolza.id]);
        showTab('group');
        HyperFig.render();
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('Fuchsian')
      );
      assert(
        (await page.textContent('#groupTypeInfo')) === 'Group: Fuchsian (orientation-preserving).',
        'Bolza reads as an orientation-preserving Fuchsian group'
      );
      const bolzaMaps = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects[0].id);
        return {
          generators: r.generators.map((generator) => ({
            reflected: generator.map.reflection,
            kind: ISO.info(generator.map).kind,
          })),
          pairErrors: r.pairs.map((pair) =>
            Math.max(
              H.dist(
                ISO.apply(pair.map, r.domain[pair.source]),
                r.domain[(pair.target + 1) % r.domain.length]
              ),
              H.dist(
                ISO.apply(pair.map, r.domain[(pair.source + 1) % r.domain.length]),
                r.domain[pair.target]
              )
            )
          ),
        };
      });
      assert(
        bolzaMaps.generators.length === 8 &&
          bolzaMaps.generators.every((g) => !g.reflected && g.kind === 'hyperbolic') &&
          bolzaMaps.pairErrors.every((error) => error < 1e-10),
        'all eight T2.1 generators are holomorphic hyperbolics with reversed endpoint order'
      );
      await page.waitForFunction(() => {
        const element = document.getElementById('groupTypeInfo');
        return (
          element &&
          element.offsetParent !== null &&
          element.parentElement.id === 'groupPanel' &&
          element.previousElementSibling?.contains(document.getElementById('groupDomainPicker'))
        );
      });
      const bolzaVisible = await page.locator('#groupTypeInfo').evaluate((element) => ({
        parent: element.parentElement.id,
        visible: element.offsetParent !== null,
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        afterPicker: element.previousElementSibling.contains(
          document.getElementById('groupDomainPicker')
        ),
      }));
      assert(
        bolzaVisible.parent === 'groupPanel' &&
          bolzaVisible.visible &&
          bolzaVisible.afterPicker &&
          bolzaVisible.width > 0 &&
          bolzaVisible.height > 0,
        'the group type is visible in the Group tab under Working domain: ' +
          JSON.stringify(bolzaVisible)
      );
      await page.evaluate(() => {
        const points = HyperDomain.preset('bolza').points,
          vertices = points.map((z) => HyperFig.constructPoint(z)),
          polygon = HyperFig.newObject('polygon', {
            parents: vertices.map((o) => o.id),
          }),
          domain = HyperFig.newObject('fundamental', {
            parents: [polygon.id],
            preset: 'custom',
            kind: 'surface',
            layers: 1,
            sidePairs: [
              [0, 4],
              [1, 5],
              [2, 6],
              [3, 7],
            ].map(([source, target]) => ({ source, target, reflected: true })),
          });
        HyperFig.selected = new Set([domain.id]);
        renderGroupPanel();
        HyperFig.render();
        Object.assign(window, { round105Polygon: polygon.id, round105Domain: domain.id });
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('orientable, genus 2')
      );
      const preserving = await page.evaluate(() => {
        const r = resolve(HyperFig.state.objects.find((o) => o.preset === 'custom').id);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          visible: document.getElementById('groupTypeInfo').offsetParent !== null,
          height: document.getElementById('groupTypeInfo').getBoundingClientRect().height,
          flags: HyperFig.state.objects
            .find((o) => o.preset === 'custom')
            .sidePairs.map((pair) => pair.reflected),
          generators: r.generators.map((generator) => ({
            reflected: generator.map.reflection,
            kind: ISO.info(generator.map).kind,
          })),
          validation: r.validation,
        };
      });
      assert(
        preserving.type === 'Group: Fuchsian (orientation-preserving) · orientable, genus 2.' &&
          preserving.visible &&
          preserving.height > 0 &&
          preserving.flags.every((flag) => flag) &&
          preserving.generators.every((g) => !g.reflected && g.kind === 'hyperbolic') &&
          preserving.validation.valid &&
          preserving.validation.type === 'closed' &&
          preserving.validation.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7),
        'unflipped pairings are validated holomorphic generators of an orientable surface'
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.round105Polygon]);
        setTool('fundamental');
      });
      await page.selectOption('#domainPreset', 'custom');
      await round104SettleView(page);
      await page.locator('[data-glue-arrow="0"]').first().click();
      await page.waitForFunction(
        () => !HyperFig.state.objects.find((o) => o.preset === 'custom').sidePairs[0].reflected
      );
      await page.evaluate(() => {
        HyperFig.selected = new Set([window.round105Domain]);
        showTab('group');
        renderGroupPanel();
      });
      await page.waitForFunction(() =>
        document.getElementById('groupTypeInfo')?.textContent.includes('non-orientable, genus 4')
      );
      const flipped = await page.evaluate(() => {
        const r = resolve(window.round105Domain);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          reflected: r.pairs.map((pair) => pair.map.reflection),
          kind: ISO.info(r.pairs[0].map).kind,
          validation: r.validation,
          area: H.polygonArea(r.domain),
          start: ISO.apply(r.pairs[0].map, r.domain[0]),
          end: ISO.apply(r.pairs[0].map, r.domain[1]),
          expectedStart: r.domain[4],
          expectedEnd: r.domain[5],
        };
      });
      assert(
        flipped.type ===
          'Group: Contains orientation-reversing elements · non-orientable, genus 4.' &&
          flipped.reflected[0] &&
          flipped.reflected.slice(1).every((value) => !value) &&
          flipped.kind === 'glide' &&
          flipped.validation.valid &&
          flipped.validation.type === 'closed' &&
          flipped.validation.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7) &&
          Math.abs(flipped.area - 4 * Math.PI) < 1e-8 &&
          H.dist(flipped.start, flipped.expectedStart) < 1e-10 &&
          H.dist(flipped.end, flipped.expectedEnd) < 1e-10,
        'a flipped pair is anti-holomorphic A→C, B→D on a validated non-orientable genus-4 surface'
      );
      const restoredOrientable = await page.evaluate(() => {
        const data = HyperFigApp.getScene();
        data.objects = [];
        data.nextId = 1;
        HyperFigApp.loadScene(JSON.stringify(data));
        const points = HyperDomain.preset('bolza').points,
          vertices = points.map((z) => HyperFig.constructPoint(z)),
          polygon = HyperFig.newObject('polygon', {
            parents: vertices.map((o) => o.id),
          }),
          domain = HyperFig.newObject('fundamental', {
            parents: [polygon.id],
            preset: 'custom',
            kind: 'surface',
            layers: 1,
            sidePairs: [
              [0, 4],
              [1, 5],
              [2, 6],
              [3, 7],
            ].map(([source, target]) => ({ source, target, reflected: true })),
          });
        HyperFig.selected = new Set([domain.id]);
        showTab('group');
        HyperFig.render();
        const resolved = resolve(domain.id);
        return {
          type: document.getElementById('groupTypeInfo').textContent,
          cycles: resolved.validation.cycles,
          area: H.polygonArea(resolved.domain),
          validation: resolved.validation,
        };
      });
      assert(
        restoredOrientable.validation.type === 'closed' &&
          restoredOrientable.validation.valid &&
          restoredOrientable.cycles.every((cycle) => Math.abs(cycle.sum - 2 * Math.PI) < 1e-7),
        'the restored octagon is a closed surface with 2π cycles'
      );
      assert(
        Math.abs(restoredOrientable.area - 4 * Math.PI) < 1e-8 &&
          restoredOrientable.type ===
            'Group: Fuchsian (orientation-preserving) · orientable, genus 2.',
        'orientable genus is 1 − χ/2 = 1 + Area/(4π) = 2'
      );
      await page.waitForFunction(() => {
        const element = document.getElementById('groupTypeInfo');
        return (
          element && element.offsetParent !== null && element.getBoundingClientRect().height > 0
        );
      });
      const restoredVisible = await page.locator('#groupTypeInfo').evaluate((element) => ({
        visible: element.offsetParent !== null,
        height: element.getBoundingClientRect().height,
      }));
      assert(
        restoredVisible.visible && restoredVisible.height > 0,
        'the restored gluing type and genus remain visible in the Group tab'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 102 scrollbars have no native appearance and flat track colour at all four pixels of both ends', async () => {
    const { browser, page, errors } = await launch(),
      probes = [];
    try {
      await fs.promises.mkdir(testFile('round102'), { recursive: true });
      for (const size of [
        { width: 800, height: 600 },
        { width: 1440, height: 900 },
      ])
        for (const theme of ['light', 'dark'])
          for (const zoomed of [false, true]) {
            await page.setViewportSize(size);
            if ((await page.evaluate(() => HyperFig.state.theme)) !== theme)
              await page.click('#themeBtn');
            if (zoomed) {
              const r = await page.locator('#canvas').boundingBox();
              await page.keyboard.down('Control');
              await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
              await page.mouse.wheel(0, -80);
              await page.keyboard.up('Control');
              await waitForInteraction(page);
            }
            await page.evaluate(() => document.activeElement?.blur());
            for (const axis of ['X', 'Y']) {
              const id = 'viewScroll' + axis + 'Input',
                input = page.locator('#' + id),
                computed = await input.evaluate((e) => ({
                  appearance: getComputedStyle(e).appearance,
                  webkit: getComputedStyle(e).webkitAppearance,
                  track: getComputedStyle(e).getPropertyValue('--line').trim(),
                  thumb: getComputedStyle(e, '::-webkit-slider-thumb').borderRadius,
                }));
              assert(
                computed.appearance === 'none' && computed.webkit === 'none',
                id + ' computes native appearance:none: ' + JSON.stringify(computed)
              );
              const file = testFile(
                'round102',
                'scroll-' + size.width + '-' + theme + (zoomed ? '-zoom' : '') + '-' + axis + '.png'
              );
              await input.screenshot({ path: file });
              probes.push({ ...computed, file, size: size.width, theme, zoomed, axis });
            }
          }
      await fs.promises.writeFile(
        testFile('round102', 'scrollbar-probes.json'),
        JSON.stringify(probes, null, 2)
      );
      const pixel = spawnSync(
        'python3',
        [
          '-c',
          `import json,re
from pathlib import Path
from PIL import Image
probes=json.loads(Path(${JSON.stringify(testFile('round102', 'scrollbar-probes.json'))}).read_text())
for p in probes:
 value=p['track'].strip()
 match=re.fullmatch(r'#([0-9a-fA-F]{6})',value) or re.fullmatch(r'rgba?\\\\(([^)]+)\\\\)',value)
 assert match,value
 if value.startswith('#'): expected=tuple(int(match.group(1)[i:i+2],16) for i in (0,2,4))
 else:
  parts=[float(x.strip()) for x in match.group(1).split(',')];expected=tuple(round(x) for x in parts[:3])
 image=Image.open(p['file']).convert('RGB');w,h=image.size;y0,y1=max(0,round(h/2)-2),min(h,round(h/2)+2);x0,x1=max(0,round(w/2)-2),min(w,round(w/2)+2)
 if w>h: regions=[image.crop((0,y0,min(4,w),y1)),image.crop((max(0,w-4),y0,w,y1))]
 else: regions=[image.crop((x0,0,x1,min(4,h))),image.crop((x0,max(0,h-4),x1,h))]
 difference=max(abs(pixel-expected[i]) for region in regions for rgb in region.getdata() for i,pixel in enumerate(rgb))
 assert difference==0,{'file':p['file'],'expected':expected,'difference':difference}
print(len(probes),'bar images passed both endpoint probes')`,
        ],
        { cwd: root, encoding: 'utf8', timeout: 30000 }
      );
      assert(
        pixel.status === 0,
        'scrollbar endpoint pixel probe: ' + (pixel.stdout || '') + (pixel.stderr || '')
      );
      await page.evaluate(() => {
        setModel('disk');
        fitView();
      });
      for (const axis of ['X', 'Y']) {
        const r = await page.locator('#viewScroll' + axis + 'Input').boundingBox(),
          x = r.x + r.width / 2,
          y = r.y + r.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + (axis === 'X' ? 40 : 0), y + (axis === 'Y' ? 40 : 0), {
          steps: 6,
        });
        await page.mouse.up();
        await waitForInteraction(page);
        const result = await page.evaluate(
          (axis) => ({
            model: axis === 'X' ? state.view.cx : state.view.cy,
            value: Number(document.getElementById('viewScroll' + axis + 'Input').value),
            thumb: parseFloat(
              document
                .getElementById('viewScroll' + axis)
                .style.getPropertyValue('--thumb-position')
            ),
            mode:
              axis === 'Y'
                ? getComputedStyle(document.getElementById('viewScrollYInput')).writingMode
                : 'horizontal-tb',
          }),
          axis
        );
        assert(
          result.model > 0 && result.value > 500 && result.thumb > 50,
          'native ' +
            axis +
            ' scrollbar drag updates model, value and handle: ' +
            JSON.stringify(result)
        );
        if (axis === 'X') await page.evaluate(() => fitView());
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export const round103RegularPolygon = async (page) => {
    await page.click('[data-tool="polygon"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.click('#polygonRegularMode');
    await page.click('#regularPolygonPlaceCentre');
    await page.click('#tab-selection');
    await page.selectOption('#ovFill', 'light');
    await waitForInteraction(page);
    return page.evaluate(() => HyperFig.state.objects.find((o) => o.type === 'polygon').id);
  };

test('Round 103 right-click opens a filled polygon context menu in the interior and on its edge', async () => {
    const { browser, page, errors } = await launch();
    try {
      const polygon = await round103RegularPolygon(page);
      await page.click('[data-tool="select"]');
      const position = await page.evaluate((id) => {
        const r = resolve(id),
          sum = r.points.reduce((a, z) => H.add(a, z), H.C()),
          centre = H.scale(sum, 1 / r.points.length),
          interior = H.add(centre, H.scale(H.sub(r.points[0], centre), 0.3)),
          edge = H.lerp(r.points[0], r.points[1], 0.5),
          a = toScreen(interior),
          b = toScreen(edge),
          rect = document.getElementById('canvas').getBoundingClientRect();
        return {
          interior: { x: rect.left + a.x, y: rect.top + a.y },
          edge: { x: rect.left + b.x, y: rect.top + b.y },
          count: HyperFig.state.objects.length,
        };
      }, polygon);
      await page.mouse.click(position.interior.x, position.interior.y, { button: 'right' });
      await waitForInteraction(page);
      assert(
        await page.locator('#contextMenu').count(),
        'right-click inside a filled polygon opens its context menu'
      );
      assert(
        await page.evaluate((id) => selected.has(id), polygon),
        'the interior click targets the polygon'
      );
      await page.evaluate(() => closeContextMenu());
      await page.mouse.click(position.edge.x, position.edge.y, { button: 'right' });
      await waitForInteraction(page);
      assert(await page.locator('#contextMenu').count(), 'the polygon edge keeps its context menu');
      assert(
        (await page.evaluate(() => HyperFig.state.objects.length)) === position.count,
        'context clicks create no objects'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 103 right-click never creates objects in any tool, including Polygon', async () => {
    const { browser, page, errors } = await launch();
    try {
      const ids = await page.evaluate(() => TOOLS.map((entry) => entry[0]));
      for (const id of ids) {
        await page.click(`[data-tool="${id}"]`);
        const before = await page.evaluate(() => ({
          objects: JSON.stringify(HyperFig.state.objects),
          steps: steps.length,
          history: history.length,
        }));
        const rect = await page.locator('#canvas').boundingBox();
        await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2, {
          button: 'right',
        });
        await waitForInteraction(page);
        const after = await page.evaluate(() => ({
          objects: JSON.stringify(HyperFig.state.objects),
          steps: steps.length,
          history: history.length,
        }));
        assert(
          JSON.stringify(before) === JSON.stringify(after),
          'right-click creates nothing in ' + id
        );
      }
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 103 editable SVG preserves the scene and picture, rejects unsafe files and keeps Save format', async () => {
    const { browser, page, errors } = await launch();
    try {
      await round103RegularPolygon(page);
      await page.fill('#sceneName', 'Editable ]]> <script>window.__svgExecuted = true;</script>');
      await page.evaluate(() => {
        document.getElementById('sceneName').blur();
        window.confirm = () => true;
        window.__downloads = [];
        io.saveText = (name, text, type) => window.__downloads.push({ name, text, type });
        io.openText = (accept, callback) => (window.__openRequest = { accept, callback });
      });
      await page.click('#menuBtn-file');
      await page.click('#saveAsBtn');
      assert(
        JSON.stringify(
          await page.locator('input[name="saveAsFormat"]').evaluateAll((inputs) =>
            inputs.map((input) => ({
              value: input.value,
              label: input.closest('label').textContent.trim(),
            }))
          )
        ) ===
          JSON.stringify([
            { value: 'json', label: 'HyperFig scene (.json)' },
            { value: 'svg', label: 'Editable SVG (.svg)' },
          ]),
        'Save As offers exactly scene JSON and editable SVG'
      );
      await page.click('#saveAsDownload');
      const jsonDownload = await page.evaluate(() => window.__downloads.at(-1));
      assert(jsonDownload.type === 'application/json' && jsonDownload.name.endsWith('.json'));
      await page.click('#menuBtn-file');
      await page.click('#saveAsBtn');
      await page.check('input[name="saveAsFormat"][value="svg"]');
      await page.click('#saveAsDownload');
      const round = await page.evaluate(() => {
        const editable = window.__downloads.at(-1),
          normal = exportSVG(),
          doc = new DOMParser().parseFromString(editable.text, 'image/svg+xml'),
          scenes = doc.getElementsByTagNameNS('https://hyperfig.app/ns/scene/1', 'scene');
        if (!(editable.type === 'image/svg+xml' && editable.name.endsWith('.svg')))
          throw Error('editable SVG download and MIME type');
        if (!(scenes.length === 1 && scenes[0].getAttribute('version') === '1'))
          throw Error('one scene element');
        const embeddedJSON = scenes[0].textContent,
          scene = JSON.parse(embeddedJSON);
        scenes[0].parentElement.remove();
        const paper = new DOMParser().parseFromString(normal, 'image/svg+xml'),
          serializer = new XMLSerializer();
        return {
          editable: editable.text,
          embeddedJSON,
          scene,
          pictureMatches:
            serializer.serializeToString(paper.documentElement) ===
            serializer.serializeToString(doc.documentElement),
          paperHasScene: normal.includes('hyperfig:scene'),
          documentJSON: saveText(),
        };
      });
      assert(round.pictureMatches, 'removing scene metadata leaves the ordinary SVG picture');
      assert(!round.paperHasScene, 'Export → SVG remains free of embedded scene data');
      assert(JSON.stringify(round.scene) === JSON.stringify(JSON.parse(round.documentJSON)));
      assert(
        round.embeddedJSON.includes(']]>') && round.scene.name.includes('<script>'),
        'CDATA preserves delimiters and markup-looking text'
      );
      await page.click('#menuBtn-file');
      await page.click('#openBtn');
      const accept = await page.evaluate(() => window.__openRequest.accept);
      assert(accept.includes('.json') && accept.includes('.svg'), 'Open accepts both file formats');
      const reopened = await page.evaluate((source) => {
        window.__openRequest.callback(source, 'editable.svg');
        return { format: activeFileFormat, scene: saveText() };
      }, round.editable);
      assert(reopened.format === 'svg', 'opening editable SVG remembers its format');
      assert(
        JSON.stringify(JSON.parse(reopened.scene)) === JSON.stringify(round.scene),
        'scene → editable SVG → Open returns identical scene JSON'
      );
      await page.keyboard.press('Control+s');
      const repeat = await page.evaluate(() => {
        const download = window.__downloads.at(-1),
          doc = new DOMParser().parseFromString(download.text, 'image/svg+xml'),
          scene = doc.getElementsByTagNameNS('https://hyperfig.app/ns/scene/1', 'scene')[0];
        return { download, embedded: scene && JSON.parse(scene.textContent), current: saveText() };
      });
      assert(repeat.download.type === 'image/svg+xml' && !repeat.download.name.endsWith('.json'));
      assert(JSON.stringify(repeat.embedded) === JSON.stringify(JSON.parse(repeat.current)));
      await page.click('#menuBtn-file');
      await page.click('#openBtn');
      const jsonOpen = await page.evaluate((source) => {
        window.__openRequest.callback(source, 'scene.json');
        return { format: activeFileFormat, scene: saveText() };
      }, jsonDownload.text);
      assert(jsonOpen.format === 'json', 'JSON still opens through the same scene loader');
      assert(
        JSON.stringify(JSON.parse(jsonOpen.scene)) === JSON.stringify(JSON.parse(jsonDownload.text))
      );
      const rejected = await page.evaluate((source) => {
        const before = saveText(),
          foreign = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>',
          tampered = source.replace('"version": 1', '"version": 9'),
          malicious = source.replace(
            '</svg>',
            '<script>window.__svgExecuted = true;</script></svg>'
          ),
          html = source.replace(
            '</svg>',
            '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="window.__svgExecuted = true"/></body></foreignObject></svg>'
          ),
          report = {};
        for (const [name, text] of Object.entries({ foreign, tampered, malicious, html })) {
          window.__openRequest.callback(text, name + '.svg');
          report[name] = {
            message: document.getElementById('toolInstruction').textContent,
            unchanged: saveText() === before,
          };
        }
        return { report, executed: !!window.__svgExecuted };
      }, round.editable);
      assert(
        rejected.report.foreign.message.includes('does not contain an editable HyperFig scene')
      );
      assert(rejected.report.tampered.message.includes('Not a HyperFig v1 scene'));
      assert(rejected.report.malicious.message.includes('active or HTML content'));
      assert(rejected.report.html.message.includes('active or HTML content'));
      assert(
        Object.values(rejected.report).every((entry) => entry.unchanged) && !rejected.executed,
        'rejected SVG neither changes the scene nor executes markup'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export async function round107Launch() {
  const { chromium } = await import(playwright),
    browser = await chromium.launch({ args: ['--no-sandbox'] }),
    page = await browser.newPage({ viewport: { width: 1024, height: 768 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await throttleBrowserPage(page);
  await page.goto('file://' + path.join(root, 'hyperfig.html'));
  await page.waitForFunction(() => window.HyperFig && HyperFig.state);
  await page.evaluate(() => HyperFig.syncUI());
  await page.evaluate(() => document.fonts.ready);
  // Keep pre-Round-120 fixtures on the old shown behaviour, without changing fresh defaults.
  await page.evaluate(
    (mode) => {
      appSettings.helperPoints = mode;
      HyperFig.syncUI();
    },
    String(testContext.getStore() || '').startsWith('Round 120') ? 'hidden' : 'shown'
  );
  return { browser, page, errors };
}
