function bindLifecycle() {
  setSideCollapsed(sideCollapsed);
  $('polygonVerticesMode').onclick = () => setPolygonMode('vertices');
  $('polygonRegularMode').onclick = () => setPolygonMode('regular');
  $('tilingTessellationMode').onclick = () => setTilingMode('tessellation');
  $('tilingTrianglesMode').onclick = () => setTilingMode('triangleTiling');
  document.addEventListener(
    'pointerdown',
    (event) => {
      // SVG selection prevents a native blur. Commit the old editor before the action changes objects.
      blurPanelEditors(event.target);
      finishNudgeBurst();
    },
    true
  );
  document.addEventListener('dblclick', movePlaneCaptureDoubleClick, true);
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#gtri=')) gtriOpenHash();
  });
  $('restoreAutosave').onclick = restoreAutosavedScene;
  $('startNewAutosave').onclick = abandonAutosavedScene;
  $('closeAutosaveBanner').onclick = abandonAutosavedScene;
  window.addEventListener('pagehide', () => {
    flushAutosave();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAutosave();
  });
}

function bindCanvasPointer() {
  $('canvas').addEventListener('pointerdown', isoCanvasPointer, true);
  $('canvasWrap').addEventListener('pointerdown', movePlaneCaptureDown, true);
  $('canvasWrap').addEventListener('pointerup', movePlaneCaptureEnd, true);
  $('canvasWrap').addEventListener('pointercancel', movePlaneCaptureEnd, true);
  $('canvas').addEventListener('pointerdown', startDrag);
  $('canvas').addEventListener('mousedown', (ev) => {
    if (tool === 'select' && !textEditor) ev.preventDefault();
  });
  $('canvas').addEventListener('pointermove', (ev) => {
    lastPointer = pointerPos(ev);
    pasteViewportAnchor = { ...lastPointer };
    if (pastePlacement) movePastePlacement();
    if (figurePlacement) moveFigurePlacement();
    if (tool === 'polygon') {
      polyCursor = fromScreen(pointerPos(ev));
      schedule();
    }
  });
  $('canvas').addEventListener('pointermove', moveDrag);
  $('canvas').addEventListener('pointerleave', () => {
    lastPointer = null;
    hoverCandidate = null;
    schedule();
  });
  $('canvas').addEventListener('pointerup', endDrag);
  $('canvas').addEventListener('pointercancel', endDrag);
  $('canvas').addEventListener('wheel', wheel, { passive: false });
  $('canvas').addEventListener('contextmenu', (e) => {
    if (figurePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelFigurePlacement();
      return;
    }
    if (pastePlacement) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cancelPastePlacement();
      return;
    }
    if (!contextMenu && trimSession && e.button === 2) {
      e.preventDefault();
      stopTrimSession();
      return;
    }
    if (polygonContextClick(e)) return;
  });
  $('canvas').addEventListener('pointerup', (e) => {
    if (figurePlacement && e.button === 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      completeFigurePlacement(e);
      return;
    }
    if (pastePlacement && e.button === 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      completePastePlacement(e);
      return;
    }
    if (trimSession && e.button === 0) {
      constructionClick(e);
      e.preventDefault();
      return;
    }
  });
  $('canvas').addEventListener('contextmenu', (e) => e.preventDefault());
  $('canvas').addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    if (tool === 'text') {
      textClick(e);
      return;
    }
    if ((tool !== 'select' && tool !== 'polygon') || usingRegularPolygonTool())
      constructionClick(e);
  });
  // Polygons take their clicks on pointerup: a click that began as a drag (panning) is not a vertex.
  $('canvas').addEventListener('pointerup', (e) => {
    if (e.button !== 0 || tool !== 'polygon' || usingRegularPolygonTool()) return;
    if (drag && drag.moved && drag.kind !== 'pan') return;
    polygonClick(e);
  });
  // Selection modifiers are handled in startDrag/endDrag; do not toggle the same click again on pointerup.
  $('canvas').addEventListener('dblclick', (e) => {
    if (tool === 'polygon' && !usingRegularPolygonTool()) {
      e.preventDefault();
      finishPolygon();
      return;
    }
    if (tool === 'select') {
      const id = pickAtScreenPoint(pointerPos(e));
      if (id && beginFigurePointEdit(id)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (tool === 'select' && !pickAtScreenPoint(pointerPos(e))) {
      e.preventDefault();
      fitView();
    }
  });
  document.addEventListener(
    'dblclick',
    (e) => {
      if (tool !== 'select' || textEditor) return;
      for (const div of document.querySelectorAll('#labelLayer .tex-measure')) {
        const r = div.getBoundingClientRect();
        if (
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom
        ) {
          e.preventDefault();
          e.stopPropagation();
          resetLabelPositions([div.dataset.measureLabel]);
          return;
        }
      }
    },
    true
  );
}

function bindMenus() {
  $('undoBtn').onclick = undo;
  $('redoBtn').onclick = redo;
  $('fitBtn').onclick = () => fitView();
  $('recentreBtn').onclick = () => fitView();
  $('themeBtn').onclick = () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    try {
      localStorage.setItem('hyperfig.theme', state.theme);
    } catch (e) {}
    syncUI();
    syncHeader();
    schedule();
  };
  for (const b of document.querySelectorAll('[data-model]'))
    b.onclick = () => setModel(b.dataset.model);
  initMenus();
  initFigureMenus();
  initHeaderTools();
  initIsometryDialog();
  $('docsBtn').onclick = () => openDocs();
  $('shortcutsBtn').onclick = () => openDocs('shortcuts');
  $('hypertrigBtn').onclick = () => {
    closeMenus();
    window.open('hypertrig.html', '_blank', 'noopener');
  };
  $('toolOptionsFold').onclick = () => setToolOptionsOpen(!toolOptionsOpen);
  $('isoCreatorBack').onclick = isometryCreatorBack;
  $('isoCreatorCancel').onclick = () => {
    isoCreator = null;
    setTool('select');
  };
  $('isoCreatorSave').onclick = saveIsometryCreator;
  $('isoApplyNew').onclick = () => beginIsometryCreator('reflect');
  $('isoApplyNow').onclick = () => applySavedIsometry(isoApplyId);
  $('addIsometry').onclick = () => beginIsometryCreator('reflect');
  for (const [action, id] of [
    ['copy', 'isoActionCopy'],
    ['move', 'isoActionMove'],
  ])
    $(id).onclick = () => {
      isoApplyAction = action;
      for (const other of ['isoActionCopy', 'isoActionMove']) {
        const on = other === id;
        $(other).classList.toggle('active', on);
        $(other).setAttribute('aria-pressed', String(on));
      }
      renderIsometryApplyChoices();
    };
  if (window.innerHeight < 760 || window.innerWidth < 1000) setToolOptionsOpen(false);
}

