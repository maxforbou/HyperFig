let polyCursor = null,
  lastTranslationAxisId = null;
let measureCycle = { sig: null, i: 0 };
let pendingSegment = null;
let rightPress = false;
let contextAnchor = null;
function segmentDistance(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    len2 = dx * dx + dy * dy;
  let t = len2 < 1e-12 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
// The object under the cursor for the context menu: the polyline distance to its drawn path, not just its
// sample vertices, with the same 12 px tolerance the left-click hit stroke uses. Points are tested first
// (a point on a curve wins), then the nearest curve.
function objectAtScreenPoint(p) {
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
  if (state.grid === 'euclidean') {
    const step = objectNumber(state.gridStep),
      q = modelPoint(best),
      rounded = H.C(Math.round(q.x / step) * step, Math.round(q.y / step) * step),
      candidate =
        state.view.model === 'disk'
          ? rounded
          : state.view.model === 'band'
            ? H.fromBand(rounded)
            : H.fromUhp(rounded);
    if (H.abs(H.sub(candidate, z)) < bd) best = candidate;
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
function createPointAt(z, ideal = false) {
  return newObject('point', {
    x: numberExpr(z.x),
    y: numberExpr(z.y),
    ideal: ideal || Math.abs(H.abs(z) - 1) < 1e-6,
    parents: [],
  });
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
function uniquePlaceholder(prefix) {
  let name = prefix,
    i = 2;
  while (state.objects.some((x) => x.label === name)) name = prefix + i++;
  return name;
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
    g = reference.directedGeo || reference.geo,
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
function consumeQuantity() {
  $('quantity').value = '';
  $('quantityInfo').textContent =
    'Used by circle, distance, angle, hypercycle and horocycle tools.';
}
