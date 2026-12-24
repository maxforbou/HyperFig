function clonePreset(name) {
  const p = STYLE_PRESETS[name] || STYLE_PRESETS.paper;
  return JSON.parse(
    JSON.stringify({
      preset: STYLE_PRESETS[name] ? name : 'paper',
      label: p.label,
      palette: p.palette,
      styles: p.styles,
    })
  );
}
const APP_SETTINGS_KEY = 'hyperfig.settings.v1';
function defaultAppSettings() {
  return {
    model: 'disk',
    theme: 'system',
    angleUnit: 'radians',
    decimals: 2,
    snap: true,
    autosave: true,
    showNewMeasurements: true,
    helperPoints: 'hidden',
    style: {
      pointSize: 2.5,
      pointShape: 'disk',
      width: 0.6,
      labelSize: 13,
      main: 'black',
      accent: 'black',
      measure: 'black',
    },
    latex: { preamble: '', macros: '' },
    export: {
      output: 'standalone',
      macros: 'inline',
      size: 'natural',
      width: '0.6\\textwidth',
      boundary: true,
      margin: '2mm',
      svgMarginPx: (96 / 25.4) * 2,
    },
  };
}
function readAppSettings() {
  const base = defaultAppSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(APP_SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object')
      return {
        ...base,
        ...saved,
        style: { ...base.style, ...(saved.style || {}) },
        latex: { ...base.latex, ...(saved.latex || {}) },
        export: { ...base.export, ...(saved.export || {}) },
      };
  } catch (e) {}
  return base;
}
let appSettings = readAppSettings();
function saveAppSettings() {
  try {
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(appSettings));
    return true;
  } catch (e) {
    message('Could not save settings in this browser.', true);
    return false;
  }
}
function stylesForNewFigure() {
  const out = clonePreset(DEFAULT_NEW_SCENE_PRESET),
    s = appSettings.style;
  for (const key of ['main', 'accent', 'measure'])
    Object.assign(out.styles[key], {
      width: s.width,
      pointSize: s.pointSize,
      pointShape: s.pointShape,
      labelSize: s.labelSize,
      color: s[key],
    });
  return out;
}
function latexKatexMacros(source) {
  const out = {},
    warnings = [];
  for (const raw of String(source || '').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('%')) continue;
    let m =
      /^\\(?:re)?newcommand\{\\([A-Za-z]+)\}(\s*(?:\[\d+\])?(?:\[[^\]]*\]))?\s*\{([\s\S]*)\}$/.exec(
        line
      );
    if (m) {
      out['\\' + m[1]] = m[3];
      continue;
    }
    m = /^\\DeclareMathOperator\{\\([A-Za-z]+)\}\s*\{([\s\S]*)\}$/.exec(line);
    if (m) {
      out['\\' + m[1]] = '\\operatorname{' + m[2] + '}';
      continue;
    }
    m = /^\\def\\([A-Za-z]+)((?:#\d)*)?\s*\{([\s\S]*)\}$/.exec(line);
    if (m) {
      out['\\' + m[1]] = m[3];
      continue;
    }
    warnings.push(line);
  }
  return { macros: out, warnings };
}
function currentLatex() {
  return state.latex && typeof state.latex === 'object'
    ? state.latex
    : { preamble: '', macros: '' };
}
function latexExtra(latex, key) {
  const value = latex && latex[key];
  return typeof value === 'string' && value.trim() ? value.trim() + '\n' : '';
}
function latexMacroSource(latex = currentLatex()) {
  return latex && typeof latex.macros === 'string' ? latex.macros : '';
}
function preferredAngleUnit() {
  try {
    const unit = localStorage.getItem('hyperfig.angleUnit');
    if (ANGLE_UNITS.includes(unit)) return unit;
  } catch (e) {}
  return 'radians';
}
function preferredTheme() {
  try {
    const t = localStorage.getItem('hyperfig.theme');
    if (t === 'dark' || t === 'light') return t;
  } catch (e) {}
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}
function initialState() {
  return {
    version: 1,
    orientedGeodesics: true,
    name: 'Untitled',
    objects: [],
    parameters: [],
    nextId: 1,
    activeLayer: 'Layer 1',
    layers: [{ name: 'Layer 1', visible: true, locked: false }],
    styles: stylesForNewFigure(),
    view: { model: appSettings.model, cx: 0, cy: 0, scale: 300 },
    grid: 'none',
    gridStep: 0.25,
    snap: appSettings.snap,
    angleSnap: 0,
    decimals: appSettings.decimals,
    angleUnit: appSettings.angleUnit,
    theme: appSettings.theme === 'system' ? preferredTheme() : appSettings.theme,
    valueLabels: 'exact',
    latex: { preamble: appSettings.latex.preamble, macros: appSettings.latex.macros },
  };
}
let fittedView = null,
  spaceHeld = false,
  spaceDragged = false,
  suppressRecentreClick = false,
  centreAnimation = 0,
  centreSession = 0;
