import { C, H, assert, close, fs, githubTestAnnotation, path, root, test } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';

test('Round 142b screen keeps qualifying inside layouts and paper uses the local ring', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const records = [];
  try {
    for (const labelVariant of ['III', 'III09', 'IIU', 'IUU', 'UUU'])
      for (const model of ['disk', 'klein']) {
        const record = await page.evaluate(
          ({ labelVariant, model }) => {
            state.objects = [];
            state.nextId = 1;
            renderCache.clear();
            setModel('disk');
            const variant = labelVariant.replace('09', '');
            gtriChooseVariant(variant);
            const config = gtriRead(variant, 'gtQ');
            if (labelVariant.endsWith('09'))
              for (let i = 0; i < 3; i++) config.given[i] = H.Num(0.9);
            const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
            if (!placed.ok) throw Error(placed.error);
            setModel(model);
            fitView();
            render();
            const controller = state.objects.find((o) => o.type === 'gtri'),
              measurement = state.objects.find(
                (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
              ),
              screen = gtriLabelLayout(measurement, measureData(measurement), false),
              paper = gtriLabelLayout(measurement, measureData(measurement), true);
            return {
              screenInside: screen.placed.every(
                (entry) =>
                  !entry.orbital &&
                  !entry.leader &&
                  !entry.exception &&
                  entry.fontScale === 1 &&
                  !entry.wrapped
              ),
              paperRing: paper.placed.every(
                (entry) =>
                  entry.orbital &&
                  entry.leader &&
                  !entry.exception &&
                  entry.fontScale === 1 &&
                  !entry.wrapped
              ),
            };
          },
          { labelVariant, model }
        );
        assert(
          record.screenInside,
          `${labelVariant}/${model}: qualifying screen layout is not inside`
        );
        assert(record.paperRing, `${labelVariant}/${model}: paper layout is not on the local ring`);
        records.push({ fixture: labelVariant, model, screen: 'inside', paper: 'ring' });
      }
    const compactHard = await page.evaluate(() => {
      const original = gtriTextMetrics,
        referenceHeight = 0.16845751350308644;
      // Normalize to the smaller text boxes measured on the GitHub Ubuntu runner.
      // This keeps the crossed-row regression exercised on every local installation too.
      globalThis.gtriTextMetrics = (...args) => {
        const result = original(...args);
        if (!args.at(-1)) return result;
        const factor = referenceHeight / result.height;
        return { ...result, width: result.width * factor, height: referenceHeight };
      };
      gtriTextMetricCache.clear();
      try {
        state.objects = [];
        state.nextId = 1;
        renderCache.clear();
        setModel('disk');
        gtriChooseVariant('×IIU');
        const config = {
          variant: '×IIU',
          base: 'IIU',
          crossed: true,
          ideal: [],
          internal: 'IIU',
          given: [0.5, 0.5, 2.42].map(H.Num).concat([null, null, null]),
        };
        const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
        if (!placed.ok) throw Error(placed.error);
        setModel('klein');
        fitView();
        render();
        const controller = state.objects.find((o) => o.type === 'gtri'),
          measurement = state.objects.find(
            (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
          ),
          layout = gtriLabelLayout(measurement, measureData(measurement), true);
        return {
          validLayout: layout.placed.every(
            (entry) =>
              (entry.orbital &&
                entry.leader &&
                !entry.exception &&
                entry.fontScale === 1 &&
                !entry.wrapped) ||
              // The owner's exemption is limited to this one full-size inside label.
              (entry.label.key === 'measure-side0' &&
                entry.exception === 'full-size-inside' &&
                entry.fontScale === 1 &&
                !entry.wrapped &&
                !entry.orbital)
          ),
          maximumLeader: Math.max(
            0,
            ...layout.placed
              .filter((entry) => entry.leader)
              .map((entry) =>
                Math.hypot(
                  entry.leader[1].x - entry.leader[0].x,
                  entry.leader[1].y - entry.leader[0].y
                )
              )
          ),
        };
      } finally {
        globalThis.gtriTextMetrics = original;
        gtriTextMetricCache.clear();
      }
    });
    assert(
      compactHard.validLayout,
      'compact ×IIU-hard/Klein uses the ring, except for the owner-exempt side0 label'
    );
    assert(
      compactHard.maximumLeader <= 0.6002,
      `compact ×IIU-hard/Klein leader ${compactHard.maximumLeader} exceeds 0.6 radii`
    );
    assert(records.length === 10, 'five fixtures in both models, with screen and paper decisions');
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 600000);

test('Round 142b UUU Disk screen layout is identical to main 908fdea', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  try {
    const actual = await page.evaluate(() => {
      state.objects = [];
      state.nextId = 1;
      renderCache.clear();
      setModel('disk');
      gtriChooseVariant('UUU');
      const placed = gtriPlace({ ...gtriRead('UUU', 'gtQ'), solutionIndex: 0 }, H.C());
      if (!placed.ok) throw Error(placed.error);
      fitView();
      render();
      const controller = state.objects.find((o) => o.type === 'gtri'),
        measurement = state.objects.find(
          (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
        ),
        layout = gtriLabelLayout(measurement, measureData(measurement), false);
      return layout.placed.map((entry) => ({
        key: entry.label.key,
        p: entry.p,
        stage: entry.stage,
        fontScale: entry.fontScale,
        wrapped: entry.wrapped,
        rotation: entry.rotation || 0,
        leader: entry.leader || null,
        orbital: !!entry.orbital,
      }));
    });
    const expected = [
      ['measure-side0', 0.21381952026305462, -0.1234487575818711],
      ['measure-perp0', -0.5263663734354339, 0.30389776739531466],
      ['measure-side1', -0.21410613772058928, -0.12505233538311558],
      ['measure-perp1', 0.5263663734354338, 0.3038977673953147],
      ['measure-side2', -0.0005383319120402437, 0.304126807411748],
      ['measure-perp2', 0.0003982958734331433, -0.550331767130817],
    ];
    assert(actual.length === expected.length, 'UUU has six inside labels');
    for (let i = 0; i < expected.length; i++) {
      const [key, x, y] = expected[i],
        entry = actual[i];
      assert(entry.key === key, `UUU label order ${i}`);
      assert(entry.p.x === x && entry.p.y === y, `${key}: exact 908fdea centre`);
      assert(
        entry.stage === 1 &&
          entry.fontScale === 1 &&
          !entry.wrapped &&
          !entry.leader &&
          !entry.orbital,
        `${key}: exact inside presentation`
      );
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});

test('Round 142b local rings are short, cyclic and distinct from carriers', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  let maximumLeader = 0;
  try {
    for (const labelVariant of ['III', 'III09', 'IIU', 'IUU', 'UUU'])
      for (const model of ['disk', 'klein']) {
        const record = await page.evaluate(
          ({ labelVariant, model }) => {
            state.objects = [];
            state.nextId = 1;
            renderCache.clear();
            setModel('disk');
            const variant = labelVariant.replace('09', '');
            gtriChooseVariant(variant);
            const config = gtriRead(variant, 'gtQ');
            if (labelVariant.endsWith('09'))
              for (let i = 0; i < 3; i++) config.given[i] = H.Num(0.9);
            const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
            if (!placed.ok) throw Error(placed.error);
            setModel(model);
            fitView();
            render();
            const controller = state.objects.find((o) => o.type === 'gtri'),
              measurement = state.objects.find(
                (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
              ),
              layout = gtriLabelLayout(measurement, measureData(measurement), true),
              paths =
                model === 'klein'
                  ? layout.chartBoundary.find((chart) => chart.key === 'klein').paths
                  : layout.boundary,
              centre = {
                x:
                  (Math.min(...paths.flatMap((path) => path.map((q) => q.x))) +
                    Math.max(...paths.flatMap((path) => path.map((q) => q.x)))) /
                  2,
                y:
                  (Math.min(...paths.flatMap((path) => path.map((q) => q.y))) +
                    Math.max(...paths.flatMap((path) => path.map((q) => q.y)))) /
                  2,
              },
              angles = layout.placed.map((entry) =>
                Math.atan2(entry.p.y - centre.y, entry.p.x - centre.x)
              );
            let wraps = 0;
            for (let i = 1; i < angles.length; i++) if (angles[i] < angles[i - 1] - 1e-9) wraps++;
            const lengths = layout.placed.map((entry) =>
              Math.hypot(
                entry.leader[1].x - entry.leader[0].x,
                entry.leader[1].y - entry.leader[0].y
              )
            );
            return { wraps, lengths };
          },
          { labelVariant, model }
        );
        assert(record.wraps <= 1, `${labelVariant}/${model}: labels are not cyclic`);
        for (const length of record.lengths) {
          assert(length <= 0.6002, `${labelVariant}/${model}: leader ${length} exceeds 0.6 radii`);
          maximumLeader = Math.max(maximumLeader, length);
        }
      }
    console.log('  Round 142b maximum local-ring leader:', maximumLeader);
    githubTestAnnotation('notice', 'Round 142b local ring', JSON.stringify({ maximumLeader }));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 600000);

test('Round 143 documentation and model selectors use Disk, Half-plane, Band, Klein', () => {
  const docs = fs.readFileSync(path.join(root, 'docs.html'), 'utf8'),
    modelSection = docs.slice(docs.indexOf('id="models"'), docs.indexOf('id="quick-start"')),
    gridOrder = ['disk', 'halfplane', 'band', 'klein'].map((model) =>
      modelSection.indexOf(`aria-label="${model}"`)
    );
  assert(
    gridOrder.every((index) => index >= 0),
    'all four generated model figures are present'
  );
  assert(
    gridOrder.every((index, i) => i === 0 || gridOrder[i - 1] < index),
    `generated model grid order: ${gridOrder}`
  );
  const proseOrder = ['Poincaré disk:', 'Upper half-plane:', 'Band:', 'Klein disk:'].map((name) =>
    modelSection.indexOf(name)
  );
  assert(
    proseOrder.every((index, i) => index >= 0 && (i === 0 || proseOrder[i - 1] < index)),
    `generated model explanation order: ${proseOrder}`
  );
  assert(
    modelSection.includes('M cycles disk, half-plane, band and Klein.'),
    'generated M-cycle description'
  );
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert(
    readme.includes('Poincaré disk, upper half-plane, band and Klein disk'),
    'README text uses the same model order'
  );
  const hypertrig = fs.readFileSync(path.join(root, 'hypertrig.html'), 'utf8');
  assert(
    hypertrig.indexOf('id="viewPoincare"') < hypertrig.indexOf('id="viewKlein"'),
    'HyperTrig retains Poincaré before Klein'
  );
});

test('Round 143 model buttons, M cycle and saved scenes use the new order', async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } }),
    expected = ['disk', 'halfplane', 'band', 'klein'];
  try {
    const controls = await page.evaluate(() => ({
      buttons: [...document.querySelectorAll('#modelSwitch [data-model]')].map((button) => ({
        model: button.dataset.model,
        id: button.id,
        title: button.title,
      })),
      preferences: [...document.querySelectorAll('#prefModel option')].map(
        (option) => option.value
      ),
      constant: [...MODEL_ORDER],
    }));
    assert(
      JSON.stringify(controls.buttons.map((button) => button.model)) === JSON.stringify(expected),
      'toolbar model-button order'
    );
    assert(
      JSON.stringify(controls.preferences) === JSON.stringify(expected),
      'Settings default-model option order'
    );
    assert(JSON.stringify(controls.constant) === JSON.stringify(expected), 'shared model order');
    const expectedControls = {
      disk: ['modelDisk', 'Poincaré disk (M) — circle with curved geodesics'],
      halfplane: ['modelHalf', 'Upper half-plane (M) — geodesics above a horizontal boundary'],
      band: ['modelBand', 'Band model (M) — horizontal strip with a horizontal central geodesic'],
      klein: ['modelKlein', 'Klein (projective) model (M) — circle with straight chords'],
    };
    for (const button of controls.buttons)
      assert(
        button.id === expectedControls[button.model][0] &&
          button.title === expectedControls[button.model][1],
        `${button.model}: id, name, tooltip and shortcut are unchanged`
      );
    const cycle = [];
    await page.evaluate(() => {
      setModel('disk');
      document.activeElement?.blur();
    });
    for (let i = 0; i < 5; i++) {
      cycle.push(await page.evaluate(() => state.view.model));
      await page.keyboard.press('m');
    }
    assert(
      JSON.stringify(cycle) === JSON.stringify([...expected, 'disk']),
      `M cycle: ${cycle.join(' → ')}`
    );
    for (const model of expected) {
      const reopened = await page.evaluate((model) => {
        setModel(model);
        const saved = saveText(),
          stored = JSON.parse(saved);
        setModel(model === 'disk' ? 'klein' : 'disk');
        loadScene(saved);
        return {
          storedModel: stored.view.model,
          reopenedModel: state.view.model,
          objectsUnchanged: JSON.stringify(state.objects) === JSON.stringify(stored.objects),
        };
      }, model);
      assert(
        reopened.storedModel === model && reopened.reopenedModel === model,
        `${model}: saved scene reopens in its stored model`
      );
      assert(reopened.objectsUnchanged, `${model}: saved scene objects are unchanged`);
    }
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
});
