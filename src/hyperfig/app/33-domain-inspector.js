function domainNumberText(o, r) {
  return (o.sideNumbers || r?.sideNumbers || []).join(', ');
}
function domainNumberList(text, n) {
  const values = String(text)
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (values.length !== n || values.some((v) => !Number.isInteger(v) || v < 1))
    throw Error(`Enter ${n} positive side numbers separated by commas.`);
  return values;
}
function fundamentalSelectionInspector(root, o) {
  const r = resolve(o.id),
    report = document.createElement('div');
  report.className = 'small';
  report.id = 'selectionDomainValidity';
  report.textContent = (r && r.validation?.text) || 'Choose a domain and generators.';
  root.appendChild(report);
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'wide small';
  edit.id = 'openGroupPanel';
  edit.textContent = 'Edit in the Group tab';
  edit.onclick = () => {
    showTab('group');
    renderGroupPanel();
  };
  root.appendChild(edit);
}
function groupTypeText(o, r) {
  const generators = r?.generators || [],
    pairs = r?.pairs || o.sidePairs || [],
    custom = o.type === 'fundamental' && o.preset === 'custom' && pairs.length;
  if (!generators.length && !custom) return '';
  const reversing = generators.some((generator) => generator.map?.reflection === true);
  let text = reversing
    ? 'Contains orientation-reversing elements'
    : 'Fuchsian (orientation-preserving)';
  const validation = r?.validation;
  if (!custom || !r.domain || !validation || validation.type === 'partial') return text;
  text += ` · ${reversing ? 'non-orientable' : 'orientable'}`;
  if (validation.valid && Number.isFinite(validation.genus)) text += `, genus ${validation.genus}`;
  return text;
}
function groupDomainInspector(root, o, wordValue = 'a b A B') {
  const r = resolve(o.id),
    report = document.createElement('div');
  report.className = 'small';
  report.id = 'domainValidity';
  report.textContent = (r && r.validation?.text) || 'Choose a domain and generators.';
  root.appendChild(report);
  const select = (id, text, value, options, change) => {
    const lab = document.createElement('label');
    lab.className = 'ovrow';
    lab.textContent = text;
    const control = document.createElement('select');
    control.id = id;
    for (const [v, name] of options) {
      const op = document.createElement('option');
      op.value = String(v);
      op.textContent = name;
      control.appendChild(op);
    }
    control.value = String(value);
    control.onchange = () => {
      const before = snapshot();
      change(control.value);
      commit(before);
      renderGroupPanel();
    };
    lab.appendChild(control);
    root.appendChild(lab);
    return control;
  };
  select(
    'domainPanelLabels',
    'Side labels',
    o.sideLabels || 'numbers',
    [
      ['numbers', 'Numbers'],
      ['letters', 'Letters with inverses'],
      ['arrows', 'Paired arrows'],
      ['none', 'None'],
    ],
    (v) => Object.assign(o, { sideLabels: v })
  );
  const arrow = select(
    'domainPanelArrow',
    'Arrow family',
    o.arrowClass || 1,
    [
      [1, 'Single'],
      [2, 'Double'],
      [3, 'Triple'],
    ],
    (v) => Object.assign(o, { arrowClass: Number(v) })
  );
  arrow.closest('label').hidden = o.kind === 'reflection' || o.sideLabels !== 'arrows';
  field(
    root,
    o.kind === 'reflection' ? 'Reflection depth' : 'Coronas',
    objectNumber(o.layers) || 1,
    (v) => {
      const b = snapshot();
      o.layers = Math.max(1, Math.min(8, parseInt(v) || 1));
      commit(b);
    }
  );
  select(
    'domainPanelOrientation',
    'Side identification',
    o.orientation || 'reverse',
    [
      ['reverse', 'reverse endpoints (holomorphic)'],
      ['direct', 'direct endpoints (anti-holomorphic)'],
    ],
    (v) => Object.assign(o, { orientation: v })
  );
  const orientationHint = document.createElement('p');
  orientationHint.className = 'small';
  orientationHint.textContent = 'How sides are identified, not whether the group is Fuchsian.';
  root.appendChild(orientationHint);
  for (const key of ['p', 'q', 'r']) {
    if (!['pq', 'pqr'].includes(o.preset) || (key === 'r' && o.preset !== 'pqr')) continue;
    const input = field(root, key, o[key] ?? (key === 'r' ? 7 : key === 'p' ? 7 : 3), (v) => {
      const b = snapshot();
      o[key] = Number(v) || (key === 'p' ? 7 : 3);
      commit(b);
    });
    input.id = 'domainPanel' + key.toUpperCase();
  }
  if (o.kind !== 'reflection') {
    const lab = document.createElement('label');
    lab.className = 'ovrow';
    lab.textContent = 'Side numbering';
    const edit = document.createElement('input');
    edit.id = 'domainPanelNumbers';
    edit.value = domainNumberText(o, r);
    edit.onchange = () => {
      try {
        const values = domainNumberList(edit.value, r.domain.length),
          before = snapshot();
        o.sideNumbers = values;
        commit(before);
      } catch (e) {
        message(e.message, true);
        edit.value = domainNumberText(o, r);
      }
    };
    lab.appendChild(edit);
    root.appendChild(lab);
  }
  if (o.preset === 'triangleSurface') {
    const actions = triangleActionsFor(o),
      label = document.createElement('label');
    label.className = 'ovrow';
    label.textContent = 'Triangle-group presentation';
    const select = document.createElement('select');
    select.id = 'triangleActionPicker';
    for (const action of actions) {
      const option = document.createElement('option');
      option.value = action.label;
      option.textContent = `${action.label} · (${action.signature.join(',')}`;
      option.textContent += ')';
      select.appendChild(option);
    }
    select.value = o.triangleActionPicker || o.triangleActionId || o.triangleId;
    select.onchange = () => {
      o.triangleActionPicker = select.value;
    };
    label.appendChild(select);
    root.appendChild(label);
    const details = document.createElement('details');
    details.id = 'trianglePresentationDetails';
    details.className = 'surface-alias-details';
    const summary = document.createElement('summary');
    summary.textContent = 'Aliases and other presentations';
    details.appendChild(summary);
    for (const action of actions) {
      const line = document.createElement('div');
      line.className = 'small';
      line.textContent = `${action.label} · (${action.signature.join(',')}) · ${triangleAliases(action).join(', ')}${action.name ? ' · ' + action.name : ''}`;
      details.appendChild(line);
    }
    root.appendChild(details);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'drawTriangleSurfaceTiling';
    button.className = 'wide small';
    button.textContent = 'Draw this triangle tiling';
    button.onclick = () => createTriangleActionTiling(o.id, select.value);
    root.appendChild(button);
  }
  const heading = document.createElement('h3');
  heading.textContent = 'Systoles';
  root.appendChild(heading);
  for (const [all, text] of [
    [false, 'Show one systole'],
    [true, 'Show all systoles'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = all ? 'showAllSystoles' : 'showOneSystole';
    button.className = 'wide small';
    button.textContent = text;
    button.disabled = !systoleActionId(o);
    button.onclick = () => createSystoles(o.id, all);
    root.appendChild(button);
  }
  const title = document.createElement('div');
  title.className = 'small';
  title.textContent = 'Axis of a word (a, b, A = a⁻¹; side numbers with ⁻¹)';
  root.appendChild(title);
  const word = document.createElement('input');
  word.id = 'groupWordInput';
  word.value = wordValue;
  word.spellcheck = false;
  root.appendChild(word);
  const axis = document.createElement('button');
  axis.type = 'button';
  axis.id = 'groupWordAxis';
  axis.className = 'wide small';
  axis.textContent = 'Draw axis of word';
  axis.onclick = () => createAxisObject(o.id, word.value);
  root.appendChild(axis);
}
// Lift one period of a quotient matrix axis to the disk: from the axis foot nearest the
// origin to its image under the matrix. Validate that the matrix preserves the source axis
// and that the lifted piece has the stated trace length.
function matrixAxisLiftResult(o, source) {
  // If the axis is a train of domain sides/vertices, there need not be an unambiguous
  // side-following walk. Show one exact finite lift of its known period instead of
  // hiding that quotient geodesic. The trace supplies the period independently.
  const foot = H.pointToGeodesic(H.C(), source.geo).foot,
    other = ISO.apply(source.transform, foot),
    length = H.dist(foot, other),
    fixed = source.geo.endpoints.map((z) => ISO.apply(source.transform, z)),
    a = source.geo.endpoints;
  const axisError = Math.min(
    H.abs(H.sub(fixed[0], a[0])) + H.abs(H.sub(fixed[1], a[1])),
    H.abs(H.sub(fixed[0], a[1])) + H.abs(H.sub(fixed[1], a[0]))
  );
  if (!(axisError < 2e-6) || Math.abs(length - source.length) > 2e-6)
    return {
      kind: 'wrapped',
      ok: false,
      error: 'The matrix does not preserve this axis with its stated translation length.',
    };
  const geo = H.geodesicFromPoints(foot, other),
    piece = {
      a: foot,
      b: other,
      geo,
      length,
      points: H.geodesicSegmentSamples(geo, foot, other, 48),
    };
  return wrappedSuccess(o, [piece], [], source.transform, {
    traceLength: source.length,
    pieceLength: length,
  });
}
function systoleActionId(o) {
  if (o?.preset === 'triangleSurface') {
    const id = o.triangleId || 'T2.1';
    return ['T2.1', 'T3.1', 'T3.3', 'T4.2', 'T7.1'].includes(id) ? id : null;
  }
  return { bolza: 'T2.1', klein: 'T3.1', picard: 'T3.3', bring: 'T4.2' }[o?.preset] || null;
}

function systoleDomainAlignment(domain, data) {
  if (!domain?.domain || !data?.polygon || domain.domain.length !== data.polygon.length)
    return ISO.identity();
  const angle =
    Math.atan2(domain.domain[0].y, domain.domain[0].x) -
    Math.atan2(data.polygon[0].y, data.polygon[0].x);
  if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 1e-12) return ISO.identity();
  const aligned = data.polygon.every(
    (z, i) => H.abs(H.sub(H.rot(z, angle), domain.domain[i])) < 1e-9
  );
  return aligned ? ISO.rotation(H.C(), angle) : ISO.identity();
}
// Align each candidate quotient axis into the current Dirichlet domain and test whether it
// lifts to this side's geodesic. A match returns that side as one wrapped-geodesic piece;
// createSystoles searches the candidates generated from the surface's side pairings.
function sideSystole(domainId, alignment, candidates, side) {
  const domain = resolve(domainId),
    a = domain.domain[side],
    b = domain.domain[(side + 1) % domain.domain.length],
    geo = H.geodesicFromPoints(a, b);
  for (const candidate of candidates)
    for (const equivalent of candidate.equivalents || [candidate]) {
      const originalSource = GroupAction.axisFromMatrix(
          decodeIsometryTransform(equivalent.transform)
        ),
        sourceGeo = H.geodesicFromPoints(
          ISO.apply(alignment, originalSource.geo.endpoints[0]),
          ISO.apply(alignment, originalSource.geo.endpoints[1])
        );
      if (!GroupAction.sameAxis(sourceGeo, geo)) continue;
      const matrix = ISO.compose(
          alignment,
          ISO.compose(equivalent.transform, ISO.inverse(alignment))
        ),
        props = {
          type: 'wrappedGeodesic',
          parents: [domainId, domainId],
          mode: 'matrixAxis',
          sourceGeo: geo,
          sourceLength: originalSource.length,
          matrix,
          cap: 200,
          axisFallback: true,
          showLength: false,
          style: 'accent',
        },
        piece = {
          a,
          b,
          geo,
          length: H.dist(a, b),
          points: H.geodesicSegmentSamples(geo, a, b, 48),
          entrySide: side,
          exitSide: side,
        };
      return {
        props,
        result: wrappedSuccess(props, [piece], [], matrix, {
          traceLength: originalSource.length,
          pieceLength: piece.length,
        }),
      };
    }
  return null;
}
function createSystoles(domainId, all = false) {
  const start = performance.now(),
    domain = objectById(domainId),
    id = systoleActionId(domain);
  if (!domain || !id) {
    message('Systoles need a known triangle-group surface.', true);
    return [];
  }
  message(
    all
      ? 'Computing all systoles from the Dirichlet side pairings…'
      : 'Computing a systole from the Dirichlet side pairings…'
  );
  try {
    const result = GroupAction.quotedSystoles(id, 'triangleSurface', domain.triangleCentre || 'r'),
      alignment = systoleDomainAlignment(
        resolve(domainId),
        GroupAction.enterData(id, 'triangleSurface', domain.triangleCentre || 'r')
      ),
      accepted = [];
    for (const candidate of result.systoles) {
      let match = null;
      for (const equivalent of candidate.equivalents || [candidate]) {
        const originalSource = GroupAction.axisFromMatrix(
            decodeIsometryTransform(equivalent.transform)
          ),
          sourceGeo = H.geodesicFromPoints(
            ISO.apply(alignment, originalSource.geo.endpoints[0]),
            ISO.apply(alignment, originalSource.geo.endpoints[1])
          ),
          props = {
            type: 'wrappedGeodesic',
            parents: [domainId, domainId],
            mode: 'matrixAxis',
            sourceGeo,
            sourceLength: originalSource.length,
            matrix: GroupAction.matrixAxisCopy(
              ISO.compose(alignment, ISO.compose(equivalent.transform, ISO.inverse(alignment)))
            ),
            cap: 200,
            axisFallback: true,
            allowMatrixLiftFallback: false,
            showLength: false,
            style: 'accent',
          };
        const r = wrappedGeodesicResult(props);
        if (r.ok) {
          match = { props, result: r };
          break;
        }
      }
      if (!match)
        for (let side = 0; side < resolve(domainId).domain.length; side++) {
          match = sideSystole(domainId, alignment, [candidate], side);
          if (match) break;
        }
      if (match) accepted.push(match);
    }
    if (!accepted.length) {
      const props = result.systoles[0].equivalents[0],
        matrix = GroupAction.matrixAxisCopy(
          ISO.compose(alignment, ISO.compose(props.transform, ISO.inverse(alignment)))
        ),
        source = GroupAction.axisFromMatrix(decodeIsometryTransform(matrix)),
        lifted = matrixAxisLiftResult(
          {
            type: 'wrappedGeodesic',
            parents: [domainId, domainId],
            mode: 'matrixAxis',
            matrix,
            sourceGeo: source.geo,
            sourceLength: source.length,
          },
          source
        );
      if (lifted.ok)
        accepted.push({
          props: {
            type: 'wrappedGeodesic',
            parents: [domainId, domainId],
            mode: 'matrixAxis',
            matrix,
            sourceGeo: source.geo,
            sourceLength: source.length,
          },
          result: lifted,
        });
    }
    if (!accepted.length) throw Error('No systole could be wrapped through this domain.');
    const before = snapshot(),
      made = (all ? accepted : accepted.slice(0, 1)).map(({ props }) =>
        newObject('wrappedGeodesic', props)
      );
    selected = new Set(made.map((o) => o.id));
    commit(before);
    const ms = performance.now() - start;
    message(
      `${made.length} systole${made.length === 1 ? '' : 's'} created in ${ms.toFixed(0)} ms. No lengths are displayed unless you label them.`
    );
    return made.map((o) => ({
      id: o.id,
      count: made.length,
      candidates: result.systoles.length,
      accepted: accepted.length,
      ms,
      result: resolve(o.id),
    }));
  } catch (e) {
    message(e.message, true);
    return [];
  }
}
let groupPanelDomainId = null,
  groupPanelKey = '',
  groupPanelState = null,
  groupPanelPreferPicker = false,
  groupPanelEditor = panelEditorLifecycle($('groupPanel'), () => {
    groupPanelKey = '';
    renderGroupPanel();
  });
function renderGroupPanel() {
  const root = $('groupPanel');
  if (!root) return;
  if (groupPanelState !== state) {
    groupPanelState = state;
    groupPanelKey = '';
  }
  const oldWord = $('groupWordInput')?.value || 'a b A B',
    domains = state.objects.filter((o) => o.type === 'fundamental'),
    targets = editTargets(),
    key = JSON.stringify([
      activeTab,
      domains.map((o) => [o.id, o.preset, o.kind, o.sideLabels]),
      targets.map((o) => [
        o.id,
        o.type,
        o.clipId,
        o.rotation,
        o.rotationCentre,
        o.p,
        o.q,
        o.r,
        o.layers,
        (o.sidePairs || []).map((pair) => !!pair.reflected),
        transformedDisplayName(o),
      ]),
      groupPanelDomainId,
    ]);
  if (key === groupPanelKey && root.childElementCount > 1) return;
  if (groupPanelEditor.defer(key)) return;
  groupPanelKey = key;
  root.replaceChildren();
  figureGroupPanel(root, targets);
  const lab = document.createElement('label');
  lab.className = 'ovrow';
  lab.textContent = 'Working domain';
  const picker = document.createElement('select');
  picker.id = 'groupDomainPicker';
  picker.appendChild(new Option('Choose a domain', ''));
  for (const o of domains) picker.appendChild(new Option(domainClipOptionName(o), o.id));
  let id =
    groupPanelPreferPicker && objectById(groupPanelDomainId)?.type === 'fundamental'
      ? groupPanelDomainId
      : targets.find((o) => o.type === 'fundamental')?.id ||
        (objectById(targets[0]?.clipId)?.type === 'fundamental' && targets[0].clipId);
  groupPanelPreferPicker = false;
  if (!id && groupPanelDomainId && objectById(groupPanelDomainId)?.type === 'fundamental')
    id = groupPanelDomainId;
  groupPanelDomainId = id || null;
  picker.value = id || '';
  picker.onchange = () => {
    groupPanelDomainId = picker.value || null;
    groupPanelPreferPicker = true;
    groupPanelKey = '';
    renderGroupPanel();
  };
  lab.appendChild(picker);
  root.appendChild(lab);
  const domain = id && objectById(id),
    groupType = domain && groupTypeText(domain, resolve(domain.id));
  if (groupType) {
    const line = document.createElement('p');
    line.id = 'groupTypeInfo';
    line.textContent = 'Group: ' + groupType + '.';
    lab.after(line);
  }
  if (domain) {
    const workspace = document.createElement('div');
    workspace.id = 'groupDomainWorkspace';
    root.appendChild(workspace);
    groupDomainInspector(workspace, domain, oldWord);
  }
  for (const o of targets.filter((o) => o.type === 'wrappedGeodesic')) {
    const title = document.createElement('h3');
    title.textContent = 'Wrapped geodesic';
    root.appendChild(title);
    const lr = document.createElement('label');
    lr.className = 'ovrow';
    lr.textContent = 'Show length';
    const lc = document.createElement('input');
    lc.type = 'checkbox';
    lc.id = 'wrappedShowLength';
    lc.checked = o.showLength !== false;
    lc.onchange = () => {
      const b = snapshot();
      o.showLength = lc.checked;
      commit(b);
    };
    lr.appendChild(lc);
    root.appendChild(lr);
    const rr = document.createElement('label');
    rr.className = 'ovrow';
    rr.textContent = 'Show lifts in domain coronas';
    const rc = document.createElement('input');
    rc.type = 'checkbox';
    rc.id = 'wrappedShowLifts';
    rc.checked = !!o.lifts;
    rc.onchange = () => {
      const b = snapshot();
      o.lifts = rc.checked;
      o.liftLayers = Math.max(2, objectById(o.parents[1])?.layers || 2);
      commit(b);
    };
    rr.appendChild(rc);
    root.appendChild(rr);
  }
  for (const o of targets.filter((o) => o.type === 'tessellation' || o.type === 'triangleTiling')) {
    const title = document.createElement('h3');
    title.textContent = 'Tiling';
    root.appendChild(title);
    const keys =
      o.type === 'tessellation'
        ? o.layers !== undefined
          ? ['p', 'q', 'layers']
          : ['p', 'q', 'depth']
        : ['p', 'q', 'r', 'layers'];
    const visibleKeys =
      tilingExtentOf(o) === 'radius' ? keys.filter((key) => key !== 'layers') : keys;
    for (const key of visibleKeys)
      field(
        root,
        o.type === 'triangleTiling' && o.triangleActionId && key === 'layers'
          ? 'Coronas (nonempty kernel)'
          : key === 'layers'
            ? 'Coronas'
            : key,
        objectNumber(o[key]),
        (v) => {
          const b = snapshot(),
            isTiling = o.type === 'triangleTiling',
            floor = key === 'depth' ? 0 : key === 'layers' ? 1 : isTiling ? 2 : 3;
          o[key] = Math.max(floor, parseInt(v) || floor);
          commit(b);
        }
      );
  }
  if (targets.length) {
    const clipTargets = targets.filter((o) => o.type !== 'fundamental' && o.type !== 'isometry');
    if (clipTargets.length) appendClipDomainControl(root, clipTargets);
    appendGroupObjectControls(root, targets);
  }
  const instructions = document.createElement('p');
  instructions.className = 'small';
  instructions.textContent =
    'Select a curve to wrap it or an object to make an orbit. New systoles are ordinary editable curves with no automatic length labels.';
  root.appendChild(instructions);
}
function domainClipOptionName(o) {
  const names = {
      g2: '4g-gon, g = 2',
      g3: '4g-gon, g = 3',
      g4: '4g-gon, g = 4',
      g5: '4g-gon, g = 5',
      g6: '4g-gon, g = 6',
      bolza: 'Bolza octagon',
      klein: 'Klein quartic 14-gon',
      picard: 'Picard curve 24-gon',
      bring: 'Bring curve 20-gon',
      pq: 'Reflection {P,Q}',
      pqr: 'Reflection (p,q,r)',
      custom: 'Custom domain',
    },
    triangle =
      o.preset === 'triangleSurface'
        ? triangleChoice(HyperTriangle.recordOf(o.triangleId || 'T2.1'))
        : null,
    regular = o.preset === 'regularPolygon' ? regularPolygonNoteText(o) : null,
    wiman = ['wiman1', 'wiman2'].includes(o.preset)
      ? `Wiman type ${o.preset === 'wiman1' ? 'I' : 'II'}, g = ${domainGenusValue(o)}`
      : null;
  return (
    o.label ||
    (o.type === 'fundamental'
      ? (triangle || regular || wiman || names[o.preset] || 'Legacy fundamental domain') +
        ' (' +
        o.id +
        ')'
      : 'Polygon (' + o.id + ')')
  );
}

function appendClipDomainControl(root, targets) {
  if (targets.every((o) => o.type === 'triangleTiling' && o.triangleActionId)) return;
  const first = targets[0],
    value = (first && first.clipId) || '',
    lab = document.createElement('label');
  lab.className = 'ovrow';
  lab.textContent = 'Show only inside';
  const select = document.createElement('select');
  select.id = 'clipToDomain';
  select.appendChild(new Option('Whole scene', ''));
  for (const o of state.objects.filter(
    (x) => (x.type === 'polygon' || x.type === 'fundamental') && !targets.includes(x)
  )) {
    select.appendChild(new Option(domainClipOptionName(o), o.id));
  }
  select.value = value;
  select.onchange = () => {
    const before = snapshot();
    for (const o of targets)
      if (select.value) {
        const fresh = !o.clipId,
          changed = o.clipId !== select.value;
        o.clipId = select.value;
        if (fresh) o.fillDomain = true;
        if (changed && o.type === 'tessellation') {
          delete o.rotation;
          delete o.rotationCentre;
        }
      } else {
        delete o.clipId;
        delete o.fillDomain;
      }
    commit(before);
  };
  lab.appendChild(select);
  root.appendChild(lab);
  if (targets.length === 1 && first.type === 'tessellation') {
    const row = document.createElement('label');
    row.className = 'ovrow';
    row.textContent = 'Fill domain';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.id = 'fillDomain';
    check.dataset.fillDomain = '1';
    check.checked = !!first.clipId && (first.fillDomain ?? true);
    check.disabled = !first.clipId;
    check.onchange = () => {
      const before = snapshot();
      first.fillDomain = check.checked;
      commit(before);
    };
    row.appendChild(check);
    root.appendChild(row);
    if (objectById(first.clipId)?.type === 'fundamental') {
      const status = tilingGroupCheck(first);
      if (status.applicable && !status.valid) {
        const warning = document.createElement('div');
        warning.className = 'small';
        warning.id = 'tilingGroupWarning';
        warning.dataset.error = 'true';
        warning.textContent = `the tiling is not invariant under side pairing ${status.pair}: tiles will not match across glued sides`;
        root.appendChild(warning);
        const align = document.createElement('button');
        align.type = 'button';
        align.id = 'alignTilingGroup';
        align.className = 'wide small';
        align.textContent = 'Align tiling to the group';
        align.onclick = () => {
          const before = snapshot(),
            found = findTilingGroupAlignment(first);
          if (!found) {
            message('No rotation by a multiple of π/n makes this tiling invariant.', true);
            return;
          }
          first.rotation = found.angle;
          first.rotationCentre = found.centre;
          commit(before);
          message('Aligned tiling to the group.');
        };
        root.appendChild(align);
      }
    }
  }
}
function surfaceDomains() {
  return state.objects.filter(
    (o) =>
      o.type === 'fundamental' && resolve(o.id)?.kind === 'domain' && resolve(o.id).pairs.length
  );
}
function createWrappedObject(sourceId, domainId, props = {}) {
  const data = {
      type: 'wrappedGeodesic',
      parents: [sourceId, domainId],
      mode: 'wrap',
      cap: 50,
      ...props,
    },
    r = wrappedGeodesicResult(data);
  if (!r.ok && !r.pieces?.length) {
    message(r.error, true);
    return null;
  }
  const source = objectById(sourceId),
    before = snapshot(),
    o = newObject('wrappedGeodesic', {
      ...data,
      style: source?.style || 'accent',
      override: source?.override ? { ...source.override } : undefined,
    });
  selected = new Set([o.id]);
  commit(before);
  message(
    r.ok
      ? `Closed geodesic: ${r.pieces.length} piece${r.pieces.length === 1 ? '' : 's'}, length ${fmt(r.length)}.`
      : r.error,
    !r.ok
  );
  return o;
}
function createAxisObject(domainId, word, props = {}) {
  const data = {
    type: 'wrappedGeodesic',
    parents: [domainId, domainId],
    mode: 'axis',
    word,
    cap: 50,
    ...props,
  };
  let r = wrappedGeodesicResult(data);
  if (!r.ok && /domain vertex/.test(r.error)) {
    r = wrappedGeodesicResult({ ...data, axisFallback: true });
    if (r.ok)
      message(
        'The axis crosses domain vertices; it is drawn from the word because wrapping through a vertex is undefined.'
      );
  }
  if (!r.ok && !r.pieces?.length) {
    message(r.error, true);
    return null;
  }
  const before = snapshot(),
    o = newObject('wrappedGeodesic', { ...data, axisFallback: r.axisFallback, style: 'accent' });
  selected = new Set([o.id]);
  commit(before);
  message(
    r.ok
      ? `Axis word ${r.label}: ${r.pieces.length} piece${r.pieces.length === 1 ? '' : 's'}, ${r.primitive ? `primitive length ${fmt(r.length)}, translation length ${fmt(r.traceLength)}` : `length ${fmt(r.length)}`}.`
      : r.error,
    !r.ok
  );
  return o;
}
function continueThroughPairings(id, domainId) {
  return createWrappedObject(id, domainId, { mode: 'wrap', cap: 50 });
}
function groupOrbitRecords(domain, depth, mode) {
  const pairs = domain.pairs.map((pair) => ({ ...pair, map: groupWordMap(pair, domain.domain) })),
    by = HyperDomain.augmentPairs(domain.domain, pairs),
    layers =
      mode === 'corona'
        ? HyperDomain.vertexCoronaLayers(domain.domain, pairs, depth)
        : HyperDomain.genericLayers(domain.domain, [...by.values()], depth);
  return layers.flatMap((level, levelIndex) =>
    level.map((rec) => ({
      ...rec,
      level: levelIndex,
      signed: rec.word.map((g) =>
        typeof g === 'number' ? g : g.source < g.target ? g.index : -g.index
      ),
    }))
  );
}
function createOrbit(sourceId, domainId, { depth = 2, mode = 'corona', clipMode = 'domain' } = {}) {
  const domain = resolve(domainId),
    source = objectById(sourceId);
  if (!source || !domain || domain.kind !== 'domain') {
    message('Choose an object and a paired fundamental domain.', true);
    return null;
  }
  depth = Math.max(1, Math.min(4, Math.floor(depth)));
  const records = groupOrbitRecords(domain, depth, mode);
  if (records.length > 2000) {
    message(`This orbit needs ${records.length} copies; reduce the depth.`, true);
    return null;
  }
  const before = snapshot(),
    controller = newObject('groupOrbit', { parents: [sourceId, domainId], depth, mode, clipMode });
  for (const rec of records) {
    const props = {
      parents: [sourceId, domainId, controller.id],
      word: rec.signed,
      orbitId: controller.id,
      orbitLevel: rec.level,
      style: source.style,
      override: source.override ? { ...source.override } : undefined,
    };
    if (clipMode === 'domain') props.clipId = domainId;
    else if (clipMode === 'view') props.viewClip = true;
    newObject('groupImage', props);
  }
  selected = new Set([controller.id]);
  commit(before);
  message(
    `Orbit: ${records.length} linked copies through ${mode === 'corona' ? 'vertex corona' : 'word length'} ${depth}.`
  );
  return controller;
}
function appendGroupObjectControls(root, targets) {
  if (targets.length !== 1) return;
  const o = targets[0],
    domains = surfaceDomains();
  if (o.type === 'wrappedGeodesic') return;
  if (!domains.length || o.type === 'fundamental' || o.type === 'groupOrbit') return;
  const domainControl = (id) => {
    const lab = document.createElement('label');
    lab.className = 'ovrow';
    lab.textContent = 'Group action';
    const select = document.createElement('select');
    select.id = id;
    for (const d of domains) select.appendChild(new Option(domainClipOptionName(d), d.id));
    select.value = o.clipId && domains.some((d) => d.id === o.clipId) ? o.clipId : domains[0].id;
    lab.appendChild(select);
    root.appendChild(lab);
    return select;
  };
  if (['geodesic', 'segment', 'ray'].includes(o.type)) {
    const select = domainControl('wrapDomain'),
      button = document.createElement('button');
    button.type = 'button';
    button.id = 'continuePairings';
    button.className = 'wide small';
    button.textContent = 'Continue through pairings';
    button.onclick = () => continueThroughPairings(o.id, select.value);
    root.appendChild(button);
  }
  if (!['wrappedGeodesic', 'groupImage'].includes(o.type)) {
    const select = domainControl('orbitDomain'),
      depth = document.createElement('input');
    depth.id = 'orbitDepth';
    depth.type = 'number';
    depth.min = '1';
    depth.max = '4';
    depth.step = '1';
    depth.value = '2';
    const dr = document.createElement('label');
    dr.className = 'ovrow';
    dr.textContent = 'Orbit depth';
    dr.appendChild(depth);
    root.appendChild(dr);
    const mode = document.createElement('select');
    mode.id = 'orbitMode';
    mode.innerHTML =
      '<option value="corona">vertex coronas</option><option value="word">word length</option>';
    const mr = document.createElement('label');
    mr.className = 'ovrow';
    mr.textContent = 'Depth convention';
    mr.appendChild(mode);
    root.appendChild(mr);
    const clip = document.createElement('select');
    clip.id = 'orbitClip';
    clip.innerHTML =
      '<option value="domain">clip to domain</option><option value="view">clip to view</option><option value="none">unclipped</option>';
    const cr = document.createElement('label');
    cr.className = 'ovrow';
    cr.textContent = 'Orbit copies';
    cr.appendChild(clip);
    root.appendChild(cr);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'createOrbit';
    button.className = 'wide small';
    button.textContent = 'Create group orbit';
    button.onclick = () =>
      createOrbit(o.id, select.value, {
        depth: Number(depth.value),
        mode: mode.value,
        clipMode: clip.value,
      });
    root.appendChild(button);
  }
}
