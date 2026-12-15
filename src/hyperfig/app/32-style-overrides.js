const RECENT_COLOURS_KEY = 'hyperfig.recentColours';
function recentColours() {
  try {
    const values = JSON.parse(localStorage.getItem(RECENT_COLOURS_KEY) || '[]');
    return Array.isArray(values)
      ? values
          .filter((v) => {
            try {
              parseColourInput(v);
              return true;
            } catch (e) {
              return false;
            }
          })
          .slice(0, 8)
      : [];
  } catch (e) {
    return [];
  }
}
function rememberColour(value) {
  const raw = String(value || ''),
    slot = /^palette:(\d+)$/.exec(raw),
    concrete = slot ? preset().palette[Number(slot[1])] : raw;
  if (concrete === undefined || concrete === null || concrete === '') return;
  let parsed;
  try {
    parsed = parseColourInput(concrete);
  } catch (e) {
    return;
  }
  const next = [parsed.value, ...recentColours().filter((x) => x !== parsed.value)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_COLOURS_KEY, JSON.stringify(next));
  } catch (e) {}
}
function renderRecentColours(host, apply) {
  if (!host) return;
  host.replaceChildren();
  const values = recentColours();
  host.hidden = !values.length;
  for (const value of values) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw';
    b.style.background = resolveColourHex(value);
    b.title = value;
    b.setAttribute('aria-label', 'Recent colour ' + value);
    b.dataset.colour = value;
    b.onclick = () => apply(value);
    host.appendChild(b);
  }
}
function applyObjectColour(ids, value) {
  const parsed = parseColourInput(value);
  setOverride(ids, 'color', parsed.value);
}

