function labelDisplay(o) {
  const specific = o && o.valueDisplay;
  return specific === 'decimal' || specific === 'exact'
    ? specific
    : state.valueLabels === 'decimal'
      ? 'decimal'
      : 'exact';
}
// The text the panel and the annotation show.
// A measurement's text with its maths in $...$: what the figure and the panel show with symbols (π, ∠, ∞) is
// \pi, \angle, \infty in LaTeX, and a name (d(A,B)) is \operatorname{d}(A,B). Names are built here, not rewritten.
// The plain-value path: panel rows and status line keep plain text (spaces and Unicode included). angles are shown
// in degrees-style decimals along with the other exact readings, never as a \frac in the status line.
function gtriPlainMeasurement(o, d, decimals = state.decimals) {
  const value =
    d.kind === 'angle'
      ? formatAngle(d.value, decimals, state.angleUnit).text
      : Number.isFinite(d.value)
        ? Number(d.value).toFixed(decimals)
        : '∞';
  return `${o.gtriName} = ${value}`;
}
function gtriTexMeasurement(o, d, decimals = state.decimals) {
  const i = GTRI_VERTEX_NAMES.indexOf(o.gtriName),
    name = i >= 0 ? GTRI_TEX_NAMES[i] : o.gtriName,
    value =
      d.kind === 'angle'
        ? formatAngle(d.value, decimals, state.angleUnit).body
        : Number.isFinite(d.value)
          ? Number(d.value).toFixed(decimals)
          : '\\infty';
  return `$${name} = ${value}$`;
}
function plainLabelText(text) {
  const math = String(text || '')
    .trim()
    .replace(/^\$([\s\S]*)\$$/, '$1');
  return math.replace(
    /\\(alpha|beta|gamma|pi)(?![A-Za-z])/g,
    (match, name) =>
      ({
        alpha: 'α',
        beta: 'β',
        gamma: 'γ',
        pi: 'π',
      })[name]
  );
}
function measurementCustomLabel(o, d) {
  const text = String(o.label || '').trim();
  if (!text) return null;
  const vertex = GTRI_VERTEX_NAMES.indexOf(o.gtriName),
    math =
      vertex >= 0 && text === o.gtriName
        ? GTRI_TEX_NAMES[vertex]
        : text.replace(/^\$([\s\S]*)\$$/, '$1');
  const plain = plainLabelText(text);
  if (!o.annotateName) return { text: plain, tex: '$' + math + '$' };
  const value = annotationText(
    null,
    d.kind,
    d.value,
    state.decimals,
    null,
    state.angleUnit,
    labelDisplay(o)
  );
  return { text: plain + ' = ' + value.text, tex: '$' + math + ' = ' + value.body + '$' };
}
function measureText(o, d, decimals = state.decimals) {
  if (d.kind === 'area')
    return `area = ${annotationText(null, 'area', d.value, decimals, null, state.angleUnit, labelDisplay(o)).text} (perimeter ${Number.isFinite(d.perimeter) ? d.perimeter.toFixed(decimals) : '∞'}, ∠sum ${Number.isFinite(d.sum) ? formatAngle(d.sum, decimals, state.angleUnit).text : '∞'})`;
  if (d.value === null || !Number.isFinite(d.value)) return d.note || 'unsupported selection';
  return o.gtriName
    ? gtriPlainMeasurement(o, d, decimals)
    : `${measurementName(d.kind, d.labels)} = ${annotationText(null, d.kind, d.value, decimals, null, state.angleUnit, labelDisplay(o)).text}`;
}
// An exact value as LaTeX maths when it is exact, else a decimal; π/3 and ∞ use the maths font too.
// What a measurement calls a parent: a point's label, else a short name (g1, g2, P1, ...) from a stable list of
// the scene's non-point objects, in creation order. Hidden helpers describe the defining object instead.
function polygonVertexForMeasurement(measurement) {
  for (const polygon of state.objects.filter((o) => o.type === 'polygon'))
    for (let i = 0; i < polygon.parents.length; i++)
      if (
        polygon.parents[(i + polygon.parents.length - 1) % polygon.parents.length] ===
          measurement.parents[0] &&
        polygon.parents[i] === measurement.parents[1] &&
        polygon.parents[(i + 1) % polygon.parents.length] === measurement.parents[2]
      )
        return { polygon, index: i };
  return null;
}
function measurementObjectName(o) {
  return o?.label
    ? plainLabelText(o.label)
    : o?.type === 'geodesic'
      ? measureLabelOf(o.id)
      : o
        ? isoObjectName(o)
        : '?';
}
function measureLabelOf(id, measurement, index) {
  const x = objectById(id);
  if (!x) return '?';
  if (x.type === 'point') {
    if (x.label) return plainLabelText(x.label);
    const vertex = measurement && polygonVertexForMeasurement(measurement);
    if (vertex && x.id === vertex.polygon.parents[vertex.index])
      return `vertex ${vertex.index + 1} of ${measurementObjectName(vertex.polygon)}`;
    const geometricOwner = (o) =>
        [
          'geodesic',
          'segment',
          'ray',
          'circle',
          'hypercycle',
          'horocycle',
          'arc',
          'polygon',
        ].includes(o?.type),
      related =
        measurement?.parents
          .map(objectById)
          .find((o) => geometricOwner(o) && o.parents.includes(id)) ||
        state.objects.find((o) => geometricOwner(o) && o.parents.includes(id));
    if (!related) return '#' + (index + 1);
    return `endpoint ${related.parents.indexOf(id) + 1} of ${measurementObjectName(related)}`;
  }
  const custom = plainLabelText(x.label);
  if (custom) return custom;
  const same = state.objects.filter((o) => o.type === x.type);
  if (x.type === 'geodesic') return `g${same.indexOf(x) + 1}`;
  if (x.type === 'polygon') return `P${same.indexOf(x) + 1}`;
  if (x.type === 'segment') return x.label || `s${same.indexOf(x) + 1}`;
  if (x.type === 'ray') return x.label || `r${same.indexOf(x) + 1}`;
  if (x.type === 'circle') return `c${same.indexOf(x) + 1}`;
  return x.type[0].toUpperCase() + (same.indexOf(x) + 1);
}
function annotationLabelsForMeasurement(o) {
  if (
    !String(o.label || '').trim() &&
    o.parents.some((id) => {
      const point = objectById(id);
      return point?.type === 'point' && !String(point.label || '').trim();
    })
  )
    return null;
  return measureData(o).labels;
}
function measurementObjects() {
  return state.objects.filter((o) => o.type === 'measure' || o.sourceType === 'measure');
}
function renderMeasurements() {
  const host = $('measureList');
  if (!host) return;
  host.replaceChildren();
  const ms = measurementObjects();
  if (!ms.length) {
    host.innerHTML = '<div class="small">No measurements yet.</div>';
    return;
  }
  for (const o of ms) {
    const d = measureData(o),
      custom = measurementCustomLabel(o, d),
      row = document.createElement('div');
    row.className = 'mrow' + (selected.has(o.id) ? ' selected' : '');
    row.dataset.measure = o.id;
    const main = document.createElement('div');
    main.className = 'mrow-main';
    const name = document.createElement('span');
    name.className = 'mname';
    name.title = d.labels.join(', ');
    const n = o.gtriName || measurementName(d.kind, d.labels);
    if (custom) name.style.display = 'none';
    else if (n) name.textContent = n + ' = ';
    else name.style.display = 'none'; // plain text: d(A,B), ∠(g1,g2), area(P1)
    const val = document.createElement('span');
    val.className = 'mval';
    val.textContent = custom
      ? custom.text
      : o.gtriName
        ? d.kind === 'angle'
          ? formatAngle(d.value, state.decimals, state.angleUnit).text
          : Number.isFinite(d.value)
            ? Number(d.value).toFixed(state.decimals)
            : '∞'
        : annotationText(
            null,
            d.kind,
            d.value,
            state.decimals,
            null,
            state.angleUnit,
            labelDisplay(o)
          ).text;
    main.append(name, val);
    if (d.kind === 'area') {
      const extra = document.createElement('span');
      extra.className = 'mval small';
      extra.textContent = ` (perimeter ${Number.isFinite(d.perimeter) ? d.perimeter.toFixed(state.decimals) : '∞'}, ∠sum ${Number.isFinite(d.sum) ? formatAngle(d.sum, state.decimals, state.angleUnit).text : '∞'})`;
      main.appendChild(extra);
    }
    const refs = document.createElement('div');
    refs.className = 'small mrefs';
    refs.textContent =
      o.parents
        .map((id) => {
          const x = objectById(id);
          return x ? plainLabelText(x.label) || x.id : '?';
        })
        .join(' · ') +
      '  ·  ' +
      (d.kind === 'unsupported' ? 'cannot be measured' : d.kind);
    const tools = document.createElement('div');
    tools.className = 'mtools';
    const show = document.createElement('label');
    show.className = 'mshow';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'measure-show';
    cb.dataset.id = o.id;
    cb.checked = !!o.show;
    cb.title = 'Show this measurement on the figure';
    cb.onchange = () => {
      const b = snapshot();
      o.show = cb.checked;
      commit(b);
    };
    show.append(cb, document.createTextNode(' show'));
    const nm = document.createElement('label');
    nm.className = 'mshow';
    const cb2 = document.createElement('input');
    cb2.type = 'checkbox';
    cb2.className = 'measure-name';
    cb2.dataset.id = o.id;
    cb2.checked = !!o.annotateName;
    cb2.title = 'Show "name = value" instead of the value alone';
    cb2.onchange = () => {
      const b = snapshot();
      o.annotateName = cb2.checked;
      commit(b);
    };
    nm.append(cb2, document.createTextNode(' name'));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'iconbtn measure-del';
    del.dataset.id = o.id;
    del.title = 'Delete this measurement';
    del.setAttribute('aria-label', 'Delete measurement');
    del.textContent = '✕';
    del.onclick = () => {
      const b = snapshot();
      deleteObject(o.id);
      commit(b);
    };
    tools.append(show, nm, del);
    row.append(main, refs, tools);
    row.onclick = (ev) => {
      if (
        ev.target.tagName === 'INPUT' ||
        ev.target.tagName === 'BUTTON' ||
        ev.target.tagName === 'LABEL'
      )
        return;
      selected = new Set([o.id]);
      schedule();
    };
    row.onkeydown = (ev) => {
      if (ev.key === 'Delete') {
        ev.preventDefault();
        const b = snapshot();
        deleteObject(o.id);
        commit(b);
      }
    };
    row.tabIndex = 0;
    host.appendChild(row);
  }
}
// Drags call this: the panel and the shown annotations follow every move.
function refreshMeasurements() {
  renderMeasurements();
}
$('showAllMeasurements').onclick = () => {
  const before = snapshot();
  for (const o of measurementObjects()) o.show = true;
  commit(before);
  message('All measurements are shown on the figure.');
};
// ---- Annotations on the figure ----
