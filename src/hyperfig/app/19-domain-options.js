function domainPresetValue() {
  const raw = $('domainPreset')?.value || 'custom';
  return raw === 'known' ? $('knownFamily')?.value || 'triangleSurface' : raw;
}
let triangleFamily = null;
function domainGenusValue(o) {
  return Math.max(2, Math.min(8, parseInt(o?.genus) || 2));
}
function triangleGenusValue(o) {
  return Math.max(2, Math.min(7, parseInt(o?.genus) || 2));
}
function triangleAliases(action) {
  return (action.aliases || [action.label]).filter((label) => label !== action.label);
}
function triangleChoice(action) {
  const suffix = triangleAliases(action).length
    ? ' · same: ' + triangleAliases(action).join(', ')
    : '';
  return `${action.label} · (${action.signature.join(',')})${suffix}${action.name ? ' · ' + action.name : ''}`;
}
function triangleShortChoice(action) {
  return `${action.label} · (${action.signature.join(',')})${action.name ? ' · ' + String(action.name).split(' = ')[0] : ''}`;
}
function trianglePresentationDetails(action) {
  return `${triangleChoice(action)} — other presentations: ${triangleActionsFor(action)
    .map((a) => `${a.label} (${a.signature.join(',')})`)
    .join(', ')}`;
}
function compareTriangleActions(a, b) {
  const number = (label) => Number(/^T\d+\.(\d+)$/.exec(label)?.[1] || 0);
  return number(a.label) - number(b.label) || a.label.localeCompare(b.label);
}
function triangleActionsAtGenus(genus) {
  return TRIANGLE_SURFACE_DATA.filter((action) => action.genus === genus)
    .slice()
    .sort(compareTriangleActions);
}
const DOMAIN_PRESET_NAMES = {
  known: 'Known surface',
  custom: 'Glue my own polygon',
  triangleSurface: 'Known surface',
  regularPolygon: 'Known surface',
  pq: 'Reflection {P,Q}',
  pqr: 'Reflection (p,q,r)',
  g2: '4g-gon, g = 2',
  g3: '4g-gon, g = 3',
  g4: '4g-gon, g = 4',
  g5: '4g-gon, g = 5',
  g6: '4g-gon, g = 6',
  wiman1: 'Wiman type I',
  wiman2: 'Wiman type II',
  bolza: 'Bolza octagon',
  klein: 'Klein quartic 14-gon',
  picard: 'Picard curve 24-gon',
  bring: 'Bring curve 20-gon',
};
function domainSourceValue(preset) {
  return ['triangleSurface', 'regularPolygon'].includes(preset) ? 'known' : preset;
}
function domainPresetOptions(current) {
  const out = ['known', 'custom'].map((value) => [value, DOMAIN_PRESET_NAMES[value]]);
  if (current && !out.some(([value]) => value === current))
    out.push([current, 'Current: ' + (DOMAIN_PRESET_NAMES[current] || 'legacy domain')]);
  return out;
}

