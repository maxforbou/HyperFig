function renderLayers() {
  const root = $('layers');
  root.replaceChildren();
  for (const l of state.layers) {
    const row = document.createElement('div');
    row.className = 'row';
    const choose = document.createElement('button');
    choose.textContent = l.name;
    choose.className = l.name === state.activeLayer ? 'active' : '';
    choose.style.flex = '1';
    choose.onclick = () => {
      state.activeLayer = l.name;
      commit();
    };
    const eye = toggle(l.visible ? '◉' : '○', () => {
      l.visible = !l.visible;
      commit();
      renderLayers();
    });
    labelIconButton(eye, `${l.visible ? 'Hide' : 'Show'} ${l.name}`, l.visible);
    const lock = toggle(l.locked ? '🔒' : '🔓', () => {
      l.locked = !l.locked;
      commit();
      renderLayers();
    });
    labelIconButton(lock, `${l.locked ? 'Unlock' : 'Lock'} ${l.name}`, l.locked);
    row.append(choose, eye, lock);
    root.appendChild(row);
  }
}
function labelIconButton(button, name, pressed) {
  button.title = name;
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-pressed', String(!!pressed));
}
function objectIconButton(button, object, kind, pressed) {
  const name = object.label || isoObjectName(object),
    label =
      kind === 'visibility'
        ? `${object.visible ? 'Hide' : 'Show'} ${name}`
        : `${object.locked ? 'Unlock' : 'Lock'} ${name}`;
  labelIconButton(button, label, pressed);
  button.dataset.objectId = object.id;
  button.dataset.iconAction = kind;
}
function toggle(text, fn) {
  const b = document.createElement('button');
  b.className = 'iconbtn';
  b.textContent = text;
  b.onclick = fn;
  return b;
}
function renderStyles() {
  const root = $('styles'),
    sel = $('styleSelect'),
    current = sel.value || 'main',
    p = preset();
  const plist = $('presetList');
  plist.replaceChildren();
  for (const name of PRESET_NAMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset' + (name === (state.styles.preset || 'paper') ? ' active' : '');
    b.dataset.preset = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', name === (state.styles.preset || 'paper') ? 'true' : 'false');
    b.title = `${STYLE_PRESETS[name].label} preset`;
    b.innerHTML = `<span class="swatches">${STYLE_KEYS.map((k) => `<i style="background:${svgPaintFor(STYLE_PRESETS[name], k, {}).stroke}"></i>`).join('')}</span>${STYLE_PRESETS[name].label}`;
    b.onclick = () => {
      const b4 = snapshot();
      state.styles = clonePreset(name);
      commit(b4);
      renderStyles();
      message(`${STYLE_PRESETS[name].label} preset applied.`);
    };
    plist.appendChild(b);
  }
  root.replaceChildren();
  sel.replaceChildren();
  for (const name of STYLE_KEYS) {
    const st = styleFor(p, name) || {};
    const row = document.createElement('div');
    row.className = 'small style-row';
    const sw = document.createElement('i');
    sw.className = 'swatch';
    sw.style.background = svgPaintFor(p, name, {}).stroke;
    sw.style.borderStyle = st.dash ? 'dashed' : 'solid';
    const label = document.createElement('span');
    label.textContent = `${name}: ${Number(st.width || 0).toFixed(1)}pt ${Object.keys(DASH_PATTERNS).find((k) => DASH_PATTERNS[k] === (st.dash || '')) || 'custom'}`;
    row.append(sw, label);
    root.appendChild(row);
    const op = document.createElement('option');
    op.value = name;
    op.textContent = name;
    sel.appendChild(op);
  }
  sel.value = STYLE_KEYS.includes(current) ? current : 'main';
  loadStyleEditor();
}
function styleColorSlot(colour) {
  const m = /^palette:(\d+)$/.exec(String(colour || ''));
  return m ? Number(m[1]) : -1;
}
function loadStyleEditor() {
  const key = $('styleSelect').value,
    s = styleFor(preset(), key);
  if (!s) return;
  const slot = styleColorSlot(s.color);
  $('styleColorRole').value = slot >= 0 ? 'palette' : 'hex';
  $('styleColor').value = resolveColourHex(
    slot >= 0 ? preset().palette[slot] : s.color || '#000000',
    preset()
  );
  $('styleColorText').value = slot >= 0 ? preset().palette[slot] : s.color || 'black';
  renderRecentColours($('styleRecentColours'), (value) => setStyleColour(value));
  $('styleWidth').value = s.width;
  $('styleDash').value = s.dash || '';
  if (![...$('styleDash').options].some((o) => o.value === (s.dash || ''))) {
    const o = document.createElement('option');
    o.value = s.dash;
    o.textContent = 'custom ' + s.dash;
    $('styleDash').appendChild(o);
    $('styleDash').value = s.dash;
  }
  $('stylePointShape').value = s.pointShape || 'disk';
  $('stylePointSize').value = s.pointSize || 3;
  $('styleLabelSize').value = s.labelSize || 13;
  $('styleArrows').value = s.arrows || 'none';
  $('styleTicks').value = String(s.ticks || 0);
  $('styleMarks').value = s.marks || 'arc1';
  $('styleMarksRow').hidden = key !== 'measurement';
  $('styleArcRadiusRow').hidden = key !== 'measurement';
  $('styleArcRadius').value = H.pretty(
    typeof s.arcRadius === 'number'
      ? numberExpr(s.arcRadius)
      : (s.arcRadius ?? numberExpr(DEFAULT_ANGLE_ARC_MM))
  );
}
function editStyle(mutate) {
  const key = $('styleSelect').value;
  if (!STYLE_KEYS.includes(key)) return;
  const before = snapshot();
  mutate(state.styles.styles[key]);
  commit(before);
  renderStyles();
}
function setStyleColour(colour) {
  const text = String(colour),
    parsed = /^palette:\d+$/.test(text) ? { value: text } : parseColourInput(text);
  rememberColour(parsed.value);
  editStyle((s) => {
    s.color = parsed.value;
  });
}
