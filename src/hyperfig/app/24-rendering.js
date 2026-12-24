function drawCoordinateGrid(o, parent, r) {
  for (const item of r.items) {
    const main = item.base && r.showAxis,
      draw = { ...o, style: main ? 'main' : o.style || 'construction' };
    drawPath(draw, parent, gridItemSamples(item));
  }
}
function pathD(points, close = false, klein = false) {
  return (
    points
      .map((p) => {
        if (
          !p ||
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.y) ||
          (!klein && H.abs(p) > 1 + 1e-5) ||
          (klein && H.abs(p) > 1 + 1e-5)
        )
          return null;
        const s = toScreen(p);
        return Number.isFinite(s.x) && Number.isFinite(s.y) ? s : null;
      })
      .filter(Boolean)
      .map((s, i) => (i ? 'L' : 'M') + s.x.toFixed(2) + ' ' + s.y.toFixed(2))
      .join(' ') + (close ? ' Z' : '')
  );
}
function circularSideFromScreenSamples(points) {
  const chart = [];
  for (const p of points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || H.abs(p) > 1 + 1e-5) continue;
    const q = chartPoint(sceneMotionPoint(p));
    if (
      Number.isFinite(q.x) &&
      Number.isFinite(q.y) &&
      H.abs(q) < 1e4 &&
      (state.view.model !== 'halfplane' || q.y >= -1e-9)
    )
      chart.push(q);
  }
  return H.circularArcFromPoints(chart);
}
function svgCircularSideD(side, move = true) {
  if (!side) return '';
  const a = screenFromModel(side.a),
    b = screenFromModel(side.b),
    prefix = move ? `M${a.x.toFixed(2)} ${a.y.toFixed(2)}` : '';
  if (side.kind === 'tileLine') return `${prefix} L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  const radius = side.radius * state.view.scale,
    sweep = side.delta > 0 ? 0 : 1,
    arc = (point, delta) =>
      ` A${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${Math.abs(delta) > Math.PI ? 1 : 0} ${sweep} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  if (side.closed) {
    const mid = screenFromModel(side.mid);
    return prefix + arc(mid, side.delta / 2) + arc(b, side.delta / 2);
  }
  return prefix + arc(b, side.delta);
}
function exactCircularPathD(points) {
  return svgCircularSideD(circularSideFromScreenSamples(points)) || null;
}
function exactPolygonPathD(vertices) {
  let d = '';
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length],
      samples = H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 2),
      side = circularSideFromScreenSamples(samples);
    if (!side) return null;
    d += svgCircularSideD(side, i === 0);
  }
  return d ? d + ' Z' : null;
}
// Points draw as a disk, an open circle or a square, or a cross; ideal points are never filled.
function pointMark(o, p, parent, scale = 1) {
  const paint = objectPaint(o) || {},
    r = Math.max(1, (paint.pointSize || 3) * scale),
    shape = paint.pointShape || 'disk',
    fill = paint.stroke,
    common = { class: 'point', 'data-id': o.id };
  if (shape === 'square')
    return el(
      'rect',
      {
        x: p.x - r,
        y: p.y - r,
        width: 2 * r,
        height: 2 * r,
        fill: o.ideal ? 'var(--canvas)' : fill,
        stroke: fill,
        ...common,
      },
      parent
    );
  if (shape === 'cross') {
    const g = el('g', { class: 'point', 'data-id': o.id }, parent);
    el(
      'line',
      { x1: p.x - r, y1: p.y - r, x2: p.x + r, y2: p.y + r, stroke: fill, 'stroke-width': 1.4 },
      g
    );
    el(
      'line',
      { x1: p.x - r, y1: p.y + r, x2: p.x + r, y2: p.y - r, stroke: fill, 'stroke-width': 1.4 },
      g
    );
    return g;
  }
  return el(
    'circle',
    {
      cx: p.x,
      cy: p.y,
      r,
      fill: o.ideal || shape === 'circle' ? 'var(--canvas)' : fill,
      stroke: fill,
      'stroke-width': shape === 'circle' ? 1.4 : 1,
      ...common,
    },
    parent
  );
}
// Selection is scene furniture underneath the objects, never a replacement for their own marks.
function selectionColour(role) {
  return role === 'primary'
    ? 'var(--selection)'
    : role === 'secondary'
      ? 'var(--selection-secondary)'
      : 'var(--selection-hover)';
}
function highlightRectangle(rect, role, parent, label = 'box') {
  if (!rect) return;
  el(
    'rect',
    {
      x: rect.x - 3,
      y: rect.y - 3,
      width: rect.w + 6,
      height: rect.h + 6,
      rx: 3,
      stroke: selectionColour(role),
      'stroke-width': role === 'hover' ? 1.6 : 2.2,
      'data-selection-highlight': role,
      'data-highlight-kind': label,
    },
    parent
  );
}
function drawObjectHighlight(id, role, parent) {
  const o = objectById(id),
    r = o && resolve(id);
  if (!o || !r) return;
  const host = el('g', { 'data-highlight-for': id, 'data-selection-role': role }, parent),
    source = $('sceneLayer').querySelector(`g.object[data-id="${id}"]`);
  if (r.point && o.type === 'point') {
    const p = toScreen(r.point),
      paint = objectPaint(o);
    if (Number.isFinite(p.x) && Number.isFinite(p.y))
      el(
        'circle',
        {
          cx: p.x,
          cy: p.y,
          r: Math.max(3, paint.pointSize || 3) + 4,
          stroke: selectionColour(role),
          'stroke-width': role === 'hover' ? 1.8 : 2.6,
          'data-selection-highlight': role,
          'data-highlight-kind': 'point-halo',
        },
        host
      );
  }
  if (source) {
    for (const shape of source.querySelectorAll(
      'path.object,path.poly-fill,path.annotation,line.object,circle.object,rect.object'
    )) {
      if (shape.classList.contains('hit')) continue;
      const copy = shape.cloneNode(false);
      copy.removeAttribute('class');
      copy.removeAttribute('data-id');
      copy.removeAttribute('style');
      copy.setAttribute('fill', 'none');
      copy.setAttribute('stroke', selectionColour(role));
      const base =
        Number(shape.getAttribute('stroke-width')) || Number(objectPaint(o)['stroke-width']) || 0.7;
      copy.setAttribute('stroke-width', base + (role === 'hover' ? 2.5 : 4));
      copy.setAttribute('data-selection-highlight', role);
      copy.setAttribute('data-highlight-kind', 'shape');
      host.appendChild(copy);
    }
  }
  if (!source || !source.querySelector('path.object,path.poly-fill,path.annotation'))
    for (const branch of samplesFor(r)) {
      const d = pathD(branch, r.kind === 'polygon');
      if (d)
        el(
          'path',
          {
            d,
            stroke: selectionColour(role),
            'stroke-width':
              (Number(objectPaint(o)['stroke-width']) || 0.7) + (role === 'hover' ? 2.5 : 4),
            'data-selection-highlight': role,
            'data-highlight-kind': 'shape',
          },
          host
        );
    }
  if (o.type === 'text') highlightRectangle(textBoxScreen(o), role, host, 'text-box');
  const cv = $('canvas').getBoundingClientRect();
  for (const div of $('labelLayer').children) {
    if (div.dataset.id !== id || div.style.display === 'none') continue;
    const b = div.getBoundingClientRect();
    highlightRectangle(
      { x: b.left - cv.left, y: b.top - cv.top, w: b.width, h: b.height },
      role,
      host,
      'label-box'
    );
  }
}
function objectScreenBounds(id) {
  const o = objectById(id),
    r = o && resolve(id);
  if (!o || !r) return null;
  let points = [];
  if (o.type === 'text') {
    const b = textBoxScreen(o);
    return b ? { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h } : null;
  }
  if (r.point) points.push(toScreen(r.point));
  for (const branch of screenPaths.get(id) || []) for (const z of branch) points.push(toScreen(z));
  points = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return null;
  return {
    x0: Math.min(...points.map((p) => p.x)),
    y0: Math.min(...points.map((p) => p.y)),
    x1: Math.max(...points.map((p) => p.x)),
    y1: Math.max(...points.map((p) => p.y)),
  };
}
function marqueeObjects(rect, touching = false) {
  if (!rect) return [];
  const x0 = Math.min(rect.x, rect.x2),
    x1 = Math.max(rect.x, rect.x2),
    y0 = Math.min(rect.y, rect.y2),
    y1 = Math.max(rect.y, rect.y2);
  return state.objects
    .filter((o) => o.visible && layerOK(o) && !layerLocked(o))
    .filter((o) => {
      const b = objectScreenBounds(o.id);
      return (
        b &&
        (touching
          ? b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1
          : b.x0 >= x0 && b.x1 <= x1 && b.y0 >= y0 && b.y1 <= y1)
      );
    })
    .map((o) => o.id);
}
let hoverCandidate = null,
  pickCycle = { signature: '', index: 0 },
  snapPreview = null,
  snapAttachments = [],
  snapMessageBackup = null;
