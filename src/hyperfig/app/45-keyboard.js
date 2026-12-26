function bindKeyboard() {
  window.addEventListener('keydown', (e) => {
    if (Dialogs.isOpen()) return;
    if (atDistanceKeyEvent(e)) return;
    if (e.key === 'Escape' && figureEditingGroup) {
      e.preventDefault();
      e.stopImmediatePropagation();
      finishFigurePointEdit();
      return;
    }
    if (e.key === 'Escape' && figurePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelFigurePlacement();
      return;
    }
    if (e.key === 'Escape' && pastePlacement) {
      e.preventDefault();
      cancelPastePlacement();
      return;
    }
    if (e.key === 'Escape' && movePlaneActive) {
      setMovePlane(false);
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && usingRegularPolygonTool() && regularPolygonSession) {
      cancelRegularPolygon();
      e.preventDefault();
      return;
    }
    if ((e.key === 'Enter' || e.key === 'Escape') && pendingDistance()) {
      const escape = e.key === 'Escape';
      e.preventDefault();
      finishPendingDistance();
      if (escape) setTool('select');
      return;
    }
    if (isoCanvasPick !== null && e.key === 'Escape') {
      isoCanvasPick = null;
      $('isometryDialog').showModal();
      e.preventDefault();
      return;
    }
    if (nudgeKeyEvent(e)) return;
    // Alt+N stays available on side-panel tabs, but not in editing, menu or dialog widgets.
    if (
      !(e.ctrlKey || e.metaKey) &&
      e.altKey &&
      e.code === 'KeyN' &&
      (!nudgeKeyboardWidget(e.target) || e.target.closest('[role="tablist"]'))
    ) {
      e.preventDefault();
      $('newBtn').click();
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey,
      bracket =
        e.code === 'BracketLeft' || k === '[' || k === '{'
          ? '['
          : e.code === 'BracketRight' || k === ']' || k === '}'
            ? ']'
            : k;
    if (!mod && e.key === ' ') {
      spaceHeld = true;
      if (!e.repeat) spaceDragged = false;
      e.preventDefault();
      return;
    }
    if (
      !mod &&
      e.key === 'Tab' &&
      lastPointer &&
      (document.activeElement === document.body || document.activeElement === $('canvas'))
    ) {
      e.preventDefault();
      updatePickerHover(lastPointer, e.shiftKey ? -1 : 1);
      return;
    }
    if (!mod && (e.key === '+' || e.key === '=' || e.key === 'Add')) {
      e.preventDefault();
      zoomView(1.25);
      return;
    }
    if (!mod && (e.key === '-' || e.key === 'Subtract')) {
      e.preventDefault();
      zoomView(0.8);
      return;
    }
    if (!mod && e.key === 'Home') {
      e.preventDefault();
      fitView();
      return;
    }
    if (!mod && e.key === '?') {
      e.preventDefault();
      openDocs('shortcuts');
      return;
    }
    if (mod && !e.altKey && (bracket === ']' || bracket === '[')) {
      const action =
        bracket === ']' ? (e.shiftKey ? 'front' : 'forward') : e.shiftKey ? 'back' : 'backward';
      if (stackingOrder(action)) e.preventDefault();
      return;
    }
    if (mod && k === 'a') {
      finishNudgeBurst();
      e.preventDefault();
      selected = new Set(
        selectionUnits(state.objects.filter((o) => o.visible && !layerLocked(o)).map((o) => o.id))
      );
      schedule();
      return;
    }
    if (mod && k === 'e' && e.shiftKey) {
      e.preventDefault();
      $('tikzBtn').click();
      return;
    }
    if (mod && k === 's' && e.shiftKey) {
      e.preventDefault();
      $('saveAsBtn').click();
      return;
    }
    if (mod && k === 's') {
      e.preventDefault();
      saveScene();
      return;
    }
    if (mod && k === 'o') {
      e.preventDefault();
      $('openBtn').click();
      return;
    }
    if (mod && k === 'p') {
      e.preventDefault();
      io.print();
      return;
    }
    if (mod && k === '0') {
      e.preventDefault();
      fitView();
      return;
    }
    if (mod && k === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && k === 'c') {
      e.preventDefault();
      writeClipboard(contextIds());
      return;
    }
    if (mod && k === 'x') {
      e.preventDefault();
      writeClipboard(contextIds(), true);
      return;
    }
    if (mod && k === 'v') {
      e.preventDefault();
      if (e.shiftKey) pasteStoredClipboard();
      else if (!beginPasteAtCursor()) pasteStoredClipboard();
      return;
    }
    if (mod && k === 'd') {
      e.preventDefault();
      duplicateSelection();
      return;
    }
    if (mod && k === 'g') {
      e.preventDefault();
      e.shiftKey ? ungroupSelection() : makeSelectionGroup();
      return;
    }
    if (e.key === 'Enter') {
      if (tool === 'coordinateGrid' && $('gridMode').value === 'horocyclic' && steps.length === 1) {
        addCoordinateGrid('horocyclic', [steps[0]]);
        e.preventDefault();
        return;
      }
      if (tool === 'polygon') {
        finishPolygon();
        e.preventDefault();
        return;
      }
      finishPolygon();
      return;
    }
    if (e.key === 'Escape') {
      if (trimSession) {
        stopTrimSession();
        e.preventDefault();
        return;
      }
      stopRepeatedPolygonAngle();
      if (tool === 'generalizedTriangle' && gtriToolState().pendingPlacement) {
        cancelGtriPlacement();
        e.preventDefault();
        return;
      }
      if (usingRegularPolygonTool()) {
        cancelRegularPolygon();
        e.preventDefault();
        return;
      }
      if (tool === 'polygon') {
        cancelPolygon();
        e.preventDefault();
        return;
      }
      selected.clear();
      closeMenus();
      steps = [];
      setTool('select');
      return;
    }
    if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) {
      if (steps.length && polygonBackspace()) {
        e.preventDefault();
        return;
      }
      if (selected.size && !textEditor) {
        e.preventDefault();
        deleteSelection([...selected]);
        return;
      }
    }
    if (!mod && k === 'm') {
      setModel(MODEL_ORDER[(MODEL_ORDER.indexOf(state.view.model) + 1) % MODEL_ORDER.length]);
      return;
    }
    if (!mod && e.shiftKey && k === 'c') {
      e.preventDefault();
      centreOnCursor();
      return;
    }
    const found = TOOLS.find((t) => t[2] && t[2].toLowerCase() === e.key.toLowerCase());
    if (found) setTool(found[0]);
  });
  window.addEventListener('keyup', (e) => {
    if (Dialogs.isOpen()) return;
    if (e.key === ' ') {
      if (spaceHeld && !spaceDragged && lastPointer) updatePickerHover(lastPointer, 1);
      spaceHeld = false;
      spaceDragged = false;
      e.preventDefault();
    }
  });
}
