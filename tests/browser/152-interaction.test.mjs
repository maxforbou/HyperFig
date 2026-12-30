import { spawnSync } from 'node:child_process';
import { H, answerDialog, assert, clickModel, close, fs, launchPage, path, root, test, testDirectory, testFile, waitForInteraction } from '../lib/harness.mjs';

function compileLatex(name, source) {
  const file = testFile(name + '.tex');
  fs.writeFileSync(file, source);
  const result = spawnSync('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', file], {
    cwd: testDirectory(name + '-build'),
    encoding: 'utf8',
  });
  assert(result.status === 0, (result.stdout || result.stderr || '').split('\n').slice(-25).join('\n'));
}

test('152.2 circle and horocycle arc lengths use the drawn sweep', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await page.evaluate(() => {
      const centre = newObject('point', { staticPoint: H.C(0.6, 0) }),
        circle = newObject('circle', { parents: [centre.id], radius: H.Num(1) }),
        at = (angle) =>
          newObject('point', {
            staticPoint: H.add(resolve(circle.id).circle.center, H.C(resolve(circle.id).circle.radius * Math.cos(angle), resolve(circle.id).circle.radius * Math.sin(angle))),
          }),
        arc = newObject('arc', { parents: [circle.id, at(0).id, at(Math.PI).id] }),
        smallArc = newObject('arc', { parents: [circle.id, at(0).id, at(0.5).id] }),
        measure = (o) => measureData(newObject('measure', { parents: [o.id], mode: 'length' })),
        integrateArc = (o) => {
          const r = resolve(o.id),
            centre = r.arcCircle.center,
            radius = r.arcCircle.radius,
            start = Math.atan2(r.from.y - centre.y, r.from.x - centre.x),
            sweep = Math.abs(r.arcRadius),
            steps = 20000,
            h = sweep / steps,
            integrand = (t) => {
              const x = centre.x + radius * Math.cos(start + t),
                y = centre.y + radius * Math.sin(start + t);
              return (2 * radius) / (1 - x * x - y * y);
            };
          let sum = integrand(0) + integrand(sweep);
          for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * integrand(i * h);
          return (sum * h) / 3;
        },
        xi = H.C(1, 0),
        horoData = H.horocycle(xi, H.C(0.2, 0.3)),
        horo = newObject('horocycle', {
          parents: [newObject('point', { staticPoint: xi }).id, newObject('point', { staticPoint: H.C(0.2, 0.3) }).id],
        }),
        horoAt = (angle) =>
          newObject('point', {
            staticPoint: H.add(horoData.center, H.C(horoData.radius * Math.cos(angle), horoData.radius * Math.sin(angle))),
          }),
        horoArc = newObject('arc', { parents: [horo.id, horoAt(-0.4).id, horoAt(0.4).id] }),
        horoResolved = resolve(horoArc.id),
        wa = H.uhp(H.mul(H.conj(xi), horoResolved.from)),
        wb = H.uhp(H.mul(H.conj(xi), horoResolved.to));
      return {
        pi: measure(arc).value,
        expectedPi: integrateArc(arc),
        small: measure(smallArc).value,
        expectedSmall: integrateArc(smallArc),
        horo: measure(horoArc).value,
        expectedHoro: Math.abs(wa.x - wb.x) / wa.y,
        span: horoResolved.arcRadius,
      };
    });
    close(result.pi, result.expectedPi, 1e-9, 'pi circle arc integral');
    close(result.pi, Math.PI * Math.sinh(1), 1e-12, 'antipodal points remain antipodal in the centred chart');
    close(result.small, result.expectedSmall, 1e-9, '0.5 circle arc integral');
    close(result.small, 0.9963429492435897, 1e-12, '0.5 circle arc');
    close(result.horo, result.expectedHoro, 1e-10, 'horocycle short arc');
    assert(result.span > 0 && result.span < Math.PI, 'horocycle uses the short Euclidean sweep');
  } finally {
    await browser.close();
  }
});

