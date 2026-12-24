const EXPORT_QUANTITY_KEYS = [
  'x',
  'y',
  'radius',
  'distance',
  'level',
  'angle',
  'space',
  'second',
  'start',
  'p',
  'q',
  'r',
  'layers',
  'depth',
  'n',
  'k',
  't',
  'figureSize',
];
function validateSceneForExport() {
  if (state.gridStep !== undefined && state.gridStep !== null)
    validateScalarInput(state.gridStep, 'Grid spacing');
  for (const o of state.objects) {
    for (const key of EXPORT_QUANTITY_KEYS)
      if (o[key] !== undefined && o[key] !== null) validateScalarInput(o[key], isoObjectName(o));
    if (o.type === 'circle' && o.radius !== undefined && !(val(o.radius) > 0))
      throw Error('Circle radius must be positive and finite.');
    for (const matrix of [o.matrix, o.matrixImag]) if (matrix) validateMatrixInput(matrix);
  }
}
function validateScalarInput(expr, label, options = {}) {
  const value = finiteExpression(expr, label);
  if (options.positive && !(value > 0)) throw Error(label + ' must be positive and finite.');
  return value;
}
function validateMatrixInput(matrix) {
  const entries = Array.isArray(matrix)
    ? matrix.flatMap((row) => (Array.isArray(row) ? row : [row]))
    : ['a', 'b', 'c', 'd'].flatMap((key) =>
        matrix[key]
          ? ['x', 'y'].map((part) => matrix[key][part]).filter((value) => value !== undefined)
          : []
      );
  if (!entries.length) throw Error('Matrix entries must be finite.');
  for (const entry of entries) validateScalarInput(entry, 'Matrix entry');
}
function exportItems(forSvg = false) {
  validateSceneForExport();
  const items = [];
  for (const o of objectsInDrawOrder()) {
    if (!o.visible || !layerOK(o) || o.type === 'gtri' || o.type === 'isometry') continue;
    if (o.type === 'rightAngleMarker') {
      if (o.show)
        items.push(
          ...annotationItems(o, state.view.model, !forSvg).filter((it) => it.kind !== 'label')
        );
      continue;
    }
    if (o.type === 'measure' || o.sourceType === 'measure') {
      if (o.show) {
        const ann = annotationItems(o, state.view.model, !forSvg);
        if (forSvg)
          for (const it of ann) {
            if (it.point) it.point = screenFromModel(it.point);
            if (it.points) it.points = it.points.map(screenFromModel);
            if (it.vertex) it.vertex = screenFromModel(it.vertex);
          }
        items.push(...ann);
      }
      continue;
    }
    const r = worldResult(resolve(o.id));
    if (!r || r.kind === 'error') continue;
    const base = {
        id: o.id,
        comment: exportObjectComment(o, r),
        definition: exportDefinitionFor(o, r, state.view.model),
        styleName: o.style || 'main',
        override: o.override ? { ...o.override } : undefined,
        gtriCrossed: o.gtriCrossed || undefined,
        clipPoints: clipDomainFor(o),
        groups: groupAncestry(o.id),
        style:
          (o.style || 'main') +
          (o.override
            ? ' ' +
              Object.keys(o.override)
                .map((k) => `${k}=${o.override[k]}`)
                .join(' ')
            : ''),
      },
      p = r.point && chartPoint(r.point);
    if (r.kind === 'coordinateGrid') {
      items.push(...coordinateGridExportItems(o, r, state.view.model));
      continue;
    }
    if (r.kind === 'triangleTiling') {
      items.push(...triangleTilingExportItems(o, r, state.view.model));
      continue;
    }
    if (r.kind === 'tessellation') {
      for (const [i, poly] of r.tessellation.polygons.entries()) {
        const sides = tilingSides(poly, state.view.model);
        items.push({
          ...base,
          id: o.id + '-tile-' + i,
          comment: `tile ${i + 1} of {${o.p},${o.q}} tessellation (${o.id})`,
          kind: 'tilePolygon',
          sides,
          points: sides.flatMap((s) => s.points || [s.a, s.b]),
          filled: !!tilingFirstFill(o, 'light', 'main'),
          fillColor: tilingFirstFill(o, 'light', 'main')?.color,
          fillOpacity: tilingFirstFill(o, 'light', 'main')?.opacity,
          outline: true,
        });
      }
      continue;
    }
    if (state.view.model === 'klein') {
      const K = H.klein;
      if (r.kind === 'point') items.push({ ...base, kind: 'point', point: K(r.point) });
      else if (r.kind === 'measure')
        items.push({ ...base, kind: 'label', point: K(r.point), text: texMathText(r.text) });
      else if (r.kind === 'geodesic') items.push({ ...base, kind: 'geodesic', geo: r.geo });
      else if (r.kind === 'polygon')
        items.push({
          ...base,
          kind: 'polygon',
          points: polygonGeodesicOutline(r.points, 'klein'),
          ...polygonExportFill(o),
        });
      else
        for (const branch of samplesFor(r))
          items.push({
            ...base,
            kind: 'path',
            points: branch.filter((z) => H.abs(z) < 1 - 1e-9).map(K),
          });
      if (o.label && r.kind !== 'measure' && r.kind !== 'tessellation')
        items.push(...labelItemsFor(o, r, 'klein'));
      continue;
    }
    if (state.view.model === 'halfplane' || state.view.model === 'band') {
      if (r.kind === 'point') items.push({ ...base, kind: 'point', point: p });
      else if (r.kind === 'measure')
        items.push({
          ...base,
          kind: 'label',
          point: modelPoint(r.point),
          text: texMathText(r.text),
        });
      else if (r.kind === 'polygon')
        items.push({
          ...base,
          kind: 'polygon',
          points: polygonGeodesicOutline(r.points, state.view.model),
          ...polygonExportFill(o),
        });
      else
        for (const branch of samplesFor(r))
          items.push(
            state.view.model === 'halfplane'
              ? circularExportItem(base, branch, state.view.model)
              : { ...base, kind: 'path', points: branch.map(chartPoint) }
          );
      if (o.label && r.kind !== 'measure' && r.kind !== 'tessellation')
        items.push(...labelItemsFor(o, r, state.view.model));
      continue;
    }
    switch (r.kind) {
      case 'point':
        items.push({ ...base, kind: 'point', point: r.point });
        break;
      case 'geodesic':
        items.push({ ...base, kind: 'geodesic', geo: r.geo });
        break;
      case 'segment':
      case 'ray':
        if (base.definition)
          items.push({
            ...base,
            kind: r.kind,
            geo: r.geo,
            ...(r.kind === 'ray' ? { b: r.to } : {}),
          });
        else
          for (const branch of samplesFor(r)) items.push(circularExportItem(base, branch, 'disk'));
        break;
      case 'circle':
        items.push({
          ...base,
          kind: 'circle',
          center: r.center,
          radiusTex:
            r.radiusExpr && !H.isNumericExpr(r.radiusExpr)
              ? exportQuantity(r.radiusExpr)
              : r.radius.toFixed(6),
          radiusPGF: r.radiusExpr
            ? pgfExpression(r.radiusExpr, parameterValues())
            : r.radius.toFixed(6),
          measureTex:
            r.radiusExpr && !H.isNumericExpr(r.radiusExpr)
              ? 'radius = ' + exportQuantity(r.radiusExpr)
              : null,
        });
        break;
      case 'hypercycle':
        items.push({
          ...base,
          kind: 'hypercycle',
          circles: r.hypercycle.branches,
          measureTex:
            o.distance && !H.isNumericExpr(o.distance) ? exportQuantity(o.distance) : null,
        });
        break;
      case 'horocycle':
        items.push({
          ...base,
          kind: 'horocycle',
          xi: r.horocycle.xi,
          point: r.point,
          measureTex: r.level && !H.isNumericExpr(r.level) ? exportQuantity(r.level) : null,
        });
        break;
      case 'commonPerp':
        if (r.geodesic)
          items.push({
            ...base,
            kind: 'geodesic',
            geo: r.geodesic,
            measureTex: 'distance ' + fmt(r.distance),
          });
        break;
      case 'measure':
        items.push({ ...base, kind: 'label', point: r.point, text: texMathText(r.text) });
        break;
      case 'text': {
        if (!r.point || !String(r.text || '').trim()) break;
        const at = chartPoint(r.point),
          p2 = at;
        items.push({
          ...base,
          kind: 'text',
          point: p2,
          text: String(r.text),
          math: !!o.math,
          align: textAlign(o),
          fs: o.fs || 'normal',
          display: !!o.math,
          anchor: textAnchorFor(textAlign(o)),
        });
        break;
      }
      case 'polygon': {
        const points = [];
        r.points.forEach((v, i) =>
          points.push(
            ...H.geodesicSegmentSamples(
              H.geodesicFromPoints(v, r.points[(i + 1) % r.points.length]),
              v,
              r.points[(i + 1) % r.points.length],
              24
            ).slice(0, -1)
          )
        );
        const sides = r.points.map((v, i) => ({
          a: v,
          b: r.points[(i + 1) % r.points.length],
          points: H.geodesicSegmentSamples(
            H.geodesicFromPoints(v, r.points[(i + 1) % r.points.length]),
            v,
            r.points[(i + 1) % r.points.length],
            24
          ),
        }));
        items.push({ ...base, kind: 'polygon', points, sides, ...polygonExportFill(o) });
        break;
      }
      default:
        for (const branch of samplesFor(r)) items.push(circularExportItem(base, branch, 'disk'));
    }
    if (r.kind === 'wrapped' && r.showLength) {
      const at = wrappedLengthLabelPoint(o, r, true);
      items.push({
        ...base,
        id: o.id + '-length',
        kind: 'label',
        point: chartPoint(at),
        text:
          (r.primitive ? '$\\text{primitive }L = ' : '$L = ') +
          Number(r.length).toFixed(state.decimals) +
          '$',
        styleName: 'measurementLabel',
        annotation: true,
        anchor: 'west',
      });
    }
    if (o.label && r.kind !== 'measure' && r.kind !== 'tessellation')
      items.push(...labelItemsFor(o, r, 'disk'));
    if (r.kind === 'domain') items.push(...domainLabelItems(o, r, state.view.model));
  }
  return items;
}
// The TikZ items of a shown measurement: the mark (a perpendicular, a segment, an angle arc, a fill) and a label
// with the value in LaTeX (a fraction or a logarithm when the expression layer keeps it exact).
function annotationItems(o, model, tex) {
  const d = measureData(o);
  if (d.kind === 'unsupported') return [];
  const gtriPlacement =
      o.gtriName && !o.labelOffset && !o.labelPosition
        ? gtriLabelLayout(o, d, tex)?.placed.find((entry) => entry.label.key === o.partKey)
        : null,
    gtriFontScale = gtriPlacement?.fontScale || 1,
    annotationLabels = annotationLabelsForMeasurement(o),
    items = [];
  const M = (z) => {
    if (gtriPlacement?.orbital && model === 'klein') {
      const r2 = H.abs2(z);
      return r2 > 1 ? z : H.klein(z);
    }
    return modelPoint(z);
  };
  const formattedAngle =
    d.kind === 'angle'
      ? annotationText(
          null,
          d.kind,
          d.value,
          state.decimals,
          d.labels,
          state.angleUnit,
          labelDisplay(o)
        )
      : null;
  const val = o.gtriName
      ? d.kind === 'angle'
        ? formatAngle(d.value, state.decimals, state.angleUnit).body
        : Number.isFinite(d.value)
          ? Number(d.value).toFixed(state.decimals)
          : '\\infty'
      : d.kind === 'angle'
        ? formattedAngle.body
        : labelDisplay(o) === 'exact'
          ? exactTex(d.value, state.decimals)
          : Number(d.value).toFixed(tex ? Math.min(4, state.decimals) : state.decimals),
    name =
      o.annotateName && annotationLabels
        ? (o.gtriName
            ? gtriTexMeasurement(o, d).slice(1, -1).split(' = ')[0]
            : texMeasurementName(d.kind, annotationLabels)) + ' = '
        : '';
  const customLabel = measurementCustomLabel(o, d),
    angleRatio = tex ? 1 : (3 * 96) / 2.54 / state.view.scale;
  const label = (p, text, extra = {}) => {
    const custom = o.labelOffset || o.labelPosition,
      gtriBox = o.gtriName && tex ? gtriLabelLayout(o, d, tex)?.boxes[o.partKey] : null,
      metadata =
        custom || o.gtriName
          ? { orbital: !!gtriPlacement?.orbital, ...extra }
          : { paperFixedLabel: true, vertex: M(d.kind === 'angle' ? d.at : d.anchor), ...extra };
    return items.push({
      id: o.id + '-annotation',
      kind: 'label',
      annotation: true,
      comment: `${o.id} measurement label`,
      point: p,
      text: customLabel && tex ? customLabel.tex : text,
      screenTex: tex
        ? undefined
        : customLabel?.tex ||
          (gtriPlacement?.wrapped ? gtriWrappedMeasurement(o, d) : tlabel(name, val)),
      anchor: o.gtriName
        ? 'center'
        : custom
          ? 'base west'
          : (d.at && automaticReflexAngleLabelAnchor(o, d, p, M(d.at))) || 'west',
      align: o.gtriName ? 'center' : undefined,
      centreLabel: !!o.gtriName,
      preciseCoordinates: !!o.gtriName,
      labelBounds: gtriBox
        ? (() => {
            const px = 0,
              py = 0;
            return [
              { x: gtriBox.x0 - px, y: gtriBox.y0 - py },
              { x: gtriBox.x1 + px, y: gtriBox.y0 - py },
              { x: gtriBox.x1 + px, y: gtriBox.y1 + py },
              { x: gtriBox.x0 - px, y: gtriBox.y1 + py },
            ];
          })()
        : undefined,
      paperNodeSize: gtriPlacement
        ? {
            width: (30 * gtriPlacement.label.paperWidth) / gtriFontScale,
            height: (30 * gtriPlacement.label.paperHeight) / gtriFontScale,
            textWidth: gtriPlacement.label.paperTextWidth,
            textHeight: gtriPlacement.label.paperTextHeight,
          }
        : undefined,
      styleName: 'measurementLabel',
      override: o.override ? { ...o.override } : undefined,
      fontScale: gtriPlacement?.custom ? 1 : gtriFontScale,
      rotation: gtriPlacement?.rotation || 0,
      paint: (() => {
        const paint = annotationPaint(o);
        return gtriFontScale === 1
          ? paint
          : { ...paint, labelSize: (paint.labelSize || 12) * gtriFontScale };
      })(),
      ...metadata,
    });
  };
  const paths = [];
  if (d.path) paths.push(d.path);
  if (d.perp)
    paths.push(
      H.geodesicSegmentSamples(H.geodesicFromPoints(d.perp[0], d.perp[1]), d.perp[0], d.perp[1], 24)
    );
  if (d.segment)
    paths.push(
      H.geodesicSegmentSamples(
        H.geodesicFromPoints(d.segment[0], d.segment[1]),
        d.segment[0],
        d.segment[1],
        24
      )
    );
  if (d.segments) paths.push(...d.segments);
  if (d.kind === 'angle') {
    const ratio = angleRatio,
      marks = objectPaint({ style: 'measurement', override: o.override }).marks;
    for (const [n, path] of angleDecorationPaths(
      d,
      marks,
      usesRightAngleSquare(o, d),
      gtriRightAngleHidden(o, d)
    ).entries())
      items.push({
        rightAngle: usesRightAngleSquare(o, d),
        id: o.id + '-arc' + n,
        kind: 'angleArc',
        mark: true,
        comment: `${o.id} angle ${marks} ${n + 1}`,
        paperFixed: true,
        vertex: M(d.at),
        points: path.map((z) => H.add(d.at, H.scale(H.sub(z, d.at), ratio))).map((z) => M(z)),
        styleName: 'measurement',
        override: o.override ? { ...o.override } : undefined,
      });
  }
  if (d.kind === 'area' && d.points) {
    items.push({
      id: o.id + '-area',
      kind: 'polygon',
      mark: true,
      comment: `${o.id} area outline (geodesic sides)`,
      points: polygonGeodesicOutline(d.points, model),
      filled: true,
      fillOpacity: 0.08,
      fillExact: true,
      styleName: 'measurement',
      override: o.override ? { ...o.override } : undefined,
    });
  }
  if (d.kind !== 'area')
    for (const [n, ps] of paths.entries())
      items.push({
        id: o.id + '-mark' + n,
        kind: 'path',
        mark: true,
        comment: `${o.id} mark`,
        points: ps.map((z) => M(z)),
        styleName: 'measurement',
        override: o.override ? { ...o.override } : undefined,
      });
  if (gtriPlacement?.leader)
    items.push({
      id: o.id + '-label-leader',
      kind: 'leader',
      mark: true,
      comment: `${o.id} measurement label leader`,
      points: gtriPlacement.leader.map((z) =>
        gtriPlacement.orbital && model === 'klein' ? z : M(z)
      ),
      chartPoints: gtriPlacement.orbital && model === 'klein',
      outsideBoundary: !!gtriPlacement.orbital,
      styleName: 'measurement',
      override: { ...(o.override || {}), width: 0.3, color: '#808080' },
    });
  const plainAngleValue = o.gtriName
    ? d.kind === 'angle'
      ? formatAngle(d.value, state.decimals, state.angleUnit).text
      : Number.isFinite(d.value)
        ? Number(d.value).toFixed(state.decimals)
        : '∞'
    : d.kind === 'angle'
      ? formattedAngle.text
      : d.value === Infinity
        ? '∞'
        : labelDisplay(o) === 'exact'
          ? exactValue(d.value) || Number(d.value).toFixed(state.decimals)
          : Number(d.value).toFixed(state.decimals);
  label(
    o.gtriName && gtriPlacement?.orbital
      ? gtriPlacement.p
      : measurementLabelPoint(o, d, model, tex),
    customLabel
      ? customLabel.tex
      : tex && gtriPlacement?.wrapped
        ? gtriWrappedMeasurement(o, d)
        : tex
          ? tlabel(name, val)
          : name + plainAngleValue
  );
  return items;
}
// A measurement's name in LaTeX: \angle for an angle, \operatorname{d} for a distance.
function texMeasurementName(kind, labels) {
  const L = (labels || []).map((x) => x);
  if (kind === 'angle')
    return L.length >= 3 ? `\\angle(${L[1]};${L[0]},${L[2]})` : `\\angle(${L[0]},${L[1]})`;
  const nm = measurementName(kind, L);
  return nm
    .replace(/^d\(/, '\\operatorname{d}(')
    .replace(/^s\(/, 's(')
    .replace(/^area\(/, '\\operatorname{area}(');
}
function tlabel(name, val) {
  const body = (name ? name.replace(' = ', ' = ') : '') + val;
  return '$' + body.replace(/π/g, '\\pi ').replace(/(\d+)\\\\pi/g, '$1\\\\pi') + '$';
}
function texMathText(s) {
  return (
    '$' +
    s
      .replaceAll('−', '-')
      .replaceAll('∞', '\\infty ')
      .replaceAll('Infinity', '\\infty ')
      .replaceAll('π', '\\pi ')
      .replaceAll('°', '^\\circ ')
      .replaceAll('↔', '\\leftrightarrow ')
      .replaceAll('→', '\\to ') +
    '$'
  );
}
function exportTikZ() {
  refreshScreenTextBoxes();
  return tikzDocument(exportItems(), state.view.model, state.styles, false, currentLatex());
}
// Labels are typeset over the canvas (HTML), not in the SVG: before anything reads the items, their positions are
// brought up to date with the drawing, which is what the export and picking read.
function refreshScreenTextBoxes() {
  const layer = $('labelLayer');
  if (!layer) return;
  layoutLabelLayer();
}
function exportSvgSkeleton() {
  refreshScreenTextBoxes();
  const M = (z) => toScreen(z),
    items = exportItems(true);
  for (const o of objectsInDrawOrder()) {
    if (
      !o.visible ||
      !layerOK(o) ||
      o.type === 'measure' ||
      o.sourceType === 'measure' ||
      o.type === 'gtri' ||
      o.type === 'isometry' ||
      o.type === 'tessellation' ||
      !o.label ||
      !objectPaint(o).labelVisible
    )
      continue;
    const r = resolve(o.id);
    if (!r || r.kind === 'error') continue;
    const it = labelItem(o, r, state.view.model, M);
    if (it) items.push(it);
  }
  const texts = [];
  for (const o of objectsInDrawOrder()) {
    if (!o.visible || !layerOK(o) || o.type !== 'text') continue;
    const it = textItem(o, state.view.model, M, null);
    if (it) texts.push(it);
  }
  const boxItems = texts.concat(items.filter((i) => i.kind === 'text' || i.annotation)),
    clone = $('canvas').cloneNode(true);
  flattenTextBoxes(clone, boxItems);
  return clone;
}
function exportContentBox() {
  const { w, h } = size();
  if (state.view.model === 'halfplane' || state.view.model === 'band')
    return { x0: 0, y0: 0, x1: w, y1: h };
  const clone = exportSvgSkeleton();
  clone
    .querySelectorAll(
      'defs,[data-preview],[data-boundary],[data-grid],.hit,.handle,[data-selection-highlight],[data-marquee],#selectionLayer'
    )
    .forEach((e) => e.remove());
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  clone.style.cssText = `position:fixed;left:-10000px;top:0;width:${w}px;height:${h}px;visibility:hidden;pointer-events:none`;
  document.body.appendChild(clone);
  const rootRect = clone.getBoundingClientRect();
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const e of clone.querySelectorAll('path,rect,circle,line,polyline,polygon,text')) {
    let b;
    try {
      b = e.getBoundingClientRect();
    } catch (err) {
      continue;
    }
    if (![b.x, b.y, b.width, b.height].every(Number.isFinite) || (b.width === 0 && b.height === 0))
      continue;
    const x = b.x - rootRect.x,
      y = b.y - rootRect.y;
    if (getComputedStyle(e).display === 'none') continue;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + b.width);
    y1 = Math.max(y1, y + b.height);
  }
  for (const item of exportItems()) {
    const points = [];
    if (item.point) points.push(item.point);
    if (item.points) points.push(...item.points);
    if (item.geo) points.push(...item.geo.endpoints);
    for (const modelPoint of points) {
      const p = screenFromModel(modelPoint);
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  }
  clone.remove();
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: w, y1: h };
}
function resolveExportCssColours(clone) {
  const computed = getComputedStyle(document.documentElement),
    cache = new Map(),
    resolve = (value) =>
      value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (match, name) => {
        if (!cache.has(name)) {
          const colour = computed.getPropertyValue(name).trim();
          if (!colour) throw Error(`Cannot export unresolved CSS colour ${name}`);
          cache.set(name, colour);
        }
        return cache.get(name);
      });
  for (const e of [clone, ...clone.querySelectorAll('*')])
    for (const attribute of [...e.attributes])
      if (attribute.value.includes('var('))
        e.setAttribute(attribute.name, resolve(attribute.value));
  for (const style of clone.querySelectorAll('style'))
    style.textContent = resolve(style.textContent);
}
function exportSVG(background = exportPrefs.svgBackground || 'transparent') {
  render();
  refreshScreenTextBoxes();
  // the items' model points are what the SVG page draws (model to screen, y down): the file's only geometry
  const M = (z) => toScreen(z);
  const items = exportItems(true);
  for (const o of objectsInDrawOrder()) {
    if (
      !o.visible ||
      !layerOK(o) ||
      o.type === 'measure' ||
      o.sourceType === 'measure' ||
      o.type === 'gtri' ||
      o.type === 'isometry' ||
      o.type === 'tessellation' ||
      !o.label ||
      !objectPaint(o).labelVisible
    )
      continue;
    const r = resolve(o.id);
    if (!r || r.kind === 'error') continue;
    const it = labelItem(o, r, state.view.model, M);
    if (it) items.push(it);
  }
  // text objects are added here, not by exportItems, so the SVG gets their boxes in the page's pixels
  const texts = [];
  for (const o of objectsInDrawOrder()) {
    if (!o.visible || !layerOK(o) || o.type !== 'text') continue;
    const it = textItem(o, state.view.model, M, null);
    if (it) texts.push(it);
  }
  const boxItems = texts.concat(items.filter((i) => i.kind === 'text' || i.annotation));
  const clone = $('canvas').cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', size().w);
  clone.setAttribute('height', size().h);
  if (!exportPrefs.boundary) clone.querySelectorAll('[data-boundary]').forEach((e) => e.remove());
  const includeLabels = true;
  if (!includeLabels) clone.querySelectorAll('[data-label]').forEach((e) => e.remove());
  clone
    .querySelectorAll(
      '.hit,.handle,[data-edit-handle],[data-helper-handle],[data-preview],[data-selection-highlight],[data-gtri-ghost],[data-marquee],#selectionLayer'
    )
    .forEach((e) => e.remove());
  // the model boundary's clip keeps labels inside the disk; the export has no such frame
  if (includeLabels !== false) flattenTextBoxes(clone, boxItems);
  for (const e of clone.querySelectorAll('[data-id]')) {
    const o = objectById(e.dataset.id);
    if (!o) continue;
    const paint =
      e.dataset.annotation === '1' || e.classList.contains('annotation')
        ? objectPaint({ style: 'measurement', override: o.override }, 'light')
        : objectPaint(o, 'light');
    if (e.dataset.override) e.setAttribute('data-override', e.dataset.override);
    if (e.hasAttribute('stroke') && e.getAttribute('stroke') !== 'none')
      e.setAttribute('stroke', paint.stroke);
    if (e.hasAttribute('stroke-width')) e.setAttribute('stroke-width', paint['stroke-width']);
    if (e.hasAttribute('stroke-dasharray'))
      e.setAttribute('stroke-dasharray', paint['stroke-dasharray']);
    const tilingRole = e.dataset.tilingFill;
    if (tilingRole) {
      const spec =
        tilingRole === 'first'
          ? tilingFirstFill(o, 'light', e.dataset.fillLineStyle || o.style || 'main')
          : tilingRole === 'second'
            ? tilingSecondFill(o, 'light')
            : null;
      if (e.hasAttribute('fill')) e.setAttribute('fill', spec ? spec.color : 'none');
      if (e.hasAttribute('fill-opacity')) e.setAttribute('fill-opacity', spec ? spec.opacity : 0);
    } else {
      if (
        e.hasAttribute('fill') &&
        e.getAttribute('fill') !== 'none' &&
        e.getAttribute('fill') !== 'var(--canvas)'
      )
        e.setAttribute('fill', paint.stroke);
      if (e.hasAttribute('fill-opacity'))
        e.setAttribute('fill-opacity', paint['fill-opacity'] ?? 0.09);
    }
    if (e.dataset.label) e.setAttribute('fill', paint.stroke);
    if (e.hasAttribute('font-size') && Number(paint.labelSize))
      e.setAttribute('font-size', paint.labelSize);
  }
  if (!exportPrefs.boundary) {
    const b = exportContentBox(),
      m = Math.max(0, Number(exportPrefs.svgMarginPx) || 0),
      x = b.x0 - m,
      y = b.y0 - m,
      w = b.x1 - b.x0 + 2 * m,
      h = b.y1 - b.y0 + 2 * m;
    clone.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.dataset.cropped = 'true';
  }
  if (background === 'white') {
    const [x, y, width, height] = clone.getAttribute('viewBox').split(/\s+/).map(Number),
      rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [name, value] of Object.entries({
      x,
      y,
      width,
      height,
      fill: '#ffffff',
      'data-export-background': '1',
    }))
      rect.setAttribute(name, String(value));
    const defs = clone.querySelector('defs');
    if (defs) defs.after(rect);
    else clone.prepend(rect);
  }
  clone.setAttribute('data-generator', HYPERFIG_VERSION_LABEL);
  const metadata = document.createElementNS('http://www.w3.org/2000/svg', 'metadata');
  metadata.textContent = 'Generated by ' + HYPERFIG_VERSION_LABEL;
  clone.prepend(metadata);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent =
    '.label{font:13px system-ui,sans-serif;paint-order:stroke;stroke:#fff;stroke-width:3px}' +
    (clone.querySelector('.textbox') ? texFontStyles() : '');
  clone.prepend(style);
  resolveExportCssColours(clone);
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' +
    HYPERFIG_VERSION_LABEL +
    ' -->\n' +
    new XMLSerializer().serializeToString(clone)
  );
}
const SVG_SCENE_NS = 'https://hyperfig.app/ns/scene/1',
  SVG_ELEMENT_NS = 'http://www.w3.org/2000/svg',
  XHTML_ELEMENT_NS = 'http://www.w3.org/1999/xhtml';
