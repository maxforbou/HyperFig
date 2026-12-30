let polyCursor = null,
  lastTranslationAxisId = null;
let pendingSegment = null;
let rightPress = false;
function segmentDistance(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len2 = dx * dx + dy * dy;
  let t = len2 < 1e-12 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
function labelObjectAtScreenPoint(p) {
  const layer = $('labelLayer');
  if (!layer) return null;
  const rect = $('canvas').getBoundingClientRect(),
    x = rect.left + p.x,
    y = rect.top + p.y,
    labels = [...layer.querySelectorAll('.tex-overlay[data-id]')].reverse();
  for (const label of labels) {
    const box = label.getBoundingClientRect();
    if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
      const id = label.dataset.measureLabel || label.dataset.id;
      if (objectById(id)) return id;
    }
  }
  return null;
}
// The object under the cursor for the context menu: the polyline distance to its drawn path, not just its
// sample vertices, with the same 12 px tolerance the left-click hit stroke uses. Points are tested first
// (a point on a curve wins), then the nearest curve.
function objectAtScreenPoint(p) {
  const labelId = labelObjectAtScreenPoint(p);
  if (labelId) return labelId;
  const ids = objectsInDrawOrder()
    .filter(
      (o) =>
        (o.visible || figurePointEditActiveFor(o) || helperPointHandleActiveFor(o)) && layerOK(o)
    )
    .map((o) => o.id);
  let pointId = null,
    pd = 14; // a point's own radius beats everything drawn under it: a label sits ~11 px off its anchor, and rarer picks lose to the object they name
  for (const id of ids) {
    const o = objectById(id);
    if (!o || o.type !== 'point') continue;
    const r = resolve(id);
    if (!r || !r.point) continue;
    const s = toScreen(r.point);
    if (!Number.isFinite(s.x)) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < pd) {
      pd = d;
      pointId = id;
    }
  }
  if (pointId) return pointId;
  let best = null,
    bd = 12;
  const order = ids.slice().reverse(); // topmost first: a later object is drawn over an earlier one
  for (const id of order) {
    for (const branch of screenPaths.get(id) || [])
      for (let k = 1; k < branch.length; k++) {
        const a = toScreen(branch[k - 1]),
          b = toScreen(branch[k]);
        if (!Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
        const d = segmentDistance(p, a, b);
        if (d < bd) {
          bd = d;
          best = id;
        }
      }
    if (best) break;
  }
  // Match left-click selection: polygon and tile interiors are pickable as well as their edges.
  for (const id of order) {
    const o = objectById(id);
    if (!o || !['polygon', 'tessellation', 'triangleTiling'].includes(o.type)) continue;
    for (const polygon of screenPaths.get(id) || [])
      if (pointInDrawnPolygon(p, polygon.map(toScreen))) return id;
  }
  return best;
}
// DOM paths are batched by fill role. Recover the former data-tile-index
// semantics from geometry only when a caller actually needs an individual tile.
function tilingTileAtPoint(id, p, kind = null) {
  if (!['tessellation', 'triangleTiling'].includes(objectById(id)?.type)) return null;
  const paths = screenPaths.get(id) || [],
    metadata = screenTileMetadata.get(id) || [];
  for (let i = 0; i < paths.length; i++) {
    const tile = metadata[i];
    if (tile && (!kind || tile.kind === kind) && pointInDrawnPolygon(p, paths[i].map(toScreen)))
      return { ...tile, points: paths[i] };
  }
  return null;
}
function pointerPos(ev) {
  invalidateCanvasSize();
  const r = $('canvas').getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}
