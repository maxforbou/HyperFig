// ---- Context menu (right click on the canvas) ----
// Menus are plain buttons in one floating panel; submenus swap the panel's content. Keyboard: arrows move,
// Enter activates, Escape or a click outside closes.
let trimSession = null,
  coronaMenuSnapshot = null,
  customContextItems = null;

function stopTrimSession() {
  if (!trimSession) return;
  const before = trimSession.before;
  trimSession = null;
  restore(before);
  statusHint('Trim cancelled.');
  schedule();
}
function completeTrim(sourceId, ray, pointIds, before) {
  const source = objectById(sourceId);
  if (!source || pointIds.length !== 2 || pointIds[0] === pointIds[1]) return null;

  const replacement = newObject(ray ? 'ray' : 'segment', {
    parents: [...pointIds],
    mode: 'through',
    style: source.style,
    override: source.override ? { ...source.override } : undefined,
  });
  const dependents = state.objects.some(
    (o) =>
      o.id !== sourceId && (o.parents.includes(sourceId) || (o.components || []).includes(sourceId))
  );
  if (dependents) source.visible = false;
  else state.objects = state.objects.filter((o) => o.id !== sourceId);
  selected = new Set([replacement.id]);
  commit(before);
  message(ray ? 'Trimmed to a ray.' : 'Trimmed to a segment.');
  return replacement.id;
}
function trimPointOnCurve(sourceId, pointId) {
  const source = objectById(sourceId),
    r = source && resolve(sourceId),
    point = pointId && resolve(pointId)?.point;
  if (!r?.geo || !point) return null;
  const idealEndpoint = r.geo.endpoints.some((endpoint) => H.abs(H.sub(endpoint, point)) < 1e-7);
  if (Math.abs(H.abs(point) - 1) < 1e-7) {
    if (!idealEndpoint) return null;
  } else {
    if (!(H.pointToGeodesic(point, r.geo).distance <= 1e-7)) return null;
    // Check the drawn intervals, not just their sample vertices: defining points and
    // polygon vertices commonly lie between two samples of an otherwise exact carrier.
    return resultCurveCarriers(r).some((carrier) => carrierIncludesPoint(carrier, point))
      ? pointId
      : null;
  }
  const tolerance = 0.1 / state.view.scale;
  return samplesFor(r)
    .flat()
    .some((sample) => H.abs(H.sub(sample, point)) <= tolerance)
    ? pointId
    : null;
}
function beginTrim(sourceId, makeRay = false, seedPoints = []) {
  const source = objectById(sourceId);
  if (!source || !['geodesic', 'ray', 'segment', 'arc'].includes(source.type)) return false;
  const accepted = seedPoints.filter((id) => trimPointOnCurve(sourceId, id));
  trimSession = { sourceId, ray: makeRay, points: accepted, before: snapshot() };
  selected = new Set([sourceId]);
  statusHint(
    makeRay
      ? 'Click an endpoint on the curve, then a point for direction. Escape cancels.'
      : 'Click two endpoints on the curve, or pick existing points on it. Escape cancels.'
  );
  if (accepted.length) beginTrimClickProgress();
  schedule();
  return true;
}
function beginTrimClickProgress() {
  if (!trimSession) return;
  if (trimSession.points.length === 2 && new Set(trimSession.points).size === 2) {
    const session = trimSession,
      id = completeTrim(session.sourceId, session.ray, session.points, session.before);
    if (id) trimSession = null;
    else {
      stopTrimSession();
      message('Choose two distinct points on the curve.', true);
    }
  }
}
function trimClick(ev, projected) {
  const session = trimSession;
  if (!session) return;
  const pointCandidate = objectById(pickAtScreenPoint(pointerPos(ev))),
    picked =
      pointCandidate?.type === 'point' && trimPointOnCurve(session.sourceId, pointCandidate.id);
  let pointId = picked || null;
  if (!pointId) {
    const curveCandidate = pickFromEvent(ev);
    if (
      curveCandidate.id !== session.sourceId &&
      !trimPointOnCurve(session.sourceId, curveCandidate.id)
    ) {
      message('Click a point on the selected curve, or press Escape to cancel.', true);
      return;
    }
    const point = newObject('point', {
      parents: [],
      x: numberExpr(projected.x),
      y: numberExpr(projected.y),
      ideal: Math.abs(H.abs(projected) - 1) < 1e-7,
      ...helperPointProps(),
    });
    pointId = point.id;
  }
  if (session.points.includes(pointId)) {
    message('Choose a different point on the curve.', true);
    return;
  }
  session.points.push(pointId);
  if (!session.ray && session.points.length < 2) {
    statusHint('Click the second endpoint on the curve. Escape cancels.');
    schedule();
    return;
  }
}

let contextMenu = null,
  contextMenuViewport = null;
function extendObjectToGeodesic(id) {
  const o = objectById(id);
  if (!o || !['segment', 'ray', 'arc'].includes(o.type)) return null;
  const before = snapshot(),
    g = newObject('geodesic', {
      parents: o.type === 'arc' ? o.parents.slice(1, 3) : [...o.parents],
      mode: o.mode === 'angleFrom' ? 'angleFrom' : 'through',
      staticPoints: o.staticPoints?.slice(o.type === 'arc' ? 1 : 0, o.type === 'arc' ? 3 : 2),
      angle: o.angle,
      direction: o.direction,
      style: o.style,
      override: o.override ? { ...o.override } : undefined,
    });
  selected = new Set([g.id]);
  commit(before);
  message('Extended to a complete geodesic.');
  return g;
}
function trimChoices(geoId, pointId) {
  const g = objectById(geoId),
    p = objectById(pointId);
  if (!g || !['geodesic', 'arc'].includes(g.type) || !p || p.type !== 'point') return [];
  if (g.type === 'arc' && objectById(g.parents[0])?.type !== 'geodesic') return [];
  const result = resolve(geoId),
    geo = result?.geo,
    point = resolve(pointId).point;
  if (
    !geo ||
    !point ||
    Math.abs(H.abs(point) - 1) < 1e-7 ||
    H.pointToGeodesic(point, geo).distance > 1e-7
  )
    return [];
  if (g.type === 'arc') {
    const f = H.canonical(geo),
      x = f.phi(point).x,
      a = f.phi(result.from).x,
      b = f.phi(result.to).x;
    if (x < Math.min(a, b) - 1e-7 || x > Math.max(a, b) + 1e-7) return [];
  }
  return g.parents
    .slice(g.type === 'arc' ? 1 : 0, g.type === 'arc' ? 3 : 2)
    .map((id, which) => {
      const anchor = objectById(id);
      return anchor && anchor.type === 'point' && id !== pointId
        ? { which, id: anchor.id, label: anchor.label || id + 1 }
        : null;
    })
    .filter(Boolean);
}
function trimGeodesicToPoint(geoId, pointId, which) {
  const choices = trimChoices(geoId, pointId),
    choice = choices.find((x) => x.which === which),
    g = objectById(geoId);
  if (!choice)
    return message('Trim needs a different finite defining point on this geodesic or arc.', true);
  const before = snapshot(),
    s = newObject('segment', {
      parents: [choice.id, pointId],
      mode: 'through',
      style: g.style,
      override: g.override ? { ...g.override } : undefined,
    }),
    dependents = state.objects.some(
      (o) => o.id !== g.id && (o.parents.includes(g.id) || (o.components || []).includes(g.id))
    );
  if (dependents) g.visible = false;
  else state.objects = state.objects.filter((o) => o.id !== g.id);
  selected = new Set([s.id]);
  commit(before);
  return s;
}
