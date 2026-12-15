function regularPolygonDescription(o) {
  if (o?.type !== 'polygon') return null;
  const r = resolve(o.id),
    points = r?.points || [],
    n = points.length;
  if (n < 3) return null;
  if (o.regular) return `Regular, ${o.n || n} sides`;
  // Older regular polygons predated the metadata flag. Recognize an ordinary finite one
  // from its common hyperbolic circumradius and interior angles, without changing its data.
  if (points.some((z) => Math.abs(H.abs(z) - 1) < 1e-8)) return null;
  const [a, b, c] = points,
    A = 2 * (b.x - a.x),
    B = 2 * (b.y - a.y),
    C = 2 * (c.x - a.x),
    D = 2 * (c.y - a.y),
    u = b.x * b.x + b.y * b.y - a.x * a.x - a.y * a.y,
    v = c.x * c.x + c.y * c.y - a.x * a.x - a.y * a.y,
    det = A * D - B * C;
  if (Math.abs(det) < 1e-10) return null;
  const centre = H.C((u * D - v * B) / det, (A * v - C * u) / det),
    radius = H.dist(centre, a);
  if (!Number.isFinite(radius)) return null;
  const angles = H.polygonAngles(points),
    regular =
      points.every((z) => Math.abs(H.dist(centre, z) - radius) < 2e-8) &&
      angles.every((angle) => Math.abs(angle - angles[0]) < 2e-8);
  return regular ? `Regular, ${n} sides` : null;
}
let objectGroupExpansion = new Map();
function toggleObjectGroupDisclosure(event, box, o) {
  if (event.target.closest('button')) return;
  event.preventDefault();
  const open = !box.open;
  box.open = open;
  objectGroupExpansion.set(o.id, open);
}
function updateObjectList() {
  const root = $('objectList');
  root.replaceChildren();
  const add = (o) => {
    const row = document.createElement('div');
    row.className = 'obj' + (selected.has(o.id) ? ' selected' : '');
    row.dataset.id = o.id;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = o.label || isoObjectName(o);
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent =
      o.type === 'isometry'
        ? ISOMETRY_TYPES[o.mode]
        : o.helperPoint
          ? o.visible
            ? 'helper point'
            : 'helper, hidden'
          : regularPolygonDescription(o) || o.type;
    const eye = toggle(o.visible ? '◉' : '○', () => {
      if (!o.visible) return showPointAndName(o.id);
      const before = snapshot();
      o.visible = false;
      commit(before);
    });
    objectIconButton(eye, o, 'visibility', o.visible);
    const lock = toggle(o.locked ? '🔒' : '🔓', () => {
      const before = snapshot();
      o.locked = !o.locked;
      commit(before);
    });
    objectIconButton(lock, o, 'lock', !!o.locked);
    row.append(name, kind, eye, lock);
    row.onclick = (ev) => {
      if (ev.target.tagName === 'BUTTON') return;
      selected = new Set(selectionUnits([o.id]));
      showTab('selection');
      schedule();
    };
    return row;
  };
  const grouped = (o) => {
    if (o.type !== 'group') return add(o);
    const box = document.createElement('details');
    box.className = 'obj-group';
    box.open = objectGroupExpansion.get(o.id) ?? true;
    box.dataset.groupId = o.id;
    const summary = document.createElement('summary');
    summary.className =
      'obj' + (selectionUnits([o.id]).every((id) => selected.has(id)) ? ' selected' : '');
    summary.appendChild(
      document.createTextNode(
        `${groupName(o.id)} (${o.parents.length} member${o.parents.length === 1 ? '' : 's'})`
      )
    );
    summary.onclick = (ev) => toggleObjectGroupDisclosure(ev, box, o);
    summary.onkeydown = (ev) => {
      if (ev.target !== summary) return;
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        toggleObjectGroupDisclosure(ev, box, o);
      }
    };
    summary.appendChild(
      toggle(o.visible ? '◉' : '○', () => {
        const before = snapshot();
        o.visible = !o.visible;
        for (const id of groupDescendants(o.id)) {
          const part = objectById(id);
          if (part?.type === 'point' && !part.visible && o.visible) showPointAndName(id, false);
          if (part) part.visible = o.visible;
        }
        commit(before);
      })
    );
    objectIconButton(summary.lastChild, o, 'visibility', o.visible);
    box.appendChild(summary);
    for (const parent of o.parents) {
      const child = objectById(parent);
      if (child) box.appendChild(grouped(child));
    }
    return box;
  };
  const defs = state.objects.filter((o) => o.type === 'isometry');
  if (defs.length) {
    const title = document.createElement('h3');
    title.textContent = 'Isometries';
    root.appendChild(title);
    defs.forEach((o) => root.appendChild(add(o)));
    const other = document.createElement('h3');
    other.textContent = 'Scene objects';
    root.appendChild(other);
  }
  for (const o of state.objects)
    if (o.type !== 'isometry' && !groupAncestry(o.id).length) root.appendChild(grouped(o));
}
function allTextTargets() {
  return contextIds()
    .map(objectById)
    .filter((o) => o && o.type === 'text');
}
// The placement of a text object: its own point (screen and model coordinates), or the place its pin gives it.
function textPosition(o) {
  if (!o) return null;
  if (o.pin && o.pin.target && objectById(o.pin.target)) {
    const pl = textPlacement(o, {
      point: (id) => {
        const r = resolve(id);
        return r && r.point ? r.point : null;
      },
      curve: (id, t) => {
        const r = resolve(id);
        const s = r ? samplesFor(r)[0] : null;
        if (!s || !s.length) return null;
        const i = Math.max(0, Math.min(s.length - 2, Math.round(t * (s.length - 1))));
        const p = s[i],
          q = s[Math.min(s.length - 1, i + 1)];
        return { point: p, tangent: H.unit(H.sub(q, p)) };
      },
    });
    return pl ? { point: pl.point } : null;
  }
  return { point: H.C(val(o.x), val(o.y)) };
}
// The control data a text object carries, with the defaults new text starts from.
function textProps(o) {
  return {
    text: String(o.text ?? ''),
    math: !!o.math,
    fs: o.fs || 'normal',
    align: textAlign(o),
    pin: o.pin || null,
  };
}
// The inline editor: a textarea over the canvas at the object's place, typeset underneath as it changes. Enter
// finishes, Shift+Enter is a new line, Escape cancels. A new text object exists only when it is finished.
let textEditor = null;
function openTextEditor(o, isNew) {
  closeTextEditor();
  const pos = textPosition(o);
  if (!pos) return;
  const s = toScreen(pos.point);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
  const wrap = document.createElement('div');
  wrap.id = 'textEditor';
  wrap.className = 'tex-editor';
  wrap.dataset.id = o.id;
  const ta = document.createElement('textarea');
  ta.id = 'textEditorInput';
  ta.className = 'tex-input';
  ta.spellcheck = false;
  ta.setAttribute('aria-label', 'Text (LaTeX; $x^2$ for maths)');
  ta.value = textProps(o).text;
  wrap.appendChild(ta);
  const view = document.createElement('div');
  view.id = 'textEditorView';
  view.className = 'tex-preview';
  wrap.appendChild(view);
  $('canvasWrap').appendChild(wrap);
  const place = () => {
    const size = textSize(o);
    wrap.style.left = s.x + 'px';
    wrap.style.top = s.y + 'px';
    wrap.style.fontSize = size.px + 'px';
    wrap.style.textAlign = textAlign(o);
    wrap.dataset.align = textAlign(o);
    ta.style.fontSize = size.px + 'px';
  };
  place();
  const preview = () => {
    const props = { text: ta.value, math: o.math, fs: o.fs, align: o.align };
    applyKatex(view, {
      content: props.text,
      math: props.math,
      color: styleColor(o.style || 'main'),
    });
  };
  preview();
  // Tab in the editor inserts two spaces rather than leaving it
  ta.addEventListener('input', preview);
  ta.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      cancelTextEditor();
      return;
    }
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      ev.stopPropagation();
      finishTextEditor();
      return;
    }
    if (ev.key === 'Enter' && ev.shiftKey) {
      ev.preventDefault();
      const t = ta;
      const i = t.selectionStart;
      t.value = t.value.slice(0, i) + '\n' + t.value.slice(t.selectionEnd);
      t.selectionStart = t.selectionEnd = i + 1;
      preview();
      return;
    }
    if (ev.key === 'Tab') {
      ev.preventDefault();
      const t = ta,
        i = t.selectionStart;
      t.value = t.value.slice(0, i) + '  ' + t.value.slice(t.selectionEnd);
      t.selectionStart = t.selectionEnd = i + 2;
      preview();
      return;
    }
    ev.stopPropagation();
  });
  // a click anywhere else finishes it (a pointer down outside the editor)
  const outside = (ev) => {
    if (!wrap.contains(ev.target)) finishTextEditor();
  };
  document.addEventListener('pointerdown', outside, true);
  textEditor = { o, isNew, wrap, ta, place, preview, outside, before: isNew ? null : snapshot() };
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
function closeTextEditor() {
  if (!textEditor) return;
  document.removeEventListener('pointerdown', textEditor.outside, true);
  textEditor.wrap.remove();
  textEditor = null;
}
function finishTextEditor() {
  if (!textEditor) return;
  const ed = textEditor;
  const text = ed.ta.value;
  closeTextEditor();
  if (ed.isNew) {
    if (!text.trim()) {
      selected = new Set();
      render();
      return;
    }
    const b = snapshot();
    commit(b);
    ed.o.text = text;
    commit(b);
    selected = new Set([ed.o.id]);
    render();
    statusHint('Text added: drag it on the figure, or edit it in the Selection panel.');
    return;
  }
  if (text !== String(ed.o.text)) {
    const b = ed.before;
    ed.o.text = text;
    commit(b);
  }
  render();
}
function cancelTextEditor() {
  if (!textEditor) return;
  const ed = textEditor;
  closeTextEditor();
  if (ed.isNew) {
    const i = state.objects.indexOf(ed.o);
    if (i >= 0) state.objects.splice(i, 1);
    selected = new Set();
    render();
  } else {
    restore(ed.before);
  }
}
// The Text tool: a click anywhere on the canvas (inside or outside the disk) starts a text object there.
function textClick(ev) {
  const p = pointerPos(ev),
    z = fromScreen(p);
  const b = snapshot();
  const o = newObject('text', {
    x: H.Num(z.x),
    y: H.Num(z.y),
    text: '',
    math: false,
    fs: 'normal',
    align: 'left',
    pin: null,
    visible: true,
  });
  selected = new Set([o.id]);
  autoFit = false;
  render();
  openTextEditor(o, true);
  statusHint(
    'Type the text (LaTeX; $x^2$ for maths). Enter finishes, Shift+Enter is a new line, Escape cancels.'
  );
}
// Pin a text object to an object: a point (anchored at it) or a curve (along it at a parameter). Pinning keeps the
// text where it is seen: a point's offset, or a curve's parameter and signed distance, are taken from its place now.
function pinTextTo(o, target) {
  const t = target && objectById(target);
  if (!t) return null;
  const r = resolve(t.id),
    now = textPosition(o);
  if (!r || !now) return null;
  if (r.point) {
    const d = H.sub(now.point, r.point);
    return { kind: 'point', target: t.id, offset: { x: d.x, y: d.y } };
  }
  const branch = samplesFor(r)[0];
  if (!branch || !branch.length) return null;
  let i = 0,
    best = Infinity;
  for (let k = 0; k < branch.length; k++) {
    const d = H.abs(H.sub(branch[k], now.point));
    if (d < best) {
      best = d;
      i = k;
    }
  }
  const t2 = branch.length > 1 ? i / (branch.length - 1) : 0.5;
  const q = textPlacement(
    { pin: { kind: 'curve', target: t.id, t: t2, offset: 0 } },
    {
      curve: (id, f) => {
        const br = samplesFor(resolve(id))[0];
        const j = Math.max(0, Math.min(br.length - 2, Math.round(f * (br.length - 1))));
        return { point: br[j], tangent: H.unit(H.sub(br[Math.min(br.length - 1, j + 1)], br[j])) };
      },
    }
  );
  const n = q ? { x: -q.tangent.y, y: q.tangent.x } : { x: 0, y: 1 };
  const off = H.dot(H.sub(now.point, q ? q.point : branch[i]), n);
  return { kind: 'curve', target: t.id, t: t2, offset: off };
}
// The text controls: in the Selection panel ('inspector') or as the entries of the context menu's Text submenu.
function textControls(root, o, where) {
  const b = () => snapshot();
  const lab = document.createElement('label');
  lab.textContent = 'Text (LaTeX)';
  const ta = document.createElement('textarea');
  ta.className = 'wide texprop';
  ta.id = 'textContent';
  ta.rows = 2;
  ta.value = String(o.text ?? '');
  ta.spellcheck = false;
  ta.addEventListener('change', () => {
    editObject(o, (x) => {
      x.text = ta.value;
    });
  });
  lab.appendChild(ta);
  root.appendChild(lab);
  const mathRow = document.createElement('label');
  mathRow.className = 'ovrow';
  const mathBox = document.createElement('input');
  mathBox.type = 'checkbox';
  mathBox.id = 'textMath';
  mathBox.checked = !!o.math;
  mathBox.onchange = () =>
    editObject(o, (x) => {
      x.math = mathBox.checked;
    });
  mathRow.append(mathBox, document.createTextNode(' display formula (no $$)'));
  root.appendChild(mathRow);
  const sizeRow = document.createElement('label');
  sizeRow.className = 'ovrow';
  sizeRow.textContent = 'Size';
  const sizeSel = document.createElement('select');
  sizeSel.id = 'textSize';
  for (const [key, v] of Object.entries(TEXT_SIZES)) {
    const op = document.createElement('option');
    op.value = key;
    op.textContent = key + ' (' + v.px + 'px)';
    sizeSel.appendChild(op);
  }
  sizeSel.value = o.fs || 'normal';
  {
    const apply = () =>
      editObject(o, (x) => {
        x.fs = sizeSel.value;
      });
    sizeSel.onchange = apply;
    sizeSel.oninput = apply;
  }
  sizeRow.appendChild(sizeSel);
  root.appendChild(sizeRow);
  const alignRow = document.createElement('label');
  alignRow.className = 'ovrow';
  alignRow.textContent = 'Align';
  const alignSel = document.createElement('select');
  alignSel.id = 'textAlign';
  for (const a of TEXT_ALIGN) {
    const op = document.createElement('option');
    op.value = a;
    op.textContent = a;
    alignSel.appendChild(op);
  }
  alignSel.value = textAlign(o);
  {
    const apply = () =>
      editObject(o, (x) => {
        x.align = alignSel.value;
      });
    alignSel.onchange = apply;
    alignSel.oninput = apply;
  }
  alignRow.appendChild(alignSel);
  root.appendChild(alignRow);
  // colour: the object's style, as every other object's is chosen
  const colRow = document.createElement('label');
  colRow.className = 'ovrow';
  colRow.textContent = 'Colour';
  const colSel = document.createElement('select');
  colSel.id = 'textColour';
  for (const name of STYLE_KEYS) {
    const op = document.createElement('option');
    op.value = name;
    op.textContent = name;
    colSel.appendChild(op);
  }
  colSel.value = o.style || 'main';
  colSel.onchange = () => {
    const before = snapshot();
    o.style = colSel.value;
    commit(before);
  };
  colRow.appendChild(colSel);
  root.appendChild(colRow);
  // pinning
  const pinRow = document.createElement('div');
  pinRow.className = 'ovrow';
  pinRow.textContent =
    'Pinned to: ' +
    (o.pin && objectById(o.pin.target)
      ? (objectById(o.pin.target).label || o.pin.target) + ' (' + o.pin.kind + ')'
      : 'nothing');
  root.appendChild(pinRow);
  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.id = 'textPin';
  pinBtn.className = 'wide small';
  pinBtn.textContent = o.pin ? 'Unpin' : 'Pin to the selected object';
  pinBtn.disabled = !o.pin && selected.size !== 1;
  pinBtn.onclick = () => {
    if (o.pin) {
      editObject(o, (x) => {
        x.pin = null;
      });
      return;
    }
    const target = [...selected].find((id) => id !== o.id);
    const pin = target && pinTextTo(o, target);
    if (!pin) {
      message('Select the object to pin to as well as this text (shift-click), then pin.', true);
      return;
    }
    editObject(o, (x) => {
      x.pin = pin;
    });
  };
  root.appendChild(pinBtn);
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.id = 'textEdit';
  edit.className = 'wide small';
  edit.textContent = 'Edit the text inline';
  edit.onclick = () => openTextEditor(o, false);
  root.appendChild(edit);
}
function textSubmenu() {
  const targets = allTextTargets();
  const one = targets[0];
  return [
    { header: targets.length > 1 ? targets.length + ' text objects' : 'Text' },
    ...targets.map((o) => ({
      label:
        'Edit “' +
        String(o.text || '').slice(0, 18) +
        (String(o.text || '').length > 18 ? '' : '') +
        '”',
      action: () => openTextEditor(o, false),
    })),
    { header: 'Size' },
    ...Object.keys(TEXT_SIZES).map((k) => ({
      label: k,
      action: () => {
        const b = snapshot();
        for (const o of targets) o.fs = k;
        commit(b);
      },
    })),
    { header: 'Align' },
    ...TEXT_ALIGN.map((a) => ({
      label: a,
      action: () => {
        const b = snapshot();
        for (const o of targets) o.align = a;
        commit(b);
      },
    })),
    { header: 'Colour' },
    ...STYLE_KEYS.map((k) => ({
      label: k,
      action: () => {
        const b = snapshot();
        for (const o of targets) o.style = k;
        commit(b);
      },
    })),
    { header: 'Pin' },
    {
      label: 'Pin to the other selected object',
      action: () => {
        const b = snapshot();
        const ids = contextIds();
        for (const o of targets) {
          const target = ids.find((id) => id !== o.id);
          const pin = target && pinTextTo(o, target);
          if (pin) o.pin = pin;
        }
        commit(b);
      },
    },
    {
      label: 'Unpin',
      action: () => {
        const b = snapshot();
        for (const o of targets) o.pin = null;
        commit(b);
      },
    },
    { header: 'Content' },
    {
      label: 'Display formula (no $$)',
      action: () => {
        const b = snapshot();
        for (const o of targets) o.math = !o.math;
        commit(b);
      },
    },
  ];
}
// A one-line prompt, through window.prompt when it is there: returns the new value, or null for cancel/no answer.
function askText(title, value) {
  try {
    return window.prompt(title, value);
  } catch (e) {
    return null;
  }
}
function field(parent, label, value, onchange, placeholder = '') {
  const lab = document.createElement('label');
  lab.textContent = label;
  const inp = document.createElement('input');
  inp.className = 'wide';
  inp.value = value;
  inp.placeholder = placeholder;
  inp.onchange = () => {
    try {
      onchange(inp.value);
    } catch (e) {
      message(e.message, true);
      schedule();
    }
  };
  lab.appendChild(inp);
  parent.appendChild(lab);
  return inp;
}
// Degree suffixes stay exact: 60deg becomes 60*pi/180. Unsuffixed inputs are radians.
function parseAngleExpr(text) {
  const m = /^(.*?)(?:deg|°)\s*$/i.exec(String(text).trim().replaceAll('π', 'pi'));
  if (!m) return H.parseExpr(String(text).replaceAll('π', 'pi'));
  return H.Op('*', H.parseExpr(m[1]), H.Op('/', H.Sym('pi'), H.Num(180)));
}
function angleField(parent, label, expr, replace) {
  const unit = ANGLE_UNITS.includes(state.angleUnit) ? state.angleUnit : 'radians',
    suffix = unit === 'degrees' ? ' (degrees)' : unit === 'pi' ? ' (multiples of π)' : ' (radians)';
  const shown = H.isNumericExpr(expr)
    ? formatAngle(val(expr), state.decimals, unit).text
    : H.pretty(expr);
  return field(parent, label + suffix, shown, (v) => replace(v ? parseAngleExpr(v) : expr));
}
function exactField(parent, label, expr, replace) {
  return H.isNumericExpr(expr)
    ? field(
        parent,
        label,
        '',
        (v) => replace(v ? H.parseExpr(v) : H.Num(val(expr))),
        fmt(val(expr))
      )
    : field(parent, label, H.pretty(expr), (v) => replace(v ? H.parseExpr(v) : expr));
}
// Groups are recursive scene structure. Their geometry still comes from their ordinary members.