function targetId(ev) {
  const e = ev.target.closest && ev.target.closest('[data-id]');
  if (!e || e.closest('[data-label-handle]') || e.dataset.label === '1') return null;
  return e.dataset.id;
}
function snapPoint(z, exclude = null, disable = false) {
  if (!state.snap || disable) return { z };
  let best = z,
    bd = 12 / state.view.scale,
    on = null;
  for (const o of state.objects) {
    if (
      (!o.visible && !figurePointEditActiveFor(o) && !helperPointHandleActiveFor(o)) ||
      !layerOK(o) ||
      o.id === exclude
    )
      continue;
    const r = resolve(o.id);
    if (r && r.point) {
      const d = H.abs(H.sub(r.point, z));
      if (d < bd) {
        bd = d;
        best = r.point;
        on = o.id;
      }
    }
  }
  for (const [id, branches] of screenPaths) {
    if (id === exclude) continue;
    const o = objectById(id);
    if (!o || !o.visible) continue;
    for (const branch of branches)
      for (let i = 1; i < branch.length; i++) {
        const q = nearestOnModelSegment(z, branch[i - 1], branch[i]),
          d = H.abs(H.sub(q, z));
        if (d < bd) {
          bd = d;
          best = q;
          on = id;
        }
      }
  }
  // An intersection outranks either curve through it: hovering directly on a curve must not hide the crossing.
  const nearby = [];
  for (const [id, branches] of screenPaths) {
    if (id === exclude) continue;
    const o = objectById(id);
    if (!o || !o.visible || !layerOK(o)) continue;
    for (const branch of branches)
      for (let i = 1; i < branch.length; i++) {
        const a = branch[i - 1],
          b = branch[i],
          mx = Math.max(
            Math.abs(a.x - z.x),
            Math.abs(a.y - z.y),
            Math.abs(b.x - z.x),
            Math.abs(b.y - z.y)
          );
        if (mx < 0.04) nearby.push([a, b, id]);
      }
  }
  const pairs = new Set();
  for (let i = 0; i < nearby.length; i++)
    for (let j = i + 1; j < nearby.length; j++)
      if (nearby[i][2] !== nearby[j][2]) pairs.add([nearby[i][2], nearby[j][2]].sort().join('|'));
  let intersection = null,
    id = 12 / state.view.scale;
  for (const key of pairs) {
    const ids = key.split('|'),
      p = intersectionForResults(resolve(ids[0]), resolve(ids[1]), z);
    if (!p) continue;
    const d = H.abs(H.sub(p, z));
    if (d < id) {
      id = d;
      intersection = { point: p, ids };
    }
  }
  if (!intersection)
    for (let i = 0; i < nearby.length; i++)
      for (let j = i + 1; j < nearby.length; j++) {
        if (nearby[i][2] === nearby[j][2]) continue;
        const p = segmentIntersection(...nearby[i], ...nearby[j]);
        if (p) {
          const d = H.abs(H.sub(p, z));
          if (d < id) {
            id = d;
            intersection = { point: p, ids: [nearby[i][2], nearby[j][2]] };
          }
        }
      }
  if (intersection) {
    best = intersection.point;
    on = { kind: 'intersection', ids: intersection.ids };
  }
  if (!on && Math.abs(H.abs(z) - 1) < 12 / state.view.scale) {
    best = H.unit(z);
    on = 'boundary';
  }
  return { z: best, on };
}
function segmentIntersection(a, b, c, d) {
  const den = H.cross(H.sub(b, a), H.sub(d, c));
  if (Math.abs(den) < 1e-10) return null;
  const t = H.cross(H.sub(c, a), H.sub(d, c)) / den,
    u = H.cross(H.sub(c, a), H.sub(b, a)) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? H.lerp(a, b, t) : null;
}
function helperPointProps() {
  // Only creations through this helper are affected by the setting. Saved scenes
  // and directly constructed point results keep their own visibility and labels.
  return {
    helperPoint: true,
    ...(appSettings.helperPoints === 'shown' ? {} : { visible: false, label: '' }),
  };
}
let helperHandleCache = null;
function helperHandleIds() {
  if (helperHandleCache) return helperHandleCache;
  const ids = new Set(),
    seen = new Set();
  const visit = (id) => {
    if (typeof id !== 'string' || seen.has(id)) return;
    seen.add(id);
    const o = objectById(id);
    if (!o) return;
    if (o.type === 'point') {
      const figureRoot = outermostGroupRoots([id])
        .map(objectById)
        .find((root) => root?.figureKind);
      // A whole teaching figure is not a request to reveal its joints. Only the existing
      // Edit figure points mode (or an ordinary visibility override) displays them.
      if (!figureRoot || figureEditingGroup === figureRoot.id) ids.add(id);
      return;
    }
    for (const parent of o.parents || []) visit(parent);
  };
  for (const id of selected) visit(id);
  // Inputs already committed to a pending construction are active helpers too.
  for (const id of steps) visit(id);
  if (hoverCandidate) visit(hoverCandidate);
  if (drag?.helperRoots) for (const id of drag.helperRoots) visit(id);
  helperHandleCache = ids;
  return ids;
}
function helperPointHandleActiveFor(o) {
  return o.type === 'point' && helperHandleIds().has(o.id);
}
function clearHelperHandleCache() {
  helperHandleCache = null;
}
function ensurePoint(ev, z, commitNow = true) {
  const disabled = ev && (ev.altKey || ev.shiftKey),
    id = disabled ? null : targetId(ev) || pickAtScreenPoint(pointerPos(ev)),
    o = objectById(id),
    r = o && resolve(id),
    picked = disabled ? null : objectById(pickAtScreenPoint(pointerPos(ev)));
  if (picked && picked.type === 'point') return picked.id;
  if (r && r.point && o.type === 'point') return o.id;
  const snapped = snapPoint(z, null, disabled);
  if (snapped.on) {
    if (typeof snapped.on === 'object' && snapped.on.kind === 'intersection') {
      const before = snapshot(),
        q = snapped.z,
        p = newObject('point', {
          x: numberExpr(q.x),
          y: numberExpr(q.y),
          parents: snapped.on.ids,
          mode: 'intersection',
          ...(tool === 'point' ? {} : helperPointProps()),
        });
      if (commitNow) commit(before);
      return p.id;
    }
    const so = objectById(snapped.on);
    if (so && so.type === 'point') return so.id;
    if (so) {
      const before = snapshot(),
        q = snapped.z,
        p = newObject('point', {
          x: numberExpr(q.x),
          y: numberExpr(q.y),
          parents: [so.id],
          mode: 'onObject',
          ...(tool === 'point' ? {} : helperPointProps()),
        });
      if (commitNow) commit(before);
      return p.id;
    }
  }
  const q = snapped.z;
  if (Math.abs(H.abs(q) - 1) < 12 / state.view.scale)
    return constructPoint(H.unit(q), true, commitNow, tool !== 'point').id;
  return constructPoint(q, false, commitNow, tool !== 'point').id;
}
function isPlaceholderLabel(o) {
  return !!o.label && new RegExp('^' + o.type[0].toUpperCase() + '\\d+$').test(o.label);
}
function constructPoint(z, ideal = false, commitNow = true, helper = false) {
  const before = snapshot();
  const others = state.objects
    .filter((x) => !isPlaceholderLabel(x))
    .map((x) => x.label)
    .concat(steps.map((p) => objectById(p) && objectById(p).label).filter(Boolean));
  const o = newObject('point', {
    x: numberExpr(z.x),
    y: numberExpr(z.y),
    ideal: ideal || Math.abs(H.abs(z) - 1) < 1e-6,
    parents: [],
    ...(helper ? helperPointProps() : {}),
  });
  o.label =
    helper && appSettings.helperPoints !== 'shown' ? '' : pointLabelNameSequence(1, others)[0];
  if (commitNow) commit(before);
  return o;
}
function showPointAndName(id, commitNow = true) {
  const o = objectById(id);
  if (!o || o.type !== 'point') return false;
  const before = snapshot(),
    wasHidden = !o.visible;
  o.visible = true;
  if (wasHidden && !String(o.label || '').trim()) o.label = pointLabelName();
  if (commitNow) commit(before);
  return true;
}
function requireType(ev, kinds, near = false, preferredId = null) {
  const direct = objectById(targetId(ev));
  if (direct && kinds.includes(direct.type)) return direct;
  if (!near) return null;
  const candidates = pickCandidatesAtScreenPoint(pointerPos(ev));
  if (preferredId && candidates.includes(preferredId)) {
    const preferred = objectById(preferredId);
    if (preferred && kinds.includes(preferred.type)) return preferred;
  }
  for (const id of candidates) {
    const o = objectById(id);
    if (o && kinds.includes(o.type)) return o;
  }
  return null;
}
function rayOrientationFromClick(id, startId, z) {
  const reference = resolve(id),
    g = reference.geo,
    a = resolve(startId).point,
    foot = H.pointToGeodesic(a, g).foot;
  return H.dot(H.sub(z, foot), H.sub(g.endpoints[1], foot)) < 0 ? -1 : 1;
}
function finiteExpression(expr, label = 'Quantity') {
  const value = typeof expr === 'number' ? expr : val(expr);
  if (!Number.isFinite(value)) throw Error(`${label} must be finite.`);
  return value;
}
function exactQuantity(fallback, requirements = {}) {
  const s = $('quantity').value.trim();
  if (!s) return { expr: H.Num(Number(fallback)), exact: false };
  const expr = ['rotate', 'ray'].includes(tool) ? parseAngleExpr(s) : H.parseExpr(s),
    value = requirements.positive
      ? val(expr)
      : finiteExpression(expr, requirements.label || 'Quantity');
  if (requirements.positive && !(Number.isFinite(value) && value > 0))
    throw Error((requirements.label || 'Quantity') + ' must be positive and finite.');
  if (requirements.nonNegative && value < 0)
    throw Error((requirements.label || 'Quantity') + ' must be non-negative and finite.');
  if (requirements.integer && !Number.isInteger(value))
    throw Error((requirements.label || 'Quantity') + ' must be an integer.');
  return { expr, exact: true, value };
}

