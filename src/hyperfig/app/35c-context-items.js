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
  () => coordinateGridContextItem(),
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
        action: () =>
          setOverrideValues(contextIds(), { fill: 'palette', fillColor: `palette:${i}` }),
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
    const ids = contextIds(),
      geo = ids.find((id) => objectById(id)?.type === 'geodesic');
    if (geo && ids.length >= 1 && ids.length <= 3) {
      const points = ids.filter(
        (id) => objectById(id)?.type === 'point' && trimPointOnCurve(geo, id)
      );
      if (points.length === 1 && trimChoices(geo, points[0]).length)
        return {
          id: 'trim',
          label: 'Trim to selected point',
          submenu: () =>
            trimChoices(geo, points[0]).map((choice) => ({
              id: 'trim-' + choice.which,
              label: 'From ' + choice.label + ' to selected point',
              action: () => trimGeodesicToPoint(geo, points[0], choice.which),
            })),
        };
      if (points.length >= 1 && points.length <= 2)
        return {
          id: 'trim',
          label: 'Trim to segment…',
          action: () => beginTrim(geo, false, points),
        };
    }
    if (!trimChoices(ids[0], ids[1])?.length) return null;
    return {
      id: 'trim',
      label: 'Trim to selected point',
      submenu: () =>
        trimChoices(ids[0], ids[1]).map((choice) => ({
          id: 'trim-' + choice.which,
          label: 'From ' + choice.label + ' to selected point',
          action: () => trimGeodesicToPoint(ids[0], ids[1], choice.which),
        })),
    };
  },
  () => {
    const ids = contextIds();
    if (ids.length !== 1 || !['geodesic', 'ray', 'segment'].includes(objectById(ids[0])?.type))
      return null;
    const id = ids[0];
    return {
      id: 'trim-segment',
      label: 'Trim to segment…',
      action: () => beginTrim(id),
    };
  },
  () =>
    contextIds().length === 1 && objectById(contextIds()[0])?.type === 'geodesic'
      ? {
          id: 'trim-ray',
          label: 'Trim to ray…',
          action: () => beginTrim(contextIds()[0], true),
        }
      : null,
  () =>
    contextIds().length === 1 && objectById(contextIds()[0])?.type === 'polygon'
      ? {
          id: 'polygon-all-angles',
          label: 'Show all interior angles',
          action: () => measureAllPolygonAngles(contextIds()[0]),
        }
      : null,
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
  { id: 'tidy-labels', label: 'Tidy labels', action: tidyMeasurementLabels },
  {
    id: 'show-point',
    when: () =>
      contextIds().length === 1 &&
      objectById(contextIds()[0])?.type === 'point' &&
      !objectById(contextIds()[0]).visible,
    label: 'Show point',
    action: () => showPointAndName(contextIds()[0]),
  },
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
    label: 'Paste at cursor',
    action: () => {
      if (!beginPasteAtCursor()) pasteStoredClipboard();
    },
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
    id: 'extent-radius',
    when: () =>
      contextTilingExtentTarget() && tilingExtentOf(contextTilingExtentTarget()) !== 'radius',
    label: 'Extent: radius',
    title: 'Keep tiles meeting a ball of the given hyperbolic radius centred on the tiling centre.',
    action: () => setContextTilingExtent('radius'),
  },
  {
    id: 'extent-coronas',
    when: () =>
      contextTilingExtentTarget() && tilingExtentOf(contextTilingExtentTarget()) !== 'coronas',
    label: 'Extent: coronas',
    title: 'Show all tiles in the selected number of vertex coronas.',
    action: () => setContextTilingExtent('coronas'),
  },
  {
    id: 'add-corona',
    when: () => coronaTargets().length > 0,
    label: () => coronaMenuLabel(1),
    disabled: () => !!coronaMenuEvaluation(1).reason,
    title: () => coronaMenuEvaluation(1).reason || 'Add one corona to each selected object.',
    action: () => changeCoronas(1),
  },
  {
    id: 'remove-corona',
    when: () => coronaTargets().length > 0,
    label: () => coronaMenuLabel(-1),
    disabled: () => !!coronaMenuEvaluation(-1).reason,
    title: () => coronaMenuEvaluation(-1).reason || 'Remove one corona from each selected object.',
    action: () => changeCoronas(-1),
  },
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
  () => {
    const roots = selectionTopUnits(contextIds()).filter((id) => objectById(id)?.type === 'group');
    if (figureEditingGroup || roots.length !== 1) return null;
    const group = objectById(roots[0]);
    return {
      id: 'edit-figure-points',
      label: group.figureKind ? 'Edit figure points' : 'Edit group points',
      action: () => beginFigurePointEdit(roots[0]),
    };
  },
  {
    id: 'delete-point-keep',
    when: () =>
      contextIds().length === 1 &&
      objectById(contextIds()[0])?.type === 'point' &&
      keptDependents(contextIds()[0]).length > 0,
    label: 'Delete point, keep dependents',
    action: () => deletePointKeepDependents(contextIds()[0]),
  },
  { id: 'delete', label: 'Delete', action: () => deleteSelection(contextIds()) },
];
function sectionedContextItems() {
  const items = CONTEXT_ITEMS.filter((item) => !item.when || item.when())
      .map((entry) => (typeof entry === 'function' ? entry() : entry))
      .filter((entry) => entry && !entry.separator),
    groups = [
      ['Style', ['colour', 'thickness', 'dash', 'fill', 'points', 'style']],
      ['Labels', ['label', 'show-point', 'reset-label-position']],
      ['Centring', ['centre-here', 'centre-selection']],
      ['Actions', null],
      ['Stacking', ['bring-front', 'bring-forward', 'send-backward', 'send-back']],
      [
        'Clipboard',
        [
          'copy-selection',
          'cut-selection',
          'paste-selection',
          'duplicate-selection',
          'group-selection',
          'ungroup-selection',
          'edit-figure-points',
        ],
      ],
      ['Layer and visibility', ['layer', 'hide']],
      ['Delete', ['delete-point-keep', 'delete']],
    ],
    used = new Set(),
    out = [];
  for (const [name, ids] of groups) {
    const section = items.filter((item) => {
      if (used.has(item)) return false;
      const special =
        !ids &&
        ![
          'colour',
          'thickness',
          'dash',
          'fill',
          'points',
          'style',
          'label',
          'show-point',
          'reset-label-position',
          'centre-here',
          'centre-selection',
          'bring-front',
          'bring-forward',
          'send-backward',
          'send-back',
          'copy-selection',
          'cut-selection',
          'paste-selection',
          'duplicate-selection',
          'group-selection',
          'ungroup-selection',
          'layer',
          'hide',
          'edit-figure-points',
          'delete-point-keep',
          'delete',
        ].includes(item.id);
      if (ids ? ids.includes(item.id) : special) {
        used.add(item);
        return true;
      }
      return false;
    });
    if (!section.length) continue;
    if (ids) section.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    if (out.length) out.push({ separator: name });
    out.push(...section);
  }
  return out;
}
