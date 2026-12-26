function contextIds() {
  const ids = [...selected].filter((id) => objectById(id));
  if (figureEditingGroup) return ids;
  if (ids.length === 1 && helperPointHandleActiveFor(objectById(ids[0]))) return ids;
  return editTargets().map((o) => o.id);
}
function objectDialogAnchor(o) {
  const canvas = $('canvas').getBoundingClientRect(),
    point = o && resolve(o.id)?.point,
    screen = point ? toScreen(point) : lastPointer || { x: 0, y: 0 };
  return { x: canvas.left + screen.x, y: canvas.top + screen.y };
}
function labelDialogProblem(value) {
  if (!String(value).trim()) return null;
  const tex = texLabel(value);
  if (katexDisplayTeX(tex)) return null;
  for (const piece of displayPiecesOf(tex)) {
    const warning = katexRender(piece, false).warning;
    if (warning) return warning;
  }
  return 'This LaTeX cannot be rendered.';
}
function previewDialogLabel(host, value) {
  applyKatex(host, { tex: texLabel(value) });
}
async function editLabelsDialog(ids, anchor) {
  const objects = ids.map(objectById).filter(Boolean);
  if (!objects.length) return null;
  const value = await Dialogs.askText({
    title: 'Label (LaTeX-ish)',
    value: objects[0].label || '',
    preview: (text, host) => previewDialogLabel(host, text),
    validate: labelDialogProblem,
    anchor: anchor || objectDialogAnchor(objects[0]),
  });
  if (value === null) return null;
  const before = snapshot();
  for (const object of objects) object.label = value;
  commit(before);
  return value;
}
function customColour() {
  const ids = contextIds(),
    o = objectById(ids[0]),
    current = String(effectivePaint(o || {}).color || 'black');
  let initial = current;
  try {
    parseColourInput(initial);
  } catch (e) {
    initial = resolveColourHex(initial);
  }
  return Dialogs.askText({
    title: 'Stroke colour (hex or xcolor)',
    value: initial,
    preview: (value, host, { setValue }) => {
      const swatches = document.createElement('div');
      swatches.className = 'app-dialog-swatches';
      for (const [label, values] of [
        ['Palette', preset().palette],
        ['Recent', recentColours()],
      ]) {
        if (!values.length) continue;
        const caption = document.createElement('span');
        caption.className = 'app-dialog-hint';
        caption.textContent = label;
        swatches.appendChild(caption);
        for (const colour of values) {
          const button = document.createElement('button');
          button.type = 'button';
          button.style.background = resolveColourHex(colour);
          button.title = colour;
          button.setAttribute('aria-label', label + ' colour ' + colour);
          button.dataset.colour = colour;
          button.onclick = () => setValue(colour);
          swatches.appendChild(button);
        }
      }
      const chip = document.createElement('span');
      chip.className = 'app-dialog-chip';
      chip.dataset.colourPreview = '1';
      try {
        chip.style.background = parseColourInput(value).hex;
      } catch (e) {
        chip.style.background = 'transparent';
      }
      host.replaceChildren(swatches, chip);
    },
    validate: (value) => {
      try {
        parseColourInput(value);
        return null;
      } catch (e) {
        return e.message;
      }
    },
    anchor: objectDialogAnchor(o),
  }).then((value) => {
    if (value === null) return null;
    try {
      applyObjectColour(ids, value);
      return value;
    } catch (e) {
      message(e.message, true);
      return null;
    }
  });
}
function setLabelDialog(anchor) {
  return editLabelsDialog(contextIds(), anchor);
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
    t.textContent = typeof item.label === 'function' ? item.label() : item.label;
    b.appendChild(t);
    const title = typeof item.title === 'function' ? item.title() : item.title;
    if (title) b.title = title;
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
function openContextMenu(x, y, ids, customItems = null) {
  if ((!ids || !ids.length) && !customItems) return;
  cancelPanForContextMenu();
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
  customContextItems = customItems;
  showContextRoot();
  const mw = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - mw.width - 6))}px`;
  menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - mw.height - 6))}px`;
  menu.querySelector('.ctx-item:not(:disabled)')?.focus();
}
function showContextRoot() {
  if (!contextMenu) return;
  closeContextSubmenu(false);
  coronaMenuSnapshot = { 1: coronaAdjustment(1), '-1': coronaAdjustment(-1) };
  contextMenu.replaceChildren();
  const title = document.createElement('div');
  title.className = 'ctx-title';
  const ids = contextIds();
  title.textContent = customContextItems
    ? 'Canvas'
    : ids.length > 1
      ? `${ids.length} objects`
      : (objectById(ids[0]) || {}).label || 'object';
  contextMenu.appendChild(title);
  buildContextMenu(customContextItems || sectionedContextItems(), contextMenu, '');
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
    coronaMenuSnapshot = null;
  }
  customContextItems = null;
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
  if (!id && !contextMenu) {
    lastPointer = p;
    pasteViewportAnchor = { ...p };
    selected = new Set();
    openContextMenu(ev.clientX, ev.clientY, [], figureCanvasMenuItems());
    return;
  }
  if (!id || contextMenu) return;
  // Selection first, then the menu: the menu's target list is passed in, so no re-render happens under it.
  const units =
    figureEditingMember(id) || (objectById(id) && helperPointHandleActiveFor(objectById(id)))
      ? [id]
      : selectionUnits([id]);
  if (!(units.every((id) => selected.has(id)) && selected.size > 1)) selected = new Set(units);
  const ids = [...selected];
  openContextMenu(ev.clientX, ev.clientY, ids);
}
