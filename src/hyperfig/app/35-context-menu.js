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
function contextCanCentre() {
  const ids = contextIds();
  return ids.length > 0 && !!centreTarget(ids);
}
function contextHasSavedIsometries() {
  return (
    state.objects.some((o) => o.type === 'isometry') && applySourceIds(contextIds()).length > 0
  );
}
function makeContextStyleItems() {
  const style = [
      { header: 'Apply style' },
      ...STYLE_KEYS.map((k) => ({ label: k, action: () => setStyleName(contextIds(), k) })),
      { header: 'Preset' },
      ...PRESET_NAMES.map((n) => ({
        label: STYLE_PRESETS[n].label,
        action: () => {
          const b = snapshot();
          state.styles = clonePreset(n);
          commit(b);
          renderStyles();
        },
      })),
    ],
    curveTypes = [
      'geodesic',
      'segment',
      'ray',
      'arc',
      'circle',
      'hypercycle',
      'horocycle',
      'polygon',
      'commonPerp',
    ],
    targets = contextIds().map(objectById);
  if (
    targets.every(
      (o) =>
        curveTypes.includes(o.type) || (o.type === 'image' && curveTypes.includes(o.sourceType))
    )
  )
    style.push(
      { header: 'Arrows' },
      ...ARROW_MODES.map((v) => ({
        id: 'arrows-' + v,
        label: v === 'middle2' ? 'middle ×2' : v,
        action: () => setOverride(contextIds(), 'arrows', v),
      }))
    );
  if (
    targets.every(
      (o) =>
        ['segment', 'arc', 'polygon'].includes(o.type) ||
        (o.type === 'image' && ['segment', 'arc', 'polygon'].includes(o.sourceType))
    )
  )
    style.push(
      { header: 'Ticks' },
      ...TICK_COUNTS.map((v) => ({
        id: 'ticks-' + v,
        label: v ? String(v) : 'none',
        action: () => setOverride(contextIds(), 'ticks', v),
      }))
    );
  if (targets.every((o) => o.type === 'measure' && measureData(o).kind === 'angle'))
    style.push(
      { header: 'Angle marks' },
      ...ANGLE_MARK_MODES.map((v) => ({
        id: 'marks-' + v,
        label: v,
        action: () => setOverride(contextIds(), 'marks', v),
      }))
    );
  style.push(
    { header: 'Reset' },
    { id: 'reset-all', label: 'Reset all overrides', action: () => resetAllOverrides(contextIds()) }
  );
  return style;
}
function coronaTargets() {
  const objects = contextIds().map((id) => {
    const o = objectById(id);
    return o?.orbitId ? objectById(o.orbitId) : o;
  });
  return [...new Set(objects.filter((o) => o && coronaCount(o) !== null))];
}
function coronaCount(o) {
  if (o.type === 'tessellation' && o.layers !== undefined) return objectNumber(o.layers);
  if (o.type === 'triangleTiling') return objectNumber(o.layers);
  if (o.type === 'fundamental' && o.kind !== 'reflection')
    return o.layers === undefined ? 1 : objectNumber(o.layers);
  if (o.type === 'groupOrbit' && o.mode === 'corona') return Number(o.depth) || 2;
  return null;
}
function coronaError(message) {
  return { ok: false, reason: String(message || 'This corona cannot be changed.') };
}
function coronaCapacity(o, count) {
  if (['tessellation', 'triangleTiling'].includes(o.type) && tilingExtentOf(o) === 'radius')
    return coronaError('Switch Extent to Coronas before changing coronas.');
  // Validated lower coronas are already contained in the current construction. Do not rebuild them just to
  // report that their Remove command is available; only growth needs a fresh realizability check.
  if (count < coronaCount(o)) return { ok: true };
  if (o.type === 'groupOrbit' && count > 4)
    return coronaError('Orbit controls support at most 4 coronas.');
  if (o.type === 'fundamental' && count > 8)
    return coronaError('This domain supports at most 8 coronas.');
  try {
    const draft = { ...o };
    if (o.type === 'groupOrbit') {
      const domain = resolve(o.parents[1]);
      if (!domain || domain.kind !== 'domain')
        return coronaError('Choose a paired fundamental domain.');
      const records = groupOrbitRecords(domain, count, o.mode);
      if (records.length > 2000)
        return coronaError(`This orbit would need ${records.length} copies; reduce Coronas.`);
      return { ok: true, records };
    }
    draft.layers = H.Num(count);
    const result =
      o.type === 'tessellation'
        ? regularTilingResult(draft)
        : o.type === 'triangleTiling'
          ? triangleTilingResult(draft)
          : domainResult(draft);
    return { ok: true, result };
  } catch (e) {
    return coronaError(e.message);
  }
}
function coronaAdjustment(delta) {
  const targets = coronaTargets().map((o) => ({ object: o, count: coronaCount(o) }));
  if (!targets.length) return { targets, reason: null };
  for (const target of targets) {
    if (!Number.isInteger(target.count) || target.count < 1)
      return { targets, reason: 'Coronas must be a positive integer.' };
    target.next = target.count + delta;
    if (target.next < 1) return { targets, reason: 'The first corona is already shown.' };
  }
  for (const target of targets) {
    const capacity = coronaCapacity(target.object, target.next);
    if (!capacity.ok) return { targets, reason: capacity.reason };
    target.capacity = capacity;
  }
  return { targets, reason: null };
}
function coronaMenuLabel(delta) {
  const targets = coronaTargets(),
    before = targets.map((o) => coronaCount(o)),
    after = before.map((n) => n + delta);
  return `${delta > 0 ? 'Add' : 'Remove'} corona (${before.join(', ')} → ${after.join(', ')})`;
}
function updateGroupOrbitCorona(o, records, depth) {
  const kept = state.objects.filter((child) => child.orbitId === o.id),
    used = new Set(),
    remaining = new Set();
  for (const record of records) {
    let child = kept.find(
      (candidate) =>
        !used.has(candidate.id) &&
        candidate.orbitLevel === record.level &&
        JSON.stringify(candidate.word || []) === JSON.stringify(record.signed)
    );
    if (!child) {
      child = newObject('groupImage', {
        parents: [o.parents[0], o.parents[1], o.id],
        orbitId: o.id,
        orbitLevel: record.level,
      });
      kept.push(child);
    }
    used.add(child.id);
    child.parents = [o.parents[0], o.parents[1], o.id];
    child.word = record.signed;
    const source = objectById(o.parents[0]);
    child.style = source?.style || 'main';
    child.override = source?.override ? { ...source.override } : undefined;
    if (o.clipMode === 'domain') child.clipId = o.parents[1];
    if (o.clipMode === 'view') child.viewClip = true;
    remaining.add(child.id);
  }
  state.objects = state.objects.filter(
    (child) => child.orbitId !== o.id || remaining.has(child.id)
  );
  o.depth = depth;
}
function coronaMenuEvaluation(delta) {
  return coronaMenuSnapshot?.[delta] || coronaAdjustment(delta);
}
function changeCoronas(delta) {
  const checked = coronaAdjustment(delta);
  if (checked.reason) return (message(checked.reason, true), false);
  const before = snapshot();
  try {
    for (const { object: o, next, capacity } of checked.targets) {
      if (o.type === 'groupOrbit') updateGroupOrbitCorona(o, capacity.records, next);
      else o.layers = H.Num(next);
    }
    selected = new Set([...selected].filter((id) => objectById(id)));
    commit(before);
    message(delta > 0 ? 'Added a corona.' : 'Removed a corona.');
    return true;
  } catch (e) {
    restore(before);
    message(e.message, true);
    return false;
  }
}
function contextTilingExtentTarget() {
  const objects = contextIds().map(objectById);
  if (objects.length !== 1) return null;
  const o = objects[0];
  return o &&
    ['tessellation', 'triangleTiling'].includes(o.type) &&
    !o.triangleActionId &&
    o.layers !== undefined
    ? o
    : null;
}
function setContextTilingExtent(extent) {
  const o = contextTilingExtentTarget();
  if (!o) return;
  const before = snapshot();
  o.extent = extent;
  if (o.radius === undefined) o.radius = H.Num(DEFAULT_TILING_RADIUS);
  coronaMenuSnapshot = null;
  commit(before);
}
const CONTEXT_ITEMS = [
  () => coordinateGridContextItem(),
  {
    id: 'colour',
    label: 'Stroke colour',
    submenu: () => [
      ...preset().palette.map((c, i) => ({
        label: c,
        swatch: resolveColourHex(c, preset()),
        action: () => setOverride(contextIds(), 'color', `palette:${i}`),
      })),
      { id: 'custom', label: 'Custom', action: () => customColour() },
      {
        id: 'reset-colour',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'color', undefined),
      },
    ],
  },
  {
    id: 'thickness',
    label: 'Thickness',
    submenu: () => [
      { header: 'Thickness' },
      { label: 'thin (0.3 pt)', action: () => setOverride(contextIds(), 'width', 0.3) },
      { label: 'normal (0.6 pt)', action: () => setOverride(contextIds(), 'width', 0.6) },
      { label: 'fat (1 pt)', action: () => setOverride(contextIds(), 'width', 1) },
      { label: 'ultrafat (1.6 pt)', action: () => setOverride(contextIds(), 'width', 1.6) },
      {
        id: 'reset-width',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'width', undefined),
      },
    ],
  },
  {
    id: 'dash',
    label: 'Dash',
    submenu: () => [
      { header: 'Dash' },
      { label: 'solid', action: () => setOverride(contextIds(), 'dash', '') },
      { label: 'dashed', action: () => setOverride(contextIds(), 'dash', '5 3') },
      { label: 'dotted', action: () => setOverride(contextIds(), 'dash', '1.2 2') },
      { label: 'dash-dotted', action: () => setOverride(contextIds(), 'dash', '5 2 1.2 2') },
      {
        id: 'reset-dash',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'dash', undefined),
      },
    ],
  },
  {
    id: 'fill',
    when: () =>
      contextIds().every((id) =>
        ['polygon', 'tessellation', 'triangleTiling'].includes(objectById(id)?.type)
      ),
    label: 'Fill',
    submenu: () => [
      { header: 'Fill' },
      { id: 'fill-none', label: 'none', action: () => setOverride(contextIds(), 'fill', 'none') },
      {
        id: 'fill-light',
        label: 'light',
        action: () => setOverride(contextIds(), 'fill', 'light'),
      },
      { header: 'Palette' },
      ...preset().palette.map((c, i) => ({
        label: `Palette ${i + 1}`,
        swatch: c,
        action: () => {
          setOverride(contextIds(), 'fill', 'palette');
          setOverride(contextIds(), 'color', `palette:${i}`);
        },
      })),
      { header: 'Opacity' },
      ...[0.05, 0.1, 0.2, 0.35, 0.5].map((op) => ({
        label: `${Math.round(op * 100)}%`,
        action: () => {
          setOverride(contextIds(), 'fill', 'light');
          setOverride(contextIds(), 'fillOpacity', op);
        },
      })),
    ],
  },
  {
    id: 'points',
    when: () => contextIds().every((id) => objectById(id)?.type === 'point'),
    label: 'Points',
    submenu: () => [
      { header: 'Size' },
      { label: 'tiny', action: () => setOverride(contextIds(), 'pointSize', 2) },
      { label: 'normal', action: () => setOverride(contextIds(), 'pointSize', 3) },
      { label: 'large', action: () => setOverride(contextIds(), 'pointSize', 5) },
      { header: 'Shape' },
      ...POINT_SHAPES.map((sh) => ({
        label: sh,
        action: () => setOverride(contextIds(), 'pointShape', sh),
      })),
    ],
  },
  { id: 'style', label: 'Style', submenu: makeContextStyleItems },
  { separator: 'Style' },
  () => {
    const ids = contextIds();
    if (ids.length !== 1) return null;
    const o = objectById(ids[0]);
    return ['segment', 'ray'].includes(o?.type) || (o?.type === 'arc' && !!resolve(o.id)?.geo)
      ? {
          id: 'extend',
          label: 'Extend to complete geodesic',
          action: () => extendObjectToGeodesic(ids[0]),
        }
      : null;
  },
  () => {
    const ids = contextIds(),
      geo = ids.find((id) => objectById(id)?.type === 'geodesic');
    if (geo && ids.length >= 1 && ids.length <= 3) {
      const points = ids.filter(
        (id) => objectById(id)?.type === 'point' && trimPointOnCurve(geo, id)
      );
      if (points.length === 1 && trimChoices(geo, points[0]).length)
        return {
          id: 'trim',
          label: 'Trim to selected point',
          submenu: () =>
            trimChoices(geo, points[0]).map((choice) => ({
              id: 'trim-' + choice.which,
              label: 'From ' + choice.label + ' to selected point',
              action: () => trimGeodesicToPoint(geo, points[0], choice.which),
            })),
        };
      if (points.length >= 1 && points.length <= 2)
        return {
          id: 'trim',
          label: 'Trim to segment…',
          action: () => beginTrim(geo, false, points),
        };
    }
    if (!trimChoices(ids[0], ids[1])?.length) return null;
    return {
      id: 'trim',
      label: 'Trim to selected point',
      submenu: () =>
        trimChoices(ids[0], ids[1]).map((choice) => ({
          id: 'trim-' + choice.which,
          label: 'From ' + choice.label + ' to selected point',
          action: () => trimGeodesicToPoint(ids[0], ids[1], choice.which),
        })),
    };
  },
  () => {
    const ids = contextIds();
    if (ids.length !== 1 || !['geodesic', 'ray', 'segment'].includes(objectById(ids[0])?.type))
      return null;
    const id = ids[0];
    return {
      id: 'trim-segment',
      label: 'Trim to segment…',
      action: () => beginTrim(id),
    };
  },
  () =>
    contextIds().length === 1 && objectById(contextIds()[0])?.type === 'geodesic'
      ? {
          id: 'trim-ray',
          label: 'Trim to ray…',
          action: () => beginTrim(contextIds()[0], true),
        }
      : null,
  () =>
    contextIds().length === 1 && objectById(contextIds()[0])?.type === 'polygon'
      ? {
          id: 'polygon-all-angles',
          label: 'Show all interior angles',
          action: () => measureAllPolygonAngles(contextIds()[0]),
        }
      : null,
  () =>
    contextIds().length === 1 &&
    ['geodesic', 'segment', 'ray'].includes(objectById(contextIds()[0])?.type) &&
    surfaceDomains().length
      ? {
          id: 'continue-pairings',
          label: 'Continue through pairings',
          action: () => continueThroughPairings(contextIds()[0], surfaceDomains()[0].id),
        }
      : null,
  {
    id: 'centre-here',
    when: contextCanCentre,
    label: 'Centre here',
    action: () => centreOnIds(contextIds()),
  },
  {
    id: 'centre-selection',
    when: contextCanCentre,
    label: 'Centre on selection',
    action: () => centreOnSelection(),
  },
  { separator: 'View' },
  { id: 'label', label: 'Label', action: () => setLabelDialog() },
  {
    id: 'show-point',
    when: () =>
      contextIds().length === 1 &&
      objectById(contextIds()[0])?.type === 'point' &&
      !objectById(contextIds()[0]).visible,
    label: 'Show point',
    action: () => showPointAndName(contextIds()[0]),
  },
  {
    id: 'reset-label-position',
    when: () =>
      contextIds().some((id) => {
        const o = objectById(id);
        return o && (o.labelPosition || o.labelOffset);
      }),
    label: 'Reset label position',
    action: () => resetLabelPositions(contextIds()),
  },
  {
    id: 'apply-isometry',
    when: contextHasSavedIsometries,
    label: 'Apply isometry',
    submenu: () => [
      ...state.objects
        .filter((o) => o.type === 'isometry')
        .map((o) => ({
          id: 'apply-iso-' + o.id,
          label: o.label,
          action: () => {
            const ids = contextIds();
            isoApplyId = o.id;
            const old = isoApplyAction;
            isoApplyAction = 'copy';
            applySavedIsometry(o.id, ids);
            isoApplyAction = old;
          },
        })),
      { id: 'new-isometry', label: 'New isometry', action: () => beginIsometryCreator('reflect') },
    ],
  },
  {
    id: 'bring-front',
    disabled: () => !stackingPlan('front', contextIds()),
    label: 'Bring to front',
    action: () => stackingOrder('front', contextIds()),
  },
  {
    id: 'bring-forward',
    disabled: () => !stackingPlan('forward', contextIds()),
    label: 'Bring forward',
    action: () => stackingOrder('forward', contextIds()),
  },
  {
    id: 'send-backward',
    disabled: () => !stackingPlan('backward', contextIds()),
    label: 'Send backward',
    action: () => stackingOrder('backward', contextIds()),
  },
  {
    id: 'send-back',
    disabled: () => !stackingPlan('back', contextIds()),
    label: 'Send to back',
    action: () => stackingOrder('back', contextIds()),
  },
  { separator: 'Stacking' },
  { id: 'copy-selection', label: 'Copy', action: () => writeClipboard(contextIds()) },
  { id: 'cut-selection', label: 'Cut', action: () => writeClipboard(contextIds(), true) },
  {
    id: 'paste-selection',
    when: () => !!readClipboard()?.objects?.length,
    label: 'Paste at cursor',
    action: () => {
      if (!beginPasteAtCursor()) pasteStoredClipboard();
    },
  },
  { id: 'duplicate-selection', label: 'Duplicate', action: () => duplicateSelection(contextIds()) },
  {
    id: 'group-selection',
    when: () => selectionUnits(contextIds()).length > 1,
    label: 'Group',
    action: () => makeSelectionGroup(contextIds()),
  },
  {
    id: 'ungroup-selection',
    when: () => selectionTopUnits(contextIds()).some((id) => objectById(id)?.type === 'group'),
    label: 'Ungroup',
    action: () => ungroupSelection(contextIds()),
  },
  () =>
    contextIds()
      .map(objectById)
      .some((o) => o && o.type === 'image')
      ? { id: 'detach-isometry', label: 'Detach', action: () => detachImages(contextIds()) }
      : null,
  () =>
    contextIds()
      .map(objectById)
      .some((o) => o && o.type === 'text')
      ? { id: 'textmenu', label: 'Text', submenu: () => textSubmenu() }
      : null,
  { separator: 'Edit' },
  {
    id: 'extent-radius',
    when: () =>
      contextTilingExtentTarget() && tilingExtentOf(contextTilingExtentTarget()) !== 'radius',
    label: 'Extent: radius',
    title: 'Keep tiles meeting a ball of the given hyperbolic radius centred on the tiling centre.',
    action: () => setContextTilingExtent('radius'),
  },
  {
    id: 'extent-coronas',
    when: () =>
      contextTilingExtentTarget() && tilingExtentOf(contextTilingExtentTarget()) !== 'coronas',
    label: 'Extent: coronas',
    title: 'Show all tiles in the selected number of vertex coronas.',
    action: () => setContextTilingExtent('coronas'),
  },
  {
    id: 'add-corona',
    when: () => coronaTargets().length > 0,
    label: () => coronaMenuLabel(1),
    disabled: () => !!coronaMenuEvaluation(1).reason,
    title: () => coronaMenuEvaluation(1).reason || 'Add one corona to each selected object.',
    action: () => changeCoronas(1),
  },
  {
    id: 'remove-corona',
    when: () => coronaTargets().length > 0,
    label: () => coronaMenuLabel(-1),
    disabled: () => !!coronaMenuEvaluation(-1).reason,
    title: () => coronaMenuEvaluation(-1).reason || 'Remove one corona from each selected object.',
    action: () => changeCoronas(-1),
  },
  {
    id: 'hide',
    label: 'Hide',
    action: () => {
      const b = snapshot();
      for (const o of contextIds().map(objectById).filter(Boolean)) o.visible = false;
      commit(b);
    },
  },
  {
    id: 'layer',
    label: 'Layer',
    submenu: () => [
      { header: 'Move to layer' },
      ...state.layers.map((l) => ({
        label: l.name,
        action: () => {
          const b = snapshot();
          for (const o of contextIds().map(objectById).filter(Boolean)) o.layer = l.name;
          commit(b);
        },
      })),
    ],
  },
  { separator: 'Layer' },
  () => {
    const roots = selectionTopUnits(contextIds()).filter((id) => objectById(id)?.type === 'group');
    if (figureEditingGroup || roots.length !== 1) return null;
    const group = objectById(roots[0]);
    return {
      id: 'edit-figure-points',
      label: group.figureKind ? 'Edit figure points' : 'Edit group points',
      action: () => beginFigurePointEdit(roots[0]),
    };
  },
  {
    id: 'delete-point-keep',
    when: () =>
      contextIds().length === 1 &&
      objectById(contextIds()[0])?.type === 'point' &&
      keptDependents(contextIds()[0]).length > 0,
    label: 'Delete point, keep dependents',
    action: () => deletePointKeepDependents(contextIds()[0]),
  },
  { id: 'delete', label: 'Delete', action: () => deleteSelection(contextIds()) },
];
function sectionedContextItems() {
  const items = CONTEXT_ITEMS.filter((item) => !item.when || item.when())
      .map((entry) => (typeof entry === 'function' ? entry() : entry))
      .filter((entry) => entry && !entry.separator),
    groups = [
      ['Style', ['colour', 'thickness', 'dash', 'fill', 'points', 'style']],
      ['Labels', ['label', 'show-point', 'reset-label-position']],
      ['Centring', ['centre-here', 'centre-selection']],
      ['Actions', null],
      ['Stacking', ['bring-front', 'bring-forward', 'send-backward', 'send-back']],
      [
        'Clipboard',
        [
          'copy-selection',
          'cut-selection',
          'paste-selection',
          'duplicate-selection',
          'group-selection',
          'ungroup-selection',
          'edit-figure-points',
        ],
      ],
      ['Layer and visibility', ['layer', 'hide']],
      ['Delete', ['delete-point-keep', 'delete']],
    ],
    used = new Set(),
    out = [];
  for (const [name, ids] of groups) {
    const section = items.filter((item) => {
      if (used.has(item)) return false;
      const special =
        !ids &&
        ![
          'colour',
          'thickness',
          'dash',
          'fill',
          'points',
          'style',
          'label',
          'show-point',
          'reset-label-position',
          'centre-here',
          'centre-selection',
          'bring-front',
          'bring-forward',
          'send-backward',
          'send-back',
          'copy-selection',
          'cut-selection',
          'paste-selection',
          'duplicate-selection',
          'group-selection',
          'ungroup-selection',
          'layer',
          'hide',
          'edit-figure-points',
          'delete-point-keep',
          'delete',
        ].includes(item.id);
      if (ids ? ids.includes(item.id) : special) {
        used.add(item);
        return true;
      }
      return false;
    });
    if (!section.length) continue;
    if (ids) section.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    if (out.length) out.push({ separator: name });
    out.push(...section);
  }
  return out;
}
function contextIds() {
  const ids = [...selected].filter((id) => objectById(id));
  if (figureEditingGroup) return ids;
  if (ids.length === 1 && helperPointHandleActiveFor(objectById(ids[0]))) return ids;
  return editTargets().map((o) => o.id);
}
function customColour() {
  const o = objectById(contextIds()[0]),
    cur = String(effectivePaint(o || {}).color || 'black'),
    v = prompt('Stroke colour (hex or xcolor, e.g. #1f77b4 or red!70!black):', cur);
  if (v === null) return;
  try {
    applyObjectColour(contextIds(), v);
  } catch (e) {
    message(e.message, true);
  }
}
function setLabelDialog() {
  const ids = contextIds(),
    o = objectById(ids[0]);
  if (!o) return;
  const v = prompt('Label (LaTeX-ish):', o.label || '');
  if (v === null) return;
  const b = snapshot();
  for (const x of ids.map(objectById).filter(Boolean)) x.label = v;
  commit(b);
}
let contextSubmenu = null,
  contextSubmenuTrigger = null,
  submenuOpenTimer = 0,
  submenuCloseTimer = 0;
