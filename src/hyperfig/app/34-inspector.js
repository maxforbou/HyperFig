function isometryInspector(root, o) {
  field(root, 'Name', o.label, (v) => {
    const b = snapshot();
    o.label = v;
    commit(b);
  });
  const title = document.createElement('h3');
  title.textContent = ISOMETRY_TYPES[o.mode] || 'Isometry';
  root.appendChild(title);
  if (o.mode === 'rotate')
    angleField(root, 'Angle', o.angle, (v) => {
      const b = snapshot();
      o.angle = v;
      commit(b);
    });
  if (o.mode === 'translate' || o.mode === 'glide')
    exactField(root, 'Signed length', o.distance, (v) => {
      const b = snapshot();
      o.distance = v;
      o.distanceEdited = true;
      commit(b);
    });
  if (o.mode === 'parabolic')
    exactField(root, 'Half-plane parameter t (z ↦ z + t at the ideal point)', o.t, (v) => {
      const b = snapshot();
      o.t = v;
      commit(b);
    });
  if (o.mode === 'pair' || o.mode === 'matrix') {
    const row = document.createElement('label');
    row.className = 'row';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!o.reflected;
    box.onchange = () => {
      const b = snapshot();
      o.reflected = box.checked;
      commit(b);
    };
    row.append(
      box,
      document.createTextNode(
        o.mode === 'pair' ? ' orientation-reversing map' : ' apply after conjugating z (PGL(2,ℝ))'
      )
    );
    root.appendChild(row);
  }
  if (o.mode === 'matrix') {
    const row = document.createElement('label');
    row.textContent = 'Matrix chart';
    const chart = document.createElement('select');
    chart.id = 'isometryMatrixChart';
    for (const [value, text] of [
      ['uhp', 'SL(2,R) / PGL(2,R), half-plane'],
      ['disk', 'PSL(2,C), disk SU(1,1)'],
    ]) {
      const op = document.createElement('option');
      op.value = value;
      op.textContent = text;
      chart.appendChild(op);
    }
    chart.value = o.matrixChart || 'uhp';
    chart.onchange = () => {
      const b = snapshot();
      o.matrixChart = chart.value;
      commit(b);
      refreshInspectorForSelect('isometryMatrixChart');
    };
    row.appendChild(chart);
    root.appendChild(row);
    if (o.matrixChart === 'disk') {
      // The disk editor needs expression nodes even before an imaginary part
      // was supplied by a half-plane-only or numerically decoded matrix.
      const imaginary = o.matrixImag || [
        [0, 0],
        [0, 0],
      ];
      o.matrixImag = imaginary.map((row) =>
        row.map((value) => (typeof value === 'number' ? H.Num(value) : value))
      );
      for (const [index, name] of [
        [0, 'a'],
        [1, 'b'],
      ]) {
        exactField(root, 'Re ' + name + ' (disk)', o.matrix[0][index], (v) => {
          const b = snapshot();
          o.matrix[0][index] = v;
          commit(b);
        });
        if (!o.matrixImag)
          o.matrixImag = [
            [0, 0],
            [0, 0],
          ];
        exactField(root, 'Im ' + name + ' (disk)', o.matrixImag[0][index], (v) => {
          const b = snapshot();
          o.matrixImag[0][index] = v;
          commit(b);
        });
      }
    } else
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++)
          exactField(root, `Matrix [${i + 1},${j + 1}] (half-plane)`, o.matrix[i][j], (v) => {
            const b = snapshot();
            o.matrix[i][j] = v;
            commit(b);
          });
  }
  const refs = document.createElement('p');
  refs.className = 'small';
  refs.textContent =
    o.mode === 'compose'
      ? 'Composition order: ' +
        (o.components || []).map((id) => (objectById(id) || {}).label || id).join(' ∘ ')
      : 'References: ' + o.parents.map((id) => (objectById(id) || {}).label || id).join(', ');
  root.appendChild(refs);
  const info = ISO.info(resolve(o.id).transform),
    detail = document.createElement('div');
  detail.className = 'small';
  const terms = [`Type: ${info.kind}`, `Trace: ${fmt(info.trace)}`];
  if (info.length !== null) terms.push(`Translation length: ${fmt(info.length)}`);
  if (info.angle !== null)
    terms.push(`Rotation angle: ${formatAngle(info.angle, state.decimals, state.angleUnit).text}`);
  if (o.mode === 'rotate' || o.mode === 'parabolic')
    terms.push('Fixed point: ' + ((objectById(o.parents[0]) || {}).label || o.parents[0]));
  else if (o.mode === 'reflect' || o.mode === 'translate' || o.mode === 'glide')
    terms.push('Axis: ' + ((objectById(o.parents[0]) || {}).label || o.parents[0]));
  terms.push(
    'Half-plane matrix: ' +
      info.matrix
        .map((row) => '[' + row.map((x) => Number(x).toFixed(6)).join(', ') + ']')
        .join(' ')
  );
  detail.textContent = terms.join('\n');
  detail.style.whiteSpace = 'pre-wrap';
  root.appendChild(detail);
}
// Refreshing a panel must never strand an editor for an object which is no longer inspected.
// Outside pointer handlers use blurPanelEditors before changing the selection or scene. A same-context
// refresh waits for focusout; a different selection or a replaced scene commits the old control first.
function panelEditorContextKey() {
  return JSON.stringify([activeTab, [...selected].sort()]);
}
function flushPanelEditor(editor) {
  if (!editor || !editor.matches('input,select,textarea')) return;
  editor.blur();
  // A script-requested blur is not a reliable native-change barrier. Use the control's real
  // change handlers synchronously before the next selection or scene action can get another value.
  editor.dispatchEvent(new Event('change', { bubbles: true }));
}
function panelEditorLifecycle(root, refresh) {
  const lifecycle = { context: '', scene: null };
  root.addEventListener('focusout', (event) => {
    // Do not replace a sibling button between pointerdown and its click. Its own action will schedule
    // the appropriate refresh; an outside interaction uses the explicit blur/commit barrier below.
    if (event.relatedTarget && root.contains(event.relatedTarget)) return;
    // Native change runs before focusout, so the pending edit has committed to its original object.
    queueMicrotask(() => {
      if (root.querySelector(':focus')) return;
      lifecycle.context = '';
      lifecycle.scene = null;
      refresh();
    });
  });
  return {
    defer(context) {
      const editor = root.querySelector(':focus');
      if (editor && lifecycle.context === context && lifecycle.scene === state) return true;
      if (editor) flushPanelEditor(editor);
      lifecycle.context = context;
      lifecycle.scene = state;
      return false;
    },
  };
}
function blurPanelEditors(target = null) {
  const editor = document.activeElement,
    panel = editor?.closest('#inspector,#groupPanel,#isometryList');
  if (
    editor?.matches('input,select,textarea') &&
    !(target && (editor.contains(target) || panel?.contains(target)))
  )
    flushPanelEditor(editor);
}
const inspectorEditor = panelEditorLifecycle($('inspector'), updateInspector);
function refreshInspectorForSelect(id) {
  const active = document.activeElement;
  if (active && active.closest && active.closest('#inspector')) active.blur();
  updateInspector();
  const select = document.getElementById(id);
  if (select) select.focus({ preventScroll: true });
}
let lastSelectionForTab = '';
function updateInspector() {
  const root = $('inspector');
  if (inspectorEditor.defer(panelEditorContextKey())) return;
  const targets = editTargets(),
    o = targets[0],
    gtriController = o?.type === 'gtri' ? o : o?.groupId ? objectById(o.groupId) : null,
    gtriEditor =
      gtriController &&
      targets.every((t) => t === gtriController || t.groupId === gtriController.id)
        ? gtriController
        : null;
  const stable = (section) =>
    section &&
    section.dataset.controllerId === gtriEditor.id &&
    section.dataset.internal === gtriEditor.internal &&
    section.dataset.revision === String(gtriEditor.gtriRevision || 0) &&
    section.dataset.solutionIndex === String(gtriEditor.solutionIndex || 0);
  const previousGtriInspector = root.querySelector('#gtriInspector');
  if (gtriEditor && stable(previousGtriInspector)) {
    for (const child of [...root.children]) if (child !== previousGtriInspector) child.remove();
  } else root.replaceChildren();
  const selKey = [...selected].sort().join(',');
  if (selKey && selKey !== lastSelectionForTab) {
    lastSelectionForTab = selKey;
    if (
      activeTab !== 'selection' &&
      activeTab !== 'group' &&
      !(activeTab === 'isometries' && o?.type === 'isometry')
    )
      showTab('selection');
  } else if (!selKey) lastSelectionForTab = '';
  if (!targets.length) {
    root.innerHTML = '<span class="small">Nothing selected. Click objects or points.</span>';
    return;
  }
  if (targets.length > 1 && !gtriEditor) {
    const head = document.createElement('div');
    head.className = 'small multi';
    head.id = 'multiEdit';
    head.textContent = `${targets.length} objects selected — edits apply to all.`;
    root.appendChild(head);
    const ovHost = document.createElement('div');
    ovHost.id = 'overrides';
    root.appendChild(ovHost);
    overrideControls(ovHost, o, targets);
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.id = 'resetAll';
    reset.className = 'wide';
    reset.textContent = 'Reset all overrides';
    reset.onclick = () => resetAllOverrides(targets.map((x) => x.id));
    root.appendChild(reset);
    appendResetLabelPosition(root, targets);
    appendRightAngleMarkControl(root, targets);
    appendAngleArcRadiusControl(root, targets);
    return;
  }
  const regular = regularPolygonDescription(o);
  if (regular) {
    const note = document.createElement('div');
    note.className = 'small';
    note.id = 'polygonInspectorKind';
    note.textContent = regular;
    root.appendChild(note);
  }
  if (o.type === 'isometry') {
    isometryInspector(root, o);
    return;
  }
  const labelInput = field(root, 'Label', o.label, () => {});
  labelInput.readOnly = true;
  labelInput.dataset.labelEditor = '1';
  labelInput.title = 'Open the label editor with live preview';
  labelInput.onclick = () =>
    editLabelsDialog(
      targets.map((target) => target.id),
      labelInput
    );
  labelInput.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      labelInput.onclick();
    }
  };
  if (['tessellation', 'triangleTiling'].includes(o.type) && !o.triangleActionId) {
    const label = document.createElement('label');
    label.textContent = 'Extent';
    const select = document.createElement('select');
    select.id = 'tilingExtent';
    select.appendChild(new Option('Radius', 'radius'));
    select.appendChild(new Option('Coronas', 'coronas'));
    select.value = tilingExtentOf(o);
    select.onchange = () => {
      const before = snapshot();
      o.extent = select.value;
      if (o.radius === undefined) o.radius = H.Num(DEFAULT_TILING_RADIUS);
      commit(before);
      refreshInspectorForSelect('tilingExtent');
    };
    label.appendChild(select);
    root.appendChild(label);
    if (tilingExtentOf(o) === 'radius') {
      const radiusEditor = exactField(
        root,
        'Radius (hyperbolic distance)',
        tilingRadiusExpression(o),
        (v) => {
          const before = snapshot();
          o.radius = v;
          commit(before);
        }
      );
      radiusEditor.id = 'tilingRadius';
    }
  }
  if (o.type === 'measure') {
    const row = document.createElement('label');
    row.textContent = 'Value display';
    const select = document.createElement('select');
    select.id = 'valueDisplay';
    select.setAttribute('aria-label', 'Measurement value display');
    for (const [value, text] of [
      ['default', 'use Settings default'],
      ['decimal', 'decimal'],
      ['exact', 'exact when possible'],
    ]) {
      const op = document.createElement('option');
      op.value = value;
      op.textContent = text;
      select.appendChild(op);
    }
    select.value = o.valueDisplay || 'default';
    select.onchange = () => {
      const b = snapshot();
      o.valueDisplay = select.value;
      commit(b);
    };
    row.appendChild(select);
    root.appendChild(row);
  }
  const ovHost = document.createElement('div');
  ovHost.id = 'overrides';
  root.appendChild(ovHost);
  overrideControls(ovHost, o, targets);
  const resetAll = document.createElement('button');
  resetAll.type = 'button';
  resetAll.id = 'resetAll';
  resetAll.className = 'wide small';
  resetAll.textContent = 'Reset all overrides';
  resetAll.disabled = !o.override;
  resetAll.onclick = () => resetAllOverrides(targets.map((x) => x.id));
  root.appendChild(resetAll);
  appendResetLabelPosition(root, targets);
  appendRightAngleMarkControl(root, targets);
  appendAngleArcRadiusControl(root, targets);
  if (o.type === 'point' && !o.parents.length) {
    const replaceCoordinate = (axis, v) => {
      const restoreReadout = () => {
          const shown = H.isNumericExpr(o[axis]) ? fmt(val(o[axis])) : H.pretty(o[axis]);
          for (const label of root.querySelectorAll('label'))
            if (label.textContent.includes(axis + ' (disk formula)')) {
              const input = label.querySelector('input');
              if (input) {
                input.value = shown;
                input.placeholder = shown;
              }
            }
        },
        b = snapshot(),
        x = axis === 'x' ? val(v) : val(o.x),
        y = axis === 'y' ? val(v) : val(o.y);
      if (![x, y].every(Number.isFinite)) {
        updateInspector();
        restoreReadout();
        message('Coordinates must be finite.', true);
        return;
      }
      const rho = Math.hypot(x, y);
      if (rho > 1 + 1e-9 || (rho >= 1 - 1e-9 && !o.ideal)) {
        updateInspector();
        restoreReadout();
        message('Point must lie in the disk; |z| = 1 requires an ideal point.', true);
        return;
      }
      o[axis] = v;
      if (o.staticPoint) o.staticPoint = H.C(x, y);
      commit(b);
      updateInspector();
      restoreReadout();
    };
    exactField(root, 'x (disk formula)', o.x, (v) => replaceCoordinate('x', v));
    exactField(root, 'y (disk formula)', o.y, (v) => replaceCoordinate('y', v));
  }
  if (o.type === 'circle' && o.mode !== 'three' && o.staticPoints?.[0]) {
    for (const [axis, label] of [
      ['x', 'Fixed centre x (disk)'],
      ['y', 'Fixed centre y (disk)'],
    ])
      exactField(root, label, numberExpr(o.staticPoints[0][axis]), (v) => {
        const b = snapshot();
        o.staticPoints[0][axis] = val(v);
        commit(b);
      });
  }
  if (o.type === 'circle' && o.mode !== 'three')
    exactField(root, 'Exact hyperbolic radius', o.radius, (v) => {
      const b = snapshot();
      o.radius = v;
      commit(b);
    });
  if (o.type === 'hypercycle' && o.distance)
    exactField(root, 'Exact distance', o.distance, (v) => {
      const b = snapshot();
      o.distance = v;
      commit(b);
    });
  if (o.type === 'horocycle' && o.level)
    exactField(root, 'Busemann level', o.level, (v) => {
      const b = snapshot();
      o.level = v;
      commit(b);
    });
  if (o.type === 'image' && o.mode === 'rotate')
    angleField(root, 'Angle', o.angle, (v) => {
      const b = snapshot();
      o.angle = v;
      commit(b);
    });
  if (o.type === 'image' && o.mode === 'translate')
    exactField(root, 'Translation distance', o.distance, (v) => {
      const b = snapshot();
      o.distance = v;
      commit(b);
    });
  if (o.type === 'text') {
    textControls(root, o, 'inspector');
  }
  if (gtriEditor) {
    if (!stable(root.querySelector('#gtriInspector'))) gtriInspector(root, gtriEditor);
  } else {
    if (o.type === 'fundamental') fundamentalSelectionInspector(root, o);
    else if (o.type === 'coordinateGrid') coordinateGridInspector(root, o);
  }
  const r = resolve(o.id),
    info = document.createElement('div');
  info.className = 'small';
  if (r) {
    if (r.kind === 'circle')
      info.textContent = `r = ${o.radius && !H.isNumericExpr(o.radius) ? H.pretty(o.radius) + ' = ' : ''}${fmt(r.radius)}; Euclidean centre (${fmt(r.circle.center.x)}, ${fmt(r.circle.center.y)}), radius ${fmt(r.circle.radius)}`;
    else if (r.kind === 'measure') info.textContent = r.text;
    else if (r.kind === 'commonPerp')
      info.textContent = r.geodesic
        ? 'distance = ' + fmt(r.distance)
        : 'distance 0; no common perpendicular';
    else if (r.kind === 'hypercycle') info.textContent = 'distance = ' + fmt(r.distance);
    else if (r.kind === 'point')
      info.textContent = `(${fmt(r.point.x)}, ${fmt(r.point.y)}); from origin: ${fmt(H.dist(H.C(), r.point))}`;
  }
  root.appendChild(info);
}
// Stacking operates on drawing units, not dependency order. Other layers and saved isometries stay in place.
function stackingDrawable(o) {
  return !['group', 'gtri', 'isometry'].includes(o.type);
}
function stackingUnits() {
  const units = [],
    consumed = new Set();
  for (const o of state.objects) {
    if (consumed.has(o.id)) continue;
    const root = outermostGroupRoots([o.id])[0],
      members = root ? groupDescendants(root) : null,
      controller = o.type === 'gtri' ? o : o.groupId ? objectById(o.groupId) : null,
      objects = state.objects.filter((x) =>
        members
          ? members.has(x.id)
          : controller?.type === 'gtri'
            ? x.id === controller.id || x.groupId === controller.id
            : x.id === o.id
      );
    for (const x of objects) consumed.add(x.id);
    const layers = new Set(objects.filter(stackingDrawable).map((x) => x.layer));
    units.push({
      objects,
      layer: layers.size === 1 ? [...layers][0] : null,
      drawable: objects.some(stackingDrawable),
    });
  }
  return units;
}
function stackingPlan(action, ids = editTargets().map((o) => o.id)) {
  if (!['front', 'forward', 'backward', 'back'].includes(action) || !ids.length) return null;
  const units = stackingUnits(),
    expanded = new Set(selectionWithGroupRoots(selectionUnits(ids))),
    chosen = new Set(units.filter((u) => u.drawable && u.objects.some((o) => expanded.has(o.id))));
  if (!chosen.size) return null;
  const layers = [...new Set([...chosen].map((u) => u.layer).filter((layer) => layer !== null))],
    replacements = new Map();
  let changed = false;
  for (const layer of layers) {
    const order = units.filter((u) => u.drawable && u.layer === layer);
    let next;
    if (action === 'front' || action === 'back') {
      const yes = order.filter((u) => chosen.has(u)),
        no = order.filter((u) => !chosen.has(u));
      next = action === 'front' ? [...no, ...yes] : [...yes, ...no];
    } else {
      next = order.slice();
      if (action === 'forward') {
        for (let i = next.length - 2; i >= 0; i--)
          if (chosen.has(next[i]) && !chosen.has(next[i + 1]))
            [next[i], next[i + 1]] = [next[i + 1], next[i]];
      } else
        for (let i = 1; i < next.length; i++)
          if (chosen.has(next[i]) && !chosen.has(next[i - 1]))
            [next[i - 1], next[i]] = [next[i], next[i - 1]];
    }
    if (next.some((u, i) => u !== order[i])) changed = true;
    replacements.set(layer, next);
  }
  if (!changed) return null;
  const queues = new Map([...replacements].map(([layer, order]) => [layer, order.slice()])),
    objects = [];
  for (const u of units) {
    const replacement = u.drawable && queues.has(u.layer) ? queues.get(u.layer).shift() : u;
    objects.push(...replacement.objects);
  }
  return objects;
}
function stackingOrder(action, ids = editTargets().map((o) => o.id)) {
  finishNudgeBurst();
  const objects = stackingPlan(action, ids);
  if (!objects) return false;
  const before = snapshot();
  state.objects = objects;
  commit(before);
  return true;
}
function syncStackingControls() {
  for (const [button, action] of [
    ['bringFrontBtn', 'front'],
    ['bringForwardBtn', 'forward'],
    ['sendBackwardBtn', 'backward'],
    ['sendBackBtn', 'back'],
  ])
    if ($(button)) $(button).disabled = !stackingPlan(action);
}
function nudgeKeyboardWidget(target) {
  return !!(
    target &&
    target.nodeType === 1 &&
    (target.isContentEditable ||
      target.closest(
        'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="menu"],[role="dialog"],dialog,[role="tablist"],.menubar'
      ))
  );
}
function nudgeFreePoints() {
  if (!selected.size) return [];
  const ids = selectionUnits([...selected]);
  if (
    ids.some((id) => {
      const o = objectById(id);
      return o && layerLocked(o);
    })
  )
    return [];
  return freePointIdsForSelection([...selected][0]).filter((id) => {
    const o = objectById(id);
    return o && !layerLocked(o);
  });
}
function nudgeSelectionByScreen(dx, dy) {
  if (
    tool !== 'select' ||
    textEditor ||
    drag ||
    !selected.size ||
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    (!dx && !dy)
  )
    return false;
  const key = [...selected].join('\u0000');
  if (nudgeBurst && (nudgeBurst.key !== key || performance.now() - nudgeBurst.last >= 600))
    finishNudgeBurst();
  const planned = [];
  for (const id of nudgeFreePoints()) {
    const point = objectById(id),
      start = toScreen(pointValue(point));
    if (!Number.isFinite(start.x) || !Number.isFinite(start.y)) continue;
    let q = fromScreen({ x: start.x + dx, y: start.y + dy });
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) continue;
    if (point.ideal) {
      if (H.abs(q) < 1e-12) continue;
      q = H.unit(q);
    } else if (state.view.model !== 'halfplane' && H.abs(q) > 0.999999)
      q = H.scale(q, 0.999999 / H.abs(q));
    planned.push({ point, q });
  }
  if (!planned.length) return false;
  const before = snapshot();
  for (const { point, q } of planned) {
    point.x = numberExpr(q.x);
    point.y = numberExpr(q.y);
  }
  if (snapshot() === before) return false;
  if (!nudgeBurst) nudgeBurst = { before, key, last: performance.now(), dirty: state.dirty };
  else nudgeBurst.last = performance.now();
  clearTimeout(nudgeBurstTimer);
  nudgeBurstTimer = setTimeout(finishNudgeBurst, 600);
  state.dirty = true;
  syncHeader();
  refreshMeasurements();
  schedule();
  return true;
}
function nudgeKeyEvent(ev) {
  const directions = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    },
    direction = directions[ev.key];
  if (
    !direction ||
    tool !== 'select' ||
    !selected.size ||
    textEditor ||
    drag ||
    ev.ctrlKey ||
    ev.metaKey ||
    ev.altKey ||
    nudgeKeyboardWidget(ev.target)
  )
    return false;
  const step = ev.shiftKey ? 10 : 1;
  if (!nudgeSelectionByScreen(direction[0] * step, direction[1] * step)) return false;
  ev.preventDefault();
  return true;
}
