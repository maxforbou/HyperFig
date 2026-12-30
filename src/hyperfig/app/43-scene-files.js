function sceneFileName(format = activeFileFormat) {
  const base =
    String(state.name || 'Untitled')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .trim() || 'Untitled';
  return base + (format === 'svg' ? '.svg' : '.json');
}
function saveScene(format = activeFileFormat) {
  finishNudgeBurst();
  activeFileFormat = format === 'svg' ? 'svg' : 'json';
  const name = sceneFileName(activeFileFormat);
  state.dirty = false;
  activeFileName = name;
  autosaveSuppressed = false;
  syncHeader();
  if (activeFileFormat === 'svg') io.saveText(name, exportEditableSVG(), 'image/svg+xml');
  else io.saveText(name, saveText(), 'application/json');
  flushAutosave();
  passiveMessage('Saved ' + name);
}
function loadScene(text) {
  finishNudgeBurst();
  blurPanelEditors();
  stopCentreAnimation();
  stopAllParameters();
  activeFileName = null;
  hideAutosaveBanner();
  const data = JSON.parse(text);
  delete data.grid;
  delete data.gridStep;
  if (data.version !== 1 || !Array.isArray(data.objects)) throw Error('Not a HyperFig v1 scene');
  if (data.format !== undefined) data.format = 'HyperFig';
  if (data.app !== undefined) data.app = 'HyperFig';
  for (const o of data.objects)
    if (!o.id || !o.type || !Array.isArray(o.parents)) throw Error('Invalid scene object');
  // Old geodesics used constructor endpoint order, which points opposite P→Q.
  // Preserve every legacy signed result while making the loaded objects explicitly forward.
  if (!data.orientedGeodesics) {
    const negate = (expr) => ({ k: 'op', op: '*', l: H.Num(-1), r: expr });
    for (const o of data.objects) {
      if (o.type === 'geodesic') o.directedPtoQ = true;
      if (o.type === 'point' && o.mode === 'atDistance' && o.distance !== undefined)
        o.distance = negate(o.distance);
      if (
        o.type === 'isometry' &&
        ['translate', 'glide'].includes(o.mode) &&
        o.parents.length < 3 &&
        o.distance !== undefined
      )
        o.distance = negate(o.distance);
      if (o.type === 'image' && o.mode === 'translate' && !o.isometryId) {
        const reference = data.objects.find((x) => x.id === o.parents?.[1]);
        if (reference?.type !== 'isometry' && o.distance !== undefined)
          o.distance = negate(o.distance);
      }
    }
    data.orientedGeodesics = true;
  }
  const fresh = initialState();
  resetMeasurementPicks();
  historyRevision++;
  state = {
    ...fresh,
    ...data,
    styles: data.styles || clonePreset('paper'),
    view: { ...fresh.view, ...(data.view || {}) },
  };
  objectGroupExpansion = new Map();
  if (data.tool) setTool(data.tool);
  if (!Number.isInteger(state.decimals) || state.decimals < 0 || state.decimals > 12)
    state.decimals = 2;
  renderCache.clear();
  for (const o of state.objects) {
    if (o.type === 'isometry' && !String(o.label || '').trim())
      o.label = autoIsometryName(o.mode, o.id);
  }
  for (const o of state.objects)
    if (o.type === 'measure') {
      if (o.labelPosition) {
        if (Number.isFinite(o.labelPosition.x) && Number.isFinite(o.labelPosition.y)) {
          const d = measureData(o);
          if (d.kind !== 'unsupported')
            o.labelOffset = measurementLabelOffsetFromPoint(o, d, o.labelPosition);
        }
        delete o.labelPosition;
      }
      if (
        o.labelOffset &&
        !(Number.isFinite(o.labelOffset.x) && Number.isFinite(o.labelOffset.y))
      ) {
        delete o.labelOffset;
        // A current scene may contain an old pixel offset after migration. Replace only those
        // discarded positions; genuinely old scenes retain their historical fallback anchors.
        if (data.objects.some((x) => x.labelPlacement) && !o.gtriName && o.show) {
          if (o.automaticLabelPlacement) {
            o.labelPlacement = o.automaticLabelPlacement;
            delete o.labelPlacementPending;
          } else {
            delete o.labelPlacement;
            o.labelPlacementPending = true;
          }
        }
      }
    }
  if (!ANGLE_UNITS.includes(data.angleUnit)) state.angleUnit = 'radians';
  if (!['decimal', 'exact'].includes(data.valueLabels)) state.valueLabels = 'exact';
  if (!state.name) state.name = 'Untitled';
  state.dirty = !!data.dirty;
  selected.clear();
  steps = [];
  lastTranslationAxisId = null;
  history = [];
  future = [];
  renderCache.clear();
  saveMeasurementLabelPositions();
  syncUI();
  schedule();
  passiveMessage('Scene loaded.');
}
