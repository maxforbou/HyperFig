// ---- Context menu (right click on the canvas) ----
// Menus are plain buttons in one floating panel; submenus swap the panel's content. Keyboard: arrows move,
// Enter activates, Escape or a click outside closes.
let contextMenu = null,
  contextMenuViewport = null;
function extendObjectToGeodesic(id) {
  const o = objectById(id);
  if (!o || !['segment', 'ray', 'arc'].includes(o.type)) return null;
  const before = snapshot(),
    g = newObject('geodesic', {
      parents: o.type === 'arc' ? o.parents.slice(1, 3) : [...o.parents],
      mode: o.mode === 'angleFrom' ? 'angleFrom' : 'through',
      angle: o.angle,
      direction: o.direction,
      style: o.style,
      override: o.override ? { ...o.override } : undefined,
    });
  selected = new Set([g.id]);
  commit(before);
  message('Extended to a complete geodesic.');
  return g;
}
function trimChoices(geoId, pointId) {
  const g = objectById(geoId),
    p = objectById(pointId);
  if (!g || !['geodesic', 'arc'].includes(g.type) || !p || p.type !== 'point') return [];
  if (g.type === 'arc' && objectById(g.parents[0])?.type !== 'geodesic') return [];
  const result = resolve(geoId),
    geo = result?.geo,
    point = resolve(pointId).point;
  if (
    !geo ||
    !point ||
    Math.abs(H.abs(point) - 1) < 1e-7 ||
    H.pointToGeodesic(point, geo).distance > 1e-7
  )
    return [];
  if (g.type === 'arc') {
    const f = H.canonical(geo),
      x = f.phi(point).x,
      a = f.phi(result.from).x,
      b = f.phi(result.to).x;
    if (x < Math.min(a, b) - 1e-7 || x > Math.max(a, b) + 1e-7) return [];
  }
  return g.parents
    .slice(g.type === 'arc' ? 1 : 0, g.type === 'arc' ? 3 : 2)
    .map((id, which) => {
      const anchor = objectById(id);
      return anchor && anchor.type === 'point' && id !== pointId
        ? { which, id: anchor.id, label: anchor.label || id + 1 }
        : null;
    })
    .filter(Boolean);
}
function trimGeodesicToPoint(geoId, pointId, which) {
  const choices = trimChoices(geoId, pointId),
    choice = choices.find((x) => x.which === which),
    g = objectById(geoId);
  if (!choice)
    return message('Trim needs a different finite defining point on this geodesic or arc.', true);
  const before = snapshot(),
    s = newObject('segment', {
      parents: [choice.id, pointId],
      mode: 'through',
      style: g.style,
      override: g.override ? { ...g.override } : undefined,
    }),
    dependents = state.objects.some(
      (o) => o.id !== g.id && (o.parents.includes(g.id) || (o.components || []).includes(g.id))
    );
  if (dependents) g.visible = false;
  else state.objects = state.objects.filter((o) => o.id !== g.id);
  selected = new Set([s.id]);
  commit(before);
  return s;
}
function contextCanCentre() {
  const ids = contextIds();
  return ids.length > 0 && !!centreTarget(ids);
}
function contextHasSavedIsometries() {
  return (
    state.objects.some((o) => o.type === 'isometry') && applySourceIds(contextIds()).length > 0
  );
}
function makeContextStyleItems() {
  const style = [
      { header: 'Apply style' },
      ...STYLE_KEYS.map((k) => ({ label: k, action: () => setStyleName(contextIds(), k) })),
      { header: 'Preset' },
      ...PRESET_NAMES.map((n) => ({
        label: STYLE_PRESETS[n].label,
        action: () => {
          const b = snapshot();
          state.styles = clonePreset(n);
          commit(b);
          renderStyles();
        },
      })),
    ],
    curveTypes = [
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
    targets = contextIds().map(objectById);
  if (
    targets.every(
      (o) =>
        curveTypes.includes(o.type) || (o.type === 'image' && curveTypes.includes(o.sourceType))
    )
  )
    style.push(
      { header: 'Arrows' },
      ...ARROW_MODES.map((v) => ({
        id: 'arrows-' + v,
        label: v === 'middle2' ? 'middle ×2' : v,
        action: () => setOverride(contextIds(), 'arrows', v),
      }))
    );
  if (
    targets.every(
      (o) =>
        ['segment', 'arc', 'polygon'].includes(o.type) ||
        (o.type === 'image' && ['segment', 'arc', 'polygon'].includes(o.sourceType))
    )
  )
    style.push(
      { header: 'Ticks' },
      ...TICK_COUNTS.map((v) => ({
        id: 'ticks-' + v,
        label: v ? String(v) : 'none',
        action: () => setOverride(contextIds(), 'ticks', v),
      }))
    );
  if (targets.every((o) => o.type === 'measure' && measureData(o).kind === 'angle'))
    style.push(
      { header: 'Angle marks' },
      ...ANGLE_MARK_MODES.map((v) => ({
        id: 'marks-' + v,
        label: v,
        action: () => setOverride(contextIds(), 'marks', v),
      }))
    );
  style.push(
    { header: 'Reset' },
    { id: 'reset-all', label: 'Reset all overrides', action: () => resetAllOverrides(contextIds()) }
  );
  return style;
}
const CONTEXT_ITEMS = [
  {
    id: 'colour',
    label: 'Stroke colour',
    submenu: () => [
      ...preset().palette.map((c, i) => ({
        label: c,
        swatch: resolveColourHex(c, preset()),
        action: () => setOverride(contextIds(), 'color', `palette:${i}`),
      })),
      { id: 'custom', label: 'Custom', action: () => customColour() },
      {
        id: 'reset-colour',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'color', undefined),
      },
    ],
  },
  {
    id: 'thickness',
    label: 'Thickness',
    submenu: () => [
      { header: 'Thickness' },
      { label: 'thin (0.3 pt)', action: () => setOverride(contextIds(), 'width', 0.3) },
      { label: 'normal (0.6 pt)', action: () => setOverride(contextIds(), 'width', 0.6) },
      { label: 'fat (1 pt)', action: () => setOverride(contextIds(), 'width', 1) },
      { label: 'ultrafat (1.6 pt)', action: () => setOverride(contextIds(), 'width', 1.6) },
      {
        id: 'reset-width',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'width', undefined),
      },
    ],
  },
  {
    id: 'dash',
    label: 'Dash',
    submenu: () => [
      { header: 'Dash' },
      { label: 'solid', action: () => setOverride(contextIds(), 'dash', '') },
      { label: 'dashed', action: () => setOverride(contextIds(), 'dash', '5 3') },
      { label: 'dotted', action: () => setOverride(contextIds(), 'dash', '1.2 2') },
      { label: 'dash-dotted', action: () => setOverride(contextIds(), 'dash', '5 2 1.2 2') },
      {
        id: 'reset-dash',
        label: 'Reset to style',
        action: () => setOverride(contextIds(), 'dash', undefined),
      },
    ],
  },
  {
    id: 'fill',
    when: () =>
      contextIds().every((id) =>
        ['polygon', 'tessellation', 'triangleTiling'].includes(objectById(id)?.type)
      ),
    label: 'Fill',
    submenu: () => [
      { header: 'Fill' },
      { id: 'fill-none', label: 'none', action: () => setOverride(contextIds(), 'fill', 'none') },
      {
        id: 'fill-light',
        label: 'light',
        action: () => setOverride(contextIds(), 'fill', 'light'),
      },
      { header: 'Palette' },
      ...preset().palette.map((c, i) => ({
        label: `Palette ${i + 1}`,
        swatch: c,
        action: () => {
          setOverride(contextIds(), 'fill', 'palette');
          setOverride(contextIds(), 'color', `palette:${i}`);
        },
      })),
      { header: 'Opacity' },
      ...[0.05, 0.1, 0.2, 0.35, 0.5].map((op) => ({
        label: `${Math.round(op * 100)}%`,
        action: () => {
          setOverride(contextIds(), 'fill', 'light');
          setOverride(contextIds(), 'fillOpacity', op);
        },
      })),
    ],
  },
  {
    id: 'points',
    when: () => contextIds().every((id) => objectById(id)?.type === 'point'),
    label: 'Points',
    submenu: () => [
      { header: 'Size' },
      { label: 'tiny', action: () => setOverride(contextIds(), 'pointSize', 2) },
      { label: 'normal', action: () => setOverride(contextIds(), 'pointSize', 3) },
      { label: 'large', action: () => setOverride(contextIds(), 'pointSize', 5) },
      { header: 'Shape' },
      ...POINT_SHAPES.map((sh) => ({
        label: sh,
        action: () => setOverride(contextIds(), 'pointShape', sh),
      })),
    ],
  },
  { id: 'style', label: 'Style', submenu: makeContextStyleItems },
  { separator: 'Style' },
  () => {
    const ids = contextIds();
    if (ids.length !== 1) return null;
    const o = objectById(ids[0]);
    return ['segment', 'ray'].includes(o?.type) || (o?.type === 'arc' && !!resolve(o.id)?.geo)
      ? {
          id: 'extend',
          label: 'Extend to complete geodesic',
          action: () => extendObjectToGeodesic(ids[0]),
        }
      : null;
  },
  () => {
    const ids = contextIds();
    if (ids.length !== 2) return null;
    const geo = ids.find((id) => ['geodesic', 'arc'].includes(objectById(id)?.type)),
      point = ids.find((id) => objectById(id)?.type === 'point'),
      choices = geo && point && trimChoices(geo, point);
    if (!choices?.length) return null;
    return {
      id: 'trim',
      label: 'Trim to selected point',
      submenu: () =>
        choices.map((choice) => ({
          id: 'trim-' + choice.which,
          label: 'From ' + choice.label + ' to selected point',
          action: () => trimGeodesicToPoint(geo, point, choice.which),
        })),
    };
  },
  () =>
    contextIds().length === 1 &&
    ['geodesic', 'segment', 'ray'].includes(objectById(contextIds()[0])?.type) &&
    surfaceDomains().length
      ? {
          id: 'continue-pairings',
          label: 'Continue through pairings',
          action: () => continueThroughPairings(contextIds()[0], surfaceDomains()[0].id),
        }
      : null,
  {
    id: 'centre-here',
    when: contextCanCentre,
    label: 'Centre here',
    action: () => centreOnIds(contextIds()),
  },
  {
    id: 'centre-selection',
    when: contextCanCentre,
    label: 'Centre on selection',
    action: () => centreOnSelection(),
  },
  { separator: 'View' },
  { id: 'label', label: 'Label', action: () => setLabelDialog() },
  {
    id: 'reset-label-position',
    when: () =>
      contextIds().some((id) => {
        const o = objectById(id);
        return o && (o.labelPosition || o.labelOffset);
      }),
    label: 'Reset label position',
    action: () => resetLabelPositions(contextIds()),
  },
  {
    id: 'apply-isometry',
    when: contextHasSavedIsometries,
    label: 'Apply isometry',
    submenu: () => [
      ...state.objects
        .filter((o) => o.type === 'isometry')
        .map((o) => ({
          id: 'apply-iso-' + o.id,
          label: o.label,
          action: () => {
            const ids = contextIds();
            isoApplyId = o.id;
            const old = isoApplyAction;
            isoApplyAction = 'copy';
            applySavedIsometry(o.id, ids);
            isoApplyAction = old;
          },
        })),
      { id: 'new-isometry', label: 'New isometry', action: () => beginIsometryCreator('reflect') },
    ],
  },
  {
    id: 'bring-front',
    disabled: () => !stackingPlan('front', contextIds()),
    label: 'Bring to front',
    action: () => stackingOrder('front', contextIds()),
  },
  {
    id: 'bring-forward',
    disabled: () => !stackingPlan('forward', contextIds()),
    label: 'Bring forward',
    action: () => stackingOrder('forward', contextIds()),
  },
  {
    id: 'send-backward',
    disabled: () => !stackingPlan('backward', contextIds()),
    label: 'Send backward',
    action: () => stackingOrder('backward', contextIds()),
  },
  {
    id: 'send-back',
    disabled: () => !stackingPlan('back', contextIds()),
    label: 'Send to back',
    action: () => stackingOrder('back', contextIds()),
  },
  { separator: 'Stacking' },
  { id: 'copy-selection', label: 'Copy', action: () => writeClipboard(contextIds()) },
  { id: 'cut-selection', label: 'Cut', action: () => writeClipboard(contextIds(), true) },
  {
    id: 'paste-selection',
    when: () => !!readClipboard()?.objects?.length,
    label: 'Paste',
    action: () => pasteStoredClipboard(),
  },
  { id: 'duplicate-selection', label: 'Duplicate', action: () => duplicateSelection(contextIds()) },
  {
    id: 'group-selection',
    when: () => selectionUnits(contextIds()).length > 1,
    label: 'Group',
    action: () => makeSelectionGroup(contextIds()),
  },
  {
    id: 'ungroup-selection',
    when: () => selectionTopUnits(contextIds()).some((id) => objectById(id)?.type === 'group'),
    label: 'Ungroup',
    action: () => ungroupSelection(contextIds()),
  },
  () =>
    contextIds()
      .map(objectById)
      .some((o) => o && o.type === 'image')
      ? { id: 'detach-isometry', label: 'Detach', action: () => detachImages(contextIds()) }
      : null,
  () =>
    contextIds()
      .map(objectById)
      .some((o) => o && o.type === 'text')
      ? { id: 'textmenu', label: 'Text', submenu: () => textSubmenu() }
      : null,
  { separator: 'Edit' },
  {
    id: 'hide',
    label: 'Hide',
    action: () => {
      const b = snapshot();
      for (const o of contextIds().map(objectById).filter(Boolean)) o.visible = false;
      commit(b);
    },
  },
  {
    id: 'layer',
    label: 'Layer',
    submenu: () => [
      { header: 'Move to layer' },
      ...state.layers.map((l) => ({
        label: l.name,
        action: () => {
          const b = snapshot();
          for (const o of contextIds().map(objectById).filter(Boolean)) o.layer = l.name;
          commit(b);
        },
      })),
    ],
  },
  { separator: 'Layer' },
  { id: 'delete', label: 'Delete', action: () => deleteSelection(contextIds()) },
];
function contextIds() {
  return editTargets().map((o) => o.id);
}
function customColour() {
  const o = objectById(contextIds()[0]),
    cur = String(effectivePaint(o || {}).color || 'black'),
    v = prompt('Stroke colour (hex or xcolor, e.g. #1f77b4 or red!70!black):', cur);
  if (v === null) return;
  try {
    applyObjectColour(contextIds(), v);
  } catch (e) {
    message(e.message, true);
  }
}
function setLabelDialog() {
  const ids = contextIds(),
    o = objectById(ids[0]);
  if (!o) return;
  const v = prompt('Label (LaTeX-ish):', o.label || '');
  if (v === null) return;
  const b = snapshot();
  for (const x of ids.map(objectById).filter(Boolean)) x.label = v;
  commit(b);
}
let contextSubmenu = null,
  contextSubmenuTrigger = null,
  submenuOpenTimer = 0,
  submenuCloseTimer = 0;