function bindFileExport() {
  $('newBtn').onclick = async () => {
    if (!state.dirty) return startNewAutosave();
    const choice = await Dialogs.askChoice({
      title: 'Unsaved scene',
      message: 'Discard the current unsaved scene?',
      anchor: $('newBtn'),
      choices: [
        { id: 'discard', label: 'Discard scene', primary: true },
        { id: 'keep', label: 'Keep it', safe: true },
      ],
    });
    if (choice === 'discard') startNewAutosave();
  };
  $('openBtn').onclick = () =>
    io.openText('.json,.svg,application/json,image/svg+xml', async (text, name) => {
      try {
        await openSceneText(text, name);
      } catch (e) {
        message(e.message, true);
      }
    });
  $('saveBtn').onclick = () => saveScene();
  $('saveAsBtn').onclick = () => {
    const choice = document.querySelector(
      `input[name="saveAsFormat"][value="${activeFileFormat}"]`
    );
    if (choice) choice.checked = true;
    $('saveAsDialog').showModal();
  };
  $('saveAsCancel').onclick = () => $('saveAsDialog').close();
  $('saveAsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const choice = document.querySelector('input[name="saveAsFormat"]:checked');
    saveScene(choice ? choice.value : 'json');
    $('saveAsDialog').close();
  });
  $('sideCollapse').onclick = () => setSideCollapsed(!sideCollapsed);
  $('movePlaneBtn').onclick = () => setMovePlane(!movePlaneActive);
  $('centreSelectionBtn').onclick = centreOnSelection;
  $('zoomInBtn').onclick = () => zoomView(1.25);
  $('zoomOutBtn').onclick = () => zoomView(0.8);
  for (const axis of ['x', 'y']) initViewScrollbar(axis);
  for (const id of [
    'domainPreset',
    'knownFamily',
    'domainKind',
    'regularPolygonPreset',
    'domainLayers',
    'domainLabels',
    'domainArrowClass',
    'domainOrientation',
    'domainGenus',
    'domainSaved',
    'triangleGenus',
    'triangleSurface',
    'triangleCentre',
  ])
    $(id).onchange = domainOptionChanged;
  syncDomainOptions();
  $('domainUndoPair').onclick = undoLastGluePair;
  $('menuUndoBtn').onclick = undo;
  $('menuRedoBtn').onclick = redo;
  $('copyBtn').onclick = () => writeClipboard(contextIds());
  $('cutBtn').onclick = () => writeClipboard(contextIds(), true);
  $('pasteBtn').onclick = () => {
    if (!beginPasteAtCursor()) pasteStoredClipboard();
  };
  $('pastePlaceBtn').onclick = pasteStoredClipboard;
  $('duplicateBtn').onclick = () => duplicateSelection();
  $('tidyLabelsBtn').onclick = tidyMeasurementLabels;
  $('groupBtn').onclick = () => makeSelectionGroup();
  $('ungroupBtn').onclick = () => ungroupSelection();
  $('bringFrontBtn').onclick = () => stackingOrder('front');
  $('bringForwardBtn').onclick = () => stackingOrder('forward');
  $('sendBackwardBtn').onclick = () => stackingOrder('backward');
  $('sendBackBtn').onclick = () => stackingOrder('back');
  $('tikzBtn').onclick = openTikZExport;
  $('svgBtn').onclick = () => io.saveText('hyperfig-figure.svg', exportSVG(), 'image/svg+xml');
  $('copyTikZBtn').onclick = copyTikZ;
  $('copySvgBtn').onclick = copySVGToClipboard;
  $('shareBtn').onclick = shareSceneLink;
  $('pdfBtn').onclick = printFigure;
  $('pngBtn').onclick = () => $('pngExportDialog').showModal();
  $('pngCancel').onclick = () => $('pngExportDialog').close();
  $('pngForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const result = await exportPNG($('pngScale').value, $('pngBackground').value);
      io.saveText('hyperfig-figure.png', result.blob, 'image/png');
      $('pngExportDialog').close();
      passiveMessage(`PNG exported at ${result.scale}× (${result.width}×${result.height}).`);
    } catch (err) {
      message(err.message, true);
    }
  });
  $('exportBoundary').checked = exportPrefs.boundary;
  $('exportBoundary').onchange = (e) => {
    exportPrefs.boundary = e.target.checked;
    saveExportPrefs();
  };
  $('svgMargin').value = Number(exportPrefs.svgMarginPx).toFixed(1);
  $('svgMargin').oninput = (e) => {
    exportPrefs.svgMarginPx = Math.max(0, Number(e.target.value) || 0);
    saveExportPrefs();
  };
  $('svgBackground').value = exportPrefs.svgBackground;
  $('svgBackground').onchange = (e) => {
    exportPrefs.svgBackground = e.target.value === 'white' ? 'white' : 'transparent';
    saveExportPrefs();
  };
  $('tikzExportForm').addEventListener('submit', (e) => {
    e.preventDefault();
    downloadTikZ();
  });
  $('tikzCopy').onclick = copyTikZ;
  $('tikzCancel').onclick = () => $('tikzExportDialog').close();
  $('tikzSize').onchange = syncTikzOptions;
  $('tikzBoundary').onchange = syncTikzOptions;
  $('tikzExportDialog').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      $('tikzExportDialog').close();
    } else if (e.key === 'Enter' && e.target.id !== 'tikzCancel') {
      e.preventDefault();
      downloadTikZ();
    }
  });
}

