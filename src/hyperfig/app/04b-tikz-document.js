function tikzDocument(items, model = 'disk', preset = 'paper', paperScale = false, latex = {}) {
  const insideKlein = model === 'klein',
    klein = (z) => {
      const d = 1 + z.x * z.x + z.y * z.y;
      return { x: (2 * z.x) / d, y: (2 * z.y) / d };
    },
    registry = tikzPointRegistry(items),
    lines = [
      model === 'klein'
        ? '% Klein model (projective): geodesics are straight chords of the unit disk.'
        : '% HyperFig coordinates: ' +
          (model === 'disk'
            ? 'Poincare disk, unit disk at origin, y-axis up.'
            : model === 'band'
              ? 'band model, horizontal strip |Im z|<pi/2.'
              : 'upper half-plane, Euclidean x,y with y>0.'),
      String.raw`\begin{tikzpicture}[scale=3,line cap=round,line join=round]`,
    ];
  for (const coord of registry.coords)
    tikzPush(
      lines,
      2,
      `\\coordinate (${coord.name}) at (${tikzNumber(coord.point.x)},${tikzNumber(coord.point.y)});`
    );
  let scopeOpen = false,
    nesting = 2;
  const boundaryStyle =
    presetOf(preset).label === 'Plain' ? 'black,line width=.4pt,solid' : 'gray!55,line width=.4pt';
  if (model === 'disk' || model === 'klein') {
    tikzPush(lines, 2, String.raw`\begin{scope}`);
    scopeOpen = true;
    nesting = 4;
    tikzPush(lines, nesting, `\\draw[${boundaryStyle}] (0,0) circle[radius=1];`);
    tikzPush(lines, nesting, String.raw`\clip (0,0) circle[radius=1];`);
  } else if (model === 'halfplane') {
    tikzAppendPath(lines, nesting, `\\draw[${boundaryStyle}] `, '(-2,0) -- (2,0)');
  } else {
    tikzPush(lines, 2, String.raw`\begin{scope}`);
    scopeOpen = true;
    nesting = 4;
    const lo = tikzNumber(-Math.PI / 2),
      hi = tikzNumber(Math.PI / 2);
    tikzAppendPath(lines, nesting, `\\draw[${boundaryStyle}] `, `(-5,${lo}) -- (5,${lo})`);
    tikzAppendPath(lines, nesting, `\\draw[${boundaryStyle}] `, `(-5,${hi}) -- (5,${hi})`);
    tikzPush(lines, nesting, `\\clip (-5,${lo}) rectangle (5,${hi});`);
  }
  const outsideGeometry = (it) => it.kind === 'text' || it.kind === 'label' || it.outsideBoundary;
  for (const it of items
    .filter((it) => !outsideGeometry(it))
    .concat(items.filter(outsideGeometry))) {
    if (scopeOpen && outsideGeometry(it)) {
      nesting = 2;
      scopeOpen = false;
      tikzPush(lines, 2, String.raw`\end{scope}`);
    }
    tikzPush(
      lines,
      nesting,
      it.gtriCrossed ? '% GTRI crossed region (single fill)' : '% ' + tikzComment(it)
    );
    const rawColour =
        it.kind === 'tilePolygon' && it.filled
          ? (it.fillColor ?? effectiveColorOf(it, preset))
          : effectiveColorOf(it, preset),
      usesLn = tikzColour(rawColour, presetOf(preset)) === 'hypLn';
    if (usesLn)
      tikzPush(lines, nesting, tikzDefineHypLn(tikzObjectColour(rawColour, presetOf(preset))));
    const clippedMatter = it.clipPoints && it.clipPoints.length > 2;
    if (clippedMatter) {
      tikzPush(lines, nesting, String.raw`\begin{scope}`);
      nesting += 2;
      tikzAppendPath(
        lines,
        nesting,
        String.raw`\clip `,
        `plot coordinates {${tikzCoordinates(it.clipPoints)}}--cycle`
      );
    }
    const ovs = tikzStyleOptions(it, preset),
      styleRef = tikzStyleKey(it.styleName || (STYLE_KEYS.includes(it.style) ? it.style : null)),
      s = [styleRef, ...ovs].filter(Boolean).join(','),
      styleList = s,
      note = styleComment(styleRef || it.styleName || 'main', it.override);
    if (note) tikzPush(lines, nesting, '% ' + note);
    const def = tikzDefinitionForItem(it),
      names = def ? def.points.map((_, i) => registry.name(def, i)) : [],
      named = names.length && names.every(Boolean);
    if (model === 'disk' && tikzPreferResolvedGeometry(it, def)) {
      if (tikzEmitResolvedCurve(lines, nesting, it, s, preset)) {
        if (clippedMatter) {
          nesting -= 2;
          tikzPush(lines, nesting, String.raw`\end{scope}`);
        }
        continue;
      }
    }
    if (it.kind === 'point' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y)) {
      if (named) tikzCall(lines, nesting, 'hypPoint', s, [names[0]]);
      else
        tikzPush(
          lines,
          nesting,
          `\\node[hypPointStyle,circle,inner sep=0pt,minimum size=3.068pt,anchor=center,${s},draw=none] at (${tikzNumber(it.point.x)},${tikzNumber(it.point.y)}) {};`
        );
    } else if (it.kind === 'geodesic') {
      const [a, b] = it.geo.endpoints;
      if (insideKlein) {
        const A = klein(a),
          B = klein(b);
        tikzAppendPath(
          lines,
          nesting,
          `\\draw[hypGeodesicStyle,${s}] `,
          `(${tikzNumber(A.x)},${tikzNumber(A.y)}) -- (${tikzNumber(B.x)},${tikzNumber(B.y)})`
        );
      } else if (named) {
        const ideal = [0, 1].map((i) => registry.extra(it.id + '-ideal-' + i));
        if (
          it.geo.diameter ||
          !Number.isFinite(it.geo.r) ||
          Math.abs(it.geo.r) > 50 ||
          tikzDiameterLike(def.points.map((p) => p.point))
        )
          tikzCall(lines, nesting, 'hypDiameter', s, ideal.every(Boolean) ? ideal : names);
        else
          tikzCall(
            lines,
            nesting,
            def.extend === false ? 'hypGeodesicIdeal' : 'hypGeodesic',
            s,
            names
          );
      }
    } else if (['segment', 'ray'].includes(it.kind) && named && !insideKlein && def.extend) {
      if (tikzDiameterLike(def.points.map((p) => p.point))) {
        if (it.kind === 'segment') tikzCall(lines, nesting, 'hypDiameter', s, names);
        else {
          const a = def.points[0].point,
            b = def.points[1].point,
            u = H.unit(H.sub(b, a)),
            end = H.scale(u, 3),
            coord = `(${tikzNumber(end.x)},${tikzNumber(end.y)})`;
          tikzAppendPath(
            lines,
            nesting,
            `\\draw[hypGeodesicStyle,${s}] `,
            `(${names[0]}) -- ${coord}`
          );
        }
      } else tikzCall(lines, nesting, it.kind === 'segment' ? 'hypSegment' : 'hypRay', s, names);
    } else if (it.kind === 'circle') {
      if (named)
        tikzCall(lines, nesting, 'hypCircle', s, [
          names[0],
          tikzFormula(it.radiusPGF || it.radiusTex),
        ]);
    } else if (it.kind === 'polygon') {
      // A crossed GTRI region is painted by the explicit fill below, never again by its outline style.
      const polygonDrawStyle = it.gtriCrossed
        ? s.replace(/,?(?:fill|fill opacity)=[^,\]]+/g, '')
        : s;
      const pts = it.points || [],
        closed = [...pts, pts[0]];
      if (it.filled) {
        const raw = it.fillColor ?? effectiveColorOf(it, preset),
          colour = tikzColour(raw, presetOf(preset)) || tikzObjectColour(raw, presetOf(preset));
        tikzAppendPath(
          lines,
          nesting,
          `\\fill[${colour},fill opacity=${tikzNumber(it.fillOpacity ?? 0.09)}] `,
          tikzPolygonOutline(it)
        );
      }
      if (it.mark)
        tikzAppendPath(
          lines,
          nesting,
          `\\draw[hypPolygonStyle,${styleList}] `,
          `${tikzCoordinates(closed).replace(/ /g, ' -- ')} -- cycle`
        );
      else if (it.sides && hasTikzCurveDecorations(it, preset))
        for (const side of it.sides)
          tikzAppendPath(
            lines,
            nesting,
            `\\draw[hypPolygonStyle,${polygonDrawStyle}] `,
            `plot coordinates {${tikzCoordinates(side.points)}}`
          );
      else tikzPolygonCommand(lines, nesting, it, polygonDrawStyle);
    } else if (it.kind === 'angleArc') {
      const c = (it.points || []).flat();
      if (c.length > 2) {
        if ((it.rightAngle || it.paperFixed) && it.vertex && paperScale) {
          const coords = c.map((q, i) => {
            const x = `\\hypAngleX${tikzIndexLetters(i)}`,
              y = `\\hypAngleY${tikzIndexLetters(i)}`;
            tikzPush(
              lines,
              nesting,
              `\\pgfmathsetmacro{${x}}{${tikzPaperScaledCoordinate(it.vertex.x, q.x)}}`
            );
            tikzPush(
              lines,
              nesting,
              `\\pgfmathsetmacro{${y}}{${tikzPaperScaledCoordinate(it.vertex.y, q.y)}}`
            );
            return `(${x},${y})`;
          });
          tikzAppendPath(
            lines,
            nesting,
            `\\draw[hypArcStyle,${styleList}] `,
            it.rightAngle ? coords.join(' -- ') : `plot[smooth] coordinates {${coords.join(' ')}}`
          );
        } else if (it.rightAngle)
          tikzAppendPath(
            lines,
            nesting,
            `\\draw[hypArcStyle,${styleList}] `,
            tikzCoordinates(c).replace(/ /g, ' -- ')
          );
        else
          tikzAppendPath(
            lines,
            nesting,
            `\\draw[hypArcStyle,${styleList}] `,
            `plot[smooth] coordinates {${tikzCoordinates(c)}}`
          );
      }
    } else if (it.kind === 'hypercycle') {
      for (const [i, e] of it.circles.entries()) {
        const name = registry.extra(it.id + '-hypercycle-' + i);
        tikzCall(lines, nesting, 'hypHypercycle', s, [name, tikzNumber(e.r)]);
      }
    } else if (it.kind === 'horocycle') {
      if (named) tikzCall(lines, nesting, 'hypHorocycle', s, names);
    } else if (it.kind === 'leader') {
      const [a, b] = it.points;
      if (a && b && [a.x, a.y, b.x, b.y].every(Number.isFinite))
        tikzPush(
          lines,
          nesting,
          `\\draw[very thin,gray] (${tikzNumber(a.x)},${tikzNumber(a.y)}) -- (${tikzNumber(b.x)},${tikzNumber(b.y)});`
        );
    } else if (it.kind === 'path') {
      if (!it.mark && it.points.length <= 10)
        tikzCall(lines, nesting, 'hypArc', s, [tikzCoordinates(it.points)]);
      else
        tikzAppendPath(
          lines,
          nesting,
          `\\draw[${it.mark ? 'hypArcStyle,' + styleList : 'hypArcStyle,' + s}] `,
          `plot coordinates {${tikzCoordinates(it.points)}}`
        );
    } else if (it.kind === 'label' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y)) {
      const canvasOffset =
          it.paperFixedLabel && (!it.anchor || it.anchor === 'west')
            ? tikzLabelPlacement({ angle: -Math.PI / 4, dist: 6 * Math.SQRT2 }, model)
            : null,
        hasOffset = (it.direction !== undefined && it.shift !== undefined) || !!canvasOffset,
        anchor = canvasOffset?.anchor || it.anchor || (hasOffset ? 'west' : null),
        direction = it.direction ?? canvasOffset?.direction,
        shift = it.shift ?? canvasOffset?.shift,
        at = registry.at(def),
        labelStyle = it.paperNodeSize
          ? [
              s,
              it.orbital
                ? `fill=${tikzConcreteColour(presetOf(preset).bg || '#ffffff', presetOf(preset)) || 'white'}`
                : null,
              'inner sep=0pt',
              'outer sep=0pt',
              paperScale
                ? `minimum width={${tikzNumber(it.paperNodeSize.width, 6)}mm*\\hypWidthScale/3}`
                : `minimum width=${tikzNumber(it.paperNodeSize.width, 6)}mm`,
              paperScale
                ? `minimum height={${tikzNumber(it.paperNodeSize.height, 6)}mm*\\hypWidthScale/3}`
                : `minimum height=${tikzNumber(it.paperNodeSize.height, 6)}mm`,
            ]
              .filter(Boolean)
              .join(',')
          : s;
      let point = it.point;
      if (it.paperFixedLabel && it.vertex && paperScale) {
        for (const [axis, value] of [
          ['X', it.point.x],
          ['Y', it.point.y],
        ])
          tikzPush(
            lines,
            nesting,
            `\\pgfmathsetmacro{\\hypLabel${axis}}{${tikzPaperScaledCoordinate(it.vertex[axis.toLowerCase()], value)}}`
          );
        point = { x: '\\hypLabelX', y: '\\hypLabelY' };
      }
      if (at && point === it.point) {
        if (hasOffset)
          tikzCall(lines, nesting, 'hypLabelDAt', labelStyle, [
            at,
            it.anchor || 'west',
            it.text,
            it.direction,
            it.shift,
          ]);
        else if (it.anchor)
          tikzCall(lines, nesting, 'hypLabelAAt', labelStyle, [at, it.anchor, it.text]);
        else tikzCall(lines, nesting, 'hypLabelAt', labelStyle, [at, it.text]);
      } else {
        const x =
            typeof point.x === 'number'
              ? tikzNumber(point.x, it.preciseCoordinates ? 9 : 4)
              : point.x,
          y =
            typeof point.y === 'number'
              ? tikzNumber(point.y, it.preciseCoordinates ? 9 : 4)
              : point.y;
        if (hasOffset)
          tikzCall(lines, nesting, 'hypLabelD', labelStyle, [
            x,
            y,
            anchor,
            it.text,
            direction,
            shift,
          ]);
        else if (anchor) tikzCall(lines, nesting, 'hypLabelA', labelStyle, [x, y, anchor, it.text]);
        else tikzCall(lines, nesting, 'hypLabel', labelStyle, [x, y, it.text]);
      }
    } else if (it.kind === 'text' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y))
      tikzPushText(lines, nesting, it, s);
    if (it.measureTex) tikzPush(lines, nesting, `% measured value: ${it.measureTex}`);
    if (clippedMatter) {
      nesting -= 2;
      tikzPush(lines, nesting, String.raw`\end{scope}`);
    }
    if (it.kind === 'tilePolygon' && it.filled)
      drawTikzTileFill(lines, nesting, it, preset, tikzTilingSide, s);
    else if (it.kind === 'tilePolygon' && it.outline)
      tikzAppendPath(lines, nesting, `\\draw[hypArcStyle,${s}] `, tikzTilingPath(it.sides, true));
    else if (it.kind === 'tileArc' || it.kind === 'tileLine')
      tikzAppendPath(lines, nesting, `\\draw[hypArcStyle,${s}] `, tikzTilingSide(it));
  }
  if (scopeOpen) tikzPush(lines, 2, String.raw`\end{scope}`);
  tikzPush(lines, 0, String.raw`\end{tikzpicture}` + '\n' + String.raw`\end{document}`);
  const body = lines.join('\n'),
    usage = tikzUsage(items, preset, body);
  return (
    '% ' +
    HYPERFIG_VERSION_LABEL +
    '\n' +
    tikzPreamble(preset, usesAmssymbForItems(items), latex, usage) +
    '\n\\begin{document}\n' +
    body +
    '\n'
  );
}
function drawTikzTileFill(lines, indent, it, preset, side, style) {
  const path = tikzTilingPath(it.sides, true),
    raw = it.fillColor ?? effectiveColorOf(it, preset),
    colour = tikzColour(raw, presetOf(preset)) || tikzObjectColour(raw, presetOf(preset));
  tikzAppendPath(
    lines,
    indent,
    `\\fill[${colour},fill opacity=${tikzNumber(it.fillOpacity ?? 0.16)}] `,
    path
  );
  if (it.outline) tikzAppendPath(lines, indent, `\\draw[hypArcStyle,${style}] `, path);
}
function exportObjectComment(o, r) {
  const kind = r.kind === 'commonPerp' ? 'common perpendicular geodesic' : r.kind,
    namedPoints = (o.parents || [])
      .map((id) => objectById(id)?.label)
      .filter(Boolean)
      .map((s) => String(s).replace(/^\$|\$$/g, ''));
  return `${kind}${namedPoints.length ? ' ' + namedPoints.join('') : ''} (${o.id})`;
}
function tikzPushText(lines, indent, it, s) {
  const align = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left';
  const size = it.fs === 'small' ? '\\small' : it.fs === 'large' ? '\\large' : '';
  const opts = [
    s,
    `anchor=${it.anchor || (align === 'center' ? 'base' : align === 'right' ? 'base east' : 'base west')}`,
    'draw=none',
    'inner sep=0pt',
    'outer sep=0pt',
    it.display ? 'align=center' : 'align=' + align,
  ].filter(Boolean);
  const content =
    size +
    ' ' +
    (it.math && it.text.includes('$')
      ? textTikzContent(it.text, true)
      : it.math
        ? '$' + textTikzContent(it.text, true) + '$'
        : textTikzContent(it.text, false));
  tikzPush(
    lines,
    indent,
    `\\node[${opts.join(',')}] at (${tikzNumber(it.point.x)},${tikzNumber(it.point.y)}) {${content}};`
  );
}
// Generated package and embedded inline macros share the same reduced usage analysis.
function tikzMacroBlock(preset, usage = null) {
  const header = tikzPreamble(preset, false, {}, usage);
  return (
    header.split(
      '% HyperFig semantic Poincare-disk macros. Redefine these to restyle a paper.\n'
    )[1] || ''
  ).replaceAll('\\newcommand', '\\providecommand');
}