function clearSubmenuTimers() {
  clearTimeout(submenuOpenTimer);
  clearTimeout(submenuCloseTimer);
}
function closeContextSubmenu(focus = false) {
  clearSubmenuTimers();
  if (contextSubmenu) contextSubmenu.remove();
  contextSubmenu = null;
  const trigger = contextSubmenuTrigger;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  contextSubmenuTrigger = null;
  if (focus && trigger) trigger.focus();
}
function safeSubmenuTriangle(ev) {
  if (!contextSubmenu || !contextSubmenuTrigger) return false;
  const a = contextSubmenuTrigger.getBoundingClientRect(),
    b = contextSubmenu.getBoundingClientRect(),
    x = b.left < a.left ? b.left : b.right,
    p = { x: a.left + a.width / 2, y: a.top + a.height / 2 },
    q = { x, y: b.top },
    r = { x, y: b.bottom },
    m = { x: ev.clientX, y: ev.clientY },
    cross = (u, v, w) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
  return (
    cross(p, q, m) * cross(p, q, r) >= 0 &&
    cross(q, r, m) * cross(q, r, p) >= 0 &&
    cross(r, p, m) * cross(r, p, q) >= 0
  );
}
function scheduleSubmenuClose(ev) {
  clearTimeout(submenuCloseTimer);
  submenuCloseTimer = setTimeout(
    () => {
      if (!contextSubmenu?.matches(':hover') && !contextSubmenuTrigger?.matches(':hover'))
        closeContextSubmenu(false);
    },
    safeSubmenuTriangle(ev) ? 450 : 160
  );
}
function scheduleSubmenuOpen(item, key, trigger) {
  clearSubmenuTimers();
  submenuOpenTimer = setTimeout(() => openContextSubmenu(item, key, trigger), 175);
}
function buildContextMenu(items, parent, path) {
  items.forEach((item, index) => {
    if (item.separator) {
      const h = document.createElement('div');
      h.className = 'ctx-separator';
      h.setAttribute('role', 'separator');
      h.dataset.section = item.separator;
      parent.appendChild(h);
      return;
    }
    if (item.header) {
      const h = document.createElement('div');
      h.className = 'ctx-header';
      h.textContent = item.header;
      parent.appendChild(h);
      return;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctx-item';
    b.dataset.ctx = item.id || `${path}${index}`;
    b.setAttribute('role', 'menuitem');
    b.disabled = typeof item.disabled === 'function' ? !!item.disabled() : !!item.disabled;
    if (item.submenu) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
    }
    if (item.swatch) {
      const sw = document.createElement('i');
      sw.className = 'sw';
      sw.style.background = item.swatch;
      b.appendChild(sw);
    }
    const t = document.createElement('span');
    t.textContent = item.label;
    b.appendChild(t);
    if (item.submenu) {
      const g = document.createElement('span');
      g.className = 'ctx-more';
      g.textContent = '';
      b.appendChild(g);
      b.onclick = () => {
        clearSubmenuTimers();
        openContextSubmenu(item, path + index, b);
      };
      b.onpointerenter = () => scheduleSubmenuOpen(item, path + index, b);
      b.onpointerleave = scheduleSubmenuClose;
    } else
      b.onclick = () => {
        closeContextMenu();
        item.action();
      };
    if (!item.submenu && contextSubmenu)
      b.onpointerenter = (ev) => {
        if (parent !== contextSubmenu) scheduleSubmenuClose(ev);
      };
    contextSubmenu?.addEventListener('pointerenter', clearSubmenuTimers, { once: true });
    b.onkeydown = (e) => {
      if ((e.key === 'ArrowRight' || e.key === 'Enter') && item.submenu) {
        e.preventDefault();
        openContextSubmenu(item, path + index, b);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...parent.querySelectorAll('.ctx-item:not(:disabled)')],
          i = all.indexOf(b),
          n = all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length];
        n && n.focus();
      } else if (e.key === 'Escape' || (e.key === 'ArrowLeft' && contextSubmenu)) {
        e.preventDefault();
        if (contextSubmenu) closeContextSubmenu(true);
        else closeContextMenu();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        closeContextMenu();
      }
    };
    parent.appendChild(b);
  });
}
function openContextMenu(x, y, ids) {
  if (!ids || !ids.length) return;
  closeContextMenu();
  const menu = document.createElement('div');
  menu.id = 'contextMenu';
  menu.className = 'ctx';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Object menu');
  menu.dataset.for = ids.join(' ');
  const host = document.getElementById('app') || document.body;
  host.appendChild(menu);
  contextMenu = menu;
  contextMenuViewport = { width: window.innerWidth, height: window.innerHeight };
  showContextRoot();
  const mw = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - mw.width - 6))}px`;
  menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - mw.height - 6))}px`;
  menu.querySelector('.ctx-item:not(:disabled)')?.focus();
}
function showContextRoot() {
  if (!contextMenu) return;
  closeContextSubmenu(false);
  contextMenu.replaceChildren();
  const title = document.createElement('div');
  title.className = 'ctx-title';
  const ids = contextIds();
  title.textContent =
    ids.length > 1 ? `${ids.length} objects` : (objectById(ids[0]) || {}).label || 'object';
  contextMenu.appendChild(title);
  buildContextMenu(
    CONTEXT_ITEMS.filter((item) => !item.when || item.when())
      .map((entry) => (typeof entry === 'function' ? entry() : entry))
      .filter(Boolean),
    contextMenu,
    ''
  );
}
function openContextSubmenu(item, key, trigger) {
  if (!contextMenu) return;
  if (contextSubmenuTrigger === trigger) {
    contextSubmenu?.querySelector('.ctx-item')?.focus();
    return;
  }
  closeContextSubmenu(false);
  const sub = document.createElement('div');
  sub.className = 'ctx ctx-submenu';
  sub.setAttribute('role', 'menu');
  sub.dataset.parent = trigger.dataset.ctx || key;
  document.getElementById('app').appendChild(sub);
  contextSubmenu = sub;
  contextSubmenuTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  buildContextMenu(
    item.submenu().map((entry) => (typeof entry === 'function' ? entry() : entry)),
    sub,
    key
  );
  const r = trigger.getBoundingClientRect(),
    box = sub.getBoundingClientRect();
  let x = r.right + 3;
  if (x + box.width > innerWidth - 6) x = r.left - box.width - 3;
  sub.style.left = Math.max(6, Math.min(x, innerWidth - box.width - 6)) + 'px';
  sub.style.top = Math.max(6, Math.min(r.top - 4, innerHeight - box.height - 6)) + 'px';
  sub.addEventListener('pointerenter', clearSubmenuTimers);
  sub.addEventListener('pointerleave', scheduleSubmenuClose);
  sub.querySelector('.ctx-item:not(.ctx-back)')?.focus();
}
function closeContextMenu() {
  closeContextSubmenu(false);
  if (contextMenu) {
    contextMenu.remove();
    contextMenu = null;
    contextMenuViewport = null;
  }
}
// The initial layout can emit a delayed resize after a menu opens. Close for a
// real viewport change, not an event describing the viewport already in use.
function closeContextMenuOnResize() {
  if (
    contextMenuViewport &&
    (innerWidth !== contextMenuViewport.width || innerHeight !== contextMenuViewport.height)
  )
    closeContextMenu();
}
function openCanvasContextMenu(ev) {
  ev.preventDefault();
  ev.stopPropagation();
  rightPress = true;
  setTimeout(() => {
    rightPress = false;
  }, 0);
  const rect = $('canvas').getBoundingClientRect(),
    p = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  const id = objectAtScreenPoint(p);
  if (!id || contextMenu) return;
  // Selection first, then the menu: the menu's target list is passed in, so no re-render happens under it.
  const units = selectionUnits([id]);
  if (!(units.every((id) => selected.has(id)) && selected.size > 1)) selected = new Set(units);
  const ids = [...selected];
  openContextMenu(ev.clientX, ev.clientY, ids);
}
