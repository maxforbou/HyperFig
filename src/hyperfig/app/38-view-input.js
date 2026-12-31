function startMeasurementLabelDrag(ev, o) {
  if (tool !== 'select' || textEditor || ev.button !== 0) return;
  if (layerLocked(o)) return message('Layer is locked.', true);
  ev.preventDefault();
  ev.stopPropagation();
  drag = {
    kind: 'measurementLabel',
    id: o.id,
    start: pointerPos(ev),
    before: snapshot(),
    moved: false,
  };
  selected = new Set([o.id]);
  $('canvas').setPointerCapture(ev.pointerId);
}
function bindMeasurementLabel(div, o) {
  div.addEventListener('pointerdown', (ev) => {
    if (ev.button === 0 && ev.detail === 2) {
      ev.preventDefault();
      ev.stopPropagation();
      resetLabelPositions([o.id]);
      return;
    }
    startMeasurementLabelDrag(ev, o);
  });
  div.addEventListener('dblclick', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    resetLabelPositions([o.id]);
  });
  div.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    selected = new Set([o.id]);
    openContextMenu(ev.clientX, ev.clientY, [o.id]);
  });
}
function selectionModifier(ev) {
  return !!(ev.shiftKey || ev.ctrlKey || ev.metaKey);
}
function freePointIdsForSelection(id) {
  const sources = selected.has(id) ? [...selected] : [id],
    out = new Set(),
    seen = new Set();
  const visit = (oid) => {
    if (seen.has(oid)) return;
    seen.add(oid);
    const o = objectById(oid);
    if (!o || o.type === 'isometry') return;
    if (o.type === 'point' && !o.parents.length && !o.groupId) {
      out.add(oid);
      return;
    }
    for (const parent of o.parents || []) visit(parent);
  };
  for (const source of sources) visit(source);
  return [...out];
}
function staticPointRefsForSelection(id) {
  const sources = selected.has(id) ? [...selected] : [id],
    out = [],
    seen = new Set();
  const visit = (oid) => {
    if (seen.has(oid)) return;
    seen.add(oid);
    const o = objectById(oid);
    if (!o || o.type === 'isometry') return;
    for (let i = 0; i < (o.staticPoints || []).length; i++)
      if (o.staticPoints[i]) out.push({ o, index: i });
    for (const parent of o.parents || []) visit(parent);
  };
  for (const source of sources) visit(source);
  return out;
}
function writeFreePoint(point, q) {
  if (point.ideal) q = H.unit(q);
  else if (state.view.model !== 'halfplane' && H.abs(q) > 0.999999)
    q = H.scale(q, 0.999999 / H.abs(q));
  point.x = numberExpr(q.x);
  point.y = numberExpr(q.y);
  if (point.staticPoint) point.staticPoint = { x: q.x, y: q.y };
}
function textTangentAt(o) {
  if (!o || !o.pin || o.pin.kind !== 'curve') return null;
  const r = resolve(o.pin.target),
    br = r ? samplesFor(r)[0] : null;
  if (!br || br.length < 2) return null;
  const i = Math.max(
    0,
    Math.min(br.length - 2, Math.round((o.pin.t == null ? 0.5 : o.pin.t) * (br.length - 1)))
  );
  return H.unit(H.sub(br[i + 1], br[i]));
}
function startObjectLabelDrag(ev, o) {
  if (ev.currentTarget?.dataset.groupLetter || ev.target?.closest?.('[data-group-letter]')) return;
  if (tool === 'label' && ev.button === 0) {
    ev.preventDefault();
    ev.stopPropagation();
    constructionClick(ev);
    return;
  }
  if (tool !== 'select' || textEditor || ev.button !== 0) return;
  if (layerLocked(o)) return message('Layer is locked.', true);
  ev.preventDefault();
  ev.stopPropagation();
  ev.labelObjectId = o.id;
  startDrag(ev);
}
function bindObjectLabel(div, o) {
  div.addEventListener('pointerdown', (ev) => startObjectLabelDrag(ev, o));
  div.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    selected = new Set([o.id]);
    openContextMenu(ev.clientX, ev.clientY, [o.id]);
  });
}
let planeGestureHintShown = (() => {
  try {
    return localStorage.getItem('hyperfig.planeGestureHintSeen') === '1';
  } catch (e) {
    return false;
  }
})();
function perhapsShowPlaneGestureHint() {
  if (planeGestureHintShown) return;
  planeGestureHintShown = true;
  try {
    localStorage.setItem('hyperfig.planeGestureHintSeen', '1');
  } catch (e) {}
  passiveMessage('Alt+drag moves the plane hyperbolically');
}
let movePlanePointerId = null;
function clampPlaneGesturePoint(z) {
  const radius = H.abs(z);
  return radius > 0.999999 ? H.scale(z, 0.999999 / radius) : z;
}
function beginPlaneDrag(ev) {
  const p = pointerPos(ev);
  ev.preventDefault();
  lastPointer = p;
  stopCentreAnimation();
  const baseMotion = sceneMotion(),
    rawStart = rawFromScreen(p),
    startScreenRaw = clampPlaneGesturePoint(rawStart);
  autoFit = false;
  drag = {
    kind: 'recentre',
    start: p,
    baseMotion,
    inverse: ISO.inverse(baseMotion),
    startRaw: sceneInversePoint(startScreenRaw),
    startScreenRaw,
    before: snapshot(),
    moved: false,
    rotate: ev.shiftKey,
    outsideTranslation:
      !ev.shiftKey && ['disk', 'klein'].includes(state.view.model) && H.abs(rawStart) > 1,
  };
  $('canvas').setPointerCapture(ev.pointerId);
  syncMovePlaneButton();
}
function movePlaneCaptureDown(ev) {
  if (!movePlaneActive || ev.button !== 0 || spaceHeld || textEditor) return;
  ev.preventDefault();
  ev.stopPropagation();
  movePlanePointerId = ev.pointerId;
  beginPlaneDrag(ev);
}
function movePlaneCaptureEnd(ev) {
  if (ev.pointerId !== movePlanePointerId) return;
  ev.preventDefault();
  ev.stopPropagation();
  endDrag(ev);
  movePlanePointerId = null;
  syncMovePlaneButton();
}
function movePlaneCaptureDoubleClick(ev) {
  if (movePlaneActive && $('canvasWrap').contains(ev.target)) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }
}
function cancelPanForContextMenu() {
  if (drag?.kind !== 'pan' || drag.button !== 2) return;
  const pointerId = drag.pointerId;
  drag = null;
  const canvas = $('canvas');
  try {
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  } catch (e) {
    // The button may already have been released.
  }
}
function startDrag(ev) {
  if (figurePlacement && ev.button === 0) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    return;
  }
  if (pastePlacement && ev.button === 0) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    return;
  }
  if (ev.button === 2 && contextMenu) return;
  if ((tool === 'text' && !spaceHeld) || textEditor) return;
  if (tool === 'select') ev.preventDefault();
  const p = pointerPos(ev),
    z = fromScreen(p);
  lastPointer = p;
  if (ev.altKey && ev.button === 0 && !objectAtScreenPoint(p)) {
    beginPlaneDrag(ev);
    return;
  }
  if (ev.button === 1 || ev.button === 2 || spaceHeld) {
    if (spaceHeld) spaceDragged = true;
    hoverCandidate = null;
    drag = {
      kind: 'pan',
      button: ev.button,
      pointerId: ev.pointerId,
      start: p,
      view: { ...state.view },
      moved: false,
    };
    $('canvas').setPointerCapture(ev.pointerId);
    return;
  }
  if (tool !== 'select') return;
  const labelHandle = ev.target.closest && ev.target.closest('[data-label-handle]'),
    labelId = (labelHandle && labelHandle.dataset.id) || ev.labelObjectId;
  let id = labelId || pickAtScreenPoint(p),
    o = objectById(id);
  if (!id) {
    if (figureEditingGroup) finishFigurePointEdit();
    const additive = selectionModifier(ev);
    drag = {
      kind: 'marquee',
      start: p,
      current: p,
      alt: ev.altKey,
      additive,
      baseSelection: additive ? new Set(selected) : new Set(),
      moved: false,
    };
    hoverCandidate = null;
    $('canvas').setPointerCapture(ev.pointerId);
    schedule();
    return;
  }
  if (o && layerLocked(o)) return message('Layer is locked.', true);
  const additive = selectionModifier(ev),
    wanted =
      ev.altKey || figureEditingMember(id) || (o && helperPointHandleActiveFor(o))
        ? [id]
        : selectionUnits([id]),
    wasSelected = wanted.length > 0 && wanted.every((id) => selected.has(id));
  if (additive) {
    if (!wasSelected) selected = new Set([...selected, ...wanted]);
  } else if (!wasSelected) selected = new Set(wanted);
  hoverCandidate = null;
  if (!outermostGroupRoots([id]).length)
    message('Object selected. Click another object to change the selection, or drag to move it.');
  const roots =
    figureEditingMember(id) || (o && helperPointHandleActiveFor(o))
      ? []
      : outermostGroupRoots([id]);
  if (roots.length)
    message(
      ev.altKey
        ? 'Selected only this member inside ' +
            roots.map(groupName).join(', ') +
            '. Click without Alt to select the whole group.'
        : 'Selected ' + roots.map(groupName).join(', ') + '. Alt+click selects only that member.'
    );
  const base = {
    kind: 'select',
    start: p,
    last: z,
    before: snapshot(),
    moved: false,
    id,
    clickId: id,
    additive,
    wasSelected,
    initialSelection: wanted,
    helperRoots: [...helperHandleIds()],
    expandGroups: !ev.altKey && !figureEditingMember(id) && !(o && helperPointHandleActiveFor(o)),
  };
  if (labelId) {
    drag = { ...base, kind: 'label' };
    $('canvas').setPointerCapture(ev.pointerId);
    schedule();
    return;
  }
  if (o && o.groupId) {
    const controller = objectById(o.groupId);
    if (controller) {
      drag = {
        kind: 'gtri',
        id: o.id,
        start: z,
        before: snapshot(),
        moved: false,
        transform: controller.transform || gtriIdentity(),
        shift: ev.shiftKey,
        clickId: id,
        additive,
        wasSelected,
      };
      $('canvas').setPointerCapture(ev.pointerId);
      schedule();
      return;
    }
  }
  if (o && o.type === 'text') {
    drag = { ...base, text: o.id, lastTangent: textTangentAt(o) };
    $('canvas').setPointerCapture(ev.pointerId);
    schedule();
    return;
  }
  drag = {
    ...base,
    movePoints: freePointIdsForSelection(id),
    moveStaticPoints: staticPointRefsForSelection(id),
  };
  $('canvas').setPointerCapture(ev.pointerId);
  schedule();
}
function moveDrag(ev) {
  const p = pointerPos(ev);
  lastPointer = p;
  const z = fromScreen(p);
  updateCoords(p, z);
  if (!drag) {
    if (tool === 'generalizedTriangle' && gtriToolState().pendingPlacement) {
      gtriPlacementCursor = z;
      schedule();
    }
    updatePickerHover(p, 0, ev);
    return;
  }
  if (drag.kind === 'recentre') {
    // Work in screen-model coordinates (after the base motion) so that the grabbed point
    // stays under the cursor: the new motion maps the grabbed point to the cursor's point.
    const q = clampPlaneGesturePoint(rawFromScreen(p)),
      q0 = drag.startScreenRaw;
    drag.moved = drag.moved || Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 2;
    let motion;
    if (drag.outsideTranslation) {
      const scale = state.view.scale,
        dx = p.x - drag.start.x,
        dy = p.y - drag.start.y,
        length = Math.hypot(dx, dy),
        cap = Math.min(length, 0.9 * scale),
        target = length
          ? state.view.model === 'klein'
            ? H.fromKlein(H.C((dx * cap) / (length * scale), (-dy * cap) / (length * scale)))
            : H.C((dx * cap) / (length * scale), (-dy * cap) / (length * scale))
          : H.C();
      // An outside press has no meaningful grabbed disk point. Move the centre by the
      // pointer's own displacement instead of amplifying a near-boundary clamp.
      motion = diskTranslation(H.C(), target);
    } else
      motion = drag.rotate
        ? ISO.rotation(H.C(), Math.atan2(q.y, q.x) - Math.atan2(q0.y, q0.x))
        : diskTranslation(q0, q);
    state.view.motion = ISO.compose(motion, drag.baseMotion);
    renderCache.clear();
    schedule();
    return;
  }
  if (drag.kind === 'marquee') {
    drag.current = p;
    drag.moved = drag.moved || Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 2;
    const inside = marqueeObjects({ x: drag.start.x, y: drag.start.y, x2: p.x, y2: p.y }, drag.alt);
    selected = new Set([...drag.baseSelection, ...selectionUnits(inside)]);
    schedule();
    return;
  }
  if (drag.kind === 'gtri') {
    const controller = objectById(objectById(drag.id).groupId);
    if (!controller) return;
    const base = drag.transform,
      center = gtriApply(base, H.C());
    let motion;
    if (ev.shiftKey) {
      const start = H.mobiusMinus(drag.start, center),
        current = H.mobiusMinus(z, center),
        a = Math.atan2(start.y, start.x),
        b = Math.atan2(current.y, current.x);
      motion = gtriAbout(center, gtriRotate(b - a));
    } else motion = gtriTranslate(center, z);
    controller.transform = gtriCompose(motion, base);
    drag.moved = true;
    message(
      ev.shiftKey
        ? 'Rotating generalized triangle about its centre. Only the complete construction moves.'
        : 'Translating generalized triangle. Shift-drag to rotate; individual vertices are fixed.'
    );
    schedule();
    return;
  }
  if (drag.kind === 'measurementLabel') {
    const o = objectById(drag.id);
    if (!o) return;
    o.labelOffset = measurementLabelOffsetFromPoint(o, measureData(o), z);
    delete o.labelPosition;
    // Preserve the automatic placement alongside the manual offset so Reset can
    // restore it exactly after save/open, links, autosave and Undo+Redo.
    if (o.labelPlacement) o.automaticLabelPlacement = o.labelPlacement;
    delete o.labelPlacement;
    drag.moved = true;
    schedule();
    return;
  }
  if (drag.kind === 'label') {
    const o = objectById(drag.id),
      r = o && resolve(drag.id);
    if (!o || !r) return;
    const base = r.point || (r.points && centroid(r.points)) || labelPoint(r);
    if (!base) return;
    const s = toScreen(base),
      dx = p.x - s.x,
      dy = p.y - s.y;
    o.labelOffset = {
      angle: Math.atan2(dy, dx),
      dist: Math.max(6, Math.min(400, Math.hypot(dx, dy))),
    };
    drag.moved = true;
    schedule();
    return;
  }
  if (drag.kind === 'pan') {
    autoFit = false;
    drag.moved = true;
    perhapsShowPlaneGestureHint();
    const s = state.view.scale;
    state.view.cx = drag.view.cx - (p.x - drag.start.x) / s;
    state.view.cy = drag.view.cy + (p.y - drag.start.y) / s;
    clampPan();
    schedule();
    return;
  }
  if (drag.text) {
    const o = objectById(drag.text);
    if (o && o.type === 'text') {
      const now = textPosition(o),
        delta = H.sub(z, drag.last),
        q = H.add(now.point, delta);
      if (o.pin && o.pin.kind === 'point') {
        const t = resolve(o.pin.target);
        if (t && t.point) {
          const d = H.sub(q, t.point);
          o.pin.offset = { x: d.x, y: d.y };
        }
      } else if (o.pin && o.pin.kind === 'curve') {
        o.pin.offset =
          (o.pin.offset || 0) + H.dot(delta, { x: -o.lastTangent.y, y: o.lastTangent.x });
      } else {
        o.x = numberExpr(q.x);
        o.y = numberExpr(q.y);
      }
      drag.last = z;
      drag.moved = true;
      schedule();
      return;
    }
  }
  if (
    drag.id &&
    ((drag.movePoints && drag.movePoints.length) ||
      (drag.moveStaticPoints && drag.moveStaticPoints.length))
  ) {
    let delta = H.sub(z, drag.last);
    const clicked = objectById(drag.id);
    if (clicked && clicked.type === 'point' && !clicked.parents.length) {
      const q = snapPoint(z, clicked.id).z;
      delta = H.sub(q, pointValue(clicked));
    }
    for (const id of drag.movePoints || []) {
      const point = objectById(id);
      if (point) writeFreePoint(point, H.add(pointValue(point), delta));
    }
    for (const ref of drag.moveStaticPoints || []) {
      const previous = ref.o.staticPoints[ref.index];
      let q = H.add(previous, delta);
      if (state.view.model !== 'halfplane' && H.abs(q) > 0.999999)
        q = H.scale(q, 0.999999 / H.abs(q));
      ref.o.staticPoints[ref.index] = q;
    }
    drag.last = z;
    drag.moved = true;
    refreshMeasurements();
    schedule();
  }
}
function endDrag(ev) {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.kind === 'recentre') {
    moveDrag(ev);
    if (d.moved) {
      suppressRecentreClick = true;
      commit(d.before);
    }
    syncMovePlaneButton();
    schedule();
    return;
  }
  if (d.kind === 'marquee') {
    if (!d.moved) selected = new Set(d.baseSelection);
    schedule();
    return;
  }
  if ((d.id || d.kind === 'label') && d.moved) commit(d.before);
  if (d.kind === 'select' && !d.moved) {
    if (d.additive && d.wasSelected) {
      const next = new Set(selected);
      for (const id of d.expandGroups === false ? [d.clickId] : selectionUnits([d.clickId]))
        next.delete(id);
      selected = next;
    } else if (!d.additive)
      selected = new Set(
        d.initialSelection || (d.expandGroups === false ? [d.clickId] : selectionUnits([d.clickId]))
      );
  }
  schedule();
  refreshMeasurements();
}
function updateCoords(p, z) {
  const m = modelPoint(z);
  $('coords').textContent =
    state.view.model === 'disk'
      ? `z = (${m.x.toFixed(4)}, ${m.y.toFixed(4)})  |z| = ${H.abs(z).toFixed(4)}`
      : state.view.model === 'klein'
        ? `Klein k = (${m.x.toFixed(4)}, ${m.y.toFixed(4)})  |k| = ${H.abs(m).toFixed(4)}`
        : state.view.model === 'band'
          ? `band u + iv = ${m.x.toFixed(4)} + ${m.y.toFixed(4)}i`
          : `x + iy = ${m.x.toFixed(4)} + ${m.y.toFixed(4)}i`;
}
