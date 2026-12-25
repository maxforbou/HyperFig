const PLACE_CENTRE_BUTTONS = {
  polygon: ['polygon', 'regularPolygonPlaceCentre'],
  tessellation: ['tiling', 'tessPlaceCentre'],
  triangleTiling: ['tiling', 'triPlaceCentre'],
  fundamental: ['fundamental', 'domainPlaceCentre'],
  coordinateGrid: ['coordinateGrid', 'gridPlaceCentre'],
};
function shapePlacementEnabled(which = tool) {
  if (which === 'regularPolygon' || (which === 'polygon' && polygonMode === 'regular')) return true;
  if (['tiling', 'tessellation', 'triangleTiling'].includes(which)) return true;
  if (which === 'coordinateGrid') return $('gridMode')?.value === 'polar';
  if (which === 'fundamental') {
    const preset = $('domainPreset')?.value;
    return ['known', 'triangleSurface'].includes(preset);
  }
  return false;
}
function syncPlacementControls() {
  for (const [which, id] of Object.values(PLACE_CENTRE_BUTTONS)) {
    const b = $(id),
      tilingButton = id === 'tessPlaceCentre' || id === 'triPlaceCentre',
      wrongMode =
        id === 'tessPlaceCentre' ? tilingMode === 'triangleTiling' : tilingMode === 'tessellation';
    if (b)
      b.hidden = !shapePlacementEnabled(which) || (tool === 'tiling' && tilingButton && wrongMode);
  }
}
function shapeSpec(z, ev) {
  if (usingRegularPolygonTool()) return { special: 'regularPolygon' };
  if ((tool === 'tiling' && tilingMode === 'tessellation') || tool === 'tessellation') {
    const p = tilingInputExpr('tessP'),
      q = tilingInputExpr('tessQ'),
      layers = tilingInputExpr('tessLayers');
    const extent = $('tessExtent').value,
      radius = H.parseExpr($('tessRadius').value);
    return {
      type: 'tessellation',
      props: { parents: [], p, q, layers, extent, radius },
      message: () => tessellationMessage(p, q, layers),
    };
  }
  if ((tool === 'tiling' && tilingMode === 'triangleTiling') || tool === 'triangleTiling') {
    const [p, q, r] = [$('triP').value, $('triQ').value, $('triR').value].map((x) =>
        H.parseExpr(x)
      ),
      layers = H.parseExpr($('triLayers').value);
    return {
      type: 'triangleTiling',
      props: {
        parents: [],
        p,
        q,
        r,
        layers,
        extent: $('triExtent').value,
        radius: H.parseExpr($('triRadius').value),
        colouring: $('triColour').value,
        draw: $('triDraw').value,
        shadeABC: $('triSwap').checked,
      },
      message: (o) => {
        const t = resolve(o.id).tiling;
        return (
          t.triangles.length.toLocaleString() +
          ' triangles · ' +
          t.polygons.length.toLocaleString() +
          ' r-polygons.'
        );
      },
    };
  }
  if (tool === 'coordinateGrid') {
    const parent = ev
      ? ensurePoint(ev, z)
      : newObject('point', { x: numberExpr(z.x), y: numberExpr(z.y), ...helperPointProps() }).id;
    return { special: 'coordinateGrid', parent };
  }
  if (tool === 'fundamental') {
    const opts = domainOptionValues();
    return {
      type: 'fundamental',
      props: fundamentalPropsFromOptions(opts),
      message: (o) => resolve(o.id).validation?.text || 'Domain placed.',
    };
  }
  return null;
}
function tessellationMessage(p, q, layers) {
  const extent = $('tessExtent').value,
    radius = tilingModeInputNumber('tess'),
    t = cachedRegularTiling(
      tilingInputNumber('tessP'),
      tilingInputNumber('tessQ'),
      tilingInputNumber('tessLayers'),
      extent,
      radius
    );
  if (extent === 'radius')
    return (
      t.polygons.length.toLocaleString() +
      ' polygons before corona ' +
      t.stoppingCorona +
      '; hyperbolic radius ' +
      fmt(radius) +
      '.'
    );
  return (
    t.polygons.length.toLocaleString() +
    ' polygons in ' +
    tilingInputNumber('tessLayers') +
    ' vertex coronas.'
  );
}
function makeShapeAtCentre(z = H.C(), ev = null) {
  if (!shapePlacementEnabled()) return null;
  try {
    const before = snapshot(),
      spec = shapeSpec(z, ev);
    if (!spec) return null;
    if (spec.special === 'coordinateGrid') return addCoordinateGrid('polar', [spec.parent], before);
    if (spec.special === 'regularPolygon') return placeRegularPolygonAtCentre(z);
    let made;
    if (['tessellation', 'triangleTiling'].includes(spec.type)) {
      // Preserve the tiling's established id and object/paper ordering.
      made = newObject(spec.type, spec.props);
      const centre = ev
        ? ensurePoint(ev, z, false)
        : newObject('point', {
            x: numberExpr(z.x),
            y: numberExpr(z.y),
            ...helperPointProps(),
          }).id;
      const guidePoint = H.mobiusPlus(resolve(centre).point, H.C(Math.tanh(0.25), 0));
      const guide = newObject('point', {
        x: numberExpr(guidePoint.x),
        y: numberExpr(guidePoint.y),
        ...helperPointProps(),
      }).id;
      made.parents = [centre, guide];
      const result = resolve(made.id);
      if (result?.kind === 'error') {
        state.objects = state.objects.filter((o) => ![made.id, centre, guide].includes(o.id));
        renderCache.clear();
        message(result.error, true);
        return null;
      }
      selected = new Set([made.id]);
      commit(before);
    } else made = addObject(spec.type, spec.props, before);
    if (made) {
      steps = [];
      message(typeof spec.message === 'function' ? spec.message(made) : 'Placed at centre.');
      finishOneShotBuilder(made);
    }
    return made;
  } catch (e) {
    message(e.message, true);
    return null;
  }
}
function previewShapeAtCentre() {
  if (!shapePlacementEnabled()) return null;
  if (usingRegularPolygonTool())
    try {
      const spec = regularPolygonSpec(),
        points =
          spec.mode === 'angle'
            ? H.regularPolygonFromAngle(spec.n, spec.theta, H.C(), H.C(0.5, 0))
            : H.regularPolygonFromVertex(spec.n, H.C(), H.C(Math.tanh(1 / 2), 0));
      return { object: { type: 'polygon' }, result: { kind: 'polygon', points, centre: H.C() } };
    } catch (e) {
      return null;
    }
  const savedState = state,
    previousCache = renderCache;
  try {
    state = { ...savedState, objects: [...savedState.objects] };
    let o;
    if (tool === 'coordinateGrid') {
      const parentId = '__placement_centre__';
      state.objects.push({
        id: parentId,
        type: 'point',
        label: '',
        visible: false,
        layer: state.activeLayer,
        style: 'main',
        parents: [],
        x: H.Num(0),
        y: H.Num(0),
      });
      o = {
        id: '__placement_grid__',
        type: 'coordinateGrid',
        label: 'Polar grid',
        mode: 'polar',
        parents: [parentId],
        ...gridOptions('polar'),
        style: 'construction',
      };
    } else {
      const spec = shapeSpec(H.C(), null);
      if (!spec?.type) return null;
      o = {
        id: '__placement_shape__',
        type: spec.type,
        label: '',
        visible: true,
        layer: state.activeLayer,
        style: 'main',
        parents: [],
        ...spec.props,
      };
    }
    state.objects.push(o);
    return { object: o, result: resolve(o.id) };
  } catch (e) {
    return null;
  } finally {
    state = savedState;
    renderCache = previousCache;
  }
}