function regularSourceKey(type, genus) {
  return type === 'standard' ? 'g' + genus : type;
}
function domainSourceKey(o) {
  return o.preset === 'regularPolygon'
    ? regularSourceKey(o.regularPreset || 'wiman1', domainGenusValue(o))
    : o.preset;
}
// Standard regular domains stop at genus 6; Wiman families continue through genus 8.
function regularGenusLimit(o) {
  return o?.regularPreset === 'standard' ? 6 : 8;
}
// Wiman type I uses triangle signature (2,2g+1,4g+2), and type II uses (2,4g,4g).
function wimanTriangleAction(type, genus) {
  const signature =
      type === 'wiman1' ? [2, 2 * genus + 1, 4 * genus + 2] : [2, 4 * genus, 4 * genus],
    order = type === 'wiman1' ? 4 * genus + 2 : 4 * genus;
  return (
    TRIANGLE_SURFACE_DATA.find(
      (action) =>
        action.genus === genus &&
        [action, ...(action.triangleAliases || [])].some(
          (a) => a.signature.join(',') === signature.join(',') && a.order === order
        )
    ) || null
  );
}
function domainSourceSideNumbers(o) {
  return HyperDomain.preset(domainSourceKey(o), domainGenusValue(o))?.sideNumbers;
}
function regularPolygonNoteText(o) {
  const g = domainGenusValue(o),
    type = o.regularPreset || 'standard';
  if (type === 'standard') return `Standard 4g-gon, g = ${g} · no triangle-surface entry`;
  const label = `Wiman type ${type === 'wiman1' ? 'I' : 'II'}, g = ${g}`;
  if (g >= 8) return label + ' · beyond the embedded triangle-surface range';
  const action = wimanTriangleAction(type, g);
  return label + (action ? ' · in Triangle surface: ' + triangleChoice(action) : '');
}
function triangleActionsFor(o) {
  const id = typeof o === 'string' ? o : o?.triangleId;
  if (!id) return [];
  const base = TRIANGLE_SURFACE_DATA.find(
    (a) => a.label === id || (a.triangleAliases || []).some((x) => x.label === id)
  );
  return base ? HyperTriangle.aliasActions(base) : [];
}
// Named legacy presets use fixed embedded records: picard is T3.3 and bring is T4.2.
function triangleAlias(preset, genus) {
  if (preset === 'picard') return 'T3.3';
  if (preset === 'bring') return 'T4.2';
  if (preset !== 'wiman1' || genus > 7) return null;
  const signature = [2, 2 * genus + 1, 4 * genus + 2],
    matches = TRIANGLE_SURFACE_DATA.filter(
      (a) =>
        a.genus === genus &&
        a.order === 4 * genus + 2 &&
        a.signature.every((v, i) => v === signature[i])
    );
  return matches.find((a) => a.name?.includes('Wiman'))?.label || matches[0]?.label || null;
}
function trianglePresetData(o) {
  const id = o.triangleActionId || o.triangleId || triangleAlias(o.preset, domainGenusValue(o)),
    action = HyperTriangle.recordOf(id),
    result = HyperTriangle.domain(action, o.triangleCentre || 'r');
  o.triangleFamily =
    o.triangleFamily ||
    (id === 'T3.3'
      ? 'picard'
      : id === 'T4.2'
        ? 'bring'
        : triangleAlias('wiman1', action.genus) === action.label
          ? 'wiman1'
          : null);
  const recipe = result.pairing.flatMap((target, source) =>
      source < target ? [[source, target, 'reverse']] : []
    ),
    pairs = HyperDomain.makePairs(result.points, recipe),
    sideNumbers = result.points.map(
      (_, side) => pairs.find((p) => p.source === side || p.target === side)?.index ?? side + 1
    );
  return {
    key: 'triangleSurface',
    n: result.points.length,
    points: result.points,
    pairs,
    recipe,
    note: `${triangleChoice(action)}; ${result.fallback ? `recentred r-domain at ${o.triangleCentre || 'r'} (not Dirichlet)` : `Dirichlet centre ${o.triangleCentre || 'r'}`}; systole ${result.systole.toFixed(9)}.`,
    kind: 'surface',
    sideNumbers,
    genus: action.genus,
    action,
    systole: result.systole,
    tiling: null,
  };
}
function syncTriangleChoices(o) {
  const show = o.preset === 'triangleSurface';
  if ($('triangleSurfaceChoiceRow')) $('triangleSurfaceChoiceRow').hidden = !show;
  if (!show) return;
  const genus = triangleGenusValue(o),
    select = $('triangleSurface');
  $('triangleGenus').value = String(genus);
  $('triangleCentre').value = o.triangleCentre || 'r';
  select.replaceChildren();
  for (const action of triangleActionsAtGenus(genus)) {
    const option = document.createElement('option');
    option.value = action.label;
    option.textContent = triangleShortChoice(action);
    option.title = triangleChoice(action);
    select.appendChild(option);
  }
  select.value =
    o.triangleId && triangleActionsAtGenus(genus).some((a) => a.label === o.triangleId)
      ? o.triangleId
      : select.options[0]?.value || '';
}
function domainOptionValues() {
  return {
    preset: domainPresetValue(),
    kind: $('domainKind')?.value || 'surface',
    regularPreset: $('regularPolygonPreset')?.value || 'standard',
    layers: Math.max(1, Math.min(8, parseInt($('domainLayers')?.value) || 1)),
    genus:
      domainPresetValue() === 'triangleSurface'
        ? triangleGenusValue({ genus: $('triangleGenus')?.value })
        : domainGenusValue({ genus: $('domainGenus')?.value }),
    triangleId: $('triangleSurface')?.value || 'T2.1',
    triangleCentre: $('triangleCentre')?.value || 'r',
    labels: $('domainLabels')?.value || 'numbers',
    arrowClass: Number($('domainArrowClass')?.value || 1),
    orientation: $('domainOrientation')?.value || 'reverse',
    p: Number($('domainP')?.value || 7),
    q: Number($('domainQ')?.value || 3),
    r: Number($('domainR')?.value || 7),
    saved: [...($('domainSaved')?.selectedOptions || [])].map((x) => x.value),
  };
}
function fundamentalPropsFromOptions(opts) {
  return {
    parents: [],
    preset: opts.preset,
    kind: opts.kind,
    layers: opts.layers,
    sideLabels: opts.labels,
    sideNumbers: domainSourceSideNumbers(opts),
    genus: opts.genus,
    regularPreset: opts.regularPreset,
    triangleFamily: opts.triangleFamily || null,
    triangleId: opts.triangleId,
    triangleCentre: opts.triangleCentre,
    arrowClass: opts.arrowClass,
    orientation: opts.orientation,
    p: opts.p,
    q: opts.q,
    r: opts.r,
    generators: opts.saved,
    style: 'construction',
  };
}