let state = initialState(),
  activeTab = 'layers',
  autoFit = true,
  lastSize = { w: 0, h: 0 },
  tool = 'select',
  steps = [],
  selected = new Set(),
  history = [],
  future = [],
  drag = null,
  raf = 0,
  renderCache = new Map(),
  screenPaths = new Map(),
  lastPointer = null,
  viewScreen = { w: 0, h: 0, left: 0, top: 0 };
let nudgeBurst = null,
  nudgeBurstTimer = 0;
// Monotonic identity of an actual history change, independent of the 100-entry cap.
let historyRevision = 0;
const objectById = (id) => state.objects.find((o) => o.id === id);
const val = (e) => H.evalExpr(e, parameterValues()),
  numberExpr = (n) => H.Num(Number(n));
const MEASUREMENT_LABEL_POSITIONS_KEY = 'hyperfig.measurementLabelPositions';
// Keep a browser-local copy of the current scene's custom measurement anchors. Scene JSON remains authoritative:
// loading a legacy scene clears this map rather than applying positions from an unrelated previous scene.
function saveMeasurementLabelPositions() {
  const positions = {};
  for (const o of state.objects)
    if (o.type === 'measure' && o.labelOffset) positions[o.id] = { ...o.labelOffset };
  try {
    localStorage.setItem(MEASUREMENT_LABEL_POSITIONS_KEY, JSON.stringify(positions));
  } catch (e) {}
}
// Passive serialization, including autosave, must not commit an in-flight nudge burst.
function saveText() {
  return JSON.stringify({ ...state, format: 'HyperFig', dirty: !!state.dirty }, null, 2);
}
// Undo/history compare a scene without the presentation-only dirty flag or the file name.
function snapshot() {
  const { dirty: _dirty, name: _name, ...scene } = state;
  return JSON.stringify(scene);
}
function finishNudgeBurst() {
  if (!nudgeBurst) return false;
  clearTimeout(nudgeBurstTimer);
  nudgeBurstTimer = 0;
  const burst = nudgeBurst,
    unchanged = burst.before === snapshot();
  nudgeBurst = null;
  commit(burst.before);
  if (unchanged) {
    state.dirty = burst.dirty;
    syncHeader();
  }
  return true;
}
function commit(before) {
  finishNudgeBurst();
  before = before || snapshot();
  if (before === snapshot()) return;
  historyRevision++;
  history.push(before);
  if (history.length > 100) history.shift();
  future = [];
  renderCache.clear();
  state.dirty = true;
  autosaveSuppressed = false;
  saveMeasurementLabelPositions();
  syncHeader();
  renderMeasurements();
  schedule();
  scheduleAutosave();
}
function restore(s, preservePolygon = false) {
  finishNudgeBurst();
  blurPanelEditors();
  stopCentreAnimation();
  stopAllParameters();
  const keepName = state.name,
    oldDirty = state.dirty,
    pending =
      preservePolygon && tool === 'polygon' && !usingRegularPolygonTool()
        ? polygonUndoContext || { steps: [...steps], created: [...polygonCreatedPoints] }
        : null;
  state = JSON.parse(s);
  state.name = keepName;
  state.dirty = !!oldDirty;
  selected.clear();
  resetMeasurementPicks();
  steps = pending ? pending.steps.filter((id) => objectById(id)?.type === 'point') : [];
  polygonCreatedPoints = pending
    ? pending.created.filter((entry) => objectById(entry.id)?.type === 'point')
    : [];
  if (!preservePolygon) polygonUndoContext = null;
  renderCache.clear();
  saveMeasurementLabelPositions();
  syncUI();
  schedule();
}
function undo() {
  finishNudgeBurst();
  blurPanelEditors();
  if (!history.length) return;
  future.push(snapshot());
  historyRevision++;
  restore(history.pop(), true);
  state.dirty = true;
  syncHeader();
  message('Undo');
}
function redo() {
  finishNudgeBurst();
  blurPanelEditors();
  if (!future.length) return;
  history.push(snapshot());
  historyRevision++;
  restore(future.pop(), true);
  state.dirty = true;
  syncHeader();
  message('Redo');
}
function layerOK(o) {
  const l = state.layers.find((x) => x.name === o.layer);
  return l && l.visible;
}
function layerLocked(o) {
  if (o.locked) return true;
  const l = state.layers.find((x) => x.name === o.layer);
  return l && l.locked;
}
function objectsInDrawOrder() {
  const rank = (o) => {
    const i = state.layers.findIndex((l) => l.name === o.layer);
    return i < 0 ? state.layers.length : i;
  };
  return state.objects
    .map((o, index) => ({ o, index }))
    .sort((a, b) => rank(a.o) - rank(b.o) || a.index - b.index)
    .map((x) => x.o);
}
function labelNameTokens(label) {
  const text = String(label || '').trim();
  const m = /^\$?([A-Za-z]+)(?:_\{?(\d+)\}?)?\$?$/.exec(text);
  return m ? { base: m[1], index: m[2] ? parseInt(m[2], 10) : 1 } : null;
}
function pointLabelName(existing = state.objects.map((o) => o.label)) {
  return pointLabelNameSequence(1, existing)[0];
}
function newObject(type, props = {}) {
  const n = state.nextId++,
    label =
      type === 'point'
        ? pointLabelNameSequence(
            1,
            state.objects.filter((o) => !isPlaceholderLabel(o)).map((o) => o.label)
          )[0]
        : type === 'isometry'
          ? autoIsometryName(props.mode)
          : '';
  const o = {
    id: 'o' + n,
    type,
    label,
    visible: true,
    layer: state.activeLayer,
    style: type === 'measure' ? 'measure' : 'main',
    parents: [],
    ...props,
  };
  if (type === 'geodesic' && o.directedPtoQ === undefined) o.directedPtoQ = true;
  if (type === 'isometry' && !String(o.label || '').trim())
    o.label = autoIsometryName(o.mode, o.id);
  if (type === 'point' && o.labelOffset === undefined)
    o.labelOffset = { angle: -Math.PI / 4, dist: 14 };
  state.objects.push(o);
  return o;
}
// Debug/automation handle for browser-console and scripted runs; the UI never reads it. Guarded so the
// export block also loads in Node, where there is no window.
if (typeof window !== 'undefined')
  window.HyperFig = window.HyperDraw = {
    get state() {
      return state;
    },
    set state(v) {
      resetMeasurementPicks();
      state = v;
    },
    get selected() {
      return selected;
    },
    set selected(v) {
      selected = v;
    },
    snapshot: () => snapshot(),
    commit: (before) => commit(before),
    undo: () => undo(),
    redo: () => redo(),
    newObject: (type, props) => newObject(type, props),
    constructPoint: (z, ideal, commitNow) => constructPoint(z, ideal, commitNow),
    resolve,
    exportItems: () => exportItems(),
    exportTikZ: () => exportTikZ(),
    exportSVG: () => exportSVG(),
    setOverride: (ids, k, v) => setOverride(ids, k, v),
    setStyleName: (ids, n) => setStyleName(ids, n),
    resetAllOverrides: (ids) => resetAllOverrides(ids),
    editTargets: () => editTargets(),
    objectPaint: (o, t) => objectPaint(o, t),
    updateInspector: () => updateInspector(),
    renderStyles: () => renderStyles(),
    render: () => render(),
    schedule: () => schedule(),
    syncUI: () => syncUI(),
    fitView: () => fitView(),
    updateObjectList: () => updateObjectList(),
    contextIds: () => contextIds(),
    openContextMenu: (x, y, ids) => openContextMenu(x, y, ids),
    openCanvasContextMenu: (ev) => openCanvasContextMenu(ev),
    objectAtScreenPoint: (p) => objectAtScreenPoint(p),
    segmentDistance: (p, a, b) => segmentDistance(p, a, b),
    closeContextMenu: () => closeContextMenu(),
    tikzDocument: (items, model, preset) => tikzDocument(items, model, preset),
    stackingOrder: (action, ids) => stackingOrder(action, ids),
    nudgeSelectionByScreen: (dx, dy) => nudgeSelectionByScreen(dx, dy),
    finishNudgeBurst: () => finishNudgeBurst(),
  };
