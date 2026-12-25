// Tool options fold away when a narrow window needs the room; the state is remembered for the session.
let toolOptionsOpen = true;
function setToolOptionsOpen(open) {
  toolOptionsOpen = !!open;
  const body = $('toolOptionsBody'),
    btn = $('toolOptionsFold');
  if (body) body.hidden = !toolOptionsOpen;
  if (btn) {
    btn.setAttribute('aria-expanded', String(toolOptionsOpen));
    btn.textContent = (toolOptionsOpen ? '▾ ' : '▸ ') + 'Tool options';
  }
}
let isometrySelection = [];
function isoOptionsFor(mode) {
  if (['reflect', 'translate', 'glide'].includes(mode))
    return state.objects.filter((o) => o.type === 'geodesic');
  if (mode === 'parabolic') return state.objects.filter((o) => o.type === 'point' && o.ideal);
  if (mode === 'inverse' || mode === 'compose')
    return state.objects.filter((o) => o.type === 'isometry');
  return state.objects.filter((o) => o.type === 'point');
}
function isoObjectName(o) {
  if (o.groupId) {
    const c = objectById(o.groupId),
      names = {
        g0: 'side a',
        g1: 'side b',
        g2: 'side c',
        side0: 'side a',
        side1: 'side b',
        side2: 'side c',
        perp0: 'α common perpendicular',
        perp1: 'β common perpendicular',
        perp2: 'γ common perpendicular',
        'perp-side0': 'α common perpendicular',
        'perp-side1': 'β common perpendicular',
        'perp-side2': 'γ common perpendicular',
      };
    if (c) return (names[o.partKey] || o.partKey) + ' of ' + c.internal + ' generalized triangle';
  }
  if (o.label) return o.label;
  if (o.type === 'geodesic') {
    const pts = o.parents
      .map((id) => objectById(id))
      .filter((x) => x && x.type === 'point')
      .map((x) => x.label)
      .filter(Boolean);
    if (pts.length === 2) return `geodesic through ${pts[0]} and ${pts[1]}`;
  }
  return o.type + ' ' + o.id;
}
let isoReferenceId = null,
  isoCanvasPick = null;
