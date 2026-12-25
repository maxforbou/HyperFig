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