function bindPanels() {
  $('sceneName').addEventListener('input', (e) => {
    state.name = e.target.value || 'Untitled';
    syncHeader();
  });
  $('sceneName').addEventListener('blur', (e) => {
    state.name = e.target.value.trim() || 'Untitled';
    e.target.value = state.name;
    syncHeader();
  });
  $('valueLabels').onchange = (e) => {
    const before = snapshot();
    state.valueLabels = e.target.value === 'decimal' ? 'decimal' : 'exact';
    commit(before);
    renderCache.clear();
    updateInspector();
    schedule();
  };
  $('snapToggle').setAttribute('aria-checked', String(!state.snap));
  $('snapToggle').addEventListener('click', toggleSnap);
  $('angleSnap').onchange = (e) => {
    try {
      const expr = H.parseExpr(e.target.value),
        n = val(expr);
      if (!(n >= 0 && Number.isFinite(n)))
        throw Error('Angle snap must be non-negative and finite');
      state.angleSnap = expr;
    } catch (err) {
      message(err.message, true);
      syncUI();
    }
  };
  $('decimals').onchange = (e) => {
    state.decimals = Math.max(0, Math.min(12, parseInt(e.target.value) || 0));
    schedule();
  };
  $('angleUnit').onchange = (e) => {
    const before = snapshot();
    state.angleUnit = ANGLE_UNITS.includes(e.target.value) ? e.target.value : 'radians';
    try {
      localStorage.setItem('hyperfig.angleUnit', state.angleUnit);
    } catch (err) {}
    commit(before);
    renderCache.clear();
    updateInspector();
    schedule();
  };
  let lastValidQuantity = $('quantity').value;
  $('quantity').onchange = (event) => {
    const input = event.target;
    try {
      if (!input.value.trim()) {
        lastValidQuantity = '';
        $('quantityInfo').textContent =
          'Used by circle, distance, angle, hypercycle and horocycle tools.';
        return;
      }
      const expr = ['rotate', 'ray'].includes(tool)
          ? parseAngleExpr(input.value)
          : H.parseExpr(input.value),
        value = tool === 'circle' ? val(expr) : finiteExpression(expr);
      if (tool === 'circle' && !(Number.isFinite(value) && value > 0))
        throw Error('Circle radius must be positive and finite.');
      lastValidQuantity = input.value;
      $('quantityInfo').textContent = H.pretty(expr) + ' = ' + fmt(value);
    } catch (error) {
      input.value = lastValidQuantity;
      message(error.message, true);
    }
  };
  for (const id of [
    'tessP',
    'tessQ',
    'tessLayers',
    'tessExtent',
    'tessRadius',
    'triP',
    'triQ',
    'triR',
    'triLayers',
    'triExtent',
    'triRadius',
  ])
    $(id).addEventListener('input', updateTilingOptions);
  let gridTextTimer = 0;
  for (const id of ['gridSpace', 'gridSecond', 'gridN', 'gridK', 'gridStart', 'gridAxisMain'])
    $(id).addEventListener('input', () => {
      clearTimeout(gridTextTimer);
      const numeric = ['gridN', 'gridK', 'gridAxisMain'].includes(id);
      if (numeric) schedule();
      else gridTextTimer = setTimeout(schedule, 75);
    });
  for (const id of ['gridSpace', 'gridSecond', 'gridN', 'gridK', 'gridStart'])
    $(id).addEventListener('change', () => {
      clearTimeout(gridTextTimer);
      schedule();
    });
  for (const id of ['triColour', 'triDraw', 'triSwap'])
    $(id).addEventListener('change', updateTilingOptions);
  updateTilingOptions();
  gtriInitTool();
  $('gridMode').addEventListener('change', () => {
    syncGridOptionLabels();
    syncPlacementControls();
    schedule();
    toolInstruction(nextToolInstruction());
  });
  $('measureMode').addEventListener('change', () => {
    resetMeasurementPicks();
    toolInstruction(nextToolInstruction());
  });
  $('circleMode').addEventListener('change', () => toolInstruction(nextToolInstruction()));
  for (const id of ['regularPolygonSides', 'regularPolygonAngle'])
    $(id).addEventListener('input', regularPolygonOptionsChanged);
  $('regularPolygonMode').addEventListener('change', regularPolygonOptionsChanged);
  regularPolygonOptionsChanged();
  function syncAppSettingsControls() {
    for (const [id, value] of Object.entries({
      prefModel: appSettings.model,
      prefTheme: appSettings.theme,
      prefAngleUnit: appSettings.angleUnit,
      prefDecimals: appSettings.decimals,
      prefSnap: appSettings.snap,
      prefAutosave: appSettings.autosave,
      prefShowNewMeasurements: appSettings.showNewMeasurements,
      prefHelperPoints: appSettings.helperPoints,
      prefPointSize: appSettings.style.pointSize,
      prefPointShape: appSettings.style.pointShape,
      prefWidth: appSettings.style.width,
      prefLabelSize: appSettings.style.labelSize,
      prefMainColour: appSettings.style.main,
      prefAccentColour: appSettings.style.accent,
      prefMeasureColour: appSettings.style.measure,
      prefExportOutput: appSettings.export.output,
      prefExportMacros: appSettings.export.macros,
      prefExportSize: appSettings.export.size,
      prefExportWidth: appSettings.export.width,
      prefExportBoundary: appSettings.export.boundary,
      prefExportMargin: appSettings.export.margin,
      prefSvgMargin: appSettings.export.svgMarginPx,
      prefSvgBackground: appSettings.export.svgBackground || 'transparent',
      latexPreamble: appSettings.latex.preamble,
      latexMacros: appSettings.latex.macros,
    })) {
      const el = $(id);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = !!value;
      else el.value = id === 'prefSvgMargin' ? Number(value).toFixed(2) : String(value);
    }
    if ($('prefPointShape') && !$('prefPointShape').options.length)
      for (const name of POINT_SHAPES) $('prefPointShape').appendChild(new Option(name, name));
    $('prefPointShape').value = appSettings.style.pointShape;
    const warnings = latexKatexMacros(appSettings.latex.macros).warnings;
    if ($('latexMacroWarning'))
      $('latexMacroWarning').textContent = warnings.length
        ? 'KaTeX may not understand: ' + warnings.join(' ')
        : '';
  }
  function updateAppSettingsFromControls() {
    appSettings.model = $('prefModel').value;
    appSettings.theme = $('prefTheme').value;
    appSettings.angleUnit = $('prefAngleUnit').value;
    appSettings.decimals = Math.max(0, Math.min(12, parseInt($('prefDecimals').value) || 0));
    appSettings.snap = $('prefSnap').checked;
    appSettings.autosave = $('prefAutosave').checked;
    appSettings.showNewMeasurements = $('prefShowNewMeasurements').checked;
    appSettings.helperPoints = $('prefHelperPoints').value === 'shown' ? 'shown' : 'hidden';
    appSettings.style = {
      ...appSettings.style,
      pointSize: Math.max(0.5, Number($('prefPointSize').value) || 2.5),
      pointShape: $('prefPointShape').value,
      width: Math.max(0.2, Number($('prefWidth').value) || 0.6),
      labelSize: Math.max(6, Number($('prefLabelSize').value) || 13),
      main: $('prefMainColour').value.trim() || 'black',
      accent: $('prefAccentColour').value.trim() || 'blue',
      measure: $('prefMeasureColour').value.trim() || 'red!70!black',
    };
    appSettings.export = {
      ...appSettings.export,
      output: $('prefExportOutput').value,
      macros: $('prefExportMacros').value,
      size: $('prefExportSize').value,
      width: $('prefExportWidth').value,
      boundary: $('prefExportBoundary').checked,
      margin: $('prefExportMargin').value,
      svgMarginPx: Math.max(0, Number($('prefSvgMargin').value) || 0),
    };
    if ($('prefSvgBackground').value === 'white') appSettings.export.svgBackground = 'white';
    else delete appSettings.export.svgBackground;
    appSettings.latex = { preamble: $('latexPreamble').value, macros: $('latexMacros').value };
    applyGlobalExportDefaults();
    saveAppSettings();
    syncAppSettingsControls();
  }
  for (const id of [
    'prefModel',
    'prefTheme',
    'prefAngleUnit',
    'prefDecimals',
    'prefSnap',
    'prefHelperPoints',
    'prefAutosave',
    'prefShowNewMeasurements',
    'prefPointSize',
    'prefPointShape',
    'prefWidth',
    'prefLabelSize',
    'prefMainColour',
    'prefAccentColour',
    'prefMeasureColour',
    'prefExportOutput',
    'prefExportMacros',
    'prefExportSize',
    'prefExportWidth',
    'prefExportBoundary',
    'prefExportMargin',
    'prefSvgMargin',
    'prefSvgBackground',
    'latexPreamble',
    'latexMacros',
  ])
    $(id).addEventListener('change', updateAppSettingsFromControls);
  $('resetAppSettings').onclick = () => {
    appSettings = defaultAppSettings();
    applyGlobalExportDefaults();
    saveAppSettings();
    syncAppSettingsControls();
    message('Settings restored to defaults; existing figures are unchanged.');
  };
  $('exportAppSettings').onclick = () =>
    io.saveText('hyperfig-settings.json', JSON.stringify(appSettings, null, 2), 'application/json');
  $('importAppSettings').onclick = () =>
    io.openText('application/json,.json', (text) => {
      try {
        const data = JSON.parse(text),
          base = defaultAppSettings();
        if (!data || typeof data !== 'object') throw Error('Not a settings object');
        appSettings = {
          ...base,
          ...data,
          style: { ...base.style, ...(data.style || {}) },
          latex: { ...base.latex, ...(data.latex || {}) },
          export: { ...base.export, ...(data.export || {}) },
        };
        applyGlobalExportDefaults();
        saveAppSettings();
        syncAppSettingsControls();
        message('Settings imported; existing figures are unchanged.');
      } catch (e) {
        message(e.message, true);
      }
    });
  syncAppSettingsControls();
  $('addParameter').onclick = addParameter;
  $('framesBtn').onclick = openFramesDialog;
  $('framesCancel').onclick = () => $('framesDialog').close();
  $('framesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const result = await exportAnimationFrames(
        $('frameParameter').value,
        $('frameCount').value,
        $('frameFormat').value
      );
      io.saveText('hyperfig-frames.zip', result.blob, 'application/zip');
      $('framesDialog').close();
      passiveMessage(`Exported ${result.files.length} files in hyperfig-frames.zip.`);
    } catch (err) {
      message(err.message, true);
    }
  });
  $('addLayer').onclick = async () => {
    const name = await Dialogs.askText({
      title: 'Layer name',
      value: 'Layer ' + (state.layers.length + 1),
      anchor: $('addLayer'),
      validate: (value) => {
        if (!value.trim()) return 'Enter a layer name.';
        if (state.layers.some((layer) => layer.name === value))
          return 'That layer name is already in use.';
        return null;
      },
    });
    if (name === null) return;
    state.layers.push({ name, visible: true, locked: false });
    state.activeLayer = name;
    commit();
    renderLayers();
  };
  $('styleSelect').onchange = loadStyleEditor;
  $('styleColorRole').onchange = (e) => {
    setStyleColour(e.target.value === 'palette' ? 'palette:0' : $('styleColorText').value);
  };
  $('styleColor').onchange = (e) => {
    const key = $('styleSelect').value,
      cur = styleFor(preset(), key).color;
    if ($('styleColorRole').value === 'palette') {
      const slot = styleColorSlot(cur);
      if (slot >= 0) {
        const b = snapshot();
        state.styles.palette[slot] = parseColourInput(e.target.value).value;
        rememberColour(e.target.value);
        commit(b);
        renderStyles();
      }
    } else setStyleColour(e.target.value);
  };
  $('styleColorText').onchange = (e) => {
    try {
      setStyleColour(e.target.value);
    } catch (err) {
      message(err.message, true);
    }
  };
  $('styleWidth').onchange = (e) =>
    editStyle((s) => {
      s.width = Math.max(0.2, +e.target.value || 0.6);
    });
  $('styleDash').onchange = (e) =>
    editStyle((s) => {
      s.dash = e.target.value;
    });
  $('stylePointShape').onchange = (e) =>
    editStyle((s) => {
      s.pointShape = e.target.value;
    });
  $('stylePointSize').onchange = (e) =>
    editStyle((s) => {
      s.pointSize = Math.max(1, +e.target.value || 3);
    });
  $('styleLabelSize').onchange = (e) =>
    editStyle((s) => {
      s.labelSize = Math.max(6, +e.target.value || 13);
    });
  $('styleArrows').onchange = (e) =>
    editStyle((s) => {
      s.arrows = e.target.value;
    });
  $('styleTicks').onchange = (e) =>
    editStyle((s) => {
      s.ticks = Number(e.target.value);
    });
  $('styleMarks').onchange = (e) =>
    editStyle((s) => {
      s.marks = e.target.value;
    });
  $('styleArcRadius').onchange = (e) =>
    editStyle((s) => {
      const expr = e.target.value.trim()
          ? H.parseExpr(e.target.value)
          : H.Num(DEFAULT_ANGLE_ARC_MM),
        n = val(expr);
      if (!Number.isFinite(n)) throw Error('Arc radius must be finite');
      s.arcRadius = expr;
    });
  $('styleReset').onclick = () => {
    const name = state.styles.preset || 'paper';
    const b = snapshot();
    const fresh = clonePreset(name);
    state.styles.palette = fresh.palette;
    state.styles.styles = fresh.styles;
    commit(b);
    renderStyles();
    message(`${STYLE_PRESETS[name].label} preset reset.`);
  };
}

function bindContextMenu() {
  $('canvas').addEventListener('contextmenu', (ev) => openCanvasContextMenu(ev));
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!contextMenu || rightPress) return;
      if (!(e.target.closest && e.target.closest('#contextMenu,.ctx-submenu'))) closeContextMenu();
    },
    true
  );
  window.addEventListener('blur', () => closeContextMenu());
  window.addEventListener('resize', closeContextMenuOnResize);
}

function bindViewport() {
  window.addEventListener('blur', () => {
    finishNudgeBurst();
    spaceHeld = false;
    spaceDragged = false;
  });
  window.addEventListener('resize', maintainFit);
  new ResizeObserver(maintainFit).observe($('canvasWrap'));
}

function bindUI() {
  bindLifecycle();
  bindCanvasPointer();
  bindMenus();
  bindFileExport();
  bindPanels();
  bindContextMenu();
  bindKeyboard();
  bindViewport();
}