function syncDomainOptions(o) {
  const opts = o
    ? {
        preset: o.preset || 'custom',
        kind: o.kind || 'reflection',
        regularPreset: o.regularPreset || 'standard',
        layers: o.layers === undefined ? 1 : objectNumber(o.layers),
        genus: o.preset === 'triangleSurface' ? triangleGenusValue(o) : domainGenusValue(o),
        triangleFamily: o.triangleFamily || null,
        triangleId: o.triangleId || 'T2.1',
        triangleCentre: o.triangleCentre || 'r',
        labels: o.sideLabels || 'numbers',
        arrowClass: o.arrowClass || 1,
        orientation: o.orientation || 'reverse',
        p: o.p || 7,
        q: o.q || 3,
        r: o.r || 7,
        saved: o.generators || [],
      }
    : {
        preset: 'custom',
        kind: 'surface',
        regularPreset: 'standard',
        layers: 1,
        genus: 2,
        triangleFamily: null,
        triangleId: 'T2.1',
        triangleCentre: 'r',
        labels: 'numbers',
        arrowClass: 1,
        orientation: 'reverse',
        p: 7,
        q: 3,
        r: 7,
        saved: [],
      };
  if (o?.preset === 'triangleSurface') opts.triangleId = o.triangleActionId || opts.triangleId;
  triangleFamily = o?.triangleFamily || null;
  if (['triangleSurface', 'regularPolygon'].includes(opts.preset)) opts.kind = 'surface';
  if (['pq', 'pqr'].includes(opts.preset)) opts.kind = 'reflection';
  if (opts.preset === 'regularPolygon') opts.genus = Math.min(regularGenusLimit(opts), opts.genus);
  const menu = $('domainPreset');
  if (menu) {
    menu.replaceChildren();
    for (const [value, name] of domainPresetOptions(opts.preset))
      menu.appendChild(new Option(name, value));
    menu.value = domainSourceValue(opts.preset);
  }
  if ($('knownFamily'))
    $('knownFamily').value = ['triangleSurface', 'regularPolygon'].includes(opts.preset)
      ? opts.preset
      : 'triangleSurface';
  if ($('domainCustomGuide')) $('domainCustomGuide').hidden = opts.preset !== 'custom';
  if ($('triangleSurfaceFields'))
    $('triangleSurfaceFields').hidden = !['triangleSurface', 'regularPolygon'].includes(
      opts.preset
    );
  if ($('triangleChoiceFields'))
    $('triangleChoiceFields').hidden = opts.preset !== 'triangleSurface';
  if ($('domainKindRow'))
    $('domainKindRow').hidden = ['triangleSurface', 'regularPolygon', 'pq', 'pqr'].includes(
      opts.preset
    );
  for (const [k, id] of Object.entries({
    kind: 'domainKind',
    regularPreset: 'regularPolygonPreset',
    layers: 'domainLayers',
    genus: 'domainGenus',
    labels: 'domainLabels',
    arrowClass: 'domainArrowClass',
    orientation: 'domainOrientation',
    p: 'domainP',
    q: 'domainQ',
    r: 'domainR',
  })) {
    if ($(id)) $(id).value = opts[k];
  }
  if ($('domainSaved')) {
    $('domainSaved').replaceChildren();
    for (const iso of state.objects.filter((x) => x.type === 'isometry')) {
      const op = document.createElement('option');
      op.value = iso.id;
      op.textContent = iso.label;
      op.selected = opts.saved.includes(iso.id);
      $('domainSaved').appendChild(op);
    }
  }
  syncTriangleChoices(opts);
  const reflection = opts.kind === 'reflection',
    saved = opts.kind === 'saved',
    fixed = ['triangleSurface', 'regularPolygon', 'pq', 'pqr'].includes(opts.preset),
    regular = opts.preset === 'regularPolygon',
    orientation =
      (!regular && opts.kind === 'surface' && ['custom', 'klein', 'bolza'].includes(opts.preset)) ||
      (!regular && opts.kind === 'surface' && String(opts.preset).startsWith('g')),
    genus = regular || ['wiman1', 'wiman2'].includes(opts.preset);
  if ($('domainKind')) $('domainKind').disabled = fixed;
  if ($('regularPolygonFields')) $('regularPolygonFields').hidden = !regular;
  if ($('regularPolygonNote')) {
    $('regularPolygonNote').hidden = !regular;
    $('regularPolygonNote').textContent = regular ? regularPolygonNoteText(opts) : '';
    $('regularPolygonNote').title = $('regularPolygonNote').textContent;
  }
  if ($('domainPqrFields'))
    $('domainPqrFields').hidden = !reflection || !['pq', 'pqr'].includes(opts.preset);
  if ($('domainRLabel')) $('domainRLabel').hidden = opts.preset !== 'pqr';
  if ($('domainGenusRow')) {
    $('domainGenusRow').hidden = !genus;
    $('domainGenus').max = String(regular ? regularGenusLimit(opts) : 8);
    $('domainGenus').min = String(
      regular &&
        opts.regularPreset !== 'standard' &&
        !(o?.preset === 'regularPolygon' && domainGenusValue(o) < 8)
        ? 8
        : 2
    );
  }
  if ($('domainSavedRow')) $('domainSavedRow').hidden = !saved;
  if ($('domainLabelsRow')) $('domainLabelsRow').hidden = reflection;
  if ($('domainArrowTypeLabel'))
    $('domainArrowTypeLabel').hidden = reflection || opts.labels !== 'arrows';
  if ($('domainOrientationRow')) $('domainOrientationRow').hidden = !orientation;
  if ($('domainOrientation')) $('domainOrientation').disabled = !orientation;
  if ($('domainStatus'))
    $('domainStatus').textContent = saved
      ? 'Choose saved isometries above, then click the polygon.'
      : reflection
        ? 'Click the canvas to construct the reflection tiling.'
        : opts.preset === 'custom'
          ? 'Choose a polygon, then side a and its partner side b. Click an arrow to change the identification.'
          : opts.preset === 'triangleSurface'
            ? 'Choose a surface, then click to place its Dirichlet domain.'
            : regular
              ? 'Choose a regular surface, then click to place its Dirichlet domain.'
              : 'Choose a domain in Advanced or load a legacy scene.';
  updateCustomGlueStatus();
}
function domainOptionChanged() {
  toolInstruction(HINTS.fundamental);
  const opts = domainOptionValues(),
    alias = triangleAlias(opts.preset, opts.genus),
    selectedDomain = editTargets().find((o) => o.type === 'fundamental'),
    family = alias
      ? opts.preset
      : (selectedDomain?.triangleFamily || triangleFamily) === 'wiman1'
        ? 'wiman1'
        : null;
  if (['triangleSurface', 'regularPolygon'].includes(opts.preset)) opts.kind = 'surface';
  if (['pq', 'pqr'].includes(opts.preset)) opts.kind = 'reflection';
  if (opts.preset === 'regularPolygon') {
    opts.genus = Math.min(regularGenusLimit(opts), opts.genus);
    if (
      opts.regularPreset !== 'standard' &&
      (selectedDomain?.preset !== 'regularPolygon' ||
        (selectedDomain.regularPreset || 'standard') !== opts.regularPreset)
    )
      opts.genus = 8;
  }
  if (alias) {
    opts.preset = 'triangleSurface';
    opts.kind = 'surface';
    opts.triangleId = alias;
    opts.genus = HyperTriangle.recordOf(alias).genus;
  }
  if (family) {
    const id = triangleAlias(family, opts.genus);
    if (id) opts.triangleId = id;
    opts.triangleFamily = family;
  }
  if (selectedDomain) {
    const before = snapshot(),
      reshaped =
        opts.preset !== selectedDomain.preset ||
        opts.regularPreset !== (selectedDomain.regularPreset || 'wiman1') ||
        opts.genus !== domainGenusValue(selectedDomain) ||
        opts.triangleId !== selectedDomain.triangleId ||
        opts.triangleCentre !== (selectedDomain.triangleCentre || 'r');
    if (opts.preset !== 'custom' && reshaped)
      selectedDomain.sideNumbers = domainSourceSideNumbers(opts);
    Object.assign(selectedDomain, {
      preset: opts.preset,
      kind: opts.kind,
      regularPreset: opts.regularPreset,
      layers: opts.layers,
      genus: opts.genus,
      triangleFamily: opts.triangleFamily || null,
      triangleId: opts.triangleId,
      triangleCentre: opts.triangleCentre,
      sideLabels: opts.labels,
      arrowClass: opts.arrowClass,
      orientation: opts.orientation,
      p: opts.p,
      q: opts.q,
      r: opts.r,
      generators: opts.saved,
    });
    commit(before);
    syncDomainOptions(selectedDomain);
    return;
  }
  syncDomainOptions({ ...opts, sideLabels: opts.labels, generators: opts.saved });
  syncPlacementControls();
}