function clearSubmenuTimers() {
  clearTimeout(submenuOpenTimer);
  clearTimeout(submenuCloseTimer);
}
function closeContextSubmenu(focus = false) {
  clearSubmenuTimers();
  if (contextSubmenu) contextSubmenu.remove();
  contextSubmenu = null;
  const trigger = contextSubmenuTrigger;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  contextSubmenuTrigger = null;
  if (focus && trigger) trigger.focus();
}
function safeSubmenuTriangle(ev) {
  if (!contextSubmenu || !contextSubmenuTrigger) return false;
  const a = contextSubmenuTrigger.getBoundingClientRect(),
    b = contextSubmenu.getBoundingClientRect(),
    x = b.left < a.left ? b.left : b.right,
    p = { x: a.left + a.width / 2, y: a.top + a.height / 2 },
    q = { x, y: b.top },
    r = { x, y: b.bottom },
    m = { x: ev.clientX, y: ev.clientY },
    cross = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
  return (
    cross(p, q, m) * cross(p, q, r) >= 0 &&
    cross(q, r, m) * cross(q, r, p) >= 0 &&
    cross(r, p, m) * cross(r, p, q) >= 0
  );
}
function scheduleSubmenuClose(ev) {
  clearTimeout(submenuCloseTimer);
  submenuCloseTimer = setTimeout(
    () => {
      if (!contextSubmenu?.matches(':hover') && !contextSubmenuTrigger?.matches(':hover'))
        closeContextSubmenu(false);
    },
    safeSubmenuTriangle(ev) ? 450 : 160
  );
}
function scheduleSubmenuOpen(item, key, trigger) {
  clearSubmenuTimers();
  submenuOpenTimer = setTimeout(() => openContextSubmenu(item, key, trigger), 175);
}
function buildContextMenu(items, parent, path) {
  items.forEach((item, index) => {
    if (item.separator) {
      const h = document.createElement('div');
      h.className = 'ctx-separator';
      h.setAttribute('role', 'separator');
      h.dataset.section = item.separator;
      parent.appendChild(h);
      return;
    }
    if (item.header) {
      const h = document.createElement('div');
      h.className = 'ctx-header';
      h.textContent = item.header;
      parent.appendChild(h);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctx-item';
    b.dataset.ctx = item.id || `${path}${index}`;
    b.setAttribute('role', 'menuitem');
    b.disabled = typeof item.disabled === 'function' ? !!item.disabled() : !!item.disabled;
    if (item.submenu) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
    }
    if (item.swatch) {
      const sw = document.createElement('i');
      sw.className = 'sw';
      sw.style.background = item.swatch;
      b.appendChild(sw);
    }
    const t = document.createElement('span');
    t.textContent = typeof item.label === 'function' ? item.label() : item.label;
    b.appendChild(t);
    const title = typeof item.title === 'function' ? item.title() : item.title;
    if (title) b.title = title;
    if (item.submenu) {
      const g = document.createElement('span');
      g.className = 'ctx-more';
      g.textContent = '';
      b.appendChild(g);
      b.onclick = () => {
        clearSubmenuTimers();
        openContextSubmenu(item, path + index, b);
      };
      b.onpointerenter = () => scheduleSubmenuOpen(item, path + index, b);
      b.onpointerleave = scheduleSubmenuClose;
    } else
      b.onclick = () => {
        closeContextMenu();
        item.action();
      };
    if (!item.submenu && contextSubmenu)
      b.onpointerenter = (ev) => {
        if (parent !== contextSubmenu) scheduleSubmenuClose(ev);
      };
    contextSubmenu?.addEventListener('pointerenter', clearSubmenuTimers, { once: true });
    b.onkeydown = (e) => {
      if ((e.key === 'ArrowRight' || e.key === 'Enter') && item.submenu) {
        e.preventDefault();
        openContextSubmenu(item, path + index, b);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...parent.querySelectorAll('.ctx-item:not(:disabled)')],
          i = all.indexOf(b),
          n = all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
        n && n.focus();
      } else if (e.key === 'Escape' || (e.key === 'ArrowLeft' && contextSubmenu)) {
        e.preventDefault();
        if (contextSubmenu) closeContextSubmenu(true);
        else closeContextMenu();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        closeContextMenu();
      }
    };
    parent.appendChild(b);
  });
}
function openContextMenu(x, y, ids, customItems = null) {
  if ((!ids || !ids.length) && !customItems) return;
  cancelPanForContextMenu();
  closeContextMenu();
  const menu = document.createElement('div');
  menu.id = 'contextMenu';
  menu.className = 'ctx';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Object menu');
  menu.dataset.for = ids.join(' ');
  const host = document.getElementById('app') || document.body;
  host.appendChild(menu);
  contextMenu = menu;
  contextMenuViewport = { width: window.innerWidth, height: window.innerHeight };
  customContextItems = customItems;
  showContextRoot();
  const mw = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - mw.width - 6))}px`;
  menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - mw.height - 6))}px`;
  menu.querySelector('.ctx-item:not(:disabled)')?.focus();
}
function showContextRoot() {
  if (!contextMenu) return;
  closeContextSubmenu(false);
  coronaMenuSnapshot = { 1: coronaAdjustment(1), '-1': coronaAdjustment(-1) };
  contextMenu.replaceChildren();
  const title = document.createElement('div');
  title.className = 'ctx-title';
  const ids = contextIds();
  title.textContent = customContextItems
    ? 'Canvas'
    : ids.length > 1
      ? `${ids.length} objects`
      : (objectById(ids[0]) || {}).label || 'object';
  contextMenu.appendChild(title);
  buildContextMenu(customContextItems || sectionedContextItems(), contextMenu, '');
}
function openContextSubmenu(item, key, trigger) {
  if (!contextMenu) return;
  if (contextSubmenuTrigger === trigger) {
    contextSubmenu?.querySelector('.ctx-item')?.focus();
    return;
  }
  closeContextSubmenu(false);
  const sub = document.createElement('div');
  sub.className = 'ctx ctx-submenu';
  sub.setAttribute('role', 'menu');
  sub.dataset.parent = trigger.dataset.ctx || key;
  document.getElementById('app').appendChild(sub);
  contextSubmenu = sub;
  contextSubmenuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  buildContextMenu(
    item.submenu().map((entry) => (typeof entry === 'function' ? entry() : entry)),
    sub,
    key
  );
  const r = trigger.getBoundingClientRect(),
    box = sub.getBoundingClientRect();
  let x = r.right + 3;
  if (x + box.width > innerWidth - 6) x = r.left - box.width - 3;
  sub.style.left = Math.max(6, Math.min(x, innerWidth - box.width - 6)) + 'px';
  sub.style.top = Math.max(6, Math.min(r.top - 4, innerHeight - box.height - 6)) + 'px';
  sub.addEventListener('pointerenter', clearSubmenuTimers);
  sub.addEventListener('pointerleave', scheduleSubmenuClose);
  sub.querySelector('.ctx-item:not(.ctx-back)')?.focus();
}
function closeContextMenu() {
  closeContextSubmenu(false);
  if (contextMenu) {
    contextMenu.remove();
    contextMenu = null;
    contextMenuViewport = null;
    coronaMenuSnapshot = null;
  }
  customContextItems = null;
}
// The initial layout can emit a delayed resize after a menu opens. Close for a
// real viewport change, not an event describing the viewport already in use.
function closeContextMenuOnResize() {
  if (
    contextMenuViewport &&
    (innerWidth !== contextMenuViewport.width || innerHeight !== contextMenuViewport.height)
  )
    closeContextMenu();
}
function openCanvasContextMenu(ev) {
  ev.preventDefault();
  ev.stopPropagation();
  rightPress = true;
  setTimeout(() => {
    rightPress = false;
  }, 0);
  const rect = $('canvas').getBoundingClientRect(),
    p = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  const id = objectAtScreenPoint(p);
  if (!id && !contextMenu) {
    lastPointer = p;
    pasteViewportAnchor = { ...p };
    selected = new Set();
    openContextMenu(ev.clientX, ev.clientY, [], figureCanvasMenuItems());
    return;
  }
  if (!id || contextMenu) return;
  // Selection first, then the menu: the menu's target list is passed in, so no re-render happens under it.
  const units =
    figureEditingMember(id) || (objectById(id) && helperPointHandleActiveFor(objectById(id)))
      ? [id]
      : selectionUnits([id]);
  if (!(units.every((id) => selected.has(id)) && selected.size > 1)) selected = new Set(units);
  const ids = [...selected];
  openContextMenu(ev.clientX, ev.clientY, ids);
}
