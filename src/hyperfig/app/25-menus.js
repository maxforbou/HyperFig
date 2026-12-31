function showTab(name, focus = false) {
  if (!TAB_IDS.includes(name)) name = 'layers';
  activeTab = name;
  try {
    localStorage.setItem('hyperfig.activeTab', activeTab);
  } catch (e) {}
  for (const t of document.querySelectorAll('[data-tab]')) {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
    if (on && focus) t.focus();
  }
  for (const panel of document.querySelectorAll('[data-panel]')) {
    const on = panel.dataset.panel === name;
    panel.classList.toggle('active', on);
    panel.hidden = !on;
  }
  schedule();
}
function initTabs() {
  try {
    const saved = localStorage.getItem('hyperfig.activeTab');
    if (TAB_IDS.includes(saved)) activeTab = saved;
  } catch (e) {}
  const strip = document.querySelector('[data-tabstrip]');
  strip.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) showTab(tab.dataset.tab, true);
  });
  strip.addEventListener('keydown', (e) => {
    const i = TAB_IDS.indexOf(activeTab);
    let next = null;
    if (e.key === 'ArrowRight') next = (i + 1) % TAB_IDS.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TAB_IDS.length) % TAB_IDS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TAB_IDS.length - 1;
    if (next !== null) {
      e.preventDefault();
      showTab(TAB_IDS[next], true);
    }
  });
  showTab(activeTab);
}
function setModel(model) {
  finishNudgeBurst();
  if (!MODEL_ORDER.includes(model) || state.view.model === model) return;
  state.view.model = model;
  // Recompute automatic measurement labels together instead of refining the old chart's local minimum.
  for (const o of state.objects)
    if (
      o.type === 'measure' &&
      !o.gtriName &&
      o.show &&
      !o.labelOffset &&
      !o.labelPosition &&
      o.labelPlacement
    )
      o.labelPlacementPending = true;
  // Pending construction ghosts belong to the old chart. Clear-only until the next canvas pointer event.
  lastPointer = null;
  hoverCandidate = null;
  snapPreview = null;
  snapAttachments = [];
  snapMessageBackup = null;
  syncUI();
  fitView();
  passiveMessage(
    model === 'disk'
      ? 'Poincaré disk'
      : model === 'klein'
        ? 'Klein (projective) model'
        : model === 'band'
          ? 'Band model'
          : 'Upper half-plane'
  );
}
function syncEditMenuAvailability() {
  const ids = contextIds(),
    selectedUnits = selectionUnits(ids),
    hasGroup = selectionTopUnits(ids).some((id) => objectById(id)?.type === 'group'),
    hasClipboard = !!readClipboard()?.objects?.length;
  if ($('menuUndoBtn')) $('menuUndoBtn').disabled = !history.length && !nudgeBurst;
  if ($('menuRedoBtn')) $('menuRedoBtn').disabled = !future.length;
  for (const id of ['copyBtn', 'cutBtn', 'duplicateBtn']) $(id).disabled = !ids.length;
  for (const id of ['pasteBtn', 'pastePlaceBtn']) $(id).disabled = !hasClipboard;
  $('groupBtn').disabled = selectedUnits.length < 2;
  $('ungroupBtn').disabled = !hasGroup;
}
function syncHeader() {
  const ml = $('modelLabel');
  if (ml)
    ml.textContent =
      state.view.model === 'disk'
        ? 'Disk'
        : state.view.model === 'klein'
          ? 'Klein'
          : state.view.model === 'band'
            ? 'Band'
            : 'Half-plane';
  const name = state.name || 'Untitled',
    input = $('sceneName');
  if (input && document.activeElement !== input) input.value = name;
  const dot = $('dirtyDot');
  if (dot) dot.hidden = !state.dirty;
  document.title = (state.dirty ? '● ' : '') + name + ' — HyperFig';
  window.onbeforeunload = state.dirty ? warnUnsavedFile : null;
  const theme = $('themeBtn');
  if (theme) theme.setAttribute('aria-pressed', state.theme === 'dark' ? 'true' : 'false');
  for (const b of document.querySelectorAll('[data-model]'))
    b.setAttribute('aria-pressed', b.dataset.model === state.view.model ? 'true' : 'false');
  if ($('undoBtn')) $('undoBtn').disabled = !history.length && !nudgeBurst;
  if ($('redoBtn')) $('redoBtn').disabled = !future.length;
  syncStackingControls();
  syncEditMenuAvailability();
}
function openDocs(anchor = '') {
  window.open('docs.html' + (anchor ? '#' + anchor : ''), '_blank', 'noopener');
}
function closeMenus(focusButton = false) {
  const figureSubmenu = $('insertFigureSubmenu');
  if (figureSubmenu) figureSubmenu.hidden = true;
  if ($('insertFigureMenu')) $('insertFigureMenu').setAttribute('aria-expanded', 'false');
  for (const btn of document.querySelectorAll('[data-menu]')) {
    const list = document.getElementById('menuList-' + btn.dataset.menu);
    if (!list) continue;
    const wasOpen = btn.getAttribute('aria-expanded') === 'true';
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (focusButton && wasOpen) btn.focus();
  }
}
function positionMenuList(btn, list) {
  if (!btn || !list) return;
  const rect = btn.getBoundingClientRect();
  list.style.left = Math.max(4, Math.min(innerWidth - list.offsetWidth - 4, rect.left)) + 'px';
  list.style.top =
    Math.max(4, Math.min(innerHeight - list.offsetHeight - 4, rect.bottom + 3)) + 'px';
}
function openMenu(name, focusFirst = true) {
  closeMenus();
  syncStackingControls();
  syncEditMenuAvailability();
  const btn = document.getElementById('menuBtn-' + name),
    list = document.getElementById('menuList-' + name);
  if (!btn || !list) return;
  list.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  positionMenuList(btn, list);
  if (focusFirst) {
    const first = menuFocusables(list)[0];
    if (first) first.focus();
  }
}
function menuFocusables(list) {
  return [...list.querySelectorAll(':scope > [role=menuitem]')].filter((item) => !item.disabled);
}
function initMenus() {
  let openTimer = 0,
    closeTimer = 0;
  for (const btn of document.querySelectorAll('[data-menu]')) {
    const list = document.getElementById('menuList-' + btn.dataset.menu);
    document.body.appendChild(list);
    btn.onclick = (e) => {
      e.stopPropagation();
      if (btn.getAttribute('aria-expanded') === 'true') closeMenus();
      else openMenu(btn.dataset.menu, false);
    };
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu(btn.dataset.menu, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        openMenu(btn.dataset.menu, true);
        const items = menuFocusables(list);
        items[items.length - 1].focus();
      }
    });
    list.addEventListener('keydown', (e) => {
      const items = menuFocusables(list),
        i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenus(true);
      } else if (e.key === 'Tab') {
        closeMenus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        items[(i + d + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items.at(-1).focus();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const names = ['file', 'edit', 'insert', 'export', 'help'],
          n =
            (names.indexOf(btn.dataset.menu) + (e.key === 'ArrowRight' ? 1 : -1) + names.length) %
            names.length;
        openMenu(names[n], true);
      }
    });
    list.addEventListener('click', (e) => {
      if (e.target.closest('[role=menuitem][aria-haspopup="menu"]')) return;
      if (e.target.closest('[role=menuitem]')) setTimeout(() => closeMenus(), 0);
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.menu,[role="menu"]')) closeMenus();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu,[role="menu"]')) closeMenus();
  });
  document.querySelector('header').addEventListener('scroll', () => {
    // Horizontal scrolling is a supported way to reach header controls. Keep their menu usable.
    const openButton = [...document.querySelectorAll('[data-menu]')].find(
      (btn) => btn.getAttribute('aria-expanded') === 'true'
    );
    if (openButton) positionMenuList(openButton, $('menuList-' + openButton.dataset.menu));
  });
  window.addEventListener('resize', () => closeMenus());
}
function tooltipMarkup(name, key, description) {
  return `<b>${shortcutText(name)}</b>${key ? `<kbd>${shortcutText(key)}</kbd>` : ''}${description ? `<span> — ${shortcutText(description)}</span>` : ''}`;
}
function initHeaderTools() {
  const tip = $('toolTip');
  let anchor = null,
    timer = 0;
  const target = (el) =>
    el && el.closest
      ? el.closest(
          '#tools .tool, header button, header .brand, #side [title], #toolStrip [title], [data-tip]'
        )
      : null;
  const textOf = (el) => {
    const saved = el.dataset.nativeTitle;
    if (saved === undefined && el.hasAttribute('title')) {
      el.dataset.nativeTitle = el.getAttribute('title');
      el.removeAttribute('title');
    }
    return el.dataset.toolName || el.dataset.tip || el.dataset.nativeTitle || el.textContent.trim();
  };
  const show = (el) => {
    if (!el) return;
    clearTimeout(timer);
    anchor = el;
    const name = textOf(el),
      key = el.dataset.tool ? SHORTCUTS[el.dataset.tool] : el.dataset.shortcut,
      description = el.dataset.tool ? HINTS[el.dataset.tool] : el.dataset.description;
    tip.innerHTML = tooltipMarkup(name, key, description);
    tip.style.display = 'block';
    tip.style.maxWidth = '260px';
    const r = el.getBoundingClientRect(),
      tools = el.closest('#tools'),
      header = el.closest('header'),
      side = el.closest('#side');
    let left, top;
    if (tools) {
      const edge = $('tools').getBoundingClientRect();
      tip.style.maxWidth = Math.max(120, Math.min(260, innerWidth - edge.right - 16)) + 'px';
      left = edge.right + 8;
      top = r.top;
    } else if (side) {
      left = side.getBoundingClientRect().left - tip.offsetWidth - 8;
      top = r.top;
    } else {
      left = r.left + r.width / 2 - tip.offsetWidth / 2;
      top = header ? r.bottom + 6 : r.bottom + 6;
    }
    left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, left));
    top = Math.max(4, Math.min(innerHeight - tip.offsetHeight - 4, top));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    el.setAttribute('aria-describedby', 'toolTip');
  };
  const hide = () => {
    clearTimeout(timer);
    if (anchor) anchor.removeAttribute('aria-describedby');
    anchor = null;
    tip.style.display = 'none';
  };
  const queue = (el) => {
    clearTimeout(timer);
    if (!el) {
      hide();
      return;
    }
    if (anchor && tip.style.display === 'block') show(el);
    else timer = setTimeout(() => show(el), 400);
  };
  document.addEventListener('pointerover', (e) => {
    const t = target(e.target);
    if (t && t !== anchor) queue(t);
  });
  document.addEventListener('pointerout', (e) => {
    const t = target(e.target);
    if (t && !target(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const t = target(e.target);
    if (t) show(t);
  });
  document.addEventListener('focusout', (e) => {
    if (target(e.target)) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  document.addEventListener('pointerdown', hide);
  window.addEventListener('blur', hide);
  $('tools').addEventListener('scroll', hide);
  window.addEventListener('resize', hide);
}
