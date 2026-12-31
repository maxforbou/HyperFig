import { C, H, assert, close, context, fs, githubTestAnnotation, path, root, spawnSync, test, testDirectory } from '../lib/harness.mjs';
import { launchPage } from './45-105-one-tiling-button.test.mjs';
import { tex } from '../node/05-documented-upper-half-plane.test.mjs';

test("flattened SVG labels match canvas boxes and spacing", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const svgPage = await browser.newPage();
  let checked = 0;
  try {
    for (const labelVariant of [
      'III',
      'IIU',
      '×IIU',
      'IUU',
      '×IUU',
      'UUU',
      '×UUU',
      'UUU09',
      'III09',
    ]) {
      for (const model of [
        'disk',
        'klein',
        ...(labelVariant === 'UUU' ? ['halfplane', 'band'] : []),
      ]) {
        const expected = await page.evaluate(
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
            exportPrefs.boundary = true;
            window.confirm = () => true;
            const canvas = $('canvas').getBoundingClientRect(),
              controller = state.objects.find((o) => o.type === 'gtri'),
              boxes = state.objects
                .filter(
                  (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
                )
                .map((o) => {
                  const rect = document
                    .querySelector(`[data-measure-label="${o.id}"]`)
                    .getBoundingClientRect(),
                    placement = gtriLabelLayout(o, measureData(o), false)?.placed.find(
                      (entry) => entry.label.key === o.partKey
                    );
                  return {
                    id: o.id,
                    key: o.partKey,
                    wrapped: !!placement?.wrapped,
                    text: gtriPlainMeasurement(o, measureData(o)).replaceAll(' ', ''),
                    x: rect.x - canvas.x,
                    y: rect.y - canvas.y,
                    width: rect.width,
                    height: rect.height,
                  };
                });
            return { source: exportSVG(), boxes, width: canvas.width, height: canvas.height };
          },
          { labelVariant, model }
        );
        await svgPage.setContent(expected.source);
        await svgPage.evaluate(() => document.fonts.ready);
        const actual = await svgPage.evaluate(() => {
          const svg = document.querySelector('svg'),
            root = svg.getBoundingClientRect();
          return {
            width: root.width,
            height: root.height,
            failures: svg.querySelectorAll('.tex-fail').length,
            boxes: [...svg.querySelectorAll('.textbox[data-id$="-annotation"]')].map((group) => {
              const rect = group.getBoundingClientRect(),
                runs = [...group.querySelectorAll('text')],
                equals = runs.findIndex((run) => run.textContent.trim() === '='),
                advance = (run) =>
                  Number(run.getAttribute('x')) + Number(run.getAttribute('textLength'));
              return {
                id: group.dataset.id,
                text: group.textContent.replaceAll(' ', '').replaceAll('​', ''),
                x: rect.x - root.x,
                y: rect.y - root.y,
                width: rect.width,
                height: rect.height,
                beforeEquals:
                  equals > 0
                    ? Number(runs[equals].getAttribute('x')) - advance(runs[equals - 1])
                    : null,
                afterEquals:
                  equals >= 0 && equals + 1 < runs.length
                    ? Number(runs[equals + 1].getAttribute('x')) - advance(runs[equals])
                    : null,
              };
            }),
          };
        });
        assert(actual.failures === 0, `${labelVariant}/${model}: flattened KaTeX failure`);
        assert(
          actual.boxes.length === expected.boxes.length,
          `${labelVariant}/${model}: label count`
        );
        for (const canvas of expected.boxes) {
          const svg = actual.boxes.find((box) => box.id === canvas.id + '-annotation');
          assert(svg, `${labelVariant}/${model}/${canvas.key}: missing flattened label`);
          const canvasCentre = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 },
            svgCentre = {
              x: (svg.x + svg.width / 2) * (expected.width / actual.width),
              y: (svg.y + svg.height / 2) * (expected.height / actual.height),
            };
          assert(
            Math.hypot(canvasCentre.x - svgCentre.x, canvasCentre.y - svgCentre.y) <= 0.5,
            `${labelVariant}/${model}/${canvas.key}: canvas/SVG centres ${JSON.stringify({ canvasCentre, svgCentre })}`
          );
          if (canvas.text.includes('/'))
            assert(svg.text.includes('='), `${labelVariant}/${model}/${canvas.key}: fraction name`);
          else
            assert(
              svg.text === (canvas.wrapped ? canvas.text.replace('=', '') : canvas.text),
              `${labelVariant}/${model}/${canvas.key}: text differs ${JSON.stringify({ svg: svg.text, canvas: canvas.text, wrapped: canvas.wrapped })}`
            );
          // Wrapped labels put the name above the value and deliberately have no equals run.
          if (!canvas.wrapped)
            assert(
              svg.beforeEquals > 0.5 && svg.afterEquals > 0.5,
              `${labelVariant}/${model}/${canvas.key}: spaces around equals are missing ${JSON.stringify(svg)}`
            );
          checked++;
        }
      }
    }
    assert(checked === 120, `checked ${checked} generalized-triangle SVG labels`);
    assert(!errors.length, errors.join(' | '));
  } finally {
    await svgPage.close();
    await browser.close();
  }
});

