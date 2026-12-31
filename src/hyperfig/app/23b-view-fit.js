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
function halfplaneFiniteAnchors() {
  const anchors = [];
  for (const o of state.objects) {
    if (!o.visible || !layerOK(o)) continue;
    const r = worldResult(resolve(o.id));
    if (!r || r.kind === 'error') continue;
    const candidates = [
      r.point,
      ...(r.points || []),
      ...(r.geo?.endpoints || []),
      r.circle?.center,
      ...(r.feet || []),
    ];
    for (const z of candidates) {
      if (!z || H.abs(z) >= 1 - 1e-9) continue;
      const p = H.uhp(z);
      if (Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > 1e-3) anchors.push(p);
    }
  }
  return anchors;
}
function halfplaneFiniteHeightCap() {
  const anchors = halfplaneFiniteAnchors(),
    xs = anchors.map((p) => p.x),
    span = anchors.length ? Math.max(...xs) - Math.min(...xs) : 1,
    height = anchors.length ? Math.max(...anchors.map((p) => p.y)) : 1;
  return Math.max(3, 4 * height, 2 * Math.max(1, span));
}
function halfplaneFiniteHorizontalBounds() {
  const anchors = halfplaneFiniteAnchors(),
    xs = anchors.map((p) => p.x),
    margin = Math.max(2, anchors.length ? Math.max(...xs) - Math.min(...xs) : 1);
  return {
    min: anchors.length ? Math.min(...xs) - margin : -2,
    max: anchors.length ? Math.max(...xs) + margin : 2,
  };
}
function fitHalfplaneWithIdeal(w, h) {
  const points = [],
    anchors = halfplaneFiniteAnchors(),
    heightCap = halfplaneFiniteHeightCap();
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
  points.push(...anchors);
  if (points.some((p) => p.y > heightCap))
    for (let i = points.length - 1; i >= 0; i--) if (points[i].y > heightCap) points.splice(i, 1);
  if (!points.length) points.push(...anchors);
  let xmin = -2,
    xmax = 2,
    ymin = 0,
    ymax = 3;
  if (points.length) {
    xmin = Math.min(...points.map((p) => p.x));
    xmax = Math.max(...points.map((p) => p.x));
    ymin = Math.min(0, ...points.map((p) => p.y));
    ymax = Math.max(...points.map((p) => p.y));
  }
  const cx = (xmin + xmax) / 2,
    cy = (ymin + ymax) / 2,
    spanX = Math.max(xmax - xmin, 1),
    spanY = Math.max(ymax - ymin, 1);
  state.view.cx = cx;
  state.view.cy = cy;
  state.view.scale = Math.min(w / spanX, h / spanY) * 0.78;
  fittedView = { ...state.view };
  syncRecentre();
  schedule();
  return true;
}
function fitView() {
  const { w, h } = size();
  if (w < 2 || h < 2) return false;
  autoFit = true;
  if (state.view.model === 'band') {
    const points = [],
      lonePoints = [];
    for (const o of state.objects) {
      if (!o.visible || !layerOK(o)) continue;
      const r = worldResult(resolve(o.id));
      if (!r) continue;
      for (const branch of samplesFor(r))
        for (const z of branch) {
          const p = H.band(z);
          if (Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 5) points.push(p);
        }
      if (r.point && H.abs(r.point) < 1 - 1e-9) {
        const p = H.band(r.point);
        if (Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 5) lonePoints.push(p);
      }
    }
    if (!points.length) points.push({ x: -2, y: 0 }, { x: 2, y: 0 });
    points.push(...lonePoints);
    let xmin = -2,
      xmax = 2,
      ymin = -Math.PI / 2,
      ymax = Math.PI / 2;
    if (points.length) {
      xmin = Math.min(...points.map((p) => p.x));
      xmax = Math.max(...points.map((p) => p.x));
      ymin = Math.min(ymin, ...points.map((p) => p.y));
      ymax = Math.max(ymax, ...points.map((p) => p.y));
    }
    state.view.cx = (xmin + xmax) / 2;
    state.view.cy = (ymin + ymax) / 2;
    state.view.scale = Math.min(w / Math.max(xmax - xmin, 4), h / Math.PI) * 0.78;
  } else if (state.view.model === 'disk' || state.view.model === 'klein') {
    state.view.cx = 0;
    state.view.cy = 0;
    state.view.scale = Math.min(w, h) * 0.43;
  } else {
    const hasIdealGeodesic = state.objects.some((o) => {
      if (!o.visible || !layerOK(o)) return false;
      const r = worldResult(resolve(o.id));
      return r?.kind === 'geodesic' && [r.from, r.to].some((z) => z && H.abs(z) >= 1 - 1e-9);
    });
    if (hasIdealGeodesic) return fitHalfplaneWithIdeal(w, h);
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
    if (!points.length) points.push({ x: -2, y: 0 }, { x: 2, y: 3 });
    points.push(...halfplaneFiniteAnchors());
    let xmin = -2,
      xmax = 2,
      ymin = 0,
      ymax = 3;
    if (points.length) {
      xmin = Math.min(...points.map((p) => p.x));
      xmax = Math.max(...points.map((p) => p.x));
      ymin = Math.min(0, ...points.map((p) => p.y));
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