function exportEditableSVG() {
  const source = exportSVG();
  // Build metadata as XML, never as JSON-derived markup. Splitting a CDATA end
  // delimiter also preserves arbitrary text fields without producing markup.
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
    metadata = doc.createElementNS(SVG_ELEMENT_NS, 'metadata'),
    scene = doc.createElementNS(SVG_SCENE_NS, 'hyperfig:scene');
  scene.setAttribute('version', '1');
  const json = saveText();
  let offset = 0;
  while (true) {
    const end = json.indexOf(']]>', offset);
    if (end < 0) {
      scene.appendChild(doc.createCDATASection(json.slice(offset)));
      break;
    }
    // Keep the two closing brackets in this section and the greater-than sign
    // for the next, so no individual CDATA body contains its end delimiter.
    scene.appendChild(doc.createCDATASection(json.slice(offset, end + 2)));
    offset = end + 2;
  }
  metadata.appendChild(scene);
  const rootStart = source.indexOf('<svg'),
    insertAt = source.indexOf('>', rootStart) + 1;
  if (rootStart < 0 || insertAt <= 0) throw Error('Could not write editable SVG metadata');
  // Insert into the paper export verbatim, so its only difference is metadata.
  return (
    source.slice(0, insertAt) +
    new XMLSerializer().serializeToString(metadata) +
    source.slice(insertAt)
  );
}
function sceneTextFromEditableSVG(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (
    doc.querySelector('parsererror') ||
    doc.documentElement.localName !== 'svg' ||
    doc.documentElement.namespaceURI !== SVG_ELEMENT_NS
  )
    throw Error('Invalid SVG: expected a well-formed SVG document.');
  if (doc.doctype)
    throw Error('This SVG cannot be opened because it has a document type declaration.');
  const scenes = doc.getElementsByTagNameNS(SVG_SCENE_NS, 'scene');
  if (!scenes.length) throw Error('This SVG does not contain an editable HyperFig scene.');
  if (scenes.length !== 1 || scenes[0].getAttribute('version') !== '1')
    throw Error('This SVG does not contain exactly one supported HyperFig scene.');
  const scene = scenes[0],
    metadata = scene.parentElement;
  if (!metadata || metadata.localName !== 'metadata' || metadata.namespaceURI !== SVG_ELEMENT_NS)
    throw Error('The HyperFig scene must be inside an SVG metadata element.');
  const activeElements = new Set([
    'script',
    'foreignobject',
    'iframe',
    'object',
    'embed',
    'audio',
    'video',
    'link',
  ]);
  for (const element of doc.querySelectorAll('*')) {
    if (
      element.namespaceURI === XHTML_ELEMENT_NS ||
      activeElements.has(element.localName.toLowerCase())
    )
      throw Error('This SVG contains active or HTML content and cannot be opened.');
    for (const attribute of element.attributes) {
      const name = attribute.localName.toLowerCase(),
        value = attribute.value.replace(/\s/g, '').toLowerCase();
      if (
        name.startsWith('on') ||
        ((name === 'href' || name.endsWith(':href')) &&
          (value.startsWith('javascript:') || value.startsWith('data:text/html')))
      )
        throw Error('This SVG contains active or HTML content and cannot be opened.');
    }
  }
  // loadScene performs exactly the same JSON validation as File → Open on JSON.
  return scene.textContent;
}
function openSceneText(text, name = '') {
  const isSVG =
    /\.svg$/i.test(name) || (!/\.json$/i.test(name) && /^(?:\s*<\?xml\b|\s*<svg\b)/i.test(text));
  const json = isSVG ? sceneTextFromEditableSVG(text) : text;
  loadScene(json);
  activeFileName = name || null;
  activeFileFormat = isSVG ? 'svg' : 'json';
  autosaveSuppressed = false;
  syncHeader();
  flushAutosave();
  return activeFileFormat;
}
async function exportPNG(scale = 1, background = 'transparent') {
  scale = Number(scale);
  if (![1, 2, 4].includes(scale)) throw Error('PNG scale must be 1, 2 or 4');
  if (!['transparent', 'white'].includes(background))
    throw Error('PNG background must be transparent or white');
  const source = exportSVG('transparent'),
    url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error('The SVG could not be rasterized as PNG'));
      image.src = url;
    });
    const dimensions = svgDimensionsFromExport(source),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(dimensions.width * scale));
    canvas.height = Math.max(1, Math.round(dimensions.height * scale));
    const ctx = canvas.getContext('2d');
    if (background === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG encoding failed'))), 'image/png')
    );
    return { blob, width: canvas.width, height: canvas.height, scale, background };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function svgDimensionsFromExport(source) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
    root = doc.documentElement,
    width = Number(root.getAttribute('width')),
    height = Number(root.getAttribute('height')),
    vb = (root.getAttribute('viewBox') || '0 0 1 1').split(/\s+/).map(Number);
  return {
    width: Number.isFinite(width) && width > 0 ? width : vb[2],
    height: Number.isFinite(height) && height > 0 ? height : vb[3],
  };
}
async function copySVGToClipboard() {
  const ok = await copyText(exportSVG());
  if (ok) passiveMessage('Copied SVG.');
  else message('SVG could not be copied', true);
  return ok;
}
async function transformDeflate(bytes, decompress = false) {
  const Ctor = decompress ? DecompressionStream : CompressionStream;
  if (
    (decompress && typeof DecompressionStream === 'undefined') ||
    (!decompress && typeof CompressionStream === 'undefined')
  )
    throw Error('This browser does not support deflate scene links.');
  const stream = new Blob([bytes]).stream().pipeThrough(new Ctor('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function base64url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function unbase64url(text) {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
async function shareSceneLink() {
  finishNudgeBurst();
  const encoded = base64url(await transformDeflate(new TextEncoder().encode(saveText()))),
    link = location.href.split('#')[0] + '#scene=' + encoded;
  const copied = await copyText(link);
  copied ? passiveMessage('Copied scene link.') : message('Scene link could not be copied.', true);
  return link;
}
async function openSharedScene() {
  if (!location.hash.startsWith('#scene=')) return false;
  try {
    if (state.objects.length && !confirm('Replace the current scene with the linked figure?')) {
      message('Shared scene not loaded.');
      return false;
    }
    const data = unbase64url(location.hash.slice(7)),
      json = new TextDecoder().decode(await transformDeflate(data, true));
    loadScene(json);
    passiveMessage('Scene loaded from shared link.');
    return true;
  } catch (e) {
    message('Invalid shared scene link: ' + e.message, true);
    return false;
  }
}
const EXPORT_PREFS_KEY = 'hyperfig.exportOptions';
let exportPrefs = {
  boundary: appSettings.export.boundary,
  margin: appSettings.export.margin,
  svgMarginPx: appSettings.export.svgMarginPx,
  svgBackground: appSettings.export.svgBackground || 'transparent',
};
try {
  const saved = JSON.parse(localStorage.getItem(EXPORT_PREFS_KEY) || 'null');
  if (saved) exportPrefs = { ...exportPrefs, ...saved };
} catch (e) {}
function saveExportPrefs() {
  try {
    const saved = { ...exportPrefs };
    if (saved.svgBackground === 'transparent') delete saved.svgBackground;
    localStorage.setItem(EXPORT_PREFS_KEY, JSON.stringify(saved));
  } catch (e) {}
}
const TIKZ_PREFS_KEY = 'hyperfig.tikzExport';
let tikzPrefs = {
  output: appSettings.export.output,
  macros: appSettings.export.macros,
  size: appSettings.export.size,
  width: appSettings.export.width,
};
try {
  const saved = JSON.parse(localStorage.getItem(TIKZ_PREFS_KEY) || 'null');
  if (saved) tikzPrefs = { ...tikzPrefs, ...saved };
} catch (e) {}
function tikzOptions() {
  const options = {
    output: $('tikzOutput').value,
    macros: $('tikzMacros').value,
    size: $('tikzSize').value,
    width: $('tikzWidth').value,
    boundary: $('tikzBoundary').checked,
    margin: $('tikzMargin').value,
    svgMarginPx: exportPrefs.svgMarginPx,
  };
  tikzPrefs = { ...options };
  exportPrefs = { ...exportPrefs, boundary: options.boundary, margin: options.margin };
  $('exportBoundary').checked = exportPrefs.boundary;
  saveExportPrefs();
  try {
    localStorage.setItem(TIKZ_PREFS_KEY, JSON.stringify(tikzPrefs));
  } catch (e) {}
  return options;
}
function makeTikZSources(options) {
  return tikzExportSources(exportItems(), state.view.model, state.styles, {
    ...options,
    latex: currentLatex(),
  });
}
function applyGlobalExportDefaults() {
  tikzPrefs = {
    output: appSettings.export.output,
    macros: appSettings.export.macros,
    size: appSettings.export.size,
    width: appSettings.export.width,
  };
  exportPrefs = {
    ...exportPrefs,
    boundary: appSettings.export.boundary,
    margin: appSettings.export.margin,
    svgMarginPx: appSettings.export.svgMarginPx,
    svgBackground: appSettings.export.svgBackground || 'transparent',
  };
  $('svgBackground').value = exportPrefs.svgBackground;
  saveExportPrefs();
  try {
    localStorage.setItem(TIKZ_PREFS_KEY, JSON.stringify(tikzPrefs));
  } catch (e) {}
}
function syncTikzOptions() {
  $('tikzWidth').disabled = $('tikzSize').value !== 'width';
  $('tikzMargin').disabled = $('tikzBoundary').checked;
}
function openTikZExport() {
  const d = $('tikzExportDialog');
  if (d.open) return;
  for (const k of ['output', 'macros', 'size'])
    if (['standalone', 'picture', 'inline', 'sty', 'natural', 'width'].includes(tikzPrefs[k]))
      $('tikz' + k[0].toUpperCase() + k.slice(1)).value = tikzPrefs[k];
  $('tikzWidth').value = tikzPrefs.width || '0.6\\textwidth';
  $('tikzBoundary').checked = exportPrefs.boundary;
  $('tikzMargin').value = exportPrefs.margin || '2mm';
  syncTikzOptions();
  d.showModal();
  $('tikzOutput').focus();
}
function downloadTikZ() {
  try {
    const result = makeTikZSources(tikzOptions());
    io.saveText('hyperfig-figure.tex', result.tex, 'text/x-tex');
    if (result.sty) io.saveText('hyperfig.sty', result.sty, 'text/x-tex');
    $('tikzExportDialog').close();
    passiveMessage(result.sty ? 'Downloaded TikZ and hyperfig.sty.' : 'Downloaded TikZ.');
  } catch (e) {
    message(e.message, true);
  }
}
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {}
  const area = document.createElement('textarea');
  area.value = text;
  area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  ($('tikzExportDialog').open ? $('tikzExportForm') : document.body).appendChild(area);
  area.focus();
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (e) {}
  area.remove();
  return copied;
}
async function copyTikZ() {
  try {
    const options = tikzOptions(),
      result = makeTikZSources(options),
      text = result.sty ? makeTikZSources({ ...options, output: 'picture' }).tex : result.tex,
      copied = await copyText(text);
    copied
      ? passiveMessage(result.sty ? 'Copied TikZ picture.' : 'Copied TikZ source.')
      : message('Clipboard copy failed.', true);
  } catch (e) {
    message(e.message, true);
  }
}
function printFigure() {
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position:fixed;left:-100000px;top:0;width:273mm;height:186mm;border:0;visibility:hidden';
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      setTimeout(() => frame.remove(), 1000);
    }
  };
  document.body.appendChild(frame);
  frame.srcdoc =
    '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}svg{display:block;width:auto;height:auto;max-width:100%;max-height:186mm;break-inside:avoid;page-break-inside:avoid}@page{size:A4 landscape;margin:12mm}</style>' +
    exportSVG();
}
function sceneFileName(format = activeFileFormat) {
  const base =
    String(state.name || 'Untitled')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .trim() || 'Untitled';
  return base + (format === 'svg' ? '.svg' : '.json');
}
function saveScene(format = activeFileFormat) {
  finishNudgeBurst();
  activeFileFormat = format === 'svg' ? 'svg' : 'json';
  const name = sceneFileName(activeFileFormat);
  state.dirty = false;
  activeFileName = name;
  autosaveSuppressed = false;
  syncHeader();
  if (activeFileFormat === 'svg') io.saveText(name, exportEditableSVG(), 'image/svg+xml');
  else io.saveText(name, saveText(), 'application/json');
  flushAutosave();
  passiveMessage('Saved ' + name);
}
function loadScene(text) {
  finishNudgeBurst();
  blurPanelEditors();
  stopCentreAnimation();
  stopAllParameters();
  activeFileName = null;
  hideAutosaveBanner();
  const data = JSON.parse(text);
  if (data.version !== 1 || !Array.isArray(data.objects)) throw Error('Not a HyperFig v1 scene');
  if (data.format !== undefined) data.format = 'HyperFig';
  if (data.app !== undefined) data.app = 'HyperFig';
  for (const o of data.objects)
    if (!o.id || !o.type || !Array.isArray(o.parents)) throw Error('Invalid scene object');
  // Round 129: old geodesics used constructor endpoint order, which points opposite P→Q.
  // Preserve every legacy signed result while making the loaded objects explicitly forward.
  if (!data.orientedGeodesics) {
    const negate = (expr) => ({ k: 'op', op: '*', l: H.Num(-1), r: expr });
    for (const o of data.objects) {
      if (o.type === 'geodesic') o.directedPtoQ = true;
      if (o.type === 'point' && o.mode === 'atDistance' && o.distance !== undefined)
        o.distance = negate(o.distance);
      if (
        o.type === 'isometry' &&
        ['translate', 'glide'].includes(o.mode) &&
        o.parents.length < 3 &&
        o.distance !== undefined
      )
        o.distance = negate(o.distance);
      if (o.type === 'image' && o.mode === 'translate' && !o.isometryId) {
        const reference = data.objects.find((x) => x.id === o.parents?.[1]);
        if (reference?.type !== 'isometry' && o.distance !== undefined)
          o.distance = negate(o.distance);
      }
    }
    data.orientedGeodesics = true;
  }
  const fresh = initialState();
  resetMeasurementPicks();
  historyRevision++;
  state = {
    ...fresh,
    ...data,
    styles: data.styles || clonePreset('paper'),
    view: { ...fresh.view, ...(data.view || {}) },
  };
  objectGroupExpansion = new Map();
  if (data.tool) setTool(data.tool);
  if (!Number.isInteger(state.decimals) || state.decimals < 0 || state.decimals > 12)
    state.decimals = 2;
  renderCache.clear();
  for (const o of state.objects) {
    if (o.type === 'isometry' && !String(o.label || '').trim())
      o.label = autoIsometryName(o.mode, o.id);
  }
  for (const o of state.objects)
    if (o.type === 'measure') {
      if (o.labelPosition) {
        if (Number.isFinite(o.labelPosition.x) && Number.isFinite(o.labelPosition.y)) {
          const d = measureData(o);
          if (d.kind !== 'unsupported')
            o.labelOffset = measurementLabelOffsetFromPoint(o, d, o.labelPosition);
        }
        delete o.labelPosition;
      }
      if (o.labelOffset && !(Number.isFinite(o.labelOffset.x) && Number.isFinite(o.labelOffset.y)))
        delete o.labelOffset;
    }
  if (!ANGLE_UNITS.includes(data.angleUnit)) state.angleUnit = 'radians';
  if (!['decimal', 'exact'].includes(data.valueLabels)) state.valueLabels = 'exact';
  if (!state.name) state.name = 'Untitled';
  state.dirty = !!data.dirty;
  selected.clear();
  steps = [];
  lastTranslationAxisId = null;
  history = [];
  future = [];
  renderCache.clear();
  saveMeasurementLabelPositions();
  syncUI();
  schedule();
  passiveMessage('Scene loaded.');
}
// Tool options fold away when a narrow window needs the room; the state is remembered for the session.
let toolOptionsOpen = true;
function setToolOptionsOpen(open) {
  toolOptionsOpen = !!open;
  const body = $('toolOptionsBody'),
    btn = $('toolOptionsFold');
  if (body) body.hidden = !toolOptionsOpen;
  if (btn) {
    btn.setAttribute('aria-expanded', String(toolOptionsOpen));
    btn.textContent = (toolOptionsOpen ? '▾ ' : '▸ ') + 'Tool options';
  }
}
let isometrySelection = [];
function isoOptionsFor(mode) {
  if (['reflect', 'translate', 'glide'].includes(mode))
    return state.objects.filter((o) => o.type === 'geodesic');
  if (mode === 'parabolic') return state.objects.filter((o) => o.type === 'point' && o.ideal);
  if (mode === 'inverse' || mode === 'compose')
    return state.objects.filter((o) => o.type === 'isometry');
  return state.objects.filter((o) => o.type === 'point');
}
function isoObjectName(o) {
  if (o.groupId) {
    const c = objectById(o.groupId),
      names = {
        g0: 'side a',
        g1: 'side b',
        g2: 'side c',
        side0: 'side a',
        side1: 'side b',
        side2: 'side c',
        perp0: 'α common perpendicular',
        perp1: 'β common perpendicular',
        perp2: 'γ common perpendicular',
        'perp-side0': 'α common perpendicular',
        'perp-side1': 'β common perpendicular',
        'perp-side2': 'γ common perpendicular',
      };
    if (c) return (names[o.partKey] || o.partKey) + ' of ' + c.internal + ' generalized triangle';
  }
  if (o.label) return o.label;
  if (o.type === 'geodesic') {
    const pts = o.parents
      .map((id) => objectById(id))
      .filter((x) => x && x.type === 'point')
      .map((x) => x.label)
      .filter(Boolean);
    if (pts.length === 2) return `geodesic through ${pts[0]} and ${pts[1]}`;
  }
  return o.type + ' ' + o.id;
}
let isoReferenceId = null,
  isoCanvasPick = null;
