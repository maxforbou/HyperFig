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
