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
    return { context, page };
  }
  async function installOverlay(page, caption) {
    await page.addStyleTag({
      content: `
      #tutorial-cursor{position:fixed;z-index:1000000;width:22px;height:22px;border:2px solid #fff;border-radius:50%;background:#1769aa;box-shadow:0 0 0 2px #1769aa,0 2px 7px #0008;pointer-events:none;transform:translate(-50%,-50%)}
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
    `,
    });
    await page.evaluate((caption) => {
      const cursor = document.createElement('div');
      cursor.id = 'tutorial-cursor';
      cursor.style.left = innerWidth / 2 + 'px';
      cursor.style.top = innerHeight / 2 + 'px';
      document.body.appendChild(cursor);
      const captions = document.createElement('div');
      captions.id = 'tutorial-caption';
      captions.textContent = caption;
      captions.hidden = !caption;
      document.body.appendChild(captions);
      window.tutorialCursor = { x: innerWidth / 2, y: innerHeight / 2 };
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
        },
        { px, py }
      );
      await sleep(20);
    }
  }
  async function clickAt(page, x, y) {
    await moveCursor(page, x, y);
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
    await moveCursor(page, 1540, 820, 180);
  }
  async function clickSelector(page, selector) {
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: 'visible', timeout: 10000 });
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw Error(`Cannot click ${selector}: no bounding box`);
    await clickAt(page, box.x + box.width / 2, box.y + box.height / 2);
  }
  async function typeSelector(page, selector, text) {
    await clickSelector(page, selector);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(text, { delay: 125 });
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
  function recordRelative(page) {
    return (Date.now() - page.tutorialRecordStarted) / 1000;
  }
  async function waitRelative(page, target) {
    let parked = false;
    while (recordRelative(page) < target) {
      const remaining = target - recordRelative(page);
      const duration = Math.max(80, Math.min(650, remaining * 1000));
      parked = !parked;
      await moveCursor(page, parked ? 1530 : 1550, parked ? 810 : 830, duration);
    }
  }
  async function performCue(page, timing, index, action, lead = 0.9) {
    const cue = timing.cues[index];
    const target = Math.max(0, cue.start - timing.start - lead);
    await waitRelative(page, target);
    const result = (await action()) || { ok: true, details: cue.shot };
    if (!result.ok) throw Error(`Scene ${timing.id}, ${cue.shot}: ${result.details}`);
    cue.visual = {
      ok: true,
      details: result.details,
      ready:
        result.readyRelative === undefined
          ? timing.start + recordRelative(page)
          : timing.start + result.readyRelative,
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