function isoPreview(id) {
  isoReferenceId = id;
  schedule();
}
function startIsoCanvasPick(index) {
  isoCanvasPick = { index, mode: $('isoMode').value };
  $('isometryDialog').close();
  message(
    `Click a ${$('isoMode').value === 'pair' ? ['source A', 'source B', 'target A′', 'target B′'][index] : 'reference'} on the canvas. Escape cancels.`
  );
}
function isoCanvasPointer(ev) {
  if (isoCanvasPick === null) return false;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  const id = pickAtScreenPoint(pointerPos(ev)),
    options = isoOptionsFor(isoCanvasPick.mode);
  if (!options.some((o) => o.id === id)) {
    message(
      'That is not a valid reference for this definition; choose another object or press Escape.',
      true
    );
    return true;
  }
  $('isoRef' + isoCanvasPick.index).value = id;
  isoPreview(id);
  isoCanvasPick = null;
  $('isometryDialog').showModal();
  return true;
}
function refreshIsoDefinition() {
  const mode = $('isoMode').value,
    count =
      mode === 'pair'
        ? 4
        : ['reflect', 'rotate', 'translate', 'glide', 'parabolic', 'inverse'].includes(mode)
          ? 1
          : 0,
    host = $('isoReferences');
  host.replaceChildren();
  for (let i = 0; i < count; i++) {
    const lab = document.createElement('label'),
      select = document.createElement('select');
    select.id = 'isoRef' + i;
    lab.textContent =
      mode === 'pair'
        ? ['A', 'B', 'A′', 'B′'][i]
        : mode === 'rotate' || mode === 'parabolic'
          ? 'Point'
          : 'Reference';
    for (const o of isoOptionsFor(mode)) {
      const op = document.createElement('option');
      op.value = o.id;
      op.textContent = isoObjectName(o);
      op.title = op.textContent;
      select.appendChild(op);
    }
    select.onfocus = select.onchange = () => isoPreview(select.value);
    lab.onmouseenter = () => isoPreview(select.value);
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.textContent = 'Pick on canvas';
    pick.title = 'Choose this reference by clicking an object on the canvas';
    pick.onclick = () => startIsoCanvasPick(i);
    lab.append(select, pick);
    host.appendChild(lab);
  }
  if (count) isoPreview($('isoRef0').value);
  $('isoParamRow').hidden = ['reflect', 'pair', 'compose', 'inverse', 'matrix'].includes(mode);
  $('isoParamLabel').textContent =
    mode === 'rotate' ? 'Angle (radians or degrees)' : 'Signed length / t';
  $('isoReflectedRow').hidden = !['pair', 'matrix'].includes(mode);
  $('isoMatrix').hidden = mode !== 'matrix';
  const components = $('isoComponents');
  components.replaceChildren();
  if (mode === 'compose') {
    const title = document.createElement('strong');
    title.textContent = 'Components (selection order is composition order)';
    components.appendChild(title);
    for (const o of state.objects)
      if (o.type === 'isometry') {
        const lab = document.createElement('label');
        lab.className = 'row';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = o.id;
        cb.className = 'iso-component';
        lab.onmouseenter = () => isoPreview(o.id);
        lab.append(cb, document.createTextNode(isoObjectName(o)));
        components.appendChild(lab);
      }
  }
}
function createInlineIsometry() {
  const mode = $('isoMode').value,
    parents = Array.from(
      {
        length:
          mode === 'pair'
            ? 4
            : ['reflect', 'rotate', 'translate', 'glide', 'parabolic', 'inverse'].includes(mode)
              ? 1
              : 0,
      },
      (_, i) => $('isoRef' + i)?.value
    ).filter(Boolean),
    label =
      $('isoName').value.trim() ||
      `${ISOMETRY_TYPES[mode]} ${state.objects.filter((o) => o.type === 'isometry').length + 1}`,
    props = { mode, parents, label };
  if (mode === 'rotate') props.angle = parseAngleExpr($('isoParam').value);
  else if (['translate', 'glide'].includes(mode)) props.distance = H.parseExpr($('isoParam').value);
  else if (mode === 'parabolic') props.t = H.parseExpr($('isoParam').value);
  props.reflected = $('isoReflected').checked;
  if (mode === 'compose')
    props.components = [...document.querySelectorAll('.iso-component:checked')].map((x) => x.value);
  if (mode === 'compose' && !props.components.length)
    throw Error('Select at least one isometry to compose');
  if (mode === 'matrix')
    props.matrix = [
      ['isoM00', 'isoM01'],
      ['isoM10', 'isoM11'],
    ].map((row) => row.map((id) => H.parseExpr($(id).value)));
  if (mode === 'matrix') isometryTransform(props, new Set());
  return newObject('isometry', props).id;
}
function initIsometryDialog() {
  $('isoExisting').onchange = () => {
    $('isoInline').hidden = !!$('isoExisting').value;
    $('isoError').textContent = '';
  };
  $('isoMode').onchange = refreshIsoDefinition;
  $('isoCancel').onclick = () => {
    isoReferenceId = null;
    $('isometryDialog').close();
  };
  $('isometryDialog').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('isometryDialog').close();
    }
  });
  $('isometryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const before = snapshot();
    try {
      const id = $('isoExisting').value || createInlineIsometry();
      applySelection(
        isometrySelection,
        id,
        $('isoAction').value,
        Math.max(1, parseInt($('isoCopies').value) || 1),
        before
      );
      isoReferenceId = null;
      $('isometryDialog').close();
    } catch (err) {
      restore(before);
      $('isoError').textContent = err.message;
    }
  });
}
