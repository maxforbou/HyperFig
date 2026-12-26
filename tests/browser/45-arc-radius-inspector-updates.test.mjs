import { C, H, assert, close, launchPage, settleView, test } from '../lib/harness.mjs';
import { compileTikZ, latexCheck, tex } from '../node/05-documented-upper-half-plane.test.mjs';

test('arc radius inspector updates several angles and measurement styles supply defaults', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25)),
          ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] }),
          a = fr.newObject('measure', { parents: [ab.id, ac.id], mode: 'angle', show: true }),
          d = fr.newObject('measure', { parents: [de.id, df.id], mode: 'angle', show: true });
        fr.commit();
        fr.render();
        fr.selected = new Set([a.id, d.id]);
        fr.updateInspector();
        const input = document.getElementById('arcRadius'),
          initial = { value: input.value, min: input.min, max: input.max };
        input.value = '14';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        const saved = JSON.parse(saveText()),
          values = saved.objects.filter((o) => o.type === 'measure').map((o) => o.arcRadius),
          legacy = JSON.parse(JSON.stringify(saved));
        for (const o of legacy.objects.filter((o) => o.type === 'measure')) delete o.arcRadius;
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const legacyDefaults = fr.state.objects
          .filter((o) => o.type === 'measure')
          .map((o) => measureData(o).arcRadiusMm);
        const select = document.getElementById('styleSelect');
        select.value = 'measurement';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        const radius = document.getElementById('styleArcRadius');
        radius.value = '18';
        radius.dispatchEvent(new Event('change', { bubbles: true }));
        for (const o of fr.state.objects.filter((o) => o.type === 'measure')) delete o.arcRadius;
        fr.commit();
        fr.render();
        return {
          initial,
          values,
          legacyDefaults,
          styleDefault: styleFor(fr.state.styles, 'measurement').arcRadius,
          documentDefaults: fr.state.objects
            .filter((o) => o.type === 'measure')
            .map((o) => measureData(o).arcRadiusMm),
          rowHidden: document.getElementById('styleArcRadiusRow').hidden,
        };
      });
      assert(
        out.initial.value === '6' && out.initial.min === '2' && out.initial.max === '30',
        'new-angle inspector starts at 6mm with the requested range'
      );
      assert(
        out.values.length === 2 && out.values.every((v) => H.evalExpr(v) === 14),
        'one inspector edit sets all selected angles and is saved'
      );
      assert(
        out.legacyDefaults.every((v) => v === 6),
        'files without arcRadius use the 6mm default'
      );
      assert(
        H.evalExpr(out.styleDefault) === 18 &&
          out.documentDefaults.every((v) => v === 18) &&
          !out.rowHidden,
        'measurement style supplies the radius when no per-angle field is set'
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('angle-unit setting updates TikZ/SVG, JSON, localStorage and degree input', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        fr.state.decimals = 2;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.4, 0)),
          D = fr.constructPoint(H.C(0, 0.4));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          m = fr.newObject('measure', {
            parents: [g.id, h.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          });
        fr.commit();
        fr.render();
        const setUnit = (u) => {
            const e = document.getElementById('angleUnit');
            e.value = u;
            e.dispatchEvent(new Event('change', { bubbles: true }));
          },
          annotation = () =>
            annotationItems(m, 'disk', true).find((it) => it.kind === 'label').text;
        setUnit('degrees');
        const degree = {
          tex: fr.exportTikZ(),
          svg: fr.exportSVG(),
          annotation: annotation(),
          panel: document.querySelector('.mval').textContent,
          inspector:
            ((fr.selected = new Set([m.id])),
            updateInspector(),
            document.getElementById('inspector').textContent),
        };
        setUnit('pi');
        const pi = {
          tex: fr.exportTikZ(),
          annotation: annotation(),
          panel: document.querySelector('.mval').textContent,
          inspector: (updateInspector(), document.getElementById('inspector').textContent),
        };
        const saved = JSON.parse(saveText()),
          legacy = { ...saved };
        delete legacy.angleUnit;
        const degree60 = H.evalExpr(parseAngleExpr('60deg')),
          degreeSymbol = H.evalExpr(parseAngleExpr('60°')),
          plain = H.evalExpr(parseAngleExpr('1.5'));
        window.HyperFigApp.loadScene(JSON.stringify(legacy));
        const oldUnit = fr.state.angleUnit;
        window.HyperFigApp.loadScene(JSON.stringify(saved));
        return {
          degree,
          pi,
          savedUnit: saved.angleUnit,
          storedUnit: localStorage.getItem('hyperfig.angleUnit'),
          restoredUnit: fr.state.angleUnit,
          oldUnit,
          degree60,
          degreeSymbol,
          plain,
        };
      });
      assert(
        out.degree.annotation.includes('90^\\circ') &&
          out.degree.panel === '90°' &&
          out.degree.inspector.includes('90°'),
        'degree annotation, panel and inspector'
      );
      assert(
        out.degree.tex.includes('90^\\circ') &&
          out.degree.svg.includes('90') &&
          out.degree.svg.includes('∘'),
        'degree text and circle glyph in TikZ and SVG'
      );
      assert(
        out.pi.annotation.includes('\\frac{\\pi}{2}') &&
          out.pi.tex.includes('\\frac{\\pi}{2}') &&
          out.pi.panel === 'π/2' &&
          out.pi.inspector.includes('π/2'),
        'pi annotation, panel and inspector'
      );
      assert(
        out.savedUnit === 'pi' && out.storedUnit === 'pi' && out.restoredUnit === 'pi',
        'angle-unit JSON and localStorage persistence'
      );
      assert(out.oldUnit === 'radians', 'old JSON without angleUnit loads as radians');
      close(out.degree60, Math.PI / 3, 1e-12, '60deg input');
      close(out.degreeSymbol, Math.PI / 3, 1e-12, '60° input');
      close(out.plain, 1.5, 1e-12, 'plain angle input is radians');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('readout decimals default to two, saved values win, and exact readouts stay exact', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          initial = initialState().decimals;
        fr.syncUI();
        const input = {
            value: document.getElementById('decimals').value,
            min: document.getElementById('decimals').min,
            max: document.getElementById('decimals').max,
          },
          data = JSON.parse(saveText());
        data.decimals = 9;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const saved = fr.state.decimals;
        delete data.decimals;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const missing = fr.state.decimals,
          missingInput = document.getElementById('decimals').value;
        data.decimals = 0;
        window.HyperFigApp.loadScene(JSON.stringify(data));
        const zero = fr.state.decimals;
        return {
          initial,
          input,
          saved,
          missing,
          missingInput,
          zero,
          degree: formatAngle(1.4995, 2, 'degrees').text,
          decimal: exactTex(1.4995, 2),
          pi: formatAngle(1.4995, 2, 'pi').text,
          exactDegree: formatAngle(Math.PI / 3, 2, 'degrees').text,
          exactPi: formatAngle(Math.PI / 3, 2, 'pi').body,
        };
      });
      assert(
        out.initial === 2 && out.missing === 2,
        'new figures and files without decimals default to 2'
      );
      assert(out.saved === 9, 'a scene keeps its saved decimals');
      assert(out.zero === 0, 'zero remains a valid saved precision');
      assert(
        out.input.value === '2' &&
          out.missingInput === '2' &&
          out.input.min === '0' &&
          out.input.max === '12',
        'the control shows 2 and keeps the 0–12 range: ' + JSON.stringify(out)
      );
      assert(
        out.degree === '85.92°' && out.decimal === '1.50' && out.pi === '0.48π',
        'default examples: ' + JSON.stringify(out)
      );
      assert(
        out.exactDegree === '60°' && out.exactPi === '\\frac{\\pi}{3}',
        'exact values stay exact: ' + JSON.stringify(out)
      );
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('angle arcs use defining-point sectors and value labels sit outside them without covering point labels', async () => {
    const { browser, page, errors } = await launchPage();
    try {
      await page.evaluate(() => document.fonts.ready);
      const out = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: true,
          });
        fr.commit();
        fr.render();
        const e = document.getElementById('angleUnit');
        e.value = 'degrees';
        e.dispatchEvent(new Event('change', { bubbles: true }));
        fr.render();
        const ad = measureData(a),
          dd = measureData(d),
          aArc = ad.arc[0],
          dArc = dd.arc[0],
          label = annotationItems(a, 'disk', true).find((it) => it.kind === 'label');
        const boxes = [A.id, D.id],
          rects = boxes.map((id) => {
            const point = document
              .querySelector(`#labelLayer > div[data-id="${id}"]`)
              .getBoundingClientRect();
            return { left: point.left, top: point.top, right: point.right, bottom: point.bottom };
          });
        const noOverlap = rects.every(
          (r) =>
            ![...document.querySelectorAll('#labelLayer > div[data-annotation]')].some((e) => {
              const m = e.getBoundingClientRect();
              return r.left < m.right && r.right > m.left && r.top < m.bottom && r.bottom > m.top;
            })
        );
        return {
          aArc,
          dArc,
          aTangents: ad.tangents,
          dTangents: dd.tangents,
          lp: label.point,
          admissibility: measurementPlacementReport(a, ad, 'disk'),
          aValue: ad.value,
          dValue: dd.value,
          dDegree: formatAngle(dd.value, fr.state.decimals, fr.state.angleUnit).body,
          tex: fr.exportTikZ(),
          wide: makeTikZSources({
            output: 'standalone',
            macros: 'inline',
            size: 'width',
            width: '8cm',
            boundary: true,
          }).tex,
          svg: fr.exportSVG(),
          noOverlap,
          rects,
        };
      });
      close(out.aArc[0].x, 0.2, 1e-9, 'first ray points toward B');
      close(out.aArc[0].y, 0, 1e-9);
      close(out.aArc.at(-1).x, 0.2 * Math.cos(Math.PI / 3), 1e-9, 'last ray points toward C');
      close(out.aArc.at(-1).y, 0.2 * Math.sin(Math.PI / 3), 1e-9);
      assert(
        out.admissibility?.admissible,
        'value label stays on-canvas within 25 px of its own arc'
      );
      close(out.aValue, Math.PI / 3, 1e-9, '60-degree angle');
      assert(
        Number.isFinite(out.dValue) && out.dValue > 0,
        'second geodesic measured value is unchanged'
      );
      assert(
        out.tex.includes('60^\\circ') && !out.tex.includes('60.000000'),
        'exact degree is simple, not fixed to six decimals'
      );
      assert(out.tex.includes(out.dDegree), 'non-exact degree keeps requested decimals');
      assert(
        out.noOverlap,
        'actual A/D point-label and measurement-label rectangles overlap: ' +
          JSON.stringify(out.rects)
      );
      assert(
        out.svg.includes('60') && out.svg.includes(out.dDegree.slice(0, 7)),
        'SVG carries the same angle labels'
      );
      if (latexCheck.status === 0) compileTikZ('hyperfig-angle-label-sector', out.wide, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('TikZ sources and SVG preserve measurement-label and named-style colours', async () => {
    const { browser, page, errors } = await launchPage();
    const labelColours = (tex, id) => {
      const lines = tex.split('\n'),
        out = {};
      for (let i = 0; i < lines.length; i++)
        if (/^\s*% o\d+ measurement label$/.test(lines[i])) {
          const m = /^\s*% (o\d+) measurement label$/.exec(lines[i]);
          out[m[1]] = lines[i + 1];
        }
      return id ? out[id] : out;
    };
    try {
      const out = await page.evaluate(() => {
        window.HyperFig.state.styles = clonePreset('paper');
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.5, 0)),
          C = fr.constructPoint(H.C(0.25, Math.sqrt(3) / 4)),
          D = fr.constructPoint(H.C(0.1, 0.05)),
          E = fr.constructPoint(H.C(0.3, 0.12)),
          F = fr.constructPoint(H.C(0.02, 0.25));
        const ab = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          ac = fr.newObject('geodesic', { parents: [A.id, C.id] }),
          de = fr.newObject('geodesic', { parents: [D.id, E.id] }),
          df = fr.newObject('geodesic', { parents: [D.id, F.id] });
        const a = fr.newObject('measure', {
            parents: [ab.id, ac.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          }),
          d = fr.newObject('measure', {
            parents: [de.id, df.id],
            mode: 'angle',
            show: true,
            annotateName: false,
          });
        fr.commit();
        fr.render();
        const items = fr.exportItems(),
          tex = tikzExportSources(items, 'disk', 'paper', { boundary: true }).tex,
          svg = fr.exportSVG(),
          doc = new DOMParser().parseFromString(svg, 'image/svg+xml'),
          annPaths = [...doc.querySelectorAll('path.annotation')].map((e) => ({
            id: e.dataset.owner || e.dataset.id || e.parentElement?.dataset.id,
            stroke: e.getAttribute('stroke'),
            width: e.getAttribute('stroke-width'),
            dash: e.getAttribute('stroke-dasharray'),
          })),
          annTexts = [...doc.querySelectorAll('.textbox[data-id$="-annotation"] text')].map((e) =>
            e.getAttribute('fill')
          );
        fr.setOverride([a.id], 'color', '#1769aa');
        fr.setOverride([a.id], 'width', 1.6);
        fr.setOverride([a.id], 'dash', '1.2 2');
        fr.setOverride([A.id], 'color', '#c0102a');
        fr.setOverride([ab.id], 'color', '#c0102a');
        fr.setOverride([ab.id], 'width', 1.6);
        fr.setOverride([ab.id], 'dash', '1.2 2');
        fr.commit();
        fr.render();
        const customTex = tikzExportSources(fr.exportItems(), 'disk', 'paper', {
            boundary: true,
          }).tex,
          customSvg = fr.exportSVG(),
          customDoc = new DOMParser().parseFromString(customSvg, 'image/svg+xml'),
          customPaths = [...customDoc.querySelectorAll('path.annotation')].map((e) => ({
            id: e.dataset.owner || e.dataset.id || e.parentElement?.dataset.id,
            stroke: e.getAttribute('stroke'),
            width: e.getAttribute('stroke-width'),
            dash: e.getAttribute('stroke-dasharray'),
          })),
          customTexts = [
            ...customDoc.querySelectorAll('.textbox[data-id$="-annotation"] text'),
          ].map((e) => ({ id: e.closest('.textbox').dataset.id, fill: e.getAttribute('fill') })),
          point = [...customDoc.querySelectorAll('[data-id="' + A.id + '"]')]
            .filter((e) => e.classList.contains('point'))
            .map((e) => ({ fill: e.getAttribute('fill'), stroke: e.getAttribute('stroke') }));
        return {
          a: a.id,
          d: d.id,
          A: A.id,
          tex,
          svg,
          annPaths,
          annTexts,
          customTex,
          customPaths,
          customTexts,
          point,
        };
      });
      const lines = out.tex.split('\n'),
        arcLines = lines.filter((l) => l.trim().startsWith('\\draw[hypArcStyle'));
      assert(
        arcLines.length === 2 &&
          arcLines.every(
            (l) =>
              l.trim().startsWith('\\draw[hypArcStyle,measurement]') &&
              !l.includes('measurement,hypArcStyle')
          ),
        'measurement arcs keep base then named style: ' + arcLines.join(' | ')
      );
      assert(
        labelColours(out.tex, out.a).trim().startsWith('\\hypLabelD[measurementLabel]') &&
          labelColours(out.tex, out.d).trim().startsWith('\\hypLabelD[measurementLabel]') &&
          out.tex.includes('measurementLabel/.style={text=red!70!black'),
        'each default measurement label uses the named red!70!black style: ' +
          JSON.stringify(labelColours(out.tex))
      );
      assert(
        labelColours(out.customTex, out.a)?.trim() === '\\definecolor{hypLn}{RGB}{23,105,170}' &&
          labelColours(out.customTex, out.d).trim().startsWith('\\hypLabelD[measurementLabel]'),
        'per-measurement override colours only its own label: ' +
          JSON.stringify(labelColours(out.customTex))
      );
      assert(
        lines.some((l) => l.trim().startsWith('\\hypLabelD[measurementLabel]')),
        'measurementLabel follows hypLabelStyle'
      );
      assert(
        out.annPaths.length === 2 &&
          out.annPaths.every(
            (p) => p.stroke === '#b30000' && Number(p.width) === 0.6 && p.dash === 'none'
          ),
        'default SVG marks match the canvas: ' + JSON.stringify(out.annPaths)
      );
      assert(
        out.annTexts.length >= 2 && out.annTexts.every((c) => c === '#b30000'),
        'default SVG value glyphs are measurement red!70!black: ' + JSON.stringify(out.annTexts)
      );
      assert(
        out.customTexts.some((t) => t.id === out.a + '-annotation' && t.fill === '#1769aa'),
        'SVG overridden value glyph is blue'
      );
      assert(
        out.customTexts.some((t) => t.id === out.d + '-annotation' && t.fill === '#b30000'),
        'other SVG value glyph stays orange'
      );
      const overridden = out.customPaths.filter((p) => p.id === out.a),
        other = out.customPaths.filter((p) => p.id === out.d);
      assert(
        overridden.length &&
          overridden.every(
            (p) => p.stroke === '#1769aa' && p.width === '1.6' && p.dash === '1.2 2'
          ),
        'SVG measurement override follows colour, width and dash: ' + JSON.stringify(overridden)
      );
      assert(
        other.length && other.every((p) => p.stroke === '#b30000'),
        'other measurement stays red!70!black'
      );
      assert(
        out.point.length && out.point.every((p) => p.fill === '#c0102a' || p.stroke === '#c0102a'),
        'custom point keeps its colour in SVG'
      );
      assert(
        out.customTex.includes('\\hypDiameter[main,hypLn,line width=1.6pt,dotted]') &&
          out.customTex.includes('\\definecolor{hypLn}{RGB}{192,16,42}'),
        'geodesic overrides stay after its named style'
      );
      if (latexCheck.status === 0)
        compileTikZ('hyperfig-r37-measurement-label-colour', out.tex, true);
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });

test('measurement value labels drag in model coordinates, export, crop, reset, persist, and undo/redo', async () => {
    const { browser, page, errors } = await launchPage();
    const labelBlock = (tex, id) => {
      const lines = tex.split('\n'),
        i = lines.findIndex((line) => line.trim() === '% ' + id + ' measurement label');
      assert(i >= 0, id + ': label comment missing');
      return lines
        .slice(i)
        .join('\n')
        .split(/\n[ \t]*% /)[0];
    };
    const naturalPoint = (tex, id) => {
      const m = /\\hypLabel[AD]\[[^\]]*\]\s*\{(-?[\d.]+)\}\s*\{(-?[\d.]+)\}/.exec(labelBlock(tex, id));
      assert(m, labelBlock(tex, id));
      return { x: +m[1], y: +m[2] };
    };
    const svgPoint = (svg, id) => {
      const m = new RegExp(
        '<g class="textbox" data-id="' +
          id +
          '-annotation" transform="translate\\((-?[\\d.]+) (-?[\\d.]+)\\)">'
      ).exec(svg);
      assert(m, id + ': flattened SVG label missing');
      return { x: +m[1], y: +m[2] };
    };
    try {
      await page.evaluate(() => document.fonts.ready);
      const setup = await page.evaluate(() => {
        const fr = window.HyperFig,
          H = window.HyperGeometry;
        window.confirm = () => true;
        fr.state.objects = [];
        exportPrefs.boundary = true;
        const A = fr.constructPoint(H.C(0, 0)),
          B = fr.constructPoint(H.C(0.45, 0)),
          D = fr.constructPoint(H.C(0, 0.45));
        const g = fr.newObject('geodesic', { parents: [A.id, B.id] }),
          h = fr.newObject('geodesic', { parents: [A.id, D.id] }),
          poly = fr.newObject('polygon', { parents: [A.id, B.id, D.id] });
        const angle = fr.newObject('measure', { parents: [g.id, h.id], mode: 'angle', show: true }),
          distance = fr.newObject('measure', { parents: [A.id, B.id], mode: 'auto', show: true }),
          area = fr.newObject('measure', { parents: [poly.id], mode: 'area', show: true });
        fr.commit();
        fr.render();
        const ids = { angle: angle.id, distance: distance.id, area: area.id },
          point = (id) =>
            annotationItems(
              fr.state.objects.find((o) => o.id === id),
              'disk',
              true
            ).find((it) => it.kind === 'label').point;
        const options = () => ({
          output: 'standalone',
          macros: 'inline',
          size: 'natural',
          boundary: true,
        });
        window.__round31 = {
          ids,
          defaultPoint: point(angle.id),
          natural: makeTikZSources(options()).tex,
          wide: makeTikZSources({ ...options(), size: 'width', width: '8cm' }).tex,
          svg: fr.exportSVG(),
        };
        return {
          ids,
          defaultPoint: window.__round31.defaultPoint,
          natural: window.__round31.natural,
          wide: window.__round31.wide,
          svg: window.__round31.svg,
          labelCount: document.querySelectorAll('#labelLayer .tex-measure').length,
        };
      });
      assert(
        setup.labelCount === 3,
        'angle, distance and area values must all be draggable overlays'
      );
      const id = setup.ids.angle,
        selector = `#labelLayer .tex-measure[data-measure-label="${id}"]`,
        box = await page.locator(selector).boundingBox();
      assert(box, 'angle value has no pointer target');
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        end = { x: from.x + 150, y: from.y - 100 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
      await settleView(page);
      const moved = await page.evaluate(
        ({ id, end }) => {
          const fr = window.HyperFig,
            o = fr.state.objects.find((x) => x.id === id),
            offset = o.labelOffset,
            rect = document.getElementById('canvas').getBoundingClientRect(),
            z = fromScreen({ x: end.x - rect.left, y: end.y - rect.top });
          const expected = measurementLabelOffsetFromPoint(o, measureData(o), z),
            position = measurementLabelPoint(o, measureData(o), 'disk', true),
            item = annotationItems(o, 'disk', true).find((it) => it.kind === 'label'),
            before = window.__round31.defaultPoint;
          const options = () => ({
              output: 'standalone',
              macros: 'inline',
              size: 'natural',
              boundary: true,
            }),
            natural = makeTikZSources(options()).tex,
            wide = makeTikZSources({ ...options(), size: 'width', width: '8cm' }).tex,
            svg = fr.exportSVG();
          const saved = JSON.parse(saveText()).objects.find((x) => x.id === id),
            stored = JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions'));
          fr.undo();
          const undone = {
            offset: fr.state.objects.find((x) => x.id === id).labelOffset || null,
            stored: JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions')),
          };
          fr.redo();
          const redone = fr.state.objects.find((x) => x.id === id).labelOffset;
          fr.selected = new Set([id]);
          fr.updateInspector();
          fr.render();
          exportPrefs.boundary = false;
          const crop = exportContentBox(),
            clone = exportSvgSkeleton();
          clone.setAttribute('width', size().w);
          clone.setAttribute('height', size().h);
          clone.style.cssText =
            'position:fixed;left:-10000px;top:0;width:' +
            size().w +
            'px;height:' +
            size().h +
            'px;visibility:hidden;pointer-events:none';
          document.body.appendChild(clone);
          const rootRect = clone.getBoundingClientRect(),
            glyph = clone
              .querySelector('.textbox[data-id="' + id + '-annotation"]')
              .getBoundingClientRect(),
            glyphBox = {
              x0: glyph.left - rootRect.left,
              y0: glyph.top - rootRect.top,
              x1: glyph.right - rootRect.left,
              y1: glyph.bottom - rootRect.top,
            };
          clone.remove();
          const cropped = makeTikZSources({ ...options(), boundary: false, margin: '2mm' }).tex,
            croppedWide = makeTikZSources({
              ...options(),
              size: 'width',
              width: '8cm',
              boundary: false,
              margin: '2mm',
            }).tex,
            croppedSvg = fr.exportSVG();
          exportPrefs.boundary = true;
          return {
            offset,
            expected,
            position,
            item: item.point,
            screen: toScreen(position),
            before,
            natural,
            wide,
            svg,
            savedOffset: saved.labelOffset,
            stored,
            undone,
            redone,
            inspector: document.getElementById('resetLabelPosition')?.textContent || '',
            crop,
            glyphBox,
            cropped,
            croppedWide,
            croppedSvg,
          };
        },
        { id, end }
      );
      close(moved.offset.x, moved.expected.x, 1e-10, 'stored local x');
      close(moved.offset.y, moved.expected.y, 1e-10, 'stored local y');
      assert(
        moved.savedOffset &&
          moved.savedOffset.x === moved.offset.x &&
          moved.stored[id]?.y === moved.offset.y,
        'scene JSON and localStorage retain the dragged local offset'
      );
      assert(
        !moved.undone.offset && !moved.undone.stored[id],
        'undo clears both the custom label and its browser-local copy'
      );
      close(moved.redone.x, moved.offset.x, 1e-12, 'redo x');
      close(moved.redone.y, moved.offset.y, 1e-12, 'redo y');
      assert(moved.inspector === 'Reset label position', 'Selection inspector offers label reset');
      close(moved.item.x, moved.position.x, 1e-10, 'TikZ x is the transported model position');
      close(moved.item.y, moved.position.y, 1e-10, 'TikZ y is the transported model position');
      for (const tex of [moved.natural, moved.cropped]) {
        const p = naturalPoint(tex, id);
        close(p.x, moved.item.x, 5.1e-5, 'natural/cropped TikZ x is within four-decimal rounding');
        close(p.y, moved.item.y, 5.1e-5, 'natural/cropped TikZ y is within four-decimal rounding');
      }
      for (const tex of [moved.wide, moved.croppedWide]) {
        const block = labelBlock(tex, id);
        assert(
          !block.includes('*3/\\hypWidthScale}'),
          'a dragged label scales with the figure, not the paper-fixed default'
        );
        assert(tex.includes('scale=\\hypWidthScale'), '8cm mode uses its computed scale');
        assert(
          !/pgfresetboundingbox/.test(tex),
          'TikZ measures the complete picture instead of imposing a second bounding box'
        );
      }
      await settleView(page);
      const current = await page.evaluate((id) => {
          const o = HyperFig.state.objects.find((x) => x.id === id);
          return {
            svg: exportSVG(),
            point: toScreen(measurementLabelPoint(o, measureData(o), 'disk', true)),
          };
        }, id),
        s1 = svgPoint(current.svg, id);
      close(s1.x, current.point.x, 0.01, 'uncropped SVG matches canvas x in one frame');
      close(s1.y, current.point.y, 0.01, 'uncropped SVG matches canvas y in one frame');
      assert(
        moved.glyphBox.x0 >= moved.crop.x0 - 0.1 &&
          moved.glyphBox.y0 >= moved.crop.y0 - 0.1 &&
          moved.glyphBox.x1 <= moved.crop.x1 + 0.1 &&
          moved.glyphBox.y1 <= moved.crop.y1 + 0.1,
        'crop includes the whole moved glyph label: ' + JSON.stringify(moved)
      );
      const cs = svgPoint(moved.croppedSvg, id),
        vb = (moved.croppedSvg.match(/viewBox="([^"]+)"/) || [])[1].split(/\s+/).map(Number);
      close(cs.x, s1.x, 0.01, 'cropped SVG keeps x placement');
      close(cs.y, s1.y, 0.01, 'cropped SVG keeps y placement');
      assert(
        vb[0] <= moved.glyphBox.x0 &&
          vb[1] <= moved.glyphBox.y0 &&
          vb[0] + vb[2] >= moved.glyphBox.x1 &&
          vb[1] + vb[3] >= moved.glyphBox.y1,
        'cropped SVG viewBox contains the moved glyph label'
      );
      if (latexCheck.status === 0) {
        compileTikZ('hyperfig-measurement-label-natural', moved.natural, true);
        compileTikZ('hyperfig-measurement-label-width', moved.wide, true);
        compileTikZ('hyperfig-measurement-label-cropped-width', moved.croppedWide, true);
      }

      await page.locator(selector).click({ button: 'right' });
      await page.click('[data-ctx="reset-label-position"]');
      await page.waitForTimeout(120);
      assert(
        await page.evaluate(
          (id) => !window.HyperFig.state.objects.find((o) => o.id === id).labelOffset,
          id
        ),
        'context-menu reset deletes the custom position'
      );
      setup.defaultPoint = await page.evaluate((id) => {
        const o = objectById(id);
        return annotationItems(o, 'disk', true).find((item) => item.kind === 'label').point;
      }, id);
      const box2 = await page.locator(selector).boundingBox(),
        from2 = { x: box2.x + box2.width / 2, y: box2.y + box2.height / 2 };
      await page.mouse.move(from2.x, from2.y);
      await page.mouse.down();
      await page.mouse.move(from2.x + 48, from2.y + 27, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(120);
      const savedCustom = await page.evaluate((id) => {
        const text = saveText(),
          o = window.HyperFig.state.objects.find((x) => x.id === id);
        return { text, offset: o.labelOffset };
      }, id);
      assert(
        savedCustom.offset,
        'second drag establishes a position for double-click and scene-load checks'
      );
      assert(
        (await page.evaluate(() => document.getElementById('resetLabelPosition')?.textContent)) ===
          'Reset label position',
        'inspector reset stays available after the second drag'
      );
      await page.locator(selector).dblclick();
      await page.waitForTimeout(120);
      const afterDouble = await page.evaluate((id) => {
        const fr = window.HyperFig,
          o = fr.state.objects.find((x) => x.id === id);
        return {
          offset: o.labelOffset || null,
          point: annotationItems(o, 'disk', true).find((it) => it.kind === 'label').point,
        };
      }, id);
      assert(!afterDouble.offset, 'double-click reset deletes the custom position');
      close(afterDouble.point.x, setup.defaultPoint.x, 1e-10, 'double-click restores default x');
      close(afterDouble.point.y, setup.defaultPoint.y, 1e-10, 'double-click restores default y');
      const loaded = await page.evaluate(
        ({ text, id }) => {
          const fr = window.HyperFig,
            absolute = measurementLabelPoint(
              fr.state.objects.find((o) => o.id === id),
              measureData(fr.state.objects.find((o) => o.id === id)),
              'disk',
              true
            ),
            legacy = JSON.parse(text),
            old = legacy.objects.find((o) => o.id === id);
          delete old.labelOffset;
          old.labelPosition = absolute;
          window.HyperFigApp.loadScene(JSON.stringify(legacy));
          let o = fr.state.objects.find((x) => x.id === id);
          const converted = o.labelOffset,
            absoluteAfter = measurementLabelPoint(o, measureData(o), 'disk', true),
            oldAbsolute = o.labelPosition || null;
          const pixels = JSON.parse(text);
          delete pixels.objects.find((o) => o.id === id).labelOffset;
          pixels.objects.find((o) => o.id === id).labelOffset = { angle: 0.2757, dist: 134.3 };
          window.HyperFigApp.loadScene(JSON.stringify(pixels));
          o = fr.state.objects.find((x) => x.id === id);
          const point = annotationItems(o, 'disk', true).find((it) => it.kind === 'label').point,
            stored = JSON.parse(localStorage.getItem('hyperfig.measurementLabelPositions')),
            oldOffset = o.labelOffset || null;
          window.HyperFigApp.loadScene(text);
          return {
            converted,
            absolute,
            absoluteAfter,
            oldAbsolute,
            point,
            stored,
            oldOffset,
            restored: fr.state.objects.find((x) => x.id === id).labelOffset,
          };
        },
        { text: savedCustom.text, id }
      );
      close(
        loaded.absoluteAfter.x,
        loaded.absolute.x,
        1e-10,
        '367 absolute x converts to the current frame'
      );
      close(
        loaded.absoluteAfter.y,
        loaded.absolute.y,
        1e-10,
        '367 absolute y converts to the current frame'
      );
      assert(!loaded.oldAbsolute, 'absolute labelPosition is migrated away');
      assert(
        !loaded.stored[id] && !loaded.oldOffset,
        'legacy JSON drops the Round-31 pixel offset and clears the browser-local map'
      );
      close(loaded.point.x, setup.defaultPoint.x, 1e-10, 'legacy JSON uses default x');
      close(loaded.point.y, setup.defaultPoint.y, 1e-10, 'legacy JSON uses default y');
      close(loaded.restored.x, savedCustom.offset.x, 1e-12, 'saved JSON restores its own local x');
      close(loaded.restored.y, savedCustom.offset.y, 1e-12, 'saved JSON restores its own local y');
      assert(!errors.length, errors.join(' | '));
    } finally {
      await browser.close();
    }
  });
