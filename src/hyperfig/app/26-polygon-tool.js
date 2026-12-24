const POLYGON_MODE_KEY = 'hyperfig.polygonMode';
let polygonMode = 'vertices';
try {
  const stored = localStorage.getItem(POLYGON_MODE_KEY),
    legacy = ['hyperfig.tool', 'hyperfig.currentTool'].some(
      (key) => localStorage.getItem(key) === 'regularPolygon'
    );
  if (stored === 'regular' || stored === 'vertices') polygonMode = stored;
  if (
    legacy ||
    new URLSearchParams(location.search).get('tool') === 'regularPolygon' ||
    location.hash === '#tool=regularPolygon'
  )
    polygonMode = 'regular';
} catch (e) {}
function usingRegularPolygonTool() {
  return tool === 'regularPolygon' || (tool === 'polygon' && polygonMode === 'regular');
}
function syncPolygonModeControls() {
  const regular = usingRegularPolygonTool();
  for (const [mode, id] of [
    ['vertices', 'polygonVerticesMode'],
    ['regular', 'polygonRegularMode'],
  ]) {
    const b = $(id);
    if (!b) continue;
    const on = polygonMode === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
  const options = $('regularPolygonToolOptions');
  if (options) options.hidden = !regular;
  syncPlacementControls();
}
function setPolygonMode(mode) {
  if (!['vertices', 'regular'].includes(mode)) return;
  const changed = polygonMode !== mode;
  if (changed && tool === 'polygon') {
    cancelPolygon();
    cancelRegularPolygon(false);
  }
  polygonMode = mode;
  try {
    localStorage.setItem(POLYGON_MODE_KEY, mode);
  } catch (e) {}
  syncPolygonModeControls();
  if (tool === 'polygon') toolInstruction(nextToolInstruction());
  schedule();
}
let regularPolygonSession = null;
function regularPolygonSpec() {
  const n = Number($('regularPolygonSides').value),
    mode = $('regularPolygonMode').value === 'angle' ? 'angle' : 'vertex';
  if (!Number.isInteger(n) || n < 3) throw Error('Sides must be an integer at least 3.');
  if (mode === 'vertex') return { n, mode };
  let theta;
  try {
    theta = val(parseAngleExpr($('regularPolygonAngle').value));
  } catch (e) {
    throw Error('Enter a valid interior angle.');
  }
  H.regularPolygonCircumradius(n, theta);
  return { n, mode, theta };
}
function regularPolygonOptionsChanged() {
  const angle = $('regularPolygonMode').value === 'angle';
  $('regularPolygonAngleFields').hidden = !angle;
  if (!usingRegularPolygonTool()) return;
  try {
    regularPolygonSpec();
    toolInstruction(nextToolInstruction());
  } catch (e) {
    toolInstruction(e.message, true);
  }
  schedule();
}
function regularPolygonDirection(ev, z) {
  const disabled = ev && (ev.altKey || ev.shiftKey),
    id = disabled ? null : targetId(ev) || pickAtScreenPoint(pointerPos(ev)),
    o = objectById(id),
    r = o && resolve(id),
    picked = disabled ? null : objectById(pickAtScreenPoint(pointerPos(ev)));
  if (picked?.type === 'point') return resolve(picked.id)?.point;
  if (r?.point && o.type === 'point') return r.point;
  return snapPoint(z, null, disabled).z;
}
function regularPolygonPointsAtCentre(spec, z) {
  return spec.mode === 'angle'
    ? H.regularPolygonFromAngle(spec.n, spec.theta, z, H.mobiusPlus(z, H.C(0.5, 0)))
    : H.regularPolygonFromVertex(spec.n, z, H.mobiusPlus(z, H.C(Math.tanh(1 / 2), 0)));
}
function regularPolygonObject(points, firstId = null) {
  const parents = points.map((z, i) =>
      i === 0 && firstId
        ? firstId
        : newObject('point', {
            x: numberExpr(z.x),
            y: numberExpr(z.y),
            ideal: Math.abs(H.abs(z) - 1) < 1e-7,
            parents: [],
            ...helperPointProps(),
          }).id
    ),
    polygon = newObject('polygon', { parents, regular: true, n: points.length }),
    resolved = resolve(polygon.id);
  if (
    !resolved ||
    resolved.kind !== 'polygon' ||
    resolved.points.some((z) => !z || ![z.x, z.y].every(Number.isFinite))
  )
    throw Error('The regular polygon could not be created.');
  return polygon;
}
function placeRegularPolygonAtCentre(z = H.C()) {
  const spec = regularPolygonSpec(),
    before = snapshot();
  try {
    newObject('point', {
      x: numberExpr(z.x),
      y: numberExpr(z.y),
      parents: [],
      ...helperPointProps(),
    });
    const polygon = regularPolygonObject(regularPolygonPointsAtCentre(spec, z));
    selected = new Set([polygon.id]);
    steps = [];
    regularPolygonSession = null;
    commit(before);
    message('Regular polygon placed at centre.');
    return polygon;
  } catch (e) {
    restore(before);
    throw e;
  }
}
function regularPolygonClick(ev, z) {
  let spec;
  try {
    spec = regularPolygonSpec();
  } catch (e) {
    message(e.message, true);
    schedule();
    return;
  }
  if (!steps.length) {
    const before = snapshot();
    try {
      const centreId = ensurePoint(ev, z, false),
        centre = resolve(centreId)?.point;
      if (!centre || H.abs(centre) >= 1 - 1e-9) throw Error('Choose a finite centre.');
      regularPolygonSession = { before, centreId };
      steps = [centreId];
      toolInstruction(nextToolInstruction());
    } catch (e) {
      regularPolygonSession = null;
      restore(before);
      steps = [];
      message(e.message, true);
    }
    schedule();
    return;
  }
  const session = regularPolygonSession;
  if (!session || steps[0] !== session.centreId) {
    steps = [];
    regularPolygonSession = null;
    message('Click the centre again.', true);
    schedule();
    return;
  }
  try {
    const centre = resolve(session.centreId)?.point;
    if (!centre) throw Error('Choose a finite centre.');
    let points,
      firstId = null;
    if (spec.mode === 'vertex') {
      firstId = ensurePoint(ev, z, false);
      const first = resolve(firstId)?.point;
      points = H.regularPolygonFromVertex(spec.n, centre, first, objectById(firstId)?.ideal);
    } else
      points = H.regularPolygonFromAngle(
        spec.n,
        spec.theta,
        centre,
        regularPolygonDirection(ev, z)
      );
    const polygon = regularPolygonObject(points, firstId);
    selected = new Set([polygon.id]);
    steps = [];
    regularPolygonSession = null;
    commit(session.before);
    message('Regular polygon created.');
  } catch (e) {
    restore(session.before);
    regularPolygonSession = null;
    steps = [];
    selected.clear();
    message(e.message, true);
  }
  snapPreview = null;
  snapAttachments = [];
  hoverCandidate = null;
  schedule();
}
function cancelRegularPolygon(notify = true) {
  const session = regularPolygonSession;
  regularPolygonSession = null;
  if (session) restore(session.before);
  else {
    steps = [];
    renderCache.clear();
  }
  selected.clear();
  if (notify) message('Regular polygon cancelled.');
  schedule();
}
const TILING_MODE_KEY = 'hyperfig.tilingMode';
let tilingMode = 'tessellation',
  legacyTilingTool = false;
try {
  const stored = localStorage.getItem(TILING_MODE_KEY),
    legacy = ['hyperfig.tool', 'hyperfig.currentTool']
      .map((key) => localStorage.getItem(key))
      .find((value) => ['tessellation', 'triangleTiling'].includes(value)),
    requested = new URLSearchParams(location.search).get('tool');
  if (['tessellation', 'triangleTiling'].includes(stored)) tilingMode = stored;
  if (['tessellation', 'triangleTiling'].includes(legacy)) tilingMode = legacy;
  if (['tessellation', 'triangleTiling'].includes(requested)) tilingMode = requested;
  if (location.hash === '#tool=tessellation') tilingMode = 'tessellation';
  if (location.hash === '#tool=triangleTiling') tilingMode = 'triangleTiling';
  legacyTilingTool = [legacy, requested, location.hash.replace('#tool=', '')].some((value) =>
    ['tessellation', 'triangleTiling'].includes(value)
  );
} catch (e) {}
function setTilingMode(mode) {
  if (!['tessellation', 'triangleTiling'].includes(mode)) return;
  tilingMode = mode;
  try {
    localStorage.setItem(TILING_MODE_KEY, mode);
  } catch (e) {}
  syncTilingModeControls();
  if (tool === 'tiling') toolInstruction(nextToolInstruction());
  schedule();
}
function syncTilingModeControls() {
  for (const [mode, buttonId, groupId] of [
    ['tessellation', 'tilingTessellationMode', 'tessellationToolOptions'],
    ['triangleTiling', 'tilingTrianglesMode', 'triangleTilingOptions'],
  ]) {
    const on = tilingMode === mode,
      b = $(buttonId),
      group = $(groupId);
    if (b) {
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (group) group.hidden = !on;
  }
  syncPlacementControls();
}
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
      message: () => tesselationMessage(p, q, layers),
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
      props: {
        parents: [],
        preset: opts.preset,
        kind: opts.kind,
        layers: opts.layers,
        sideLabels: opts.labels,
        sideNumbers: domainSourceSideNumbers(opts),
        genus: opts.genus,
        regularPreset: opts.regularPreset,
        triangleFamily: opts.triangleFamily || null,
        triangleId: opts.triangleId,
        triangleCentre: opts.triangleCentre,
        arrowClass: opts.arrowClass,
        orientation: opts.orientation,
        p: opts.p,
        q: opts.q,
        r: opts.r,
        generators: opts.saved,
        style: 'construction',
      },
      message: (o) => resolve(o.id).validation?.text || 'Domain placed.',
    };
  }
  return null;
}
function tesselationMessage(p, q, layers) {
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
    r = preview.result,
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
