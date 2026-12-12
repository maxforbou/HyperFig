function fitScale() {
  return Math.min(size().w, size().h) * 0.43;
}
function clampPan() {
  const s = state.view.scale,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (!Number.isFinite(s) || s <= 0) return;
  const [xmin, xmax] = viewScrollLimits('x'),
    [ymin, ymax] = viewScrollLimits('y');
  state.view.cx = clamp(state.view.cx, xmin, xmax);
  state.view.cy = clamp(state.view.cy, ymin, ymax);
}
function syncRecentre() {
  const btn = $('recentreBtn');
  if (!btn) return;
  const { w, h } = size(),
    s = state.view.scale;
  let offscreen = false;
  if (state.view.model === 'disk' || state.view.model === 'klein') {
    const c = boundaryOriginScreen();
    offscreen = c.x - s < 0 || c.x + s > w || c.y - s < 0 || c.y + s > h;
  } else if (state.view.model === 'halfplane') {
    const y = screenFromModel(H.C(0, 0)).y;
    offscreen = y < 0 || y > h;
  } else {
    const a = screenFromModel(H.C(0, -Math.PI / 2)).y,
      b = screenFromModel(H.C(0, Math.PI / 2)).y;
    offscreen = Math.min(a, b) < 0 || Math.max(a, b) > h;
  }
  const changed =
    !fittedView ||
    fittedView.model !== state.view.model ||
    Math.abs(fittedView.scale - s) > Math.max(0.01, s * 0.002) ||
    Math.abs(fittedView.cx - state.view.cx) > 0.0001 ||
    Math.abs(fittedView.cy - state.view.cy) > 0.0001;
  btn.hidden = !(offscreen || changed);
}
function zoomView(factor) {
  autoFit = false;
  const before = state.view.scale,
    base = fitScale();
  state.view.scale = Math.max(base * 0.25, Math.min(base * 40, before * factor));
  clampPan();
  schedule();
  return state.view.scale;
}
function viewScrollLimits(axis) {
  const { w, h } = size(),
    s = state.view.scale;
  if (axis === 'x')
    return state.view.model === 'disk' || state.view.model === 'klein'
      ? [-w / (2 * s) - 0.65, w / (2 * s) + 0.65]
      : [(-2 * w) / s, (2 * w) / s];
  if (state.view.model === 'disk' || state.view.model === 'klein')
    return [-h / (2 * s) - 0.65, h / (2 * s) + 0.65];
  if (state.view.model === 'halfplane') return [(-0.35 * h) / s, (0.35 * h) / s];
  return [-Math.PI / 2 - (0.35 * h) / s, Math.PI / 2 + (0.35 * h) / s];
}
function syncViewScrollbars() {
  for (const axis of ['x', 'y']) {
    const input = $('viewScroll' + axis.toUpperCase() + 'Input');
    if (!input) continue;
    const [min, max] = viewScrollLimits(axis),
      value = axis === 'x' ? state.view.cx : state.view.cy,
      portion = Math.max(0, Math.min(1, (value - min) / Math.max(1e-20, max - min)));
    input.value = String(Math.round(1000 * portion));
    if (input.parentElement)
      input.parentElement.style.setProperty('--thumb-position', portion * 100 + '%');
  }
}
function scrollViewFromInput(axis) {
  autoFit = false;
  const input = $('viewScroll' + axis.toUpperCase() + 'Input');
  if (!input) return;
  const [min, max] = viewScrollLimits(axis),
    value = min + ((max - min) * Number(input.value)) / 1000;
  if (axis === 'x') state.view.cx = Number(input.value) === 500 ? 0 : value;
  else state.view.cy = Number(input.value) === 500 ? 0 : value;
  clampPan();
  syncViewScrollbars();
  schedule();
}
function initViewScrollbar(axis) {
  const input = $('viewScroll' + axis.toUpperCase() + 'Input');
  if (!input) return;
  input.addEventListener('input', () => scrollViewFromInput(axis));
  input.addEventListener('keydown', (ev) => {
    const horizontal = axis === 'x';
    let delta = null;
    if (ev.key === 'Home') delta = -Number(input.value);
    if (ev.key === 'End') delta = 1000 - Number(input.value);
    if (ev.key === 'ArrowRight') delta = 1;
    if (ev.key === 'ArrowLeft') delta = -1;
    if (horizontal && ev.key === 'ArrowDown') delta = 1;
    if (horizontal && ev.key === 'ArrowUp') delta = -1;
    if (!horizontal && ev.key === 'ArrowDown') delta = 1;
    if (!horizontal && ev.key === 'ArrowUp') delta = -1;
    if (ev.key === 'PageDown') delta = 100;
    if (ev.key === 'PageUp') delta = -100;
    if (delta === null) return;
    ev.preventDefault();
    ev.stopPropagation();
    input.value = String(Math.max(0, Math.min(1000, Number(input.value) + delta)));
    scrollViewFromInput(axis);
  });
}
function modelOverlapsViewport() {
  const { w, h } = size();
  if (state.view.model === 'disk' || state.view.model === 'klein') {
    const c = boundaryOriginScreen(),
      r = state.view.scale;
    return c.x + r > 0 && c.x - r < w && c.y + r > 0 && c.y - r < h;
  }
  if (state.view.model === 'halfplane') {
    const y = screenFromModel(H.C(0, 0)).y;
    return y > 0 && y < h;
  }
  const a = screenFromModel(H.C(0, -Math.PI / 2)).y,
    b = screenFromModel(H.C(0, Math.PI / 2)).y;
  return Math.max(a, b) > 0 && Math.min(a, b) < h;
}
function wheel(ev) {
  ev.preventDefault();
  autoFit = false;
  const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? size().h : 1,
    small = (value) => Math.sign(value) * Math.min(Math.abs(value), 56),
    dx = small((ev.deltaX || 0) * unit),
    dy = small((ev.deltaY || 0) * unit),
    p = pointerPos(ev),
    { w, h } = size();
  if (ev.ctrlKey || ev.metaKey) {
    const before = state.view.scale,
      factor = Math.exp(-dy * 0.0008),
      base = fitScale(),
      after = Math.max(base * 0.25, Math.min(base * 40, before * factor)),
      world = H.C((p.x - w / 2) / before + state.view.cx, (h / 2 - p.y) / before + state.view.cy);
    state.view.scale = after;
    state.view.cx = world.x - (p.x - w / 2) / after;
    state.view.cy = world.y - (h / 2 - p.y) / after;
  } else {
    const sx = ev.shiftKey && !dx ? dy : dx,
      sy = ev.shiftKey ? 0 : dy;
    // Scrolling right (positive deltaX) moves the view right, so the figure moves left.
    state.view.cx += sx / state.view.scale;
    state.view.cy -= sy / state.view.scale;
  }
  if (!(ev.ctrlKey || ev.metaKey) || !modelOverlapsViewport()) clampPan();
  schedule();
}
// A label's content for TeX: $...$ when it has it; else a bare control word (\alpha) is a formula; else a short, simple
// label (A_1, D') reads as maths, as it always has; anything else with spaces or punctuation is text.
