let constructionPreviewSerial = 0;
function withConstructionPreview(spec, cursor, draw) {
  if (cursor === null && lastPointer) cursor = fromScreen(lastPointer);
  const savedState = state,
    previousCache = renderCache;
  try {
    state = { ...savedState, objects: [...savedState.objects] };
    const cursorId = '__construction_cursor__',
      id = '__construction_preview_' + constructionPreviewSerial++;
    // Factory specs may create linked geometry while being evaluated, so the cursor must already exist.
    if (typeof spec === 'function' || spec.parents.includes('@cursor')) {
      if (!cursor) return false;
      state.objects.push({
        id: cursorId,
        type: 'point',
        staticPoint: cursor,
        parents: [],
        label: '',
        visible: false,
        style: 'main',
      });
    }
    const definition = typeof spec === 'function' ? spec() : spec,
      parents = definition.parents.map((parent) => (parent === '@cursor' ? cursorId : parent)),
      object = { ...definition, id, parents, label: '', visible: true };
    state.objects.push(object);
    const result = resolve(id);
    if (!result || result.kind === 'error') return false;
    draw(result, object);
    return true;
  } catch (e) {
    return false;
  } finally {
    state = savedState;
    renderCache = previousCache;
  }
}
function drawConstructionGhost(over) {
  if (
    !lastPointer ||
    (!steps.length && !isoCreator?.refs.length) ||
    ![
      'geodesic',
      'segment',
      'ray',
      'circle',
      'hypercycle',
      'horocycle',
      'bisector',
      'angleBisector',
      'perpendicular',
      'atDistance',
      'midpoint',
      'arc',
      'commonPerp',
      'coordinateGrid',
      'reflect',
      'rotate',
      'translate',
      'measure',
      'newIsometry',
    ].includes(tool)
  )
    return;
  const z = snapPreview?.point || fromScreen(lastPointer),
    point = resolve(steps[0])?.point,
    ghost = (points, name) => {
      if (!points) return;
      const d = pathD(points, false, state.view.model === 'klein');
      if (d)
        el(
          'path',
          {
            d,
            fill: 'none',
            stroke: 'var(--selection)',
            'pointer-events': 'none',
            'stroke-width': 1.6,
            'stroke-dasharray': '5 4',
            'data-preview': name,
          },
          over
        );
    },
    ghostPoint = (point, name) => {
      if (!point) return;
      const p = toScreen(point);
      if (!Number.isFinite(p.x)) return;
      el(
        'circle',
        {
          cx: p.x,
          cy: p.y,
          r: 4,
          fill: 'var(--canvas)',
          stroke: 'var(--selection)',
          'pointer-events': 'none',
          'stroke-width': 1.6,
          'data-preview': name,
        },
        over
      );
    },
    resolved = (r, name) => {
      if (r.data) {
        if (r.data.path) ghost(r.data.path, name);
        if (r.data.perp) ghost(r.data.perp, name);
        if (r.data.segment) ghost(r.data.segment, name);
        for (const branch of r.data.segments || []) ghost(branch, name);
        for (const branch of r.data.arc || []) ghost(branch, name);
        if (r.data.at) ghostPoint(r.data.at, name);
        return;
      }
      if (r.point) ghostPoint(r.point, name);
      if (r.geodesic && r.feet) {
        ghost(H.sampleGeodesic(r.geodesic), name);
        ghost(H.geodesicSegmentSamples(r.geodesic, r.feet[0], r.feet[1], 24), name);
        ghostPoint(r.feet[0], name);
        ghostPoint(r.feet[1], name);
        return;
      }
      for (const branch of samplesFor(r)) ghost(branch, name);
    },
    preview = (spec, name = tool, move = true) => {
      if (spec.type === 'image' && objectById(spec.parents[0])?.type === 'group') {
        let any = false;
        for (const id of selectionUnits([spec.parents[0]]))
          any = preview({ ...spec, parents: [id, ...spec.parents.slice(1)] }, name, move) || any;
        return any;
      }
      return withConstructionPreview(spec, move ? z : null, (r) => resolved(r, name));
    };
  try {
    switch (tool) {
      case 'geodesic':
      case 'segment':
      case 'ray': {
        if ($('quantity').value.trim() && hoverCandidate) {
          const base = objectById(hoverCandidate);
          preview(
            {
              type: 'ray',
              mode: 'angleFrom',
              parents: [steps[0], hoverCandidate],
              angle: exactQuantity(0).expr,
              direction:
                base?.type === 'ray' ? 1 : rayOrientationFromClick(hoverCandidate, steps[0], z),
            },
            'ray',
            false
          );
          break;
        }
        const first = resolve(steps[0]).point,
          g = H.geodesicFromPoints(first, z);
        ghost(
          tool === 'geodesic'
            ? H.sampleGeodesic(g)
            : tool === 'segment'
              ? H.geodesicSegmentSamples(g, first, z, 24)
              : H.geodesicSegmentSamples(
                  g,
                  first,
                  H.canonical(g).inv(
                    H.C(H.canonical(g).phi(z).x >= H.canonical(g).phi(first).x ? 1 : -1, 0)
                  ),
                  24
                ),
          'curve'
        );
        break;
      }
      case 'bisector': {
        const first = resolve(steps[0]).point,
          g = H.geodesicFromPoints(first, z),
          mid = H.geodesicMidpoint(g, first, z),
          normal = H.rot(H.tangentAt(g, mid, z), Math.PI / 2);
        ghost(H.sampleGeodesic(H.geodesicFromTangent(mid, normal)), 'perpendicular-bisector');
        break;
      }
      case 'angleBisector': {
        const a = resolve(steps[0]).point;
        if (steps.length === 1)
          ghost(H.sampleGeodesic(H.geodesicFromPoints(a, z)), 'angle-bisector-arm');
        else {
          const v = resolve(steps[1]).point,
            ua = H.unit(H.tangentAt(H.geodesicFromPoints(v, a), v, a)),
            w = H.unit(H.tangentAt(H.geodesicFromPoints(v, z), v, z)),
            sum = H.add(ua, w),
            normal = H.abs(sum) > 1e-12 ? H.unit(sum) : H.perp(ua);
          ghost(H.sampleGeodesic(H.geodesicFromTangent(v, normal)), 'angle-bisector');
        }
        break;
      }
      case 'circle': {
        if ($('circleMode').value === 'three') {
          if (steps.length >= 2) {
            const first = resolve(steps[0]).point,
              second = resolve(steps[1]).point,
              circle = H.circleThroughThree(first, second, z);
            ghost(H.sampleCircle(circle.center, circle.radius), 'circle');
          }
        } else {
          const first = resolve(steps[0]).point,
            circle = H.hyperbolicCircle(first, H.dist(first, z));
          ghost(H.sampleCircle(circle.center, circle.radius), 'circle');
        }
        break;
      }
      case 'hypercycle': {
        const geo = resolve(steps[0]).geo,
          cycle = H.hypercycle(geo, H.pointToGeodesic(z, geo).distance);
        for (const branch of H.sampleHypercycle(cycle)) ghost(branch, 'hypercycle');
        break;
      }
      case 'perpendicular':
        if (hoverCandidate)
          preview(
            { type: 'geodesic', mode: 'perpendicular', parents: [steps[0], hoverCandidate] },
            tool,
            false
          );
        break;
      case 'horocycle':
        preview({ type: 'horocycle', parents: [steps[0], '@cursor'] });
        break;
      case 'atDistance':
        if (hoverCandidate)
          preview(
            {
              type: 'point',
              mode: 'atDistance',
              parents: [steps[0], hoverCandidate],
              distance: exactQuantity(1).expr,
            },
            tool,
            false
          );
        break;
      case 'midpoint':
        preview({ type: 'point', mode: 'midpoint', parents: [steps[0], '@cursor'] });
        break;
      case 'arc':
        if (steps.length >= 2) preview({ type: 'arc', parents: [steps[0], steps[1], '@cursor'] });
        break;
      case 'commonPerp':
        if (hoverCandidate)
          preview({ type: 'commonPerp', parents: [steps[0], hoverCandidate] }, tool, false);
        break;
      case 'coordinateGrid': {
        const mode = $('gridMode').value;
        if (mode !== 'polar')
          preview({
            type: 'coordinateGrid',
            mode,
            parents: [steps[0], '@cursor'],
            ...gridOptions(mode),
          });
        break;
      }
      case 'reflect':
        if (hoverCandidate)
          preview(
            { type: 'image', mode: 'reflect', parents: [steps[0], hoverCandidate] },
            tool,
            false
          );
        break;
      case 'rotate':
        preview({
          type: 'image',
          mode: 'rotate',
          parents: [steps[0], '@cursor'],
          angle: parseAngleExpr($('quantity').value.trim() || 'pi/3'),
        });
        break;
      case 'translate':
        if (hoverCandidate)
          preview(
            {
              type: 'image',
              mode: 'translate',
              parents: [steps[0], hoverCandidate],
              distance: H.parseExpr($('quantity').value.trim() || '1'),
            },
            tool,
            false
          );
        break;
      case 'newIsometry': {
        const creator = isoCreator;
        if (!creator || !creator.refs.length) break;
        const reference = creator.refs[0],
          first = objectById(reference);
        if (['reflect', 'translate', 'glide'].includes(creator.mode)) {
          const geo =
            first?.type === 'geodesic'
              ? resolve(reference).geo
              : H.geodesicFromPoints(first?.type === 'point' ? resolve(reference).point : null, z);
          ghost(H.sampleGeodesic(geo), 'isometry-axis');
        } else if (creator.mode === 'rotate') {
          const centre = resolve(reference).point,
            guide = creator.refs.length >= 2 ? resolve(creator.refs[1]).point : z;
          ghostPoint(centre, 'isometry-axis');
          ghost(H.sampleGeodesic(H.geodesicFromPoints(centre, guide)), 'isometry-axis');
        } else if (creator.mode === 'parabolic') {
          const xi = resolve(reference).point,
            cycle = H.horocycle(xi, z);
          ghost(H.sampleCircle(cycle.center, cycle.radius), 'isometry-axis');
        } else if (creator.mode === 'pair' && creator.refs.length >= 3) {
          const target = resolve(creator.refs[2]).point;
          ghost(H.sampleGeodesic(H.geodesicFromPoints(target, z)), 'isometry-pair');
        }
        break;
      }
      case 'measure': {
        const mode = measurePlan(),
          rs = steps.map((id) => resolve(id));
        if (mode === 'angle' && rs.length === 2 && rs.every((r) => r?.point))
          preview(
            { type: 'measure', mode: 'angle', parents: [...steps, '@cursor'], angleOrder: 'ccw' },
            'measure-guided'
          );
        else if (mode === 'angle' && steps.length && hoverCandidate)
          preview(
            {
              type: 'measure',
              mode: 'angle',
              parents: [...steps, hoverCandidate],
              angleOrder: 'ccw',
            },
            'measure-guided',
            false
          );
        else if (steps.length && hoverCandidate)
          preview(
            { type: 'measure', mode, parents: [...steps, hoverCandidate] },
            'measure-guided',
            false
          );
        break;
      }
    }
  } catch (e) {
    /* a coincident endpoint does not yet define a preview */
  }
}
function drawGeodesicDirectionArrow(geo, host, preview = false, from = null, to = null) {
  let samples = samplesFor({ kind: 'geodesic', geo })[0] || [];
  let best = null,
    outside = Infinity;
  const centre = { x: size().w / 2, y: size().h / 2 };
  for (let i = 1; i < samples.length; i++) {
    const a = toScreen(samples[i - 1]),
      b = toScreen(samples[i]);
    if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) continue;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy);
    if (length < 1e-6) continue;
    const p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance = Math.hypot(p.x - centre.x, p.y - centre.y);
    if (distance < outside) {
      outside = distance;
      best = { p, ux: dx / length, uy: dy / length };
    }
  }
  if (!best) return;
  const direction =
    from && to
      ? (() => {
          const a = toScreen(from),
            b = toScreen(to);
          const delta = { x: b.x - a.x, y: b.y - a.y };
          if (delta.x * best.ux + delta.y * best.uy < 0) {
            best.ux = -best.ux;
            best.uy = -best.uy;
          }
          return delta;
        })()
      : null;
  const { p, ux, uy } = best,
    sizePx = 7,
    tip = { x: p.x + ux * sizePx, y: p.y + uy * sizePx },
    left = { x: p.x - ux * sizePx - uy * sizePx * 0.55, y: p.y - uy * sizePx + ux * sizePx * 0.55 },
    right = {
      x: p.x - ux * sizePx + uy * sizePx * 0.55,
      y: p.y - uy * sizePx - ux * sizePx * 0.55,
    },
    d = `M${tip.x.toFixed(2)} ${tip.y.toFixed(2)}L${left.x.toFixed(2)} ${left.y.toFixed(2)}L${right.x.toFixed(2)} ${right.y.toFixed(2)}Z`;
  el(
    'path',
    {
      d,
      fill: preview ? 'var(--accent)' : 'var(--selection-secondary)',
      stroke: 'none',
      'pointer-events': 'none',
      'data-geodesic-arrow': preview ? 'preview' : 'axis',
    },
    host
  );
}
function drawOrientationGuides(host) {
  const orientationTool =
    ['translate', 'newIsometry', 'atDistance'].includes(tool) ||
    (tool === 'coordinateGrid' && $('gridMode')?.value === 'fermi');
  if (orientationTool)
    for (const o of state.objects)
      if (o.type === 'geodesic' && o.visible && layerOK(o)) {
        const r = resolve(o.id);
        if (r?.geo) drawGeodesicDirectionArrow(r.directedGeo || r.geo, host, false, r.from, r.to);
      }
  if (tool === 'geodesic' && steps.length === 1 && lastPointer) {
    const a = resolve(steps[0])?.point,
      b = fromScreen(lastPointer);
    if (a && b && H.abs2(H.sub(a, b)) > 1e-12)
      drawGeodesicDirectionArrow(H.geodesicFromPoints(a, b), host, true, a, b);
  }
}
const tilingPreviewPathCache = new WeakMap();
function tilingGhostPathD(tiling, kind) {
  const box = size(),
    key = [
      state.view.model,
      state.view.cx,
      state.view.cy,
      state.view.scale,
      box.w,
      box.h,
      JSON.stringify(state.view.motion || null),
    ].join(':'),
    cached = tilingPreviewPathCache.get(tiling);
  if (cached?.key === key) return cached.d;
  const d = (kind === 'triangleTiling' ? tiling.triangles : tiling.polygons)
    .map((tile) =>
      tilingPathD(
        tilingSides(kind === 'triangleTiling' ? tile.points : tile, state.view.model),
        true
      )
    )
    .filter(Boolean)
    .join('\n');
  tilingPreviewPathCache.set(tiling, { key, d });
  return d;
}