// Sets (value !== undefined) or clears (value === undefined) one override property on every target, as one undo step.
function setOverride(ids, key, value) {
  const targets = ids.map((id) => objectById(id)).filter(Boolean);
  if (!targets.length) return;
  if (value !== undefined && value !== null && ['color', 'fillColor', 'secondFill'].includes(key))
    rememberColour(value);
  const before = snapshot();
  for (const o of targets) {
    const ov = { ...(o.override || {}) };
    if (value === undefined || value === null) delete ov[key];
    else ov[key] = value;
    if (Object.keys(ov).length) o.override = ov;
    else delete o.override;
  }
  commit(before);
}
function setOverrideValues(ids, values) {
  const targets = ids.map((id) => objectById(id)).filter(Boolean);
  if (!targets.length) return;
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== null && ['color', 'fillColor', 'secondFill'].includes(key))
      rememberColour(value);
  const before = snapshot();
  for (const o of targets) {
    const ov = { ...(o.override || {}) };
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined || value === null) delete ov[key];
      else ov[key] = value;
    }
    if (Object.keys(ov).length) o.override = ov;
    else delete o.override;
  }
  commit(before);
}
function setStyleName(ids, name) {
  const targets = ids.map((id) => objectById(id)).filter(Boolean);
  if (!targets.length) return;
  const before = snapshot();
  for (const o of targets) o.style = name;
  commit(before);
}
function resetAllOverrides(ids) {
  const targets = ids.map((id) => objectById(id)).filter(Boolean);
  if (!targets.length) return;
  const before = snapshot();
  for (const o of targets) delete o.override;
  commit(before);
}
// Value an object ends up with: its override, else its style, else the main style.
function effectivePaint(o) {
  const p = preset(),
    base = styleFor(p, 'main') || {},
    style = styleFor(p, o.style || 'main') || {},
    ov = o.override || {};
  const eff = (k) =>
    ov[k] !== undefined && ov[k] !== null ? ov[k] : style[k] !== undefined ? style[k] : base[k];
  const colour = svgPaintFor(p, o.style || 'main', ov);
  return {
    ...colour,
    color: eff('color'),
    width: Number(eff('width') || 0),
    dash: eff('dash') || '',
    fill: eff('fill') || 'none',
    fillOpacity: Number(eff('fillOpacity')),
    pointSize: Number(eff('pointSize') || 3),
    pointShape: eff('pointShape') || 'disk',
    labelSize: Number(eff('labelSize') || 13),
    labelVisible: eff('labelVisible') !== false,
    fromStyle: (k) => (o.override || {})[k] === undefined,
  };
}
// Tiling fills are independent of their strokes. A legacy/default main style has fill:none, which means
// the old line-colour fill at 0.16 for tilings only; an explicit override fill:none really is empty.
function tilingFirstFill(o, theme = state.theme, lineStyle = o.style || 'main') {
  const p = preset(),
    style = styleFor(p, o.style || 'main') || {},
    line = styleFor(p, lineStyle) || style,
    ov = o.override || {},
    mode =
      ov.fill !== undefined ? ov.fill : style.fill && style.fill !== 'none' ? style.fill : 'line';
  if (mode === 'none') return null;
  const fromStyle = ov.fill === undefined && style.fill && style.fill !== 'none',
    raw =
      ov.fillColor !== undefined
        ? ov.fillColor
        : mode === 'palette'
          ? (ov.color ?? style.color)
          : fromStyle
            ? style.color
            : (ov.color ?? (mode === 'line' ? line.color : style.color));
  const opacity = Number(
      ov.fillOpacity !== undefined ? ov.fillOpacity : fromStyle ? style.fillOpacity : 0.16
    ),
    colour = objectPaint({ style: 'main', override: { color: raw } }, theme);
  return {
    color: colour.stroke,
    opacity: Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0.16,
  };
}
function tilingSecondFill(o, theme = state.theme) {
  const ov = o.override || {},
    raw = ov.secondFill;
  if (raw === undefined || raw === null || raw === 'none') return null;
  const opacity = Number(ov.secondFillOpacity ?? 0.16),
    colour = objectPaint({ style: 'main', override: { color: raw } }, theme);
  return {
    color: colour.stroke,
    opacity: Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0.16,
  };
}
// One labelled row with a value control and a per-property "Reset to style" button.
function overrideRow(root, o, key, label, control, hasValue) {
  const row = document.createElement('div');
  row.className = 'ovrow';
  row.dataset.override = key;
  const lab = document.createElement('label');
  lab.textContent = label;
  lab.htmlFor = control.id || '';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'iconbtn reset-hint';
  reset.dataset.resetOverride = key;
  reset.textContent = '↺';
  reset.title = 'Reset to style';
  reset.setAttribute('aria-label', `Reset ${label} to style`);
  reset.disabled = !o.override || o.override[key] === undefined;
  reset.onclick = () =>
    setOverride(
      editTargets().map((x) => x.id),
      key,
      undefined
    );
  row.append(lab, control, reset);
  root.appendChild(row);
  return row;
}
// Colour, width, dash, fill, points, label and style controls for the current target set, as override rows.
function overrideControls(host, o, targets) {
  host.replaceChildren();
  const ids = targets.map((x) => x.id),
    eff = effectivePaint(o),
    p = preset();

  const colour = document.createElement('input');
  colour.type = 'color';
  colour.id = 'ovColor';
  colour.value = resolveColourHex(eff.color, p);
  colour.setAttribute('aria-label', 'Colour picker');
  const colourText = document.createElement('input');
  colourText.id = 'ovColorText';
  colourText.value = String(eff.color);
  colourText.placeholder = '#1f77b4 or red!70!black';
  colourText.setAttribute('aria-label', 'Hex or xcolor expression');
  const colourLine = document.createElement('span');
  colourLine.className = 'colour-line';
  colourLine.append(colour, colourText);
  const palette = document.createElement('div');
  palette.className = 'ovpalette';
  p.palette.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw' + (String(eff.color) === `palette:${i}` ? ' active' : '');
    b.style.background = resolveColourHex(c, p);
    b.dataset.palette = String(i);
    b.title = String(c);
    b.setAttribute('aria-label', `Palette colour ${i + 1}: ${c}`);
    b.onclick = () => setOverride(ids, 'color', `palette:${i}`);
    palette.appendChild(b);
  });
  const recent = document.createElement('div');
  recent.id = 'ovRecentColours';
  recent.className = 'ovpalette recent-colours';
  recent.title = 'Recently used colours';
  colour.onchange = () => applyObjectColour(ids, colour.value);
  colourText.onchange = () => {
    try {
      applyObjectColour(ids, colourText.value);
    } catch (e) {
      message(e.message, true);
      colourText.value = String(effectivePaint(o).color);
    }
  };
  renderRecentColours(recent, (value) => applyObjectColour(ids, value));
  const colourWrap = document.createElement('span');
  colourWrap.className = 'ovcolour';
  colourWrap.append(colourLine, palette, recent);
  overrideRow(host, o, 'color', 'Colour', colourWrap, true);
  const width = document.createElement('select');
  width.id = 'ovDash';
  width.innerHTML = [
    ['', 'solid'],
    ['5 3', 'dashed'],
    ['1.2 2', 'dotted'],
    ['5 2 1.2 2', 'dash-dotted'],
  ]
    .map(([v, t]) => `<option value="${v}">${t}</option>`)
    .join('');
  width.value = eff.dash && [...width.options].some((x) => x.value === eff.dash) ? eff.dash : '';
  width.onchange = () => setOverride(ids, 'dash', width.value || '');
  overrideRow(host, o, 'dash', 'Dash', width, true);
  const wnum = document.createElement('input');
  wnum.type = 'number';
  wnum.min = '0.2';
  wnum.step = '0.1';
  wnum.id = 'ovWidth';
  wnum.value = Number(eff.width).toFixed(1);
  wnum.onchange = () => setOverride(ids, 'width', Math.max(0.2, Number(wnum.value) || 0.6));
  overrideRow(host, o, 'width', 'Width (pt)', wnum, true);
  const allowFill = targets.every((o) =>
    ['polygon', 'tessellation', 'triangleTiling'].includes(o.type)
  );
  if (allowFill) {
    const tiling = targets.every((x) => ['triangleTiling', 'tessellation'].includes(x.type)),
      first = tiling ? tilingFirstFill(o) : null,
      ov = o.override || {};
    const fill = document.createElement('select');
    fill.id = 'ovFill';
    fill.innerHTML = tiling
      ? `<option value="line">line colour</option><option value="none">none</option><option value="light">custom colour</option>`
      : `<option value="none">none</option><option value="light">light</option><option value="custom">custom opacity</option>`;
    fill.value = tiling
      ? (ov.fill ?? (eff.fill === 'none' ? 'line' : 'light'))
      : ['none', 'light'].includes(eff.fill)
        ? eff.fill
        : eff.fill === 'none'
          ? 'none'
          : 'custom';
    fill.onchange = () => {
      if (tiling) setOverride(ids, 'fill', fill.value);
      else if (fill.value === 'none') setOverride(ids, 'fill', 'none');
      else if (fill.value === 'light') {
        setOverride(ids, 'fill', 'light');
        setOverride(ids, 'fillOpacity', 0.12);
      } else {
        setOverride(ids, 'fill', 'light');
      }
    };
    const fillWrap = document.createElement('span');
    fillWrap.className = 'ovcolour';
    fillWrap.appendChild(fill);
    if (tiling) {
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.id = 'ovFillColor';
      colour.value = first ? first.color : '#000000';
      colour.setAttribute('aria-label', 'Fill colour');
      colour.onchange = () => setOverrideValues(ids, { fill: 'light', fillColor: colour.value });
      fillWrap.appendChild(colour);
    }
    const fillRow = overrideRow(host, o, 'fill', 'Fill', fillWrap, true);
    if (tiling)
      fillRow.querySelector('[data-reset-override]').onclick = () =>
        setOverrideValues(ids, { fill: undefined, fillColor: undefined });
    const fop = document.createElement('input');
    fop.type = 'number';
    fop.min = '0';
    fop.max = '1';
    fop.step = '0.02';
    fop.id = 'ovFillOpacity';
    fop.value = tiling
      ? first
        ? first.opacity.toFixed(2)
        : Number(ov.fillOpacity ?? 0.16).toFixed(2)
      : Number.isFinite(eff.fillOpacity)
        ? eff.fillOpacity.toFixed(2)
        : '.12';
    fop.onchange = () =>
      setOverride(ids, 'fillOpacity', Math.min(1, Math.max(0, Number(fop.value) || 0)));
    overrideRow(host, o, 'fillOpacity', 'Fill opacity', fop, true);
    if (tiling) {
      const second = tilingSecondFill(o),
        secondSel = document.createElement('select');
      secondSel.id = 'ovSecondFill';
      secondSel.innerHTML =
        '<option value="none">none</option><option value="light">custom colour</option>';
      secondSel.value = second ? 'light' : 'none';
      secondSel.onchange = () =>
        setOverride(
          ids,
          'secondFill',
          secondSel.value === 'none' ? 'none' : (second || first || { color: eff.color }).color
        );
      const wrap = document.createElement('span');
      wrap.className = 'ovcolour';
      wrap.appendChild(secondSel);
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.id = 'ovSecondFillColor';
      colour.value = resolveColourHex((second || first || { color: '#000000' }).color, p);
      colour.setAttribute('aria-label', 'Second fill colour');
      colour.onchange = () => setOverride(ids, 'secondFill', colour.value);
      wrap.appendChild(colour);
      overrideRow(host, o, 'secondFill', 'Second fill', wrap, true);
      const op = document.createElement('input');
      op.type = 'number';
      op.min = '0';
      op.max = '1';
      op.step = '0.02';
      op.id = 'ovSecondFillOpacity';
      op.value = Number(ov.secondFillOpacity ?? 0.16).toFixed(2);
      op.onchange = () =>
        setOverride(ids, 'secondFillOpacity', Math.min(1, Math.max(0, Number(op.value) || 0)));
      overrideRow(host, o, 'secondFillOpacity', 'Second fill opacity', op, true);
    }
  }
  const size = document.createElement('input');
  size.type = 'number';
  size.min = '1';
  size.step = '0.5';
  size.id = 'ovPointSize';
  size.value = eff.pointSize;
  size.onchange = () => setOverride(ids, 'pointSize', Math.max(1, Number(size.value) || 3));
  overrideRow(host, o, 'pointSize', 'Point size', size, true);
  const shape = document.createElement('select');
  shape.id = 'ovPointShape';
  shape.innerHTML = POINT_SHAPES.map((n) => `<option value="${n}">${n}</option>`).join('');
  shape.value = eff.pointShape;
  shape.onchange = () => setOverride(ids, 'pointShape', shape.value);
  overrideRow(host, o, 'pointShape', 'Point shape', shape, true);
  const lsize = document.createElement('input');
  lsize.type = 'number';
  lsize.min = '6';
  lsize.step = '1';
  lsize.id = 'ovLabelSize';
  lsize.value = eff.labelSize;
  lsize.onchange = () => setOverride(ids, 'labelSize', Math.max(6, Number(lsize.value) || 13));
  overrideRow(host, o, 'labelSize', 'Label size', lsize, true);
  const curveTypes = [
      'geodesic',
      'segment',
      'ray',
      'arc',
      'circle',
      'hypercycle',
      'horocycle',
      'polygon',
      'commonPerp',
    ],
    curves = targets.every(
      (o) =>
        curveTypes.includes(o.type) || (o.type === 'image' && curveTypes.includes(o.sourceType))
    );
  if (curves) {
    const arrows = document.createElement('select');
    arrows.id = 'ovArrows';
    for (const value of ARROW_MODES) {
      const op = document.createElement('option');
      op.value = value;
      op.textContent = value === 'middle2' ? 'middle ×2' : value;
      arrows.appendChild(op);
    }
    arrows.value = eff.arrows;
    arrows.onchange = () => setOverride(ids, 'arrows', arrows.value);
    overrideRow(host, o, 'arrows', 'Arrows', arrows, true);
  }
  const tickTargets = targets.every(
    (o) =>
      ['segment', 'arc', 'polygon'].includes(o.type) ||
      (o.type === 'image' && ['segment', 'arc', 'polygon'].includes(o.sourceType))
  );
  if (tickTargets) {
    const ticks = document.createElement('select');
    ticks.id = 'ovTicks';
    for (const value of TICK_COUNTS) {
      const op = document.createElement('option');
      op.value = String(value);
      op.textContent = value ? String(value) : 'none';
      ticks.appendChild(op);
    }
    ticks.value = String(eff.ticks);
    ticks.onchange = () => setOverride(ids, 'ticks', Number(ticks.value));
    overrideRow(host, o, 'ticks', 'Ticks', ticks, true);
  }
  if (targets.every((o) => o.type === 'measure' && measureData(o).kind === 'angle')) {
    const marks = document.createElement('select');
    marks.id = 'ovAngleMarks';
    for (const value of ANGLE_MARK_MODES) {
      const op = document.createElement('option');
      op.value = value;
      op.textContent = value.startsWith('arc')
        ? value.slice(3) + ' arc' + (value === 'arc1' ? '' : 's')
        : value.slice(4) + ' tick' + (value === 'tick1' ? '' : 's');
      marks.appendChild(op);
    }
    marks.value = eff.marks;
    marks.onchange = () => setOverride(ids, 'marks', marks.value);
    overrideRow(host, o, 'marks', 'Marks', marks, true);
  }
  const lchk = document.createElement('input');
  lchk.type = 'checkbox';
  lchk.id = 'ovLabelVisible';
  lchk.checked = eff.labelVisible;
  lchk.onchange = () => setOverride(ids, 'labelVisible', lchk.checked);
  overrideRow(host, o, 'labelVisible', 'Show label', lchk, true);
}
