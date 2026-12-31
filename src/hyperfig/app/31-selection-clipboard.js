function groupDescendants(id, seen = new Set()) {
  if (seen.has(id)) return seen;
  seen.add(id);
  const o = objectById(id);
  if (o?.type === 'group') for (const parent of o.parents) groupDescendants(parent, seen);
  return seen;
}
function outermostGroupRoots(ids) {
  const roots = new Set();
  for (const id of ids)
    for (const o of state.objects)
      if (o.type === 'group' && groupDescendants(o.id).has(id) && !groupAncestry(o.id).length)
        roots.add(o.id);
  return [...roots];
}
function selectionUnits(ids, expandGroups = true) {
  const expanded = new Set();
  const grow = (id) => {
    for (const child of groupDescendants(id)) expanded.add(child);
    const o = objectById(id);
    if (o?.groupId) {
      expanded.add(o.groupId);
      for (const part of state.objects) if (part.groupId === o.groupId) expanded.add(part.id);
    } else if (o?.type === 'gtri')
      for (const part of state.objects) if (part.groupId === o.id) expanded.add(part.id);
  };
  for (const id of ids) {
    const roots = expandGroups ? outermostGroupRoots([id]) : [];
    if (roots.length) for (const root of roots) grow(root);
    else grow(id);
  }
  return [...expanded].filter((id) => objectById(id)?.type !== 'group');
}
function selectionTopUnits(ids) {
  const members = new Set(selectionUnits(ids)),
    remaining = new Set(members),
    units = state.objects
      .filter((o) => o.type === 'group')
      .map((o) => ({
        id: o.id,
        members: [...groupDescendants(o.id)].filter((id) => objectById(id)?.type !== 'group'),
      }))
      .filter((g) => g.members.length && g.members.every((id) => members.has(id)))
      .map((g) => g.id),
    roots = units.filter(
      (id) => !units.some((other) => other !== id && groupDescendants(other).has(id))
    );
  for (const root of roots) for (const id of groupDescendants(root)) remaining.delete(id);
  return [...roots, ...remaining];
}
function selectionWithGroupRoots(ids) {
  const out = new Set(ids);
  for (const o of state.objects)
    if (o.type === 'group' && [...groupDescendants(o.id)].some((id) => out.has(id))) out.add(o.id);
  return out;
}
function groupName(id) {
  const object = objectById(id);
  return object ? transformedDisplayName(object) : id;
}
function groupAncestry(id) {
  const out = [];
  for (const o of state.objects)
    if (o.type === 'group' && o.id !== id && groupDescendants(o.id).has(id))
      out.push({ id: o.id, name: groupName(o.id) });
  return out;
}
let nextGroupNumber = 1;
function makeSelectionGroup(ids = editTargets().map((o) => o.id)) {
  const units = selectionTopUnits(ids);
  if (selectionUnits(ids).length < 2) {
    message('Select at least two objects to group.');
    return null;
  }
  const before = snapshot(),
    number = nextGroupNumber++,
    o = newObject('group', { parents: units, label: `Group ${number}`, style: 'main' });
  selected = new Set(selectionUnits([o.id]));
  commit(before);
  message(`${o.label}: ${selectionUnits(ids).length} objects. Ctrl+Shift+G ungroups one level.`);
  return o;
}
function ungroupSelection(ids = editTargets().map((o) => o.id)) {
  const units = selectionTopUnits(ids).filter((id) => objectById(id)?.type === 'group');
  if (!units.length) {
    message('No selected group to ungroup.');
    return false;
  }
  const before = snapshot();
  for (const id of units) {
    const o = objectById(id);
    if (o) state.objects.splice(state.objects.indexOf(o), 1);
  }
  commit(before);
  message(`Ungrouped ${units.length} group${units.length === 1 ? '' : 's'}; nested groups kept.`);
  return true;
}
function deletionHasLockedObject(id, preserveGroups) {
  const initial = objectById(id),
    groupId = initial && (initial.type === 'gtri' ? initial.id : initial.groupId),
    gone = new Set(groupId ? [groupId] : [id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of state.objects)
      if (
        ((groupId && o.groupId === groupId) ||
          (o.parents.some((p) => gone.has(p)) && !(preserveGroups && o.type === 'group')) ||
          (o.components || []).some((p) => gone.has(p))) &&
        !gone.has(o.id)
      ) {
        gone.add(o.id);
        changed = true;
      }
  }
  return [...gone].some((id) => {
    const o = objectById(id);
    return o && layerLocked(o);
  });
}
function deleteSelection(ids = editTargets().map((o) => o.id)) {
  const requested = ids.length ? ids : [...selected].filter((id) => objectById(id)),
    targets = [...(figureEditingGroup ? requested : selectionWithGroupRoots(requested))].filter(
      (id) => objectById(id)
    );
  if (
    requested.some((id) => deletionHasLockedObject(id, !!figureEditingGroup)) ||
    targets.some((id) => deletionHasLockedObject(id, !!figureEditingGroup))
  ) {
    message('Layer is locked.', true);
    return false;
  }
  const before = snapshot();
  for (const id of targets) deleteObject(id, !!figureEditingGroup);
  if (figureEditingGroup && !objectById(figureEditingGroup)) figureEditingGroup = null;
  commit(before);
  return true;
}
function keptDependents(id) {
  return state.objects.filter((o) => o.type !== 'group' && o.parents.includes(id));
}
function deletePointKeepDependents(id) {
  const point = objectById(id),
    r = point?.type === 'point' && resolve(id);
  if (!point || point.type !== 'point' || !r?.point || !keptDependents(id).length) return false;
  const before = snapshot();
  // Keep the parent slots, so each direct construction remains the same editable type.
  // Its missing point is resolved from this fixed position rather than cascading the deletion.
  for (const o of state.objects) {
    if (o.type === 'group') o.parents = o.parents.filter((parent) => parent !== id);
    else if (o.parents.includes(id)) {
      if (!o.staticPoints) o.staticPoints = Array(o.parents.length).fill(null);
      for (let i = 0; i < o.parents.length; i++)
        if (o.parents[i] === id) o.staticPoints[i] = { ...r.point };
    }
  }
  state.objects = state.objects.filter((o) => o.id !== id);
  selected = new Set(keptDependents(id).map((o) => o.id));
  commit(before);
  message('Point deleted; each direct dependent retains a fixed copy of its position.');
  return true;
}
function materializedParent(o) {
  const r = resolve(o.id),
    out = { ...JSON.parse(JSON.stringify(o)), parents: [], mode: undefined };
  delete out.mode;
  if (o.type === 'point') {
    out.x = numberExpr(r.point.x);
    out.y = numberExpr(r.point.y);
    out.staticPoint = r.point;
  } else if (o.type === 'geodesic') out.staticGeo = r.geo;
  else ((out.freeGeometry = true), (out.staticResult = JSON.parse(JSON.stringify(r))));
  if (out.freeGeometry) {
    out.type = 'freeGeometry';
    delete out.x;
    delete out.y;
  }
  return out;
}
function clipboardPacket(ids) {
  const included = new Set(selectionUnits(ids));
  for (const root of selectionTopUnits(ids))
    if (objectById(root)?.type === 'group')
      for (const id of groupDescendants(root))
        if (objectById(id)?.type === 'group') included.add(id);
  const selectedObjects = state.objects.filter((o) => included.has(o.id)),
    external = new Map();
  for (const o of selectedObjects) {
    const refs = [
      ...o.parents,
      ...(o.components || []),
      ...(o.groupId ? [o.groupId] : []),
      ...(o.isometryId ? [o.isometryId] : []),
      ...(o.clipId ? [o.clipId] : []),
      ...(o.pin?.target ? [o.pin.target] : []),
    ];
    for (const parent of refs)
      if (objectById(parent) && !included.has(parent))
        external.set(parent, materializedParent(objectById(parent)));
  }
  return {
    format: 'HyperFigClipboard',
    version: 1,
    selected: selectedObjects.map((o) => o.id),
    objects: [...external.values(), ...selectedObjects.map((o) => JSON.parse(JSON.stringify(o)))],
    parameters: JSON.parse(JSON.stringify(state.parameters || [])),
  };
}
const CLIPBOARD_KEY = 'hyperfig.clipboard.v1';
function writeClipboard(ids, cut = false) {
  const packet = clipboardPacket(ids);
  if (!packet.objects.length) {
    message('Select objects to copy.');
    return null;
  }
  try {
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(packet));
  } catch (e) {
    message('The copied scene could not be stored in this browser.');
    return null;
  }
  if (cut) {
    deleteSelection(ids);
    message(
      `Cut ${packet.objects.length} objects. Paste puts them on top of the original position.`
    );
  } else passiveMessage(`Copied ${packet.objects.length} objects.`);
  return packet;
}
function pasteClipboard(packet) {
  if (!packet || packet.format !== 'HyperFigClipboard' || !Array.isArray(packet.objects))
    throw Error('No copied HyperFig objects to paste');
  const before = snapshot(),
    map = new Map(),
    made = [];
  for (const param of packet.parameters || [])
    if (!parameterByName(param.name)) state.parameters.push(JSON.parse(JSON.stringify(param)));
  const pasted = JSON.parse(JSON.stringify(packet.objects));
  for (const source of pasted) {
    const replacement = 'o' + state.nextId++,
      props = { ...source, id: replacement };
    // A pasted point is a new named point, not a second copy of the source's letter.
    if (source.type === 'point') delete props.label;
    const o = newObject(source.type, props);
    map.set(source.id, replacement);
    made.push(o);
  }
  for (const o of made) {
    o.parents = (o.parents || []).map((id) => map.get(id));
    if (o.components) o.components = o.components.map((id) => map.get(id));
    if (o.groupId) o.groupId = map.get(o.groupId);
    if (o.isometryId) o.isometryId = map.get(o.isometryId);
    if (o.pin?.target) o.pin.target = map.get(o.pin.target);
    if (o.clipId) o.clipId = map.get(o.clipId);
  }
  selected = new Set(
    selectionUnits(
      pasted
        .filter((o) => (packet.selected || packet.objects.map((x) => x.id)).includes(o.id))
        .map((o) => map.get(o.id))
    )
  );
  const beforeObjects = new Set(before ? JSON.parse(before).objects.map((o) => o.id) : []);
  const overlapping = packet.objects.some((o) => beforeObjects.has(o.id));
  commit(before);
  return { made, overlapping };
}
function readClipboard() {
  try {
    return JSON.parse(localStorage.getItem(CLIPBOARD_KEY) || 'null');
  } catch (e) {
    return null;
  }
}
let pastePlacement = null,
  pasteViewportAnchor = null;

