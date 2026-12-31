const ISO_CREATOR_META = {
  reflect: {
    label: 'Reflection',
    icon: '↔',
    steps: ['Choose a geodesic, or the first of two axis points', 'Choose the second axis point'],
  },
  rotate: {
    label: 'Rotation',
    icon: '↻',
    steps: ['Choose the centre', 'Choose a point, or enter an angle and Save', 'Choose its image'],
  },
  translate: {
    label: 'Translation',
    icon: '→',
    steps: [
      'Choose two axis points, or an axis geodesic',
      'Choose Q for d(P,Q), or enter a signed distance',
    ],
  },
  glide: {
    label: 'Glide reflection',
    icon: '⇢',
    steps: [
      'Choose two axis points, or an axis geodesic',
      'Choose Q for d(P,Q), or enter a signed distance',
    ],
  },
  parabolic: {
    label: 'Parabolic',
    icon: '∞',
    steps: [
      'Choose the ideal fixed point',
      'Choose a finite point, or enter t and Save',
      'Choose its image; it is projected to the horocycle',
    ],
  },
  pair: {
    label: 'A,B ↦ A′,B′',
    icon: '↦',
    steps: ['Choose A', 'Choose B', 'Choose A′', 'Choose B′'],
  },
  compose: {
    label: 'Composition',
    icon: '∘',
    steps: ['Choose saved isometries in composition order, then Done'],
  },
  inverse: { label: 'Inverse', icon: '⁻¹', steps: ['Choose one saved isometry'] },
  matrix: {
    label: 'Matrix',
    icon: '▦',
    steps: ['Enter and validate a half-plane SL(2,R) or disk PSL(2,C) matrix'],
  },
};
let isoCreator = null,
  isoApplyId = null,
  isoApplyAction = 'copy',
  isoTransformPreviewId = null;