function domainDataFor(o) {
  if (o.preset === 'regularPolygon')
    return HyperDomain.preset(domainSourceKey(o), domainGenusValue(o));
  if (o.preset === 'triangleSurface' || triangleAlias(o.preset, domainGenusValue(o)))
    return trianglePresetData(o);
  if (o.preset && o.preset !== 'custom') {
    const d = HyperDomain.preset(o.preset, domainGenusValue(o));
    if (d) return d;
  }
  if (o.parents?.length) {
    const src = resolve(o.parents[0]);
    if (src?.points) return { points: src.points.map((z) => ({ x: z.x, y: z.y })), custom: true };
    return null;
  }
  return HyperDomain.preset(o.preset || 'bolza', domainGenusValue(o));
}
function domainResult(o) {
  const kind = o.kind || (!o.preset ? 'reflection' : 'surface'),
    layers = Math.max(1, Math.min(8, o.layers === undefined ? 1 : objectNumber(o.layers) || 1));
  if (kind === 'reflection' && ['pq', 'pqr'].includes(o.preset)) {
    if (o.preset === 'pq')
      return {
        kind: 'tessellation',
        tessellation: H.regularTiling(objectNumber(o.p), objectNumber(o.q), layers),
        validation: HyperDomain.validateReflection(),
      };
    return {
      kind: 'triangleTiling',
      tiling: H.triangleTiling(objectNumber(o.p), objectNumber(o.q), objectNumber(o.r), layers),
      draw: o.draw || 'triangles',
      colouring: o.colouring || 'checkerboard',
      shadeABC: !!o.shadeABC,
      validation: HyperDomain.validateReflection(),
    };
  }
  if (['pq', 'pqr'].includes(o.preset))
    return {
      kind: 'error',
      error: 'Reflection {P,Q} and (p,q,r) presets require Reflection generators.',
    };
  const data = domainDataFor(o);
  if (!data) return { kind: 'error', error: 'Choose a polygon for a custom domain.' };
  if (kind === 'reflection') {
    const depth = o.depth === undefined ? layers - 1 : o.depth;
    return {
      kind: 'tessellation',
      tessellation: { polygons: reflectionGroup(data.points, depth) },
      validation: HyperDomain.validateReflection(),
    };
  }
  if (kind === 'saved') {
    const selectedGenerators = (o.generators || [])
      .map((id) => {
        const iso = objectById(id);
        return iso ? { id, map: isometryTransform(iso, new Set()) } : null;
      })
      .filter(Boolean);
    if (!selectedGenerators.length)
      return { kind: 'error', error: 'Choose at least one saved isometry.' };
    const generators = selectedGenerators.flatMap((gen) => [
      gen,
      { id: gen.id + '^-1', map: ISO.inverse(gen.map) },
    ]);
    const levels = HyperDomain.genericLayers(data.points, generators, layers),
      validation = {
        type: 'saved',
        valid: true,
        text: `saved-isometry group (${selectedGenerators.length} generator${selectedGenerators.length === 1 ? '' : 's'}, with inverses)`,
        cycles: [],
      };
    return {
      kind: 'domain',
      preset: o.preset || 'custom',
      domain: data.points,
      points: data.points,
      pairs: [],
      generators,
      levels,
      polygons: levels.flat().map((rec) => rec.points),
      validation,
    };
  }
  const recipes = (o.sidePairs || []).map((p) => [
      p.source,
      p.target,
      p.reflected ? 'reverse' : 'direct',
    ]),
    pairs = o.preset === 'custom' ? HyperDomain.makePairs(data.points, recipes) : data.pairs || [];
  if (!pairs.length) {
    const levels = [
      [{ T: ISO.identity(), points: HyperDomain.clonePoints(data.points), word: [] }],
    ];
    return {
      kind: 'domain',
      preset: o.preset || 'custom',
      domain: data.points,
      points: data.points,
      pairs,
      generators: [],
      levels,
      polygons: [data.points],
      sideNumbers:
        o.sideNumbers ||
        data.sideNumbers ||
        data.points.map(
          (_, side) => pairs.find((p) => p.source === side || p.target === side)?.index ?? side + 1
        ),
      validation: {
        type: 'warning',
        valid: false,
        text: 'Choose two polygon sides to add a pairing.',
        cycles: [],
      },
    };
  }
  const generators = [...HyperDomain.augmentPairs(data.points, pairs).values()],
    levels = HyperDomain.vertexCoronaLayers(data.points, pairs, layers);
  return {
    kind: 'domain',
    preset: o.preset || 'custom',
    domain: data.points,
    points: data.points,
    pairs,
    generators,
    levels,
    polygons: levels.flat().map((rec) => rec.points),
    validation: HyperDomain.validateSurface(data.points, pairs),
    sideNumbers:
      o.sideNumbers ||
      data.sideNumbers ||
      data.points.map(
        (_, side) => pairs.find((p) => p.source === side || p.target === side)?.index ?? side + 1
      ),
  };
}
function domainSideLabelData(o, r) {
  if (!r || r.kind !== 'domain' || (o.sideLabels || 'numbers') === 'none') return [];
  const mode = o.sideLabels || 'numbers',
    centre = centroid(r.domain),
    labels = [];
  const labelsBySide = new Map();
  for (const p of r.pairs)
    for (const [side, other] of [
      [p.source, p.target],
      [p.target, p.source],
    ]) {
      if (labelsBySide.has(side)) continue;
      const a = r.domain[side],
        b = r.domain[(side + 1) % r.domain.length],
        mid = H.lerp(a, b, 0.5),
        out = H.unit(H.sub(mid, centre)),
        point = H.add(mid, H.scale(out, 0.045));
      let text;
      if (mode === 'arrows') text = ['', '→', '⇒', '⇛'][o.arrowClass || 1];
      else if (mode === 'letters') {
        const letter = String.fromCharCode(96 + p.index);
        text = side === p.source ? letter : letter + '⁻¹';
      } else text = String(r.sideNumbers?.[side] ?? p.index);
      labelsBySide.set(side, { point, text, source: other, index: p.index, side });
    }
  return [...labelsBySide.values()];
}
function domainLetterText(text) {
  if (/^[a-z]$/.test(text)) return '$' + text + '$';
  const m = /^([a-z])⁻¹$/.exec(text);
  if (m) return '$' + m[1] + '^{-1}$';
  if (text === '→') return '$\rightarrow$';
  if (text === '⇒') return '$\Rightarrow$';
  if (text === '⇛') return '$\Rrightarrow$';
  return '$' + text + '$';
}
function domainLabelItems(o, r, model) {
  return domainSideLabelData(o, r).map((label, i) => ({
    id: o.id + '-side-label-' + i,
    comment: `${o.id} side label ${label.text}`,
    kind: 'label',
    point: chartPoint(label.point),
    text: domainLetterText(label.text),
    styleName: 'label',
    override: o.override ? { ...o.override } : undefined,
    anchor: 'west',
    annotation: true,
    paint: objectPaint(o),
  }));
}
function drawDomain(o, group, r) {
  for (const poly of r.polygons)
    for (let i = 0; i < poly.length; i++)
      drawPath(
        o,
        group,
        H.geodesicSegmentSamples(
          H.geodesicFromPoints(poly[i], poly[(i + 1) % poly.length]),
          poly[i],
          poly[(i + 1) % poly.length],
          12
        ),
        false,
        true
      );
  const labels = domainSideLabelData(o, r);
  for (const label of labels)
    addText(o, group, label.point, domainLetterText(label.text), false, true);
  if ((o.sideLabels || 'numbers') !== 'letters') return;
  const nodes = [...($('labelLayer')?.children || [])]
    .filter((node) => node.dataset.id === o.id)
    .slice(-labels.length);
  for (let i = 0; i < labels.length; i++) {
    const letter = labels[i].text.includes('⁻¹')
        ? labels[i].text[0].toUpperCase()
        : labels[i].text[0],
      node = nodes[i];
    if (!node) continue;
    node.dataset.groupLetter = letter;
    node.title = `Add ${letter} to the axis word`;
    node.style.cursor = 'pointer';
    node.style.pointerEvents = 'auto';
    node.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      showTab('group');
      const input = $('groupWordInput');
      if (input) {
        input.value = (input.value.trim() + ' ' + letter).trim();
        input.focus();
      }
    });
  }
}