function pastePointTransform(o, reference, target) {
  const t = diskTranslation(reference, target);
  if (o.staticPoints)
    o.staticPoints = o.staticPoints.map((point) => (point ? ISO.apply(t, point) : point));
  if (o.staticResult || o.freeGeometry) {
    const r = resolve(o.id);
    o.staticResult = r && transformResult(r, (z) => ISO.apply(t, z));
    return;
  }
  if (o.staticGeo) {
    o.staticGeo = H.geodesicFromPoints(...o.staticGeo.endpoints.map((z) => ISO.apply(t, z)));
    return;
  }
  if (o.staticPoint) {
    o.staticPoint = ISO.apply(t, o.staticPoint);
    return;
  }
  if (o.type !== 'point') return;
  const point = resolve(o.id)?.point;
  if (!point) return;
  const q = ISO.apply(t, point);
  o.x = numberExpr(q.x);
  o.y = numberExpr(q.y);
  // A hyperbolic automorphism preserves ideal boundary points. Keep the explicit
  // source flag exact rather than reclassifying them through floating-point radius tests.
}
function movePastePlacement(target = lastPointer) {
  if (!pastePlacement || !target) return;
  const point = fromScreen(target);
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const s = pastePlacement;
  s.cursor = point;
  const keep = new Set(s.madeIds);
  state.objects = state.objects.filter((o) => !keep.has(o.id));
  for (const clone of s.baseObjects) {
    const o = JSON.parse(JSON.stringify(clone));
    pastePointTransform(o, s.reference, s.cursor);
    state.objects.push(o);
  }
  renderCache.clear();
  schedule();
}
function restorePasteSnapshot(s) {
  restore(s.snapshot, true);
  selected = new Set(s.selected);
  history = [...s.history];
  future = [...s.future];
  tool = s.tool;
  renderCache.clear();
}
function cancelPastePlacement() {
  if (!pastePlacement) return false;
  const s = pastePlacement;
  pastePlacement = null;
  restorePasteSnapshot(s);
  message('Paste cancelled.');
  schedule();
  return true;
}
function beginPasteAtCursor() {
  const anchor = lastPointer || pasteViewportAnchor;
  if (!anchor || textEditor || document.querySelector('dialog[open]')) return false;
  const bounds = $('canvas').getBoundingClientRect();
  if (anchor.x < 0 || anchor.y < 0 || anchor.x > bounds.width || anchor.y > bounds.height)
    return false;
  const packet = readClipboard();
  if (!packet) {
    message('Nothing copied to paste.');
    return false;
  }
  if (pastePlacement) cancelPastePlacement();
  const saved = {
    snapshot: snapshot(),
    history: [...history],
    future: [...future],
    selected: [...selected],
    tool,
  };
  try {
    const result = pasteClipboard(packet),
      reference = centreTarget(result.made.map((o) => o.id));
    if (!reference) {
      restorePasteSnapshot(saved);
      message('Choose a bounded object to paste at the cursor.', true);
      return false;
    }
    pastePlacement = {
      ...saved,
      reference,
      madeIds: result.made.map((o) => o.id),
      baseObjects: result.made.map((o) => JSON.parse(JSON.stringify(o))),
    };
    movePastePlacement(anchor);
    message('Click to paste at the cursor, or press Escape to cancel.');
    schedule();
    return true;
  } catch (e) {
    if (pastePlacement) cancelPastePlacement();
    else restorePasteSnapshot(saved);
    message(e.message, true);
    return false;
  }
}
function completePastePlacement(ev) {
  if (!pastePlacement) return false;
  movePastePlacement(ev ? pointerPos(ev) : lastPointer);
  const before = pastePlacement.snapshot,
    selectedIds = [...selected];
  pastePlacement = null;
  selected = new Set(selectedIds);
  commit(before);
  message('Pasted at the cursor.');
  schedule();
  return true;
}
function duplicateSelection(ids = editTargets().map((o) => o.id)) {
  const packet = clipboardPacket(ids);
  if (!packet.objects.length) {
    message('Select objects to duplicate.');
    return false;
  }
  const result = pasteClipboard(packet);
  message(
    `Duplicate placed on top of the original${result.overlapping ? '; drag the selected copy away.' : '.'}`
  );
  return result;
}
function pasteStoredClipboard() {
  try {
    const packet = readClipboard();
    if (!packet) {
      message('Nothing copied to paste.');
      return false;
    }
    const result = pasteClipboard(packet);
    message(
      `${result.overlapping ? 'Pasted on top of the original; drag the selected copy away.' : 'Pasted the copied objects on top of their original position.'}`
    );
    return result;
  } catch (e) {
    message(e.message, true);
    return false;
  }
}
function editTargets() {
  const list = selectionUnits([...selected])
    .map((id) => objectById(id))
    .filter(Boolean);
  return list;
}
