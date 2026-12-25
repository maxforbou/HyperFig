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

function gridResolve(o) {
  const r = resolve(o.parents[0]),
    n = Math.floor(objectNumber(o.n)),
    k = Math.floor(objectNumber(o.k));
  if (o.mode === 'polar')
    return GRID.polar(r.point, val(o.space), Math.max(1, n), Math.max(2, k), val(o.start));
  if (o.mode === 'fermi') {
    const base = o.parents[1] ? H.pointToGeodesic(resolve(o.parents[1]).point, r.geo).foot : null;
    return GRID.fermi(
      r.directedGeo || r.geo,
      val(o.space),
      Math.max(0, n),
      val(o.second),
      Math.max(0, k),
      base
    );
  }
  const xi = r.point;
  if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('Horocyclic grid needs an ideal point');
  const base = o.parents[1] ? resolve(o.parents[1]).point : H.C();
  return GRID.horocyclic(xi, val(o.space), Math.max(0, n), val(o.second), Math.max(0, k), base);
}
function gridItemSamples(item, n = 64) {
  if (state.view.model === 'band') {
    if (item.kind === 'geodesic') return adaptiveBandGeodesic(item.geo);
    if (item.kind === 'circle' && item.center && Number.isFinite(item.radius)) {
      const centre = H.band(item.center);
      return adaptiveBandSamples(
        (theta) => H.fromBand(H.bandCirclePoint(centre.x, centre.y, item.radius, theta)),
        0,
        2 * Math.PI,
        true
      );
    }
    if (item.kind === 'circle')
      return adaptiveBandCircle(item.euclidean.center, item.euclidean.radius);
    if (item.kind === 'hypercycle') return adaptiveBandCircle(item.circle.c, item.circle.r);
    return adaptiveBandCircle(item.horocycle.center, item.horocycle.radius);
  }
  if (item.kind === 'geodesic') return H.sampleGeodesic(item.geo, n);
  if (item.kind === 'circle')
    return H.sampleCircle(item.euclidean.center, item.euclidean.radius, n);
  if (item.kind === 'hypercycle') return H.sampleCircle(item.circle.c, item.circle.r, n);
  return H.sampleCircle(item.horocycle.center, item.horocycle.radius, n);
}
function finiteNonnegativeInteger(text, label) {
  const expr = H.parseExpr(text),
    value = finiteExpression(expr, label);
  if (!Number.isInteger(value) || value < 0) throw Error(label + ' must be a non-negative integer');
  return expr;
}
function gridOptions(mode) {
  const positive = (text, name) => {
      const e = H.parseExpr(text),
        v = val(e);
      if (!(v > 0 && Number.isFinite(v))) throw Error(name + ' must be positive');
      return e;
    },
    n = finiteNonnegativeInteger($('gridN').value, 'Count'),
    k = finiteNonnegativeInteger($('gridK').value, 'Second count');
  return {
    space: positive($('gridSpace').value, 'Spacing'),
    second: positive($('gridSecond').value, 'Second spacing'),
    n,
    k,
    start: parseAngleExpr($('gridStart').value || '0'),
    axisMain: $('gridAxisMain').checked,
  };
}
