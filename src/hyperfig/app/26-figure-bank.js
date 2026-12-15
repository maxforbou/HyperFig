// Original chiral teaching figures, built only from ordinary objects and one ordinary group.
// Their hidden defining points stay editable after insertion: no special export or isometry type is needed.
const FIGURE_KINDS = [
  ['stick', 'Stick figure'],
  ['flag', 'Flag'],
  ['letterF', 'Letter F'],
  ['arrow', 'Arrow'],
];
let figurePlacement = null;
// This is presentation-only state: stored point visibility never changes, so exports never show handles.
let figureEditingGroup = null;
function figurePointEditActiveFor(o) {
  return !!(
    figureEditingGroup &&
    objectById(figureEditingGroup)?.type === 'group' &&
    groupDescendants(figureEditingGroup).has(o.id) &&
    o.type === 'point'
  );
}
function figureEditingMember(id) {
  return figureEditingGroup && groupDescendants(figureEditingGroup).has(id);
}
function finishFigurePointEdit() {
  if (!figureEditingGroup) return false;
  figureEditingGroup = null;
  selected.clear();
  toolInstruction(nextToolInstruction());
  schedule();
  return true;
}
function beginFigurePointEdit(id) {
  const root = outermostGroupRoots([id])[0];
  if (!root) return false;
  if (figurePlacement) cancelFigurePlacement(true);
  figureEditingGroup = root;
  selected.clear();
  toolInstruction(nextToolInstruction());
  schedule();
  return true;
}
function figureName(kind) {
  return FIGURE_KINDS.find(([id]) => id === kind)?.[1] || 'Figure';
}
function figurePoint(x, y, radius) {
  const u = Math.tanh(radius / 2);
  return [x * u, y * u];
}
function makeFigureTemplate(kind, radius = 0.5) {
  if (!FIGURE_KINDS.some(([id]) => id === kind)) throw Error('Unknown figure: ' + kind);
  if (!(Number.isFinite(radius) && radius > 0 && radius <= 4))
    throw Error('Figure size must be a number greater than 0 and at most 4.');
  const point = (x, y) =>
      newObject('point', {
        parents: [],
        x: H.Num(x),
        y: H.Num(y),
        staticPoint: H.C(x, y),
        helperPoint: true,
        visible: false,
        label: '',
        style: 'main',
      }),
    P = (x, y) => point(...figurePoint(x, y, radius)),
    made = [P(0, 0)],
    line = (a, b) =>
      made.push(newObject('segment', { parents: [a.id, b.id], label: '', style: 'main' })),
    polygon = (points, fill = false) =>
      made.push(
        newObject('polygon', {
          parents: points.map((p) => p.id),
          label: '',
          style: 'main',
          override: fill ? { fill: 'light', fillOpacity: 0.12 } : undefined,
        })
      );
  let orientation;
  if (kind === 'stick') {
    const normalizedHeadGap = 0.145,
      neck = P(0, 0.36),
      hip = P(0, -0.2),
      // Egyptian-dance arms: upper arms level with the shoulder, one forearm up, one down,
      // and both flat hands pointing outward. Symmetric legs whose feet both point
      // toward the raised hand (right), so a reflection is easy to spot.
      shoulder = P(0, 0.192),
      raisedElbow = P(0.24, 0.192),
      raisedWrist = P(0.24, 0.54),
      raisedFingers = P(0.37, 0.54),
      loweredElbow = P(-0.24, 0.192),
      loweredWrist = P(-0.24, -0.12),
      loweredFingers = P(-0.37, -0.12),
      leftKnee = P(-0.14, -0.42),
      leftAnkle = P(-0.2, -0.62),
      leftToe = P(-0.07, -0.62),
      rightKnee = P(0.14, -0.42),
      rightAnkle = P(0.2, -0.62),
      rightToe = P(0.33, -0.62),
      head = P(0, 0.36 + normalizedHeadGap);
    line(neck, hip);
    line(shoulder, raisedElbow);
    line(shoulder, loweredElbow);
    line(hip, leftKnee);
    line(leftKnee, leftAnkle);
    line(leftAnkle, leftToe);
    line(hip, rightKnee);
    line(rightKnee, rightAnkle);
    line(rightAnkle, rightToe);
    line(raisedElbow, raisedWrist);
    line(raisedWrist, raisedFingers);
    line(loweredElbow, loweredWrist);
    line(loweredWrist, loweredFingers);
    // The neck only touches the bottom of the head. Scale its radius with every other point.
    made.push(
      newObject('circle', {
        parents: [head.id],
        mode: 'radius',
        radius: H.Num(H.dist(neck.staticPoint, head.staticPoint)),
        label: '',
        style: 'main',
      })
    );
    orientation = [raisedFingers.id, leftKnee.id, leftToe.id];
  } else if (kind === 'flag') {
    const base = P(-0.48, -0.58),
      top = P(-0.48, 0.65),
      baseRight = P(-0.33, -0.59),
      flyTop = P(0.35, 0.49),
      flyLow = P(0.26, 0.25),
      lower = P(-0.48, 0.34);
    line(base, top);
    line(base, baseRight);
    polygon([top, flyTop, flyLow, lower], true);
    orientation = [base.id, top.id, flyTop.id];
  } else if (kind === 'letterF') {
    const foot = P(-0.4, -0.57),
      shoulder = P(-0.4, 0.62),
      top = P(0.4, 0.62),
      middlePoint = H.geodesicMidpoint(
        H.geodesicFromPoints(foot.staticPoint, shoulder.staticPoint),
        foot.staticPoint,
        shoulder.staticPoint
      ),
      middle = point(middlePoint.x, middlePoint.y),
      crossbar = P(0.23, middlePoint.y);
    line(foot, shoulder);
    line(shoulder, top);
    line(middle, crossbar);
    orientation = [foot.id, shoulder.id, top.id];
  } else {
    const tail = P(-0.58, -0.25),
      tip = P(0.5, -0.25),
      barb = P(0.19, 0.08);
    line(tail, tip);
    line(barb, tip);
    orientation = [tail.id, barb.id, tip.id];
  }
  const group = newObject('group', {
    // Explicit membership includes every defining point, so isometries copy the complete construction.
    parents: [...new Set(made.flatMap((o) => [o.id, ...o.parents]))],
    label: figureName(kind),
    style: 'main',
    figureKind: kind,
    figureCentre: made[0].id,
    figureSize: radius,
    figureOrientation: orientation,
  });
  return { group, made: [group, ...made] };
}
function initFigureMenus() {
  const trigger = $('insertFigureMenu'),
    submenu = $('insertFigureSubmenu');
  const open = (focus = false) => {
    submenu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const r = trigger.getBoundingClientRect();
    submenu.style.left =
      Math.max(4, Math.min(r.right, innerWidth - submenu.offsetWidth - 4)) + 'px';
    submenu.style.top = Math.max(4, Math.min(r.top, innerHeight - submenu.offsetHeight - 4)) + 'px';
    if (focus) trigger.focus();
  };
  const close = () => {
    submenu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };
  trigger.onclick = (e) => {
    e.stopPropagation();
    // Pointer enter has already opened the submenu by the time a normal click arrives.
    open();
  };
  trigger.addEventListener('pointerenter', () => {
    if (!$('menuList-insert').hidden) open();
  });
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      open();
      menuFocusables(submenu)[0]?.focus();
    }
  });
  for (const button of submenu.querySelectorAll('[data-insert-figure]'))
    button.onclick = () => beginFigurePlacement(button.dataset.insertFigure);
  submenu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && figurePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelFigurePlacement();
      closeMenus();
      return;
    }
    if (e.key === 'Escape' || e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      close();
      trigger.focus();
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'ArrowRight') open(true);
      else closeMenus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const items = menuFocusables(submenu),
        i = items.indexOf(document.activeElement);
      items.at((i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length).focus();
    }
  });
  $('figureSize').addEventListener('input', () => {
    if (!figurePlacement) return;
    const radius = Number($('figureSize').value);
    if (!(radius > 0 && radius <= 4)) {
      message('Figure size must be greater than 0 and at most 4.', true);
      return;
    }
    const kind = figurePlacement.kind,
      anchor = lastPointer || pasteViewportAnchor || figureAnchor();
    cancelFigurePlacement(true);
    beginFigurePlacement(kind, anchor);
  });
}
function figureGroupPanel(root, targets) {
  const groups = new Map();
  for (const target of targets)
    for (const id of outermostGroupRoots([target.id])) {
      const group = objectById(id);
      if (group?.figureKind) groups.set(id, group);
    }
  for (const group of groups.values()) {
    const card = document.createElement('section');
    card.id = 'figureGroupInfo';
    card.dataset.figureGroup = group.figureKind;
    const title = document.createElement('h3');
    title.textContent = transformedDisplayName(group);
    const detail = document.createElement('p');
    detail.className = 'small';
    detail.textContent = `${group.parents.length} drawing members; selected and transformed as one group.`;
    card.append(title, detail);
    root.appendChild(card);
  }
}
function figureAnchor() {
  const rect = $('canvas').getBoundingClientRect();
  return { x: rect.width / 2, y: rect.height / 2 };
}
function moveFigurePlacement(target = lastPointer) {
  if (!figurePlacement || !target) return;
  const point = fromScreen(target);
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || H.abs(point) >= 1) return;
  const s = figurePlacement,
    keep = new Set(s.made.map((o) => o.id));
  state.objects = state.objects.filter((o) => !keep.has(o.id));
  for (const clone of s.baseObjects) {
    const o = JSON.parse(JSON.stringify(clone));
    pastePointTransform(o, s.reference, point);
    state.objects.push(o);
  }
  selected = new Set(s.selection);
  renderCache.clear();
  schedule();
}
function cancelFigurePlacement(quiet = false) {
  if (!figurePlacement) return false;
  const s = figurePlacement;
  figurePlacement = null;
  restorePasteSnapshot(s);
  updateToolOptions();
  if (!quiet) message('Figure insertion cancelled.');
  schedule();
  return true;
}
function beginFigurePlacement(kind, anchor = null) {
  if (!FIGURE_KINDS.some(([id]) => id === kind)) return false;
  if (pastePlacement) cancelPastePlacement();
  if (figurePlacement) cancelFigurePlacement(true);
  // The pending points, groups and their scene coordinates never form part of an export or undo entry.
  const saved = {
    snapshot: snapshot(),
    history: [...history],
    future: [...future],
    selected: [...selected],
    tool,
  };
  try {
    const radius = Number($('figureSize').value) || 0.5,
      beforeIds = new Set(state.objects.map((o) => o.id)),
      result = makeFigureTemplate(kind, radius),
      reference = resolve(result.group.figureCentre).point;
    if (!reference) throw Error('Choose a nonempty figure.');
    const all = state.objects.filter((o) => !beforeIds.has(o.id));
    selected = new Set(selectionUnits([result.group.id]));
    figurePlacement = {
      ...saved,
      kind,
      reference,
      made: all,
      baseObjects: all.map((o) => JSON.parse(JSON.stringify(o))),
      selection: [...selected],
    };
    moveFigurePlacement(anchor || lastPointer || pasteViewportAnchor || figureAnchor());
    updateToolOptions();
    toolInstruction(
      `Click to place the ${figureName(kind).toLowerCase()}, or press Escape to cancel.`
    );
    schedule();
    return true;
  } catch (e) {
    restorePasteSnapshot(saved);
    if (figurePlacement) cancelFigurePlacement(true);
    figurePlacement = null;
    updateToolOptions();
    message(e.message, true);
    schedule();
    return false;
  }
}
function completeFigurePlacement(ev) {
  if (!figurePlacement) return false;
  moveFigurePlacement(ev ? pointerPos(ev) : lastPointer);
  const s = figurePlacement,
    selectedIds = [...selected];
  figurePlacement = null;
  selected = new Set(selectedIds);
  commit(s.snapshot);
  $('menuBtn-insert')?.focus({ preventScroll: true });
  updateToolOptions();
  message(`${figureName(s.kind)} inserted as one group.`);
  schedule();
  return true;
}
function figureCanvasMenuItems() {
  return [
    {
      id: 'insert-figure',
      label: 'Insert figure',
      submenu: () =>
        FIGURE_KINDS.map(([kind, name]) => ({
          id: `insert-${kind}`,
          label: name,
          action: () => beginFigurePlacement(kind, lastPointer),
        })),
    },
  ];
}
