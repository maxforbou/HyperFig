function labelItemsFor(o, r, model) {
  if (!o.label || o.type === 'measure' || o.type === 'gtri' || o.type === 'isometry') return [];
  const lp = labelPoint(r);
  if (!lp) return [];
  const off =
      measurementExportPlacementScale !== null && ordinaryExportLabelOffsets.has(o)
        ? ordinaryExportLabelOffsets.get(o)
        : objectLabelOffset(o),
    styleName = o.style && o.style !== 'main' ? o.style : 'label',
    shifted = H.add(
      lp,
      H.C(
        (Math.cos(off.angle) * off.dist) / state.view.scale,
        (-Math.sin(off.angle) * off.dist) / state.view.scale
      )
    ),
    anchor = Math.cos(off.angle) > 0.35 ? 'west' : Math.cos(off.angle) < -0.35 ? 'east' : null,
    box = ordinaryLabelChartBox(o, shifted, true, anchor),
    labelBounds =
      measurementExportPlacementScale !== null
        ? [
            { x: box.x0, y: box.y0 },
            { x: box.x1, y: box.y0 },
            { x: box.x1, y: box.y1 },
            { x: box.x0, y: box.y1 },
          ]
        : undefined;
  return [
    {
      id: o.id + '-label',
      comment: `${o.label} (${o.id})`,
      kind: 'label',
      point:
        model === 'disk'
          ? lp
          : model === 'klein'
            ? H.klein(lp)
            : model === 'band'
              ? H.band(lp)
              : H.uhp(lp),
      text: texLabelTikz(o.label),
      labelBounds,
      chartPoints: measurementExportPlacementScale !== null ? true : undefined,
      styleName,
      override: o.override ? { ...o.override } : undefined,
      style: styleName,
      ...tikzLabelPlacement(off, model),
    },
  ];
}
function polygonExportFill(o) {
  const paint = objectPaint(o, 'light');
  return {
    filled: paint.fill !== 'none',
    fillColor: paint.fill !== 'none' ? paint.fill : undefined,
    fillOpacity: paint['fill-opacity'] ?? 0.09,
  };
}
function triangleTilingResult(o) {
  const domain = o.clipId && objectById(o.clipId),
    p = objectNumber(o.p),
    q = objectNumber(o.q),
    r = objectNumber(o.r),
    tiling = o.triangleActionId
      ? HyperTriangle.kernelTiling(o.triangleActionId, objectNumber(o.layers))
      : cachedTriangleTiling(
          p,
          q,
          r,
          objectNumber(o.layers),
          tilingExtentOf(o),
          objectNumber(tilingRadiusExpression(o))
        );
  if (!o.triangleActionId) {
    const map = tilingPlacementTransform(o);
    return map ? transformResult({ kind: 'triangleTiling', tiling }, map).tiling : tiling;
  }
  const action = HyperTriangle.recordOf(o.triangleActionId),
    shift = HyperTriangle.triangleGeometryGlobal(action, domain?.triangleCentre || 'r'),
    map = (z) => ISO.apply(shift, z);
  return {
    ...tiling,
    triangles: tiling.triangles.map((t) => ({ ...t, points: t.points.map(map) })),
    polygons: tiling.polygons.map((t) => ({
      ...t,
      points: t.points.map(map),
      center: t.center && map(t.center),
    })),
    triangleLayers: tiling.triangleLayers?.map((layer) =>
      layer.map((t) => ({ ...t, points: t.points.map(map) }))
    ),
    polygonLayers: tiling.polygonLayers?.map((layer) =>
      layer.map((t) => ({ ...t, points: t.points.map(map), center: t.center && map(t.center) }))
    ),
  };
}
function createTriangleActionTiling(surfaceId, aliasId) {
  const surface = objectById(surfaceId);
  if (!surface || surface.type !== 'fundamental') return null;
  const base = resolve(surface.id),
    actions = triangleActionsFor(surface),
    action = actions.find((a) => a.label === aliasId) || actions[0];
  if (!action) return null;
  const before = snapshot(),
    reuse = action.label === (surface.triangleActionId || base.action?.label),
    domain = reuse
      ? surface
      : newObject('fundamental', {
          parents: [],
          preset: 'triangleSurface',
          kind: 'surface',
          layers: 1,
          sideLabels: 'none',
          style: 'construction',
          triangleId: surface.triangleId || base.action?.parentLabel || base.action?.label,
          triangleActionId: action.label,
          triangleCentre: surface.triangleCentre || 'r',
          triangleFamily: surface.triangleFamily || null,
        }),
    [p, q, r] = action.signature,
    tiling = newObject('triangleTiling', {
      parents: [],
      p,
      q,
      r,
      layers: 1,
      clipId: domain.id,
      draw: 'triangles',
      colouring: 'checkerboard',
      style: 'construction',
      triangleActionId: action.label,
    });
  selected = new Set([tiling.id]);
  commit(before);
  message(
    `${action.label}: (${p},${q},${r}) nonempty kernel coronas based at its Dirichlet domain.`
  );
  return tiling;
}
function triangleTilingExportItems(o, r, model) {
  const out = [],
    draw = r.draw || 'triangles',
    colouring = r.colouring || 'checkerboard',
    clipPoints = clipDomainFor(o);
  const add = (tile, index, kind, role, style) => {
    const sides = tilingSides(tile.points || tile, model),
      spec =
        role === 'first'
          ? tilingFirstFill(o, 'light', style)
          : role === 'second'
            ? tilingSecondFill(o, 'light')
            : null;
    out.push({
      id: o.id + '-' + kind + '-' + index,
      comment: `${kind} tile ${index + 1} of (${o.p},${o.q},${o.r}) tiling (${o.id})`,
      kind: 'tilePolygon',
      sides,
      clipPoints,
      points: sides.flatMap((s) => s.points || [s.a, s.b]),
      styleName: style,
      override: o.override ? { ...o.override } : undefined,
      filled: !!spec,
      fillColor: spec?.color,
      fillOpacity: spec?.opacity ?? 0.16,
      fillExact: true,
      tilingFill: role,
    });
  };
  const outline = (tiles, kind, style) => {
    for (const [i, s] of tilingUniqueSides(tiles, model).entries())
      out.push({
        ...s,
        id: o.id + '-' + kind + '-edge-' + i,
        comment: o.id + ' ' + kind + ' unique edge ' + (i + 1),
        styleName: style,
        clipPoints,
        override: o.override ? { ...o.override } : undefined,
        points: s.points || [s.a, s.b],
      });
  };
  const role = (first) =>
    colouring !== 'checkerboard'
      ? 'none'
      : r.shadeABC
        ? first
          ? 'second'
          : 'first'
        : first
          ? 'first'
          : 'second';
  if (draw !== 'polygons') {
    const style = draw === 'both' ? 'construction' : o.style;
    let i = 0;
    for (const tile of r.tiling.triangles) add(tile, i++, 'triangle', role(tile.shaded), style);
    outline(r.tiling.triangles, 'triangle', style);
  }
  if (draw !== 'triangles') {
    const colours =
      colouring === 'checkerboard'
        ? H.bipartiteTileColours(r.tiling.polygons.map((x) => x.points))
        : null;
    let i = 0;
    for (const tile of r.tiling.polygons)
      add(tile, i++, 'polygon', colours ? role(colours[i]) : 'none', o.style);
    outline(r.tiling.polygons, 'polygon', o.style);
  }
  return out;
}
function circularExportItem(base, branch, model) {
  const points = branch
      .filter((z) => z && Number.isFinite(z.x) && Number.isFinite(z.y))
      .map(chartPoint)
      .filter(
        (q) =>
          Number.isFinite(q.x) &&
          Number.isFinite(q.y) &&
          H.abs(q) < 99 &&
          (model !== 'halfplane' || q.y >= -1e-9)
      ),
    side = H.circularArcFromPoints(points);
  if (side && Number.isFinite(side.radius || 1) && Math.abs(side.radius || 0) < 50)
    return { ...base, ...side, points };
  return { ...base, kind: 'path', points };
}
function coordinateGridExportItems(o, r, model) {
  const out = [];
  for (const item of r.items) {
    const styleName = item.base && r.showAxis ? 'main' : o.style || 'construction',
      base = {
        id: o.id + '-' + item.kind + '-' + out.length,
        comment: o.label + ' / ' + o.id + ' / ' + item.kind,
        styleName,
        clipPoints: clipDomainFor(o),
        groups: groupAncestry(o.id),
        override: o.override ? { ...o.override } : undefined,
      };
    if (item.kind === 'geodesic' && (model === 'disk' || model === 'klein')) {
      out.push({ ...base, kind: 'geodesic', geo: item.geo });
      continue;
    }
    if (model === 'disk') {
      if (item.kind === 'circle') {
        out.push({
          ...base,
          kind: 'circle',
          center: item.center,
          radiusTex: item.radius.toFixed(8),
          radiusPGF: item.radius.toFixed(8),
        });
        continue;
      }
      if (item.kind === 'hypercycle') {
        out.push({ ...base, kind: 'hypercycle', circles: [item.circle] });
        continue;
      }
      const h = item.horocycle,
        point = H.sub(h.center, H.scale(H.unit(h.xi), h.radius));
      out.push({ ...base, kind: 'horocycle', xi: h.xi, point });
      continue;
    }
    const M = model === 'klein' ? H.klein : model === 'band' ? H.band : H.uhp;
    if (model === 'halfplane') out.push(circularExportItem(base, gridItemSamples(item), model));
    else out.push({ ...base, kind: 'path', points: gridItemSamples(item).map(M) });
  }
  return out;
}
