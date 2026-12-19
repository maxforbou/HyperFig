function addCoordinateGrid(mode, parents, before = snapshot()) {
  const o = newObject('coordinateGrid', {
    mode,
    parents,
    ...gridOptions(mode),
    style: 'construction',
    label: (mode === 'polar' ? 'Polar' : mode === 'fermi' ? 'Fermi' : 'Horocyclic') + ' grid',
  });
  selected = new Set([o.id]);
  steps = [];
  commit(before);
  message(o.label + ' placed; edit spacing and counts in Selection.');
  finishOneShotBuilder(o);
  return o;
}
function coordinateGridInspector(root, o) {
  const title = document.createElement('h3');
  title.textContent = 'Coordinate grid';
  root.appendChild(title);
  const select = document.createElement('select');
  select.id = 'coordinateGridMode';
  for (const mode of ['polar', 'fermi', 'horocyclic']) {
    const op = document.createElement('option');
    op.value = mode;
    op.textContent = mode;
    select.appendChild(op);
  }
  select.value = o.mode;
  select.onchange = () => {
    const b = snapshot();
    o.mode = select.value;
    o.parents = o.parents.slice(0, 1);
    commit(b);
    refreshInspectorForSelect('coordinateGridMode');
  };
  root.appendChild(select);
  const words = gridOptionLabels(o.mode);
  exactField(root, words.space, o.space, (v) => {
    const b = snapshot();
    o.space = v;
    commit(b);
  });
  if (o.mode !== 'polar')
    exactField(root, words.second, o.second, (v) => {
      const b = snapshot();
      o.second = v;
      commit(b);
    });
  if (o.mode === 'polar')
    angleField(root, words.start, o.start, (v) => {
      const b = snapshot();
      o.start = v;
      commit(b);
    });
  exactField(root, words.n, o.n, (v) => {
    const b = snapshot();
    o.n = v;
    commit(b);
  });
  exactField(root, words.k, o.k, (v) => {
    const b = snapshot();
    o.k = v;
    commit(b);
  });
  const row = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = !!o.axisMain;
  box.onchange = () => {
    const b = snapshot();
    o.axisMain = box.checked;
    commit(b);
  };
  row.append(
    box,
    document.createTextNode(
      o.mode === 'fermi' ? ' draw axis in main style' : ' draw base curve in main style'
    )
  );
  root.appendChild(row);
}
function gridOptionLabels(mode) {
  if (mode === 'polar')
    return { space: 'Radius step', second: '', n: 'Circles', k: 'Rays', start: 'Start angle' };
  if (mode === 'fermi')
    return {
      space: 'Offset step',
      second: 'Step along axis',
      n: 'Offsets per side',
      k: 'Cross-geodesics per side',
      start: '',
    };
  return {
    space: 'Offset step',
    second: 'Step along horocycle',
    n: 'Horocycles per side',
    k: 'Geodesics per side',
    start: '',
  };
}
function syncGridOptionLabels() {
  const mode = $('gridMode')?.value || 'polar',
    words = gridOptionLabels(mode);
  for (const [id, key] of [
    ['gridSpace', 'space'],
    ['gridSecond', 'second'],
    ['gridN', 'n'],
    ['gridK', 'k'],
    ['gridStart', 'start'],
  ]) {
    const input = $(id),
      label = document.querySelector(`label[for="${id}"]`);
    if (!input || !label) continue;
    label.textContent = words[key];
    const visible = !!words[key];
    input.hidden = !visible;
    label.hidden = !visible;
  }
}
function coordinateGridContextItem() {
  const ids = contextIds();
  if (ids.length !== 1) return null;
  const o = objectById(ids[0]);
  if (o?.type !== 'coordinateGrid') return null;
  const words = gridOptionLabels(o.mode);
  return {
    id: 'grid-settings',
    label: 'Grid settings',
    submenu: () =>
      Object.entries(words)
        .filter(([, text]) => text)
        .map(([key, text]) => ({
          id: 'grid-setting-' + key,
          label: text,
          title: 'Edit ' + text + ' in Selection.',
          action: () => {
            selected = new Set([o.id]);
            showTab('selection', true);
            updateInspector();
            const field = [...document.querySelectorAll('#inspector input')].find((input) =>
              input.closest('label')?.textContent.includes(text)
            );
            field?.focus();
          },
        })),
  };
}
// Named exact parameters, live dependency updates, animation and frame archives.
function parameterByName(name) {
  return (state.parameters || []).find((p) => p.name === name);
}
function parameterValues() {
  const out = {},
    params = state.parameters || [],
    visiting = new Set();
  function one(name) {
    if (Object.prototype.hasOwnProperty.call(out, name)) return out[name];
    const p = params.find((x) => x.name === name);
    if (!p) throw Error('Unknown parameter ' + name);
    if (visiting.has(name)) throw Error('Parameter cycle at ' + name);
    visiting.add(name);
    const value = H.evalExpr(
      p.value,
      Object.fromEntries(params.filter((x) => x.name !== name).map((x) => [x.name, one(x.name)]))
    );
    visiting.delete(name);
    if (!Number.isFinite(value)) throw Error('Parameter ' + name + ' is not finite');
    out[name] = value;
    return value;
  }
  for (const p of params) one(p.name);
  return out;
}
function objectParameters(o) {
  const out = new Set();
  function visit(x) {
    if (!x || typeof x !== 'object') return;
    if (x.k === 'param') {
      out.add(x.name);
      return;
    }
    for (const [key, value] of Object.entries(x)) {
      if (['solution', 'solutions', 'staticResult', 'staticGeo', 'staticPoint'].includes(key))
        continue;
      visit(value);
    }
  }
  visit(o);
  return out;
}
function setParameterValue(p, value) {
  p.value = typeof value === 'number' ? numberExpr(value) : value;
  invalidateParameters([p.name]);
  syncParameterControls(p.name);
}
function invalidateParameters(names) {
  const wanted = new Set(names),
    invalid = new Set();
  for (const o of state.objects) {
    const refs = objectParameters(o);
    if (names.some((n) => refs.has(n))) invalid.add(o.id);
  }
  if (
    state.styles &&
    names.some((n) => objectParameters(state.styles.styles.measurement || {}).has(n))
  )
    for (const o of state.objects) if (o.type === 'measure') invalid.add(o.id);
  for (const id of [...invalid]) {
    const o = objectById(id);
    if (o && o.type === 'gtri') gtriReconcile(o);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of state.objects)
      if (
        !invalid.has(o.id) &&
        (o.parents.some((id) => invalid.has(id)) ||
          (o.components || []).some((id) => invalid.has(id)) ||
          (o.groupId && invalid.has(o.groupId)))
      ) {
        invalid.add(o.id);
        changed = true;
      }
  }
  for (const id of invalid) renderCache.delete(id);
  preserveRenderCache = true;
  refreshMeasurements();
  schedule();
  return invalid;
}
function syncParameterControls(name) {
  const p = parameterByName(name);
  if (!p) return;
  const i = (state.parameters || []).indexOf(p),
    slider = $('paramSlider' + i);
  if (slider) slider.value = String(parameterValues()[name]);
  const value = $('paramValue' + i);
  if (value && document.activeElement !== value) value.value = H.pretty(p.value);
}
function renameParameterReferences(oldName, newName) {
  function visit(x) {
    if (!x || typeof x !== 'object') return;
    if (x.k === 'param' && x.name === oldName) x.name = newName;
    for (const [key, value] of Object.entries(x)) {
      if (['solution', 'solutions', 'staticResult', 'staticGeo', 'staticPoint'].includes(key))
        continue;
      visit(value);
    }
  }
  for (const o of state.objects) visit(o);
  if (state.styles) visit(state.styles.styles);
  for (const p of state.parameters) visit(p.value);
}
function validParameterName(name) {
  return (
    /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) &&
    ![
      'pi',
      'e',
      'sqrt',
      'abs',
      'exp',
      'ln',
      'log',
      'sinh',
      'cosh',
      'tanh',
      'asinh',
      'acosh',
      'atanh',
    ].includes(name.toLowerCase())
  );
}
function addParameter() {
  const before = snapshot(),
    used = new Set((state.parameters || []).map((p) => p.name));
  let i = 1,
    name = 't';
  while (used.has(name)) name = 't' + i++;
  state.parameters.push({
    name,
    value: numberExpr(0),
    min: 0,
    max: 1,
    step: 0.01,
    unit: 'length',
    mode: 'bounce',
    speed: 1,
  });
  commit(before);
  renderParameters();
}
function editParameter(name, key, text) {
  const p = parameterByName(name);
  if (!p) return;
  const before = snapshot();
  try {
    if (key === 'name') {
      const next = text.trim();
      if (!validParameterName(next))
        throw Error(
          'Use a parameter name made of letters, digits or _, not pi or a function name.'
        );
      if (next !== name && parameterByName(next))
        throw Error('That parameter name is already in use.');
      renameParameterReferences(name, next);
      p.name = next;
    } else if (['min', 'max', 'step', 'speed'].includes(key)) {
      const value = val(H.parseExpr(text));
      if (
        !Number.isFinite(value) ||
        (key === 'step' && value <= 0) ||
        (key === 'speed' && value <= 0)
      )
        throw Error(key + ' must be a positive finite number');
      p[key] = value;
      if (p.min >= p.max) throw Error('min must be less than max');
    } else if (key === 'value') {
      p.value = H.parseExpr(text);
      parameterValues();
    } else if (key === 'unit' || key === 'mode') p[key] = text;
    commit(before);
    renderCache.clear();
    renderParameters();
    schedule();
  } catch (e) {
    restore(before);
    renderParameters();
    message(e.message, true);
  }
}
function removeParameter(name) {
  const before = snapshot();
  stopParameter(name, false);
  state.parameters = state.parameters.filter((p) => p.name !== name);
  commit(before);
  renderParameters();
}
function renderParameters() {
  const host = $('parameters');
  if (!host) return;
  host.replaceChildren();
  for (const [i, p] of (state.parameters || []).entries()) {
    const card = document.createElement('div');
    card.className = 'parameter-card';
    card.dataset.parameter = p.name;
    const grid = document.createElement('div');
    grid.className = 'parameter-grid';
    const name = document.createElement('input');
    name.id = 'paramName' + i;
    name.className = 'param-name';
    name.value = p.name;
    name.setAttribute('aria-label', 'Parameter name');
    name.onchange = () => editParameter(p.name, 'name', name.value);
    const value = document.createElement('input');
    value.id = 'paramValue' + i;
    value.value = H.pretty(p.value);
    value.title = 'Exact value expression';
    value.setAttribute('aria-label', 'Value of ' + p.name);
    value.onchange = () => editParameter(p.name, 'value', value.value);
    const min = document.createElement('input');
    min.id = 'paramMin' + i;
    min.value = p.min;
    min.title = 'Minimum';
    min.setAttribute('aria-label', 'Minimum of ' + p.name);
    min.onchange = () => editParameter(p.name, 'min', min.value);
    const max = document.createElement('input');
    max.id = 'paramMax' + i;
    max.value = p.max;
    max.title = 'Maximum';
    max.setAttribute('aria-label', 'Maximum of ' + p.name);
    max.onchange = () => editParameter(p.name, 'max', max.value);
    const step = document.createElement('input');
    step.id = 'paramStep' + i;
    step.value = p.step;
    step.title = 'Slider step';
    step.setAttribute('aria-label', 'Step of ' + p.name);
    step.onchange = () => editParameter(p.name, 'step', step.value);
    const unit = document.createElement('select');
    unit.id = 'paramUnit' + i;
    unit.setAttribute('aria-label', 'Unit of ' + p.name);
    for (const u of ['length', 'angle', 'number']) {
      const op = document.createElement('option');
      op.value = u;
      op.textContent = u;
      unit.appendChild(op);
    }
    unit.value = p.unit || 'number';
    unit.onchange = () => editParameter(p.name, 'unit', unit.value);
    grid.append(name, value, min, max, step, unit);
    card.appendChild(grid);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = 'paramSlider' + i;
    slider.min = p.min;
    slider.max = p.max;
    slider.step = p.step;
    slider.value = parameterValues()[p.name];
    slider.setAttribute('aria-label', 'Slider for ' + p.name);
    let before = null;
    slider.onpointerdown = () => {
      stopParameter(p.name, false);
      before = snapshot();
    };
    slider.oninput = () => {
      if (before === null) before = snapshot();
      p.value = numberExpr(Number(slider.value));
      invalidateParameters([p.name]);
      syncParameterControls(p.name);
    };
    slider.onchange = () => {
      if (before !== null) {
        commit(before);
        before = null;
      }
      syncParameterControls(p.name);
    };
    card.appendChild(slider);
    const actions = document.createElement('div');
    actions.className = 'parameter-actions';
    const play = document.createElement('button');
    play.type = 'button';
    play.id = 'paramPlay' + i;
    play.textContent = parameterAnimations.has(p.name) ? '⏸' : '▶';
    play.title = 'Play/pause animation';
    play.onclick = () =>
      parameterAnimations.has(p.name) ? stopParameter(p.name) : playParameter(p.name);
    const mode = document.createElement('select');
    mode.id = 'paramMode' + i;
    mode.setAttribute('aria-label', 'Animation mode');
    for (const m of ['bounce', 'loop']) {
      const op = document.createElement('option');
      op.value = m;
      op.textContent = m;
      mode.appendChild(op);
    }
    mode.value = p.mode || 'bounce';
    mode.onchange = () => editParameter(p.name, 'mode', mode.value);
    const speed = document.createElement('input');
    speed.id = 'paramSpeed' + i;
    speed.className = 'param-speed';
    speed.type = 'number';
    speed.min = '0.01';
    speed.step = 'any';
    speed.value = p.speed || 1;
    speed.title = 'Units per second';
    speed.setAttribute('aria-label', 'Speed of ' + p.name);
    speed.onchange = () => editParameter(p.name, 'speed', speed.value);
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '×';
    del.title = 'Delete parameter';
    del.setAttribute('aria-label', 'Delete ' + p.name);
    del.onclick = () => removeParameter(p.name);
    actions.append(play, mode, speed, del);
    card.appendChild(actions);
    host.appendChild(card);
  }
  const form = $('frameParameter');
  if (form) {
    const selected = form.value;
    form.replaceChildren();
    for (const p of state.parameters || []) {
      const op = document.createElement('option');
      op.value = p.name;
      op.textContent = p.name;
      form.appendChild(op);
    }
    if (parameterByName(selected)) form.value = selected;
    form.disabled = !state.parameters.length;
    $('framesBtn').disabled = !state.parameters.length;
  }
}
const parameterAnimations = new Map();
let parameterAnimationId = 0;
function playParameter(name) {
  const p = parameterByName(name);
  if (!p) return;
  if (parameterAnimations.has(name)) {
    stopParameter(name);
    return;
  }
  parameterAnimations.set(name, { before: snapshot(), direction: 1, last: performance.now() });
  if (!parameterAnimationId) parameterAnimationId = requestAnimationFrame(stepParameterAnimations);
  renderParameters();
}
function stepParameterAnimations(now) {
  parameterAnimationId = 0;
  for (const [name, a] of parameterAnimations) {
    const p = parameterByName(name);
    if (!p) {
      parameterAnimations.delete(name);
      continue;
    }
    const dt = Math.min(0.1, Math.max(0, (now - a.last) / 1000));
    a.last = now;
    let value = parameterValues()[name] + a.direction * (p.speed || 1) * dt;
    if (p.mode === 'loop' && value > p.max) value = p.min + ((value - p.max) % (p.max - p.min));
    else if (p.mode === 'loop' && value < p.min)
      value = p.max - ((p.min - value) % (p.max - p.min));
    else {
      if (value >= p.max) {
        value = p.max;
        a.direction = -1;
      } else if (value <= p.min) {
        value = p.min;
        a.direction = 1;
      }
    }
    p.value = numberExpr(value);
    invalidateParameters([name]);
    syncParameterControls(name);
  }
  if (parameterAnimations.size)
    parameterAnimationId = requestAnimationFrame(stepParameterAnimations);
}
function stopParameterAnimationLoop() {
  if (parameterAnimationId) cancelAnimationFrame(parameterAnimationId);
  parameterAnimationId = 0;
}
function stopParameter(name, record = true) {
  const a = parameterAnimations.get(name);
  if (!a) return false;
  parameterAnimations.delete(name);
  stopParameterAnimationLoop();
  if (parameterAnimations.size)
    parameterAnimationId = requestAnimationFrame(stepParameterAnimations);
  if (record) commit(a.before);
  return true;
}
function stopAllParameters(record = false) {
  for (const name of [...parameterAnimations.keys()]) stopParameter(name, record);
  stopParameterAnimationLoop();
}
const encoder = new TextEncoder();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zipUint32(value) {
  const a = new Uint8Array(4);
  new DataView(a.buffer).setUint32(0, value >>> 0, true);
  return a;
}
function zipUint16(value) {
  const a = new Uint8Array(2);
  new DataView(a.buffer).setUint16(0, value, true);
  return a;
}
function concatBytes(chunks) {
  const out = new Uint8Array(chunks.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
function zipFiles(input) {
  const files = input.map((file) => ({
      ...file,
      name: encoder.encode(file.name),
      data: typeof file.data === 'string' ? encoder.encode(file.data) : file.data,
    })),
    locals = [],
    centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = file.name,
      data = file.data,
      crc = crc32(data),
      local = concatBytes([
        zipUint32(0x04034b50),
        zipUint16(20),
        zipUint16(0),
        zipUint16(0),
        zipUint16(0),
        zipUint16(0),
        zipUint32(crc),
        zipUint32(data.length),
        zipUint32(data.length),
        zipUint16(name.length),
        zipUint16(0),
        name,
        data,
      ]);
    locals.push(local);
    const central = concatBytes([
      zipUint32(0x02014b50),
      zipUint16(20),
      zipUint16(20),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint32(crc),
      zipUint32(data.length),
      zipUint32(data.length),
      zipUint16(name.length),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint16(0),
      zipUint32(0),
      zipUint32(offset),
      name,
    ]);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((n, a) => n + a.length, 0),
    end = concatBytes([
      zipUint32(0x06054b50),
      zipUint16(0),
      zipUint16(0),
      zipUint16(files.length),
      zipUint16(files.length),
      zipUint32(centralSize),
      zipUint32(offset),
      zipUint16(0),
    ]);
  return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
}
function openFramesDialog() {
  if (!state.parameters.length) {
    message('Add a parameter first.', true);
    return;
  }
  $('framesDialog').showModal();
}
async function exportAnimationFrames(name, count, format) {
  const p = parameterByName(name);
  if (!p) throw Error('Choose a parameter');
  count = Math.max(2, Math.min(120, Math.floor(Number(count) || 0)));
  stopParameter(name, false);
  const original = p.value,
    files = [];
  try {
    for (let i = 0; i < count; i++) {
      p.value = numberExpr(p.min + ((p.max - p.min) * i) / (count - 1));
      renderCache.clear();
      render();
      const tag = String(i).padStart(3, '0');
      if (format === 'svg') files.push({ name: `frame-${tag}.svg`, data: exportSVG() });
      else
        files.push({
          name: `frame-${tag}.tex`,
          data: makeTikZSources({
            output: 'picture',
            macros: 'inline',
            size: 'natural',
            boundary: exportPrefs.boundary,
            margin: exportPrefs.margin,
          }).tex,
        });
    }
    if (format === 'tikz') {
      const needsCalc = files.some((file) =>
        /\\hyp(?:Geodesic(?:Ideal)?|Segment|Ray|Circle|Horocycle|Diameter)[\[{]/.test(file.data)
      );
      files.push({
        name: 'beamer.tex',
        data:
          '\\documentclass{beamer}\n\\usepackage{tikz,amsmath,pgffor}\n' +
          latexExtra(currentLatex(), 'preamble') +
          latexExtra(currentLatex(), 'macros') +
          '\\begin{document}\n' +
          (needsCalc ? '\\usetikzlibrary{calc}\n' : '') +
          '\\foreach \\i in {' +
          Array.from({ length: count }, (_, i) => String(i).padStart(3, '0')).join(',') +
          '}{\\begin{frame}\\input{frame-\\i.tex}\\end{frame}}\n\\end{document}\n',
      });
    }
  } finally {
    p.value = original;
    renderCache.clear();
    render();
  }
  return { files, blob: zipFiles(files), count: format === 'tikz' ? count + 1 : count };
}
