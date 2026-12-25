import { C, H, assert, close, launchPage, path, root, test, waitAutosave, waitForInteraction } from '../lib/harness.mjs';
import { pointAt, clickModel, selectObjects } from './45-96-polygon-vertex-angle.test.mjs';
import { scene } from './45-header-menus-are-hit.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('Pilot 1 autosave serializes across a continuous nudge burst without splitting undo', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1100, height: 800 });
      const A = await pointAt(page, [0.05, 0.05]);
      await selectObjects(page, [A]);
      await page.evaluate(() => {
        autoFit = false;
      });
      const initial = await page.evaluate(
          (id) => ({
            history: history.length,
            snapshot: HyperFig.snapshot(),
            object: JSON.stringify(objectById(id)),
            autosave: appSettings.autosave,
          }),
          A
        ),
        origin = await clickModel(page, A, { hover: 'read' });
      assert(initial.autosave, 'the regression runs with autosave enabled');
      // Keep repeats on the browser's event loop so unrelated concurrent browsers cannot inject a false quiet pause.
      await page.evaluate(() => scheduleAutosave());
      const burst = await page.evaluate(
        async ({ id, original }) => {
          const scenes = [];
          let tick = null,
            reads = Promise.resolve();
          const poll = setInterval(() => {
            reads = reads.then(async () => {
              const record = await readAutosave();
              if (!tick && record) {
                const object = JSON.parse(record.scene).objects.find((o) => o.id === id);
                if (object && JSON.stringify(object) !== original)
                  tick = { record, history: history.length, pending: !!nudgeBurst };
              }
            });
          }, 50);
          for (let i = 0; i < 16; i++) {
            for (const type of ['keydown', 'keyup'])
              window.dispatchEvent(
                new KeyboardEvent(type, {
                  key: 'ArrowRight',
                  repeat: i > 0,
                  bubbles: true,
                  cancelable: true,
                })
              );
            scenes.push({ text: saveText(), history: history.length, pending: !!nudgeBurst });
            await new Promise((r) => setTimeout(r, 100));
          }
          await new Promise((resolve) => {
            const check = () => (nudgeBurst ? requestAnimationFrame(check) : resolve());
            requestAnimationFrame(check);
          });
          clearInterval(poll);
          await reads;
          return {
            scenes,
            tick,
            history: history.length,
            pending: !!nudgeBurst,
            text: saveText(),
            snapshot: HyperFig.snapshot(),
          };
        },
        { id: A, original: initial.object }
      );
      assert(
        burst.scenes.every((x) => x.history === initial.history && x.pending),
        'passive serialization never commits or finishes the continuous burst'
      );
      assert(
        burst.tick &&
          burst.scenes.some((x) => x.text === burst.tick.record.scene) &&
          burst.tick.record.scene !== burst.scenes.at(-1).text,
        'the ordinary autosave tick stores an intermediate movement snapshot, followed by more of the same burst'
      );
      assert(
        burst.history === initial.history + 1 && !burst.pending,
        'the whole autosave-spanning burst produces exactly one history entry'
      );
      const finalText = burst.text,
        finalScene = burst.snapshot,
        final = await clickModel(page, A, { hover: 'read' });
      close(final.x - origin.x, 16, 1e-8, 'continuous burst final x');
      close(final.y - origin.y, 0, 1e-8, 'continuous burst final y');
      assert(
        await page.evaluate((text) => saveText() === text, finalText),
        'commit preserves the exact position captured by passive serialization'
      );
      await waitAutosave(page, (r) => r && r.scene === finalText);
      await page.keyboard.press('Control+z');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, initial.snapshot),
        'Ctrl+Z restores the exact position before the whole burst'
      );
      await page.keyboard.press('Control+y');
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, finalScene),
        'Ctrl+Y restores the exact final position after the whole burst'
      );
      await selectObjects(page, [A]);
      const separated = await page.evaluate(() => history.length);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(700);
      assert(
        await page.evaluate((n) => history.length === n + 2, separated),
        'a 700 ms quiet pause separates two more bursts into two history entries'
      );
      const recoveryText = await page.evaluate(() => saveText());
      await waitAutosave(page, (r) => r && r.scene === recoveryText);
      await page.reload();
      await page.waitForSelector('#autosaveBanner', { state: 'visible' });
      await page.click('#restoreAutosave');
      const recovered = await page.evaluate(() => saveText()),
        expectedRecovery = JSON.parse(recoveryText),
        actualRecovery = JSON.parse(recovered),
        recoveryKeys = [
          ...new Set([...Object.keys(expectedRecovery), ...Object.keys(actualRecovery)]),
        ];
      assert(
        recoveryKeys.every(
          (k) => JSON.stringify(expectedRecovery[k]) === JSON.stringify(actualRecovery[k])
        ),
        'autosave recovery restores every saved field and the latest committed movement without a mixed position'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export const ROUND97_PLAIN = {
    III: [0.7, 0.8, 0.9],
    IIA: [1.2, 1, 0],
    IAA: [1.2, 0, 0],
    AAA: [0, 0, 0],
    IIU: [1.2, 1.2, 0.6],
    IAU: [1.3, 0, 0.7],
    AAU: [0, 0, 0.8],
    IUU: [1.3, 0.7, 0.8],
    AUU: [0, 0.9, 0.9],
    UUU: [0.9, 0.9, 0.9],
  };

export const ROUND97_CROSSED = {
    IIU: [0.9484137640859333, 0.5280696046195387, 1.377275444257306],
    IAU: [0.484069476317821, 0, 2.695460885514089],
    AAU: [0, 0, 0.5599247615495088],
    IUU: [0.6511708454863337, 1.022079454082609, 2.0761875290717726],
    AUU: [0, 2.8894272916609123, 0.9785840445634558],
    UUU: [0.5875858180225745, 0.9382602798366518, 0.2743118923153679],
  };

test('Round 97 every canonical pattern is reachable by HyperFig toggles, with unchanged solutions and a compact live diagram', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      for (const crossed of [false, true])
        for (const [name, input] of Object.entries(ROUND97_PLAIN)) {
          if (crossed && !name.includes('U')) continue;
          const vertices = crossed ? ROUND97_CROSSED[name] : input;
          await page.goto('file://' + path.join(root, 'hyperfig.html'));
          await page.waitForTimeout(500);
          await page.evaluate(() => setToolOptionsOpen(true));
          await page.click('[data-tool="generalizedTriangle"]');
          for (let k = 0; k < 3; k++) {
            await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="I"]`).click();
            if (name[k] === 'U')
              await page.locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="U"]`).click();
          }
          assert(
            (await page.locator('#gtCrossedRow').isHidden()) === !name.includes('U'),
            `Crossed visibility for ${crossed ? 'crossed' : 'plain'} ${name}`
          );
          if (crossed) await page.locator('#gtCrossed').check();
          for (let k = 0; k < 3; k++) await page.locator('#gtQ' + k).fill(String(vertices[k]));
          await page.locator('#gtSolve').click();
          await waitForInteraction(page);
          const out = await page.evaluate(() => {
            const t = gtriToolState(),
              s = t.result.solutions[0],
              strip = document.getElementById('toolStrip');
            return {
              internal: t.internal,
              crossed: t.crossed,
              diagram: document.getElementById('gtDiagram').dataset.pattern,
              solution: s,
              status: t.result.ok ? null : t.result.error,
              overflow:
                strip.scrollWidth > strip.clientWidth || strip.scrollHeight > strip.clientHeight,
              height: strip.getBoundingClientRect().height,
              top: document.getElementById('toolInstruction').getBoundingClientRect().bottom,
              footer: document.getElementById('status').getBoundingClientRect().bottom,
            };
          });
          const expected = await page.evaluate(
            ([name, crossed, vertices]) =>
              GTRI.solve(
                {
                  name,
                  types: [...name],
                  ideal: [...name].filter((t) => t === 'A').length,
                  dof: 3 - [...name].filter((t) => t === 'A').length,
                  crossable: name.includes('U'),
                },
                crossed,
                vertices
              ).solutions[0],
            [name, crossed, vertices]
          );
          assert(
            out.internal === name && out.crossed === crossed,
            `${crossed ? '×' : ''}${name}: derived state ${JSON.stringify(out)}`
          );
          assert(
            out.diagram === (crossed ? '×' : '') + name,
            `${crossed ? '×' : ''}${name}: live diagram ${out.diagram}`
          );
          assert(
            out.solution &&
              out.solution.quantities.every(
                (v, i) =>
                  v === (expected?.quantities || [])[i] ||
                  (Number.isFinite(v) && Math.abs(v - (expected?.quantities || [])[i]) < 1e-8)
              ),
            `${crossed ? '×' : ''}${name}: solver changed ${JSON.stringify({ actual: out.solution?.quantities, expected: expected?.quantities, status: out.status })}`
          );
          assert(
            !out.overflow && out.height < 270 && out.top <= 768 && out.footer === 768,
            `${crossed ? '×' : ''}${name}: strip grows without scrolling at 1024x768: ${JSON.stringify(out)}`
          );
        }
      // A noncanonical permutation has the same vertex-specific meaning, not an unknown-pattern error.
      await page.goto('file://' + path.join(root, 'hyperfig.html'));
      await page.waitForTimeout(500);
      await page.evaluate(() => setToolOptionsOpen(true));
      await page.click('[data-tool="generalizedTriangle"]');
      for (let k = 0; k < 3; k++)
        await page
          .locator(`[data-gt-mode-vertex="${k}"][data-gt-mode="${k === 1 ? 'I' : 'U'}"]`)
          .click();
      assert(
        (await page.locator('#gtDiagram').getAttribute('data-pattern')) === 'UIU',
        'UIU is supported by the shared live diagram'
      );
      assert(
        await page.locator('#gtCrossedRow').isVisible(),
        'Crossed is genuinely visible with a Distance vertex'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Round 97 old pattern share links restore HyperFig controls and inspector edits preserve the solver', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      for (const [name, crossed] of [
        ['III', false],
        ['IIU', true],
      ]) {
        const values = crossed ? ROUND97_CROSSED.IIU : ROUND97_PLAIN.III,
          base = crossed ? '×IIU' : 'III',
          ideal = crossed ? [] : [2],
          data = { variant: base, pattern: 'III', crossed, ideal, given: values };
        await page.goto(
          'file://' +
            path.join(root, 'hyperfig.html') +
            '#gtri=' +
            encodeURIComponent(JSON.stringify(data))
        );
        await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
        await page.evaluate(() => setToolOptionsOpen(true));
        await page.click('[data-tool="generalizedTriangle"]');
        const out = await page.evaluate(() => {
          const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1),
            data = gtriRead(c.variant, 'gtQ');
          return {
            internal: c.internal,
            read: data.internal,
            crossed: data.crossed,
            diagram: document.getElementById('gtDiagram').dataset.pattern,
            quantities: c.solution.quantities,
            modes: [...document.querySelectorAll('#gtFields [data-gt-mode].active')].map(
              (b) => b.dataset.gtMode
            ),
          };
        });
        const expected = crossed ? 'IIU' : 'IIA';
        assert(
          out.internal === expected && out.read === expected && out.crossed === crossed,
          `${base}: old share link restores mode state: ${JSON.stringify(out)}`
        );
        assert(
          out.modes.join('') === (crossed ? 'IIU' : 'III'),
          `${base}: three toggles follow the original vertices: ${JSON.stringify(out)}`
        );
      }
      // Stored inspector data remains editable: the new checkbox/nonnegative input need not expose signed-distance notation.
      await page.goto(
        'file://' +
          path.join(root, 'hyperfig.html') +
          '#gtri=' +
          encodeURIComponent(
            JSON.stringify({
              variant: 'IIU',
              pattern: 'IIU',
              crossed: false,
              ideal: [],
              given: ROUND97_PLAIN.IIU,
            })
          )
      );
      await page.waitForFunction(() => HyperFig.state.objects.some((o) => o.type === 'gtri'));
      await page.evaluate(() => {
        HyperFig.selected = new Set([
          HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1).id,
        ]);
        HyperFig.commit();
      });
      await page.locator('[data-gt-edit-vertex="0"][data-gt-edit-mode="U"]').click();
      assert(
        await page.locator('#gtEditCrossed').isVisible(),
        'inspector Crossed follows the selected Distance mode'
      );
      await page.evaluate(() => {
        for (const [k, text] of [
          ['.5559299172183692'],
          ['.5237554579300446'],
          ['.6930227666369007'],
        ].entries()) {
          const f = document.getElementById('gtEdit' + k);
          f.value = text[0];
          f.dispatchEvent(new Event('input', { bubbles: true }));
        }
        document.getElementById('gtApply').click();
      });
      const edited = await page.evaluate(() => {
        const c = HyperFig.state.objects.filter((o) => o.type === 'gtri').at(-1);
        return { internal: c.internal, quantities: c.solution.quantities };
      });
      assert(
        edited.internal === 'UIU' &&
          Math.abs(edited.quantities[0] - 0.5559299172183692) < 1e-12 &&
          Math.abs(edited.quantities[1] - 0.5237554579300446) < 1e-12 &&
          Math.abs(edited.quantities[2] - 0.6930227666369007) < 1e-12,
        'inspector derives a new U vertex without changing the other data: ' +
          JSON.stringify(edited)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

export async function screenPointWithOption(page, x, y) {
    return page.evaluate(
      ({ x, y }) => {
        const q = toScreen(H.C(x, y)),
          r = document.getElementById('canvas').getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      },
      { x, y }
    );
  }

export async function clickWithOption(page, x, y) {
    const q = await screenPointWithOption(page, x, y);
    await page.mouse.click(q.x, q.y);
    await waitForInteraction(page);
  }

export async function moveWithOption(page, x, y) {
    const q = await screenPointWithOption(page, x, y);
    await page.mouse.move(q.x, q.y);
    await waitForInteraction(page);
  }

export async function resetWithOption(page) {
    await page.evaluate(() => {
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
      lastPointer = null;
      renderCache.clear();
      fitView();
      fr.render();
    });
    await page.click('[data-tool="polygon"]');
    await page.evaluate(() => setToolOptionsOpen(true));
    await page.click('#polygonRegularMode');
    await waitForInteraction(page);
  }

test('Pilot 2 tool ordering, accessible name, compact options and invalid input keep ghosts and scenes empty', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1024, height: 768 });
      await resetWithOption(page);
      const initial = await page.evaluate(() => ({
        order: [...document.querySelectorAll('[aria-label="Shapes"] [data-tool]')].map(
          (b) => b.dataset.tool
        ),
        label: document.querySelector('[data-tool="polygon"]').getAttribute('aria-label'),
        mode: document.getElementById('regularPolygonMode').value,
        sides: document.getElementById('regularPolygonSides').value,
        angleHidden: document.getElementById('regularPolygonAngleFields').hidden,
        ghosts: document.querySelectorAll('[data-placement-ghost="regularPolygon"]').length,
        objects: HyperFig.state.objects.length,
        placeHidden: document.getElementById('regularPolygonPlaceCentre').hidden,
        objectsJSON: JSON.stringify(HyperFig.state.objects),
        history: history.length,
      }));
      assert(
        !initial.order.includes('regularPolygon') &&
          initial.order.filter((x) => x === 'polygon').length === 1,
        'one combined Polygon button with no regularPolygon toolbar slot'
      );
      assert(
        initial.label === 'Polygon (vertices or regular) (Y)' &&
          initial.mode === 'vertex' &&
          initial.sides === '5' &&
          initial.angleHidden &&
          !initial.placeHidden,
        'accessible text and default options work before the reserved icon arrives'
      );
      assert(
        initial.ghosts === 1 && initial.objects === 0,
        'the valid at-centre ghost is not a scene object'
      );
      for (const bad of ['2', '5.5', '']) {
        await page.fill('#regularPolygonSides', bad);
        await clickWithOption(page, 0.2, 0.1);
        const out = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          ghosts: document.querySelectorAll(
            '[data-placement-ghost="regularPolygon"],[data-regular-ghost="pointer"]'
          ).length,
          error: document.getElementById('toolInstruction').dataset.error,
          text: document.getElementById('toolInstruction').textContent,
          objectsJSON: JSON.stringify(HyperFig.state.objects),
          history: history.length,
        }));
        assert(
          out.objects === 0 &&
            out.ghosts === 0 &&
            out.error === 'true' &&
            /Sides/.test(out.text) &&
            out.objectsJSON === initial.objectsJSON &&
            out.history === initial.history,
          'invalid Sides ' +
            JSON.stringify(bad) +
            ' creates neither objects nor NaN ghosts: ' +
            JSON.stringify(out)
        );
      }
      await page.fill('#regularPolygonSides', '5');
      await page.selectOption('#regularPolygonMode', 'angle');
      assert(
        await page.isVisible('#regularPolygonAngleFields'),
        'angle mode reveals the angle field'
      );
      for (const bad of ['-0.1', '3*pi/5', '1.9']) {
        await page.fill('#regularPolygonAngle', bad);
        await clickWithOption(page, 0.2, 0.1);
        const out = await page.evaluate(() => ({
          objects: HyperFig.state.objects.length,
          ghosts: document.querySelectorAll(
            '[data-placement-ghost="regularPolygon"],[data-regular-ghost="pointer"]'
          ).length,
          text: document.getElementById('toolInstruction').textContent,
          objectsJSON: JSON.stringify(HyperFig.state.objects),
          history: history.length,
        }));
        assert(
          out.objects === 0 &&
            out.ghosts === 0 &&
            /Interior angle/.test(out.text) &&
            out.objectsJSON === initial.objectsJSON &&
            out.history === initial.history,
          'invalid angle ' + bad + ' is rejected atomically: ' + JSON.stringify(out)
        );
      }
      await page.fill('#regularPolygonAngle', '0');
      await waitForInteraction(page);
      const valid = await page.evaluate(() => ({
        ghost: document.querySelectorAll('[data-placement-ghost="regularPolygon"]').length,
        objects: HyperFig.state.objects.length,
        svg: HyperFig.exportSVG(),
        strip: {
          client: document.getElementById('toolStrip').clientHeight,
          scroll: document.getElementById('toolStrip').scrollHeight,
          clientW: document.getElementById('toolStrip').clientWidth,
          scrollW: document.getElementById('toolStrip').scrollWidth,
        },
      }));
      assert(
        valid.ghost === 1 && valid.objects === 0,
        'angle zero restores a valid ideal at-centre ghost'
      );
      assert(
        !valid.svg.includes('data-placement-ghost') && !valid.svg.includes('data-regular-ghost'),
        'SVG omits both regular-polygon ghosts'
      );
      assert(
        valid.strip.client === valid.strip.scroll && valid.strip.clientW === valid.strip.scrollW,
        'the options strip grows without scrolling'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Pilot 2 centre-first real clicks create ordinary linked polygons with exact first vertex and one-step history', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await resetWithOption(page);
      await clickWithOption(page, 0, 0);
      await moveWithOption(page, 0.35, 0);
      assert(
        (await page.locator('[data-regular-ghost="pointer"]').count()) === 1,
        'a live geodesic ghost follows the prospective first vertex'
      );
      await clickWithOption(page, 0.35, 0);
      const made = await page.evaluate(() => {
        const fr = HyperFig,
          poly = fr.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          snapshot: fr.snapshot(),
          id: poly.id,
          objects: fr.state.objects.map((o) => o.type),
          parents: poly.parents.slice(),
          parentTypes: poly.parents.map((id) => objectById(id).type),
          first: points[0],
          points: points.map((z) => ({ x: z.x, y: z.y })),
          history: history.length,
          selected: [...fr.selected],
        };
      });
      assert(
        made.objects.filter((t) => t === 'point').length === 6 &&
          made.objects.filter((t) => t === 'polygon').length === 1 &&
          made.parents.length === 5 &&
          made.parentTypes.every((t) => t === 'point'),
        'centre + five ordinary vertex points + ordinary polygon only'
      );
      assert(
        made.history === 1 && made.selected.length === 1 && made.selected[0] === made.id,
        'the transaction selects the polygon and adds exactly one undo entry'
      );
      close(made.first.x, 0.35, 2e-6, 'pointer-model first x');
      close(made.first.y, 0, 2e-6, 'pointer-model first y');
      const parents = made.parents.slice();
      await waitAutosave(
        page,
        (r) =>
          r && JSON.parse(r.scene).objects.some((o) => o.id === made.id && o.type === 'polygon')
      );
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'one undo removes centre, all vertices and polygon together'
      );
      await page.evaluate(() => HyperFig.redo());
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, made.snapshot),
        'redo restores the exact transaction'
      );
      const edited = await page.evaluate(
        ({ id, firstId }) => {
          const poly = objectById(id),
            before = HyperFig.snapshot(),
            oldSecond = resolve(poly.parents[1]).point,
            saved = saveText();
          loadScene(saved);
          const loaded = objectById(id);
          if (!loaded || loaded.type !== 'polygon' || loaded.parents.length !== 5)
            throw Error('save/load did not retain the ordinary linked polygon');
          const editBefore = HyperFig.snapshot(),
            point = objectById(firstId);
          point.x = H.Num(0.38);
          point.y = H.Num(0.02);
          HyperFig.commit(editBefore);
          const points = resolve(id).points;
          return { first: points[0], second: points[1], oldSecond, before, saved };
        },
        { id: made.id, firstId: parents[0] }
      );
      close(edited.first.x, 0.38, 1e-14, 'vertex edit propagates');
      close(
        edited.second.x,
        edited.oldSecond.x,
        1e-14,
        'no hidden re-regularization of another vertex'
      );
      const copied = await page.evaluate((id) => {
        HyperFig.selected = new Set([id]);
        writeClipboard([id]);
        const result = pasteStoredClipboard(),
          polys = HyperFig.state.objects.filter((o) => o.type === 'polygon');
        window.confirm = () => false;
        return {
          ok: result !== false,
          count: polys.length,
          parents: polys.at(-1).parents.slice(),
          svg: HyperFig.exportSVG(),
          tikz: HyperFig.exportTikZ(),
          id,
        };
      }, made.id);
      assert(
        copied.ok && copied.count === 2 && copied.parents.length === 5,
        'copy/paste copies the ordinary polygon and its five vertex links'
      );
      assert(
        copied.svg.includes('data-id="' + made.id + '"') &&
          (copied.tikz.includes('\\hypPolygon') || copied.tikz.includes('\\hypSegment')),
        'ordinary SVG and TikZ contain polygon geometry, with no special regular controller'
      );
      // Existing centre and first-vertex objects are reused exactly in an off-centre construction.
      const existing = await page.evaluate(() => {
        HyperFig.state.objects = [];
        HyperFig.state.nextId = 1;
        history = [];
        future = [];
        steps = [];
        regularPolygonSession = null;
        renderCache.clear();
        const c = HyperFig.constructPoint(H.C(0.1, -0.05), false, false),
          v = HyperFig.constructPoint(H.C(0.42, 0.03), false, false);
        setTool('regularPolygon');
        return { c: c.id, v: v.id };
      });
      await clickWithOption(page, 0.1, -0.05);
      await clickWithOption(page, 0.42, 0.03);
      const off = await page.evaluate(({ c, v }) => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          c,
          v,
          id: poly.id,
          parents: poly.parents.slice(),
          first: points[0],
          history: history.length,
        };
      }, existing);
      assert(
        off.parents[0] === off.v &&
          off.parents.length === 5 &&
          !off.parents.includes(off.c) &&
          off.history === 1,
        'off-centre clicks reuse the chosen first point and do not make the centre a polygon parent'
      );
      close(off.first.x, 0.42, 1e-14, 'off-centre exact first x');
      close(off.first.y, 0.03, 1e-14, 'off-centre exact first y');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(
          ({ c, v }) => HyperFig.state.objects.length === 2 && !!objectById(c) && !!objectById(v),
          off
        ),
        'off-centre one-step undo retains only the two pre-existing inputs'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Pilot 2 angle mode uses direction only, accepts degrees, constructs ideals and cancels without partial objects', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await resetWithOption(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await clickWithOption(page, 0.13, -0.09);
      await moveWithOption(page, 0.42, -0.03);
      assert(
        (await page.locator('[data-regular-ghost="pointer"]').count()) === 1,
        'angle mode has a live direction ghost'
      );
      await clickWithOption(page, 0.42, -0.03);
      const direction = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points,
          centre = resolve(HyperFig.state.objects[0].id).point,
          local = H.mobiusMinus(points[0], centre),
          guide = H.mobiusMinus(H.C(0.42, -0.03), centre);
        return {
          types: HyperFig.state.objects.map((o) => o.type),
          parents: poly.parents.length,
          history: history.length,
          angles: H.polygonAngles(points),
          cross: H.cross(local, guide),
          dot: H.dot(local, guide),
        };
      });
      assert(
        direction.types.filter((t) => t === 'point').length === 6 &&
          direction.types.filter((t) => t === 'polygon').length === 1 &&
          direction.parents === 5 &&
          direction.history === 1,
        'direction-only click leaves centre + five vertices and no helper'
      );
      assert(
        direction.angles.every((a) => Math.abs(a - Math.PI / 2) < 1e-9) && direction.dot > 0,
        'right-angled pentagon follows the chosen ray'
      );
      close(direction.cross, 0, 2e-7, 'first vertex lies on the direction ray');
      await resetWithOption(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonSides', '8');
      await page.fill('#regularPolygonAngle', '45deg');
      await clickWithOption(page, 0, 0);
      await clickWithOption(page, 0.4, 0.1);
      const degrees = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        return {
          parents: poly.parents.length,
          points: HyperFig.state.objects.filter((o) => o.type === 'point').length,
          angles: H.polygonAngles(resolve(poly.id).points),
        };
      });
      assert(
        degrees.parents === 8 &&
          degrees.points === 9 &&
          degrees.angles.every((a) => Math.abs(a - Math.PI / 4) < 1e-9),
        '45deg constructs the requested regular octagon'
      );
      for (const centre of [
        [0, 0],
        [0.13, -0.09],
      ]) {
        await resetWithOption(page);
        await page.selectOption('#regularPolygonMode', 'angle');
        await page.fill('#regularPolygonSides', '6');
        await page.fill('#regularPolygonAngle', '0');
        await clickWithOption(page, ...centre);
        await clickWithOption(page, 0.42, -0.03);
        const ideal = await page.evaluate(() => {
          const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
          return {
            count: HyperFig.state.objects.filter((o) => o.type === 'point').length,
            norms: resolve(poly.id).points.map((z) => H.abs(z)),
            flags: poly.parents.map((id) => objectById(id).ideal),
            angles: H.polygonAngles(resolve(poly.id).points),
          };
        });
        assert(
          ideal.count === 7 &&
            ideal.flags.every(Boolean) &&
            ideal.norms.every((r) => Math.abs(r - 1) < 2e-12) &&
            ideal.angles.every((a) => a === 0),
          'angle zero gives six distinct ideal vertices at and off centre'
        );
      }
      await resetWithOption(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await clickWithOption(page, 0, 0);
      await page.keyboard.down('Alt');
      await clickWithOption(page, 0, 0);
      await page.keyboard.up('Alt');
      const rejected = await page.evaluate(() => ({
        objects: HyperFig.state.objects.length,
        history: history.length,
        steps: steps.length,
        session: !!regularPolygonSession,
        text: document.getElementById('toolInstruction').textContent,
      }));
      assert(
        rejected.objects === 0 &&
          rejected.history === 0 &&
          rejected.steps === 0 &&
          !rejected.session &&
          /direction must differ/.test(rejected.text),
        'coincident direction rolls back the whole attempted construction'
      );
      await clickWithOption(page, 0, 0);
      await page.focus('#regularPolygonAngle');
      await page.keyboard.press('Escape');
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.length === 0 &&
            steps.length === 0 &&
            !regularPolygonSession &&
            history.length === 0
        ),
        'Escape rolls back the uncommitted centre and leaves no history or objects'
      );
      await clickWithOption(page, 0, 0);
      await page.click('[data-tool="point"]');
      await waitForInteraction(page);
      assert(
        await page.evaluate(
          () =>
            HyperFig.state.objects.length === 0 &&
            !regularPolygonSession &&
            document.querySelectorAll(
              '[data-regular-ghost="pointer"],[data-placement-ghost="regularPolygon"]'
            ).length === 0
        ),
        'tool switching clears the pending centre and every regular-polygon ghost'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('Pilot 2 Place at centre uses radius one or the current angle, is atomic and remains ghost-free in exports', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.setViewportSize({ width: 1200, height: 850 });
      await resetWithOption(page);
      const before = await page.evaluate(() => JSON.stringify(HyperFig.state.objects));
      await page.fill('#regularPolygonSides', '7');
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonAngle', 'pi/3');
      assert(
        await page.evaluate(
          (before) => JSON.stringify(HyperFig.state.objects) === before && history.length === 0,
          before
        ),
        'changing n, mode and angle never mutates the scene'
      );
      await page.selectOption('#regularPolygonMode', 'vertex');
      await page.fill('#regularPolygonSides', '5');
      await page.click('#regularPolygonPlaceCentre');
      const centred = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon'),
          points = resolve(poly.id).points;
        return {
          id: poly.id,
          snapshot: HyperFig.snapshot(),
          radii: points.map((z) => H.dist(H.C(), z)),
          first: points[0],
          count: HyperFig.state.objects.length,
          history: history.length,
          selected: [...HyperFig.selected],
        };
      });
      assert(
        centred.count === 7 && centred.history === 1 && centred.selected[0] === centred.id,
        'Place at centre creates and selects one ordinary transaction'
      );
      assert(
        centred.radii.every((r) => Math.abs(r - 1) < 1e-9),
        'first-vertex placement uses hyperbolic circumradius 1'
      );
      close(centred.first.x, Math.tanh(0.5), 1e-12, 'direction angle zero');
      close(centred.first.y, 0, 1e-12, 'direction lies on positive real ray');
      await page.evaluate(() => HyperFig.undo());
      assert(
        await page.evaluate(() => HyperFig.state.objects.length === 0),
        'Place at centre has one-step undo'
      );
      await page.evaluate(() => HyperFig.redo());
      assert(
        await page.evaluate((before) => HyperFig.snapshot() === before, centred.snapshot),
        'Place at centre redo restores the exact objects'
      );
      await resetWithOption(page);
      await page.selectOption('#regularPolygonMode', 'angle');
      await page.fill('#regularPolygonAngle', '0');
      await page.click('#regularPolygonPlaceCentre');
      const ideal = await page.evaluate(() => {
        const poly = HyperFig.state.objects.find((o) => o.type === 'polygon');
        window.confirm = () => false;
        return {
          norms: resolve(poly.id).points.map((z) => H.abs(z)),
          count: HyperFig.state.objects.length,
          history: history.length,
          svg: HyperFig.exportSVG(),
          tex: HyperFig.exportTikZ(),
        };
      });
      assert(
        ideal.count === 7 &&
          ideal.history === 1 &&
          ideal.norms.every((r) => Math.abs(r - 1) < 2e-12),
        'angle-zero Place at centre creates an ideal polygon without a direction helper'
      );
      assert(
        !ideal.svg.includes('data-placement-ghost') &&
          !ideal.svg.includes('data-regular-ghost') &&
          (ideal.tex.includes('\\hypPolygon') || ideal.tex.includes('\\hypSegment')),
        'ghosts stay out of SVG while the ordinary polygon reaches SVG and TikZ'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