async function compositeLabelScene(page) {
  return page.evaluate(() => {
    const a = newObject('point', { staticPoint: H.C(0, 0), label: '$\\alpha_1$' }),
      b = newObject('point', { staticPoint: H.C(0.4, 0), label: '\\alpha_1' }),
      c = newObject('point', { staticPoint: H.C(0, 0.4), label: 'A_1' }),
      d = newObject('point', { staticPoint: H.C(0.2, 0.1), label: "$A'$" }),
      segment = newObject('segment', { parents: [a.id, b.id] }),
      polygon = newObject('polygon', { parents: [a.id, b.id, c.id] }),
      angle = newObject('measure', {
        parents: [a.id, b.id, c.id],
        mode: 'angle',
        show: true,
        annotateName: true,
        label: '$\\alpha_1$',
      }),
      side = newObject('measure', {
        parents: [segment.id],
        mode: 'length',
        show: true,
        annotateName: true,
        label: '\\alpha_1',
      }),
      area = newObject('measure', {
        parents: [polygon.id],
        mode: 'area',
        show: true,
        annotateName: true,
        label: "$A'$",
      });
    render();
    return {
      svg: exportSVG(),
      tikz: makeTikZSources({ output: 'picture', macros: 'inline', size: 'natural', boundary: true }).tex,
      standalone: makeTikZSources({ output: 'standalone', macros: 'inline', size: 'natural', boundary: true }).tex,
      // Animation frames keep the canvas positions; other exports place labels for the printed size.
      frame: makeTikZSources({ output: 'picture', macros: 'inline', size: 'natural', frame: true, boundary: true }).tex,
      panel: document.getElementById('measureList').textContent,
      custom: [angle, side, area].map((o) => measurementCustomLabel(o, measureData(o))),
      overlaySources: [...document.querySelectorAll('.tex-overlay')].map((element) => element.dataset.src || ''),
    };
  });
}

test('152.9 composite LaTeX labels agree on canvas, SVG, panel and TikZ', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await compositeLabelScene(page),
      visibleSvg = result.svg
        .match(/<g class="textbox"[\s\S]*?<\/g>/g)
        .map((text) => text.replace(/<[^>]+>/g, ''))
        .join(' ');
    assert(visibleSvg.includes('α1') && visibleSvg.includes('A1'), 'SVG compound subscripts');
    assert(visibleSvg.includes('A′'), 'SVG prime glyph');
    assert(!visibleSvg.includes('_1'), 'SVG has no literal subscript fallback');
    for (const text of ['\\alpha_1', 'A_1', "A'"])
      assert(result.tikz.includes(text), 'TikZ label ' + text);
    assert(result.overlaySources.some((text) => text.includes('\\alpha_1')), 'canvas compound control word');
    assert(result.panel.includes('α_1') && result.panel.includes("A'"), 'panel labels are readable: ' + result.panel);
    assert(!result.panel.includes('$'), 'panel has no raw dollar delimiters: ' + result.panel);
    assert(result.custom.every((entry) => !entry.text.includes('$')), 'custom label text is normalized');
  } finally {
    await browser.close();
  }
});

test('152.10 picture export compiles in an article with only TikZ', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await compositeLabelScene(page);
    assert(!/\\text\{|\\operatorname\{|\\usepackage\{amsmath\}/.test(result.standalone), 'no amsmath dependency');
    compileLatex(
      '152-picture-only-tikz',
      '\\documentclass{article}\n\\usepackage{tikz}\n\\begin{document}\n' + result.tikz + '\n\\end{document}\n'
    );
  } finally {
    await browser.close();
  }
});

test('152b.2 exact arccosh keeps operator spacing in panel and TikZ without amsmath', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await page.evaluate(() => {
      const a = constructPoint(H.C(0, 0)),
        b = constructPoint(H.C(Math.tanh(Math.acosh(2) / 2), 0)),
        measure = newObject('measure', {
          parents: [a.id, b.id],
          mode: 'distance',
          show: true,
        }),
        data = measureData(measure);
      commit();
      render();
      return {
        panel: document.getElementById('measureList').textContent,
        panelMath: measurementCustomLabel({ ...measure, label: 'L', annotateName: true }, data).tex,
        annotation: annotationItems(measure, 'disk', true).at(-1).text,
        tikz: makeTikZSources({ output: 'picture', macros: 'inline', size: 'natural', boundary: true }).tex,
      };
    });
    const expected = '\\mathop{\\mathrm{arccosh}}\\nolimits 2';
    assert(result.panel.includes('acosh 2'), 'plain panel has a word boundary: ' + result.panel);
    assert(result.panelMath.includes(expected), 'panel LaTeX has operator spacing: ' + result.panelMath);
    assert(result.annotation === '$' + expected + '$', result.annotation);
    assert(result.tikz.includes(expected), 'TikZ has operator spacing');
    assert(!result.tikz.includes('\\usepackage{amsmath}'), 'picture needs no amsmath');
    compileLatex(
      '152b-arccosh-tikz-only',
      '\\documentclass{article}\n\\usepackage{tikz}\n\\begin{document}\n' + result.tikz + '\n\\end{document}\n'
    );
  } finally {
    await browser.close();
  }
});

