const TOOL_HINT = {
  measure: 'Choose length, angle, area, point–geodesic or geodesic–geodesic in Tool options.',
};
let interactionMessage = false;
const IS_MAC_PLATFORM = (() => {
  try {
    const nav = globalThis.navigator || {},
      platform = String(nav.userAgentData?.platform || nav.platform || nav.userAgent || 'Android');
    return /Mac|iPhone|iPad/i.test(platform);
  } catch (e) {
    return false;
  }
})();
function shortcutChord(input, mac) {
  if (!mac) return String(input);
  const parts = String(input).split('+'),
    last = parts.pop(),
    names = { Control: '⌃', Ctrl: '⌘', Cmd: '⌘', Alt: '⌥', Option: '⌥', Shift: '⇧', Command: '⌘' },
    order = { Control: 1, Alt: 2, Option: 2, Shift: 3, Ctrl: 4, Cmd: 4, Command: 4 },
    glyphs = [];
  for (const part of parts) {
    if (!names[part]) return String(input);
    glyphs.push([order[part], names[part]]);
  }
  const key = last.replace(/^-?(drag|click)$/, '-$1').replace(/^-?wheel$/, '-scroll');
  return (
    glyphs
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1])
      .join('') + key
  );
}
function formatShortcut(input, mac = IS_MAC_PLATFORM) {
  const text = String(input);
  if (!mac) return text;
  if (text === 'Ctrl+Shift+Z / Ctrl+Y' || text === 'Ctrl+Y' || text === 'Ctrl+Shift+Z')
    return '⇧⌘Z';
  if (text === 'Home') return 'Fn←';
  return shortcutChord(text, true);
}
function shortcutText(text) {
  if (!IS_MAC_PLATFORM) return String(text);
  if (text === 'Ctrl+Shift+Z / Ctrl+Y') return '⇧⌘Z';
  return String(text)
    .replace(
      /(?:Ctrl|Control|Cmd|Command|Alt|Option)(?:\+(?:Shift|Ctrl|Control|Cmd|Command|Alt|Option|-?(?:[A-Za-z0-9]+|\[|\])))+/g,
      (x) => formatShortcut(x)
    )
    .replace(/\bAlt\b/g, '⌥');
}
function formatShortcutLabels(root = document) {
  for (const el of root.querySelectorAll(
    '[title],[aria-label],[data-description],[data-tip],[data-shortcut],.shortcut'
  )) {
    for (const attr of ['title', 'aria-label', 'data-description', 'data-tip', 'data-shortcut'])
      if (el.hasAttribute(attr)) el.setAttribute(attr, shortcutText(el.getAttribute(attr)));
    if (el.classList.contains('shortcut')) el.textContent = shortcutText(el.textContent);
  }
}
function toolInstruction(text, error = false) {
  text = shortcutText(text);
  const host = $('toolInstruction');
  if (!host) return;
  host.textContent = String(text || '');
  host.title = String(text || '');
  host.classList.toggle('error', !!error);
  host.dataset.error = error ? 'true' : 'false';
  interactionMessage = true;
}
function passiveMessage(text) {
  const host = $('message');
  if (!host) return;
  host.textContent = shortcutText(text);
  host.classList.remove('error');
}
function statusHint(t) {
  toolInstruction(t);
}
// New measurements follow the persistent figure-visibility default. They are selected in the Measurements tab.
// The name is shown with the measurement annotation; the name toggle clears it.
function addMeasurement(parents, mode, options = {}) {
  const before = snapshot(),
    ordered =
      parents.length >= 3 &&
      measureKind(
        parents.map((id) => resolve(id)),
        mode
      ) === 'angle',
    o = newObject('measure', {
      parents,
      mode,
      show: appSettings.showNewMeasurements,
      annotateName: true,
      style: 'measurement',
      ...(ordered ? { angleOrder: 'ccw' } : {}),
      ...options,
    }),
    d = measureData(o);
  if (d.kind === 'unsupported') {
    state.objects = state.objects.filter((x) => x.id !== o.id);
    message('Measured: this selection cannot be measured.', true);
    schedule();
    return null;
  }
  selected = new Set([o.id]);
  commit(before);
  showTab('measurements');
  lastSelectionForTab = o.id;
  message(measureText(o, d));
  return o;
}
// The one picking rule for every tool that picks an object from a click: a point within the pick tolerance wins,
// then the nearest curve (a hit stroke within reach, else the nearest drawn path), then a polygon's interior.
// Picking from the pixels the browser reports is not enough — a point sits on top of its geodesics, and the DOM
// target at a vertex is whichever path happens to be drawn last.
function pickAtScreenPoint(p) {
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
    if (!o || o.type !== 'polygon') continue;
    const r = resolve(id);
    if (!r || !r.points) continue;
    if (pointInDrawnPolygon(p, r.points.map(toScreen))) return id;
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
      if (o.type === 'polygon' && r.points && pointInDrawnPolygon(p, r.points.map(toScreen))) {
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
function measureClick(ev) {
  reconcileMeasurementPicks();
  if (measureAnglePolygonId && measurePlan() === 'angle') {
    const polygon = objectById(measureAnglePolygonId),
      // The polygon's broad SVG hit path covers its vertices, so use the geometric point priority instead.
      vertexId = polygonVertexAtEvent(polygon, ev);
    if (vertexId) {
      if (addPolygonVertexAngle(polygon.id, vertexId)) {
        keepPolygonForNextAngle(polygon.id);
        return;
      }
    }
    const picked = pickFromEvent(ev),
      point = objectById(picked.id);
    if (!point) {
      steps = [];
      stopRepeatedPolygonAngle();
      return message('Choose a new polygon or a point for a new angle.');
    }
    if (point.type !== 'point')
      return message(
        'Choose a vertex of this polygon, or click elsewhere to start a new angle.',
        true
      );
    if (addPolygonVertexAngle(polygon.id, picked.id)) {
      keepPolygonForNextAngle(polygon.id);
      return;
    }
  }
  const picked = pickFromEvent(ev);
  const id = picked.id;
  const o = objectById(id);
  if (!o) return message('Choose an object for measurement.', true);
  const mode = measurePlan(),
    kindOf = (x) => {
      const r = resolve(x);
      if (!r || r.kind === 'error') return 'error';
      if (r.kind === 'point') return 'point';
      if (r.kind === 'polygon') return 'polygon';
      if (r.kind === 'geodesic') return 'geodesic';
      if (r.geo || r.circle || r.hypercycle || r.horocycle || r.kind === 'commonPerp')
        return 'curve';
      return 'other';
    };
  const kind = kindOf(id);
  const reset = (msg) => {
    if (msg) message(msg, true);
    steps = [];
    schedule();
  };
  if (mode === 'length') {
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Length: choose a segment (a geodesic) to measure.');
    addMeasurement([id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'area') {
    if (kind !== 'polygon') return reset('Area: choose a polygon.');
    addMeasurement([id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'angle') {
    if (!steps.length) {
      if (kind === 'polygon') {
        steps.push(id);
        statusHint('Choose a vertex of this polygon.');
        return;
      }
      if (kind !== 'point')
        return reset(
          'Angle: choose a point on one ray, the vertex, then a point on the other ray. Or choose a polygon.'
        );
      steps.push(id);
      statusHint(
        'Choose the vertex, then a point on the other ray or two curves, counterclockwise from the first choice.'
      );
      return;
    }
    if (steps.length === 1 && objectById(steps[0])?.type === 'polygon') {
      if (kind !== 'point') {
        steps = [];
        stopRepeatedPolygonAngle();
        return reset('Choose the polygon vertex whose interior angle you want.');
      }
      addPolygonVertexAngle(steps[0], id);
      steps = [];
      return;
    }
    if (kind === 'polygon') {
      addPolygonVertexAngle(id, steps[0]);
      steps = [];
      return;
    }
    if (kind === 'point') {
      steps.push(id);
      if (steps.length === 2 && steps.every((id) => resolve(id).kind === 'point')) {
        statusHint(
          'Choose a point on the other ray to complete the angle counterclockwise from the first choice.'
        );
        return;
      }
      addMeasurement([...steps], 'angle');
      steps = [];
      statusHint('Angle measured.');
      schedule();
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Angle: choose the other point, or two curves through the vertex.');
    if (steps.length === 2 && steps.every((id) => resolve(id)?.kind === 'point'))
      return reset('Choose a point on the other ray, not a curve.');
    if (steps.length === 1 && objectById(steps[0])?.type === 'point') {
      steps.push(id);
      statusHint(
        'Choose the second curve through the vertex, counterclockwise from the first choice.'
      );
      schedule();
      return;
    }
    steps.push(id);
    addMeasurement([...steps], 'angle');
    steps = [];
    statusHint('Angle measured.');
    schedule();
    return;
  }
  if (mode === 'pointGeo') {
    if (!steps.length) {
      if (kind !== 'point') return reset('Point to geodesic: choose the point first.');
      statusHint('Now choose the geodesic.');
      steps.push(id);
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Point to geodesic: now choose a geodesic.');
    addMeasurement([steps[0], id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'geoGeo') {
    if (!steps.length) {
      if (kind !== 'geodesic' && kind !== 'curve')
        return reset('Geodesic to geodesic: choose the first geodesic.');
      statusHint('Now choose the second geodesic.');
      steps.push(id);
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Geodesic to geodesic: now choose the second geodesic.');
    addMeasurement([steps[0], id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  // automatic: two points -> their distance; a polygon -> area, perimeter and angle sum; two curves through a
  // chosen vertex -> their angle; two geodesics -> their angle or distance; a point and a geodesic -> their distance.
  // A click on the figure's fill or edge is already turned into the polygon above; a point pick is a point.
  if (kind === 'polygon') {
    // picking the same polygon again (or a polygon it already measured) must not make a second identical measurement
    const same = state.objects.find(
      (x) => x.type === 'measure' && x.parents.length === 1 && x.parents[0] === id
    );
    if (same) {
      selected = new Set([same.id]);
      showTab('measurements');
      steps = [];
      statusHint('That polygon is already measured: its row is selected.');
      schedule();
      return;
    }
    addMeasurement([id], 'auto');
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (kind === 'point') {
    if (!steps.length) {
      statusHint('Point A chosen: choose a second point for the distance.');
      steps.push(id);
      return;
    }
    const first = objectById(steps[0]),
      firstKind = first && kindOf(first.id);
    if (firstKind === 'point') {
      steps.push(id);
      if (steps.length === 2) {
        statusHint(
          'Click a third point for the angle at the second, or press Enter for the distance'
        );
        schedule();
        return;
      }
      addMeasurement([...steps], 'angle');
      steps = [];
      statusHint('Angle measured.');
      schedule();
      return;
    }
    if (firstKind === 'geodesic' || firstKind === 'curve') {
      addMeasurement([steps[0], id], 'auto');
      steps = [];
      statusHint('Measured.');
      schedule();
      return;
    }
    return reset('Choose a second point for the distance, or a geodesic for the angle.');
  }
  if (kind === 'geodesic' || kind === 'curve') {
    // Nothing picked yet: this click may be the start of an angle or distance, or the segment's own length. The
    // next click decides; a second click on the same segment measures it.
    if (!steps.length) {
      pendingSegment = id;
      statusHint(
        'Segment chosen: click another geodesic for the angle or distance, or it again for its length.'
      );
      steps.push(id);
      return;
    }
    if (steps.length === 1 && steps[0] === id) {
      addMeasurement([id], 'auto');
      steps = [];
      pendingSegment = null;
      statusHint('Length measured.');
      schedule();
      return;
    }
    const first = objectById(steps[0]),
      firstKind = first && kindOf(first.id);
    if (firstKind === 'point') {
      addMeasurement([steps[0], id], 'auto');
      steps = [];
      statusHint('Distance measured.');
      schedule();
      return;
    }
    if (firstKind !== 'geodesic' && firstKind !== 'curve')
      return reset('That first object cannot be measured with a geodesic.');
    // a geodesic and a point on it: the angle there; two geodesics: their angle if they meet, else the distance
    const a = resolve(steps[0]),
      b = resolve(id);
    // They meet -> the angle at the meeting point; disjoint -> the distance (section 5).
    const meet = a.geo && b.geo ? H.commonPerpendicular(a.geo, b.geo).kind : null;
    addMeasurement([steps[0], id], meet === 'intersecting' ? 'angle' : 'auto');
    steps = [];
    pendingSegment = null;
    statusHint('Measured.');
    schedule();
    return;
  }
  reset(
    'This selection cannot be measured: two points (distance), a segment (length), a polygon (area), a point and a geodesic, or two geodesics.'
  );
}
// A measure whose parents exist as objects but cannot be measured together reports that, rather than failing with a
// property error half way through the arithmetic.
// What the figure shows for a measurement: its annotation when shown, nothing when hidden.
function measureResult(o) {
  if (o.type === 'measure' && !o.show) return null;
  const d = measureData(o);
  if (d.kind === 'unsupported')
    return { kind: 'measure', text: 'Measure: unsupported selection', point: H.C(0, 0) };
  // `text` (plain, as the rows show it) is what an export writes; the figure's typeset form comes from `tex`
  return {
    kind: 'measure',
    text: o.annotateName
      ? measureText(o, d)
      : annotationText(
          null,
          d.kind,
          d.value,
          state.decimals,
          null,
          state.angleUnit,
          labelDisplay(o)
        ).text || fmt(d.value),
    tex: annotationText(
      o,
      d.kind,
      d.value,
      state.decimals,
      annotationLabelsForMeasurement(o),
      state.angleUnit,
      labelDisplay(o)
    ).tex,
    point: d.anchor || H.C(),
    data: d,
  };
}
function curveTangent(r, p) {
  if (r.geo) {
    const samples = H.sampleGeodesic(r.geo),
      i = nearestIndex(samples, p),
      toward = samples[Math.min(samples.length - 1, i + 1)];
    return H.tangentAt(r.geo, p, toward);
  }
  const s = samplesFor(r)[0],
    i = nearestIndex(s, p);
  return H.unit(H.sub(s[Math.min(s.length - 1, i + 1)], s[Math.max(0, i - 1)]));
}
function centroid(a) {
  return a.length ? H.scale(a.reduce(H.add, H.C()), 1 / a.length) : H.C();
}
function fmt(n) {
  return Number.isFinite(n) ? n.toFixed(state.decimals) : String(n);
}
function message(s, error = false) {
  toolInstruction(s, error);
}
let canvasSizeCache = null,
  canvasRenderDepth = 0;
function invalidateCanvasSize() {
  canvasSizeCache = null;
}
function size() {
  if (!canvasRenderDepth) invalidateCanvasSize();
  if (!canvasSizeCache) {
    const r = $('canvas').getBoundingClientRect();
    // Screen conversion is frequent inside render loops. Cache both dimensions and
    // origin until ResizeObserver (or the next render) invalidates this frame's box.
    canvasSizeCache = {
      w: Math.max(1, r.width),
      h: Math.max(1, r.height),
      left: r.left,
      top: r.top,
    };
  }
  return canvasSizeCache;
}
function stopCentreAnimation() {
  if (centreAnimation) cancelAnimationFrame(centreAnimation);
  centreAnimation = 0;
  centreSession++;
}
function centreTarget(ids) {
  const points = [];
  for (const id of selectionUnits(ids)) {
    const o = objectById(id);
    if (!o || o.type === 'isometry') continue;
    const r = resolve(id);
    if (!r) continue;
    let p =
      r.point ||
      (r.from && r.to && H.lerp(r.from, r.to, 0.5)) ||
      (r.points && centroid(r.points.filter((z) => H.abs(z) < 1 - 1e-7))) ||
      (r.circle && r.circle.center);
    if (!p && r.geo) p = H.pointToGeodesic(H.C(), r.geo).foot;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && H.abs(p) < 1 - 1e-7) points.push(p);
  }
  return points.length ? centroid(points) : null;
}
function centreOnPoint(z, animate = true, confirmation = 'Centred on selection.') {
  stopCentreAnimation();
  const before = snapshot(),
    base = sceneMotion(),
    target = sceneMotionPoint(z);
  if (H.abs(target) < 1e-10) {
    message('Already centred.');
    return false;
  }
  autoFit = false;
  const place = (q) => {
    state.view.motion = ISO.compose(diskTranslation(target, q), base);
    renderCache.clear();
    syncRecentre();
    schedule();
  };
  if (!animate) {
    place(H.C());
    commit(before);
    passiveMessage(confirmation);
    return true;
  }
  const geo = H.geodesicFromPoints(target, H.C()),
    started = performance.now(),
    token = ++centreSession;
  const step = (now) => {
    if (token !== centreSession) return;
    const t = Math.max(0, Math.min(1, (now - started) / 300)),
      path = H.geodesicSegmentSamples(geo, target, H.C(), 24),
      q = path[Math.round((1 - (1 - t) * (1 - t)) * 24)];
    place(q);
    if (t >= 1) {
      centreAnimation = 0;
      place(H.C());
      commit(before);
      passiveMessage(confirmation);
    } else centreAnimation = requestAnimationFrame(step);
  };
  centreAnimation = requestAnimationFrame(step);
  setTimeout(() => {
    if (token === centreSession && centreAnimation) {
      cancelAnimationFrame(centreAnimation);
      step(performance.now());
    }
  }, 350);
  return true;
}
function centreOnIds(ids, animate = true) {
  const raw = centreTarget(ids);
  if (!raw) {
    message('Select a point or object to centre on.', true);
    return false;
  }
  return centreOnPoint(raw, animate);
}
function centreOnSelection() {
  return centreOnIds([...selected]);
}
function centreOnCursor() {
  if (!lastPointer || textEditor || document.querySelector('dialog[open]')) return false;
  invalidateCanvasSize();
  const r = $('canvas').getBoundingClientRect();
  if (lastPointer.x < 0 || lastPointer.y < 0 || lastPointer.x > r.width || lastPointer.y > r.height)
    return false;
  const z = fromScreen(lastPointer);
  if (!Number.isFinite(z.x) || !Number.isFinite(z.y) || H.abs(z) >= 1 - 1e-7) {
    message('Choose a point inside the boundary to centre on.', true);
    return false;
  }
  centreOnPoint(z, true, 'Centred on the cursor.');
  return true;
}
function fitView() {
  const { w, h } = size();
  if (w < 2 || h < 2) return false;
  autoFit = true;
  if (state.view.model === 'band') {
    const points = [];
    for (const o of state.objects) {
      if (!o.visible || !layerOK(o)) continue;
      const r = worldResult(resolve(o.id));
      if (!r) continue;
      for (const branch of samplesFor(r))
        for (const z of branch) {
          const p = H.band(z);
          if (Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 5) points.push(p);
        }
    }
    let xmin = -2,
      xmax = 2,
      ymin = -Math.PI / 2,
      ymax = Math.PI / 2;
    if (points.length) {
      xmin = Math.min(...points.map((p) => p.x));
      xmax = Math.max(...points.map((p) => p.x));
      ymin = Math.min(...points.map((p) => p.y));
      ymax = Math.max(...points.map((p) => p.y));
    }
    state.view.cx = (xmin + xmax) / 2;
    state.view.cy = (ymin + ymax) / 2;
    state.view.scale = Math.min(w / Math.max(xmax - xmin, 4), h / Math.PI) * 0.78;
  } else if (state.view.model === 'disk' || state.view.model === 'klein') {
    state.view.cx = 0;
    state.view.cy = 0;
    state.view.scale = Math.min(w, h) * 0.43;
  } else {
    const points = [];
    for (const o of state.objects) {
      if (!o.visible || !layerOK(o)) continue;
      const r = worldResult(resolve(o.id));
      if (!r || r.kind === 'error') continue;
      for (const branch of samplesFor(r))
        for (const z of branch) {
          if (H.abs(z) < 1 - 1e-9) {
            const p = H.uhp(z);
            if (Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > 1e-3) points.push(p);
          }
        }
    }
    let xmin = -2,
      xmax = 2,
      ymin = 0,
      ymax = 3;
    if (points.length) {
      xmin = Math.min(...points.map((p) => p.x));
      xmax = Math.max(...points.map((p) => p.x));
      ymin = Math.max(1e-3, Math.min(...points.map((p) => p.y)));
      ymax = Math.max(...points.map((p) => p.y));
    }
    const cx = (xmin + xmax) / 2,
      cy = (ymin + ymax) / 2,
      spanX = Math.max(xmax - xmin, 1),
      spanY = Math.max(ymax - ymin, 1);
    state.view.cx = cx;
    state.view.cy = cy;
    state.view.scale = Math.min(w / spanX, h / spanY) * 0.78;
  }
  fittedView = { ...state.view };
  syncRecentre();
  schedule();
  return true;
}
function maintainFit() {
  invalidateCanvasSize();
  const { w, h } = size();
  if (w < 2 || h < 2) return;
  const changed = w !== lastSize.w || h !== lastSize.h;
  lastSize = { w, h };
  if (autoFit && changed) fitView();
  else {
    clampPan();
    schedule();
  }
  if (lastPointer && toolNeedsPointInput()) updatePickerHover(lastPointer);
}
function chartPoint(z) {
  return state.view.model === 'disk'
    ? z
    : state.view.model === 'klein'
      ? H.klein(z)
      : state.view.model === 'band'
        ? H.band(z)
        : H.uhp(z);
}
function sceneMotion() {
  return state.view.motion || ISO.identity();
}
function diskTranslation(a, b) {
  const t = gtriTranslate(a, b);
  return ISO.make(t.a, t.b);
}
function sceneMotionPoint(z) {
  return state.view.motion ? ISO.apply(state.view.motion, z) : z;
}
function sceneInversePoint(z) {
  return state.view.motion ? ISO.apply(ISO.inverse(state.view.motion), z) : z;
}
function modelPoint(z) {
  return chartPoint(sceneMotionPoint(z));
}
function worldResult(r) {
  return r && state.view.motion ? transformResult(r, sceneMotionPoint) : r;
}
function diskPoint(z) {
  return state.view.model === 'disk'
    ? z
    : state.view.model === 'klein'
      ? H.fromKlein(z)
      : state.view.model === 'band'
        ? H.fromBand(z)
        : H.fromUhp(z);
}
function screenFromModel(p) {
  const { w, h } = size(),
    s = state.view.scale;
  return { x: w / 2 + (p.x - state.view.cx) * s, y: h / 2 - (p.y - state.view.cy) * s };
}
function toScreen(z) {
  return screenFromModel(modelPoint(z));
}
function boundaryOriginScreen() {
  return screenFromModel(chartPoint(H.C()));
}
function rawFromScreen(p) {
  const { w, h } = size(),
    s = state.view.scale,
    q = H.C((p.x - w / 2) / s + state.view.cx, (h / 2 - p.y) / s + state.view.cy);
  return diskPoint(q);
}
function fromScreen(p) {
  return sceneInversePoint(rawFromScreen(p));
}
