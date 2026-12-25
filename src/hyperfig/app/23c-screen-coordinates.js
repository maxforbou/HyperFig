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