function isoPreview(id) {
  isoReferenceId = id;
  schedule();
}
function startIsoCanvasPick(index) {
  isoCanvasPick = { index, mode: $('isoMode').value };
  $('isometryDialog').close();
  message(
    `Click a ${$('isoMode').value === 'pair' ? ['source A', 'source B', 'target A′', 'target B′'][index] : 'reference'} on the canvas. Escape cancels.`
  );
}
function isoCanvasPointer(ev) {
  if (isoCanvasPick === null) return false;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  const id = pickAtScreenPoint(pointerPos(ev)),
    options = isoOptionsFor(isoCanvasPick.mode);
  if (!options.some((o) => o.id === id)) {
    message(
      'That is not a valid reference for this definition; choose another object or press Escape.',
      true
    );
    return true;
  }
  $('isoRef' + isoCanvasPick.index).value = id;
  isoPreview(id);
  isoCanvasPick = null;
  $('isometryDialog').showModal();
  return true;
}
function refreshIsoDefinition() {
  const mode = $('isoMode').value,
    count =
      mode === 'pair'
        ? 4
        : ['reflect', 'rotate', 'translate', 'glide', 'parabolic', 'inverse'].includes(mode)
          ? 1
          : 0,
    host = $('isoReferences');
  host.replaceChildren();
  for (let i = 0; i < count; i++) {
    const lab = document.createElement('label'),
      select = document.createElement('select');
    select.id = 'isoRef' + i;
    lab.textContent =
      mode === 'pair'
        ? ['A', 'B', 'A′', 'B′'][i]
        : mode === 'rotate' || mode === 'parabolic'
          ? 'Point'
          : 'Reference';
    for (const o of isoOptionsFor(mode)) {
      const op = document.createElement('option');
      op.value = o.id;
      op.textContent = isoObjectName(o);
      op.title = op.textContent;
      select.appendChild(op);
    }
    select.onfocus = select.onchange = () => isoPreview(select.value);
    lab.onmouseenter = () => isoPreview(select.value);
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.textContent = 'Pick on canvas';
    pick.title = 'Choose this reference by clicking an object on the canvas';
    pick.onclick = () => startIsoCanvasPick(i);
    lab.append(select, pick);
    host.appendChild(lab);
  }
  if (count) isoPreview($('isoRef0').value);
  $('isoParamRow').hidden = ['reflect', 'pair', 'compose', 'inverse', 'matrix'].includes(mode);
  $('isoParamLabel').textContent =
    mode === 'rotate' ? 'Angle (radians or degrees)' : 'Signed length / t';
  $('isoReflectedRow').hidden = !['pair', 'matrix'].includes(mode);
  $('isoMatrix').hidden = mode !== 'matrix';
  const components = $('isoComponents');
  components.replaceChildren();
  if (mode === 'compose') {
    const title = document.createElement('strong');
    title.textContent = 'Components (selection order is composition order)';
    components.appendChild(title);
    for (const o of state.objects)
      if (o.type === 'isometry') {
        const lab = document.createElement('label');
        lab.className = 'row';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = o.id;
        cb.className = 'iso-component';
        lab.onmouseenter = () => isoPreview(o.id);
        lab.append(cb, document.createTextNode(isoObjectName(o)));
        components.appendChild(lab);
      }
  }
}
function openIsometryDialog() {
  setTool('applyIsometry');
  return true;
}
function createInlineIsometry() {
  const mode = $('isoMode').value,
    parents = Array.from(
      {
        length:
          mode === 'pair'
            ? 4
            : ['reflect', 'rotate', 'translate', 'glide', 'parabolic', 'inverse'].includes(mode)
              ? 1
              : 0,
      },
      (_, i) => $('isoRef' + i)?.value
    ).filter(Boolean),
    label =
      $('isoName').value.trim() ||
      `${ISOMETRY_TYPES[mode]} ${state.objects.filter((o) => o.type === 'isometry').length + 1}`,
    props = { mode, parents, label };
  if (mode === 'rotate') props.angle = parseAngleExpr($('isoParam').value);
  else if (['translate', 'glide'].includes(mode)) props.distance = H.parseExpr($('isoParam').value);
  else if (mode === 'parabolic') props.t = H.parseExpr($('isoParam').value);
  props.reflected = $('isoReflected').checked;
  if (mode === 'compose')
    props.components = [...document.querySelectorAll('.iso-component:checked')].map((x) => x.value);
  if (mode === 'compose' && !props.components.length)
    throw Error('Select at least one isometry to compose');
  if (mode === 'matrix')
    props.matrix = [
      ['isoM00', 'isoM01'],
      ['isoM10', 'isoM11'],
    ].map((row) => row.map((id) => H.parseExpr($(id).value)));
  if (mode === 'matrix') isometryTransform(props, new Set());
  return newObject('isometry', props).id;
}
function initIsometryDialog() {
  $('isoExisting').onchange = () => {
    $('isoInline').hidden = !!$('isoExisting').value;
    $('isoError').textContent = '';
  };
  $('isoMode').onchange = refreshIsoDefinition;
  $('isoCancel').onclick = () => {
    isoReferenceId = null;
    $('isometryDialog').close();
  };
  $('isometryDialog').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('isometryDialog').close();
    }
  });
  $('isometryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const before = snapshot();
    try {
      const id = $('isoExisting').value || createInlineIsometry();
      applySelection(
        isometrySelection,
        id,
        $('isoAction').value,
        Math.max(1, parseInt($('isoCopies').value) || 1),
        before
      );
      isoReferenceId = null;
      $('isometryDialog').close();
    } catch (err) {
      restore(before);
      $('isoError').textContent = err.message;
    }
  });
}
function bindUI() {
  setSideCollapsed(sideCollapsed);
  $('polygonVerticesMode').onclick = () => setPolygonMode('vertices');
  $('polygonRegularMode').onclick = () => setPolygonMode('regular');
  $('tilingTessellationMode').onclick = () => setTilingMode('tessellation');
  $('tilingTrianglesMode').onclick = () => setTilingMode('triangleTiling');
  document.addEventListener(
    'pointerdown',
    (event) => {
      // SVG selection prevents a native blur. Commit the old editor before the action changes objects.
      blurPanelEditors(event.target);
      finishNudgeBurst();
    },
    true
  );
  document.addEventListener('dblclick', movePlaneCaptureDoubleClick, true);
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#gtri=')) gtriOpenHash();
  });
  $('restoreAutosave').onclick = restoreAutosavedScene;
  $('startNewAutosave').onclick = abandonAutosavedScene;
  $('closeAutosaveBanner').onclick = abandonAutosavedScene;
  window.addEventListener('pagehide', () => {
    flushAutosave();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAutosave();
  });
  $('canvas').addEventListener('pointerdown', isoCanvasPointer, true);
  $('canvasWrap').addEventListener('pointerdown', movePlaneCaptureDown, true);
  $('canvasWrap').addEventListener('pointerup', movePlaneCaptureEnd, true);
  $('canvasWrap').addEventListener('pointercancel', movePlaneCaptureEnd, true);
  $('canvas').addEventListener('pointerdown', startDrag);
  $('canvas').addEventListener('mousedown', (ev) => {
    if (tool === 'select' && !textEditor) ev.preventDefault();
  });
  $('canvas').addEventListener('pointermove', (ev) => {
    lastPointer = pointerPos(ev);
    pasteViewportAnchor = { ...lastPointer };
    if (pastePlacement) movePastePlacement();
    if (figurePlacement) moveFigurePlacement();
    if (tool === 'polygon') {
      polyCursor = fromScreen(pointerPos(ev));
      schedule();
    }
  });
  $('canvas').addEventListener('pointermove', moveDrag);
  $('canvas').addEventListener('pointerleave', () => {
    lastPointer = null;
    hoverCandidate = null;
    schedule();
  });
  $('canvas').addEventListener('pointerup', endDrag);
  $('canvas').addEventListener('pointercancel', endDrag);
  $('canvas').addEventListener('wheel', wheel, { passive: false });
  $('canvas').addEventListener('contextmenu', (e) => {
    if (figurePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelFigurePlacement();
      return;
    }
    if (pastePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelPastePlacement();
      return;
    }
    if (!contextMenu && trimSession && e.button === 2) {
      e.preventDefault();
      stopTrimSession();
      return;
    }
    if (polygonContextClick(e)) return;
  });
  $('canvas').addEventListener('pointerup', (e) => {
    if (figurePlacement && e.button === 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      completeFigurePlacement(e);
      return;
    }
    if (pastePlacement && e.button === 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      completePastePlacement(e);
      return;
    }
    if (trimSession && e.button === 0) {
      constructionClick(e);
      e.preventDefault();
      return;
    }
  });
  $('canvas').addEventListener('contextmenu', (e) => e.preventDefault());
  $('canvas').addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    if (tool === 'text') {
      textClick(e);
      return;
    }
    if ((tool !== 'select' && tool !== 'polygon') || usingRegularPolygonTool())
      constructionClick(e);
  });
  // Polygons take their clicks on pointerup: a click that began as a drag (panning) is not a vertex.
  $('canvas').addEventListener('pointerup', (e) => {
    if (e.button !== 0 || tool !== 'polygon' || usingRegularPolygonTool()) return;
    if (drag && drag.moved && drag.kind !== 'pan') return;
    polygonClick(e);
  });
  // Selection modifiers are handled in startDrag/endDrag; do not toggle the same click again on pointerup.
  $('canvas').addEventListener('dblclick', (e) => {
    if (tool === 'polygon' && !usingRegularPolygonTool()) {
      e.preventDefault();
      finishPolygon();
      return;
    }
    if (tool === 'select') {
      const id = pickAtScreenPoint(pointerPos(e));
      if (id && beginFigurePointEdit(id)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (tool === 'select' && !pickAtScreenPoint(pointerPos(e))) {
      e.preventDefault();
      fitView();
    }
  });
  document.addEventListener(
    'dblclick',
    (e) => {
      if (tool !== 'select' || textEditor) return;
      for (const div of document.querySelectorAll('#labelLayer .tex-measure')) {
        const r = div.getBoundingClientRect();
        if (
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom
        ) {
          e.preventDefault();
          e.stopPropagation();
          resetLabelPositions([div.dataset.measureLabel]);
          return;
        }
      }
    },
    true
  );
  $('undoBtn').onclick = undo;
  $('redoBtn').onclick = redo;
  $('fitBtn').onclick = () => fitView();
  $('recentreBtn').onclick = () => fitView();
  $('themeBtn').onclick = () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('hyperfig.theme', state.theme);
    } catch (e) {}
    syncUI();
    syncHeader();
    schedule();
  };
  for (const b of document.querySelectorAll('[data-model]'))
    b.onclick = () => setModel(b.dataset.model);
  initMenus();
  initFigureMenus();
  initHeaderTools();
  initIsometryDialog();
  $('docsBtn').onclick = () => openDocs();
  $('shortcutsBtn').onclick = () => openDocs('shortcuts');
  $('hypertrigBtn').onclick = () => {
    closeMenus();
    window.open('hypertrig.html', '_blank', 'noopener');
  };
  $('toolOptionsFold').onclick = () => setToolOptionsOpen(!toolOptionsOpen);
  $('isoCreatorBack').onclick = isometryCreatorBack;
  $('isoCreatorCancel').onclick = () => {
    isoCreator = null;
    setTool('select');
  };
  $('isoCreatorSave').onclick = saveIsometryCreator;
  $('isoApplyNew').onclick = () => beginIsometryCreator('reflect');
  $('isoApplyNow').onclick = () => applySavedIsometry(isoApplyId);
  $('addIsometry').onclick = () => beginIsometryCreator('reflect');
  for (const [action, id] of [
    ['copy', 'isoActionCopy'],
    ['move', 'isoActionMove'],
  ])
    $(id).onclick = () => {
      isoApplyAction = action;
      for (const other of ['isoActionCopy', 'isoActionMove']) {
        const on = other === id;
        $(other).classList.toggle('active', on);
        $(other).setAttribute('aria-pressed', String(on));
      }
      renderIsometryApplyChoices();
    };
  if (window.innerHeight < 760 || window.innerWidth < 1000) setToolOptionsOpen(false);
  $('newBtn').onclick = () => {
    if (!state.dirty || confirm('Discard the current unsaved scene?')) startNewAutosave();
  };
  $('openBtn').onclick = () =>
    io.openText('.json,.svg,application/json,image/svg+xml', (text, name) => {
      try {
        openSceneText(text, name);
      } catch (e) {
        message(e.message, true);
      }
    });
  $('saveBtn').onclick = () => saveScene();
  $('saveAsBtn').onclick = () => {
    const choice = document.querySelector(
      `input[name="saveAsFormat"][value="${activeFileFormat}"]`
    );
    if (choice) choice.checked = true;
    $('saveAsDialog').showModal();
  };
  $('saveAsCancel').onclick = () => $('saveAsDialog').close();
  $('saveAsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const choice = document.querySelector('input[name="saveAsFormat"]:checked');
    saveScene(choice ? choice.value : 'json');
    $('saveAsDialog').close();
  });
  $('sideCollapse').onclick = () => setSideCollapsed(!sideCollapsed);
  $('movePlaneBtn').onclick = () => setMovePlane(!movePlaneActive);
  $('centreSelectionBtn').onclick = centreOnSelection;
  $('zoomInBtn').onclick = () => zoomView(1.25);
  $('zoomOutBtn').onclick = () => zoomView(0.8);
  for (const axis of ['x', 'y']) initViewScrollbar(axis);
  for (const id of [
    'domainPreset',
    'knownFamily',
    'domainKind',
    'regularPolygonPreset',
    'domainLayers',
    'domainLabels',
    'domainArrowClass',
    'domainOrientation',
    'domainGenus',
    'domainSaved',
    'triangleGenus',
    'triangleSurface',
    'triangleCentre',
  ])
    $(id).onchange = domainOptionChanged;
  syncDomainOptions();
  $('domainUndoPair').onclick = undoLastGluePair;
  $('menuUndoBtn').onclick = undo;
  $('menuRedoBtn').onclick = redo;
  $('copyBtn').onclick = () => writeClipboard(contextIds());
  $('cutBtn').onclick = () => writeClipboard(contextIds(), true);
  $('pasteBtn').onclick = () => {
    if (!beginPasteAtCursor()) pasteStoredClipboard();
  };
  $('pastePlaceBtn').onclick = pasteStoredClipboard;
  $('duplicateBtn').onclick = () => duplicateSelection();
  $('groupBtn').onclick = () => makeSelectionGroup();
  $('ungroupBtn').onclick = () => ungroupSelection();
  $('bringFrontBtn').onclick = () => stackingOrder('front');
  $('bringForwardBtn').onclick = () => stackingOrder('forward');
  $('sendBackwardBtn').onclick = () => stackingOrder('backward');
  $('sendBackBtn').onclick = () => stackingOrder('back');
  $('tikzBtn').onclick = openTikZExport;
  $('svgBtn').onclick = () => io.saveText('hyperfig-figure.svg', exportSVG(), 'image/svg+xml');
  $('copyTikZBtn').onclick = copyTikZ;
  $('copySvgBtn').onclick = copySVGToClipboard;
  $('shareBtn').onclick = shareSceneLink;
  $('pdfBtn').onclick = printFigure;
  $('pngBtn').onclick = () => $('pngExportDialog').showModal();
  $('pngCancel').onclick = () => $('pngExportDialog').close();
  $('pngForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const result = await exportPNG($('pngScale').value, $('pngBackground').value);
      io.saveText('hyperfig-figure.png', result.blob, 'image/png');
      $('pngExportDialog').close();
      passiveMessage(`PNG exported at ${result.scale}× (${result.width}×${result.height}).`);
    } catch (err) {
      message(err.message, true);
    }
  });
  $('exportBoundary').checked = exportPrefs.boundary;
  $('exportBoundary').onchange = (e) => {
    exportPrefs.boundary = e.target.checked;
    saveExportPrefs();
  };
  $('svgMargin').value = Number(exportPrefs.svgMarginPx).toFixed(1);
  $('svgMargin').oninput = (e) => {
    exportPrefs.svgMarginPx = Math.max(0, Number(e.target.value) || 0);
    saveExportPrefs();
  };
  $('svgBackground').value = exportPrefs.svgBackground;
  $('svgBackground').onchange = (e) => {
    exportPrefs.svgBackground = e.target.value === 'white' ? 'white' : 'transparent';
    saveExportPrefs();
  };
  $('tikzExportForm').addEventListener('submit', (e) => {
    e.preventDefault();
    downloadTikZ();
  });
  $('tikzCopy').onclick = copyTikZ;
  $('tikzCancel').onclick = () => $('tikzExportDialog').close();
  $('tikzSize').onchange = syncTikzOptions;
  $('tikzBoundary').onchange = syncTikzOptions;
  $('tikzExportDialog').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('tikzExportDialog').close();
    } else if (e.key === 'Enter' && e.target.id !== 'tikzCancel') {
      e.preventDefault();
      downloadTikZ();
    }
  });
  $('sceneName').addEventListener('input', (e) => {
    state.name = e.target.value.trim() || 'Untitled';
    if (state.name !== e.target.value) e.target.value = state.name;
    syncHeader();
  });
  $('sceneName').addEventListener('blur', () => syncHeader());
  $('gridSelect').onchange = (e) => {
    state.grid = e.target.value;
    schedule();
  };
  $('valueLabels').onchange = (e) => {
    const before = snapshot();
    state.valueLabels = e.target.value === 'decimal' ? 'decimal' : 'exact';
    commit(before);
    renderCache.clear();
    updateInspector();
    schedule();
  };
  $('gridStep').onchange = (e) => {
    try {
      const expr = H.parseExpr(e.target.value),
        n = val(expr);
      if (!(n > 0 && Number.isFinite(n))) throw Error('Grid spacing must be positive and finite');
      state.gridStep = expr;
      schedule();
    } catch (err) {
      message(err.message, true);
      syncUI();
    }
  };
  $('snapToggle').setAttribute('aria-checked', String(!state.snap));
  $('snapToggle').addEventListener('click', toggleSnap);
  $('angleSnap').onchange = (e) => {
    try {
      const expr = H.parseExpr(e.target.value),
        n = val(expr);
      if (!(n >= 0 && Number.isFinite(n)))
        throw Error('Angle snap must be non-negative and finite');
      state.angleSnap = expr;
    } catch (err) {
      message(err.message, true);
      syncUI();
    }
  };
  $('decimals').onchange = (e) => {
    state.decimals = Math.max(0, Math.min(12, parseInt(e.target.value) || 0));
    schedule();
  };
  $('angleUnit').onchange = (e) => {
    const before = snapshot();
    state.angleUnit = ANGLE_UNITS.includes(e.target.value) ? e.target.value : 'radians';
    try {
      localStorage.setItem('hyperfig.angleUnit', state.angleUnit);
    } catch (err) {}
    commit(before);
    renderCache.clear();
    updateInspector();
    schedule();
  };
  let lastValidQuantity = $('quantity').value;
  $('quantity').onchange = (event) => {
    const input = event.target;
    try {
      if (!input.value.trim()) {
        lastValidQuantity = '';
        $('quantityInfo').textContent =
          'Used by circle, distance, angle, hypercycle and horocycle tools.';
        return;
      }
      const expr = ['rotate', 'ray'].includes(tool)
          ? parseAngleExpr(input.value)
          : H.parseExpr(input.value),
        value = tool === 'circle' ? val(expr) : finiteExpression(expr);
      if (tool === 'circle' && !(Number.isFinite(value) && value > 0))
        throw Error('Circle radius must be positive and finite.');
      lastValidQuantity = input.value;
      $('quantityInfo').textContent = H.pretty(expr) + ' = ' + fmt(value);
    } catch (error) {
      input.value = lastValidQuantity;
      message(error.message, true);
    }
  };
  for (const id of [
    'tessP',
    'tessQ',
    'tessLayers',
    'tessExtent',
    'tessRadius',
    'triP',
    'triQ',
    'triR',
    'triLayers',
    'triExtent',
    'triRadius',
  ])
    $(id).addEventListener('input', updateTilingOptions);
  let gridTextTimer = 0;
  for (const id of ['gridSpace', 'gridSecond', 'gridN', 'gridK', 'gridStart', 'gridAxisMain'])
    $(id).addEventListener('input', () => {
      clearTimeout(gridTextTimer);
      const numeric = ['gridN', 'gridK', 'gridAxisMain'].includes(id);
      if (numeric) schedule();
      else gridTextTimer = setTimeout(schedule, 75);
    });
  for (const id of ['gridSpace', 'gridSecond', 'gridN', 'gridK', 'gridStart'])
    $(id).addEventListener('change', () => {
      clearTimeout(gridTextTimer);
      schedule();
    });
  for (const id of ['triColour', 'triDraw', 'triSwap'])
    $(id).addEventListener('change', updateTilingOptions);
  updateTilingOptions();
  gtriInitTool();
  $('gridMode').addEventListener('change', () => {
    syncGridOptionLabels();
    syncPlacementControls();
    schedule();
    toolInstruction(nextToolInstruction());
  });
  $('measureMode').addEventListener('change', () => {
    resetMeasurementPicks();
    toolInstruction(nextToolInstruction());
  });
  $('circleMode').addEventListener('change', () => toolInstruction(nextToolInstruction()));
  for (const id of ['regularPolygonSides', 'regularPolygonAngle'])
    $(id).addEventListener('input', regularPolygonOptionsChanged);
  $('regularPolygonMode').addEventListener('change', regularPolygonOptionsChanged);
  regularPolygonOptionsChanged();
  function syncAppSettingsControls() {
    for (const [id, value] of Object.entries({
      prefModel: appSettings.model,
      prefTheme: appSettings.theme,
      prefAngleUnit: appSettings.angleUnit,
      prefDecimals: appSettings.decimals,
      prefSnap: appSettings.snap,
      prefAutosave: appSettings.autosave,
      prefShowNewMeasurements: appSettings.showNewMeasurements,
      prefHelperPoints: appSettings.helperPoints,
      prefPointSize: appSettings.style.pointSize,
      prefPointShape: appSettings.style.pointShape,
      prefWidth: appSettings.style.width,
      prefLabelSize: appSettings.style.labelSize,
      prefMainColour: appSettings.style.main,
      prefAccentColour: appSettings.style.accent,
      prefMeasureColour: appSettings.style.measure,
      prefExportOutput: appSettings.export.output,
      prefExportMacros: appSettings.export.macros,
      prefExportSize: appSettings.export.size,
      prefExportWidth: appSettings.export.width,
      prefExportBoundary: appSettings.export.boundary,
      prefExportMargin: appSettings.export.margin,
      prefSvgMargin: appSettings.export.svgMarginPx,
      prefSvgBackground: appSettings.export.svgBackground || 'transparent',
      latexPreamble: appSettings.latex.preamble,
      latexMacros: appSettings.latex.macros,
    })) {
      const el = $(id);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = !!value;
      else el.value = id === 'prefSvgMargin' ? Number(value).toFixed(2) : String(value);
    }
    if ($('prefPointShape') && !$('prefPointShape').options.length)
      for (const name of POINT_SHAPES) $('prefPointShape').appendChild(new Option(name, name));
    $('prefPointShape').value = appSettings.style.pointShape;
    const warnings = latexKatexMacros(appSettings.latex.macros).warnings;
    if ($('latexMacroWarning'))
      $('latexMacroWarning').textContent = warnings.length
        ? 'KaTeX may not understand: ' + warnings.join(' ')
        : '';
  }
  function updateAppSettingsFromControls() {
    appSettings.model = $('prefModel').value;
    appSettings.theme = $('prefTheme').value;
    appSettings.angleUnit = $('prefAngleUnit').value;
    appSettings.decimals = Math.max(0, Math.min(12, parseInt($('prefDecimals').value) || 0));
    appSettings.snap = $('prefSnap').checked;
    appSettings.autosave = $('prefAutosave').checked;
    appSettings.showNewMeasurements = $('prefShowNewMeasurements').checked;
    appSettings.helperPoints = $('prefHelperPoints').value === 'shown' ? 'shown' : 'hidden';
    appSettings.style = {
      ...appSettings.style,
      pointSize: Math.max(0.5, Number($('prefPointSize').value) || 2.5),
      pointShape: $('prefPointShape').value,
      width: Math.max(0.2, Number($('prefWidth').value) || 0.6),
      labelSize: Math.max(6, Number($('prefLabelSize').value) || 13),
      main: $('prefMainColour').value.trim() || 'black',
      accent: $('prefAccentColour').value.trim() || 'blue',
      measure: $('prefMeasureColour').value.trim() || 'red!70!black',
    };
    appSettings.export = {
      ...appSettings.export,
      output: $('prefExportOutput').value,
      macros: $('prefExportMacros').value,
      size: $('prefExportSize').value,
      width: $('prefExportWidth').value,
      boundary: $('prefExportBoundary').checked,
      margin: $('prefExportMargin').value,
      svgMarginPx: Math.max(0, Number($('prefSvgMargin').value) || 0),
    };
    if ($('prefSvgBackground').value === 'white') appSettings.export.svgBackground = 'white';
    else delete appSettings.export.svgBackground;
    appSettings.latex = { preamble: $('latexPreamble').value, macros: $('latexMacros').value };
    applyGlobalExportDefaults();
    saveAppSettings();
    syncAppSettingsControls();
  }
  for (const id of [
    'prefModel',
    'prefTheme',
    'prefAngleUnit',
    'prefDecimals',
    'prefSnap',
    'prefHelperPoints',
    'prefAutosave',
    'prefShowNewMeasurements',
    'prefPointSize',
    'prefPointShape',
    'prefWidth',
    'prefLabelSize',
    'prefMainColour',
    'prefAccentColour',
    'prefMeasureColour',
    'prefExportOutput',
    'prefExportMacros',
    'prefExportSize',
    'prefExportWidth',
    'prefExportBoundary',
    'prefExportMargin',
    'prefSvgMargin',
    'prefSvgBackground',
    'latexPreamble',
    'latexMacros',
  ])
    $(id).addEventListener('change', updateAppSettingsFromControls);
  $('resetAppSettings').onclick = () => {
    appSettings = defaultAppSettings();
    applyGlobalExportDefaults();
    saveAppSettings();
    syncAppSettingsControls();
    message('Settings restored to defaults; existing figures are unchanged.');
  };
  $('exportAppSettings').onclick = () =>
    io.saveText('hyperfig-settings.json', JSON.stringify(appSettings, null, 2), 'application/json');
  $('importAppSettings').onclick = () =>
    io.openText('application/json,.json', (text) => {
      try {
        const data = JSON.parse(text),
          base = defaultAppSettings();
        if (!data || typeof data !== 'object') throw Error('Not a settings object');
        appSettings = {
          ...base,
          ...data,
          style: { ...base.style, ...(data.style || {}) },
          latex: { ...base.latex, ...(data.latex || {}) },
          export: { ...base.export, ...(data.export || {}) },
        };
        applyGlobalExportDefaults();
        saveAppSettings();
        syncAppSettingsControls();
        message('Settings imported; existing figures are unchanged.');
      } catch (e) {
        message(e.message, true);
      }
    });
  syncAppSettingsControls();
  $('addParameter').onclick = addParameter;
  $('framesBtn').onclick = openFramesDialog;
  $('framesCancel').onclick = () => $('framesDialog').close();
  $('framesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const result = await exportAnimationFrames(
        $('frameParameter').value,
        $('frameCount').value,
        $('frameFormat').value
      );
      io.saveText('hyperfig-frames.zip', result.blob, 'application/zip');
      $('framesDialog').close();
      passiveMessage(`Exported ${result.files.length} files in hyperfig-frames.zip.`);
    } catch (err) {
      message(err.message, true);
    }
  });
  $('addLayer').onclick = () => {
    const name = prompt('Layer name:', 'Layer ' + (state.layers.length + 1));
    if (name && !state.layers.some((l) => l.name === name)) {
      state.layers.push({ name, visible: true, locked: false });
      state.activeLayer = name;
      commit();
      renderLayers();
    }
  };
  $('styleSelect').onchange = loadStyleEditor;
  $('styleColorRole').onchange = (e) => {
    setStyleColour(e.target.value === 'palette' ? 'palette:0' : $('styleColorText').value);
  };
  $('styleColor').onchange = (e) => {
    const key = $('styleSelect').value,
      cur = styleFor(preset(), key).color;
    if ($('styleColorRole').value === 'palette') {
      const slot = styleColorSlot(cur);
      if (slot >= 0) {
        const b = snapshot();
        state.styles.palette[slot] = parseColourInput(e.target.value).value;
        rememberColour(e.target.value);
        commit(b);
        renderStyles();
      }
    } else setStyleColour(e.target.value);
  };
  $('styleColorText').onchange = (e) => {
    try {
      setStyleColour(e.target.value);
    } catch (err) {
      message(err.message, true);
    }
  };
  $('styleWidth').onchange = (e) =>
    editStyle((s) => {
      s.width = Math.max(0.2, +e.target.value || 0.6);
    });
  $('styleDash').onchange = (e) =>
    editStyle((s) => {
      s.dash = e.target.value;
    });
  $('stylePointShape').onchange = (e) =>
    editStyle((s) => {
      s.pointShape = e.target.value;
    });
  $('stylePointSize').onchange = (e) =>
    editStyle((s) => {
      s.pointSize = Math.max(1, +e.target.value || 3);
    });
  $('styleLabelSize').onchange = (e) =>
    editStyle((s) => {
      s.labelSize = Math.max(6, +e.target.value || 13);
    });
  $('styleArrows').onchange = (e) =>
    editStyle((s) => {
      s.arrows = e.target.value;
    });
  $('styleTicks').onchange = (e) =>
    editStyle((s) => {
      s.ticks = Number(e.target.value);
    });
  $('styleMarks').onchange = (e) =>
    editStyle((s) => {
      s.marks = e.target.value;
    });
  $('styleArcRadius').onchange = (e) =>
    editStyle((s) => {
      const expr = e.target.value.trim()
          ? H.parseExpr(e.target.value)
          : H.Num(DEFAULT_ANGLE_ARC_MM),
        n = val(expr);
      if (!Number.isFinite(n)) throw Error('Arc radius must be finite');
      s.arcRadius = expr;
    });
  $('styleReset').onclick = () => {
    const name = state.styles.preset || 'paper';
    const b = snapshot();
    const fresh = clonePreset(name);
    state.styles.palette = fresh.palette;
    state.styles.styles = fresh.styles;
    commit(b);
    renderStyles();
    message(`${STYLE_PRESETS[name].label} preset reset.`);
  };
  $('canvas').addEventListener('contextmenu', (ev) => openCanvasContextMenu(ev));
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!contextMenu || rightPress) return;
      if (!(e.target.closest && e.target.closest('#contextMenu,.ctx-submenu'))) closeContextMenu();
    },
    true
  );
  window.addEventListener('blur', () => closeContextMenu());
  window.addEventListener('resize', closeContextMenuOnResize);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && figureEditingGroup) {
      e.preventDefault();
      e.stopImmediatePropagation();
      finishFigurePointEdit();
      return;
    }
    if (e.key === 'Escape' && figurePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelFigurePlacement();
      return;
    }
    if (e.key === 'Escape' && pastePlacement) {
      e.preventDefault();
      cancelPastePlacement();
      return;
    }
    if (e.key === 'Escape' && movePlaneActive) {
      setMovePlane(false);
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && usingRegularPolygonTool() && regularPolygonSession) {
      cancelRegularPolygon();
      e.preventDefault();
      return;
    }
    if ((e.key === 'Enter' || e.key === 'Escape') && pendingDistance()) {
      const escape = e.key === 'Escape';
      e.preventDefault();
      finishPendingDistance();
      if (escape) setTool('select');
      return;
    }
    if (isoCanvasPick !== null && e.key === 'Escape') {
      isoCanvasPick = null;
      $('isometryDialog').showModal();
      e.preventDefault();
      return;
    }
    if (nudgeKeyEvent(e)) return;
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey,
      bracket =
        e.code === 'BracketLeft' || k === '[' || k === '{'
          ? '['
          : e.code === 'BracketRight' || k === ']' || k === '}'
            ? ']'
            : k;
    if (!mod && e.key === ' ') {
      spaceHeld = true;
      if (!e.repeat) spaceDragged = false;
      e.preventDefault();
      return;
    }
    if (
      !mod &&
      e.key === 'Tab' &&
      lastPointer &&
      (document.activeElement === document.body || document.activeElement === $('canvas'))
    ) {
      e.preventDefault();
      updatePickerHover(lastPointer, e.shiftKey ? -1 : 1);
      return;
    }
    if (!mod && (e.key === '+' || e.key === '=' || e.key === 'Add')) {
      e.preventDefault();
      zoomView(1.25);
      return;
    }
    if (!mod && (e.key === '-' || e.key === 'Subtract')) {
      e.preventDefault();
      zoomView(0.8);
      return;
    }
    if (!mod && e.key === 'Home') {
      e.preventDefault();
      fitView();
      return;
    }
    if (!mod && e.key === '?') {
      e.preventDefault();
      openDocs('shortcuts');
      return;
    }
    if (mod && !e.altKey && (bracket === ']' || bracket === '[')) {
      const action =
        bracket === ']' ? (e.shiftKey ? 'front' : 'forward') : e.shiftKey ? 'back' : 'backward';
      if (stackingOrder(action)) e.preventDefault();
      return;
    }
    if (mod && k === 'a') {
      finishNudgeBurst();
      e.preventDefault();
      selected = new Set(
        selectionUnits(state.objects.filter((o) => o.visible && !layerLocked(o)).map((o) => o.id))
      );
      schedule();
      return;
    }
    if (mod && k === 'e' && e.shiftKey) {
      e.preventDefault();
      $('tikzBtn').click();
      return;
    }
    if (mod && k === 's' && e.shiftKey) {
      e.preventDefault();
      $('saveAsBtn').click();
      return;
    }
    if (mod && k === 's') {
      e.preventDefault();
      saveScene();
      return;
    }
    if (mod && k === 'o') {
      e.preventDefault();
      $('openBtn').click();
      return;
    }
    if (!mod && e.altKey && e.code === 'KeyN' && !nudgeKeyboardWidget(e.target)) {
      e.preventDefault();
      $('newBtn').click();
      return;
    }
    if (mod && k === 'p') {
      e.preventDefault();
      io.print();
      return;
    }
    if (mod && k === '0') {
      e.preventDefault();
      fitView();
      return;
    }
    if (mod && k === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && k === 'c') {
      e.preventDefault();
      writeClipboard(contextIds());
      return;
    }
    if (mod && k === 'x') {
      e.preventDefault();
      writeClipboard(contextIds(), true);
      return;
    }
    if (mod && k === 'v') {
      e.preventDefault();
      if (e.shiftKey) pasteStoredClipboard();
      else if (!beginPasteAtCursor()) pasteStoredClipboard();
      return;
    }
    if (mod && k === 'd') {
      e.preventDefault();
      duplicateSelection();
      return;
    }
    if (mod && k === 'g') {
      e.preventDefault();
      e.shiftKey ? ungroupSelection() : makeSelectionGroup();
      return;
    }
    if (e.key === 'Enter') {
      if (tool === 'coordinateGrid' && $('gridMode').value === 'horocyclic' && steps.length === 1) {
        addCoordinateGrid('horocyclic', [steps[0]]);
        e.preventDefault();
        return;
      }
      if (tool === 'polygon') {
        finishPolygon();
        e.preventDefault();
        return;
      }
      finishPolygon();
      return;
    }
    if (e.key === 'Escape') {
      if (trimSession) {
        stopTrimSession();
        e.preventDefault();
        return;
      }
      stopRepeatedPolygonAngle();
      if (tool === 'generalizedTriangle' && gtriToolState().pendingPlacement) {
        cancelGtriPlacement();
        e.preventDefault();
        return;
      }
      if (usingRegularPolygonTool()) {
        cancelRegularPolygon();
        e.preventDefault();
        return;
      }
      if (tool === 'polygon') {
        cancelPolygon();
        e.preventDefault();
        return;
      }
      selected.clear();
      closeMenus();
      steps = [];
      setTool('select');
      return;
    }
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
      if (steps.length && polygonBackspace()) {
        e.preventDefault();
        return;
      }
      if (selected.size && !textEditor) {
        e.preventDefault();
        deleteSelection([...selected]);
        return;
      }
    }
    if (!mod && k === 'm') {
      setModel(MODEL_ORDER[(MODEL_ORDER.indexOf(state.view.model) + 1) % MODEL_ORDER.length]);
      return;
    }
    if (!mod && e.shiftKey && k === 'c') {
      e.preventDefault();
      centreOnCursor();
      return;
    }
    const found = TOOLS.find((t) => t[2] && t[2].toLowerCase() === e.key.toLowerCase());
    if (found) setTool(found[0]);
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') {
      if (spaceHeld && !spaceDragged && lastPointer) updatePickerHover(lastPointer, 1);
      spaceHeld = false;
      spaceDragged = false;
      e.preventDefault();
    }
  });
  window.addEventListener('blur', () => {
    finishNudgeBurst();
    spaceHeld = false;
    spaceDragged = false;
  });
  window.addEventListener('resize', maintainFit);
  new ResizeObserver(maintainFit).observe($('canvasWrap'));
}
window.HyperFigApp = window.HyperDrawApp = {
  getScene: () => JSON.parse(JSON.stringify(state)),
  loadScene,
  exportTikZ,
  exportSVG,
  resolve: (id) => resolve(id),
  fitView,
  toScreen,
  fromScreen,
  constructPoint,
  naming: { pointLabelNameSequence, isPlaceholderLabel },
};
$('app').appendChild($('status'));
initTools();
initTabs();
bindUI();
syncUI();
formatShortcutLabels();
updateToolOptions();
if (gtriOpenHash()) {
  autosaveSuppressed = false;
  scheduleAutosave();
}
fitView();
schedule();
openSharedScene().then((loaded) => {
  if (loaded) {
    autosaveSuppressed = false;
    scheduleAutosave();
  }
});
initAutosaveRecovery();
// Layout can settle after first paint; fit once real dimensions exist and on every resize until the user pans/zooms.
requestAnimationFrame(() => {
  fitView();
});