// Model-space bounds for width mode. In the browser this includes the rendered labels and text;
// Node checks without a DOM use the model boundary, which contains their sample labels.
function tikzExportContentBox(model, boundary, placedItems = []) {
  let x0 = model === 'band' ? -2 : -1,
    y0 = model === 'band' ? -Math.PI / 2 : -1,
    x1 = model === 'band' ? 2 : 1,
    y1 = model === 'band' ? Math.PI / 2 : 1;
  if (typeof exportContentBox === 'function' && typeof fromScreen === 'function') {
    const box = exportContentBox(),
      M = (z) =>
        model === 'klein'
          ? H.klein(z)
          : model === 'band'
            ? H.band(z)
            : model === 'halfplane'
              ? H.uhp(z)
              : z;
    const map = (x, y) => M(fromScreen({ x, y })),
      a = map(box.x0, box.y0),
      b = map(box.x1, box.y1);
    x0 = model === 'band' && boundary ? -2 : Math.min(a.x, b.x);
    y0 = Math.min(a.y, b.y);
    x1 = model === 'band' && boundary ? 2 : Math.max(a.x, b.x);
    y1 = Math.max(a.y, b.y);
    const finiteHorizontal = model === 'halfplane' ? halfplaneFiniteHorizontalBounds() : null,
      finiteHeight = model === 'halfplane' ? halfplaneFiniteHeightCap() : Infinity;
    for (const it of exportItems()) {
      const idealGeodesic =
          (it.kind === 'geodesic' || it.sourceKind === 'geodesic') &&
          it.geo?.endpoints?.some((z) => H.abs(z) >= 1 - 1e-9),
        points = [];
      // Export paths are already chart coordinates in the plane models; GTRI label boxes and
      // geodesic endpoints are still disk coordinates and need the same chart map as TikZ.
      if (it.point) points.push({ z: it.point, chart: true });
      if (it.labelBounds) points.push(...it.labelBounds.map((z) => ({ z, chart: false })));
      if (it.points) points.push(...it.points.map((z) => ({ z, chart: true })));
      if (it.geo) points.push(...it.geo.endpoints.map((z) => ({ z, chart: false })));
      for (const { z, chart } of points) {
        const p =
          it.chartPoints || (chart && ['halfplane', 'band'].includes(model))
            ? z
            : it.orbital && model === 'klein' && H.abs(z) > 1
              ? z
              : M(z);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        if (
          idealGeodesic &&
          (p.y > finiteHeight ||
            (finiteHorizontal && (p.x < finiteHorizontal.min || p.x > finiteHorizontal.max)))
        )
          continue;
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    }
  } else if (!boundary || model === 'halfplane' || model === 'band')
    throw Error('The current view is needed to fit this figure.');
  // The cropped page must contain labels placed for paper, which may lie outside what the canvas shows.
  for (const { paperBox: box } of placedItems) {
    if (!box) continue;
    x0 = Math.min(x0, box.x0);
    y0 = Math.min(y0, box.y0);
    x1 = Math.max(x1, box.x1);
    y1 = Math.max(y1, box.y1);
  }
  if (boundary && model !== 'halfplane' && model !== 'band') {
    x0 = Math.min(x0, -1);
    y0 = Math.min(y0, -1);
    x1 = Math.max(x1, 1);
    y1 = Math.max(y1, 1);
  }
  if (boundary && model === 'halfplane') {
    x0 = Math.min(x0, -2);
    x1 = Math.max(x1, 2);
    y0 = Math.min(y0, 0);
  }
  if (boundary && model === 'band') {
    x0 = Math.min(x0, -5);
    y0 = Math.min(y0, -Math.PI / 2);
    x1 = Math.max(x1, 5);
    y1 = Math.max(y1, Math.PI / 2);
  }
  return { x0, y0, x1, y1 };
}
function adjustComputedWidthLeaders(items, model, boundary, width) {
  const match = /^(\d+(?:\.\d+)?)cm$/.exec(width);
  if (!match) return;
  const box = tikzExportContentBox(model, boundary),
    span = box.x1 - box.x0;
  if (!(span > 0)) return;
  const hasOrbitalRing =
      ['disk', 'klein'].includes(model) &&
      typeof exportItems === 'function' &&
      exportItems().some((item) => item.orbital),
    scale = Number(match[1]) / (span + (hasOrbitalRing && boundary ? 0.1 : 0));
  if (!(scale > 0)) return;
  const labels = new Map(
    items.filter((item) => item.kind === 'label').map((item) => [item.id, item])
  );
  for (const leader of items) {
    if (leader.kind !== 'leader' || !leader.outsideBoundary || leader.points?.length !== 2)
      continue;
    const label = labels.get(leader.id.replace(/-label-leader$/, '-annotation')),
      metrics = label?.paperNodeSize;
    if (!label?.point || !metrics?.textWidth || !metrics?.textHeight) continue;
    const [anchor] = leader.points,
      centre = label.point,
      dx = centre.x - anchor.x,
      dy = centre.y - anchor.y,
      length = Math.hypot(dx, dy),
      bounds = label.labelBounds,
      reservedWidth = bounds
        ? Math.max(...bounds.map((q) => q.x)) - Math.min(...bounds.map((q) => q.x))
        : metrics.width / 30,
      reservedHeight = bounds
        ? Math.max(...bounds.map((q) => q.y)) - Math.min(...bounds.map((q) => q.y))
        : metrics.height / 30,
      width = Math.max(reservedWidth, (metrics.textWidth * 3) / scale + 0.01),
      height = Math.max(reservedHeight, (metrics.textHeight * 3) / scale + 0.01),
      intersection = (halfWidth, halfHeight) => {
        let best = Infinity;
        const tx =
            dx > 0
              ? (centre.x - halfWidth - anchor.x) / dx
              : dx < 0
                ? (centre.x + halfWidth - anchor.x) / dx
                : Infinity,
          ty =
            dy > 0
              ? (centre.y - halfHeight - anchor.y) / dy
              : dy < 0
                ? (centre.y + halfHeight - anchor.y) / dy
                : Infinity;
        for (const t of [tx, ty]) {
          if (!(t >= 0) || !Number.isFinite(t)) continue;
          const q = { x: anchor.x + t * dx, y: anchor.y + t * dy };
          if (
            q.x >= centre.x - halfWidth - 1e-12 &&
            q.x <= centre.x + halfWidth + 1e-12 &&
            q.y >= centre.y - halfHeight - 1e-12 &&
            q.y <= centre.y + halfHeight + 1e-12
          )
            best = Math.min(best, t);
        }
        return best;
      },
      original = intersection(reservedWidth / 2, reservedHeight / 2),
      expanded = intersection(width / 2, height / 2);
    if (!(expanded < original) || !Number.isFinite(expanded)) continue;
    const t = Math.min(0.599 / length, Math.max(0, expanded - 0.0005 / length));
    leader.points = [anchor, { x: anchor.x + t * dx, y: anchor.y + t * dy }];
  }
}

function tikzExportSources(items, model = 'disk', preset = 'paper', options = {}) {
  const output = options.output || 'standalone',
    macroMode = options.macros || 'inline',
    size = options.size || 'natural',
    width = String(options.width || '0.6\\textwidth').trim(),
    boundary = options.boundary !== false,
    margin = String(options.margin || '2mm').trim();
  if (
    !['standalone', 'picture'].includes(output) ||
    !['inline', 'sty'].includes(macroMode) ||
    !['natural', 'width'].includes(size)
  )
    throw Error('Invalid TikZ export options.');
  if (size === 'width' && !width)
    throw Error('Enter a TeX width, for example 0.6\\textwidth or 8cm.');
  if (size === 'width') adjustComputedWidthLeaders(items, model, boundary, width);
  const original = tikzDocument(items, model, preset, size === 'width', options.latex || {}),
    start = original.indexOf('\\begin{tikzpicture}'),
    endMark = '\\end{tikzpicture}',
    end = original.indexOf(endMark, start) + endMark.length;
  let picture = original.slice(start, end);
  if (!boundary) {
    if (!margin) throw Error('Enter a TeX margin, for example 2mm.');
    picture = picture.replace(
      /\\draw\[(?:gray!55|black),line width=\.4pt(?:,solid)?\] \(0,0\) circle\[radius=1\];\n|\\clip \(0,0\) circle\[radius=1\];\n/g,
      ''
    );
    const box = tikzExportContentBox(model, false, items),
      x0 = tikzNumber(box.x0),
      y0 = tikzNumber(box.y0),
      x1 = tikzNumber(box.x1),
      y1 = tikzNumber(box.y1);
    picture = picture.replace(
      endMark,
      `\\pgfresetboundingbox\n\\path[reset cm,use as bounding box] ([xshift=-${margin},yshift=-${margin}]${x0}*3,${y0}*3) rectangle ([xshift=${margin},yshift=${margin}]${x1}*3,${y1}*3);\n${endMark}`
    );
  }
  if (size === 'width') {
    const box = tikzExportContentBox(model, boundary),
      span = box.x1 - box.x0,
      hasOrbitalRing =
        ['disk', 'klein'].includes(model) &&
        typeof exportItems === 'function' &&
        exportItems().some((it) => it.orbital);
    if (!(span > 0)) throw Error('The figure needs a nonzero width for width mode.');
    const scale = `((${width})${boundary ? '' : '-2*(' + margin + ')'})/(${tikzNumber(span, 9)}*1cm${hasOrbitalRing && boundary ? '+2*(0.5mm)' : ''})`;
    const metrics =
      [
        '\\pgfmathsetmacro{\\hypWidthScale}{' + scale + '}',
        '\\pgfmathsetmacro{\\hypBoxXa}{(' + tikzNumber(box.x0, 9) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxYa}{(' + tikzNumber(box.y0, 9) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxXb}{(' + tikzNumber(box.x1, 9) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxYb}{(' + tikzNumber(box.y1, 9) + ')*\\hypWidthScale}',
      ].join('\n') + '\n';
    picture = metrics + picture.replace('scale=3,', 'scale=\\hypWidthScale,');
    if (model === 'halfplane')
      picture = picture.replace(
        /\(-2,0\)(\s*)-- \(2,0\)/,
        `(${tikzNumber(box.x0)},0)$1-- (${tikzNumber(box.x1)},0)`
      );
    if (model === 'band')
      for (const y of [-Math.PI / 2, Math.PI / 2]) {
        const yText = tikzNumber(y);
        picture = picture.replace(
          new RegExp(`\\(-5,${yText}\\)(\\s*)-- \\(5,${yText}\\)`),
          `(${tikzNumber(box.x0)},${yText})$1-- (${tikzNumber(box.x1)},${yText})`
        );
      }
    if (hasOrbitalRing) {
      const requestedWidth = `(${width})`,
        lowerMargin = boundary ? '1mm' : margin,
        midX = tikzNumber((box.x0 + box.x1) / 2, 9);
      picture = picture.replace(
        /\\begin\{tikzpicture\}[^\n]*\n/,
        (start) =>
          start +
          `\\pgfmathsetmacro{\\hypBoxMidX}{(${midX})*\\hypWidthScale}` +
          '\n' +
          `\\path[reset cm,use as bounding box] ([xshift=-0.5*${requestedWidth},yshift=-${lowerMargin}]\\hypBoxMidX,\\hypBoxYa) rectangle ([xshift=0.5*${requestedWidth},yshift=${lowerMargin}]\\hypBoxMidX,\\hypBoxYb);` +
          '\n'
      );
    }
    // In boundary-off width mode this replaces the natural-size crop path just added.
    if (!boundary)
      picture = picture.replace(
        /\\pgfresetboundingbox\n\\path\[reset cm,use as bounding box\][\s\S]*?;\n(?=\\end\{tikzpicture\})/,
        ''
      );
    // Enforce the complete content width, including every paper-sized ring label,
    // instead of relying on TikZ's tighter measured glyph extents.
  }
  const usage = tikzUsage(items, preset, picture),
    needsDecorations = usage.libraries.has('decorations.markings'),
    needsAmssymb = usesAmssymbForItems(items),
    library = usage.libraries.size
      ? '\\usetikzlibrary{' + [...usage.libraries].join(',') + '}\n'
      : '',
    macroBlock = tikzMacroBlock(preset, usage),
    guarded = latexExtra(options.latex, 'macros') + library + macroBlock + '\n',
    sty =
      '% HyperFig semantic drawing macros\n\\ProvidesPackage{hyperfig}\n\\RequirePackage{tikz}\n' +
      (usage.amsmath ? '\\RequirePackage{amsmath}\n' : '') +
      (needsAmssymb ? '\\RequirePackage{amssymb}\n' : '') +
      library +
      macroBlock +
      latexExtra(options.latex, 'macros');
  let tex;
  if (output === 'standalone') {
    const border = size === 'width' || !boundary ? '0pt' : '4pt';
    tex =
      (size === 'width'
        ? '\\documentclass[varwidth,border=0pt]{standalone}\n\\usepackage{tikz}'
        : '\\documentclass[tikz,border=' + border + ']{standalone}\n\\usepackage{tikz}') +
      (usage.amsmath ? '\n\\usepackage{amsmath}' : '') +
      (needsAmssymb ? '\n\\usepackage{amssymb}' : '') +
      latexExtra(options.latex, 'preamble') +
      (library ? '\n' + library : '\n') +
      (macroMode === 'sty' ? '\\usepackage{hyperfig}\n' : guarded) +
      '\\begin{document}\n' +
      picture +
      '\n\\end{document}\n';
  } else tex = macroMode === 'sty' ? '% needs \\usepackage{hyperfig}\n' : '';
  if (output === 'picture') tex += (macroMode === 'inline' ? guarded : '') + picture + '\n';
  return {
    tex: '% ' + HYPERFIG_VERSION_LABEL + '\n' + tex,
    sty: macroMode === 'sty' ? sty : null,
    packageText: macroMode === 'sty' ? sty : '',
    copyOnlyPicture: macroMode === 'sty',
  };
}
