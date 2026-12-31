function editObject(o, fn) {
  const b = snapshot();
  fn(o);
  commit(b);
}
function resetLabelPositions(ids) {
  const before = snapshot();
  for (const o of ids.map(objectById).filter(Boolean)) {
    const previous =
      o.labelPlacement || o.automaticLabelPlacement || automaticMeasurementLabelHistory.get(o);
    delete o.labelPosition;
    delete o.labelOffset;
    delete o.labelPlacement;
    if ((o.type === 'measure' || o.sourceType === 'measure') && !o.gtriName && o.show) {
      if (previous) {
        o.labelPlacement = previous;
        if (measurementPlacementReport(o, measureData(o), state.view.model)?.admissible) {
          delete o.labelPlacementPending;
          continue;
        }
        delete o.labelPlacement;
        delete o.automaticLabelPlacement;
        automaticMeasurementLabelHistory.delete(o);
      }
      o.labelPlacementPending = true;
    }
  }
  commit(before);
  schedule();
}
function appendResetLabelPosition(root, targets) {
  if (!targets.some((o) => o.type === 'measure' || o.label || o.labelOffset)) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'resetLabelPosition';
  b.className = 'wide small';
  b.textContent = 'Reset label position';
  b.disabled = !targets.some((o) => o.labelPosition || o.labelOffset);
  b.onclick = () => resetLabelPositions(targets.map((o) => o.id));
  root.appendChild(b);
}
function appendRightAngleMarkControl(root, targets) {
  const angles = targets.filter(
    (o) =>
      (o.type === 'measure' || (o.type === 'image' && o.sourceType === 'measure')) &&
      measureData(o).kind === 'angle'
  );
  if (!angles.length) return;
  const values = [...new Set(angles.map((o) => o.rightAngleMark || 'square'))],
    row = document.createElement('label');
  row.className = 'ovrow';
  row.textContent = 'Right-angle mark';
  const select = document.createElement('select');
  select.id = 'rightAngleMark';
  select.setAttribute('aria-label', 'Right-angle mark');
  for (const [value, text] of [
    ['square', 'square (default)'],
    ['arc', 'arc'],
  ]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.appendChild(option);
  }
  select.value = values.length === 1 ? values[0] : '';
  select.onchange = () => {
    const before = snapshot();
    for (const o of angles) {
      o.rightAngleMark = select.value;
      if (!o.labelOffset && !o.labelPosition) {
        delete o.labelPlacement;
        o.labelPlacementPending = true;
      }
    }
    commit(before);
  };
  row.appendChild(select);
  root.appendChild(row);
}
function appendAngleArcRadiusControl(root, targets) {
  const angles = targets.filter((o) => o.type === 'measure' && measureData(o).kind === 'angle');
  if (!angles.length) return;
  const values = [...new Set(angles.map(angleArcRadiusMm))],
    row = document.createElement('label');
  row.className = 'ovrow';
  row.textContent = 'Arc radius (mm)';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'arcRadius';
  input.min = '2';
  input.max = '30';
  input.step = '0.5';
  input.setAttribute('aria-label', 'Arc radius (mm)');
  input.value = values.length === 1 ? values[0] : '';
  input.placeholder = values.length === 1 ? String(values[0]) : 'multiple';
  input.onchange = () => {
    try {
      const before = snapshot(),
        expr = H.parseExpr(input.value),
        n = val(expr);
      if (!Number.isFinite(n)) throw Error('Arc radius must be finite');
      for (const o of angles) {
        o.arcRadius = expr;
        if (!o.labelOffset && !o.labelPosition) {
          delete o.labelPlacement;
          o.labelPlacementPending = true;
        }
      }
      commit(before);
    } catch (e) {
      message(e.message, true);
    }
  };
  row.appendChild(input);
  root.appendChild(row);
}