test('152.11 natural-size measurement labels keep the canvas offset', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await compositeLabelScene(page);
    assert(result.frame.includes('\\hypLabelD'), 'automatic labels use offset placement');
    assert(result.frame.includes('south west'), 'canvas up-right direction uses a south-west anchor');
    const automatic = result.frame
      .split('\n')
      .filter((line) => line.includes('\\hypLabelD[measurementLabel]'));
    assert(
      automatic.length === 3 &&
        automatic.every((line) => /\{(?:45|135)\}\{1\.864pt\}$/.test(line)),
      '6 px canvas gap maps to the TikZ shift in both anchor directions: ' + automatic.join('\n')
    );
  } finally {
    await browser.close();
  }
});

test('152.17 ideal polygon area labels use the Klein centroid', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await page.evaluate(() => {
      const a = newObject('point', { staticPoint: H.C(1, 0) }),
        b = newObject('point', { staticPoint: H.C(0, 0.4) }),
        c = newObject('point', { staticPoint: H.C(-0.3, 0) }),
        polygon = newObject('polygon', { parents: [a.id, b.id, c.id] }),
        measure = newObject('measure', { parents: [polygon.id], mode: 'area', show: true }),
        points = resolve(polygon.id).points,
        expected = H.fromKlein(centroid(points.map((point) => H.klein(point)))),
        actual = measureData(measure).anchor;
      return { expected, actual, ideal: resolve(a.id).point };
    });
    close(result.actual.x, result.expected.x, 1e-12, 'Klein centroid x');
    close(result.actual.y, result.expected.y, 1e-12, 'Klein centroid y');
    assert(H.dist(result.actual, result.ideal) > 0.1, 'label is not anchored at the ideal vertex');
  } finally {
    await browser.close();
  }
});

test('152.8 Open confirms before replacing an unsaved scene', async () => {
  const { browser, page } = await launchPage();
  try {
    const empty = await page.evaluate(() => saveText());
    await page.click('[data-tool="point"]');
    await clickModel(page, [0.1, 0.1]);
    await page.evaluate(() => {
      window.__open = null;
      io.openText = (accept, callback) => (window.__open = callback);
    });
    assert(await page.evaluate(() => state.dirty && state.objects.length === 1), 'unsaved point');
    await page.click('#menuBtn-file');
    await page.click('#openBtn');
    await page.evaluate((text) => {
      window.__open(text, 'empty.json');
    }, empty);
    await answerDialog(page, 'keep');
    assert(await page.evaluate(() => state.objects.length === 1), 'safe choice preserves the point');
    await page.click('#menuBtn-file');
    await page.click('#openBtn');
    await page.evaluate((text) => {
      window.__open(text, 'empty.json');
    }, empty);
    await answerDialog(page, 'discard');
    assert(await page.evaluate(() => state.objects.length === 0), 'discard opens the empty scene');
  } finally {
    await browser.close();
  }
});

test('152.15 Insert Figure returns to Select', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.click('#menuBtn-insert');
    await page.click('#insertFigureMenu');
    await page.click('[data-insert-figure="stick"]');
    await clickModel(page, [0, 0]);
    await waitForInteraction(page);
    assert(await page.evaluate(() => tool === 'select'), 'tool after insertion');
  } finally {
    await browser.close();
  }
});