test("TikZ local-ring labels", async () => {
  const { browser, page, errors } = await launchPage({ viewport: { width: 1024, height: 768 } });
  const artefactDirectory = testDirectory('round141e-tikz');
  const records = [];
  const point = (x, y) => ({ x, y });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const insideBox = (p, box, strict = false) =>
    strict
      ? p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1
      : p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1;
  const overlap = (a, b) => !(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0);
  const segmentBoxInterval = (a, b, box) => {
    let lower = 0,
      upper = 1;
    for (const [start, delta, minimum, maximum] of [
      [a.x, b.x - a.x, box.x0, box.x1],
      [a.y, b.y - a.y, box.y0, box.y1],
    ]) {
      if (Math.abs(delta) < 1e-14) {
        if (start < minimum || start > maximum) return null;
        continue;
      }
      let first = (minimum - start) / delta,
        second = (maximum - start) / delta;
      if (first > second) [first, second] = [second, first];
      lower = Math.max(lower, first);
      upper = Math.min(upper, second);
      if (lower > upper) return null;
    }
    return [lower, upper];
  };
  const pointSegmentDistance = (p, a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      denominator = dx * dx + dy * dy,
      t = denominator
        ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / denominator))
        : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  const boxSegmentDistance = (box, a, b) => {
    if (segmentBoxInterval(a, b, box)) return 0;
    const corners = [
      point(box.x0, box.y0),
      point(box.x1, box.y0),
      point(box.x1, box.y1),
      point(box.x0, box.y1),
    ];
    return Math.min(
      ...corners.map((corner) => pointSegmentDistance(corner, a, b)),
      ...corners.map((corner, i) => pointSegmentDistance(a, corner, corners[(i + 1) % 4])),
      ...corners.map((corner, i) => pointSegmentDistance(b, corner, corners[(i + 1) % 4]))
    );
  };
  const pointFeatureDistance = (at, feature) => {
    let best = Infinity;
    for (let i = 1; i < feature.length; i++)
      best = Math.min(best, pointSegmentDistance(at, feature[i - 1], feature[i]));
    return best;
  };
  const featureFraction = (at, feature) => {
    const lengths = [];
    let total = 0;
    for (let i = 1; i < feature.length; i++) {
      const length = distance(feature[i - 1], feature[i]);
      lengths.push(length);
      total += length;
    }
    if (!(total > 0)) return null;
    let best = Infinity,
      fraction = 0,
      covered = 0;
    for (let i = 1; i < feature.length; i++) {
      const a = feature[i - 1],
        b = feature[i],
        length = lengths[i - 1],
        dx = b.x - a.x,
        dy = b.y - a.y,
        t = length
          ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / (length * length)))
          : 0;
      if (length && distance(at, point(a.x + t * dx, a.y + t * dy)) < best) {
        best = distance(at, point(a.x + t * dx, a.y + t * dy));
        fraction = (covered + t * length) / total;
      }
      covered += length;
    }
    return fraction;
  };
  const boxFeatureDistance = (box, feature) => {
    let best = Infinity;
    for (let i = 1; i < feature.length; i++)
      best = Math.min(best, boxSegmentDistance(box, feature[i - 1], feature[i]));
    if (feature.length === 1) {
      const q = feature[0],
        dx = Math.max(box.x0 - q.x, 0, q.x - box.x1),
        dy = Math.max(box.y0 - q.y, 0, q.y - box.y1);
      best = Math.hypot(dx, dy);
    }
    return best;
  };
  const segmentsMeetBeyondOrigin = (a, b, c, d, epsilon = 1e-7) => {
    const near = (p, q) => distance(p, q) <= epsilon,
      x = b.x - a.x,
      y = b.y - a.y,
      u = d.x - c.x,
      v = d.y - c.y,
      sharedOrigin = near(a, c) || near(a, d) || pointSegmentDistance(a, c, d) <= 0.0002,
      denominator = x * v - y * u;
    if (Math.abs(denominator) <= epsilon) {
      const crossC = (c.x - a.x) * y - (c.y - a.y) * x,
        crossD = (d.x - a.x) * y - (d.y - a.y) * x;
      if (Math.abs(crossC) > epsilon || Math.abs(crossD) > epsilon) return false;
      const length2 = x * x + y * y;
      if (length2 <= epsilon * epsilon) return false;
      const projection = (q) => ((q.x - a.x) * x + (q.y - a.y) * y) / length2,
        lower = Math.max(0, Math.min(projection(c), projection(d))),
        upper = Math.min(1, Math.max(projection(c), projection(d)));
      if (upper < lower - epsilon) return false;
      return !sharedOrigin || upper > epsilon;
    }
    const t = ((c.x - a.x) * v - (c.y - a.y) * u) / denominator,
      s = ((c.x - a.x) * y - (c.y - a.y) * x) / denominator;
    if (t < -epsilon || t > 1 + epsilon || s < -epsilon || s > 1 + epsilon) return false;
    if (sharedOrigin) {
      const intersection = point(a.x + t * x, a.y + t * y);
      if (t <= epsilon || distance(intersection, a) <= 0.0002) return false;
    }
    return true;
  };
  const runsAlongCarrier = (a, b, c, d) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy);
    if (length <= 1e-9) return false;
    const ux = dx / length,
      uy = dy / length,
      vx = d.x - c.x,
      vy = d.y - c.y,
      carrierLength = Math.hypot(vx, vy);
    if (carrierLength <= 1e-9) return false;
    if (Math.abs(ux * vx + uy * vy) / carrierLength < Math.cos(Math.PI / 18)) return false;
    const projection = (q) => ((q.x - a.x) * ux + (q.y - a.y) * uy) / length,
      lower = Math.max(0, Math.min(projection(c), projection(d))),
      upper = Math.min(1, Math.max(projection(c), projection(d)));
    return (
      upper - lower > 0.05 / length &&
      pointSegmentDistance(c, a, b) <= 0.025 &&
      pointSegmentDistance(d, a, b) <= 0.025
    );
  };
  const angularDeviation = (a, b) => Math.abs(((((a - b) * 180) / Math.PI + 540) % 360) - 180);
  const instrument = (tex, size) => {
    const original = String.raw`\providecommand{\hypLabelA}[5][]{%
  \node[hypLabelStyle,anchor=#4,#1] at (#2,#3) {#5};
}`;
    const replacement = String.raw`\makeatletter
\newcounter{hfLabel}
\providecommand{\hypLabelA}[5][]{%
  \stepcounter{hfLabel}%
  \node[hypLabelStyle,anchor=#4,#1] (hfLabel\arabic{hfLabel}) at (#2,#3) {#5};
  \pgfpointanchor{hfLabel\arabic{hfLabel}}{south west}\pgfgetlastxy{\hfXa}{\hfYa}%
  \pgfpointanchor{hfLabel\arabic{hfLabel}}{south east}\pgfgetlastxy{\hfXb}{\hfYb}%
  \pgfpointanchor{hfLabel\arabic{hfLabel}}{north east}\pgfgetlastxy{\hfXc}{\hfYc}%
  \pgfpointanchor{hfLabel\arabic{hfLabel}}{north west}\pgfgetlastxy{\hfXd}{\hfYd}%
  \typeout{HFBOX:\arabic{hfLabel}:SW:\hfXa:\hfYa}%
  \typeout{HFBOX:\arabic{hfLabel}:SE:\hfXb:\hfYb}%
  \typeout{HFBOX:\arabic{hfLabel}:NE:\hfXc:\hfYc}%
  \typeout{HFBOX:\arabic{hfLabel}:NW:\hfXd:\hfYd}%
}
\makeatother`;
    assert(tex.includes(original), 'the exported label macro is available for TeX instrumentation');
    return tex
      .replace(original, replacement)
      .replace(
        '\\begin{tikzpicture}',
        `\\typeout{HFSCALE:${size === 'natural' ? '3' : '\\hypWidthScale'}}\n\\begin{tikzpicture}`
      );
  };
  try {
    for (const labelVariant of [
      'III',
      'IIU',
      '×IIU',
      '×IIU-limit',
      'IUU',
      '×IUU',
      'UUU',
      '×UUU',
      'III09',
      'UUU09',
      'AAU',
      '×IIU-hard',
    ]) {
      const variant = ['×IIU-limit', '×IIU-hard'].includes(labelVariant)
        ? '×IIU'
        : labelVariant.replace('09', '');
      for (const model of ['disk', 'klein']) {
        console.log(`  Round 142b contract: ${labelVariant}/${model}`);
        const data = await page.evaluate(
          ({ variant, model, nine, limited, hard }) => {
            state.objects = [];
            state.nextId = 1;
            renderCache.clear();
            setModel('disk');
            if (variant !== 'AAU') gtriChooseVariant(variant);
            const config = limited
              ? {
                  variant: '×IIU',
                  base: 'IIU',
                  crossed: true,
                  ideal: [],
                  internal: 'IIU',
                  given: [0.9484137640859333, 0.5280696046195387, 1.377275444257306]
                    .map(H.Num)
                    .concat([null, null, null])
                    .slice(0, 6),
                }
              : variant === 'AAU'
                ? {
                    variant: 'AAU',
                    base: 'AAU',
                    crossed: false,
                    ideal: [0, 1],
                    internal: 'AAU',
                    given: [0, 0, 0.8].map(H.Num).concat([null, null, null]),
                  }
                : hard
                  ? {
                      variant: '×IIU',
                      base: 'IIU',
                      crossed: true,
                      ideal: [],
                      internal: 'IIU',
                      given: [0.5, 0.5, 2.42].map(H.Num).concat([null, null, null]),
                    }
                  : gtriRead(variant, 'gtQ');
            if (nine) for (let i = 0; i < 3; i++) config.given[i] = H.Num(0.9);
            const placed = gtriPlace({ ...config, solutionIndex: 0 }, H.C());
            if (!placed.ok) throw Error(`${variant}: ${placed.error}`);
            setModel(model);
            fitView();
            if (limited) state.view.scale = 217.85;
            render();
            const controller = state.objects.find((o) => o.type === 'gtri'),
              measurements = state.objects.filter(
                (o) => o.groupId === controller.id && o.type === 'measure' && o.gtriName && o.show
              ),
              paper = gtriLabelLayout(measurements[0], measureData(measurements[0]), true),
              map = (z) => (model === 'klein' ? H.klein(z) : z),
              entries = measurements.map((measurement) => {
                const data = measureData(measurement),
                  items = annotationItems(measurement, model, true),
                  label = items.find((item) => item.kind === 'label'),
                  entry = paper.placed.find(
                    (candidate) =>
                      candidate.label.key === measurement.partKey &&
                      H.abs(
                        H.sub(candidate.orbital ? candidate.p : map(candidate.p), label.point)
                      ) < 1e-12
                  ),
                  feature =
                    data.kind === 'angle'
                      ? entry.label.angleAnchorPath || data.arc?.[0] || []
                      : data.path || [];
                return {
                  id: measurement.id,
                  key: measurement.partKey,
                  text: label.text,
                  kind: data.kind,
                  finite: Number.isFinite(data.value),
                  stage: entry.stage,
                  value: entry.value,
                  evidence: entry.screenEvidence,
                  custom: entry.custom,
                  fontScale: entry.fontScale,
                  wrapped: entry.wrapped,
                  rotation: entry.rotation || 0,
                  orbital: !!entry.orbital,
                  exception: entry.exception || null,
                  expectsLeader: items.some((item) => item.kind === 'leader'),
                  p: entry.p,
                  itemPoint: label.point,
                  paperWidth: entry.label.paperWidth,
                  paperHeight: entry.label.paperHeight,
                  feature: feature.map(map),
                  ownershipFeature: feature.map(map),
                  vertex: data.at ? map(data.at) : null,
                  wedgeArc: (data.arc?.[0] || feature).map(map),
                  layoutWidth: entry.box.x1 - entry.box.x0,
                  layoutHeight: entry.box.y1 - entry.box.y0,
                  featureHeight: entry.box.y1 - entry.box.y0,
                  centre: entry.p,
                };
              }),
              finitePaths =
                model === 'klein'
                  ? paper.chartBoundary.find((chart) => chart.key === 'klein').paths
                  : paper.boundary,
              softPaths = paper.softBoundary.map((path) => path.map(map)),
              documents = {};
            for (const size of ['natural', 'width'])
              documents[size] = tikzExportSources(exportItems(), model, state.styles, {
                output: 'standalone',
                macros: 'inline',
                size,
                width: '8cm',
                boundary: true,
              }).tex;
            return {
              entries,
              finitePaths,
              softPaths,
              documents,
              orbitalArcLimit: paper.diagnostics.orbitalArcLimit,
            };
          },
          {
            variant,
            model,
            nine: labelVariant.endsWith('09'),
            limited: labelVariant === '×IIU-limit',
            hard: labelVariant === '×IIU-hard',
          }
        );
        for (const [size, source] of Object.entries(data.documents)) {
          const context = `${labelVariant}/${model}/${size}`,
            stem = `${labelVariant.replace('×', 'x')}-${model}-${size}`,
            tex = instrument(source, size);
          fs.writeFileSync(path.join(artefactDirectory, stem + '.tex'), tex);
          const latex = spawnSync(
            'pdflatex',
            ['-interaction=nonstopmode', '-halt-on-error', stem + '.tex'],
            { cwd: artefactDirectory, encoding: 'utf8', timeout: 120000 }
          );
          assert(latex.status === 0, `${context}: ${latex.stdout}\n${latex.stderr}`);
          const scale = Number(/HFSCALE:([\d.]+)/.exec(latex.stdout)?.[1]);
          assert(Number.isFinite(scale) && scale > 0, `${context}: actual TikZ scale is missing`);
          if (size === 'natural') close(scale, 3, 1e-12, `${context}: natural scale`);
          else {
            const expression =
              /\\pgfmathsetmacro\{\\hypWidthScale\}\{\(\(8cm\)\)\/\(([\d.]+)\*1cm(\+2\*\(0\.5mm\))?\)\}/.exec(
                source
              );
            assert(expression, `${context}: width-scale expression not found`);
            const expected = 80 / (10 * Number(expression[1]) + (expression[2] ? 1 : 0));
            close(scale, expected, 0.00002, `${context}: actual hypWidthScale`);
          }
          const bbox = spawnSync(
              'pdftotext',
              ['-bbox', path.join(artefactDirectory, stem + '.pdf'), '-'],
              {
                encoding: 'utf8',
              }
            ),
            pageMatch = /<page width="([\d.]+)" height="([\d.]+)">/.exec(bbox.stdout);
          assert(bbox.status === 0 && pageMatch, `${context}: no rendered text bounds`);
          const [pageWidth, pageHeight] = pageMatch.slice(1).map(Number),
            escapedGlyphs = [];
          for (const match of bbox.stdout.matchAll(
            /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([^<]*)<\/word>/g
          )) {
            const [x0, y0, x1, y1] = match.slice(1, 5).map(Number);
            if (x0 < -0.05 || y0 < -0.05 || x1 > pageWidth + 0.05 || y1 > pageHeight + 0.05)
              escapedGlyphs.push({ text: match[5], x0, y0, x1, y1 });
          }
          assert(
            !escapedGlyphs.length,
            `${context}: glyphs outside PDF: ${JSON.stringify(escapedGlyphs)}`
          );
          if (size === 'width' && data.entries.some((entry) => entry.orbital))
            close(pageWidth, (80 * 72) / 25.4, 0.02, `${context}: requested page width`);
          const rawBoxes = [
              ...latex.stdout.matchAll(/HFBOX:(\d+):(SW|SE|NE|NW):(-?[\d.]+)pt:(-?[\d.]+)pt/g),
            ],
            labelCalls = [
              ...source.matchAll(
                /% (o\d+) measurement label\n\s*\\hypLabelA\[[\s\S]*?\]\s*\{(-?[\d.]+)\}\s*\{(-?[\d.]+)\}\s*\{center\}/g
              ),
            ],
            leaderCalls = [
              ...source.matchAll(
                /% (o\d+) measurement label leader\n(?:\s*%[^\n]*\n)*\s*\\draw\[very thin,gray\] \((-?[\d.]+),(-?[\d.]+)\) -- \((-?[\d.]+),(-?[\d.]+)\);/g
              ),
            ];
          assert(rawBoxes.length === 4 * data.entries.length, `${context}: TeX box count`);
          assert(labelCalls.length === data.entries.length, `${context}: emitted label count`);
          for (const call of labelCalls) {
            const options = /\\hypLabelA\[([\s\S]*)\]\s*\{-?/.exec(call[0])?.[1];
            assert(options != null, `${context}: label options could not be isolated`);
            assert(
              !/\brotate\s*=|\bsloped\b|\btransform\b/.test(options),
              `${context}: measurement label node is not upright: ${options}`
            );
          }
          assert(
            data.entries.every((entry) => entry.fontScale === 1),
            `${context}: every automatic label stays at full size`
          );
          assert(
            data.entries.every((entry) => entry.rotation === 0),
            `${context}: every shared screen/paper placement has rotation zero`
          );
          assert(
            leaderCalls.length === (source.match(/measurement label leader/g) || []).length,
            `${context}: every leader is one plain straight grey segment`
          );
          const labels = new Map(),
            leaders = new Map();
          for (let i = 0; i < labelCalls.length; i++) {
            const call = labelCalls[i],
              entry = data.entries.find((candidate) => candidate.id === call[1]),
              raw = rawBoxes.slice(i * 4, i * 4 + 4);
            assert(
              entry && raw.every((corner) => Number(corner[1]) === i + 1),
              `${context}: label/box order ${call[1]}`
            );
            const xs = raw.map((corner) => Number(corner[3])),
              ys = raw.map((corner) => Number(corner[4])),
              width = (Math.max(...xs) - Math.min(...xs)) / (72 / 2.54),
              height = (Math.max(...ys) - Math.min(...ys)) / (72 / 2.54),
              centre = point(Number(call[2]), Number(call[3])),
              box = {
                x0: centre.x - width / 2,
                x1: centre.x + width / 2,
                y0: centre.y - height / 2,
                y1: centre.y + height / 2,
              };
            assert(
              entry.itemPoint && distance(entry.itemPoint, centre) < 1e-8,
              `${context}/${entry.key}: node centre`
            );
            const textExtentTolerance = size === 'width' && scale < 3 ? 0.06 : 0.02;
            assert(
              Math.abs(entry.layoutWidth - width) < textExtentTolerance,
              `${context}/${entry.key}: TeX width ${width} != ${entry.layoutWidth} (${JSON.stringify({ text: entry.text, paperWidth: entry.paperWidth, paperHeight: entry.paperHeight, box: entry.box, scale })}`
            );
            assert(
              Math.abs(entry.layoutHeight - height) < textExtentTolerance,
              `${context}/${entry.key}: TeX height ${height} != ${entry.layoutHeight}`
            );
            labels.set(entry.id, { entry, centre, box, width, height });
          }
          for (const call of leaderCalls) {
            const entry = data.entries.find((candidate) => candidate.id === call[1]);
            assert(entry, `${context}: leader for unknown label ${call[1]}`);
            leaders.set(entry.id, {
              entry,
              a: point(Number(call[2]), Number(call[3])),
              b: point(Number(call[4]), Number(call[5])),
            });
          }
          for (const entry of data.entries)
            assert(
              entry.expectsLeader === leaders.has(entry.id),
              `${context}/${entry.key}: expected leader=${entry.expectsLeader}`
            );
          for (const { entry, centre, box } of labels.values()) {
            // Owner decision: exempt only this hard stress label in Klein paper output.
            // Every other fixture, model, label and failure remains strict.
            const allowedHardException =
              labelVariant === '×IIU-hard' &&
              model === 'klein' &&
              entry.key === 'measure-side0' &&
              entry.exception === 'full-size-inside' &&
              entry.fontScale === 1 &&
              !entry.wrapped &&
              !entry.orbital;
            if (entry.finite)
              assert(
                (entry.orbital && !entry.exception) || allowedHardException,
                `${context}/${entry.key}: finite automatic label is not on the local ring`
              );
            const corners = [
              point(box.x0, box.y0),
              point(box.x1, box.y0),
              point(box.x1, box.y1),
              point(box.x0, box.y1),
            ];
            if (!entry.orbital) {
              assert(
                entry.stage <= 2 && !entry.wrapped,
                `${context}/${entry.key}: inside stage ${entry.stage}`
              );
              if (entry.finite)
                assert(
                  corners.every((q) => Math.hypot(q.x, q.y) <= 1 + 1e-6),
                  `${context}/${entry.key}: inside TeX box crosses the circle ${JSON.stringify({ box, centre, rotation: entry.rotation, paperWidth: entry.paperWidth, paperHeight: entry.paperHeight, maximumRadius: Math.max(...corners.map((q) => Math.hypot(q.x, q.y))) })}`
                );
              if (!entry.exception && entry.finite && entry.kind === 'length') {
                const own = pointFeatureDistance(centre, entry.ownershipFeature),
                  fraction = featureFraction(centre, entry.ownershipFeature),
                  other = Math.min(
                    Infinity,
                    ...data.entries
                      .filter((candidate) => candidate.key !== entry.key)
                      .map((candidate) => pointFeatureDistance(centre, candidate.ownershipFeature))
                  );
                assert(
                  fraction !== null && fraction >= 0.099999 && fraction <= 0.900001,
                  `${context}/${entry.key}: perpendicular foot is outside the central 80% of its finite side (${fraction})`
                );
                assert(
                  own <= 1.5 * entry.featureHeight + 1e-8,
                  `${context}/${entry.key}: inside centre is more than 1.5 label heights from its finite feature (${own})`
                );
                assert(
                  own <= 0.625 * other + 1e-8,
                  `${context}/${entry.key}: finite-feature ownership ratio ${own / other} exceeds 0.625 (${own}/${other})`
                );
              } else if (!entry.exception && entry.kind === 'angle') {
                assert(
                  entry.vertex && entry.wedgeArc.length > 1,
                  `${context}/${entry.key}: wedge data`
                );
                const start = Math.atan2(
                    entry.wedgeArc[0].y - entry.vertex.y,
                    entry.wedgeArc[0].x - entry.vertex.x
                  ),
                  end = Math.atan2(
                    entry.wedgeArc.at(-1).y - entry.vertex.y,
                    entry.wedgeArc.at(-1).x - entry.vertex.x
                  ),
                  delta = Math.atan2(Math.sin(end - start), Math.cos(end - start)),
                  direction = Math.atan2(centre.y - entry.vertex.y, centre.x - entry.vertex.x),
                  relative = Math.atan2(Math.sin(direction - start), Math.cos(direction - start)),
                  inWedge =
                    delta >= 0
                      ? relative >= -1e-8 && relative <= delta + 1e-8
                      : relative <= 1e-8 && relative >= delta - 1e-8,
                  vertexDistance = distance(centre, entry.vertex);
                assert(inWedge, `${context}/${entry.key}: centre is outside its own angle wedge`);
                assert(
                  vertexDistance <= 2.5 * entry.featureHeight + 1e-8,
                  `${context}/${entry.key}: centre is ${vertexDistance} from its vertex, over 2.5 label heights`
                );
                const own = boxFeatureDistance(box, entry.feature),
                  other = Math.min(
                    Infinity,
                    ...data.entries
                      .filter(
                        (candidate) => candidate.key !== entry.key && candidate.kind === entry.kind
                      )
                      .map((candidate) => boxFeatureDistance(box, candidate.feature))
                  );
                assert(
                  own <= other + 1e-4,
                  `${context}/${entry.key}: ambiguous angle-mark ownership ${own} > ${other}`
                );
              }
            }
            if (!entry.exception)
              for (const [pathIndex, path] of data.finitePaths.entries())
                for (let i = 1; i < path.length; i++) {
                  const interval = segmentBoxInterval(path[i - 1], path[i], box);
                  assert(
                    !interval || interval[1] - interval[0] < 1e-8,
                    `${context}/${entry.key}: drawn path enters its TeX label box ${JSON.stringify({ box, a: path[i - 1], b: path[i], interval, paperWidth: entry.paperWidth, paperHeight: entry.paperHeight, pathIndex, finitePathCount: data.finitePaths.length, value: entry.value, evidence: entry.evidence, custom: entry.custom })}`
                  );
                }
            if (entry.exception)
              assert(
                entry.fontScale === 1 && !entry.wrapped && !entry.orbital,
                `${context}/${entry.key}: exception is not full-size inside text`
              );
            for (const other of labels.values())
              if (entry.id < other.entry.id)
                assert(
                  !overlap(box, other.box),
                  `${context}: labels ${entry.key}/${other.entry.key} overlap`
                );
            if (entry.orbital)
              assert(
                leaders.has(entry.id),
                `${context}/${entry.key}: local-ring label has no leader`
              );
          }
          let maximumLeaderMm = 0,
            maximumLeaderRatio = 0,
            maximumEndpointMm = 0,
            maximumAngleDeviation = 0,
            maximumRadialDeviation = 0;
          for (const leader of leaders.values()) {
            const { entry, a, b } = leader,
              label = labels.get(entry.id);
            const atVertex =
              entry.kind === 'angle' && entry.vertex && distance(a, entry.vertex) <= 0.0002;
            assert(
              atVertex ||
                boxFeatureDistance({ x0: a.x, x1: a.x, y0: a.y, y1: a.y }, entry.feature) < 0.0002,
              `${context}/${entry.key}: leader starts off its own finite side, angle mark or vertex`
            );
            const anchorFraction = featureFraction(a, entry.feature);
            if (!atVertex)
              assert(
                anchorFraction !== null &&
                  ((entry.kind === 'angle' &&
                    anchorFraction >= -1e-6 &&
                    anchorFraction <= 1.000001) ||
                    (anchorFraction >= 0.1495 && anchorFraction <= 0.8505)),
                `${context}/${entry.key}: feature anchor is outside the permitted side/mark range (${anchorFraction})`
              );
            const lengthMm = distance(a, b) * 10 * scale,
              ratio = distance(a, b),
              dx = Math.max(label.box.x0 - b.x, 0, b.x - label.box.x1),
              dy = Math.max(label.box.y0 - b.y, 0, b.y - label.box.y1),
              outside = Math.hypot(dx, dy),
              endpointMm =
                (outside ||
                  Math.min(
                    Math.abs(b.x - label.box.x0),
                    Math.abs(b.x - label.box.x1),
                    Math.abs(b.y - label.box.y0),
                    Math.abs(b.y - label.box.y1)
                  )) *
                10 *
                scale;
            assert(
              ratio <= 0.6 + 0.0002,
              `${context}/${entry.key}: local-ring leader is ${ratio} disk radii`
            );
            assert(
              endpointMm <= (size === 'width' && scale < 3 ? 0.6 : 0.5),
              `${context}/${entry.key}: endpoint is ${endpointMm} mm from its real TeX box ${JSON.stringify({ a, b, box: label.box, paperWidth: entry.paperWidth, paperHeight: entry.paperHeight })}`
            );
            const ownInterval = segmentBoxInterval(a, b, label.box);
            assert(
              !ownInterval || ownInterval[0] >= (size === 'width' && scale < 3 ? 0.99 : 1 - 1e-5),
              `${context}/${entry.key}: leader enters its own label before the endpoint ${JSON.stringify({ a, b, box: label.box, ownInterval })}`
            );
            for (const other of labels.values()) {
              if (other.entry.id === entry.id) continue;
              const interval = segmentBoxInterval(a, b, other.box);
              assert(
                !interval || interval[1] - interval[0] < 1e-8,
                `${context}/${entry.key}: leader enters ${other.entry.key} ${JSON.stringify({ a, b, box: other.box, centre: other.centre, layout: other.entry.p })}`
              );
            }
            for (const path of data.finitePaths)
              for (let i = 1; i < path.length; i++)
                assert(
                  !segmentsMeetBeyondOrigin(a, b, path[i - 1], path[i]),
                  `${context}/${entry.key}: leader crosses finite geometry ${JSON.stringify({ a, b, c: path[i - 1], d: path[i], orbital: entry.orbital })}`
                );
            for (const path of data.softPaths)
              for (let i = 1; i < path.length; i++)
                assert(
                  !runsAlongCarrier(a, b, path[i - 1], path[i]),
                  `${context}/${entry.key}: leader runs along an extended carrier`
                );
            for (const other of leaders.values())
              if (entry.id < other.entry.id) {
                const anchorDistanceMm = distance(a, other.a) * 10 * scale;
                assert(
                  anchorDistanceMm >= (labelVariant.startsWith('×') ? 0.999 : 1.499) * (scale / 3),
                  `${context}: feature anchors ${entry.key}/${other.entry.key} are only ${anchorDistanceMm} mm apart at scale ${scale}`
                );
                assert(
                  !segmentsMeetBeyondOrigin(a, b, other.a, other.b),
                  `${context}: leaders ${entry.key}/${other.entry.key} cross`
                );
              }
            maximumLeaderMm = Math.max(maximumLeaderMm, lengthMm);
            maximumLeaderRatio = Math.max(maximumLeaderRatio, ratio);
            maximumEndpointMm = Math.max(maximumEndpointMm, endpointMm);
            maximumAngleDeviation = Math.max(
              maximumAngleDeviation,
              angularDeviation(Math.atan2(label.centre.y, label.centre.x), Math.atan2(a.y, a.x))
            );
            maximumRadialDeviation = Math.max(
              maximumRadialDeviation,
              angularDeviation(
                Math.atan2(b.y - a.y, b.x - a.x),
                Math.atan2(label.centre.y, label.centre.x)
              )
            );
          }
          records.push({
            variant: labelVariant,
            model,
            size,
            scale,
            exceptions: data.entries.filter((entry) => entry.exception).map((entry) => entry.key),
            labels: labels.size,
            leaders: leaders.size,
            orbitalArcLimit: data.orbitalArcLimit,
            maximumLeaderMm,
            maximumLeaderRatio,
            maximumEndpointMm,
            maximumAngleDeviation,
            maximumRadialDeviation,
          });
        }
      }
    }
    assert(records.length === 48, 'twelve figures, two models and two size modes');
    assert(
      records.every((record) => record.labels === (record.variant === 'AAU' ? 4 : 6)),
      'every automatic label is checked'
    );
    const exceptions = records.flatMap((record) =>
      record.exceptions.map((key) => ({
        fixture: record.variant,
        model: record.model,
        size: record.size,
        key,
      }))
    );
    const unexpectedExceptions = exceptions.filter(
      (entry) =>
        !(entry.fixture === '×IIU-hard' && entry.model === 'klein' && entry.key === 'measure-side0')
    );
    assert(
      unexpectedExceptions.length === 0,
      `unexpected local-ring placement exceptions: ${JSON.stringify(unexpectedExceptions)}`
    );
    const summary = {
      documents: records.length,
      exceptions,
      leaders: records.reduce((sum, record) => sum + record.leaders, 0),
      maximumLeaderMm: Math.max(...records.map((record) => record.maximumLeaderMm)),
      maximumNaturalLeaderMm: Math.max(
        ...records
          .filter((record) => record.size === 'natural')
          .map((record) => record.maximumLeaderMm)
      ),
      maximumLeaderRatio: Math.max(...records.map((record) => record.maximumLeaderRatio)),
      maximumEndpointMm: Math.max(...records.map((record) => record.maximumEndpointMm)),
      maximumAngleDeviation: Math.max(...records.map((record) => record.maximumAngleDeviation)),
      maximumRadialDeviation: Math.max(...records.map((record) => record.maximumRadialDeviation)),
    };
    fs.writeFileSync(
      path.join(artefactDirectory, 'report.json'),
      JSON.stringify({ summary, records }, null, 2)
    );
    console.log('  Round 142b emitted TikZ:', JSON.stringify(summary));
    githubTestAnnotation('notice', 'Round 142b emitted TikZ', JSON.stringify(summary));
    assert(!errors.length, errors.join(' | '));
  } finally {
    await browser.close();
  }
}, 1200000);
