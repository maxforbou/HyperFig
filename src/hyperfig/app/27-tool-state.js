function nextToolInstruction() {
  if (figureEditingGroup)
    return `Editing ${groupName(figureEditingGroup)} points: drag a handle or the head, Delete removes a joint, Escape finishes. Handles never appear in exports.`;
  if (figurePlacement)
    return `Click to place the ${figureName(figurePlacement.kind).toLowerCase()}, or press Escape to cancel.`;
  if (atDistanceChoice)
    return `Choose the point towards ${atDistanceChoice.qName} or away from ${atDistanceChoice.qName}; arrows switch, Enter applies, Escape cancels.`;
  if (tool === 'tiling') return HINTS[tilingMode];
  const n = steps.length;
  switch (tool) {
    case 'point':
      return n
        ? 'Click to place another point, or select a point to edit its coordinates.'
        : 'Click the first point; click the boundary for an ideal point.';
    case 'geodesic':
    case 'segment':
    case 'bisector':
      if (tool === 'geodesic' && n === 1) {
        const p = objectById(steps[0]);
        return `Direction is from ${p?.label || 'P'} to Q: choose the second point.`;
      }
      return n === 1
        ? 'Now click the second point.'
        : n
          ? 'Curve created. Click the first point of the next one.'
          : 'Click the first point.';
    case 'ray':
      return n === 1
        ? $('quantity').value.trim()
          ? 'Now choose the geodesic or ray for the counterclockwise base angle.'
          : 'Now click the second point to give the ray direction.'
        : n
          ? 'Ray created. Click its start point for another.'
          : 'Click the start point, or enter an exact angle first.';
    case 'angleBisector':
      return (
        [
          'Click a point on one ray.',
          'Now click the vertex.',
          'Now click a point on the other ray.',
        ][n] || 'Angle bisector created. Click a point on a new first ray.'
      );
    case 'midpoint':
      return n === 1
        ? 'Now click the second point.'
        : n
          ? 'Midpoint created. Click the first point or segment for another.'
          : 'Click the first point, or choose one segment.';
    case 'perpendicular':
      return n
        ? 'Now click the geodesic through which to drop the perpendicular.'
        : 'Click the point for the perpendicular.';
    case 'atDistance':
      return n
        ? 'Now click the axis geodesic; enter the exact distance above first if needed.'
        : 'Click the origin point.';
    case 'circle':
      return $('circleMode').value === 'three'
        ? [
            'Click the first point on the circle.',
            'Now click the second point on the circle.',
            'Now click the third point on the circle.',
          ][n] || 'Circle created. Click the first point of another.'
        : n
          ? 'Now click the radius point, or enter an exact radius.'
          : 'Click the centre point.';
    case 'arc':
      return (
        [
          'Choose a curve.',
          'Now click the first point on or near the curve.',
          'Now click the second point on or near the curve.',
        ][n] || 'Arc created. Choose another curve.'
      );
    case 'regularPolygon':
      return steps.length
        ? $('regularPolygonMode').value === 'angle'
          ? 'Now click a direction point.'
          : 'Now click the first vertex.'
        : $('regularPolygonMode').value === 'angle'
          ? 'Click a finite centre, or use Place at centre.'
          : 'Click the centre, or use Place at centre.';
    case 'polygon':
      return usingRegularPolygonTool()
        ? steps.length
          ? $('regularPolygonMode').value === 'angle'
            ? 'Now click a direction point.'
            : 'Now click the first vertex.'
          : $('regularPolygonMode').value === 'angle'
            ? 'Click a finite centre, or use Place at centre.'
            : 'Click the centre, or use Place at centre.'
        : [
            'Click the first vertex.',
            'Now click the second vertex; Backspace removes last.',
            'Now click the third vertex; Backspace removes last.',
          ][n] ||
            'Click the next vertex; right-click closes, Backspace removes last, or use first vertex, double-click or Enter.';
    case 'hypercycle':
      return n
        ? 'Now click a point to set the hypercycle distance.'
        : 'Choose a base geodesic; an exact distance above finishes it immediately.';
    case 'horocycle':
      return n
        ? 'Click a point for the base horocycle, or enter a Busemann level above.'
        : 'Click an ideal point on the boundary.';
    case 'commonPerp':
      return n ? 'Now click the second geodesic.' : 'Click the first geodesic.';
    case 'reflect':
      return n ? 'Now click the mirror geodesic.' : 'Click the object to reflect.';
    case 'rotate':
      return n
        ? 'Now click the rotation centre; enter an exact angle above if needed.'
        : 'Click the object to rotate.';
    case 'translate':
      return n
        ? (() => {
            const axis = state.objects.find((o) => o.type === 'geodesic' && o.parents.length >= 2),
              p = axis && objectById(axis.parents[0]),
              q = axis && objectById(axis.parents[1]);
            return `Positive translation is from ${p?.label || 'P'} to ${q?.label || 'Q'}. Choose the axis geodesic; enter a signed distance above if needed.`;
          })()
        : 'Click the object to translate.';
    case 'measure':
      return measureHintInstruction();
    case 'coordinateGrid':
      return $('gridMode').value === 'fermi'
        ? n
          ? 'Choose a base point on the axis, or click it again for the foot from the disk centre.'
          : 'Choose an axis geodesic first.'
        : $('gridMode').value === 'horocyclic'
          ? n
            ? 'Click a point for the base horocycle, or click the ideal point again for the horocycle through the centre.'
            : 'Click an ideal point on the boundary.'
          : 'Click the polar-grid centre, or use Place at centre.';
    case 'fundamental':
      return $('domainStatus')?.textContent || HINTS.fundamental;
    default:
      return HINTS[tool] || tool;
  }
}
function completedToolInstruction() {
  const name =
    {
      regularPolygon: 'Regular polygon',
      polygon: usingRegularPolygonTool() ? 'Regular polygon' : 'Polygon',
      point: 'Point',
      geodesic: 'Geodesic',
      segment: 'Segment',
      ray: 'Ray',
      bisector: 'Perpendicular bisector',
      angleBisector: 'Angle bisector',
      perpendicular: 'Perpendicular',
      midpoint: 'Midpoint',
      atDistance: 'Point at distance',
      circle: 'Circle',
      arc: 'Arc',
      hypercycle: 'Hypercycle',
      horocycle: 'Horocycle',
      reflect: 'Reflection',
      rotate: 'Rotation',
      translate: 'Translation',
      label: 'Label',
      delete: 'Deletion',
    }[tool] || 'Object';
  return (
    name +
    ' completed. ' +
    (tool === 'point'
      ? 'Click to place another point, or select a point to edit its coordinates.'
      : 'Choose the first input for another, or change tools.')
  );
}
function measureHintInstruction() {
  const n = steps.length,
    mode = measurePlan();
  if (mode === 'length') return 'Click a segment or curve to measure its length.';
  if (mode === 'area') return 'Click a polygon to measure area and perimeter.';
  if (mode === 'pointGeo')
    return n ? 'Now click the geodesic or curve.' : 'Click the point first, then its geodesic.';
  if (mode === 'geoGeo')
    return n ? 'Now click the second geodesic or curve.' : 'Click the first geodesic or curve.';
  if (mode === 'angle') {
    // constructionClick refreshes this hint before reading the event; do not reflow the canvas under a repeated pick.
    if (measureAnglePolygonId)
      return 'Interior angle measured. Click another vertex, or click elsewhere to start a new angle.';
    if (objectById(steps[0])?.type === 'polygon')
      return 'Now click the polygon vertex whose interior angle you want.';
    if (n === 2 && steps.every((id) => resolve(id)?.kind === 'point'))
      return 'Click a third point for the angle at the second.';
    if (n === 1)
      return 'Now choose a second point or one of two curves through the vertex, counterclockwise from the first choice.';
    if (n === 2)
      return 'Now choose the second curve through the vertex, counterclockwise from the first choice.';
    return 'Click a point on one ray, the vertex, then the other ray counterclockwise from the first choice; or click a polygon.';
  }
  if (!n) return 'Click the first point, segment, curve or polygon to measure.';
  if (steps.every((id) => resolve(id)?.kind === 'point'))
    return n === 1
      ? 'Now click the second point for the distance.'
      : 'Click a third point for the angle at the second, or press Enter for the distance';
  return 'Click another geodesic for its angle or distance, or click the same segment again for its length.';
}
function setTool(t) {
  if (t !== tool && atDistanceChoice) {
    clearAtDistanceChoice();
    steps = [];
  }
  if (t !== tool && $('quantity')) {
    $('quantity').value = '';
    $('quantity').dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (
    figureEditingGroup &&
    t !== tool &&
    !['reflect', 'rotate', 'translate', 'applyIsometry'].includes(t)
  )
    finishFigurePointEdit();
  if (figurePlacement) cancelFigurePlacement(true);
  if (pastePlacement) cancelPastePlacement();
  setMovePlane(false);
  finishNudgeBurst();
  if (
    (tool === 'regularPolygon' && t !== 'regularPolygon') ||
    (tool === 'polygon' && t !== 'polygon' && t !== 'regularPolygon')
  )
    usingRegularPolygonTool() ? cancelRegularPolygon(false) : cancelPolygon();
  if (t === 'regularPolygon') {
    setPolygonMode('regular');
    t = 'polygon';
  }
  if (t === 'tessellation' || t === 'triangleTiling') {
    setTilingMode(t);
    t = 'tiling';
  }
  if (t === 'fundamental') {
    const current = editTargets().find((o) => o.type === 'fundamental'),
      opts = domainOptionValues();
    syncDomainOptions(current || { ...opts, sideLabels: opts.labels, generators: opts.saved });
  }
  if (tool === 'generalizedTriangle' && t !== 'generalizedTriangle') cancelGtriPlacement();
  if (tool === 'newIsometry' && t !== 'newIsometry') isoCreator = null;
  hoverCandidate = null;
  snapPreview = null;
  snapAttachments = [];
  snapMessageBackup = null;
  isoTransformPreviewId = null;
  tool = t;
  resetMeasurementPicks();
  polygonUndoContext = null;
  polygonCreatedPoints = [];
  syncPolygonModeControls();
  syncTilingModeControls();
  updateToolOptions();
  updateTilingOptions();
  document.querySelectorAll('.tool').forEach((b) => {
    const on = b.dataset.tool === t;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  if (t === 'newIsometry' && !isoCreator) {
    beginIsometryCreator('reflect');
    return;
  }
  if (t === 'applyIsometry') renderIsometryApplyChoices();
  toolInstruction(nextToolInstruction());
  updateSnapButton();
  syncPlacementControls();
  schedule();
}
// The thin context strip across the canvas shows only what the active tool takes; an empty strip is hidden
// (the Select tool has no tool options). The controls keep their ids and handlers, wherever they sit.
function updateToolOptions() {
  const wrap = $('canvasWrap');
  if (wrap) wrap.dataset.tool = tool;
  const strip = $('toolStrip');
  if (!strip) return;
  let any = false;
  for (const g of strip.querySelectorAll('[data-options-for]')) {
    const on =
      g.id === 'figureToolOptions'
        ? !!figurePlacement
        : g.dataset.optionsFor.split(/\s+/).includes(tool);
    g.hidden = !on;
    g.inert = !on;
    g.style.display = on ? '' : 'none';
    g.style.position = on ? '' : 'absolute';
    any = any || on;
  }
  // an empty strip is a blank row, so the canvas does not resize when a tool gains options
  strip.classList.toggle('empty', !any);
  strip.setAttribute('aria-hidden', String(!any));
  strip.dataset.tool = tool;
  strip.setAttribute('aria-hidden', 'false');
  syncGridOptionLabels();
  syncGtriDiagramPanel();
}
function tilingCount(id, text, error = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  if (error) el.dataset.error = 'true';
  else delete el.dataset.error;
}
function tilingInputNumber(id) {
  const value = val(H.parseExpr($(id).value));
  if (!Number.isInteger(value)) throw Error(id + ' must evaluate to an integer');
  return value;
}
function tilingInputExpr(id) {
  tilingInputNumber(id);
  return H.parseExpr($(id).value);
}
const tilingPreviewGeometryCache = new Map();
function cachedTilingGeometry(kind, args, make) {
  const key = kind + ':' + args.join(',');
  if (tilingPreviewGeometryCache.has(key)) {
    const value = tilingPreviewGeometryCache.get(key);
    tilingPreviewGeometryCache.delete(key);
    tilingPreviewGeometryCache.set(key, value);
    return value;
  }
  const value = make();
  tilingPreviewGeometryCache.set(key, value);
  if (tilingPreviewGeometryCache.size > 12)
    tilingPreviewGeometryCache.delete(tilingPreviewGeometryCache.keys().next().value);
  return value;
}
const DEFAULT_TILING_RADIUS = 3.75;
function tilingExtentOf(o) {
  return o?.extent === 'radius' ? 'radius' : 'coronas';
}
function tilingRadiusExpression(o) {
  return o?.radius ?? H.Num(DEFAULT_TILING_RADIUS);
}
function tilingRadiusInputNumber(id) {
  const radius = val(H.parseExpr($(id).value));
  if (!Number.isFinite(radius) || radius < 0)
    throw Error('Radius must be a finite nonnegative hyperbolic distance.');
  return radius;
}
function tilingModeInputNumber(prefix) {
  return tilingRadiusInputNumber(prefix + 'Radius');
}
function cachedRegularTiling(p, q, layers, extent = 'coronas', radius = DEFAULT_TILING_RADIUS) {
  return cachedTilingGeometry(
    'regular',
    [p, q, extent, extent === 'radius' ? radius : layers],
    () =>
      H.regularTiling(
        p,
        q,
        extent === 'radius' ? radius : layers,
        extent === 'radius' ? radius : null
      )
  );
}
function cachedTriangleTiling(p, q, r, layers, extent = 'coronas', radius = DEFAULT_TILING_RADIUS) {
  return cachedTilingGeometry(
    'triangle',
    [p, q, r, extent, extent === 'radius' ? radius : layers],
    () =>
      H.triangleTiling(
        p,
        q,
        r,
        extent === 'radius' ? radius : layers,
        true,
        extent === 'radius' ? radius : null
      )
  );
}
function triangleTilingFromInputs() {
  return cachedTriangleTiling(
    tilingInputNumber('triP'),
    tilingInputNumber('triQ'),
    tilingInputNumber('triR'),
    tilingInputNumber('triLayers'),
    $('triExtent').value,
    tilingModeInputNumber('tri')
  );
}

function finishOneShotBuilder(o) {
  if (!o || !objectById(o.id)) return;
  if (!['tiling', 'coordinateGrid', 'fundamental'].includes(tool)) return;
  const id = o.id,
    confirmation = $('toolInstruction')?.textContent || '';
  setTool('select');
  selected = new Set([id]);
  if (confirmation) toolInstruction(confirmation);
  schedule();
}
function syncTilingExtentControls() {
  for (const prefix of ['tess', 'tri']) {
    const select = $(prefix + 'Extent'),
      radius = select ? select.value : 'radius';
    for (const id of [prefix + 'Layers', prefix + 'LayersLabel']) {
      const element = $(id);
      if (element) element.hidden = radius === 'radius';
    }
    for (const id of [prefix + 'Radius', prefix + 'RadiusLabel', prefix + 'RadiusHint']) {
      const element = $(id);
      if (element) element.hidden = radius !== 'radius';
    }
    const hint = $(prefix + 'RadiusHint');
    if (hint && radius === 'radius') {
      try {
        hint.textContent =
          Math.tanh(tilingRadiusInputNumber(prefix + 'Radius') / 2).toFixed(6) + ' of disk radius';
      } catch (error) {
        hint.textContent = error.message;
      }
    }
  }
}
function updateTilingOptions() {
  syncTilingExtentControls();
  if (!$('tessCount') || !$('triCount')) return;
  try {
    const t = cachedRegularTiling(
      tilingInputNumber('tessP'),
      tilingInputNumber('tessQ'),
      tilingInputNumber('tessLayers'),
      $('tessExtent').value,
      tilingModeInputNumber('tess')
    );
    tilingCount('tessCount', t.polygons.length.toLocaleString() + ' polygons');
  } catch (e) {
    tilingCount('tessCount', e.message, true);
  }
  try {
    const t = triangleTilingFromInputs();
    tilingCount(
      'triCount',
      t.triangles.length.toLocaleString() +
        ' triangles · ' +
        t.polygons.length.toLocaleString() +
        ' r-polygons'
    );
  } catch (e) {
    tilingCount('triCount', e.message, true);
  }
  if (tool === 'tiling') schedule();
}
function initTools() {
  $('app').appendChild($('side'));
  $('canvasViewport').appendChild($('canvasWrap'));
  const root = $('tools');
  root.replaceChildren();
  buildHeaderViewControls();
  const history = document.createElement('div');
  history.id = 'leftHistory';
  history.className = 'iconbar';
  history.setAttribute('aria-label', 'Undo and redo');
  root.appendChild(history);
  for (const id of ['undoBtn', 'redoBtn']) {
    const b = $(id);
    b.className = 'tool';
    history.appendChild(b);
  }
  for (const [group, tools] of TOOL_GROUPS) {
    const section = document.createElement('section');
    section.className = 'toolgroup';
    section.setAttribute('aria-label', group);
    const cap = document.createElement('div');
    cap.className = 'caption';
    cap.textContent = group;
    const grid = document.createElement('div');
    grid.className = 'toolgrid';
    section.append(cap, grid);
    root.appendChild(section);
    for (const [t, label, key] of tools.map((id) => TOOLS.find((x) => x[0] === id))) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tool';
      b.dataset.tool = t;
      b.dataset.toolName = label;
      b.setAttribute('aria-label', label + (key ? ` (${key})` : ''));
      b.setAttribute('aria-pressed', 'false');
      b.tabIndex = 0;
      b.innerHTML = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${ICONS[t] || ''}</svg>`;
      b.onclick = () => setTool(t);
      b.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setTool(t);
        }
      });
      grid.appendChild(b);
    }
    if (group === 'Select') buildSnapToolControl(grid);
  }
  for (const [id, name] of Object.values(PLACE_CENTRE_BUTTONS)) {
    const group = document.querySelector(`[data-options-for="${id}"]`),
      b = document.createElement('button');
    b.type = 'button';
    b.id = name;
    b.className = 'place-centre';
    b.textContent = 'Place at centre';
    b.hidden = true;
    b.onclick = () => makeShapeAtCentre(H.C());
    group.appendChild(b);
  }
  syncPlacementControls();
  setTool('select');
  if (legacyTilingTool) setTool('tiling');
}