function hyperFigHandle() {
  return typeof window !== 'undefined' ? window.HyperFig : null;
}
function addObject(type, props = {}, before = null) {
  before = before || snapshot();
  const o = newObject(type, props),
    r = resolve(o.id),
    invalid = (r && r.kind === 'error') || (type === 'commonPerp' && r && !r.geodesic);
  if (invalid) {
    state.objects = state.objects.filter((x) => x.id !== o.id);
    message(o.type === 'commonPerp' ? 'No common perpendicular (' + r.kind + ')' : r.error, true);
    schedule();
    return null;
  }
  selected = new Set([o.id]);
  commit(before);
  return o;
}
function deleteObject(id, preserveGroups = false) {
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
  state.objects = state.objects.filter((o) => !gone.has(o.id));
  if (preserveGroups)
    for (const o of state.objects)
      if (o.type === 'group') o.parents = o.parents.filter((parent) => !gone.has(parent));
  selected = new Set();
  schedule();
}
function pointValue(o) {
  const z = H.C(val(o.x), val(o.y));
  if (!o.groupId) return z;
  const controller = objectById(o.groupId);
  return gtriApply(controller.transform || gtriIdentity(), z);
}
function nearestOnModelSegment(z, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d2 = dx * dx + dy * dy,
    t = d2 < 1e-18 ? 0 : Math.max(0, Math.min(1, ((z.x - a.x) * dx + (z.y - a.y) * dy) / d2));
  return H.lerp(a, b, t);
}
function projectPointOntoResult(z, r) {
  if (!r) return z;
  if (r.geo) return H.pointToGeodesic(z, r.geo).foot;
  const radial = (circle) => {
      const center = circle.center || circle.c,
        radius = circle.radius ?? circle.r,
        v = H.sub(z, center);
      return H.abs(v) < 1e-15
        ? H.add(center, H.C(radius, 0))
        : H.add(center, H.scale(v, radius / H.abs(v)));
    },
    circles =
      r.kind === 'circle' && r.circle
        ? [r.circle]
        : r.kind === 'horocycle' && r.horocycle
          ? [r.horocycle]
          : r.kind === 'hypercycle'
            ? r.hypercycle.branches
            : [];
  if (circles.length) {
    let best = z,
      bd = Infinity;
    for (const circle of circles) {
      const q = radial(circle),
        d = H.abs2(H.sub(q, z));
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }
  let best = z,
    bd = Infinity;
  for (const branch of samplesFor(r))
    for (let i = 1; i < branch.length; i++) {
      const q = nearestOnModelSegment(z, branch[i - 1], branch[i]),
        d = H.abs2(H.sub(q, z));
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
  return best;
}