test('152.12 a vertex label click targets the vertex, not its polygon', async () => {
  const { browser, page } = await launchPage();
  try {
    const target = await page.evaluate(() => {
      const a = newObject('point', { staticPoint: H.C(-0.3, 0), label: 'A_1' }),
        b = newObject('point', { staticPoint: H.C(0.3, 0) }),
        c = newObject('point', { staticPoint: H.C(0, 0.4) });
      newObject('polygon', { parents: [a.id, b.id, c.id] });
      a.labelOffset = { angle: 0, dist: 42 };
      render();
      const rect = document.querySelector(`.tex-object-label[data-id="${a.id}"]`).getBoundingClientRect(),
        canvas = document.getElementById('canvas').getBoundingClientRect(),
        x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
      return {
        id: a.id,
        x,
        y,
        pick: pickAtScreenPoint({ x: x - canvas.left, y: y - canvas.top }),
        context: objectAtScreenPoint({ x: x - canvas.left, y: y - canvas.top }),
      };
    });
    assert(target.pick === target.id && target.context === target.id, JSON.stringify(target));
    await page.click('[data-tool="label"]');
    const at = await page.evaluate((id) => {
      const rect = document.querySelector(`.tex-object-label[data-id="${id}"]`).getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }, target.id);
    await page.mouse.click(at.x, at.y);
    const labelInput = page.locator('[data-dialog-input]');
    await labelInput.waitFor({ state: 'visible' });
    await page.waitForFunction(
      () => document.querySelector('[data-dialog-input]')?.value === 'A_1'
    );
    assert((await labelInput.inputValue()) === 'A_1', 'Label edits A_1');
    await page.keyboard.press('Escape');
  } finally {
    await browser.close();
  }
});

test('152.13 positive at-distance direction is towards Q', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.click('[data-tool="point"]');
    await clickModel(page, [-0.4, 0]);
    await clickModel(page, [0.4, 0]);
    await clickModel(page, [-0.2, 0.1]);
    await page.click('[data-tool="geodesic"]');
    await clickModel(page, [-0.4, 0]);
    await clickModel(page, [0.4, 0]);
    await page.click('[data-tool="atDistance"]');
    await clickModel(page, [-0.2, 0.1]);
    await clickModel(page, [0, 0]);
    const towards = page.locator('.direction-ghost-label[data-direction-choice="1"]');
    await towards.waitFor({ state: 'visible' });
    const prompt = await towards.textContent();
    await towards.click();
    const result = await page.evaluate(() => {
      const geodesic = state.objects.find((o) => o.type === 'geodesic'),
        point = state.objects.find((o) => o.type === 'point' && o.mode === 'atDistance'),
        before = H.pointToGeodesic(resolve(point.parents[0]).point, resolve(geodesic.id).geo).foot,
        after = resolve(point.id).point;
      return { before, after, distance: val(point.distance) };
    });
    assert(prompt === 'Towards B', prompt);
    close(result.distance, 1, 1e-12, 'signed distance');
    assert(result.after.x > result.before.x, 'positive distance moves towards Q');
  } finally {
    await browser.close();
  }
});

test('152.18 HyperTrig matches parser forms and hands them to HyperFig', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.waitForFunction(() => window.GTRIPage);
    const result = await page.evaluate(() => {
      const errors = {};
      for (const source of ['60deg', '2^0.5', 'acosh 2', 'arccosh 2', 'arsinh 1', 'arcsinh 1', 'artanh 0.5', 'arctanh 0.5']) {
        try {
          errors[source] = evaluateFormula(source);
        } catch (e) {
          errors[source] = e.message;
        }
      }
      let degreeLength = '';
      try {
        evaluateFormula('60deg', false);
      } catch (e) {
        degreeLength = e.message;
      }
      return { errors, degreeLength };
    });
    close(result.errors['2^0.5'], Math.SQRT2, 1e-14, 'HyperTrig decimal exponent');
    close(result.errors['acosh 2'], Math.acosh(2), 1e-14, 'HyperTrig application');
    close(result.errors['arccosh 2'], Math.acosh(2), 1e-14, 'HyperTrig alias');
    close(result.errors['arsinh 1'], Math.asinh(1), 1e-14, 'HyperTrig arsinh');
    close(result.errors['arcsinh 1'], Math.asinh(1), 1e-14, 'HyperTrig arcsinh');
    close(result.errors['artanh 0.5'], Math.atanh(0.5), 1e-14, 'HyperTrig artanh');
    close(result.errors['arctanh 0.5'], Math.atanh(0.5), 1e-14, 'HyperTrig arctanh');
    assert(/only allowed for angles/.test(result.degreeLength), result.degreeLength);
    await page.evaluate(() => {
      const input = document.querySelector('.quantity[data-i="0"]');
      input.value = 'arccosh 2';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      window.__handoff = '';
      window.open = (url) => {
        window.__handoff = url;
        return null;
      };
    });
    await page.click('#openHyperFig');
    const handoff = await page.evaluate(() => window.__handoff);
    assert(handoff.includes('arccosh'), handoff);
    await page.goto(new URL(handoff, 'file://' + path.join(root, 'hypertrig.html')).href);
    await waitForInteraction(page);
    const opened = await page.evaluate(() => ({
      objects: state.objects.map((o) => o.type),
      status: document.getElementById('toolInstruction')?.textContent,
      hash: location.hash,
    }));
    assert(opened.objects.includes('gtri'), JSON.stringify(opened));
  } finally {
    await browser.close();
  }
});

