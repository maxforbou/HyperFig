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
