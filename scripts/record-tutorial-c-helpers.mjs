import fs from 'node:fs';
import path from 'node:path';
export function createTutorialHelpers({ root, work, spec, sceneFile, run, sleep }) {
  async function newAppPage(browser, record = false) {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'light',
      recordVideo: record
        ? { dir: path.join(work, 'videos'), size: { width: 1600, height: 900 } }
        : undefined,
    });
    const page = await context.newPage();
    await page.goto('file://' + path.join(root, 'hyperfig.html'));
    await page.waitForFunction(() => window.HyperFig && HyperFig.state);
    await page.evaluate(() => document.fonts.ready);
    await installOverlay(page, '');
    await page.evaluate(() => {
      window.tutorialRecorderErrors = [];
      const check = () => {
        for (const el of document.querySelectorAll('.error')) {
          const text = el.textContent?.trim();
          if (
            text &&
            el.getBoundingClientRect().width &&
            !window.tutorialRecorderErrors.includes(text)
          )
            window.tutorialRecorderErrors.push(text);
        }
      };
      new MutationObserver(check).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    });
    return { context, page };
  }
  async function installOverlay(page, caption) {
    await page.addStyleTag({
      content: `
      #tutorial-cursor{position:fixed;z-index:1000000;width:24px;height:24px;pointer-events:none;filter:drop-shadow(0 1px 1px #0005)}
      #tutorial-cursor svg{display:block;width:24px;height:24px;overflow:visible}
      #tutorial-caption{position:fixed;z-index:999999;left:50%;bottom:20px;transform:translateX(-50%);max-width:88%;padding:10px 22px;border-radius:6px;background:#101820e8;color:#fff;font:600 25px/1.25 system-ui,sans-serif;letter-spacing:.01em;text-align:center;pointer-events:none;box-shadow:0 2px 10px #0004}
      .tutorial-ripple{position:fixed;z-index:999998;width:24px;height:24px;border:4px solid #e8a13a;border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);animation:tutorialRipple .45s ease-out forwards}
      @keyframes tutorialRipple{to{width:72px;height:72px;opacity:0}}
      .tutorial-card{position:fixed;z-index:999997;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8fafbef;color:#15283a;font:600 52px/1.2 system-ui,sans-serif;text-align:center;transition:opacity .65s;pointer-events:none}
      .tutorial-card small{font:400 27px/1.5 system-ui,sans-serif;margin-top:22px}
      .tutorial-compare{position:fixed;z-index:999997;inset:28px;display:grid;grid-template-columns:1fr 1fr;gap:16px;background:#f8fafbf5;padding:16px;color:#15283a;font:16px/1.35 ui-monospace,monospace;pointer-events:none}
      .tutorial-compare section{min-width:0;background:#fff;border:1px solid #ccd4dc;border-radius:7px;padding:12px;overflow:hidden}
      .tutorial-compare h2{font:600 23px/1.3 system-ui,sans-serif;margin:0 0 10px}
      .tutorial-compare pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.32 ui-monospace,monospace}
      .tutorial-compare img{display:block;max-width:100%;max-height:730px;margin:auto;border:1px solid #ccd4dc}
      .tutorial-compare.exports img{width:100%;height:730px;object-fit:contain}
    `,
    });
    await page.evaluate((caption) => {
      const cursor = document.createElement('div');
      cursor.id = 'tutorial-cursor';
      cursor.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 1 L2 20 L7 15 L11 23 L15 21 L11 13 L19 13 Z" fill="white" stroke="white" stroke-width="4" stroke-linejoin="round"/><path d="M2 1 L2 20 L7 15 L11 23 L15 21 L11 13 L19 13 Z" fill="black" stroke="black" stroke-width="1" stroke-linejoin="round"/></svg>';
      cursor.style.left = innerWidth / 2 + 'px';
      cursor.style.top = innerHeight / 2 + 'px';
      document.body.appendChild(cursor);
      const captions = document.createElement('div');
      captions.id = 'tutorial-caption';
      captions.textContent = caption;
      captions.hidden = !caption;
      document.body.appendChild(captions);
      window.tutorialCursor = { x: innerWidth / 2, y: innerHeight / 2 };
      window.tutorialSelectionAction = false;
    }, caption);
  }
  async function caption(page, text) {
    await page.evaluate((text) => {
      const el = document.getElementById('tutorial-caption');
      if (el) {
        el.textContent = text;
        el.hidden = !text;
      }
    }, text);
  }
  async function moveCursor(page, x, y, duration = 400) {
    const from = await page.evaluate(() => window.tutorialCursor);
    const steps = Math.max(1, Math.round(duration / 20));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = from.x + (x - from.x) * t,
        py = from.y + (y - from.y) * t;
      await page.mouse.move(px, py);
      await page.evaluate(
        ({ px, py }) => {
          const el = document.getElementById('tutorial-cursor');
          if (el) {
            el.style.left = px + 'px';
            el.style.top = py + 'px';
          }
          window.tutorialCursor = { x: px, y: py };
          // Cursor travel must not leave a transient object-hover outline behind.
          hoverCandidate = null;
          snapAttachments = [];
          snapPreview = null;
        },
        { px, py }
      );
      await sleep(20);
    }
    await page.evaluate(() => {
      hoverCandidate = null;
      snapAttachments = [];
      snapPreview = null;
      if (typeof renderSelectionHighlights === 'function') renderSelectionHighlights();
    });
  }
  async function moveCursorSafe(page, x, y, duration = 400) {
    // DOM controls are reached through a safe lane outside the figure, never across a tiling edge.
    await moveCursor(page, 1540, 70, 0);
    await moveCursor(page, x, 70, Math.min(100, duration / 3));
    await moveCursor(page, x, y, Math.max(60, duration / 3));
  }
  async function clickAt(page, x, y, safe = false) {
    if (safe) await moveCursorSafe(page, x, y);
    else await moveCursor(page, x, y, 40);
    await page.evaluate(
      ({ x, y }) => {
        const ripple = document.createElement('div');
        ripple.className = 'tutorial-ripple';
        ripple.style.left = x + 'px';
        ripple.style.top = y + 'px';
        document.body.appendChild(ripple);
        setTimeout(() => ripple.remove(), 500);
      },
      { x, y }
    );
    await page.mouse.down();
    await sleep(80);
    await page.mouse.up();
    await sleep(100);
    if (safe) await moveCursorSafe(page, 1540, 820, 60);
    else await moveCursor(page, 1540, 820, 20);
  }
  async function clickSelector(page, selector) {
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: 'visible', timeout: 10000 });
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw Error(`Cannot click ${selector}: no bounding box`);
    await clickAt(page, box.x + box.width / 2, box.y + box.height / 2, true);
  }
  async function clickFastSelector(page, selector) {
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: 'visible', timeout: 10000 });
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
    await clearHighlights(page, false);
  }
  async function typeSelector(page, selector, text) {
    await clickSelector(page, selector);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(text, { delay: 30 });
  }
  async function loadScene(page, name) {
    const text = fs.readFileSync(sceneFile(name), 'utf8');
    await page.evaluate((text) => {
      loadScene(text);
      state.theme = 'light';
      state.styles = STYLE_PRESETS.plain;
      state.view.scale = 300;
      selected = new Set();
      setTool('select');
      syncUI();
      render();
    }, text);
    await sleep(250);
  }
  async function modelPoint(page, z = []) {
    const rect = await page.locator('#canvas').boundingBox();
    const point = await page.evaluate((z) => toScreen(H.C(z[0] ?? 0, z[1] ?? 0)), z);
    return { x: point.x + rect.x, y: point.y + rect.y };
  }
  async function clickModel(page, z) {
    const point = await modelPoint(page, z);
    await clickAt(page, point.x, point.y);
  }
  async function clickObjectRow(page, id) {
    await clickSelector(page, '#tab-objects');
    const row = page.locator(`#objectList .obj[data-id="${id}"] .name`).first();
    await row.waitFor({ state: 'visible' });
    const box = await row.boundingBox();
    if (!box) throw Error(`Object ${id} has no visible row`);
    await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
    const ok = await page.evaluate((id) => selected.has(id), id);
    if (!ok) throw Error(`Object row did not select ${id}`);
  }
  async function showAllInteriorAngles(page, polygonId = 'o7') {
    await clickObjectRow(page, polygonId);
    const centre = await page.evaluate((id) => {
      const points = resolve(id).points;
      const z = points.reduce(
        (a, p) => H.C(a.x + p.x / points.length, a.y + p.y / points.length),
        H.C()
      );
      return toScreen(z);
    }, polygonId);
    const rect = await page.locator('#canvas').boundingBox();
    await moveCursor(page, rect.x + centre.x, rect.y + centre.y, 350);
    await page.mouse.click(rect.x + centre.x, rect.y + centre.y, { button: 'right' });
    const item = page.locator('[data-ctx="polygon-all-angles"]');
    await item.waitFor({ state: 'visible', timeout: 10000 });
    await clickSelector(page, '[data-ctx="polygon-all-angles"]');
    await page.waitForFunction(
      (id) => state.objects.filter((o) => o.type === 'measure' && o.mode === 'angle').length === 3,
      polygonId
    );
    await deselect(page);
    return checkTriangleAngles(page, polygonId);
  }
  async function checkTriangleAngles(page, polygonId = 'o7') {
    return page.evaluate((id) => {
      const polygon = resolve(id);
      const outline = polygonGeodesicOutline(polygon.points, 'disk');
      const angles = state.objects.filter((o) => o.type === 'measure' && o.mode === 'angle');
      const data = angles.map((o) => measureData(o));
      const inside = data.every(
        (d) => d.arc?.[0]?.length && d.arc[0].every((z) => pointInDrawnPolygon(z, outline))
      );
      return {
        ok:
          angles.length === 3 &&
          angles.every((o) => o.angleOrder === 'interior' && o.show) &&
          data.every((d) => d.value > 0.3) &&
          inside &&
          selected.size === 0,
        details: `Show all interior angles created three inward arcs; angles ${data.map((d) => d.value.toFixed(3)).join(', ')} rad`,
      };
    }, polygonId);
  }
  async function chooseWorkingDomain(page, id) {
    await clickFastSelector(page, '#tab-group');
    await page.locator('#groupDomainPicker').waitFor({ state: 'visible', timeout: 10000 });
    await page.selectOption('#groupDomainPicker', id);
    await page.locator('#domainPanelLabels').waitFor({ state: 'visible', timeout: 10000 });
    const selectedCount = await page.evaluate(() => selected.size);
    if (selectedCount) throw Error(`Working-domain picker left ${selectedCount} objects selected`);
  }
  function savePreparedScene(page, name) {
    return page
      .evaluate((name) => {
        const text = JSON.stringify(HyperFigApp.getScene(), null, 2) + '\n';
        return { name, text };
      }, name)
      .then(({ text }) => fs.writeFileSync(sceneFile(name), text));
  }
  async function prepareTutorialScenes(browser) {
    const { context, page } = await newAppPage(browser, false);
    try {
      await loadScene(page, 'triangle-unmeasured');
      const angles = await showAllInteriorAngles(page);
      if (!angles.ok) throw Error(angles.details);
      await clickSelector(page, '#fitBtn');
      await savePreparedScene(page, 'triangle-measured');

      await loadScene(page, 'blank');
      await clickFastSelector(page, '[data-tool="tiling"]');
      await clickFastSelector(page, '#tilingTrianglesMode');
      await typeSelector(page, '#triRadius', '2.5');
      await page.selectOption('#triDraw', 'polygons');
      await clickSelector(page, '#triPlaceCentre');
      await page.waitForFunction(() => {
        const o = state.objects.find((o) => o.type === 'triangleTiling');
        return o && resolve(o.id).tiling?.polygons?.length > 0;
      });
      await deselect(page);
      await clickSelector(page, '[data-tool="select"]');
      await clickSelector(page, '#fitBtn');
      await savePreparedScene(page, 'tiling-radius-25');

      await loadScene(page, 'blank');
      await clickSelector(page, '[data-tool="tiling"]');
      await clickSelector(page, '#tilingTessellationMode');
      await typeSelector(page, '#tessQ', '4');
      await typeSelector(page, '#tessP', '5');
      await page.selectOption('#tessExtent', 'coronas');
      await typeSelector(page, '#tessLayers', '3');
      await clickSelector(page, '#tessPlaceCentre');
      await page.waitForFunction(() => {
        const o = state.objects.find((o) => o.type === 'tessellation');
        return o && resolve(o.id).tessellation?.polygons?.length > 1;
      });
      await deselect(page);
      await clickSelector(page, '[data-tool="select"]');
      await clickSelector(page, '#fitBtn');
      await savePreparedScene(page, 'tiling-54-coronas');

      await loadScene(page, 'constructions');
      await clickObjectRow(page, 'o7');
      await clickSelector(page, '#tab-isometries');
      await clickSelector(page, '[data-tool="applyIsometry"]');
      await typeSelector(page, '#isoApplyCopies', '3');
      await clickSelector(page, '#isoApplyNow');
      await page.waitForFunction(
        () => state.objects.filter((o) => o.type === 'image').length === 3
      );
      await deselect(page);
      await clickSelector(page, '#fitBtn');
      await savePreparedScene(page, 'constructions-copies');

      await loadScene(page, 'bolza');
      await chooseWorkingDomain(page, 'o1');
      await page.selectOption('#domainPanelLabels', 'letters');
      await clickSelector(page, '#showAllSystoles');
      await page.waitForFunction(
        () => state.objects.filter((o) => o.type === 'wrappedGeodesic').length === 12
      );
      await clickSelector(page, '[data-tool="select"]');
      await clickSelector(page, '#fitBtn');
      await savePreparedScene(page, 'bolza-systoles');
      console.log('Prepared angle, tiling, isometry and closing scenes off camera');
    } finally {
      await context.close();
    }
  }
  async function startRecordClock(page) {
    const started = Date.now();
    page.tutorialRecordStarted = started;
    await page.evaluate((time) => (window.tutorialRecordStarted = time), started);
    return started;
  }
  function recordRelative(page) {
    return (Date.now() - page.tutorialRecordStarted) / 1000;
  }
  async function waitRelative(page, target) {
    while (recordRelative(page) < target) {
      const remaining = target - recordRelative(page);
      await sleep(Math.max(20, Math.min(250, remaining * 1000)));
    }
  }
  async function clearHighlights(page, redraw = true) {
    await page.evaluate((redraw) => {
      if (typeof selected === 'undefined') return;
      selected = new Set();
      steps = [];
      hoverCandidate = null;
      snapAttachments = [];
      snapPreview = null;
      if (redraw && typeof renderSelectionHighlights === 'function') renderSelectionHighlights();
    }, redraw);
  }
  async function deselect(page) {
    await page.keyboard.press('Escape');
    await clearHighlights(page);
    const remaining = await page.evaluate(() => selected.size);
    if (remaining) throw Error(`Deselection left ${remaining} objects selected`);
  }
  async function zoomCanvas(page, deltaY) {
    const rect = await page.locator('#canvas').boundingBox();
    if (!rect) throw Error('Canvas has no bounding box');
    await moveCursor(page, rect.x + 8, rect.y + 8, 0);
    await page.mouse.wheel(0, deltaY);
    await sleep(300);
    await moveCursorSafe(page, 1540, 820, 120);
    await clearHighlights(page);
  }
  async function performCue(page, timing, index, action, lead = 0.9, allowSelection = false) {
    const cue = timing.cues[index];
    const target = Math.max(0, cue.start - timing.start - lead);
    await waitRelative(page, target);
    await page.evaluate((allowed) => (window.tutorialSelectionAction = allowed), allowSelection);
    const result = (await action()) || { ok: true, details: cue.shot };
    await page.evaluate(() => (window.tutorialSelectionAction = false));
    await clearHighlights(page);
    if (!result.ok) throw Error(`Scene ${timing.id}, ${cue.shot}: ${result.details}`);
    const readyRelative =
      result.readyRelative === undefined ? recordRelative(page) : result.readyRelative;
    cue.visual = {
      ok: true,
      details: result.details,
      ready: timing.start + readyRelative,
      readyWall: timing.start + readyRelative,
      readyWallRelative: readyRelative,
    };
    console.log(`scene ${timing.id} cue ${index + 1}: ${cue.shot} — ${result.details}`);
  }
  async function titleCard(page, title, subtitle, visibleMs = 2200) {
    await page.evaluate(
      ({ title, subtitle }) => {
        const card = document.createElement('div');
        card.className = 'tutorial-card';
        card.innerHTML = `<div>${title}</div><small>${subtitle}</small>`;
        document.body.appendChild(card);
        setTimeout(() => {
          card.style.opacity = '0';
          setTimeout(() => card.remove(), 700);
        }, 1800);
      },
      { title, subtitle }
    );
    await sleep(visibleMs);
  }
  async function prepare(page, kind) {
    if (!kind) return page;
    if (kind === 'measure') await page.evaluate(() => setTool('measure'));
    else if (kind === 'tiling')
      await page.evaluate(() => {
        setTool('tiling');
        setTilingMode('triangleTiling');
      });
    else if (kind === 'isometries')
      await page.evaluate(() => {
        selected = new Set([state.objects.find((o) => o.type === 'polygon')?.id].filter(Boolean));
        showTab('isometries');
        setTool('applyIsometry');
        renderIsometryApplyChoices();
      });
    else if (kind === 'gtri') await page.evaluate(() => setTool('generalizedTriangle'));
    else if (kind === 'group')
      await page.evaluate(() => {
        selected = new Set(
          [state.objects.find((o) => o.type === 'fundamental')?.id].filter(Boolean)
        );
        setTool('fundamental');
        $('domainAdvanced').open = true;
        showTab('group');
        renderGroupPanel();
      });
    else if (kind === 'export') {
      await clickSelector(page, '#menuBtn-export');
      await clickSelector(page, '#tikzBtn');
    } else if (kind === 'help') await clickSelector(page, '#menuBtn-help');
    else if (kind === 'hypertrig') {
      await clickSelector(page, '#menuBtn-help');
      return page;
    }
    await sleep(150);
    return page;
  }
  async function checkSelectors(page, selectors) {
    for (const selector of selectors) {
      if (['#tessP', '#tessQ'].includes(selector))
        await page.evaluate(() => setTilingMode('tessellation'));
      if (selector === '#triDraw') await page.evaluate(() => setTilingMode('triangleTiling'));
      if (selector === '#tikzBtn') continue; // prepare() has just proved this menu item clickable.
      const locator = page.locator(selector).first();
      if (!(await locator.count())) throw Error(`Missing tutorial selector ${selector}`);
      if (!(await locator.isVisible())) throw Error(`Invisible tutorial selector ${selector}`);
    }
  }
  async function dryRunAll(browser) {
    const started = Date.now();
    for (const scene of spec.scenes) {
      const { context, page } = await newAppPage(browser, false);
      try {
        let currentFile = null;
        for (const check of scene.checks) {
          if (check.file && check.file !== currentFile) {
            await loadScene(page, check.file);
            currentFile = check.file;
          }
          if (check.prepare === 'hypertrig') {
            await prepare(page, 'hypertrig');
            const other = await context.newPage();
            await other.goto('file://' + path.join(root, 'hypertrig.html'));
            await other.waitForSelector('#patterns button');
            await checkSelectors(
              other,
              check.selectors.filter((s) => !['#menuBtn-help', '#hypertrigBtn'].includes(s))
            );
            await checkSelectors(page, ['#menuBtn-help', '#hypertrigBtn']);
            await other.close();
          } else {
            await prepare(page, check.prepare);
            await checkSelectors(page, check.selectors);
          }
        }
        console.log(`dry-run scene ${scene.id}: ${scene.slug}`);
      } finally {
        await context.close();
      }
    }
    const elapsed = Date.now() - started;
    if (elapsed >= 60000) throw Error(`Tutorial dry run took ${elapsed} ms, over the 60 s budget`);
    console.log(`All ${spec.scenes.length} tutorial scenes and selectors passed in ${elapsed} ms`);
  }

  return { newAppPage, dryRunAll };
}