test('152.22 Wiman lookups share records without changing them', async () => {
  const { browser, page } = await launchPage();
  try {
    const result = await page.evaluate(() =>
      ['wiman1', 'wiman2'].map((type) => {
        const action = wimanSurface(type, 2);
        return {
          type,
          name: action?.name || '',
          genus: action?.genus,
          label: action?.label || null,
          alias: triangleAlias(type, 2),
          beyond: wimanSurface(type, 8),
        };
      })
    );
    for (const entry of result) {
      assert(entry.name.includes('Wiman') && entry.genus === 2, JSON.stringify(entry));
      assert(entry.alias === (entry.type === 'wiman1' ? entry.label : null), entry.type + ' alias agrees');
      assert(entry.beyond === null, entry.type + ' keeps the embedded range');
    }
  } finally {
    await browser.close();
  }
});

test('152.20 identifiers, spec-free text and first Copy LaTeX fallback', async () => {
  const { browser, page } = await launchPage();
  try {
    const names = await page.evaluate(() => {
      const a = newObject('point', { staticPoint: H.C(0, 0) }),
        b = newObject('point', { staticPoint: H.C(0.3, 0) }),
        c = newObject('point', { staticPoint: H.C(0, 0.3) }),
        polygon = newObject('polygon', { parents: [a.id, b.id, c.id] });
      newObject('measure', { parents: [polygon.id], mode: 'area', show: true });
      render();
      const fallback = document.getElementById('measureList').textContent;
      polygon.label = 'Domain';
      render();
      const custom = document.getElementById('measureList').textContent;
      const specText = GTRI.identities('UUU', false, {}).map((entry) => entry.text).join(' ');
      return { fallback, custom, specText };
    });
    assert(names.fallback.includes('area(P1)'), names.fallback);
    assert(names.custom.includes('area(Domain)'), names.custom);
    assert(!/spec\s/i.test(names.specText), names.specText);
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.waitForFunction(() => window.GTRIPage);
    await page.click('[data-pattern="UUU"]');
    await page.evaluate(() => {
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
      document.execCommand = (command) => {
        if (command === 'copy') window.__copied = document.querySelector('textarea').value;
        return true;
      };
    });
    await page.click('#identityDetails summary');
    await page.locator('#identities button').first().click();
    await page.waitForFunction(() => window.__copied.length > 0);
    assert(await page.locator('#identities button').first().textContent() === 'Copied', 'first copy succeeds');
  } finally {
    await browser.close();
  }
});

test('152.19 presets load solved examples and highlight the actual pattern', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.goto('file://' + path.join(root, 'hypertrig.html'));
    await page.waitForFunction(() => window.GTRIPage);
    for (const variant of ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU']) {
      await page.click(`[data-pattern="${variant}"]`);
      const result = await page.evaluate(() => ({
        active: document.querySelector('.pattern.active')?.dataset.pattern,
        values: [...document.querySelectorAll('.quantity')].map((input) => input.value),
        solved: !!currentFigure && solutions.length > 0,
        status: document.getElementById('status').textContent,
      }));
      assert(result.active === variant, `${variant} active: ${result.active}`);
      assert(result.values.filter(Boolean).length >= 3, `${variant} loads three values`);
      assert(result.solved, `${variant} solves its example: ${result.status}`);
    }
  } finally {
    await browser.close();
  }
});

test('152.16 Alt+N works after side-panel focus and Del is not advertised', async () => {
  const { browser, page } = await launchPage();
  try {
    await page.click('[data-tool="point"]');
    await clickModel(page, [0.1, 0.1]);
    await page.click('#tab-styles');
    await page.keyboard.press('Alt+N');
    await answerDialog(page, 'discard');
    assert(await page.evaluate(() => state.objects.length === 0), 'Alt+N creates a new scene');
    assert(await page.evaluate(() => !TOOLS.find((entry) => entry[0] === 'delete')[2]), 'no bare Del shortcut');
  } finally {
    await browser.close();
  }
});
