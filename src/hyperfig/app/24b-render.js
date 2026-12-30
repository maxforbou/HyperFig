let preserveRenderCache = false;
let screenTileMetadata = new Map();
const renderErrorReports = new Set();
function render() {
  clearMeasurementGeometryCache();
  invalidateCanvasSize();
  placePendingMeasurementLabels();
  refreshAutomaticMeasurementLabels();
  canvasRenderDepth++;
  try {
    clearHelperHandleCache();
    screenTileMetadata.clear();
    if (preserveRenderCache) preserveRenderCache = false;
    else renderCache.clear();
    const svg = $('canvas'),
      { w, h, left, top } = size();
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    viewScreen = { w, h, left, top };
    const scene = $('sceneLayer'),
      grid = $('gridLayer'),
      over = $('overlayLayer');
    $('selectionLayer').replaceChildren();
    scene.replaceChildren();
    grid.replaceChildren();
    over.replaceChildren();
    screenPaths.clear();
    const lbl = $('labelLayer');
    if (lbl) lbl.replaceChildren();
    const missingObjects = [];
    const clipC = $('clipCircle'),
      clipR = $('clipRect');
    if (state.view.model !== 'halfplane' && state.view.model !== 'band') {
      const c = boundaryOriginScreen();
      clipC.setAttribute('cx', c.x);
      clipC.setAttribute('cy', c.y);
      clipC.setAttribute('r', state.view.scale);
      clipC.style.display = '';
      clipR.style.display = 'none';
    } else {
      clipC.style.display = 'none';
      clipR.style.display = '';
      clipR.setAttribute('x', 0);
      clipR.setAttribute('y', 0);
      clipR.setAttribute('width', w);
      clipR.setAttribute('height', h);
    }
    const clipDefs = $('canvas').querySelector('defs');
    for (const item of state.objects) {
      const pts = clipDomainFor(item);
      if (!pts) continue;
      const path = pathD(pts, true, state.view.model === 'klein'),
        id = 'domainClip-' + item.id;
      let cp = clipDefs.querySelector('#' + id);
      if (!cp) cp = el('clipPath', { id }, clipDefs);
      else cp.replaceChildren();
      el('path', { d: path }, cp);
    }
    const layerGroup = el('g', { 'clip-path': 'url(#modelClip)' }, scene);
    for (const o of objectsInDrawOrder()) {
      try {
        const editHandle = figurePointEditActiveFor(o);
        if ((!o.visible && !editHandle) || !layerOK(o)) continue;
        const r = resolve(o.id);
        if (!r || r.kind === 'error') {
          if (r) message((o.label || o.id) + ': ' + r.error, true);
          continue;
        }
        const clipping = clipDomainFor(o),
          group = el('g', { 'data-id': o.id, class: 'object' }, layerGroup);
        if (clipping) group.setAttribute('clip-path', 'url(#domainClip-' + o.id + ')');
        if (r.kind === 'point') {
          const p = toScreen(r.point),
            paint = objectPaint(o);
          if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
            const handle = pointMark(o, p, o.ideal ? over : group);
            if (editHandle) {
              for (const node of [handle, ...handle.querySelectorAll('[data-id]')])
                node.setAttribute('data-edit-handle', o.id);
              el(
                'circle',
                {
                  cx: p.x,
                  cy: p.y,
                  r: 9,
                  fill: 'transparent',
                  class: 'handle',
                  'data-edit-handle': o.id,
                },
                group
              );
            }
          }
          addLabel(o, group, r.point);
        } else if (r.kind === 'rightAngleMarker') {
          if (o.show) drawAnnotation(o, group, measureData(o));
        } else if (r.kind === 'measure') {
          if (o.show && r.data) drawAnnotation(o, group, r.data);
        } else if (r.kind === 'text') {
          if (r.text && r.text.trim()) drawTextObject(o, group, r);
        }
        if (r.kind === 'text' && r.missing) missingObjects.push(o.id);
        else if (r.kind === 'commonPerp') {
          if (r.geodesic) {
            for (const branch of [
              H.sampleGeodesic(r.geodesic),
              H.geodesicSegmentSamples(r.geodesic, r.feet[0], r.feet[1], 24),
            ])
              drawPath(o, group, branch);
            for (const p of r.feet) {
              const s = toScreen(p);
              el('circle', { cx: s.x, cy: s.y, r: 3, fill: styleColor(o.style) }, group);
            }
            addText(o, group, H.lerp(r.feet[0], r.feet[1], 0.5), 'd = ' + fmt(r.distance), true);
          } else
            addText(
              o,
              group,
              H.C(),
              '0 — no common perpendicular (' + (r.cause || r.kind) + ')',
              true
            );
        } else if (r.kind === 'coordinateGrid') drawCoordinateGrid(o, group, r);
        else if (r.kind === 'wrapped') {
          for (const branch of samplesFor(r)) drawPath(o, group, branch);
          if (r.showLength)
            addText(
              o,
              group,
              wrappedLengthLabelPoint(o, r),
              (r.primitive ? 'primitive L = ' : 'L = ') + fmt(r.length),
              true
            );
        } else if (r.kind === 'tessellation') {
          const displayed = worldResult(r).tessellation.polygons,
            fill = tilingFirstFill(o, state.theme, o.style || 'main'),
            fills = [],
            strokes = [],
            rawPaths = [];
          for (const poly of displayed) {
            const d = tilingPathD(tilingSides(poly, state.view.model), true);
            if (!d) continue;
            fills.push(d);
            strokes.push(d);
            rawPaths.push(poly);
          }
          if (fill && fills.length)
            el(
              'path',
              {
                d: fills.join(''),
                'fill-rule': 'nonzero',
                stroke: 'none',
                fill: fill.color,
                'fill-opacity': fill.opacity,
                class: 'object tiling-tile',
                'data-id': o.id,
                'data-tiling-fill': 'first',
              },
              group
            );
          if (strokes.length)
            el(
              'path',
              {
                d: strokes.join(''),
                ...svgStyle(o),
                'fill-rule': 'nonzero',
                class: 'object tiling-tile',
                'data-id': o.id,
                'data-tile-kind': 'regular',
              },
              group
            );
          screenPaths.set(o.id, rawPaths);
          screenTileMetadata.set(
            o.id,
            rawPaths.map((_, index) => ({ kind: 'regular', index }))
          );
          for (const raw of displayed)
            for (let i = 0; i < raw.length; i++)
              curveDecorations(
                o,
                group,
                H.geodesicSegmentSamples(
                  H.geodesicFromPoints(raw[i], raw[(i + 1) % raw.length]),
                  raw[i],
                  raw[(i + 1) % raw.length],
                  12
                )
              );
        } else if (r.kind === 'domain') drawDomain(o, group, r);
        else if (r.kind === 'triangleTiling') drawTriangleTiling(o, group, r, worldResult(r));
        else if (state.view.model === 'klein' && r.kind === 'geodesic') {
          const g = r.geo;
          drawKleinChord(o, group, g.endpoints[0], g.endpoints[1]);
          addLabel(o, group, labelPoint(r));
        } else if (r.kind === 'polygon') {
          drawPolygonModel(o, group, r);
          addLabel(o, group, labelPoint(r));
        } else {
          for (const branch of samplesFor(r)) drawPath(o, group, branch, r.kind === 'polygon');
          if (r.kind === 'polygon') {
            drawPolygonModel(o, group, r);
            addLabel(o, group, labelPoint(r));
          } else if (
            ['geodesic', 'segment', 'ray', 'circle', 'hypercycle', 'horocycle', 'arc'].includes(
              r.kind
            )
          )
            addLabel(o, group, labelPoint(r));
        }
      } catch (error) {
        const key = o.id + ': ' + error.message;
        if (!renderErrorReports.has(key)) {
          renderErrorReports.add(key);
          passiveMessage((o.label || o.id) + ': ' + error.message);
          $('message').classList.add('error');
        }
      }
    }
    // Two sides of a polygon are drawn exactly once. Every branch of its stroke shares its sampled geodesic outline
    // with the fill: straight links between the raw vertices would bulge away from the hyperbolic sides in the disk and
    // the upper half-plane.
    // pathD applies the view's map exactly once.
    function drawPolygonModel(o, g, r) {
      for (let i = 0; i < r.points.length; i++) {
        const a = r.points[i],
          b = r.points[(i + 1) % r.points.length];
        curveDecorations(o, g, H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24));
      }
      const outline = polygonGeodesicOutline(r.points, 'disk'),
        exact =
          state.view.model === 'disk' || state.view.model === 'halfplane'
            ? exactPolygonPathD(r.points)
            : null,
        d = exact || pathD(outline, true, state.view.model === 'klein');
      if (!d) return;
      el('path', { d, ...svgStyle(o), class: 'object', 'data-id': o.id }, g);
      el('path', { d, class: 'hit', 'data-id': o.id }, g);
      screenPaths.set(o.id, (screenPaths.get(o.id) || []).concat([r.points]));
      const paint = objectPaint(o);
      el(
        'path',
        {
          d,
          fill: paint.fill,
          'fill-opacity': paint['fill-opacity'] ?? 0.09,
          stroke: 'none',
          class: 'poly-fill',
          'fill-rule': o.gtriCrossed ? 'nonzero' : undefined,
          'data-gtri-region-fill': o.gtriCrossed ? '1' : undefined,
          'data-id': o.id,
        },
        g
      );
    }
    function drawTriangleTiling(o, g, r, displayed = r) {
      const showTriangles = displayed.draw !== 'polygons',
        showPolygons = displayed.draw !== 'triangles',
        batches = new Map(),
        rawPaths = [],
        metadata = [];
      const drawTile = (tile, rawTile, role, style, kind, index) => {
        const spec =
            role === 'first'
              ? tilingFirstFill(o, state.theme, style)
              : role === 'second'
                ? tilingSecondFill(o)
                : null,
          d = tilingPathD(tilingSides(tile.points || tile, state.view.model), true);
        if (!d) return;
        const key = kind + '/' + role + '/' + style;
        if (!batches.has(key)) batches.set(key, { kind, role, style, spec, paths: [] });
        batches.get(key).paths.push(d);
        rawPaths.push(rawTile.points || rawTile);
        metadata.push({ kind, index });
      };
      const outline = (tiles, style) => {
        const paint = objectPaint({ ...o, style }),
          paths = tilingUniqueSides(tiles, state.view.model).map((side) => tilingPathD([side]));
        if (paths.some(Boolean))
          el(
            'path',
            {
              d: paths.join(''),
              stroke: paint.stroke,
              'stroke-width': paint['stroke-width'],
              'stroke-dasharray': paint['stroke-dasharray'],
              fill: 'none',
              class: 'object tiling-edge',
              'data-id': o.id,
            },
            g
          );
      };
      const role = (first) =>
        displayed.colouring !== 'checkerboard'
          ? 'none'
          : displayed.shadeABC
            ? first
              ? 'second'
              : 'first'
            : first
              ? 'first'
              : 'second';
      if (showTriangles) {
        const style = displayed.draw === 'both' ? 'construction' : o.style;
        let i = 0;
        for (const tile of displayed.tiling.triangles)
          drawTile(tile, r.tiling.triangles[i], role(tile.shaded), style, 'triangle', i++);
        outline(displayed.tiling.triangles, style);
      }
      if (showPolygons) {
        const colours =
          displayed.colouring === 'checkerboard'
            ? H.bipartiteTileColours(displayed.tiling.polygons.map((x) => x.points))
            : null;
        let i = 0;
        for (const tile of displayed.tiling.polygons)
          drawTile(
            tile,
            r.tiling.polygons[i],
            colours ? role(colours[i]) : 'none',
            o.style,
            'polygon',
            i++
          );
        outline(displayed.tiling.polygons, o.style);
      }
      // One path per fill role preserves paint and winding but avoids per-tile DOM
      // insertion. Tile indices are recoverable from the stored raw geometry.
      for (const { kind, role, style, spec, paths } of batches.values())
        el(
          'path',
          {
            d: paths.join(''),
            'fill-rule': 'nonzero',
            stroke: 'none',
            fill: spec ? spec.color : 'none',
            'fill-opacity': spec ? spec.opacity : 0,
            class: 'object tiling-tile',
            'data-id': o.id,
            'data-tile-kind': kind,
            'data-tiling-fill': role,
            'data-fill-line-style': style,
          },
          g
        );
      screenPaths.set(o.id, rawPaths);
      screenTileMetadata.set(o.id, metadata);
    }
    // Boundary is semantic model furniture, not an object.
    const boundaryInk =
      state.styles.preset === 'plain' ? objectPaint({ style: 'main' }).stroke : 'var(--disk)';
    if (state.view.model === 'band') {
      for (const y of [-Math.PI / 2, Math.PI / 2]) {
        // Chart coordinates: the boundary is fixed furniture, not moved with the plane.
        const a = screenFromModel(H.C(0, y));
        el(
          'line',
          {
            x1: 0,
            y1: a.y,
            x2: w,
            y2: a.y,
            stroke: boundaryInk,
            'stroke-width': 1.1,
            'data-boundary': '1',
          },
          over
        );
      }
    } else if (state.view.model !== 'halfplane') {
      const c = boundaryOriginScreen();
      el(
        'circle',
        {
          cx: c.x,
          cy: c.y,
          r: state.view.scale,
          fill: 'none',
          stroke: boundaryInk,
          'stroke-width': 1.1,
          class: 'boundary',
          'data-boundary': '1',
        },
        over
      );
    } else
      el(
        'line',
        {
          x1: 0,
          y1: screenFromModel(H.C(0, 0)).y,
          x2: w,
          y2: screenFromModel(H.C(0, 0)).y,
          stroke: boundaryInk,
          'stroke-width': 1.1,
          'data-boundary': '1',
        },
        over
      );
    if (isoReferenceId && !selected.has(isoReferenceId)) {
      const r = resolve(isoReferenceId);
      if (r) {
        if (r.point) {
          const p = toScreen(r.point);
          el(
            'circle',
            { cx: p.x, cy: p.y, r: 9, class: 'handle annotation', 'data-reference': '1' },
            over
          );
        } else
          for (const branch of samplesFor(r)) {
            const d = pathD(branch);
            if (d)
              el(
                'path',
                {
                  d,
                  fill: 'none',
                  stroke: 'var(--selection)',
                  'stroke-width': 4,
                  class: 'annotation',
                  'data-reference': '1',
                },
                over
              );
          }
      }
    }
    if (pendingDistance()) {
      const preview = {
          id: '__pendingDistance',
          type: 'measure',
          parents: [...steps],
          show: true,
          annotateName: true,
          style: 'measure',
        },
        data = measureData(preview),
        ghost = el('g', { 'data-preview': 'distance' }, over);
      if (data.kind === 'distance') drawAnnotation(preview, ghost, data);
    }
    // A pending measurement: mark what is chosen so far.
    if (tool === 'measure' && steps.length) {
      for (const id of steps) {
        const r = resolve(id);
        if (!r) continue;
        const pts = r.point
          ? [r.point]
          : r.kind === 'polygon'
            ? r.points
            : r.geo
              ? H.sampleGeodesic(r.geo).filter((_, i) => i % 8 === 0)
              : [];
        for (const p2 of pts) {
          const s2 = toScreen(p2);
          if (Number.isFinite(s2.x) && Number.isFinite(s2.y))
            el(
              'circle',
              {
                cx: s2.x,
                cy: s2.y,
                r: 5,
                fill: 'none',
                stroke: 'var(--selection)',
                'stroke-width': 2,
                class: 'measure-pick',
                'data-preview': 'measure-pick',
              },
              over
            );
        }
      }
    }
    drawConstructionGhost(over); // While the polygon tool is drawing: the edge to the cursor and the edge that would close the polygon.
    if (tool === 'polygon' && steps.length && !usingRegularPolygonTool()) {
      const pts = steps
        .map((id) => {
          const r = resolve(id);
          return r && r.point;
        })
        .filter(Boolean);
      const band = (a, b, cls, closing = false) => {
        if (!a || !b || H.abs2(H.sub(a, b)) < 1e-20) return;
        try {
          const g = H.geodesicFromPoints(a, b),
            d =
              ((state.view.model === 'disk' || state.view.model === 'halfplane') &&
                exactCircularPathD(H.geodesicSegmentSamples(g, a, b, 2))) ||
              pathD(H.geodesicSegmentSamples(g, a, b, 48), false, state.view.model === 'klein');
          if (!d) return;
          el(
            'path',
            {
              d,
              fill: 'none',
              stroke: 'var(--selection)',
              'stroke-width': 1.4,
              'stroke-dasharray': '5 4',
              opacity: closing ? 0.6 : 1,
              class: cls,
              'data-preview': cls,
            },
            over
          );
        } catch (e) {}
      };
      for (let i = 1; i < pts.length; i++) band(pts[i - 1], pts[i], 'poly-side');
      const cursor = snapPreview?.point || (lastPointer ? fromScreen(lastPointer) : polyCursor);
      band(pts[pts.length - 1], cursor, 'poly-rubber');
      if (pts.length >= 2) band(cursor || pts[pts.length - 1], pts[0], 'poly-close', true);
      for (const z of pts) {
        const s2 = toScreen(z);
        if (Number.isFinite(s2.x))
          el(
            'circle',
            {
              cx: s2.x,
              cy: s2.y,
              r: 3.5,
              fill: 'var(--canvas)',
              stroke: 'var(--selection)',
              'stroke-width': 1.4,
              class: 'poly-vertex',
            },
            over
          );
      }
      const first = pts[0] && toScreen(pts[0]);
      if (first && Number.isFinite(first.x))
        el(
          'circle',
          {
            cx: first.x,
            cy: first.y,
            r: 7,
            fill: 'none',
            stroke: 'var(--selection)',
            'stroke-width': 1.2,
            class: 'poly-first',
            'data-preview': 'poly-first',
          },
          over
        );
    }
    renderIsometries();
    renderHelperPointHandles();
    finishTextBoxes(layerGroup);
    refreshScreenTextBoxes();
    refreshAutomaticMeasurementLabels();
    refreshScreenTextBoxes();
    renderSelectionHighlights();
    if (missingObjects.length && !textEditor && $('message').dataset.missing !== '1') {
      $('message').textContent = 'A text is pinned to an object that is gone: it is not drawn.';
      $('message').classList.add('error');
      $('message').dataset.missing = '1';
    }
    if (!missingObjects.length && $('message').dataset.missing === '1') {
      delete $('message').dataset.missing;
      $('message').classList.remove('error');
      if (!textEditor) $('message').textContent = '';
    }
    updateObjectList();
    updateInspector();
    renderGroupPanel();
    renderMeasurements();
    $('undoBtn').disabled = !history.length && !nudgeBurst;
    $('redoBtn').disabled = !future.length;
    $('zoom').textContent = Math.round((state.view.scale / fitScale()) * 100) + '%';
    syncRecentre();
    syncViewScrollbars();
    syncStackingControls();
    renderAtDistanceChoices();
  } finally {
    canvasRenderDepth--;
    invalidateCanvasSize();
  }
}
// Triangle-tile sides and their keys are shared by the canvas and both exporters.
// Wrapped lengths often share the centre or another anchor. Stagger only colliding labels, by one line height.
function wrappedLengthLabelPoint(o, r, tex = false) {
  const base = labelPoint(r),
    gap = 18 / (tex ? (3 * 96) / 2.54 : state.view.scale);
  let level = 0;
  for (const other of state.objects) {
    if (other.id === o.id) break;
    if (
      other.type !== 'wrappedGeodesic' ||
      other.showLength === false ||
      !other.visible ||
      !layerOK(other)
    )
      continue;
    const rr = resolve(other.id);
    if (rr && rr.kind === 'wrapped' && H.abs(H.sub(labelPoint(rr), base)) < gap * 0.8) level++;
  }
  return H.C(base.x, base.y - level * gap);
}
function tilingSide(a, b, model) {
  if (model === 'band') {
    const g = H.geodesicFromPoints(a, b),
      sampled = adaptiveBandGeodesicSegment(g, a, b),
      // A finite tile far outside the band viewport still needs endpoints for
      // outlines, exports and bounded-radius placement ghosts. Unlike a curve,
      // it cannot be represented by an empty adaptive viewport sample.
      points = (sampled.length ? sampled : H.geodesicSegmentSamples(g, a, b)).map(H.band);
    return { kind: 'tileSamples', a: points[0], b: points.at(-1), points };
  }
  if (model === 'klein') return { kind: 'tileLine', a: H.klein(a), b: H.klein(b) };
  const M = model === 'halfplane' ? (z) => H.uhp(z) : (z) => z,
    g = H.geodesicFromPoints(a, b),
    A = M(a),
    B = M(b),
    mid = M(H.geodesicSegmentSamples(g, a, b, 2)[1]);
  if (model === 'disk' && g.diameter) return { kind: 'tileLine', a: A, b: B };
  let c = g.c,
    radius = g.r;
  if (model === 'halfplane') {
    const det = H.cross(H.sub(B, A), H.sub(mid, A));
    if (Math.abs(det) < 1e-12 * Math.max(1, H.abs(H.sub(B, A)) * H.abs(H.sub(mid, A))))
      return { kind: 'tileLine', a: A, b: B };
    const fitted = H.circularArcFromPoints([A, mid, B]);
    if (fitted) return fitted;
    // A degenerate side is still a side: retain its samples rather than
    // rejecting the whole tiling when no circle can be fitted.
    return { kind: 'tileSamples', a: A, b: B, points: [A, mid, B] };
  }
  const start = Math.atan2(A.y - c.y, A.x - c.x),
    end = Math.atan2(B.y - c.y, B.x - c.x),
    midAngle = Math.atan2(mid.y - c.y, mid.x - c.x);
  let delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const positive = delta > 0,
    midSweep = positive
      ? (((midAngle - start) % H.TAU) + H.TAU) % H.TAU
      : (((start - midAngle) % H.TAU) + H.TAU) % H.TAU;
  if (midSweep > Math.abs(delta) + 1e-10) delta += positive ? -H.TAU : H.TAU;
  return { kind: 'tileArc', a: A, b: B, c, radius, start, delta, points: [A, B] };
}
function tilingSideD(s) {
  const a = screenFromModel(s.a),
    b = screenFromModel(s.b);
  if (s.kind === 'tileSamples')
    return s.points
      .slice(1)
      .map((p) => {
        const q = screenFromModel(p);
        return ` L${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
      })
      .join('');
  if (s.kind === 'tileLine') return ` L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  const r = s.radius * state.view.scale,
    large = Math.abs(s.delta) > Math.PI ? 1 : 0,
    sweep = s.delta > 0 ? 0 : 1;
  return ` A${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} ${sweep} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}
function tilingPathD(sides, close = false) {
  if (!sides.length) return '';
  const a = screenFromModel(sides[0].a);
  return (
    `M${a.x.toFixed(2)} ${a.y.toFixed(2)}` + sides.map(tilingSideD).join('') + (close ? ' Z' : '')
  );
}
function tilingSides(poly, model) {
  const pts = poly.points || poly;
  return pts.map((a, i) => tilingSide(a, pts[(i + 1) % pts.length], model));
}
function tilingUniqueSides(polys, model) {
  const seen = new Map();
  for (const poly of polys)
    for (const s of tilingSides(poly, model)) {
      const key = [s.a, s.b]
        .map((z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9))
        .sort()
        .join('|');
      if (!seen.has(key)) seen.set(key, s);
    }
  return [...seen.values()];
}
function drawKleinChord(o, parent, a, b) {
  const sa = toScreen(a),
    sb = toScreen(b);
  const d = `M${sa.x.toFixed(2)} ${sa.y.toFixed(2)} L${sb.x.toFixed(2)} ${sb.y.toFixed(2)}`;
  el('path', { d, ...svgStyle(o), class: 'object', 'data-id': o.id }, parent);
  el('path', { d, class: 'hit', 'data-id': o.id }, parent);
  screenPaths.set(o.id, [[a, b]]);
}
function curveMarkAt(points, f) {
  if (!points || points.length < 2) return null;
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = H.abs(H.sub(points[i], points[i - 1]));
    lengths.push(d);
    total += d;
  }
  if (!(total > 1e-12)) return null;
  let target = f * total;
  for (let i = 1; i < points.length; i++) {
    const d = lengths[i - 1];
    if (target <= d || i === points.length - 1) {
      const t = Math.max(0, Math.min(1, target / d)),
        p = H.lerp(points[i - 1], points[i], t),
        a = toScreen(points[i - 1]),
        b = toScreen(points[i]),
        q = toScreen(p);
      return { x: q.x, y: q.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    target -= d;
  }
  return null;
}
function curveDecorations(o, parent, points) {
  const paint = objectPaint(o),
    arrows = paint.arrows || 'none',
    ticks = Number(paint.ticks) || 0;
  if (arrows === 'none' && !ticks) return;
  const arrow = (f, reverse = false) => {
    const q = curveMarkAt(points, f);
    if (!q) return;
    const angle = q.angle + (reverse ? Math.PI : 0),
      path = 'M-9 -4L0 0L-9 4Z',
      attrs = {
        d: path,
        fill: paint.stroke,
        stroke: 'none',
        class: 'curve-mark arrowhead',
        'data-id': o.id,
        'data-decoration': 'arrow',
        transform: `translate(${q.x} ${q.y}) rotate(${(angle * 180) / Math.PI})`,
      };
    el('path', attrs, parent);
  };
  if (arrows === 'end' || arrows === 'both') arrow(1);
  if (arrows === 'start' || arrows === 'both') arrow(0, true);
  if (arrows === 'middle') arrow(0.5);
  else if (arrows === 'middle2') {
    arrow(0.47);
    arrow(0.53);
  }
  const positions =
    ticks === 1 ? [0.5] : ticks === 2 ? [0.47, 0.53] : ticks === 3 ? [0.44, 0.5, 0.56] : [];
  for (const f of positions) {
    const q = curveMarkAt(points, f);
    if (!q) continue;
    const dx = Math.cos(q.angle),
      dy = Math.sin(q.angle),
      x0 = q.x + dy * 4,
      y0 = q.y - dx * 4,
      x1 = q.x - dy * 4,
      y1 = q.y + dx * 4;
    el(
      'path',
      {
        d: `M${x0} ${y0}L${x1} ${y1}`,
        fill: 'none',
        stroke: paint.stroke,
        'stroke-width': paint['stroke-width'],
        'stroke-linecap': 'butt',
        class: 'curve-mark tick',
        'data-id': o.id,
        'data-decoration': 'tick',
      },
      parent
    );
  }
}
function drawPath(o, parent, points, close = false, quiet = false) {
  const exact =
      !close && (state.view.model === 'disk' || state.view.model === 'halfplane')
        ? exactCircularPathD(points)
        : null,
    d = exact || pathD(points, close, state.view.model === 'klein');
  if (!d) return;
  const attrs = { d, ...svgStyle(o), class: 'object', 'data-id': o.id };
  const line = el('path', attrs, parent);
  if (!quiet) el('path', { d, class: 'hit', 'data-id': o.id }, parent);
  curveDecorations(o, parent, points);
  screenPaths.set(o.id, (screenPaths.get(o.id) || []).concat([points]));
  return line;
}
function labelPoint(r) {
  if (r.point) return r.point;
  const s = samplesFor(r)[0];
  return s && s.length ? s[Math.floor(s.length / 2)] : H.C();
}
function objectLabelOffset(o) {
  const off = o.labelOffset || { angle: -Math.PI / 4, dist: o.type === 'point' ? 14 : 7 };
  if (o.type !== 'point' || Math.abs(off.angle + Math.PI / 4) > 1e-9 || off.dist !== 14) return off;
  const r = resolve(o.id);
  if (!r || !r.point) return off;
  const s = toScreen(r.point),
    q = { x: s.x + off.dist * Math.cos(off.angle), y: s.y + off.dist * Math.sin(off.angle) };
  for (const m of state.objects) {
    if (m.type !== 'measure' || !m.show || !m.visible || !layerOK(m)) continue;
    const d = measureData(m);
    if (d.kind === 'unsupported') continue;
    const p = toScreen(measurementLabelPoint(m, d, state.view.model, false));
    if (Math.abs(p.x - q.x) < 80 && Math.abs(p.y - q.y) < 30)
      return { ...off, angle: off.angle + Math.PI };
  }
  return off;
}
function labelScreenPosition(o, s) {
  const off = objectLabelOffset(o);
  return { x: s.x + Math.cos(off.angle) * off.dist, y: s.y + Math.sin(off.angle) * off.dist };
}
// ---- KaTeX: every label and every text object is typeset by KaTeX when it can be, and falls back to the source in
// monospace with a small warning marker when it cannot. A render is memoised by (source, display, colour, size).
