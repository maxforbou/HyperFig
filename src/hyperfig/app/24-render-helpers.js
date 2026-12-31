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
  // Two rounded, nearly antipodal endpoints can make a closed arc drift by whole pixels.
  const digits = side.closed ? 6 : 2,
    number = (x) => x.toFixed(digits),
    a = screenFromModel(side.a),
    b = screenFromModel(side.b),
    prefix = move ? `M${number(a.x)} ${number(a.y)}` : '';
  if (side.kind === 'tileLine') return `${prefix} L${number(b.x)} ${number(b.y)}`;
  const radius = side.radius * state.view.scale,
    sweep = side.delta > 0 ? 0 : 1,
    arc = (point, delta) =>
      ` A${number(radius)} ${number(radius)} 0 ${Math.abs(delta) > Math.PI ? 1 : 0} ${sweep} ${number(point.x)} ${number(point.y)}`;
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
