// ---- Generalized triangles: one canonical GTRI solution becomes ordinary HyperFig objects. ----
const GTRI_VARIANTS = ['III', 'IIU', '×IIU', 'IUU', '×IUU', 'UUU', '×UUU'];
const GTRI_VERTEX_NAMES = ['α', 'β', 'γ'],
  GTRI_SIDE_NAMES = ['a', 'b', 'c'],
  GTRI_TEX_NAMES = ['\\alpha', '\\beta', '\\gamma'];
function gtriInternal(name) {
  return name;
}
function gtriDef(name) {
  return {
    name,
    types: [...name],
    ideal: [...name].filter((t) => 'A'.includes(t)).length,
    dof: 3 - [...name].filter((t) => 'A'.includes(t)).length,
    crossable: name.includes('U'),
  };
}
const gtriIdentity = () => ({ a: H.C(1, 0), b: H.C() });
function gtriCompose(s, t) {
  return {
    a: H.add(H.mul(s.a, t.a), H.mul(s.b, H.conj(t.b))),
    b: H.add(H.mul(s.a, t.b), H.mul(s.b, H.conj(t.a))),
  };
}
function gtriApply(t, z) {
  return H.div(H.add(H.mul(t.a, z), t.b), H.add(H.mul(H.conj(t.b), z), H.conj(t.a)));
}
function gtriMobius(z) {
  return { a: H.C(1, 0), b: z };
}
function gtriTranslate(a, b) {
  return gtriCompose(gtriMobius(b), gtriMobius(H.neg(a)));
}
function gtriRotate(theta) {
  return { a: H.rot(H.C(1, 0), theta / 2), b: H.C() };
}
function gtriAbout(z, t) {
  return gtriCompose(gtriTranslate(H.C(), z), gtriCompose(t, gtriTranslate(z, H.C())));
}
function gtriDefault(variant) {
  const crossed = variant.startsWith('×'),
    base = variant.replace('×', '');
  if (crossed)
    return {
      IIU: [0.6, null, 2.8, 1.18, null, null],
      IUU: [null, 0.4, 2.8, 1.52, null, null],
      UUU: [null, null, null, 0.46, -1.56, 2.38],
    }[base].map((x) => (x == null ? null : H.Num(x)));
  const v = { III: [0.7, 0.8, 0.9], IIU: [1, 0.9, 0.5], IUU: [1, 0.9, 0.7], UUU: [0.9, 0.9, 0.9] }[
    base
  ];
  return v
    .concat([null, null, null])
    .slice(0, 6)
    .map((x) => (x == null ? null : H.Num(x)));
}
function gtriText(e) {
  if (e == null) return '';
  if (H.isNumericExpr(e)) return String(Number(e.v));
  return H.pretty(e);
}
function gtriInternalFromData(base, given) {
  const types = [...base];
  for (let i = 0; i < 3; i++) {
    if (types[i] === 'A') continue;
    const term = given[i];
    if (!term) continue;
    try {
      const value = val(term);
      if (Number.isFinite(value) && Math.abs(value) <= 1e-12) types[i] = 'A';
    } catch (e) {}
  }
  return types.join('');
}
function gtriModeBase(variant) {
  return [...String(variant).replace('×', '')].map((t) => (t === 'I' ? 'I' : 'U')).join('');
}
function gtriRead(variant, prefix) {
  const controls = document.querySelectorAll('[data-gt-mode-vertex]'),
    base = controls.length
      ? [0, 1, 2]
          .map(
            (k) =>
              document.querySelector(`[data-gt-mode-vertex="${k}"].active`)?.dataset.gtMode || 'U'
          )
          .join('')
      : gtriModeBase(variant),
    ideal = new Set(),
    given = Array(6).fill(null);
  for (let i = 0; i < 6; i++) {
    const el = $(prefix + i),
      text = el ? el.value.trim() : '';
    if (!text) continue;
    given[i] = i < 3 && base[i] === 'I' ? parseAngleExpr(text) : H.parseExpr(text);
  }
  const internal = gtriInternalFromData(base, given),
    crossed = base.includes('U') && !!$('gtCrossed')?.checked;
  for (const [k, t] of internal.split('').entries()) if (t === 'A' && base[k] !== 'A') ideal.add(k);
  return {
    variant: (crossed ? '×' : '') + internal,
    crossed,
    base,
    ideal: [...ideal],
    internal,
    given,
  };
}
function gtriVertexModeChanged() {
  const base = [0, 1, 2]
    .map(
      (k) => document.querySelector(`[data-gt-mode-vertex="${k}"].active`)?.dataset.gtMode || 'U'
    )
    .join('');
  $('gtCrossedRow').hidden = !base.includes('U');
  if (!base.includes('U')) $('gtCrossed').checked = false;
  for (let k = 0; k < 3; k++) {
    const field = $('gtQ' + k);
    field.title = '0 = asymptotic (ideal)' + (base[k] === 'I' ? ', π/2 = right angle' : '');
    field.placeholder = base[k] === 'I' ? 'pi/3 or 0' : '0';
  }
  const data = gtriRead(gtriToolState().variant, 'gtQ'),
    tool = gtriToolState();
  tool.pendingPlacement = false;
  gtriPlacementCursor = null;
  tool.internal = data.internal;
  tool.crossed = data.crossed;
  tool.ideal = data.ideal;
  renderGtriDiagram({ ...tool, internal: data.internal, crossed: data.crossed });
  gtriNormalPrompt();
  schedule();
}
function gtriNumbers(given) {
  return given.map((e) => (e == null ? null : val(e)));
}
function gtriSolveData(data) {
  const given = data.given.map((e, i) => (data.ideal.includes(i) ? H.Num(0) : e)),
    result = GTRI.solve(gtriDef(data.internal), data.crossed, gtriNumbers(given));
  return {
    ...result,
    solutions: (result.solutions || []).map((s) => ({ ...s, pattern: gtriDef(data.internal) })),
  };
}
const GTRI_NORMAL_PROMPT = 'Give 3 data (0 = ideal, π/2 = right angle)';
function gtriSetStatus(text, kind = '') {
  const host = $('gtStatus');
  host.textContent = text;
  host.title = text;
  host.className = 'small' + (kind ? ' ' + kind : '');
  host.dataset.status = kind || 'prompt';
  // The general GTRI panel has its own status row. Do not overwrite the
  // current tool's prompt after its controls are no longer active.
  if (tool === 'generalizedTriangle') toolInstruction(text, kind === 'error');
}
function gtriNormalPrompt() {
  gtriSetStatus(GTRI_NORMAL_PROMPT);
  if ($('gtAlternative')) $('gtAlternative').replaceChildren();
}
function gtriResultMessage(result) {
  if (result.ok)
    return result.solutions.length === 1
      ? '1 solution: click on the canvas to place it'
      : `${result.solutions.length} solutions: pick one, then click to place it`;
  const text = result.error || 'No solution.';
  if (/Enter exactly \d+ finite/.test(text)) return GTRI_NORMAL_PROMPT;
  if (/Angles must be finite/.test(text)) return 'Angles: give finite values 0 < θ < π';
  if (/Lengths must be finite/.test(text)) return 'Sides: give finite nonzero lengths';
  if (/angle sum must be less/.test(text)) return 'No solution: angles sum to π or more';
  return text;
}
function gtriPutMessage(host, result, onAlternative) {
  gtriSetStatus(gtriResultMessage(result), result.ok ? 'success' : 'error');
  const actions = $('gtAlternative');
  actions.replaceChildren();
  if (result.alternative) {
    const alt = result.alternative,
      b = document.createElement('button');
    b.id = host.id + 'Alt';
    b.textContent = `Switch to ${alt.crossed ? '×' : ''}${host.dataset.base || 'IUU'}`;
    b.onclick = onAlternative;
    actions.appendChild(b);
  }
}
let gtriPlacementCursor = null;
function cancelGtriPlacement(reset = true) {
  const tool = gtriToolState();
  tool.pendingPlacement = false;
  gtriPlacementCursor = null;
  $('selectionLayer')
    ?.querySelectorAll('[data-gtri-ghost]')
    .forEach((e) => e.remove());
  if (reset) gtriNormalPrompt();
  schedule();
}
function drawGtriPlacementGhost(host) {
  const toolState = gtriToolState();
  if (
    tool !== 'generalizedTriangle' ||
    !toolState.pendingPlacement ||
    !toolState.result?.ok ||
    !gtriPlacementCursor
  )
    return;
  const solution =
    toolState.result.solutions[
      Math.min(toolState.solutionIndex || 0, toolState.result.solutions.length - 1)
    ];
  if (!solution) return;
  try {
    const f = GTRI.figure(solution),
      motion = gtriTranslate(H.C(), gtriPlacementCursor),
      T = (z) => gtriApply(motion, z),
      group = el('g', { 'data-gtri-ghost': '1', opacity: '.5', 'pointer-events': 'none' }, host),
      path = (points, colour, width = 1.2, close = false) => {
        const d = pathD(points.map(T), close, state.view.model === 'klein');
        if (d)
          el(
            'path',
            {
              d,
              fill: 'none',
              stroke: colour,
              'stroke-width': width,
              'stroke-dasharray': '6 4',
              'data-gtri-ghost-part': 'curve',
            },
            group
          );
      };
    for (const g of f.geodesics)
      path(H.sampleGeodesic(H.geodesicFromPoints(g.a, g.b)), styleColor('construction'), 1);
    for (const g of f.orthogeodesics)
      if (g) path(H.sampleGeodesic(H.geodesicFromPoints(g.a, g.b)), styleColor('measurement'), 1);
    for (const side of f.sides)
      if (side.a && side.b) {
        const g = f.geodesics[side.line];
        path(
          H.geodesicSegmentSamples(H.geodesicFromPoints(g.a, g.b), side.a, side.b, 24),
          styleColor('main'),
          1.4
        );
      }
    const outline = [];
    for (const i of [0, 2, 1])
      for (const z of [f.sides[i].a, f.sides[i].b])
        if (z && (!outline.length || H.abs(H.sub(outline.at(-1), z)) > 1e-8)) outline.push(z);
    if (outline.length > 2 && H.abs(H.sub(outline[0], outline.at(-1))) < 1e-8) outline.pop();
    if (outline.length >= 3) {
      const d = pathD(
        polygonGeodesicOutline(outline, 'disk').map(T),
        true,
        state.view.model === 'klein'
      );
      if (d)
        el(
          'path',
          {
            d,
            fill: styleColor('main'),
            'fill-opacity': 0.12,
            stroke: 'none',
            'data-gtri-ghost-part': 'fill',
          },
          group
        );
    }
    for (const point of f.points)
      if (point) {
        const p = toScreen(T(point));
        if (Number.isFinite(p.x) && Number.isFinite(p.y))
          el(
            'circle',
            {
              cx: p.x,
              cy: p.y,
              r: 3,
              fill: H.abs(point) >= 1 - 1e-7 ? 'var(--canvas)' : styleColor('main'),
              stroke: styleColor('main'),
              'stroke-width': 1,
              'data-gtri-ghost-part': 'point',
            },
            group
          );
      }
  } catch (e) {}
}
function gtriInitialPart(o, spec) {
  return {
    type: spec.type,
    parents: [],
    ...spec,
    groupId: o.id,
    partKey: spec.key,
    label: spec.label ?? '',
  };
}
function gtriReconcile(controller) {
  const data = gtriSolveData(controller);
  if (!data.ok) return data;
  const solutions = data.solutions;
  controller.solutions = solutions;
  controller.solutionIndex = Math.max(
    0,
    Math.min(controller.solutionIndex || 0, solutions.length - 1)
  );
  controller.solution = solutions[controller.solutionIndex];
  const f = GTRI.figure(controller.solution),
    defs = controller.internal.split(''),
    existing = state.objects.filter((x) => x.groupId === controller.id),
    seen = new Set(),
    registry = [];
  const ensure = (spec) => {
    seen.add(spec.key);
    let obj = existing.find((x) => x.partKey === spec.key);
    if (obj) {
      for (const [k, v] of Object.entries(spec))
        if (!['type', 'key', 'style', 'override'].includes(k)) obj[k] = v;
    } else obj = newObject(spec.type, gtriInitialPart(controller, spec));
    if (spec.style) obj.style = spec.style;
    if (spec.override) obj.override = spec.override;
    return obj;
  };
  const point = (key, z, ideal = false) => {
    const obj = ensure({
      key,
      type: 'point',
      x: numberExpr(z.x),
      y: numberExpr(z.y),
      ideal,
      label: '',
      visible: false,
      style: 'main',
    });
    registry.push({ id: obj.id, z });
    return obj.id;
  };
  const lookup = (z) => {
    let best = null,
      bd = 2e-7;
    for (const p of registry) {
      const d = H.abs(H.sub(p.z, z));
      if (d < bd) {
        bd = d;
        best = p.id;
      }
    }
    return best || point('extra' + registry.length, z);
  };
  const geo = (key, g) => {
    const a = point(key + 'a', g.a, true),
      b = point(key + 'b', g.b, true);
    return ensure({ key, type: 'geodesic', parents: [a, b], label: '', style: 'construction' }).id;
  };
  const segment = (key, geoId, a, b) =>
    ensure({ key, type: 'arc', parents: [geoId, a, b], label: '', style: 'main' }).id;
  const measure = (key, parents, mode, value, name) =>
    ensure({
      key,
      type: 'measure',
      parents,
      mode,
      show: true,
      annotateName: true,
      gtriValue: value,
      gtriName: name,
      style: 'measurement',
    });
  const sideMeasures = [],
    geos = {};
  for (let k = 0; k < 3; k++) geos['g' + k] = geo('g' + k, f.geodesics[k]);
  for (let k = 0; k < 3; k++) if (f.points[k]) point('v' + k, f.points[k], defs[k] === 'A', '');
  for (let k = 0; k < 3; k++)
    if (defs[k] === 'U') {
      geos['perp' + k] = geo('perp' + k, f.orthogeodesics[k]);
      for (const foot of f.feet[k]) point('foot' + k + foot.line, foot.point, false, '');
      // The foot points are already in the registry under foot+k+line.
    }
  for (let i = 0; i < 3; i++) {
    const side = f.sides[i];
    if (side.a && side.b) {
      const id = segment('side' + i, geos['g' + i], lookup(side.a), lookup(side.b));
      sideMeasures.push(id);
      const infinite = [side.a, side.b].some((z) => Math.abs(H.abs(z) - 1) < 1e-6);
      measure(
        'measure-side' + i,
        [id],
        'length',
        infinite ? Infinity : undefined,
        GTRI_SIDE_NAMES[i]
      );
    }
    if (defs[i] === 'U') {
      const a = f.feet[i][0].point,
        b = f.feet[i][1].point,
        id = segment('perp-side' + i, geos['perp' + i], lookup(a), lookup(b));
      sideMeasures.push(id);
      measure('measure-perp' + i, [id], 'length', undefined, GTRI_VERTEX_NAMES[i]);
      for (const foot of f.feet[i]) {
        const otherFoot = f.feet[i].find((x) => x.line !== foot.line),
          side = f.sides[foot.line],
          next = [side.a, side.b].find(
            (q) => q && Math.hypot(q.x - foot.point.x, q.y - foot.point.y) > 1e-7
          );
        if (controller.rightAngleMarks !== false && otherFoot && next)
          ensure({
            key: 'right-angle-' + i + '-' + foot.line,
            type: 'rightAngleMarker',
            parents: [geos['perp' + i], geos['g' + foot.line]],
            mode: 'angle',
            geoFoot: foot.point,
            geoLegTargets: [otherFoot.point, next],
            show: true,
            annotateName: false,
            style: 'measurement',
          });
      }
    }
  }
  const outline = [];
  for (const idx of [0, 2, 1])
    for (const z of [f.sides[idx].a, f.sides[idx].b])
      if (z && (!outline.length || H.abs(H.sub(outline[outline.length - 1], z)) > 1e-8))
        outline.push(z);
  if (outline.length > 1 && H.abs(H.sub(outline[0], outline[outline.length - 1])) < 1e-8)
    outline.pop();
  if (outline.length >= 3)
    ensure({
      key: 'area',
      type: 'polygon',
      parents: outline.map(lookup),
      label: '',
      style: 'main',
      override: { fill: 'light', fillOpacity: 0.12 },
      gtriCrossed: !!controller.crossed,
    });
  for (let k = 0; k < 3; k++)
    if (defs[k] === 'I' && f.points[k]) {
      const candidates = f.sides.flatMap((s) => (s.line === k ? [s.a, s.b] : [])).filter(Boolean),
        near = candidates
          .map((z) => ({ id: lookup(z), z }))
          .filter((p) => H.abs(H.sub(p.z, f.points[k])) > 1e-7);
      if (near.length < 2) {
        for (const line of [
          [1, 2],
          [0, 2],
          [0, 1],
        ][k])
          near.push({ id: lookup(f.geodesics[line].a), z: f.geodesics[line].a });
      }
      if (near.length >= 2) {
        const pair = [
          [1, 2],
          [0, 2],
          [0, 1],
        ][k];
        measure(
          'angle' + k,
          [geos['g' + pair[0]], geos['g' + pair[1]]],
          'angle',
          controller.solution.quantities[k],
          GTRI_VERTEX_NAMES[k]
        );
      }
    }
  for (const old of existing)
    if (!seen.has(old.partKey)) state.objects = state.objects.filter((o) => o.id !== old.id);
  return { ok: true, solutions };
}
function ensureFoot(k, n) {
  return 'foot' + k + n;
}
function gtriPlace(config, z) {
  const base = (config.base || config.internal).replace('×', ''),
    given = [...(config.given || [])],
    flagged = new Set(config.ideal || []);
  for (const k of flagged) {
    given[k] = H.Num(0);
  }
  const internal = [...gtriInternalFromData(base, given)]
    .map((t, i) => (flagged.has(i) ? 'A' : t))
    .join('');
  const normalized = { ...config, base, given, internal };
  window.__gtriInspectorDraft = null;
  const before = snapshot(),
    index = Math.max(0, Number(config.solutionIndex) || 0),
    controller = newObject('gtri', {
      ...normalized,
      solutions: [],
      solutionIndex: index,
      label: 'Generalized triangle ' + internal,
      transform: gtriTranslate(H.C(), z),
    });
  const result = gtriReconcile(controller);
  if (!result.ok) {
    state.objects = state.objects.filter(
      (o) => o.id !== controller.id && o.groupId !== controller.id
    );
    return result;
  }
  selected = new Set([controller.id]);
  commit(before);
  cancelGtriPlacement();
  Object.assign(gtriToolState(), normalized, { pendingPlacement: false });
  gtriFillForm(gtriToolState());
  message(`${controller.internal} placed · drag to translate; Shift-drag to rotate.`);
  return result;
}
function gtriOpenHash() {
  if (!location.hash.startsWith('#gtri=')) return false;
  let data;
  try {
    data = JSON.parse(decodeURIComponent(location.hash.slice(6)));
  } catch (e) {
    message('Invalid generalized-triangle link: ' + e.message, true);
    return false;
  }
  const requested = data.variant || (data.crossed ? '×' : '') + (data.pattern || 'UUU'),
    crossed = String(requested).startsWith('×'),
    requestedInternal = String(requested).replace('×', ''),
    ideal = Array.isArray(data.ideal) ? data.ideal : [],
    canonicalBase = {
      III: 'III',
      IIA: 'III',
      IAA: 'III',
      AAA: 'III',
      IIU: 'IIU',
      IAU: 'IIU',
      AAU: 'IIU',
      IUU: 'IUU',
      AUU: 'IUU',
      UUU: 'UUU',
    }[requestedInternal],
    base = /^[IU]{3}$/.test(requestedInternal)
      ? requestedInternal
      : canonicalBase ||
        (/^[IU]{3}$/.test(data.pattern || '')
          ? data.pattern
          : requestedInternal.replace(/A/g, 'I'));
  if (!/^[IUA]{3}$/.test(requestedInternal) || (crossed && !base.includes('U'))) {
    message('Unknown generalized-triangle pattern.');
    return false;
  }
  const variant = (crossed ? '×' : '') + base,
    internal = requestedInternal.includes('A')
      ? requestedInternal
      : [...base].map((t, i) => (ideal.includes(i) ? 'A' : t)).join('');
  const config = {
    variant,
    base,
    crossed,
    ideal,
    internal,
    given: Array.from({ length: 6 }, (_, i) =>
      data.given && data.given[i] != null && data.given[i] !== ''
        ? i < 3 && base[i] === 'I'
          ? parseAngleExpr(data.given[i])
          : H.parseExpr(data.given[i])
        : null
    ),
    solutionIndex: Number(data.solutionIndex || 0),
  };
  const tool = gtriToolState();
  Object.assign(tool, config);
  setTool('generalizedTriangle');
  gtriFillForm(tool);
  setToolOptionsOpen(true);
  const result = gtriPlace(config, H.C());
  if (result.ok) message(`${config.internal} opened from HyperTrig.`);
  return result.ok;
}
const GTRI_SHOWCASE = {
    III: [0.7, 0.8, 0.9],
    IIU: [1.2, 1.2, 0.6],
    IUU: [1.3, 0.7, 0.8],
    UUU: [0.9, 0.9, 0.9],
  },
  GTRI_SHOWCASE_CROSSED = {
    IIU: [0.08, 3.02, 1.73],
    IUU: [3, 0.08, 1.73],
    UUU: [0.68, 2.03, 0.68],
  };