function pickAtScreenPoint(p) {
  const labelId = labelObjectAtScreenPoint(p);
  if (labelId) return labelId;
  const tol = 10,
    tolPoint = Math.max(7, Math.min(14, state.view.scale * 0.028)),
    ids = objectsInDrawOrder()
      .filter(
        (o) =>
          (o.visible || figurePointEditActiveFor(o) || helperPointHandleActiveFor(o)) &&
          layerOK(o) &&
          !layerLocked(o)
      )
      .map((o) => o.id);
  let pointId = null,
    pd = tolPoint;
  for (const id of ids) {
    const o = objectById(id);
    if (!o || o.type !== 'point') continue;
    const r = resolve(id);
    if (!r || !r.point) continue;
    const s = toScreen(r.point);
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < pd) {
      pd = d;
      pointId = id;
    }
  }
  if (pointId) return pointId;
  // path coordinates round to .001, so a point on the exact edge of its own box needs a little slack
  // a text object's box beats the curves under it (a label on a geodesic must be clickable)
  for (const id of ids.slice().reverse()) {
    const o = objectById(id);
    if (!o || o.type !== 'text') continue;
    const r = resolve(id);
    if (!r || !r.point) continue;
    const rect = textBoxScreen(o);
    if (
      rect &&
      p.x >= rect.x - 2 &&
      p.x <= rect.x + rect.w + 2 &&
      p.y >= rect.y - 2 &&
      p.y <= rect.y + rect.h + 2
    )
      return id;
  }
  // the nearest curve by its drawn path, polygons excluded: their edge is an alternative to their interior, below
  let curveId = null,
    cd = tol;
  const order = ids.slice().reverse(); // topmost first: a later object is drawn over an earlier one
  for (const id of order) {
    const o = objectById(id);
    if (!o || o.type === 'polygon') continue;
    for (const branch of screenPaths.get(id) || [])
      for (let k = 1; k < branch.length; k++) {
        const a = toScreen(branch[k - 1]),
          b = toScreen(branch[k]);
        if (!Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
        const d = segmentDistance(p, a, b);
        if (d < cd) {
          cd = d;
          curveId = id;
        }
      }
  }
  if (curveId) return curveId;
  // a polygon edge within reach, then its interior
  let polyId = null,
    bd = 12;
  for (const id of order) {
    const o = objectById(id);
    if (!o || o.type !== 'polygon') continue;
    for (const branch of screenPaths.get(id) || [])
      for (let k = 1; k < branch.length; k++) {
        const a = toScreen(branch[k - 1]),
          b = toScreen(branch[k]);
        if (!Number.isFinite(a.x) || !Number.isFinite(b.x)) continue;
        const d = segmentDistance(p, a, b);
        if (d < bd) {
          bd = d;
          polyId = id;
        }
      }
  }
  if (polyId) return polyId;
  for (const id of order) {
    const o = objectById(id);
    if (!o || !['polygon', 'tessellation', 'triangleTiling'].includes(o.type)) continue;
    const r = resolve(id),
      polygons = o.type === 'polygon' ? [r?.points] : screenPaths.get(id) || [];
    for (const polygon of polygons)
      if (polygon && pointInDrawnPolygon(p, polygon.map(toScreen))) return id;
  }
  return null;
}
// Every pickable overlap, in click priority order. Space/Tab rotates this list without moving the pointer.
function pickCandidatesAtScreenPoint(p) {
  const first = pickAtScreenPoint(p),
    tolPoint = Math.max(7, Math.min(14, state.view.scale * 0.028)),
    rank = [],
    drawOrder = objectsInDrawOrder();
  for (const o of drawOrder) {
    if (
      (!o.visible && !figurePointEditActiveFor(o) && !helperPointHandleActiveFor(o)) ||
      !layerOK(o) ||
      layerLocked(o)
    )
      continue;
    const r = resolve(o.id);
    if (!r) continue;
    let priority = 3,
      distance = Infinity;
    if (o.type === 'point' && r.point) {
      const q = toScreen(r.point);
      distance = Math.hypot(q.x - p.x, q.y - p.y);
      priority = 0;
      if (distance > tolPoint) continue;
    } else if (o.type === 'text') {
      const b = textBoxScreen(o);
      if (!b || p.x < b.x - 2 || p.x > b.x + b.w + 2 || p.y < b.y - 2 || p.y > b.y + b.h + 2)
        continue;
      distance = 0;
      priority = 1;
    } else {
      for (const branch of screenPaths.get(o.id) || [])
        for (let k = 1; k < branch.length; k++) {
          const a = toScreen(branch[k - 1]),
            b = toScreen(branch[k]);
          if (Number.isFinite(a.x) && Number.isFinite(b.x))
            distance = Math.min(distance, segmentDistance(p, a, b));
        }
      const interior =
        o.type === 'polygon'
          ? r.points && pointInDrawnPolygon(p, r.points.map(toScreen))
          : ['tessellation', 'triangleTiling'].includes(o.type) &&
            (screenPaths.get(o.id) || []).some((polygon) =>
              pointInDrawnPolygon(p, polygon.map(toScreen))
            );
      if (interior) {
        distance = Math.min(distance, 0);
        priority = 4;
      } else priority = o.type === 'polygon' ? 3 : 2;
      if (distance > (o.type === 'polygon' ? 12 : 10)) continue;
    }
    rank.push({ id: o.id, priority, distance, index: drawOrder.indexOf(o) });
  }
  rank.sort((a, b) => a.priority - b.priority || a.distance - b.distance || b.index - a.index);
  const ids = rank.map((x) => x.id);
  if (first) {
    const at = ids.indexOf(first);
    if (at > 0) ids.unshift(...ids.splice(at, 1));
    else if (at < 0) ids.unshift(first);
  }
  return ids;
}
// Point in polygon on screen, by the even-odd rule: the polygons are drawn with their geodesic edges sampled.
function pointInDrawnPolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i],
      b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}
// The click's screen position in the canvas, and the object the picking rule gives there (null for empty canvas).
function pickFromEvent(ev) {
  invalidateCanvasSize();
  const r = $('canvas').getBoundingClientRect(),
    p = { x: ev.clientX - r.left, y: ev.clientY - r.top };
  return { id: pickAtScreenPoint(p), p };
}
function polygonVertexAtEvent(polygon, ev) {
  invalidateCanvasSize();
  const rect = $('canvas').getBoundingClientRect(),
    p = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  return pickCandidatesAtScreenPoint(p).find(
    (id) => polygon?.parents.includes(id) && objectById(id)?.type === 'point'
  );
}