function expressionText(e, fallback = '') {
  return e == null ? fallback : H.isNumericExpr(e) ? String(Number(e.v)) : H.pretty(e);
}
function beginIsometryCreator(mode = 'reflect', editId = null) {
  const old = editId && objectById(editId);
  if (old && old.type !== 'isometry') return;
  isoCreator = {
    mode: ISO_CREATOR_META[mode] ? mode : 'reflect',
    refs: old ? [...old.parents] : [],
    editId,
    before: snapshot(),
    components: old ? [...(old.components || [])] : [],
    name: old ? old.label : autoIsometryName(mode),
    param: '1',
    useTyped: false,
    reflected: !!old?.reflected,
    chart: old?.matrixChart || 'uhp',
    matrix: old?.matrix
      ? old.matrix.map((r) => r.map((x) => expressionText(x)))
      : [
          ['1', '0'],
          ['0', '1'],
        ],
    matrixImag: old?.matrixImag
      ? old.matrixImag.map((r) => r.map((x) => expressionText(x, '0')))
      : [
          ['0', '0'],
          ['0', '0'],
        ],
    notice: '',
    error: '',
  };
  if (old?.mode === 'rotate') isoCreator.param = expressionText(old.angle, 'pi/3');
  else if (old?.mode === 'parabolic') isoCreator.param = expressionText(old.t, '1');
  else if (old) isoCreator.param = expressionText(old.distance, '1');
  setTool('newIsometry');
  refreshIsometryCreatorUI();
}
function isometryCreatorPointTypes() {
  return ['rotate', 'parabolic', 'pair'].includes(isoCreator?.mode);
}
function isometryCreatorCandidateAllowed(id) {
  const c = isoCreator,
    o = objectById(id);
  if (!c || !o) return false;
  if (c.mode === 'compose' || c.mode === 'inverse')
    return o.type === 'isometry' && o.id !== c.editId;
  if (['reflect', 'translate', 'glide'].includes(c.mode) && !c.refs.length)
    return o.type === 'point' || o.type === 'geodesic';
  if (c.mode === 'reflect') return o.type === 'point';
  if (c.mode === 'translate' || c.mode === 'glide')
    return c.refs.length && objectById(c.refs[0])?.type === 'point' && o.type === 'point';
  if (c.mode === 'parabolic' && !c.refs.length) return o.type === 'point' && !!o.ideal;
  return isometryCreatorPointTypes() && o.type === 'point';
}
function isometryCreatorAxis(c) {
  const first = objectById(c.refs[0]);
  if (first?.type === 'geodesic') return first.id;
  if (c.refs.length >= 2 && c.refs.every((id) => objectById(id)?.type === 'point'))
    return newObject('geodesic', { parents: [...c.refs], style: 'construction', label: '' }).id;
  throw Error('Choose an axis geodesic or two axis points');
}
// Build the saved definition from the creator. Parents are [axis] for reflection;
// [centre] with a typed angle or [centre,P,Q] for rotation; [axis] with a typed distance or
// [axis,P,Q] for translation/glide; [ideal] with typed t or [ideal,P,Q] for parabolic;
// [A,B,A′,B′] for pair and [isometry] for inverse. Composition stores components instead;
// matrix mode stores chart and matrix entries rather than point parents.
function isometryCreatorProps(validate = true) {
  const c = isoCreator;
  if (!c) throw Error('No isometry is being edited');
  const props = {
    mode: c.mode,
    parents: [],
    label: c.name.trim() || autoIsometryName(c.mode, c.editId),
    reflected: c.reflected,
  };
  if (c.mode === 'reflect') props.parents = [isometryCreatorAxis(c)];
  else if (c.mode === 'rotate') {
    if (c.refs.length < 1) throw Error('Choose the rotation centre');
    props.parents = [...c.refs];
    if (c.refs.length >= 3 && !c.useTyped)
      props.angle = H.Num(
        rotationAngleFromPoints(
          resolve(c.refs[0]).point,
          resolve(c.refs[1]).point,
          resolve(c.refs[2]).point
        )
      );
    else {
      props.parents = c.refs.slice(0, 1);
      props.angle = parseAngleExpr(c.param);
    }
  } else if (c.mode === 'translate' || c.mode === 'glide') {
    const axis = isometryCreatorAxis(c),
      first = objectById(c.refs[0]);
    props.parents = [axis];
    props.distance = H.parseExpr(c.param);
    if (first?.type === 'point' && c.refs.length >= 2 && !c.useTyped) {
      props.parents = [axis, ...c.refs];
      props.distance = H.Num(
        signedAxisDistance(
          resolve(axis).directedGeo || resolve(axis).geo,
          resolve(c.refs[0]).point,
          resolve(c.refs[1]).point
        )
      );
    }
  } else if (c.mode === 'parabolic') {
    if (!c.refs.length) throw Error('Choose the ideal fixed point');
    props.parents = [...c.refs];
    props.t = H.parseExpr(c.param);
    if (c.refs.length >= 3 && !c.useTyped) {
      const data = parabolicMapData(...c.refs.map((id) => resolve(id).point));
      props.t = H.Num(data.t);
      c.notice = data.projected
        ? 'The target was off the horocycle; its projection onto the horocycle is used.'
        : 'The target lies on the horocycle.';
    } else props.parents = c.refs.slice(0, 1);
  } else if (c.mode === 'pair') {
    if (c.refs.length !== 4) throw Error('Choose A, B, A′ and B′');
    props.parents = [...c.refs];
    const [A, B, A1, B1] = props.parents.map((id) => resolve(id).point),
      mismatch = Math.abs(H.dist(A, B) - H.dist(A1, B1));
    if (mismatch > 1e-9)
      throw Error(`Distance mismatch: |d(A,B) − d(A′,B′)| = ${mismatch.toPrecision(4)} > 10⁻⁹`);
  } else if (c.mode === 'compose') {
    if (!c.components.length) throw Error('Choose at least one saved isometry');
    props.components = [...c.components];
  } else if (c.mode === 'inverse') {
    if (c.refs.length !== 1) throw Error('Choose one saved isometry');
    props.parents = [...c.refs];
  } else if (c.mode === 'matrix') {
    props.matrixChart = c.chart;
    props.matrix = c.matrix.map((row) =>
      row.map((x) => {
        const expr = H.parseExpr(x);
        finiteExpression(expr, 'Matrix entries');
        return expr;
      })
    );
    if (c.chart === 'disk')
      props.matrixImag = c.matrixImag.map((row) =>
        row.map((x) => {
          const expr = H.parseExpr(x);
          finiteExpression(expr, 'Matrix entries');
          return expr;
        })
      );
  }
  if (validate) isometryTransform(props, new Set());
  return props;
}
function saveIsometryCreator() {
  const c = isoCreator;
  if (!c) return false;
  try {
    const props = isometryCreatorProps(),
      before = c.before,
      editing = c.editId && objectById(c.editId);
    let o;
    if (editing) {
      for (const key of [
        'parents',
        'components',
        'angle',
        'distance',
        't',
        'matrix',
        'matrixImag',
        'matrixChart',
        'reflected',
      ])
        delete editing[key];
      Object.assign(editing, props);
      o = editing;
    } else o = newObject('isometry', props);
    const notice = c.notice;
    selected = new Set([o.id]);
    isoCreator = null;
    commit(before);
    setTool('select');
    showTab('isometries');
    message((editing ? 'Updated ' : 'Saved ') + o.label + (notice ? ' — ' + notice : '.'));
    return o;
  } catch (e) {
    c.error = e.message;
    refreshIsometryCreatorUI();
    message(e.message, true);
    return null;
  }
}
function isometryCreatorReady() {
  const c = isoCreator;
  if (!c) return false;
  try {
    switch (c.mode) {
      case 'reflect':
        return (
          (c.refs.length === 1 && objectById(c.refs[0])?.type === 'geodesic') || c.refs.length === 2
        );
      case 'rotate':
        return c.refs.length >= 1;
      case 'translate':
      case 'glide':
        return c.refs.length && (objectById(c.refs[0])?.type === 'geodesic' || c.refs.length === 2);
      case 'parabolic':
        return c.refs.length >= 1;
      case 'pair':
        return c.refs.length === 4;
      case 'compose':
        return c.components.length > 0;
      case 'inverse':
        return c.refs.length === 1;
      case 'matrix':
        return true;
      default:
        return false;
    }
  } catch (e) {
    return false;
  }
}
function isometryCreatorClick(ev) {
  const c = isoCreator;
  if (!c || ['compose', 'inverse', 'matrix'].includes(c.mode)) return;
  const z = fromScreen(pointerPos(ev)),
    picked = objectById(pickAtScreenPoint(pointerPos(ev)));
  c.error = '';
  try {
    if (
      picked &&
      isometryCreatorCandidateAllowed(picked.id) &&
      ['reflect', 'translate', 'glide'].includes(c.mode) &&
      !c.refs.length &&
      picked.type === 'geodesic'
    )
      c.refs.push(picked.id);
    else {
      if (!isometryCreatorPointTypes() && !['reflect', 'translate', 'glide'].includes(c.mode))
        return message('Choose the requested reference.', true);
      const id = ensurePoint(ev, z);
      if (!isometryCreatorCandidateAllowed(id))
        return message(
          c.mode === 'parabolic' && !c.refs.length
            ? 'The fixed point must be ideal.'
            : 'Choose the requested point.',
          true
        );
      c.refs.push(id);
    }
    c.useTyped = false;
    if (c.mode === 'rotate' && c.refs.length >= 3)
      c.param = expressionText(
        H.Num(
          rotationAngleFromPoints(
            resolve(c.refs[0]).point,
            resolve(c.refs[1]).point,
            resolve(c.refs[2]).point
          )
        )
      );
    else if (['translate', 'glide'].includes(c.mode) && c.refs.length >= 2)
      c.param = expressionText(
        H.Num(
          signedAxisDistance(
            H.geodesicFromPoints(resolve(c.refs[0]).point, resolve(c.refs[1]).point),
            resolve(c.refs[0]).point,
            resolve(c.refs[1]).point
          )
        )
      );
    // A complete reference set is only a candidate. Let the user review the
    // generated name and units before committing through the advertised Save.
    refreshIsometryCreatorUI();
  } catch (e) {
    c.error = e.message;
    refreshIsometryCreatorUI();
    message(e.message, true);
  }
  schedule();
}
function isometryCreatorPrompt(c) {
  const meta = ISO_CREATOR_META[c.mode],
    at = Math.min(c.refs.length, meta.steps.length - 1);
  if (['translate', 'glide'].includes(c.mode) && c.refs.length >= 2) {
    const names = c.refs.map((id) => objectById(id)?.label || id);
    return c.useTyped
      ? `Using typed signed distance ${c.param}; axis through the two points.`
      : `Using d(${names[0]},${names[1]}) = ${c.param} through the two axis points.`;
  }
  if (c.mode === 'rotate' && c.refs.length >= 3)
    return c.useTyped ? `Using typed angle ${c.param}.` : `Using the three-point angle ${c.param}.`;
  return meta.steps[at];
}
function refreshIsometryCreatorUI() {
  const c = isoCreator;
  if (!c || !$('isoCreatorTypes')) return;
  const types = $('isoCreatorTypes');
  types.replaceChildren();
  for (const [mode, meta] of Object.entries(ISO_CREATOR_META)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'iso-type' + (mode === c.mode ? ' active' : '');
    b.dataset.isoMode = mode;
    b.title = meta.label;
    b.setAttribute('aria-label', meta.label);
    b.setAttribute('aria-pressed', String(mode === c.mode));
    b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><text x="10" y="14" text-anchor="middle" font-size="13" fill="currentColor">${meta.icon}</text></svg><span class="iso-type-name">${meta.label}</span>`;
    b.onclick = () => {
      const edit = c.editId;
      beginIsometryCreator(mode, edit && objectById(edit)?.mode === mode ? edit : null);
    };
    types.appendChild(b);
  }
  const meta = ISO_CREATOR_META[c.mode],
    at = Math.min(c.refs.length, meta.steps.length - 1);
  $('isoCreatorPrompt').textContent = isometryCreatorPrompt(c);
  const dots = $('isoCreatorDots');
  dots.replaceChildren();
  for (let i = 0; i < meta.steps.length; i++) {
    const d = document.createElement('i');
    d.className = i < c.refs.length ? 'done' : i === at ? 'current' : '';
    dots.appendChild(d);
  }
  const fields = $('isoCreatorFields');
  fields.replaceChildren();
  const addLabel = (text, input) => {
      const l = document.createElement('label');
      l.append(document.createTextNode(text), input);
      fields.appendChild(l);
      return input;
    },
    input = (id, value, oninput, width) => {
      const e = document.createElement('input');
      e.id = id;
      e.value = value;
      e.spellcheck = false;
      if (width) e.style.width = width + 'px';
      e.oninput = () => oninput(e.value);
      return e;
    };
  addLabel(
    'Name',
    input('isoCreatorName', c.name, (v) => (c.name = v), 72)
  );
  if (['rotate', 'translate', 'glide', 'parabolic'].includes(c.mode))
    addLabel(
      c.mode === 'rotate' ? 'or angle' : c.mode === 'parabolic' ? 'or t' : 'signed distance',
      input(
        'isoCreatorParam',
        c.param,
        (v) => {
          c.param = v;
          c.useTyped = true;
          toolInstruction(isometryCreatorPrompt(c));
        },
        90
      )
    );
  if (c.mode === 'pair') {
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'isoCreatorReflected';
    cb.checked = c.reflected;
    cb.onchange = () => (c.reflected = cb.checked);
    addLabel('reflected', cb);
  }
  if (c.mode === 'compose' || c.mode === 'inverse') {
    const host = document.createElement('span');
    host.id = c.mode === 'compose' ? 'isoCreatorComponents' : 'isoCreatorInverse';
    host.className = 'iso-saved';
    for (const o of state.objects.filter((o) => o.type === 'isometry' && o.id !== c.editId)) {
      const b = document.createElement('button');
      b.type = 'button';
      const selectedId = c.mode === 'compose' ? c.components.includes(o.id) : c.refs[0] === o.id;
      b.className = 'iso-choice' + (selectedId ? ' active' : '');
      b.dataset.isoReference = o.id;
      b.textContent = o.label;
      b.setAttribute('aria-pressed', String(selectedId));
      b.onmouseenter = () => previewSavedIsometry(o.id);
      b.onmouseleave = clearTransformPreview;
      b.onclick = () => {
        if (c.mode === 'compose') {
          const i = c.components.indexOf(o.id);
          if (i >= 0) c.components.splice(i, 1);
          else c.components.push(o.id);
        } else c.refs = c.refs[0] === o.id ? [] : [o.id];
        refreshIsometryCreatorUI();
      };
      host.appendChild(b);
    }
    fields.appendChild(host);
  }
  if (c.mode === 'matrix') {
    const chart = document.createElement('select');
    chart.id = 'isoMatrixChart';
    for (const [value, text] of [
      ['uhp', 'SL(2,R) half-plane'],
      ['disk', 'PSL(2,C) disk'],
    ]) {
      const op = document.createElement('option');
      op.value = value;
      op.textContent = text;
      chart.appendChild(op);
    }
    chart.value = c.chart;
    chart.onchange = () => {
      c.chart = chart.value;
      refreshIsometryCreatorUI();
    };
    addLabel('chart', chart);
    const grid = document.createElement('span');
    grid.className = 'iso-matrix-fields';
    for (let i = 0; i < 4; i++) {
      const disk = c.chart === 'disk',
        re = !disk || i % 2 === 0,
        row = disk ? 0 : Math.floor(i / 2),
        col = disk ? Math.floor(i / 2) : i % 2,
        source = re ? c.matrix : c.matrixImag,
        value = source[row][col],
        id = 'isoCreatorM' + i;
      grid.appendChild(input(id, value, (v) => (source[row][col] = v), 52));
      const el = grid.lastChild,
        name = col ? 'b' : 'a';
      el.title = (re ? 'Real ' : 'Imaginary ') + name + (disk ? '' : ' ' + row + ',' + col);
      el.setAttribute('aria-label', el.title);
    }
    fields.appendChild(grid);
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = c.reflected;
    cb.onchange = () => (c.reflected = cb.checked);
    addLabel('conjugated', cb);
  }
  toolInstruction(c.error || isometryCreatorPrompt(c), !!c.error);
  $('isoCreatorBack').disabled = !c.refs.length && !c.components.length;
  $('isoCreatorSave').disabled = !isometryCreatorReady();
  $('isoCreatorSave').textContent =
    c.mode === 'compose' ? 'Done' : c.editId ? 'Save changes' : 'Save';
  $('isoCreatorError').textContent = c.error || c.notice;
  $('isoCreatorError').removeAttribute('data-error');
  if (c.error) $('isoCreatorError').dataset.error = 'true';
}
function isometryCreatorBack() {
  const c = isoCreator;
  if (!c) return;
  if (c.mode === 'compose') c.components.pop();
  else c.refs.pop();
  c.error = '';
  c.useTyped = false;
  refreshIsometryCreatorUI();
  schedule();
}
function previewSavedIsometry(id) {
  isoTransformPreviewId = id;
  renderSelectionHighlights();
}
function clearTransformPreview() {
  isoTransformPreviewId = null;
  renderSelectionHighlights();
}
function isometryDescription(o) {
  let data = '';
  try {
    if (o.mode === 'rotate')
      data =
        o.parents.length >= 3
          ? isoObjectName(objectById(o.parents[1])) +
            ' ↦ ' +
            isoObjectName(objectById(o.parents[2]))
          : formatAngle(val(o.angle), state.decimals, state.angleUnit).text;
    else if (o.mode === 'translate' || o.mode === 'glide')
      data =
        (o.parents.length >= 3 && !o.distanceEdited
          ? fmt(
              signedAxisDistance(
                resolve(o.parents[0]).directedGeo || resolve(o.parents[0]).geo,
                resolve(o.parents[1]).point,
                resolve(o.parents[2]).point
              )
            )
          : H.pretty(o.distance)) +
        ' along ' +
        isoObjectName(objectById(o.parents[0]));
    else if (o.mode === 'parabolic')
      data =
        'fixed ' +
        isoObjectName(objectById(o.parents[0])) +
        '; t = ' +
        (o.parents.length >= 3
          ? fmt(parabolicMapData(...o.parents.map((id) => resolve(id).point)).t)
          : H.pretty(o.t));
    else if (o.mode === 'compose')
      data = (o.components || []).map((id) => objectById(id)?.label || id).join(' ∘ ');
    else if (o.mode === 'matrix')
      data = o.matrixChart === 'disk' ? 'disk SU(1,1) / PSL(2,C)' : 'half-plane SL(2,R) / PGL(2,R)';
    else data = o.parents.map((id) => isoObjectName(objectById(id))).join(', ');
    const r = resolve(o.id);
    if (r?.kind === 'error') return data + '; ' + r.error;
    const info = ISO.info(r.transform);
    return (data ? data + '; ' : '') + info.kind + ', trace ' + fmt(info.trace);
  } catch (e) {
    return e.message;
  }
}
function isometryDeletionClosure(id) {
  const defs = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of state.objects)
      if (
        o.type === 'isometry' &&
        !defs.has(o.id) &&
        (o.parents.some((p) => defs.has(p)) || (o.components || []).some((p) => defs.has(p)))
      ) {
        defs.add(o.id);
        changed = true;
      }
  }
  const images = state.objects
    .filter((o) => o.type === 'image' && defs.has(o.isometryId || o.parents[1]))
    .map((o) => o.id);
  return { defs, images };
}
async function deleteSavedIsometry(id) {
  const o = objectById(id);
  if (!o) return;
  const { defs, images } = isometryDeletionClosure(id);
  if (images.length) {
    const choice = await Dialogs.askChoice({
      title: 'Delete isometry',
      message: `${images.length} linked image${images.length === 1 ? '' : 's'} depend on ${o.label}. Detach them and delete the isometry? Keep everything leaves them unchanged.`,
      anchor: document.querySelector(`[data-isometry-id="${id}"]`) || null,
      choices: [
        { id: 'delete', label: 'Detach and delete', primary: true },
        { id: 'keep', label: 'Keep everything', safe: true },
      ],
    });
    if (choice !== 'delete') return;
  }
  const before = snapshot();
  try {
    if (images.length) detachImages(images, before, false);
    for (const def of defs) deleteObject(def);
    commit(before);
    message(
      `Deleted ${o.label}${images.length ? ' and detached ' + images.length + ' linked image' + (images.length === 1 ? '' : 's') : ''}.`
    );
  } catch (e) {
    restore(before);
    message(e.message, true);
  }
}
function duplicateSavedIsometry(id) {
  const old = objectById(id);
  if (!old) return;
  const before = snapshot(),
    copy = JSON.parse(JSON.stringify(old));
  delete copy.id;
  const o = newObject('isometry', { ...copy, label: autoIsometryName(old.mode) });
  selected = new Set([o.id]);
  commit(before);
  message('Duplicated as ' + o.label + '.');
}
function applySavedIsometry(id, ids = [...selected], stay = false) {
  try {
    if (!id || !objectById(id)) throw Error('Choose a saved isometry');
    const targets = applySourceIds(ids);
    if (!targets.length) {
      isoApplyId = id;
      setTool('applyIsometry');
      message(
        'Click objects one by one to apply ' + (objectById(id)?.label || 'the isometry') + '.'
      );
      return [];
    }
    const made = applySelection(
      targets,
      id,
      isoApplyAction,
      Math.max(1, parseInt($('isoApplyCopies')?.value) || 1)
    );
    if (!stay) setTool('select');
    return made;
  } catch (e) {
    message(e.message, true);
    return [];
  }
}
const isometriesEditor = panelEditorLifecycle($('isometryList'), () => schedule());
function renderIsometries() {
  const root = $('isometryList');
  if (!root) return;
  const defer = isometriesEditor.defer(
    JSON.stringify([
      activeTab,
      [...selected].sort(),
      state.objects.filter((o) => o.type === 'isometry').map((o) => o.id),
    ])
  );
  if (defer) return;
  for (const o of state.objects)
    if (o.type === 'isometry' && !String(o.label || '').trim())
      o.label = autoIsometryName(o.mode, o.id);
  root.replaceChildren();
  const defs = state.objects.filter((o) => o.type === 'isometry');
  if (!defs.length) {
    const empty = document.createElement('div');
    empty.className = 'isometry-empty';
    empty.textContent = 'No saved isometries yet.';
    root.appendChild(empty);
  }
  for (const o of defs) {
    const linked = [...selected].some(
        (id) =>
          objectById(id)?.type === 'image' &&
          (objectById(id).isometryId || objectById(id).parents[1]) === o.id
      ),
      row = document.createElement('div');
    row.className =
      'isometry-row' + (selected.has(o.id) ? ' selected' : '') + (linked ? ' linked' : '');
    row.dataset.isometryId = o.id;
    row.tabIndex = 0;
    const head = document.createElement('div');
    head.className = 'isometry-head';
    const name = document.createElement('input');
    name.className = 'isometry-name';
    name.value = o.label;
    name.setAttribute('aria-label', 'Name of ' + o.id);
    name.onchange = () => {
      const before = snapshot();
      o.label = name.value.trim() || autoIsometryName(o.mode, o.id);
      commit(before);
    };
    const type = document.createElement('span');
    type.className = 'isometry-type';
    type.textContent = ISOMETRY_TYPES[o.mode];
    head.append(name, type);
    const desc = document.createElement('div');
    desc.className = 'isometry-description';
    desc.textContent = isometryDescription(o);
    const actions = document.createElement('div');
    actions.className = 'isometry-actions';
    for (const [label, fn] of [
      [
        'Apply',
        () => {
          isoApplyId = o.id;
          applySavedIsometry(o.id);
        },
      ],
      ['Edit', () => beginIsometryCreator(o.mode, o.id)],
      ['Duplicate', () => duplicateSavedIsometry(o.id)],
      ['Delete', () => deleteSavedIsometry(o.id)],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.isoAction = label.toLowerCase();
      b.onclick = (ev) => {
        ev.stopPropagation();
        fn();
      };
      actions.appendChild(b);
    }
    row.append(head, desc, actions);
    row.onclick = (ev) => {
      if (ev.target.closest('button,input')) return;
      selected = new Set([o.id]);
      schedule();
    };
    row.onkeydown = (ev) => {
      if (ev.key === 'Enter' && ev.target === row) {
        selected = new Set([o.id]);
        schedule();
      }
    };
    row.onmouseenter = () => previewSavedIsometry(o.id);
    row.onmouseleave = clearTransformPreview;
    root.appendChild(row);
  }
  if (tool === 'applyIsometry') renderIsometryApplyChoices();
}
function renderIsometryApplyChoices() {
  const host = $('isoApplyChoices');
  if (!host) return;
  host.replaceChildren();
  const defs = state.objects.filter((o) => o.type === 'isometry');
  if (!defs.some((o) => o.id === isoApplyId)) isoApplyId = defs[0]?.id || null;
  for (const o of defs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'iso-choice' + (o.id === isoApplyId ? ' active' : '');
    b.dataset.isoApplyId = o.id;
    b.textContent = o.label;
    b.title = isometryDescription(o);
    b.setAttribute('aria-pressed', String(o.id === isoApplyId));
    b.onclick = () => {
      isoApplyId = o.id;
      renderIsometryApplyChoices();
      message('Apply ' + o.label + ' to the selection, or click objects one by one.');
    };
    b.onmouseenter = () => previewSavedIsometry(o.id);
    b.onmouseleave = clearTransformPreview;
    host.appendChild(b);
  }
  if (!defs.length) {
    const span = document.createElement('span');
    span.className = 'small';
    span.textContent = 'No saved isometries';
    host.appendChild(span);
  }
  $('isoApplyNow').disabled = !isoApplyId;
  $('isoApplyPrompt').textContent = isoApplyId
    ? selected.size
      ? 'Ready for the current selection.'
      : 'Or click objects one by one.'
    : 'Create an isometry first.';
  if (tool === 'applyIsometry') toolInstruction($('isoApplyPrompt').textContent);
}
// Euclidean carriers in the disk chart. Finite segments and arcs retain samples solely to restrict intersections to the drawn part.
