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