function drawShapePlacementGhost(host) {
  drawCustomGlueGuide($('overlayLayer') || host);
  drawOrientationGuides(host);
  if (!shapePlacementEnabled()) return;
  const preview = previewShapeAtCentre();
  if (!preview?.result || preview.result.kind === 'error') return;
  const group = el(
      'g',
      {
        'data-placement-ghost': usingRegularPolygonTool() ? 'regularPolygon' : tool,
        stroke: 'var(--accent)',
        'stroke-width': 1.15,
        'stroke-dasharray': '5 3',
        fill: 'none',
        opacity: 0.48,
        'pointer-events': 'none',
      },
      host
    ),
    r = preview.result.kind === 'triangleTiling' ? worldResult(preview.result) : preview.result,
    path = (points, klein = false) => {
      const d = pathD(points, false, klein);
      if (d) el('path', { d }, group);
    };
  if (r.kind === 'tessellation' || r.kind === 'triangleTiling') {
    // Every outline remains a subpath, including 1190 triangles at four (2,3,7) coronas.
    // One SVG element avoids hundreds of DOM nodes; the WeakMap also covers repeated previews.
    const d = tilingGhostPathD(r.kind === 'triangleTiling' ? r.tiling : r.tessellation, r.kind);
    if (d) el('path', { d }, group);
  } else if (r.kind === 'domain') for (const poly of r.polygons) path(poly);
  else if (r.kind === 'coordinateGrid') for (const item of r.items) path(gridItemSamples(item));
  else if (r.kind === 'polygon') drawRegularPolygonPath(group, r.points, 'placement');
  drawRegularPolygonPointerGhost(host);
}
function drawRegularPolygonPath(group, points, stage) {
  const outline = polygonGeodesicOutline(points, 'disk'),
    exact =
      state.view.model === 'disk' || state.view.model === 'halfplane'
        ? exactPolygonPathD(points)
        : null,
    d = exact || pathD(outline, true, state.view.model === 'klein');
  if (!d) return;
  el(
    'path',
    {
      d,
      fill: 'var(--accent)',
      'fill-opacity': 0.1,
      stroke: 'none',
      'data-regular-ghost-part': stage + '-fill',
    },
    group
  );
  el(
    'path',
    {
      d,
      fill: 'none',
      stroke: 'var(--accent)',
      'stroke-width': 1.15,
      'stroke-dasharray': '5 3',
      'data-regular-ghost-part': stage + '-outline',
    },
    group
  );
  for (const z of points) {
    const p = toScreen(z);
    if (Number.isFinite(p.x) && Number.isFinite(p.y))
      el(
        'circle',
        {
          cx: p.x,
          cy: p.y,
          r: 2.4,
          fill: 'var(--canvas)',
          stroke: 'var(--accent)',
          'stroke-width': 1,
          'data-regular-ghost-part': stage + '-vertex',
        },
        group
      );
  }
}
function drawRegularPolygonPointerGhost(host) {
  if (!usingRegularPolygonTool() || !regularPolygonSession || !lastPointer) return;
  try {
    const spec = regularPolygonSpec(),
      centre = resolve(regularPolygonSession.centreId)?.point;
    if (!centre) return;
    const guide = snapPreview?.point || fromScreen(lastPointer),
      points =
        spec.mode === 'angle'
          ? H.regularPolygonFromAngle(spec.n, spec.theta, centre, guide)
          : H.regularPolygonFromVertex(spec.n, centre, guide, H.abs(guide) >= 1 - 1e-7);
    const group = el(
      'g',
      { 'data-regular-ghost': 'pointer', 'pointer-events': 'none', opacity: 0.48 },
      host
    );
    drawRegularPolygonPath(group, points, 'pointer');
  } catch (e) {
    /* an incomplete or coincident pointer has no ghost */
  }
}