function gtriPatternIcon(name, crossed) {
  const vertices = (crossed ? GTRI_SHOWCASE_CROSSED : GTRI_SHOWCASE)[name],
    f = GTRI.figure({ pattern: name, crossed, gramCrossed: crossed, vertices }),
    T = (z) => {
      const q = H.klein(z);
      return { x: 32 + 23 * q.x, y: 26 - 23 * q.y };
    },
    point = (q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`;
  let body = '';
  for (const g of f.geodesics) {
    const a = T(g.a),
      b = T(g.b);
    body += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="currentColor" opacity=".7"/>`;
  }
  for (let k = 0; k < 3; k++)
    if (f.orthogeodesics[k]) {
      const a = T(f.feet[k][0].point),
        b = T(f.feet[k][1].point);
      body += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--accent)" stroke-width="1.4"/>`;
    }
  const corners = [];
  for (const i of [0, 2, 1])
    for (const z of [f.sides[i].a, f.sides[i].b])
      if (z && (!corners.length || H.abs(H.sub(corners[corners.length - 1], z)) > 1e-8))
        corners.push(z);
  if (corners.length > 2)
    body += `<polygon points="${corners.map((z) => point(T(z))).join(' ')}" fill-rule="nonzero" fill="var(--accent)" fill-opacity=".18" stroke="var(--accent)" stroke-width="1.3"/>`;
  for (let k = 0; k < 3; k++)
    if (f.points[k]) {
      const q = T(f.points[k]);
      body +=
        name[k] === 'A'
          ? `<circle cx="${q.x}" cy="${q.y}" r="2" fill="var(--panel)" stroke="var(--accent)"/>`
          : `<circle cx="${q.x}" cy="${q.y}" r="1.9" fill="var(--accent)"/>`;
    }
  return `<svg viewBox="0 0 64 52" aria-hidden="true"><circle cx="32" cy="26" r="23" fill="none" stroke="currentColor" opacity=".7"/>${body}</svg>`;
}
function gtriChooseVariant(variant) {
  cancelGtriPlacement();
  const tool = gtriToolState();
  tool.variant = variant;
  tool.base = variant.replace('×', '');
  tool.crossed = variant.startsWith('×');
  tool.given = gtriDefault(variant);
  tool.ideal = [];
  gtriFillForm(tool);
}
function gtriBuildPatterns() {
  const host = $('gtFields');
  for (const b of host.querySelectorAll('[data-gt-mode]'))
    b.onclick = () => {
      const k = Number(b.dataset.gtModeVertex),
        mode = b.dataset.gtMode;
      for (const other of host.querySelectorAll(`[data-gt-mode-vertex="${k}"]`)) {
        const on = other.dataset.gtMode === mode;
        other.classList.toggle('active', on);
        other.setAttribute('aria-pressed', String(on));
      }
      gtriVertexModeChanged();
    };
  $('gtCrossed').onchange = () => gtriVertexModeChanged();
}
function gtriToolState() {
  return (
    window.__gtriTool ||
    (window.__gtriTool = {
      variant: 'UUU',
      ideal: [],
      given: gtriDefault('UUU'),
      result: null,
      solutionIndex: 0,
      pendingPlacement: false,
    })
  );
}
function renderGtriDiagram(data) {
  const host = $('gtDiagram');
  if (!host) return;
  const base = data.internal || gtriInternalFromData(data.variant.replace('×', ''), data.given),
    crossed = data.crossed ?? data.variant.startsWith('×'),
    resultFigure =
      data.pendingPlacement && data.result?.ok && data.result.solutions.length
        ? GTRI.figure(
            data.result.solutions[
              Math.min(data.solutionIndex || 0, data.result.solutions.length - 1)
            ]
          )
        : null,
    controller = [...selected]
      .map((id) => objectById(id))
      .find((o) => o?.type === 'gtri' && o.internal === base && !!o.crossed === !!crossed),
    solvedFigure = resultFigure || (controller ? GTRI.figure(controller.solution) : null);
  host.dataset.pattern = (crossed ? '×' : '') + base;
  try {
    host.innerHTML = GTRIDiagram.svg(base, !!crossed, { figure: solvedFigure });
    GTRIDiagram.bind(host, [...$('gtFields').querySelectorAll('[data-gd-feature]')]);
  } catch (e) {
    host.textContent = e.message;
  }
}
function gtriFillForm(data) {
  const variant = data.variant || data.internal || 'UUU',
    internal = data.internal || variant.replace('×', ''),
    mode = data.base && data.base.length === 3 ? data.base : gtriModeBase(variant),
    crossed = !!data.crossed;
  $('gtVariant').value = variant;
  for (const b of document.querySelectorAll('[data-gt-mode]')) {
    const k = Number(b.dataset.gtModeVertex),
      on = b.dataset.gtMode === mode[k];
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
  $('gtCrossedRow').hidden = !mode.includes('U');
  $('gtCrossed').checked = mode.includes('U') && crossed;
  for (let i = 0; i < 6; i++) {
    const field = $('gtQ' + i);
    if (!field) continue;
    field.value = gtriText(data.given[i]);
    field.dataset.gdFeature = GTRIDiagram.NAMES[i];
    field
      .closest('.gt-unit,label')
      .style.setProperty('--gd-color', i < 3 ? 'var(--accent)' : '#1769aa');
    field.title =
      '0 = asymptotic (ideal)' + (i < 3 && mode[i] === 'I' ? ', π/2 = right angle' : '');
    field.placeholder = i < 3 && mode[i] === 'I' ? 'pi/3 or 0' : '0';
    field.disabled = i >= 3 && [1, 2].some((step) => internal[(i - 3 + step) % 3] === 'A');
    field.closest('.gt-unit').style.display = '';
  }
  renderGtriDiagram({ ...data, internal, crossed });
}
function gtriSolveTool() {
  const data = gtriRead($('gtVariant').value, 'gtQ'),
    result = gtriSolveData(data),
    tool = gtriToolState();
  tool.variant = data.variant;
  Object.assign(tool, data, { result, solutionIndex: 0, pendingPlacement: result.ok });
  gtriPlacementCursor = result.ok ? H.C() : null;
  gtriPutMessage($('gtStatus'), result, () => {
    tool.variant = tool.variant.startsWith('×') ? tool.variant.slice(1) : '×' + tool.variant;
    tool.crossed = tool.variant.startsWith('×');
    tool.given = result.alternative.vertices.map((x, i) => (i < 3 ? H.Num(x) : tool.given[i]));
    gtriFillForm(tool);
    gtriSolveTool();
  });
  const select = $('gtSolution');
  select.replaceChildren();
  result.solutions.forEach((s, i) => {
    const op = document.createElement('option');
    op.value = i;
    op.textContent = i + 1;
    select.appendChild(op);
  });
  $('gtSolutionRow').hidden = result.solutions.length < 2;
  schedule();
  return result.ok;
}
function gtriInitDiagramPanel() {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem('hyperfig.gtriDiagramCollapsed') === '1';
  } catch (e) {}
  const panel = document.createElement('section'),
    heading = document.createElement('div'),
    title = document.createElement('span'),
    collapse = document.createElement('button');
  panel.id = 'gtDiagramPanel';
  heading.className = 'gtri-panel-heading';
  title.textContent = 'Diagram';
  collapse.type = 'button';
  collapse.id = 'gtDiagramCollapse';
  collapse.setAttribute('aria-label', collapsed ? 'Show diagram' : 'Collapse diagram');
  collapse.textContent = collapsed ? '+' : '−';
  heading.append(title, collapse);
  panel.appendChild(heading);
  $('canvasWrap').appendChild(panel);
  panel.appendChild($('gtDiagram'));
  collapse.onclick = () => {
    collapsed = !collapsed;
    try {
      localStorage.setItem('hyperfig.gtriDiagramCollapsed', collapsed ? '1' : '0');
    } catch (e) {}
    collapse.textContent = collapsed ? '+' : '−';
    collapse.setAttribute('aria-label', collapsed ? 'Show diagram' : 'Collapse diagram');
    collapse.setAttribute('aria-expanded', String(!collapsed));
    $('gtDiagram').hidden = collapsed;
  };
  collapse.setAttribute('aria-expanded', String(!collapsed));
  $('gtDiagram').hidden = collapsed;
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  panel.addEventListener('pointerup', (e) => e.stopPropagation());
  syncGtriDiagramPanel();
}
function syncGtriDiagramPanel() {
  const panel = $('gtDiagramPanel');
  if (panel) panel.hidden = tool !== 'generalizedTriangle';
}
gtriInitDiagramPanel();
function gtriInitTool() {
  const host = $('gtFields');
  for (let i = 0; i < 6; i++) {
    const lab = document.createElement(labelOrUnit(i)),
      input = document.createElement('input');
    function labelOrUnit(i) {
      return i < 3 ? 'div' : 'label';
    }
    lab.className = 'gt-unit';
    lab.style.whiteSpace = 'nowrap';
    const main = document.createElement('span');
    main.className = 'gt-unit-main';
    lab.appendChild(main);
    main.append(
      document.createTextNode(i < 3 ? GTRI_VERTEX_NAMES[i] + ' ' : GTRI_SIDE_NAMES[i - 3] + ' ')
    );
    input.id = 'gtQ' + i;
    input.style.width = '';
    main.appendChild(input);
    if (i < 3) {
      const modes = document.createElement('span');
      modes.className = 'gt-mode-toggle';
      modes.setAttribute('role', 'group');
      modes.setAttribute('aria-label', GTRI_VERTEX_NAMES[i] + ' quantity mode');
      for (const [type, text] of [
        ['I', 'Angle'],
        ['U', 'Distance'],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.gtModeVertex = String(i);
        b.dataset.gtMode = type;
        b.dataset.gtModeText = text;
        b.textContent = text;
        b.title =
          type === 'I'
            ? 'Sides meet at a vertex; use the angle (0 or π/2 also accepted)'
            : 'Sides are ultraparallel; use their common-perpendicular length (0 also accepted)';
        b.setAttribute('aria-pressed', 'false');
        modes.appendChild(b);
      }
      lab.appendChild(modes);
    }
    if (i < 3) input.oninput = () => gtriVertexModeChanged();
    host.appendChild(lab);
  }
  gtriBuildPatterns();
  $('gtSolveRow').appendChild($('gtCrossedRow'));
  gtriFillForm(gtriToolState());
  gtriNormalPrompt();
  $('gtVariant').onchange = (e) => gtriChooseVariant(e.target.value);
  $('gtSolve').onclick = gtriSolveTool;
  $('gtPlaceCentre').onclick = () => {
    const tool = gtriToolState();
    if (tool.pendingPlacement && tool.result?.ok)
      gtriPlace(
        { ...gtriRead($('gtVariant').value, 'gtQ'), solutionIndex: tool.solutionIndex },
        H.C()
      );
  };
  $('gtSolution').onchange = (e) => {
    gtriToolState().solutionIndex = Number(e.target.value);
    schedule();
  };
}
function gtriInspector(root, controller) {
  const section = document.createElement('section');
  section.id = 'gtriInspector';
  section.dataset.controllerId = controller.id;
  section.dataset.internal = controller.internal;
  section.dataset.solutionIndex = String(controller.solutionIndex || 0);
  section.dataset.revision = String(controller.gtriRevision || 0);
  const title = document.createElement('h3');
  title.textContent = 'Generalized triangle';
  section.appendChild(title);
  const oldDraft =
      window.__gtriInspectorDraft?.id === controller.id ? window.__gtriInspectorDraft : null,
    given = oldDraft?.values || controller.given,
    modeBase = oldDraft?.modes || controller.base || controller.internal;
  const modeButtons = [],
    fields = [];
  for (let i = 0; i < 6; i++) {
    const lab = document.createElement('label');
    lab.textContent = (i < 3 ? GTRI_VERTEX_NAMES[i] : GTRI_SIDE_NAMES[i - 3]) + ' ';
    const f = document.createElement('input');
    f.id = 'gtEdit' + i;
    f.value = gtriText(given[i]);
    f.placeholder = i < 3 ? GTRI_VERTEX_NAMES[i] : GTRI_SIDE_NAMES[i - 3];
    fields.push(f);
    f.oninput = () => saveDraft();
    lab.appendChild(f);
    if (i < 3) {
      const modes = document.createElement('span');
      modes.className = 'gt-mode-toggle';
      modes.setAttribute('role', 'group');
      modes.setAttribute('aria-label', GTRI_VERTEX_NAMES[i] + ' quantity mode');
      for (const [type, text] of [
        ['I', 'Angle'],
        ['U', 'Distance'],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.gtEditMode = type;
        b.dataset.gtEditVertex = String(i);
        b.textContent = text;
        const on = (modeBase[i] === 'I' ? 'I' : 'U') === type;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
        b.onclick = () => {
          for (const other of section.querySelectorAll(`[data-gt-edit-vertex="${i}"]`)) {
            const active = other.dataset.gtEditMode === type;
            other.classList.toggle('active', active);
            other.setAttribute('aria-pressed', String(active));
          }
          const mode = sectionMode();
          crossLabel.hidden = !mode.includes('U');
          cross.checked = mode.includes('U') && cross.checked;
          saveDraft();
        };
        modes.appendChild(b);
        modeButtons.push(b);
      }
      lab.appendChild(modes);
    }
    section.appendChild(lab);
  }
  const sectionMode = () =>
    fields
      .slice(0, 3)
      .map(
        (f, i) =>
          section.querySelector(`[data-gt-edit-vertex="${i}"].active`)?.dataset.gtEditMode || 'U'
      )
      .join('');
  const crossLabel = document.createElement('label'),
    cross = document.createElement('input');
  cross.type = 'checkbox';
  cross.id = 'gtEditCrossed';
  cross.checked = oldDraft
    ? oldDraft.crossed
    : controller.internal.includes('U') && !!controller.crossed;
  crossLabel.hidden = !modeBase.includes('U');
  cross.onchange = () => saveDraft();
  crossLabel.append(cross, document.createTextNode(' Crossed'));
  section.appendChild(crossLabel);
  function saveDraft() {
    window.__gtriInspectorDraft = {
      id: controller.id,
      values: fields.map((f) => f.value),
      modes: sectionMode(),
      crossed: cross.checked,
    };
  }
  const rightMarksLabel = document.createElement('label'),
    rightMarks = document.createElement('input');
  rightMarks.type = 'checkbox';
  rightMarks.id = 'gtriRightAngleMarks';
  rightMarks.checked = controller.rightAngleMarks !== false;
  rightMarks.onchange = () => {
    if ((controller.rightAngleMarks !== false) === rightMarks.checked) return;
    const before = snapshot();
    controller.rightAngleMarks = rightMarks.checked;
    controller.gtriRevision = (controller.gtriRevision || 0) + 1;
    gtriReconcile(controller);
    commit(before);
  };
  rightMarksLabel.append(rightMarks, document.createTextNode(' Right-angle marks'));
  section.appendChild(rightMarksLabel);
  const apply = document.createElement('button');
  apply.id = 'gtApply';
  apply.textContent = 'Solve / update';
  section.appendChild(apply);
  const chooser = document.createElement('select');
  chooser.id = 'gtEditSolution';
  controller.solutions.forEach((sol, i) => {
    const op = document.createElement('option');
    op.value = i;
    op.textContent = `Solution ${i + 1}`;
    chooser.appendChild(op);
  });
  chooser.value = controller.solutionIndex;
  chooser.hidden = controller.solutions.length < 2;
  section.appendChild(chooser);
  const hint = document.createElement('p');
  hint.className = 'small';
  hint.textContent =
    'Drag to translate. Shift-drag to rotate. Individual vertices are fixed by the data.';
  section.appendChild(hint);
  apply.onclick = () => {
    try {
      const base = sectionMode(),
        given = fields.map((f, i) =>
          f.value.trim()
            ? i < 3 && base[i] === 'I'
              ? parseAngleExpr(f.value)
              : H.parseExpr(f.value)
            : null
        ),
        internal = gtriInternalFromData(base, given),
        ideal = [0, 1, 2].filter((k) => internal[k] === 'A' && base[k] !== 'A');
      if (internal === 'III') {
        const defaults = gtriDefault('III');
        for (let k = 0; k < 3; k++) given[k] ??= defaults[k];
      }
      const next = {
        ...controller,
        variant: (cross.checked ? '×' : '') + internal,
        crossed: internal.includes('U') && cross.checked,
        base,
        ideal,
        internal,
        given,
        solutionIndex: 0,
      };
      const r = gtriSolveData(next);
      if (!r.ok) {
        message(r.error, true);
        return;
      }
      window.__gtriInspectorDraft = null;
      const before = snapshot();
      controller.gtriRevision = (controller.gtriRevision || 0) + 1;
      Object.assign(controller, next, { solutions: r.solutions });
      gtriReconcile(controller);
      commit(before);
      showTab('selection');
      message('Generalized triangle updated.');
    } catch (e) {
      message(e.message, true);
    }
  };
  chooser.onchange = () => {
    const before = snapshot();
    controller.solutionIndex = Number(chooser.value);
    controller.gtriRevision = (controller.gtriRevision || 0) + 1;
    gtriReconcile(controller);
    commit(before);
    message('Solution ' + (controller.solutionIndex + 1) + ' selected.');
  };
  const idTitle = document.createElement('h3');
  idTitle.textContent = 'Identities used';
  section.appendChild(idTitle);
  for (const identity of GTRI.identities(gtriDef(controller.internal), controller.crossed, {
    solution: controller.solution,
    right: [],
  })) {
    const row = document.createElement('div');
    row.className = 'small';
    row.textContent = identity.text + ' ';
    const copy = document.createElement('button');
    copy.className = 'iconbtn';
    copy.textContent = 'Copy LaTeX';
    copy.onclick = () => {
      copyText(identity.latex);
    };
    row.appendChild(copy);
    section.appendChild(row);
  }
  root.prepend(section);
}

const ISOMETRY_TYPES = {
  reflect: 'Reflection',
  rotate: 'Rotation',
  translate: 'Translation',
  glide: 'Glide reflection',
  parabolic: 'Parabolic',
  pair: 'Two-point map',
  compose: 'Composition',
  inverse: 'Inverse',
  matrix: 'Matrix',
};
const ISOMETRY_NAME_PREFIX = {
    reflect: 'r',
    rotate: 'ρ',
    translate: 't',
    glide: 'g',
    parabolic: 'p',
    pair: 'm',
    compose: 'c',
    inverse: 'i',
    matrix: 'M',
  },
  ISOMETRY_SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
function autoIsometryName(mode, excludeId = null) {
  const prefix = ISOMETRY_NAME_PREFIX[mode] || 'g',
    used = new Set(
      state.objects.filter((o) => o.type === 'isometry' && o.id !== excludeId).map((o) => o.label)
    );
  let n = 1,
    name;
  do {
    const sub = String(n).replace(/\d/g, (d) => ISOMETRY_SUBSCRIPT[+d]);
    name = prefix + sub;
    n++;
  } while (used.has(name));
  return name;
}
function rotationAngleFromPoints(c, p, q) {
  const a = H.mobiusMinus(p, c),
    b = H.mobiusMinus(q, c);
  if (H.abs(a) < 1e-12 || H.abs(b) < 1e-12)
    throw Error('Choose points distinct from the rotation centre');
  return Math.atan2(H.cross(a, b), H.dot(a, b));
}
function signedAxisDistance(g, p, q) {
  const f = H.canonical(g),
    x = f.phi(p).x,
    y = f.phi(q).x,
    d = 2 * (H.artanh(y) - H.artanh(x));
  if (!Number.isFinite(d)) throw Error('Choose finite points on the axis');
  return d;
}
function parabolicMapData(xi, p, q) {
  if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('A parabolic isometry needs an ideal point');
  if (H.abs(p) >= 1 - 1e-10 || H.abs(q) >= 1 - 1e-10) throw Error('Choose two finite points');
  const chart = (z) => H.uhp(H.mul(H.conj(xi), z)),
    a = chart(p),
    b = chart(q),
    target = H.mul(xi, H.fromUhp(H.C(b.x, a.y))),
    t = b.x - a.x;
  if (!Number.isFinite(t)) throw Error('The parabolic parameter is not finite');
  return { t, target, projected: Math.abs(b.y - a.y) > 1e-9 };
}
function isometryTransform(o, stack) {
  const geo = (id) => {
      const r = resolve(id, stack);
      if (!r || !r.geo) throw Error('Choose a geodesic');
      return r.directedGeo || r.geo;
    },
    point = (id) => {
      const fixed = o.staticPoints?.[o.parents.indexOf(id)];
      if (fixed) return fixed;
      const r = resolve(id, stack);
      if (!r || !r.point) throw Error('Choose a point');
      return r.point;
    },
    iso = (id) => {
      const r = resolve(id, stack);
      if (!r || !r.transform) throw Error('Choose an isometry');
      return r.transform;
    };
  switch (o.mode) {
    case 'reflect':
      return ISO.reflection(geo(o.parents[0]));
    case 'rotate':
      return ISO.rotation(
        point(o.parents[0]),
        o.parents.length >= 3
          ? rotationAngleFromPoints(point(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.angle)
      );
    case 'translate':
      return ISO.translation(
        geo(o.parents[0]),
        o.parents.length >= 3 && !o.distanceEdited
          ? signedAxisDistance(geo(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.distance)
      );
    case 'glide':
      return ISO.glide(
        geo(o.parents[0]),
        o.parents.length >= 3 && !o.distanceEdited
          ? signedAxisDistance(geo(o.parents[0]), point(o.parents[1]), point(o.parents[2]))
          : val(o.distance)
      );
    case 'parabolic': {
      const xi = point(o.parents[0]);
      if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('A parabolic isometry needs an ideal point');
      return ISO.parabolic(
        xi,
        o.parents.length >= 3
          ? parabolicMapData(xi, point(o.parents[1]), point(o.parents[2])).t
          : val(o.t)
      );
    }
    case 'pair':
      return ISO.pairMap(...o.parents.map(point), !!o.reflected);
    case 'compose': {
      let t = ISO.identity();
      for (const id of o.components || []) t = ISO.compose(t, iso(id));
      return t;
    }
    case 'inverse':
      return ISO.inverse(iso(o.parents[0]));
    case 'matrix':
      if (o.matrixChart === 'disk') {
        const re = o.matrix.map((row) => row.map(val)),
          im = (
            o.matrixImag || [
              [0, 0],
              [0, 0],
            ]
          ).map((row) => row.map(val));
        return ISO.fromDiskMatrix(H.C(re[0][0], im[0][0]), H.C(re[0][1], im[0][1]), !!o.reflected);
      }
      return ISO.fromUhpMatrix(
        o.matrix.map((row) => row.map(val)),
        !!o.reflected
      );
    default:
      throw Error('Unknown isometry definition');
  }
}
function gridResolve(o) {
  const r = resolve(o.parents[0]),
    n = Math.floor(objectNumber(o.n)),
    k = Math.floor(objectNumber(o.k));
  if (o.mode === 'polar')
    return GRID.polar(r.point, val(o.space), Math.max(1, n), Math.max(2, k), val(o.start));
  if (o.mode === 'fermi') {
    const base = o.parents[1] ? H.pointToGeodesic(resolve(o.parents[1]).point, r.geo).foot : null;
    return GRID.fermi(
      r.directedGeo || r.geo,
      val(o.space),
      Math.max(0, n),
      val(o.second),
      Math.max(0, k),
      base
    );
  }
  const xi = r.point;
  if (Math.abs(H.abs(xi) - 1) > 1e-6) throw Error('Horocyclic grid needs an ideal point');
  const base = o.parents[1] ? resolve(o.parents[1]).point : H.C();
  return GRID.horocyclic(xi, val(o.space), Math.max(0, n), val(o.second), Math.max(0, k), base);
}
function gridItemSamples(item, n = 64) {
  if (state.view.model === 'band') {
    if (item.kind === 'geodesic') return adaptiveBandGeodesic(item.geo);
    if (item.kind === 'circle' && item.center && Number.isFinite(item.radius)) {
      const centre = H.band(item.center);
      return adaptiveBandSamples(
        (theta) => H.fromBand(H.bandCirclePoint(centre.x, centre.y, item.radius, theta)),
        0,
        2 * Math.PI,
        true
      );
    }
    if (item.kind === 'circle')
      return adaptiveBandCircle(item.euclidean.center, item.euclidean.radius);
    if (item.kind === 'hypercycle') return adaptiveBandCircle(item.circle.c, item.circle.r);
    return adaptiveBandCircle(item.horocycle.center, item.horocycle.radius);
  }
  if (item.kind === 'geodesic') return H.sampleGeodesic(item.geo, n);
  if (item.kind === 'circle')
    return H.sampleCircle(item.euclidean.center, item.euclidean.radius, n);
  if (item.kind === 'hypercycle') return H.sampleCircle(item.circle.c, item.circle.r, n);
  return H.sampleCircle(item.horocycle.center, item.horocycle.radius, n);
}
function finiteNonnegativeInteger(text, label) {
  const expr = H.parseExpr(text),
    value = finiteExpression(expr, label);
  if (!Number.isInteger(value) || value < 0) throw Error(label + ' must be a non-negative integer');
  return expr;
}
function gridOptions(mode) {
  const positive = (text, name) => {
      const e = H.parseExpr(text),
        v = val(e);
      if (!(v > 0 && Number.isFinite(v))) throw Error(name + ' must be positive');
      return e;
    },
    n = finiteNonnegativeInteger($('gridN').value, 'Count'),
    k = finiteNonnegativeInteger($('gridK').value, 'Second count');
  return {
    space: positive($('gridSpace').value, 'Spacing'),
    second: positive($('gridSecond').value, 'Second spacing'),
    n,
    k,
    start: parseAngleExpr($('gridStart').value || '0'),
    axisMain: $('gridAxisMain').checked,
  };
}
