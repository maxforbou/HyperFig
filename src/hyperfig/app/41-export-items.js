function tilingParameterText(value) {
  return value && value.k ? H.pretty(value) : String(value);
}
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
          comment: `tile ${i + 1} of {${tilingParameterText(o.p)},${tilingParameterText(o.q)}} tessellation (${o.id})`,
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
              ? circularExportItem(
                  { ...base, sourceKind: r.kind, geo: r.geo },
                  branch,
                  state.view.model
                )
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
          (r.primitive ? '$\\textrm{primitive }L = ' : '$L = ') +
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
    const custom = o.labelOffset || o.labelPosition || o.labelPlacement,
      gtriBox = o.gtriName && tex ? gtriLabelLayout(o, d, tex)?.boxes[o.partKey] : null,
      metadata =
        custom || o.gtriName
          ? {
              orbital: !!gtriPlacement?.orbital,
              ...(!o.labelOffset && !o.labelPosition && o.labelPlacement
                ? {
                    vertex: M(d.kind === 'angle' ? d.at : d.anchor),
                    direction:
                      measurementPlacementForModel(o, state.view.model)?.anchor === 'east'
                        ? 135
                        : 45,
                    shift: '1.864pt',
                  }
                : {}),
              ...extra,
            }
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
        : (d.at && automaticReflexAngleLabelAnchor(o, d, p, M(d.at))) ||
          (custom
            ? !o.labelOffset &&
              !o.labelPosition &&
              measurementPlacementForModel(o, state.view.model)?.anchor === 'east'
              ? 'base east'
              : 'base west'
            : 'west'),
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
  const L = (labels || []).map((x) =>
    String(x)
      .replaceAll('α', '\\alpha')
      .replaceAll('β', '\\beta')
      .replaceAll('γ', '\\gamma')
      .replaceAll('π', '\\pi ')
  );
  if (kind === 'angle')
    return L.length >= 3 ? `\\angle(${L[1]};${L[0]},${L[2]})` : `\\angle(${L[0]},${L[1]})`;
  const nm = measurementName(kind, L);
  return nm
    .replace(/^d\(/, '\\mathrm{d}(')
    .replace(/^s\(/, 's(')
    .replace(/^area\(/, '\\mathrm{area}(');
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