function renderHelperPointHandles() {
  const host = $('overlayLayer');
  if (!host) return;
  for (const id of helperHandleIds()) {
    const o = objectById(id),
      r = o && resolve(id);
    if (!o || !r?.point || layerLocked(o) || figurePointEditActiveFor(o)) continue;
    const p = toScreen(r.point);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    el(
      'circle',
      {
        cx: p.x,
        cy: p.y,
        r: 4.5,
        fill: 'var(--canvas)',
        'fill-opacity': 0.4,
        stroke: 'var(--selection-secondary)',
        'stroke-width': 1.2,
        'pointer-events': 'none',
        'data-id': id,
        'data-helper-handle': id,
        class: 'helper-point-handle handle',
      },
      host
    );
  }
}
function renderSelectionHighlights() {
  const host = $('selectionLayer');
  if (!host) return;
  host.replaceChildren();
  const primary = [...selected].at(-1);
  for (const id of selected) {
    drawObjectHighlight(id, id === primary ? 'primary' : 'secondary', host);
    const measurement = objectById(id);
    if (measurement?.type !== 'measure') continue;
    const match = polygonVertexForMeasurement(measurement);
    if (match && !selected.has(match.polygon.parents[match.index]))
      drawObjectHighlight(match.polygon.parents[match.index], 'secondary', host);
  }
  for (const id of steps)
    if (!selected.has(id) && objectById(id)) drawObjectHighlight(id, 'primary', host);
  const hoverIds = new Set(snapAttachments);
  if (hoverCandidate) hoverIds.add(hoverCandidate);
  for (const id of hoverIds) if (!selected.has(id)) drawObjectHighlight(id, 'hover', host);
  renderIsometryPreviews(host);
  drawGtriPlacementGhost(host);
  drawShapePlacementGhost(host);
  if (snapPreview) {
    const q = toScreen(snapPreview.point);
    if (Number.isFinite(q.x) && Number.isFinite(q.y)) {
      el(
        'circle',
        {
          cx: q.x,
          cy: q.y,
          r: 4.5,
          stroke: 'var(--selection)',
          'stroke-width': 1.4,
          'data-snap-marker': '1',
          'data-selection-highlight': 'hover',
        },
        host
      );
      el(
        'path',
        {
          d: `M${q.x - 7} ${q.y}H${q.x + 7}M${q.x} ${q.y - 7}V${q.y + 7}`,
          stroke: 'var(--selection)',
          'stroke-width': 1.2,
          'data-snap-marker': '1',
          'data-selection-highlight': 'hover',
        },
        host
      );
    }
  }
  if (drag && drag.kind === 'marquee' && drag.moved) {
    const p = drag.start,
      q = drag.current || p;
    el(
      'rect',
      {
        x: Math.min(p.x, q.x),
        y: Math.min(p.y, q.y),
        width: Math.abs(q.x - p.x),
        height: Math.abs(q.y - p.y),
        'data-marquee': '1',
      },
      host
    );
  }
}
function toolCandidateAllowed(id) {
  const o = objectById(id),
    r = o && resolve(id);
  if (!o || !r) return false;
  if (tool === 'select') return true;
  const point = o.type === 'point',
    geodesic = o.type === 'geodesic',
    curve = ['geodesic', 'circle', 'hypercycle', 'horocycle'].includes(o.type),
    polygon = o.type === 'polygon';
  switch (tool) {
    case 'point':
    case 'geodesic':
    case 'segment':
    case 'bisector':
    case 'angleBisector':
    case 'circle':
    case 'polygon':
    case 'regularPolygon':
      return point;
    case 'ray':
      return steps.length && $('quantity').value.trim()
        ? ['geodesic', 'ray'].includes(o.type)
        : point;
    case 'perpendicular':
    case 'atDistance':
      return steps.length ? geodesic : point;
    case 'arc':
      return steps.length ? point : curve;
    case 'hypercycle':
      return steps.length ? point : geodesic;
    case 'horocycle':
      return steps.length ? point : point && objectById(id).ideal;
    case 'commonPerp':
      return geodesic;
    case 'reflect':
    case 'translate':
      return steps.length ? geodesic : true;
    case 'rotate':
      return steps.length ? point : true;
    case 'newIsometry':
      return isometryCreatorCandidateAllowed(id);
    case 'applyIsometry':
      return o.type !== 'isometry';
    case 'coordinateGrid': {
      const mode = $('gridMode').value;
      return mode === 'polar'
        ? point
        : mode === 'fermi'
          ? steps.length
            ? point || geodesic
            : geodesic
          : steps.length
            ? point
            : point && objectById(id).ideal;
    }
    case 'fundamental':
      return polygon;
    case 'label':
    case 'delete':
      return true;
    case 'measure': {
      const kind =
          r.kind === 'point'
            ? 'point'
            : r.kind === 'polygon'
              ? 'polygon'
              : r.geo
                ? 'geodesic'
                : r.circle || r.hypercycle || r.horocycle
                  ? 'curve'
                  : 'other',
        mode = measurePlan();
      if (mode === 'length') return kind === 'geodesic' || kind === 'curve';
      if (mode === 'area') return kind === 'polygon';
      if (mode === 'angle') {
        if (!steps.length) return kind === 'point' || kind === 'polygon';
        if (objectById(steps[0])?.type === 'polygon') return kind === 'point';
        if (steps.length === 2 && steps.every((id) => resolve(id)?.kind === 'point'))
          return kind === 'point';
        return kind === 'geodesic' || kind === 'curve';
      }
      if (mode === 'pointGeo')
        return steps.length ? kind === 'geodesic' || kind === 'curve' : kind === 'point';
      if (mode === 'geoGeo') return kind === 'geodesic' || kind === 'curve';
      return kind !== 'other';
    }
    default:
      return false;
  }
}
function toolNeedsPointInput() {
  if (tool === 'newIsometry' && isometryCreatorPointTypes()) return true;
  if (
    [
      'point',
      'geodesic',
      'segment',
      'ray',
      'bisector',
      'angleBisector',
      'circle',
      'polygon',
      'regularPolygon',
      'horocycle',
    ].includes(tool)
  )
    return true;
  if (['perpendicular', 'atDistance', 'hypercycle', 'rotate'].includes(tool))
    return ['perpendicular', 'atDistance'].includes(tool) ? true : steps.length === 1;
  if (tool === 'arc') return steps.length > 0;
  if (tool === 'coordinateGrid') {
    const mode = $('gridMode').value;
    return mode === 'polar' || steps.length > 0;
  }
  return false;
}
function describeSnap(snap) {
  if (snap.on === 'boundary') return 'hint: ideal point';
  if (snap.on && typeof snap.on === 'object')
    return (
      'intersection of ' + snap.on.ids.map((id) => isoObjectName(objectById(id))).join(' and ')
    );
  const o = objectById(snap.on);
  return o && o.type === 'point'
    ? 'point ' + (o.label || o.id)
    : o
      ? 'on ' + isoObjectName(o)
      : null;
}
function updatePickerHover(p, direction = 0, modifiers = {}) {
  if (drag || movePlaneActive) {
    hoverCandidate = null;
    snapPreview = null;
    snapAttachments = [];
    return;
  }
  const ids = pickCandidatesAtScreenPoint(p).filter(toolCandidateAllowed),
    signature = tool + ':' + steps.join(',') + ':' + ids.join('|');
  if (signature !== pickCycle.signature) pickCycle = { signature, index: 0 };
  else if (direction)
    pickCycle.index =
      (pickCycle.index + direction + Math.max(1, ids.length)) % Math.max(1, ids.length);
  hoverCandidate = ids.length ? ids[pickCycle.index % ids.length] : null;
  snapPreview = null;
  snapAttachments = [];
  if (toolNeedsPointInput() && !(modifiers.altKey || modifiers.shiftKey)) {
    const z = fromScreen(p),
      snap = snapPoint(z);
    if (snap.on) {
      const hint = describeSnap(snap);
      if (hint) {
        snapPreview = { point: snap.z, hint };
        snapAttachments =
          snap.on === 'boundary' ? [] : typeof snap.on === 'object' ? snap.on.ids : [snap.on];
      }
    }
  }
  // Snap graphics may move freely; only a real tool action changes the instruction.
  // Changing the prompt during hover can move the canvas before pointerup and can erase an actual error.
  schedule();
}
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs))
    if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  if (parent) parent.appendChild(e);
  return e;
}
// Colours live in the active preset (state.styles.styles[k].color): a hex value, or palette:<i> for the preset palette.
function preset() {
  return state.styles || presetOf('paper');
}
function styleDef(key) {
  return styleFor(preset(), key) || {};
}
function darkThemeColour(hex, theme) {
  if (theme !== 'dark' || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
    luminance = (2126 * channels[0] + 7152 * channels[1] + 722 * channels[2]) / 10000;
  if (luminance >= 180) return hex;
  const t = (180 - luminance) / (255 - luminance),
    mixed = channels.map((v) => Math.round(v + (255 - v) * t));
  return '#' + mixed.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function styleColor(key, theme = state.theme) {
  return darkThemeColour(resolveColourHex(styleDef(key).color || '#000', preset()), theme);
}
function objectPaint(o, theme = state.theme) {
  const paint = svgPaintFor(preset(), o.style || 'main', o.override, theme);
  if (theme !== 'dark') return paint;
  const ink = darkThemeColour(paint.stroke, theme);
  return { ...paint, stroke: ink, fill: paint.fill === 'none' ? 'none' : ink };
}
function svgStyle(o, theme = state.theme) {
  const p = objectPaint(o, theme);
  const attrs = {
    stroke: p.stroke,
    'stroke-width': p['stroke-width'],
    'stroke-dasharray': p['stroke-dasharray'],
    fill: 'none',
    'data-style': o.style || 'main',
  };
  if (o.override) attrs['data-override'] = Object.keys(o.override).join(' ');
  return attrs;
}
function unicodeLabel(s) {
  const greek = {
    alpha: 'α',
    beta: 'β',
    gamma: 'γ',
    delta: 'δ',
    epsilon: 'ε',
    theta: 'θ',
    lambda: 'λ',
    mu: 'μ',
    pi: 'π',
    rho: 'ρ',
    sigma: 'σ',
    tau: 'τ',
    phi: 'φ',
    omega: 'ω',
  };
  let t = s.replace(/^\$|\$$/g, '').replace(/\\([A-Za-z]+)/g, (_, n) => greek[n] || n);
  const sub = '₀₁₂₃₄₅₆₇₈₉',
    sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  t = t
    .replace(/_\{?([0-9]+)\}?/g, (_, n) => [...n].map((d) => sub[+d]).join(''))
    .replace(/\^\{?([0-9]+)\}?/g, (_, n) => [...n].map((d) => sup[+d]).join(''));
  return t;
}
let preserveRenderCache = false;
let screenTileMetadata = new Map();
function render() {
  invalidateCanvasSize();
  canvasRenderDepth++;
  try {
    clearHelperHandleCache();
    screenTileMetadata.clear();
    if (preserveRenderCache) preserveRenderCache = false;
    else renderCache.clear();
    const svg = $('canvas'),
      { w, h, left, top } = size();
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    viewScreen = { w, h, left, top };
    const scene = $('sceneLayer'),
      grid = $('gridLayer'),
      over = $('overlayLayer');
    $('selectionLayer').replaceChildren();
    scene.replaceChildren();
    grid.replaceChildren();
    over.replaceChildren();
    screenPaths.clear();
    const lbl = $('labelLayer');
    if (lbl) lbl.replaceChildren();
    const missingObjects = [];
    const clipC = $('clipCircle'),
      clipR = $('clipRect');
    if (state.view.model !== 'halfplane' && state.view.model !== 'band') {
      const c = boundaryOriginScreen();
      clipC.setAttribute('cx', c.x);
      clipC.setAttribute('cy', c.y);
      clipC.setAttribute('r', state.view.scale);
      clipC.style.display = '';
      clipR.style.display = 'none';
    } else {
      clipC.style.display = 'none';
      clipR.style.display = '';
      clipR.setAttribute('x', 0);
      clipR.setAttribute('y', 0);
      clipR.setAttribute('width', w);
      clipR.setAttribute('height', h);
    }
    const clipDefs = $('canvas').querySelector('defs');
    for (const item of state.objects) {
      const pts = clipDomainFor(item);
      if (!pts) continue;
      const path = pathD(pts, true, state.view.model === 'klein'),
        id = 'domainClip-' + item.id;
      let cp = clipDefs.querySelector('#' + id);
      if (!cp) cp = el('clipPath', { id }, clipDefs);
      else cp.replaceChildren();
      el('path', { d: path }, cp);
    }
    const layerGroup = el('g', { 'clip-path': 'url(#modelClip)' }, scene);
    for (const o of objectsInDrawOrder()) {
      const editHandle = figurePointEditActiveFor(o);
      if ((!o.visible && !editHandle) || !layerOK(o)) continue;
      const r = resolve(o.id);
      if (!r || r.kind === 'error') {
        if (r) message((o.label || o.id) + ': ' + r.error, true);
        continue;
      }
      const clipping = clipDomainFor(o),
        group = el('g', { 'data-id': o.id, class: 'object' }, layerGroup);
      if (clipping) group.setAttribute('clip-path', 'url(#domainClip-' + o.id + ')');
      if (r.kind === 'point') {
        const p = toScreen(r.point),
          paint = objectPaint(o);
        if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
          const handle = pointMark(o, p, o.ideal ? over : group);
          if (editHandle) {
            for (const node of [handle, ...handle.querySelectorAll('[data-id]')])
              node.setAttribute('data-edit-handle', o.id);
            el(
              'circle',
              {
                cx: p.x,
                cy: p.y,
                r: 9,
                fill: 'transparent',
                class: 'handle',
                'data-edit-handle': o.id,
              },
              group
            );
          }
        }
        addLabel(o, group, r.point);
      } else if (r.kind === 'rightAngleMarker') {
        if (o.show) drawAnnotation(o, group, measureData(o));
      } else if (r.kind === 'measure') {
        if (o.show && r.data) drawAnnotation(o, group, r.data);
      } else if (r.kind === 'text') {
        if (r.text && r.text.trim()) drawTextObject(o, group, r);
      }
      if (r.kind === 'text' && r.missing) missingObjects.push(o.id);
      else if (r.kind === 'commonPerp') {
        if (r.geodesic) {
          for (const branch of [
            H.sampleGeodesic(r.geodesic),
            H.geodesicSegmentSamples(r.geodesic, r.feet[0], r.feet[1], 24),
          ])
            drawPath(o, group, branch);
          for (const p of r.feet) {
            const s = toScreen(p);
            el('circle', { cx: s.x, cy: s.y, r: 3, fill: styleColor(o.style) }, group);
          }
          addText(o, group, H.lerp(r.feet[0], r.feet[1], 0.5), 'd = ' + fmt(r.distance), true);
        } else
          addText(
            o,
            group,
            H.C(),
            '0 — no common perpendicular (' + (r.cause || r.kind) + ')',
            true
          );
      } else if (r.kind === 'coordinateGrid') drawCoordinateGrid(o, group, r);
      else if (r.kind === 'wrapped') {
        for (const branch of samplesFor(r)) drawPath(o, group, branch);
        if (r.showLength)
          addText(
            o,
            group,
            wrappedLengthLabelPoint(o, r),
            (r.primitive ? 'primitive L = ' : 'L = ') + fmt(r.length),
            true
          );
      } else if (r.kind === 'tessellation') {
        const displayed = worldResult(r).tessellation.polygons,
          fill = tilingFirstFill(o, state.theme, o.style || 'main'),
          fills = [],
          strokes = [],
          rawPaths = [];
        for (const poly of displayed) {
          const d = tilingPathD(tilingSides(poly, state.view.model), true);
          if (!d) continue;
          fills.push(d);
          strokes.push(d);
          rawPaths.push(poly);
        }
        if (fill && fills.length)
          el(
            'path',
            {
              d: fills.join(''),
              'fill-rule': 'nonzero',
              stroke: 'none',
              fill: fill.color,
              'fill-opacity': fill.opacity,
              class: 'object tiling-tile',
              'data-id': o.id,
              'data-tiling-fill': 'first',
            },
            group
          );
        if (strokes.length)
          el(
            'path',
            {
              d: strokes.join(''),
              ...svgStyle(o),
              'fill-rule': 'nonzero',
              class: 'object tiling-tile',
              'data-id': o.id,
              'data-tile-kind': 'regular',
            },
            group
          );
        screenPaths.set(o.id, rawPaths);
        screenTileMetadata.set(
          o.id,
          rawPaths.map((_, index) => ({ kind: 'regular', index }))
        );
        for (const raw of displayed)
          for (let i = 0; i < raw.length; i++)
            curveDecorations(
              o,
              group,
              H.geodesicSegmentSamples(
                H.geodesicFromPoints(raw[i], raw[(i + 1) % raw.length]),
                raw[i],
                raw[(i + 1) % raw.length],
                12
              )
            );
      } else if (r.kind === 'domain') drawDomain(o, group, r);
      else if (r.kind === 'triangleTiling') drawTriangleTiling(o, group, r);
      else if (state.view.model === 'klein' && r.kind === 'geodesic') {
        const g = r.geo;
        drawKleinChord(o, group, g.endpoints[0], g.endpoints[1]);
        addLabel(o, group, labelPoint(r));
      } else if (r.kind === 'polygon') {
        drawPolygonModel(o, group, r);
        addLabel(o, group, labelPoint(r));
      } else {
        for (const branch of samplesFor(r)) drawPath(o, group, branch, r.kind === 'polygon');
        if (r.kind === 'polygon') {
          drawPolygonModel(o, group, r);
          addLabel(o, group, labelPoint(r));
        }
      }
    }
    // Two sides of a polygon are drawn exactly once. Every branch of its stroke shares its sampled geodesic outline
    // with the fill: straight links between the raw vertices would bulge away from the hyperbolic sides in the disk and
    // the upper half-plane.
    // pathD applies the view's map exactly once.
    function drawPolygonModel(o, g, r) {
      for (let i = 0; i < r.points.length; i++) {
        const a = r.points[i],
          b = r.points[(i + 1) % r.points.length];
        curveDecorations(o, g, H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24));
      }
      const outline = polygonGeodesicOutline(r.points, 'disk'),
        exact =
          state.view.model === 'disk' || state.view.model === 'halfplane'
            ? exactPolygonPathD(r.points)
            : null,
        d = exact || pathD(outline, true, state.view.model === 'klein');
      if (!d) return;
      el('path', { d, ...svgStyle(o), class: 'object', 'data-id': o.id }, g);
      el('path', { d, class: 'hit', 'data-id': o.id }, g);
      screenPaths.set(o.id, (screenPaths.get(o.id) || []).concat([r.points]));
      const paint = objectPaint(o);
      el(
        'path',
        {
          d,
          fill: paint.fill === 'none' ? 'none' : paint.stroke,
          'fill-opacity': paint['fill-opacity'] ?? 0.09,
          stroke: 'none',
          class: 'poly-fill',
          'fill-rule': o.gtriCrossed ? 'nonzero' : undefined,
          'data-gtri-region-fill': o.gtriCrossed ? '1' : undefined,
          'data-id': o.id,
        },
        g
      );
    }
    function drawTriangleTiling(o, g, r) {
      const showTriangles = r.draw !== 'polygons',
        showPolygons = r.draw !== 'triangles',
        batches = new Map(),
        rawPaths = [],
        metadata = [];
      const drawTile = (tile, role, style, kind, index) => {
        const spec =
            role === 'first'
              ? tilingFirstFill(o, state.theme, style)
              : role === 'second'
                ? tilingSecondFill(o)
                : null,
          d = tilingPathD(tilingSides(tile.points || tile, state.view.model), true);
        if (!d) return;
        const key = kind + '/' + role + '/' + style;
        if (!batches.has(key)) batches.set(key, { kind, role, style, spec, paths: [] });
        batches.get(key).paths.push(d);
        rawPaths.push(tile.points || tile);
        metadata.push({ kind, index });
      };
      const outline = (tiles, style) => {
        const paint = objectPaint({ ...o, style }),
          paths = tilingUniqueSides(tiles, state.view.model).map((side) => tilingPathD([side]));
        if (paths.some(Boolean))
          el(
            'path',
            {
              d: paths.join(''),
              stroke: paint.stroke,
              'stroke-width': paint['stroke-width'],
              'stroke-dasharray': paint['stroke-dasharray'],
              fill: 'none',
              class: 'object tiling-edge',
              'data-id': o.id,
            },
            g
          );
      };
      const role = (first) =>
        r.colouring !== 'checkerboard'
          ? 'none'
          : r.shadeABC
            ? first
              ? 'second'
              : 'first'
            : first
              ? 'first'
              : 'second';
      if (showTriangles) {
        const style = r.draw === 'both' ? 'construction' : o.style;
        let i = 0;
        for (const tile of r.tiling.triangles)
          drawTile(tile, role(tile.shaded), style, 'triangle', i++);
        outline(r.tiling.triangles, style);
      }
      if (showPolygons) {
        const colours =
          r.colouring === 'checkerboard'
            ? H.bipartiteTileColours(r.tiling.polygons.map((x) => x.points))
            : null;
        let i = 0;
        for (const tile of r.tiling.polygons)
          drawTile(tile, colours ? role(colours[i]) : 'none', o.style, 'polygon', i++);
        outline(r.tiling.polygons, o.style);
      }
      // One path per fill role preserves paint and winding but avoids per-tile DOM
      // insertion. Tile indices are recoverable from the stored raw geometry.
      for (const { kind, role, style, spec, paths } of batches.values())
        el(
          'path',
          {
            d: paths.join(''),
            'fill-rule': 'nonzero',
            stroke: 'none',
            fill: spec ? spec.color : 'none',
            'fill-opacity': spec ? spec.opacity : 0,
            class: 'object tiling-tile',
            'data-id': o.id,
            'data-tile-kind': kind,
            'data-tiling-fill': role,
            'data-fill-line-style': style,
          },
          g
        );
      screenPaths.set(o.id, rawPaths);
      screenTileMetadata.set(o.id, metadata);
    }
    // Boundary is semantic model furniture, not an object.
    const boundaryInk =
      state.styles.preset === 'plain' ? objectPaint({ style: 'main' }).stroke : 'var(--disk)';
    if (state.view.model === 'band') {
      for (const y of [-Math.PI / 2, Math.PI / 2]) {
        // Chart coordinates: the boundary is fixed furniture, not moved with the plane.
        const a = screenFromModel(H.C(0, y));
        el(
          'line',
          {
            x1: 0,
            y1: a.y,
            x2: w,
            y2: a.y,
            stroke: boundaryInk,
            'stroke-width': 1.1,
            'data-boundary': '1',
          },
          over
        );
      }
    } else if (state.view.model !== 'halfplane') {
      const c = boundaryOriginScreen();
      el(
        'circle',
        {
          cx: c.x,
          cy: c.y,
          r: state.view.scale,
          fill: 'none',
          stroke: boundaryInk,
          'stroke-width': 1.1,
          class: 'boundary',
          'data-boundary': '1',
        },
        over
      );
    } else
      el(
        'line',
        {
          x1: 0,
          y1: screenFromModel(H.C(0, 0)).y,
          x2: w,
          y2: screenFromModel(H.C(0, 0)).y,
          stroke: boundaryInk,
          'stroke-width': 1.1,
          'data-boundary': '1',
        },
        over
      );
    if (isoReferenceId && !selected.has(isoReferenceId)) {
      const r = resolve(isoReferenceId);
      if (r) {
        if (r.point) {
          const p = toScreen(r.point);
          el(
            'circle',
            { cx: p.x, cy: p.y, r: 9, class: 'handle annotation', 'data-reference': '1' },
            over
          );
        } else
          for (const branch of samplesFor(r)) {
            const d = pathD(branch);
            if (d)
              el(
                'path',
                {
                  d,
                  fill: 'none',
                  stroke: 'var(--selection)',
                  'stroke-width': 4,
                  class: 'annotation',
                  'data-reference': '1',
                },
                over
              );
          }
      }
    }
    if (pendingDistance()) {
      const preview = {
          id: '__pendingDistance',
          type: 'measure',
          parents: [...steps],
          show: true,
          annotateName: true,
          style: 'measure',
        },
        data = measureData(preview),
        ghost = el('g', { 'data-preview': 'distance' }, over);
      if (data.kind === 'distance') drawAnnotation(preview, ghost, data);
    }
    // A pending measurement: mark what is chosen so far.
    if (tool === 'measure' && steps.length) {
      for (const id of steps) {
        const r = resolve(id);
        if (!r) continue;
        const pts = r.point
          ? [r.point]
          : r.kind === 'polygon'
            ? r.points
            : r.geo
              ? H.sampleGeodesic(r.geo).filter((_, i) => i % 8 === 0)
              : [];
        for (const p2 of pts) {
          const s2 = toScreen(p2);
          if (Number.isFinite(s2.x) && Number.isFinite(s2.y))
            el(
              'circle',
              {
                cx: s2.x,
                cy: s2.y,
                r: 5,
                fill: 'none',
                stroke: 'var(--selection)',
                'stroke-width': 2,
                class: 'measure-pick',
                'data-preview': 'measure-pick',
              },
              over
            );
        }
      }
    }
    drawConstructionGhost(over); // While the polygon tool is drawing: the edge to the cursor and the edge that would close the polygon.
    if (tool === 'polygon' && steps.length && !usingRegularPolygonTool()) {
      const pts = steps
        .map((id) => {
          const r = resolve(id);
          return r && r.point;
        })
        .filter(Boolean);
      const band = (a, b, cls, closing = false) => {
        if (!a || !b || H.abs2(H.sub(a, b)) < 1e-20) return;
        try {
          const g = H.geodesicFromPoints(a, b),
            d =
              ((state.view.model === 'disk' || state.view.model === 'halfplane') &&
                exactCircularPathD(H.geodesicSegmentSamples(g, a, b, 2))) ||
              pathD(H.geodesicSegmentSamples(g, a, b, 48), false, state.view.model === 'klein');
          if (!d) return;
          el(
            'path',
            {
              d,
              fill: 'none',
              stroke: 'var(--selection)',
              'stroke-width': 1.4,
              'stroke-dasharray': '5 4',
              opacity: closing ? 0.6 : 1,
              class: cls,
              'data-preview': cls,
            },
            over
          );
        } catch (e) {}
      };
      for (let i = 1; i < pts.length; i++) band(pts[i - 1], pts[i], 'poly-side');
      const cursor = snapPreview?.point || (lastPointer ? fromScreen(lastPointer) : polyCursor);
      band(pts[pts.length - 1], cursor, 'poly-rubber');
      if (pts.length >= 2) band(cursor || pts[pts.length - 1], pts[0], 'poly-close', true);
      for (const z of pts) {
        const s2 = toScreen(z);
        if (Number.isFinite(s2.x))
          el(
            'circle',
            {
              cx: s2.x,
              cy: s2.y,
              r: 3.5,
              fill: 'var(--canvas)',
              stroke: 'var(--selection)',
              'stroke-width': 1.4,
              class: 'poly-vertex',
            },
            over
          );
      }
      const first = pts[0] && toScreen(pts[0]);
      if (first && Number.isFinite(first.x))
        el(
          'circle',
          {
            cx: first.x,
            cy: first.y,
            r: 7,
            fill: 'none',
            stroke: 'var(--selection)',
            'stroke-width': 1.2,
            class: 'poly-first',
            'data-preview': 'poly-first',
          },
          over
        );
    }
    renderIsometries();
    renderHelperPointHandles();
    finishTextBoxes(layerGroup);
    refreshScreenTextBoxes();
    renderSelectionHighlights();
    if (missingObjects.length && !textEditor && $('message').dataset.missing !== '1') {
      $('message').textContent = 'A text is pinned to an object that is gone: it is not drawn.';
      $('message').classList.add('error');
      $('message').dataset.missing = '1';
    }
    if (!missingObjects.length && $('message').dataset.missing === '1') {
      delete $('message').dataset.missing;
      $('message').classList.remove('error');
      if (!textEditor) $('message').textContent = '';
    }
    updateObjectList();
    updateInspector();
    renderGroupPanel();
    renderMeasurements();
    $('undoBtn').disabled = !history.length && !nudgeBurst;
    $('redoBtn').disabled = !future.length;
    $('zoom').textContent = Math.round((state.view.scale / fitScale()) * 100) + '%';
    syncRecentre();
    syncViewScrollbars();
    syncStackingControls();
  } finally {
    canvasRenderDepth--;
    invalidateCanvasSize();
  }
}
// Triangle-tile sides and their keys are shared by the canvas and both exporters.
// Wrapped lengths often share the centre or another anchor. Stagger only colliding labels, by one line height.
function wrappedLengthLabelPoint(o, r, tex = false) {
  const base = labelPoint(r),
    gap = 18 / (tex ? (3 * 96) / 2.54 : state.view.scale);
  let level = 0;
  for (const other of state.objects) {
    if (other.id === o.id) break;
    if (
      other.type !== 'wrappedGeodesic' ||
      other.showLength === false ||
      !other.visible ||
      !layerOK(other)
    )
      continue;
    const rr = resolve(other.id);
    if (rr && rr.kind === 'wrapped' && H.abs(H.sub(labelPoint(rr), base)) < gap * 0.8) level++;
  }
  return H.C(base.x, base.y - level * gap);
}
function tilingSide(a, b, model) {
  if (model === 'band') {
    const g = H.geodesicFromPoints(a, b),
      sampled = adaptiveBandGeodesicSegment(g, a, b),
      // A finite tile far outside the band viewport still needs endpoints for
      // outlines, exports and bounded-radius placement ghosts. Unlike a curve,
      // it cannot be represented by an empty adaptive viewport sample.
      points = (sampled.length ? sampled : H.geodesicSegmentSamples(g, a, b)).map(H.band);
    return { kind: 'tileSamples', a: points[0], b: points.at(-1), points };
  }
  if (model === 'klein') return { kind: 'tileLine', a: H.klein(a), b: H.klein(b) };
  const M = model === 'halfplane' ? (z) => H.uhp(z) : (z) => z,
    g = H.geodesicFromPoints(a, b),
    A = M(a),
    B = M(b),
    mid = M(H.geodesicSegmentSamples(g, a, b, 2)[1]);
  if (model === 'disk' && g.diameter) return { kind: 'tileLine', a: A, b: B };
  let c = g.c,
    radius = g.r;
  if (model === 'halfplane') {
    const det = H.cross(H.sub(B, A), H.sub(mid, A));
    if (Math.abs(det) < 1e-12 * Math.max(1, H.abs(H.sub(B, A)) * H.abs(H.sub(mid, A))))
      return { kind: 'tileLine', a: A, b: B };
    const circle = H.circumcircle(A, mid, B);
    c = circle.center;
    radius = circle.radius;
  }
  const start = Math.atan2(A.y - c.y, A.x - c.x),
    end = Math.atan2(B.y - c.y, B.x - c.x),
    midAngle = Math.atan2(mid.y - c.y, mid.x - c.x);
  let delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const positive = delta > 0,
    midSweep = positive
      ? (((midAngle - start) % H.TAU) + H.TAU) % H.TAU
      : (((start - midAngle) % H.TAU) + H.TAU) % H.TAU;
  if (midSweep > Math.abs(delta) + 1e-10) delta += positive ? -H.TAU : H.TAU;
  return { kind: 'tileArc', a: A, b: B, c, radius, start, delta, points: [A, B] };
}
function tilingSideD(s) {
  const a = screenFromModel(s.a),
    b = screenFromModel(s.b);
  if (s.kind === 'tileSamples')
    return s.points
      .slice(1)
      .map((p) => {
        const q = screenFromModel(p);
        return ` L${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
      })
      .join('');
  if (s.kind === 'tileLine') return ` L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  const r = s.radius * state.view.scale,
    large = Math.abs(s.delta) > Math.PI ? 1 : 0,
    sweep = s.delta > 0 ? 0 : 1;
  return ` A${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} ${sweep} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}
function tilingPathD(sides, close = false) {
  if (!sides.length) return '';
  const a = screenFromModel(sides[0].a);
  return (
    `M${a.x.toFixed(2)} ${a.y.toFixed(2)}` + sides.map(tilingSideD).join('') + (close ? ' Z' : '')
  );
}
function tilingSides(poly, model) {
  const pts = poly.points || poly;
  return pts.map((a, i) => tilingSide(a, pts[(i + 1) % pts.length], model));
}
function tilingUniqueSides(polys, model) {
  const seen = new Map();
  for (const poly of polys)
    for (const s of tilingSides(poly, model)) {
      const key = [s.a, s.b]
        .map((z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9))
        .sort()
        .join('|');
      if (!seen.has(key)) seen.set(key, s);
    }
  return [...seen.values()];
}
function kmap(z) {
  return H.klein(z);
}
function drawKleinChord(o, parent, a, b) {
  const sa = toScreen(a),
    sb = toScreen(b);
  const d = `M${sa.x.toFixed(2)} ${sa.y.toFixed(2)} L${sb.x.toFixed(2)} ${sb.y.toFixed(2)}`;
  el('path', { d, ...svgStyle(o), class: 'object', 'data-id': o.id }, parent);
  el('path', { d, class: 'hit', 'data-id': o.id }, parent);
  screenPaths.set(o.id, [[a, b]]);
}
function polyKleinPath(vertices) {
  const pieces = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length],
      sa = toScreen(a),
      sb = toScreen(b);
    pieces.push((i ? 'L' : 'M') + sa.x.toFixed(2) + ' ' + sa.y.toFixed(2));
    pieces.push('L' + sb.x.toFixed(2) + ' ' + sb.y.toFixed(2));
  }
  return pieces.join(' ') + ' Z';
}
function curveMarkAt(points, f) {
  if (!points || points.length < 2) return null;
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = H.abs(H.sub(points[i], points[i - 1]));
    lengths.push(d);
    total += d;
  }
  if (!(total > 1e-12)) return null;
  let target = f * total;
  for (let i = 1; i < points.length; i++) {
    const d = lengths[i - 1];
    if (target <= d || i === points.length - 1) {
      const t = Math.max(0, Math.min(1, target / d)),
        p = H.lerp(points[i - 1], points[i], t),
        a = toScreen(points[i - 1]),
        b = toScreen(points[i]),
        q = toScreen(p);
      return { x: q.x, y: q.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    target -= d;
  }
  return null;
}
function curveDecorations(o, parent, points) {
  const paint = objectPaint(o),
    arrows = paint.arrows || 'none',
    ticks = Number(paint.ticks) || 0;
  if (arrows === 'none' && !ticks) return;
  const arrow = (f, reverse = false) => {
    const q = curveMarkAt(points, f);
    if (!q) return;
    const angle = q.angle + (reverse ? Math.PI : 0),
      path = 'M-9 -4L0 0L-9 4Z',
      attrs = {
        d: path,
        fill: paint.stroke,
        stroke: 'none',
        class: 'curve-mark arrowhead',
        'data-id': o.id,
        'data-decoration': 'arrow',
        transform: `translate(${q.x} ${q.y}) rotate(${(angle * 180) / Math.PI})`,
      };
    el('path', attrs, parent);
  };
  if (arrows === 'end' || arrows === 'both') arrow(1);
  if (arrows === 'start' || arrows === 'both') arrow(0, true);
  if (arrows === 'middle') arrow(0.5);
  else if (arrows === 'middle2') {
    arrow(0.47);
    arrow(0.53);
  }
  const positions =
    ticks === 1 ? [0.5] : ticks === 2 ? [0.47, 0.53] : ticks === 3 ? [0.44, 0.5, 0.56] : [];
  for (const f of positions) {
    const q = curveMarkAt(points, f);
    if (!q) continue;
    const dx = Math.cos(q.angle),
      dy = Math.sin(q.angle),
      x0 = q.x + dy * 4,
      y0 = q.y - dx * 4,
      x1 = q.x - dy * 4,
      y1 = q.y + dx * 4;
    el(
      'path',
      {
        d: `M${x0} ${y0}L${x1} ${y1}`,
        fill: 'none',
        stroke: paint.stroke,
        'stroke-width': paint['stroke-width'],
        'stroke-linecap': 'butt',
        class: 'curve-mark tick',
        'data-id': o.id,
        'data-decoration': 'tick',
      },
      parent
    );
  }
}
function drawPath(o, parent, points, close = false, quiet = false) {
  const exact =
      !close && (state.view.model === 'disk' || state.view.model === 'halfplane')
        ? exactCircularPathD(points)
        : null,
    d = exact || pathD(points, close, state.view.model === 'klein');
  if (!d) return;
  const attrs = { d, ...svgStyle(o), class: 'object', 'data-id': o.id };
  const line = el('path', attrs, parent);
  if (!quiet) el('path', { d, class: 'hit', 'data-id': o.id }, parent);
  curveDecorations(o, parent, points);
  screenPaths.set(o.id, (screenPaths.get(o.id) || []).concat([points]));
  return line;
}
function labelPoint(r) {
  if (r.point) return r.point;
  const s = samplesFor(r)[0];
  return s && s.length ? s[Math.floor(s.length / 2)] : H.C();
}
function objectLabelOffset(o) {
  const off = o.labelOffset || { angle: -Math.PI / 4, dist: o.type === 'point' ? 14 : 7 };
  if (o.type !== 'point' || Math.abs(off.angle + Math.PI / 4) > 1e-9 || off.dist !== 14) return off;
  const r = resolve(o.id);
  if (!r || !r.point) return off;
  const s = toScreen(r.point),
    q = { x: s.x + off.dist * Math.cos(off.angle), y: s.y + off.dist * Math.sin(off.angle) };
  for (const m of state.objects) {
    if (m.type !== 'measure' || !m.show || !m.visible || !layerOK(m)) continue;
    const d = measureData(m);
    if (d.kind === 'unsupported') continue;
    const p = toScreen(measurementLabelPoint(m, d, state.view.model, false));
    if (Math.abs(p.x - q.x) < 80 && Math.abs(p.y - q.y) < 30)
      return { ...off, angle: off.angle + Math.PI };
  }
  return off;
}
function labelScreenPosition(o, s) {
  const off = objectLabelOffset(o);
  return { x: s.x + Math.cos(off.angle) * off.dist, y: s.y + Math.sin(off.angle) * off.dist };
}
// ---- KaTeX: every label and every text object is typeset by KaTeX when it can be, and falls back to the source in
// monospace with a small warning marker when it cannot. A render is memoised by (source, display, colour, size).
const katexCache = new Map();
function katexRender(src, display) {
  const macroSource = latexMacroSource(),
    key = (display ? 'D|' : 'I|') + macroSource + '|' + src;
  if (katexCache.has(key)) return katexCache.get(key);
  // the global KaTeX (the bundle's own `katex` is not in this scope: its factory is a parameter of its wrapper)
  let out;
  try {
    out = {
      html: window.katex.renderToString(src, {
        displayMode: display,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
        output: 'html',
        macros: latexKatexMacros(macroSource).macros,
      }),
      warning: null,
    };
  } catch (e) {
    out = {
      html: null,
      warning: String((e && e.message) || e).replace(/^KaTeX parse error: /, ''),
    };
  }
  katexCache.set(key, out);
  return out;
}
// Applies one piece of content to an element: the KaTeX markup, or the source in monospace with a warning marker.
// Content to HTML with the maths displayed (no MathML, which would print as its own text when the DOM is read).
// The TeX for each piece of content, in order: a $...$ piece is maths (its dollars are TeX-source syntax, KaTeX takes
// the formula itself), everything else in text mode is text. The pieces are typeset separately and laid side by side,
// which is how text-mode LaTeX takes maths: KaTeX does not switch on $ inside \text{...}.
function textPieces(content, math) {
  const s = String(content == null ? '' : content);
  if (!s.trim()) return [];
  if (math) return [s];
  return s
    .split(/(\$[^$]*\$)/)
    .filter((p) => p !== '')
    .map((p) => (/^\$[\s\S]*\$$/.test(p) ? { math: p.slice(1, -1) } : { text: p }));
}
// Display HTML for a piece of LaTeX source, laid out piece by piece: a $...$ piece is maths (its dollars are TeX
// source syntax, KaTeX takes the formula itself), anything else is text mode text.

// The TeX of each piece: a $...$ piece is maths (KaTeX takes the formula itself), the rest is text mode.
function katexDisplayTeX(tex) {
  return katexDisplayPieces(displayPiecesOf(String(tex)));
}
function katexDisplayHTML(content, math) {
  const s = String(content == null ? '' : content);
  return katexDisplayPieces(math ? [s] : displayPiecesOf(s));
}
// Each piece's visual copy, side by side: the .katex wrapper and its .katex-html are stripped (the latter is the
// absolutely-positioned copy inside KaTeX's own wrapper, and CSS hides it outside one).
function katexDisplayPieces(texes) {
  if (!texes.length) return null;
  const out = [];
  for (const tex of texes) {
    const r = katexRender(tex, false);
    if (!r.html) return null;
    const m = /<span class="katex(?:-display)?">([\s\S]*)<\/span>$/.exec(r.html.trim());
    let inner = m ? m[1] : r.html;
    inner = inner.replace(/^\s*<span class="katex-html"[^>]*>/, '').replace(/<\/span>\s*$/, '');
    out.push('<span class="tex-piece">' + inner + '</span>');
  }
  return '<span class="katex"><span class="katex-html tex-seq">' + out.join('') + '</span></span>';
}
// Typesets one piece of content into a host element.
//   {content, math}  content is the app's text-mode-with-$maths form, or one formula with math
//   {tex}            content is LaTeX source as it is (a label's texLabel, a measurement's name = value)
// A render that fails never throws: the host gets the source in monospace and a small warning marker.
function applyKatex(host, opts) {
  const o = opts || {};
  host.classList.add('katex-host');
  const tex = o.tex !== undefined ? String(o.tex) : null;
  const content = o.content == null ? '' : String(o.content);
  if (tex === null && !content.trim()) {
    host.textContent = '';
    return null;
  }
  let html = tex !== null ? katexDisplayTeX(tex) : katexDisplayHTML(content, !!o.math);
  let warning = null;
  if (!html) {
    const src = tex !== null ? tex : (textSource(content, !!o.math) || { tex: '' }).tex;
    warning = katexRender(src, false).warning || 'cannot render';
  }
  if (o.color) host.style.color = o.color;
  if (html) {
    host.classList.remove('katex-fail');
    host.innerHTML = html;
    host.dataset.katex = '1';
    delete host.dataset.warn;
    return null;
  }
  host.classList.add('katex-fail');
  host.textContent = tex !== null ? tex : content;
  host.dataset.warn = warning;
  const mark = document.createElement('span');
  mark.className = 'tex-warn';
  mark.textContent = '!';
  mark.title = 'This LaTeX cannot be rendered: ' + warning;
  host.appendChild(mark);
  return warning;
}
// A standalone SVG that carries the rendering, with the fonts inlined once: for a <text> the clone can carry (the
// SVG export is a clone of the canvas, and a <foreignObject> would hold no fonts when opened elsewhere).
let katexSvgCss = null;
function katexSvgDocument(html, display) {
  if (katexSvgCss === null) {
    const css = [];
    for (const sheet of document.styleSheets) {
      let rules = null;
      try {
        rules = sheet.cssRules;
      } catch (e) {
        continue;
      }
      for (const rule of rules) {
        const t = rule.cssText || '';
        if (t.startsWith('@font-face') || /\.katex/.test(rule.selectorText || '')) css.push(t);
      }
    }
    katexSvgCss = css.join('\n');
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" class="katex-svg"><style>' +
    katexSvgCss.replace(/&/g, '&amp;').replace(/</g, '&lt;') +
    '</style><foreignObject x="0" y="0" width="100" height="100">' +
    '<div xmlns="http://www.w3.org/1999/xhtml" style="display:inline-block;line-height:1.2;font-size:inherit">' +
    html +
    '</div></foreignObject></svg>'
  );
}
// A line of text at a screen point, typeset with KaTeX: an <svg> at the point, a <text>' for the export clone.
// anchor: start|middle|end (the horizontal alignment of the box at the point); baseline: the CSS baseline of the box.
function addKatex(
  o,
  parent,
  p,
  content,
  math,
  { anchor = 'start', baseline = 'auto', color, fontPx } = {}
) {
  const s = toScreen(p);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return null;
  const src = textSource(content, math);
  if (!src) return null;
  const paint = fontPx ? null : objectPaint(o);
  const ink = color || (paint ? paint.stroke : styleColor('main'));
  const r = katexRender(src.tex, src.display);
  const wrap = el(
    'g',
    { class: 'tex', 'data-id': o.id, 'data-label': '1', transform: `translate(${s.x} ${s.y})` },
    parent
  );
  const cssAnchor = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left';
  if (r.html) {
    // the export carries the same rendering as an image of itself, and the text as its accessible name
    const foreign = el(
      'foreignObject',
      { x: 0, y: 0, width: 1, height: 1, overflow: 'visible' },
      wrap
    );
    const div = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    div.setAttribute(
      'style',
      `display:inline-block;line-height:1.2;font-size:${fontPx || 13}px;color:${ink};text-align:${cssAnchor};position:relative;top:${baseline === 'auto' ? '0' : 'calc(' + baseline + ' * 1em)'}`
    );
    div.innerHTML = r.html;
    foreign.appendChild(div);
    // measured after it is in the document: a second task is never needed, the layout is read synchronously
    const box = div.getBoundingClientRect();
    const left = anchor === 'middle' ? -box.width / 2 : anchor === 'end' ? -box.width : 0;
    const top = baseline === 'auto' ? -box.height : baseline === 'central' ? 0 : null;
    foreign.setAttribute('x', String(left));
    foreign.setAttribute(
      'y',
      String(top == null ? (baseline === 'middle' ? -box.height / 2 : -box.height) : top)
    );
    foreign.setAttribute('width', String(box.width));
    foreign.setAttribute('height', String(box.height));
    wrap.dataset.box = `${left} ${top} ${box.width} ${box.height}`;
  } else {
    const t = el(
      'text',
      {
        x: 0,
        y: 0,
        'text-anchor': anchor === 'middle' ? 'middle' : anchor === 'end' ? 'end' : 'start',
        fill: ink,
        'font-family': 'ui-monospace,Menlo,Consolas,monospace',
        'font-size': fontPx || 13,
      },
      wrap
    );
    t.textContent = String(content);
    const mark = el(
      'text',
      { x: 0, y: -4, fill: '#b3261e', 'font-size': 11, 'font-weight': '700', 'data-warn': '1' },
      wrap
    );
    mark.textContent = ' !';
    mark.dataset.warn = r.warning || '';
    wrap.dataset.warn = r.warning || 'cannot render';
  }
  return wrap;
}
// One text object on the figure: typeset at its place, aligned the way it is set, with its box as the hit target.
function drawTextObject(o, group, r) {
  const pos = r.point;
  const s = toScreen(pos);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
  const paint = objectPaint(o);
  const align = textAlign(o);
  const anchor = { left: 'start', center: 'middle', right: 'end' }[align];
  // A text object is typeset over the canvas, like a label (HTML crushes stretched glyphs cleanly); the drawing gets
  // the same content as a text element of its own (it is what an export carries), and it stays pickable there.
  const layer = $('labelLayer');
  if (!layer) return;
  const div = document.createElement('div');
  div.className = 'tex-overlay tex-object';
  div.dataset.id = o.id;
  div.dataset.label = '1';
  div.dataset.text = String(o.text ?? '');
  div.dataset.fs = o.fs || 'normal';
  div.dataset.align = align;
  div.dataset.math = o.math ? '1' : '0';
  div.style.fontSize = textSize(o).px + 'px';
  div.style.color = paint.stroke;
  div.style.whiteSpace = 'pre-wrap';
  div.style.maxWidth = Math.max(60, size().w * 0.6) + 'px';
  div.style.textAlign = align;
  applyKatex(div, { content: r.text, math: !!o.math, color: paint.stroke });
  layer.appendChild(div);
  const t = el(
    'text',
    {
      x: s.x,
      y: s.y,
      fill: 'transparent',
      class: 'tex-copy',
      'data-id': o.id,
      'data-label': '1',
      'data-text-object': 'true',
    },
    group
  );
  t.textContent = r.text || ' ';
}
// Places every label overlay at its object's label position, from the same conversion the drawing uses. Called after
// each render, so a label always points at its object (a point otherwise sits under the label it drags).
function layoutLabelLayer() {
  const layer = $('labelLayer');
  if (!layer || !layer.children.length) return;
  for (const div of layer.children) {
    if (div.classList.contains('gtri-metric-probe')) continue;
    if (div.dataset.measure === '1') {
      // a measurement annotation: at the point it was drawn at
      const x = +div.dataset.sx,
        y = +div.dataset.sy;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        div.style.display = 'none';
        continue;
      }
      div.style.display = '';
      div.style.left = x + 'px';
      div.style.top = y + 'px';
      div.style.transform =
        (div.dataset.labelAnchor
          ? `translate(${div.dataset.labelTranslateX},${div.dataset.labelTranslateY})`
          : 'translate(0,-100%)') +
        (div.dataset.labelRotation ? `rotate(${div.dataset.labelRotation}deg)` : '');
      continue;
    }
    if (div.dataset.fs !== undefined) {
      // a text object: at its own point, aligned the way it is set
      const id = div.dataset.id;
      const g = screenTextCopy(id);
      const x = g ? +g.getAttribute('x') : NaN,
        y = g ? +g.getAttribute('y') : NaN;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        div.style.display = 'none';
        continue;
      }
      div.style.display = '';
      div.style.left = x + 'px';
      div.style.top = y + 'px'; // the canvas is at the label layer's origin
      const al = div.dataset.align;
      const dy = div.offsetHeight / 2; // the drawn copy sits on the text's vertical centre
      div.style.transform =
        'translate(' +
        (al === 'center' ? '-50%' : al === 'right' ? '-100%' : '0') +
        ',calc(-100% + ' +
        dy +
        'px))';
      continue;
    }
    // a label: at its offset from its object, as TikZ's \hypLabelD has it
    const off = { angle: +div.dataset.angle, dist: +div.dataset.dist };
    const s = { x: +div.dataset.sx, y: +div.dataset.sy };
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) {
      div.style.display = 'none';
      continue;
    }
    div.style.display = '';
    div.style.left = s.x + Math.cos(off.angle) * off.dist + 'px';
    div.style.top = s.y + Math.sin(off.angle) * off.dist + 'px';
    div.style.transform =
      'translate(' +
      (Math.cos(off.angle) > 0.35 ? '0' : Math.cos(off.angle) < -0.35 ? '-100%' : '-50%') +
      ',-50%)';
  }
}

// After a render: every text object's box also gets a transparent hit rectangle (a click anywhere on the text picks
// it), and every label overlay is placed.
function finishTextBoxes(parent) {
  for (const g of parent.querySelectorAll('g.tex')) {
    const f = g.querySelector('foreignObject');
    if (!f) continue;
    const x = +f.getAttribute('x'),
      y = +f.getAttribute('y'),
      w = +f.getAttribute('width'),
      h = +f.getAttribute('height');
    el(
      'rect',
      {
        x,
        y,
        width: Math.max(w, 1),
        height: Math.max(h, 1),
        fill: 'transparent',
        class: 'tex-hit',
        'data-id': g.dataset.id,
        'data-label': '1',
      },
      g
    );
  }
}
// A text object's box on screen (the typeset box, not an estimate): null when it is not on the figure.
// A text object's copy in the drawing (an SVG <text>, found by tag and class: a selector with its namespace is fragile).
function screenTextCopy(id) {
  const layer = $('sceneLayer');
  if (!layer) return null;
  for (const t of layer.getElementsByTagName('text'))
    if (t.classList && t.classList.contains('tex-copy') && t.dataset.id === id) return t;
  return null;
}
function textBoxScreen(o) {
  const g = screenTextCopy(o.id);
  if (!g) return null;
  const x = +g.getAttribute('x'),
    y = +g.getAttribute('y');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const div =
    $('labelLayer') &&
    [...$('labelLayer').children].find(
      (d) => d.dataset.id === o.id && d.dataset.text !== undefined
    );
  const r = div ? div.getBoundingClientRect() : null;
  if (!r) return { x, y, w: 12, h: 14 };
  const canvas = $('canvas').getBoundingClientRect();
  const al = textAlign(o);
  return {
    x: x + (al === 'center' ? -r.width / 2 : al === 'right' ? -r.width : 0),
    y: y - r.height,
    w: r.width,
    h: r.height,
  };
}
function addLabel(o, parent, p) {
  if (!o.label) return;
  const paint = objectPaint(o);
  if (!paint.labelVisible) return;
  addText(o, parent, p, o.label, false, true);
}
function addText(o, parent, p, text, measure = false, isObjectLabel = false) {
  // an object's label is LaTeX (texLabel gives the same string to the TikZ node), typeset with KaTeX over the canvas
  if (isObjectLabel) {
    const paint = objectPaint(o);
    const s0 = toScreen(p);
    if (!Number.isFinite(s0.x) || !Number.isFinite(s0.y)) return;
    const off = objectLabelOffset(o);
    const layer = $('labelLayer');
    if (!layer) return;
    const div = document.createElement('div');
    div.className = 'tex-overlay tex-object-label';
    div.dataset.id = o.id;
    div.dataset.label = '1';
    bindObjectLabel(div, o);
    div.dataset.angle = String(off.angle);
    div.dataset.dist = String(off.dist);
    div.dataset.sx = String(s0.x);
    div.dataset.sy = String(s0.y);
    div.style.fontSize = (paint.labelSize || 13) + 'px';
    div.style.color = paint.stroke;
    div.style.textAlign =
      Math.cos(off.angle) > 0.35 ? 'left' : Math.cos(off.angle) < -0.35 ? 'right' : 'center';
    // texLabel gives $-wrapped maths for a short label: KaTeX takes it unwrapped
    const lt = texLabel(text);
    const formula = /^\$[\s\S]*\$$/.test(lt);
    div.dataset.src = formula ? lt.slice(1, -1) : lt;
    applyKatex(div, { tex: lt, color: paint.stroke }); // the label is typeset over the canvas; an export draws it too
    layer.appendChild(div);
    return;
  }
  const s = toScreen(p);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
  const q = isObjectLabel ? labelScreenPosition(o, s) : { x: s.x + 7, y: s.y - 7 };
  const anchor = isObjectLabel
    ? q.x - s.x > 4
      ? 'start'
      : q.x - s.x < -4
        ? 'end'
        : 'middle'
    : 'start';
  const paint = objectPaint(o),
    t = el(
      'text',
      {
        x: q.x,
        y: q.y,
        fill: paint.stroke,
        class: 'label',
        'data-id': o.id,
        'data-label': '1',
        'data-label-size': paint.labelSize,
        'font-size': paint.labelSize || undefined,
        'text-anchor': anchor,
      },
      parent
    );
  t.textContent = text;
}
function renderGrid(parent) {
  if (state.grid === 'none') return;
  const gridStep = objectNumber(state.gridStep);
  if (!(gridStep > 0 && Number.isFinite(gridStep))) return;
  const { w, h } = size();
  if (state.grid === 'euclidean') {
    const step = gridStep * state.view.scale;
    if (step < 4) return;
    const cx = w / 2 - state.view.cx * state.view.scale,
      cy = h / 2 + state.view.cy * state.view.scale;
    for (let x = cx % step; x < w; x += step)
      el(
        'line',
        {
          x1: x,
          y1: 0,
          x2: x,
          y2: h,
          stroke: 'var(--line)',
          'stroke-width': 0.6,
          'data-grid': '1',
        },
        parent
      );
    for (let y = cy % step; y < h; y += step)
      el(
        'line',
        {
          x1: 0,
          y1: y,
          x2: w,
          y2: h,
          stroke: 'var(--line)',
          'stroke-width': 0.6,
          'data-grid': '1',
        },
        parent
      );
  } else {
    const g = el(
      'g',
      {
        stroke: 'var(--line)',
        'stroke-width': 0.6,
        fill: 'none',
        'data-grid': '1',
        'clip-path': 'url(#modelClip)',
      },
      parent
    );
    for (let k = 1; k < 16; k++) {
      const r = H.hyperbolicCircle(H.C(), k * gridStep);
      el('path', { d: pathD(H.sampleCircle(r.center, r.radius)) }, g);
    }
    for (let k = 0; k < 16; k++) {
      const u = H.rot(H.C(1, 0), (k * Math.PI) / 16);
      el('path', { d: pathD(H.sampleGeodesic(H.geodesicFromPoints(u, H.neg(u)))) }, g);
    }
  }
}
// ---- Exported text: typeset boxes leave the app as glyph runs, not as foreignObject (a viewer with neither KaTeX
// nor the fonts still shows them). Each box is typeset off-screen once, its glyph positions are read from the DOM,
// and written as <text> runs; the KaTeX font faces the runs use travel with the file, inlined as data URLs.
let texFontCss = null;
function texFontStyles() {
  if (texFontCss !== null) return texFontCss;
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules = null;
    try {
      rules = sheet.cssRules;
    } catch (e) {
      continue;
    }
    for (const rule of rules) {
      const t = rule.cssText || '';
      if (t.startsWith('@font-face')) out.push(t);
    }
  }
  out.push('.textbox text{white-space:pre}');
  texFontCss = out.join('\n');
  return texFontCss;
}
// Every run of text inside a typeset box, at its position and with its font: one <text> per run.
function flattenRendered(host, originX, originY) {
  const parts = [],
    hostBox = host.getBoundingClientRect(),
    range = document.createRange();
  const walk = (el) => {
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        const text = child.nodeValue;
        if (!text || !text.trim()) continue;
        const e = child.parentElement;
        if (!e) continue;
        range.selectNodeContents(child);
        const box = range.getBoundingClientRect(),
          cs = getComputedStyle(e),
          size = parseFloat(cs.fontSize) || 13;
        parts.push({
          text,
          x: originX + box.left - hostBox.left,
          y: originY + box.top - hostBox.top + size * 0.86,
          width: box.width,
          size,
          family: cs.fontFamily,
          style: cs.fontStyle,
          weight: cs.fontWeight,
          color: cs.color,
        });
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (child.classList && child.classList.contains('katex-mathml')) continue;
      if (child.tagName !== 'svg') walk(child);
    }
  };
  const visuals = [...host.querySelectorAll('.katex-html')];
  if (visuals.length) for (const v of visuals) walk(v);
  else walk(host);
  range.detach();
  return parts;
}

function escapeXml(t) {
  return String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
// One exported box (a text object or a label) as a group of glyph runs, positioned at its model point in the file.
// An exported SVG uses the page's coordinate system, with its own width/height for the same pixels (the app draws in
// CSS pixels, then an export carries that geometry 1:1), so no scaling is applied between the two.
function texBoxGroup(item) {
  const isLabel = !!item.label,
    ink =
      item.styleName === 'measurementLabel'
        ? (item.paint && item.paint.stroke) || annotationPaint().stroke
        : item.paint && item.paint.stroke;
  let px, html;
  if (isLabel) {
    const src = textSource(item.screenTex != null ? item.screenTex : item.tex, false);
    if (!src) return null;
    const r = katexRender(src.tex, false);
    html = r.html;
    px = item.annotation ? item.paint?.labelSize || 12 : 13;
  } // a label's TeX is a text-mode source: $...$ holds its maths
  else {
    const src = textSource(item.annotation ? item.screenTex || item.text : item.text, !!item.math);
    if (!src) return null;
    const disp =
      src.mode === 'text'
        ? katexDisplayHTML(item.annotation ? item.screenTex || item.text : item.text, false) ||
          katexRender(src.tex, false).html
        : katexRender(src.tex, false).html;
    html = disp;
    px = item.annotation
      ? item.paint?.labelSize || 12
      : (TEXT_SIZES[item.fs] || TEXT_SIZES.normal).px;
  }
  // the box's width comes from the same rendering on screen (the overlay), never from the flattened copy
  const scratch = document.createElement('div');
  scratch.className = 'tex-overlay';
  scratch.setAttribute(
    'style',
    `position:absolute;left:-9999px;top:-9999px;white-space:${isLabel || item.annotation ? 'nowrap' : 'pre-wrap'};line-height:1.2;font-size:${px}px;display:inline-block`
  );
  scratch.innerHTML = html;
  ($('labelLayer') || document.body).appendChild(scratch);
  const box = scratch.getBoundingClientRect();
  const runs = flattenRendered(scratch, 0, 0);
  scratch.remove();
  // the on-screen overlay of the same content gives the box as the reader saw it (a stretched glyph is wider than its
  // flattened text, and a text object may wrap); the run positions are taken from the scratch box's own left/top
  const measurementId = item.centreLabel ? item.id.replace(/-annotation$/, '') : null;
  const live =
    $('labelLayer') &&
    [...$('labelLayer').children].filter(
      (d) => d.dataset.id === item.id || d.dataset.measureLabel === measurementId
    );
  const liveBox =
    live && live.length ? live.find((d) => d.dataset.text !== undefined) || live[0] : null;
  const liveRect = liveBox ? liveBox.getBoundingClientRect() : null;
  const boxW = item.rotation
      ? box.width
      : liveRect && liveRect.width > 0
        ? liveRect.width
        : box.width,
    boxH = item.rotation
      ? box.height
      : liveRect && liveRect.height > 0
        ? liveRect.height
        : box.height;
  const align = isLabel
    ? Math.cos(item.angle) > 0.35
      ? 'left'
      : Math.cos(item.angle) < -0.35
        ? 'right'
        : 'center'
    : item.align || 'left';
  const left = align === 'center' ? -boxW / 2 : align === 'right' ? -boxW : 0;
  const pt = item.point;
  if (!html)
    return `<g class="textbox tex-fail" data-id="${item.id}" transform="translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})"><text x="0" y="0" font-family="monospace" font-size="${px || 12}" fill="${ink || '#a33a16'}" xml:space="preserve">${escapeXml(isLabel ? item.screenTex || item.tex : item.text)}</text><text x="6" y="-6" fill="#b3261e">!</text></g>`;
  const out = runs
    .map(
      (run) =>
        `<text x="${run.x.toFixed(2)}" y="${run.y.toFixed(2)}" textLength="${run.width.toFixed(2)}" lengthAdjust="spacingAndGlyphs" font-size="${run.size.toFixed(2)}" font-family="${run.family.replace(/"/g, '')}" font-style="${run.style}" font-weight="${run.weight}" fill="${ink || run.color}" xml:space="preserve">${escapeXml(run.text)}</text>`
    )
    .join('');
  const top = item.centreLabel ? -boxH / 2 : -boxH;
  let dx = 0,
    dy = 0;
  if (liveRect && item.centreLabel && !item.rotation) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', size().w);
    svg.setAttribute('height', size().h);
    svg.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
    svg.innerHTML = `<g class="textbox" data-id="${item.id}" transform="translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})"><g transform="translate(${left.toFixed(2)} ${top.toFixed(2)})">${out}</g></g>`;
    document.body.appendChild(svg);
    const group = svg.querySelector('.textbox'),
      groupRect = group.getBoundingClientRect(),
      svgRect = svg.getBoundingClientRect(),
      canvasRect = $('canvas').getBoundingClientRect(),
      targetX = liveRect.left + liveRect.width / 2 - canvasRect.left,
      targetY = liveRect.top + liveRect.height / 2 - canvasRect.top;
    dx = targetX - (groupRect.left + groupRect.width / 2 - svgRect.left);
    dy = targetY - (groupRect.top + groupRect.height / 2 - svgRect.top);
    svg.remove();
  }
  const padding = 1.5,
    background = item.orbital
      ? `<rect data-label-background="gtri-ring" x="${(left - padding).toFixed(2)}" y="${(top - padding).toFixed(2)}" width="${(boxW + 2 * padding).toFixed(2)}" height="${(boxH + 2 * padding).toFixed(2)}" fill="${presetOf(state.styles).bg || '#ffffff'}" stroke="none"/>`
      : '';
  return `<g class="textbox" data-id="${item.id}" transform="translate(${(pt.x + dx).toFixed(2)} ${(pt.y + dy).toFixed(2)})${item.rotation ? ` rotate(${(item.rotation * 180) / Math.PI})` : ''}"><g transform="translate(${left.toFixed(2)} ${top.toFixed(2)})">${background}${out}</g></g>`;
}
// Takes the typeset boxes out of the export clone and appends their glyph-run boxes at the items' model points.
function flattenTextBoxes(clone, items) {
  for (const fo of [...clone.querySelectorAll('foreignObject')]) {
    const wrap = fo.closest('g.tex');
    if (wrap) wrap.remove();
    else fo.remove();
  }
  for (const item of items.filter((it) => it.kind === 'text' || it.annotation)) {
    const g = texBoxGroup(item);
    if (!g) continue;
    const holder = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    holder.innerHTML = g;
    clone.appendChild(holder);
  }
}
let renderQueued = false,
  renderDirty = false;
function schedule() {
  if (nudgeBurst && nudgeBurst.key !== [...selected].join('\u0000')) finishNudgeBurst();
  renderDirty = true;
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (renderDirty) {
      renderDirty = false;
      render();
    }
  });
}
function syncUI() {
  document.documentElement.dataset.theme = state.theme;
  syncHeader();
  $('gridSelect').value = state.grid;
  $('gridStep').value = H.pretty(
    typeof state.gridStep === 'number' ? numberExpr(state.gridStep) : state.gridStep
  );
  updateSnapButton();
  $('angleSnap').value = H.pretty(
    typeof state.angleSnap === 'number' ? numberExpr(state.angleSnap) : state.angleSnap
  );
  $('decimals').value = state.decimals;
  $('angleUnit').value = state.angleUnit || 'radians';
  $('valueLabels').value = state.valueLabels || 'exact';
  renderLayers();
  renderStyles();
  renderMeasurements();
  renderParameters();
  renderGroupPanel();
}
const TAB_IDS = [
  'selection',
  'group',
  'measurements',
  'objects',
  'isometries',
  'layers',
  'styles',
  'settings',
];