function customGlueDomain(polygonId) {
  return (
    state.objects.find(
      (x) =>
        x.type === 'fundamental' &&
        x.kind === 'surface' &&
        x.preset === 'custom' &&
        x.parents[0] === polygonId
    ) || null
  );
}
function customGluePolygon() {
  const current = steps.find((s) => s.kind === 'side');
  if (current) return objectById(current.polygon);
  const selectedObject = editTargets().find(
    (o) => o.type === 'polygon' || (o.type === 'fundamental' && o.preset === 'custom')
  );
  return selectedObject?.type === 'polygon'
    ? selectedObject
    : objectById(selectedObject?.parents[0]);
}
function updateCustomGlueStatus() {
  const status = $('domainStatus'),
    undo = $('domainUndoPair');
  if (!status || !undo) return;
  const polygon = customGluePolygon(),
    domain = polygon && customGlueDomain(polygon.id),
    pairs = domain?.sidePairs || [],
    n = polygon ? resolve(polygon.id).points.length : 0,
    free = Math.max(0, n - 2 * pairs.length),
    pending = steps.find((s) => s.kind === 'side'),
    validation = domain && resolve(domain.id).validation;
  status.textContent = pending
    ? `Side a = ${pending.side + 1}; choose its partner side b. ${pairs.length} pairs; ${free} unpaired sides.${validation ? ' ' + validation.text : ''}`
    : polygon
      ? `Choose side a, then side b. ${pairs.length} pairs; ${free} unpaired sides.${validation ? ' ' + validation.text : ''}`
      : 'Choose a polygon, then side a and its partner side b. Click an arrow to change the identification.';
  undo.disabled = !pairs.length && !pending;
}
function flipGluePair(polygonId, index) {
  const domain = customGlueDomain(polygonId),
    pair = domain?.sidePairs[index];
  if (!pair) return;
  const before = snapshot();
  pair.reflected = !pair.reflected;
  commit(before);
  message(
    `Pair ${index + 1}: ${pair.reflected ? 'reverse endpoints (holomorphic)' : 'direct endpoints (anti-holomorphic)'}.`
  );
}
function undoLastGluePair() {
  const polygon = customGluePolygon(),
    domain = polygon && customGlueDomain(polygon.id);
  if (!polygon) return message('Choose a custom-glued polygon first.', true);
  if (!domain?.sidePairs.length) {
    steps = [];
    updateCustomGlueStatus();
    schedule();
    return;
  }
  const before = snapshot();
  domain.sidePairs.pop();
  commit(before);
  message('Removed the last side pair.');
}
function drawCustomGlueGuide(host) {
  if (tool !== 'fundamental' || domainPresetValue() !== 'custom') return;
  updateCustomGlueStatus();
  const polygon = customGluePolygon();
  if (!polygon) return;
  const r = resolve(polygon.id),
    points = r.points,
    domain = customGlueDomain(polygon.id),
    pairs = domain?.sidePairs || [],
    colours = [
      '#1f77b4',
      '#d62728',
      '#2a9d60',
      '#9467bd',
      '#c07800',
      '#008b9a',
      '#d1549b',
      '#697d32',
    ],
    group = el('g', { 'data-custom-glue-guide': polygon.id }, host);
  for (let i = 0; i < points.length; i++) {
    const index = pairs.findIndex((p) => p.source === i || p.target === i),
      pair = pairs[index],
      colour = index < 0 ? 'var(--muted)' : colours[index % colours.length],
      a = points[i],
      b = points[(i + 1) % points.length],
      samples = H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24),
      d = pathD(samples, false, state.view.model === 'klein');
    el(
      'path',
      {
        d,
        fill: 'none',
        stroke: colour,
        'stroke-width': 3,
        'stroke-dasharray': index < 0 ? '5 4' : '',
        'data-glue-side': i,
        'data-glue-unpaired': index < 0 ? 'true' : 'false',
      },
      group
    );
    if (!pair) continue;
    const mid = toScreen(samples[12]),
      prev = toScreen(samples[11]),
      next = toScreen(samples[13]),
      angle = Math.atan2(next.y - prev.y, next.x - prev.x) + (pair.reflected ? Math.PI : 0),
      tip = H.C(mid.x + 12 * Math.cos(angle), mid.y + 12 * Math.sin(angle)),
      left = H.C(mid.x + 8 * Math.cos(angle + 2.35), mid.y + 8 * Math.sin(angle + 2.35)),
      right = H.C(mid.x + 8 * Math.cos(angle - 2.35), mid.y + 8 * Math.sin(angle - 2.35)),
      arrow = el(
        'path',
        {
          d: `M${tip.x} ${tip.y}L${left.x} ${left.y}L${right.x} ${right.y}Z`,
          fill: colour,
          stroke: 'var(--canvas)',
          'stroke-width': 2,
          'data-glue-arrow': index,
          'aria-label': `Pair ${index + 1}: ${pair.reflected ? 'reverse endpoints (holomorphic)' : 'direct endpoints (anti-holomorphic)'}; click to flip`,
        },
        group
      );
    arrow.style.pointerEvents = 'all';
    arrow.style.cursor = 'pointer';
    arrow.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      flipGluePair(polygon.id, index);
    });
  }
}
