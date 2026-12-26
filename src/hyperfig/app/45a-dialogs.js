// Small anchored in-app dialogs. They deliberately use no page-covering modal or native browser box.
const Dialogs = (() => {
  'use strict';
  let active = null;

  function isOpen() {
    return !!active;
  }

  function anchorPoint(anchor) {
    if (anchor?.getBoundingClientRect) {
      const r = anchor.getBoundingClientRect();
      return { x: r.right + 8, y: r.top };
    }
    if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y))
      return { x: anchor.x + 12, y: anchor.y + 12 };
    return null;
  }

  function position() {
    if (!active) return;
    const { panel, anchor } = active,
      margin = 8,
      w = panel.offsetWidth,
      h = panel.offsetHeight,
      point = anchorPoint(anchor);
    let x = point ? point.x : (window.innerWidth - w) / 2,
      y = point ? point.y : (window.innerHeight - h) / 2;
    if (point && x + w > window.innerWidth - margin) x = point.x - w - 24;
    if (point && y + h > window.innerHeight - margin) y = window.innerHeight - h - margin;
    panel.style.left = Math.max(margin, Math.min(x, window.innerWidth - w - margin)) + 'px';
    panel.style.top = Math.max(margin, Math.min(y, window.innerHeight - h - margin)) + 'px';
  }

  function outsideEvent(e) {
    if (!active || (e.target instanceof Node && active.panel.contains(e.target))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function focusable() {
    if (!active) return [];
    return [
      ...active.panel.querySelectorAll(
        'input:not([disabled]), button:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
      ),
    ].filter((element) => element.offsetParent !== null);
  }

  function keyEvent(e) {
    if (!active) return;
    const current = active;
    if (!(e.target instanceof Node) || !current.panel.contains(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      current.finish(current.safeValue);
      return;
    }
    if (e.key === 'Tab') {
      const items = focusable(),
        first = items[0],
        last = items[items.length - 1];
      if (!items.length) {
        e.preventDefault();
        return;
      }
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      e.stopPropagation();
      return;
    }
    if (current.kind === 'text' && e.key === 'Enter' && e.target === current.input) {
      e.preventDefault();
      e.stopImmediatePropagation();
      current.apply();
    }
  }

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function open(options) {
    if (active) active.finish(active.safeValue);
    const panel = make('section', 'app-popover'),
      titleId = 'appPopoverTitle',
      title = make('h2', 'app-popover-title', options.title);
    title.id = titleId;
    panel.id = 'appPopover';
    panel.dataset.dialog = options.kind;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', titleId);
    panel.appendChild(title);
    document.body.appendChild(panel);
    const state = {
      kind: options.kind,
      panel,
      anchor: options.anchor || null,
      safeValue: options.safeValue,
      finish: null,
      apply: null,
      input: null,
    };
    active = state;
    state.finish = (value) => {
      if (active !== state) return;
      active = null;
      panel.remove();
      window.removeEventListener('resize', position);
      const canvas = document.getElementById('canvas');
      if (canvas) {
        canvas.setAttribute('tabindex', '-1');
        canvas.focus({ preventScroll: true });
      }
      options.resolve(value);
    };
    window.addEventListener('resize', position);
    return state;
  }

  function askText({ title, value = '', preview, validate, anchor }) {
    return new Promise((resolve) => {
      const state = open({ kind: 'text', title, anchor, safeValue: null, resolve }),
        panel = state.panel,
        input = make('input', 'app-popover-input');
      input.type = 'text';
      input.value = value;
      input.dataset.dialogInput = '1';
      input.setAttribute('aria-label', title);
      input.autocomplete = 'off';
      const previewHost = make('div', 'app-popover-preview'),
        error = make('div', 'app-popover-error'),
        buttons = make('div', 'app-popover-buttons'),
        applyButton = make('button', 'primary', 'Apply'),
        cancelButton = make('button', '', 'Cancel');
      previewHost.dataset.dialogPreview = '1';
      error.dataset.dialogError = '1';
      error.setAttribute('role', 'status');
      applyButton.type = cancelButton.type = 'button';
      applyButton.dataset.dialogChoice = 'apply';
      cancelButton.dataset.dialogChoice = 'cancel';
      buttons.append(applyButton, cancelButton);
      panel.append(input, previewHost, error, buttons);
      state.input = input;
      const update = () => {
        let problem = null;
        try {
          if (preview) preview(input.value, previewHost, { input, setValue });
          if (validate) problem = validate(input.value) || null;
        } catch (e) {
          problem = String(e?.message || e);
        }
        error.textContent = problem || '';
        panel.classList.toggle('has-error', !!problem);
        applyButton.disabled = !!problem;
        input.setAttribute('aria-invalid', problem ? 'true' : 'false');
        position();
      };
      const setValue = (next) => {
        input.value = next;
        input.focus();
        update();
      };
      state.apply = () => {
        update();
        if (!applyButton.disabled) state.finish(input.value);
      };
      input.addEventListener('input', update);
      applyButton.onclick = state.apply;
      cancelButton.onclick = () => state.finish(null);
      position();
      update();
      input.focus();
      input.select();
    });
  }

  function askChoice({ title, message, choices, anchor }) {
    return new Promise((resolve) => {
      const safe = choices.find((choice) => choice.safe) || choices[choices.length - 1],
        state = open({ kind: 'choice', title, anchor, safeValue: safe.id, resolve }),
        text = make('p', 'app-popover-message', message),
        buttons = make('div', 'app-popover-buttons');
      text.id = 'appPopoverMessage';
      state.panel.setAttribute('aria-describedby', text.id);
      state.panel.append(text, buttons);
      for (const choice of choices) {
        const button = make('button', choice.primary ? 'primary' : '', choice.label);
        button.type = 'button';
        button.dataset.dialogChoice = choice.id;
        button.onclick = () => state.finish(choice.id);
        buttons.appendChild(button);
        if (choice === safe) state.safeButton = button;
      }
      position();
      state.safeButton.focus();
    });
  }

  // bindKeyboard consults this before every application shortcut. The component's own
  // capture-phase handler above still gets Escape, Enter and Tab first.
  window.addEventListener('keydown', keyEvent, true);
  for (const type of ['pointerdown', 'mousedown', 'click', 'contextmenu'])
    window.addEventListener(type, outsideEvent, true);

  return { askText, askChoice, isOpen, position };
})();
