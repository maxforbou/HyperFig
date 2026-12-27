function annotationPaint(o) {
  return objectPaint({ style: 'measurement', override: o && o.override });
}
// An annotation's label sits just past its mark: a short offset along the mark's direction (a segment's midpoint,
// an angle's bisector), so two annotations at one vertex do not overlap.
function offsetPast(o, anchor) {
  if (!anchor) return anchor;
  let dir = null;
  if (o.type === 'measure') {
    const d = measureData(o);
    if (d.segment) dir = H.unit(H.sub(d.segment[1], d.segment[0]));
    else if (d.arc) {
      const a0 = d.arc[0],
        a1 = d.arc[d.arc.length - 1];
      dir = H.unit(H.add(H.sub(a0, d.at), H.sub(a1, d.at)));
    } else if (d.path && d.path.length > 2) {
      dir = H.unit(H.sub(d.path[d.path.length - 1], d.path[0]));
    } else if (d.points) {
      dir = H.unit(H.sub(d.anchor, centroid(d.points)));
    }
  } // inside the figure: the label's east anchor stays in
  if (!dir || !(H.abs(dir) > 0.5)) dir = H.C(Math.cos(-Math.PI / 4), Math.sin(-Math.PI / 4));
  const step = 0.07;
  return H.C(anchor.x + dir.x * step, anchor.y + dir.y * step);
}
function drawAnnotation(o, group, d) {
  const paint = annotationPaint(o),
    gtriPlacement =
      o.gtriName && !o.labelOffset && !o.labelPosition
        ? gtriLabelLayout(o, d, false)?.placed.find((entry) => entry.label.key === o.partKey)
        : null,
    gtriFontScale = gtriPlacement?.fontScale || 1;
  const ink = paint.stroke,
    w = paint['stroke-width'] || 0.6; // a measurement's own mark is not a pick target: it spans what it measures, and a click there is a click on that object
  const attrs = {
    class: 'annotation',
    stroke: ink,
    'stroke-width': w,
    'stroke-dasharray': paint['stroke-dasharray'],
    fill: 'none',
  };
  // the annotation's text is LaTeX: the drawing keeps a copy of the source (an export carries it), and what the reader
  // sees is its typesetting, placed over the canvas at the same point
  const labelAt = (s, txt, isTex) => {
    if (!Number.isFinite(s.x)) return;
    const placement = o.gtriName
        ? {
            gapX: 0,
            gapY: 0,
            textAnchor: 'middle',
            baseline: 'central',
            anchor: 'center',
            translateX: '-50%',
            translateY: '-50%',
          }
        : (d.at &&
            automaticReflexAngleLabelPlacement(
              o,
              d,
              measurementLabelPoint(o, d, state.view.model, true),
              modelPoint(d.at)
            )) ||
          (!o.labelOffset &&
          !o.labelPosition &&
          measurementPlacementForModel(o, state.view.model)?.anchor === 'east'
            ? {
                gapX: -6,
                gapY: -6,
                textAnchor: 'end',
                baseline: 'auto',
                anchor: 'east',
                translateX: '-100%',
                translateY: '-50%',
              }
            : null),
      x = s.x + (placement?.gapX ?? 6),
      y = s.y + (placement?.gapY ?? -6);
    const t = el(
      'text',
      {
        x,
        y,
        'text-anchor': placement?.textAnchor,
        'dominant-baseline': placement?.baseline,
        fill: ink,
        'font-size': (paint.labelSize || 12) * gtriFontScale,
        transform: gtriPlacement?.rotation ? `rotate(90 ${s.x} ${s.y})` : undefined,
        class: 'label annotation-label measure-label',
        'data-id': o.id,
        'data-owner': o.id,
        'data-label': '1',
        'data-annotation': '1',
      },
      group
    );
    t.textContent = isTex ? String(txt.tex != null ? txt.tex : txt) : String(txt); // what an export carries
    const layer = $('labelLayer');
    if (isTex && layer) {
      const div = document.createElement('div');
      div.className = 'tex-overlay tex-measure';
      div.dataset.id = 'annot-' + o.id;
      div.dataset.measure = '1';
      div.dataset.measureLabel = o.id;
      div.dataset.annotation = '1';
      div.dataset.sx = String(x);
      div.dataset.sy = String(y);
      if (placement) {
        div.dataset.labelAnchor = placement.anchor;
        div.dataset.labelTranslateX = placement.translateX;
        div.dataset.labelTranslateY = placement.translateY;
      }
      div.style.fontSize = (paint.labelSize || 12) * gtriFontScale + 'px';
      if (gtriPlacement?.rotation) div.dataset.labelRotation = '90';
      div.style.color = ink;
      div.title = 'Drag to move the value; double-click to reset its position';
      if (applyKatex(div, { tex: txt.tex != null ? txt.tex : String(txt), color: ink }) === null) {
        t.style.visibility = 'hidden';
        t.style.stroke = 'none';
      }
      layer.appendChild(div);
      bindMeasurementLabel(div, o);
    }
  };
  if (d.kind === 'unsupported') return;
  const shape = [];
  if (d.kind === 'length' && d.path) shape.push(d.path);
  if (d.kind === 'distance' && d.perp)
    shape.push(
      H.geodesicSegmentSamples(H.geodesicFromPoints(d.perp[0], d.perp[1]), d.perp[0], d.perp[1], 24)
    );
  if (d.kind === 'distance' && d.segment)
    shape.push(
      H.geodesicSegmentSamples(
        H.geodesicFromPoints(d.segment[0], d.segment[1]),
        d.segment[0],
        d.segment[1],
        24
      )
    );
  if (d.kind === 'geoGeo' && d.segments) shape.push(...d.segments);
  if (d.kind === 'angle') {
    shape.push(
      ...angleDecorationPaths(
        d,
        paint.marks,
        usesRightAngleSquare(o, d),
        gtriRightAngleHidden(o, d)
      )
    );
  }
  if (d.kind === 'area' && d.points) {
    shape.push(polygonGeodesicOutline(d.points, 'disk'));
  }
  for (const s2 of shape) {
    const dd = pathD(s2, d.kind === 'area', state.view.model === 'klein');
    if (dd)
      el(
        'path',
        {
          ...attrs,
          d: dd,
          class: 'annotation' + (d.kind === 'area' || d.kind === 'angle' ? ' accent' : ''),
          fill: d.kind === 'area' ? ink : 'none',
          'fill-opacity': d.kind === 'area' ? 0.08 : undefined,
        },
        group
      );
  }
  if (gtriPlacement?.leader)
    el(
      'path',
      {
        ...attrs,
        d: gtriPlacement.orbital
          ? gtriPlacement.leader
              .map((p, i) => {
                const s = screenFromModel(p);
                return `${i ? 'L' : 'M'}${s.x.toFixed(2)} ${s.y.toFixed(2)}`;
              })
              .join(' ')
          : pathD(gtriPlacement.leader, false, state.view.model === 'klein'),
        class: 'annotation gtri-label-leader',
        'stroke-width': 0.3,
      },
      group
    );
  if (o.type !== 'rightAngleMarker')
    labelAt(
      measurementLabelPoint(o, d, state.view.model, false, true),
      measurementCustomLabel(o, d) ||
        (o.gtriName
          ? {
              text: gtriPlainMeasurement(o, d),
              tex: gtriPlacement?.wrapped ? gtriWrappedMeasurement(o, d) : gtriTexMeasurement(o, d),
            }
          : {
              text: annotationText(
                null,
                d.kind,
                d.value,
                state.decimals,
                null,
                state.angleUnit,
                labelDisplay(o)
              ).text,
              tex: annotationText(
                o,
                d.kind,
                d.value,
                state.decimals,
                annotationLabelsForMeasurement(o),
                state.angleUnit,
                labelDisplay(o)
              ).tex,
            }),
      true
    );
}
// A small circular arc at a vertex between the two tangents, as a polyline in disk coordinates (Euclidean arc around
// the vertex; the drawing is small, so this reads as an angle mark).
const DEFAULT_ANGLE_ARC_MM = 6;
function angleArcRadiusMm(o) {
  const raw = o.arcRadius === undefined ? state.styles.styles.measurement.arcRadius : o.arcRadius,
    n = typeof raw === 'number' ? raw : val(raw);
  return Number.isFinite(n) ? Math.max(2, Math.min(30, n)) : DEFAULT_ANGLE_ARC_MM;
}
function angleArc(at, tangents, radius = 0.2, order = null) {
  if (!at || !tangents || tangents.length < 2) return [];
  const u = H.unit(tangents[0]),
    v = H.unit(tangents[1]);
  const a0 = Math.atan2(u.y, u.x);
  let delta = Math.atan2(v.y, v.x) - a0;
  delta =
    order === 'ccw'
      ? ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      : Math.atan2(Math.sin(delta), Math.cos(delta));
  const n = Math.max(24, Math.ceil((Math.abs(delta) * 12) / Math.PI)),
    scale = radius;
  return [
    Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + (delta * i) / n;
      const q = H.C(at.x + scale * Math.cos(a), at.y + scale * Math.sin(a));
      return H.abs(q) > 0.999 ? H.scale(q, 0.999 / H.abs(q)) : q;
    }),
  ];
}
function usesRightAngleSquare(o, d) {
  return (
    d.kind === 'angle' && Math.abs(d.value - Math.PI / 2) <= 1e-9 && o.rightAngleMark !== 'arc'
  );
}
function rightAngleMarkerPath(at, tangents, radius, limit) {
  if (!at || !tangents || tangents.length < 2) return [];
  const leg = limit ?? (radius || 0.2) * 0.7,
    a = H.add(at, H.scale(H.unit(tangents[0]), leg)),
    b = H.add(a, H.scale(H.unit(tangents[1]), leg));
  return [a, b, H.add(at, H.scale(H.unit(tangents[1]), leg))];
}
function gtriRightAngleHidden(o, d) {
  const controller = o.groupId && objectById(o.groupId);
  return (
    controller?.type === 'gtri' &&
    controller.rightAngleMarks === false &&
    d.kind === 'angle' &&
    Math.abs(d.value - Math.PI / 2) <= 1e-9
  );
}
function angleDecorationPaths(d, mode, useSquare = false, hidden = false) {
  if (hidden) return [];
  if (useSquare) return [rightAngleMarkerPath(d.at, d.tangents, d.arcRadius, d.squareLegLimit)];
  const base = (d.arc || [])[0] || [];
  if (!base.length) return [];
  if (mode === 'arc2' || mode === 'arc3') {
    const count = mode === 'arc3' ? 3 : 2;
    return Array.from({ length: count }, (_, i) =>
      base.map((z) => H.add(d.at, H.scale(H.sub(z, d.at), 1 + 0.3 * i)))
    );
  }
  if (mode === 'tick1' || mode === 'tick2') {
    const positions = mode === 'tick2' ? [0.43, 0.57] : [0.5],
      len = (d.arcRadius || 0.2) * 0.28;
    return positions.map((f) => {
      const p = base[Math.round(f * (base.length - 1))],
        u = H.unit(H.sub(p, d.at));
      return [H.sub(p, H.scale(u, len)), H.add(p, H.scale(u, len))];
    });
  }
  return [base];
}
// Nine points beyond the arc's fixed radius, at its actual angular midpoint.
function angleLabelPoint(d, ratio = 1) {
  if (!d.at) return d.anchor;
  const branch = d.arc && d.arc.length ? d.arc[0] : [],
    mid = branch[Math.floor(branch.length / 2)];
  if (!mid) return d.anchor;
  const radial = H.unit(H.sub(mid, d.at)),
    gap = ((9 * 2.54) / 72 / 3) * ratio,
    outside = d.angleOrder === 'ccw' && d.value > Math.PI && d.value <= 2 * Math.PI,
    base = (d.arcRadius || 0.2) * (outside ? 1 : ratio) + gap;
  return H.add(d.at, H.scale(radial, base));
}
// A reflex label follows the bisector of its drawn sector, and its box extends away from the vertex. Only new
// counterclockwise reflex angles use this: all other measurements keep the historical west anchor and alignment.
function automaticReflexAngleLabelAnchor(o, d, point, vertex) {
  if (
    !vertex ||
    o.angleOrder !== 'ccw' ||
    o.labelOffset ||
    o.labelPosition ||
    !(d.kind === 'angle' && d.value > Math.PI && d.value <= 2 * Math.PI)
  )
    return null;
  const horizontal = point.x - vertex.x,
    vertical = point.y - vertex.y,
    norm = Math.hypot(horizontal, vertical);
  if (!Number.isFinite(norm) || !(norm > 0)) return null;
  const horizontalAnchor =
    horizontal > norm * 0.38 ? 'west' : horizontal < -norm * 0.38 ? 'east' : '';
  const verticalAnchor = vertical > norm * 0.38 ? 'south' : vertical < -norm * 0.38 ? 'north' : '';
  if (verticalAnchor && horizontalAnchor) return verticalAnchor + ' ' + horizontalAnchor;
  return verticalAnchor || horizontalAnchor || null;
}
function automaticReflexAngleLabelPlacement(o, d, point, vertex) {
  const anchor = automaticReflexAngleLabelAnchor(o, d, point, vertex);
  if (!anchor) return null;
  const right = anchor.includes('west'),
    left = anchor.includes('east'),
    down = anchor.startsWith('north'),
    up = anchor.startsWith('south');
  return {
    anchor,
    gapX: right ? 6 : left ? -6 : 0,
    gapY: down ? 6 : up ? -6 : 0,
    textAnchor: left ? 'end' : right ? 'start' : 'middle',
    baseline: down ? 'hanging' : up ? 'auto' : 'middle',
    translateX: left ? '-100%' : right ? '0' : '-50%',
    translateY: down ? '0' : up ? '-100%' : '-50%',
  };
}
// Default labels keep their paper size. Dragged labels carry {x,y} in the measurement's current Euclidean disk
// frame. The angle bisector turns with either arm; lengths use their segment; areas use their centroid's axes.
function defaultMeasurementLabelPoint(o, d, tex) {
  const gtri = gtriLabelPlacement(o, d, tex);
  if (gtri) return gtri;
  const ratio = tex ? 1 : (3 * 96) / 2.54 / state.view.scale;
  return d.kind === 'angle' ? angleLabelPoint(d, ratio) : offsetPast(o, d.anchor);
}
function measurementLabelFrame(o, d, automatic = false) {
  let origin = d.anchor || H.C(),
    u = H.C(1, 0);
  if (d.kind === 'angle' && d.at) {
    origin = d.at;
    const branch = (d.arc && d.arc[0]) || [];
    if (branch.length > 1) {
      if (automatic) {
        const mid = branch[Math.floor(branch.length / 2)];
        u = H.unit(H.sub(mid, d.at));
      } else {
        const a = H.unit(H.sub(branch[0], d.at)),
          b = H.unit(H.sub(branch[branch.length - 1], d.at));
        u = H.unit(H.add(a, b));
      }
      if (!(H.abs(u) > 0.5)) u = H.unit(H.sub(branch[0], d.at));
    }
  } else {
    let ends =
      d.segment ||
      d.perp ||
      (d.segments &&
        d.segments[0] && [d.segments[0][0], d.segments[0][d.segments[0].length - 1]]) ||
      (d.path && d.path.length > 1 && [d.path[0], d.path[d.path.length - 1]]);
    if (ends) u = H.unit(H.sub(ends[1], ends[0]));
  }
  if (!(H.abs(u) > 0.5)) u = H.C(1, 0);
  return { origin, u, v: H.perp(u) };
}
function measurementLabelOffsetFromPoint(o, d, p) {
  const f = measurementLabelFrame(o, d),
    q = H.sub(p, f.origin);
  return { x: H.dot(q, f.u), y: H.dot(q, f.v) };
}
const measurementLabelMetricsCache = new Map();
function measurementLabelTexForBox(o, d) {
  const custom = measurementCustomLabel(o, d);
  if (custom) return custom.tex;
  const labels = annotationLabelsForMeasurement(o),
    name = o.annotateName && labels ? texMeasurementName(d.kind, labels) + ' = ' : '',
    value =
      d.kind === 'angle'
        ? annotationText(
            null,
            d.kind,
            d.value,
            state.decimals,
            null,
            state.angleUnit,
            labelDisplay(o)
          ).body
        : labelDisplay(o) === 'exact'
          ? exactTex(d.value, state.decimals)
          : Number(d.value).toFixed(state.decimals);
  return tlabel(name, value);
}
function actualKatexLabelMetrics(source, font) {
  if (typeof document === 'undefined') return null;
  const key = source + '|' + font;
  if (measurementLabelMetricsCache.has(key)) return measurementLabelMetricsCache.get(key);
  const layer = $('labelLayer');
  if (!layer) return null;
  const div = document.createElement('div');
  div.className = 'tex-overlay';
  div.style.fontSize = font + 'px';
  div.style.visibility = 'hidden';
  applyKatex(div, { tex: source, color: '#000000' });
  layer.appendChild(div);
  const rect = div.getBoundingClientRect(),
    metrics = { width: rect.width + 4, height: rect.height + 2 };
  div.remove();
  measurementLabelMetricsCache.set(key, metrics);
  return metrics;
}
function measurementActualLabelMetrics(o, d, tex) {
  if (o.type !== 'measure' || o.gtriName) return null;
  return actualKatexLabelMetrics(
    measurementLabelTexForBox(o, d),
    (annotationPaint(o).labelSize || 12) *
      (tex ? 10 / 9 : 1) *
      (measurementExportPlacementScale !== null ? measurementExportFontScales.get(o) || 1 : 1)
  );
}
function ordinaryActualLabelMetrics(o, tex) {
  const source = texLabelTikz(o.label),
    wrapped = /^\\ensuremath\{([\s\S]*)\}$/.exec(source);
  return actualKatexLabelMetrics(wrapped ? wrapped[1] : source, 12 * (tex ? 10 / 9 : 1));
}
function estimatedLabelBox(o, d, p, tex, extra = 0) {
  const custom = measurementCustomLabel(o, d),
    labels = annotationLabelsForMeasurement(o),
    value = annotationText(
      null,
      d.kind,
      d.value,
      state.decimals,
      null,
      state.angleUnit,
      labelDisplay(o)
    ).text,
    text = o.gtriName
      ? o.gtriName
      : custom?.text ||
        (o.annotateName && labels ? measurementName(d.kind, labels) + ' = ' + value : value),
    font =
      o.style === 'measurement' || o.type === 'measure' ? annotationPaint(o).labelSize || 12 : 12,
    scale = state.view.scale,
    actual = measurementActualLabelMetrics(o, d, tex),
    w = actual ? actual.width / scale : (String(text).length * font * 0.38 + 4) / scale,
    h = actual ? actual.height / scale : (font * 1.35) / scale;
  return {
    x0: p.x - extra,
    x1: p.x + w + extra,
    y0: tex ? p.y - (font * 0.25) / scale - extra : p.y - h - extra,
    y1: tex ? p.y + h + extra : p.y + (font * 0.25) / scale + extra,
  };
}
function avoidDefaultLabelCollision(o, d, p, tex) {
  if (o.labelOffset || o.labelPosition) return p;
  // Rechecking the same earlier measurement multiplies exponentially with the number of labels.
  // Memoize only inside this top-level placement so scene edits and later renders start fresh.
  const collisionCache = new Map();
  const placeLabel = (o, d, p, tex) => {
    const key = o.id + ':' + tex + ':' + p.x + ',' + p.y;
    if (collisionCache.has(key)) return collisionCache.get(key);
    const scale = tex ? (3 * 96) / 2.54 : state.view.scale,
      scope = state.objects.filter(
        (x) => x.type === 'measure' && x.show && x.visible && layerOK(x)
      ),
      ownBox = estimatedLabelBox(o, d, p, tex),
      same = scope.filter((x) => {
        if (
          x.id === o.id ||
          state.objects.indexOf(x) >= state.objects.indexOf(o) ||
          x.labelOffset ||
          x.labelPosition ||
          measureData(x).kind === 'unsupported'
        )
          return false;
        const otherData = measureData(x),
          at = placeLabel(x, otherData, defaultMeasurementLabelPoint(x, otherData, tex), tex),
          box = estimatedLabelBox(x, otherData, at, tex);
        // Exact anchor sharing is only one case. Compact triangles also put separate vertices' boxes on
        // top of one another, so use the estimated painted extents rather than an anchor coincidence test.
        return !(
          ownBox.x1 <= box.x0 ||
          box.x1 <= ownBox.x0 ||
          ownBox.y1 <= box.y0 ||
          box.y1 <= ownBox.y0
        );
      });
    if (!same.length) {
      collisionCache.set(key, p);
      return p;
    }
    const sharedAnchor = same.some(
      (x) => H.abs(H.sub(defaultMeasurementLabelPoint(x, measureData(x), tex), p)) < 1e-8
    );
    if (!sharedAnchor) {
      // Nearby angle labels often have long generated names. A small vertical move separates the beta
      // triangle's 1.06/0.91 pair without pushing an entire figure hundreds of points sideways.
      const directions = [1, -1].map((direction) => {
        const distances = same.map((x) => {
          const data = measureData(x),
            at = placeLabel(x, data, defaultMeasurementLabelPoint(x, data, tex), tex),
            box = estimatedLabelBox(x, data, at, tex);
          return Math.max(0, direction > 0 ? box.y1 - ownBox.y0 : ownBox.y1 - box.y0);
        });
        return direction * (Math.max(...distances) + 6 / scale);
      });
      const shift = directions.reduce((best, value) =>
        Math.abs(value) < Math.abs(best) ? value : best
      );
      const result = H.C(p.x, p.y + shift);
      collisionCache.set(key, result);
      return result;
    }
    const width = Math.max(
      ...[o, ...same].map((x) => {
        const data = x === o ? d : measureData(x),
          at = x === o ? p : defaultMeasurementLabelPoint(x, data, tex);
        return estimatedLabelBox(x, data, at, tex).x1 - at.x;
      })
    );
    const result = H.C(p.x + same.length * (width + 6 / scale), p.y);
    collisionCache.set(key, result);
    return result;
  };
  return placeLabel(o, d, p, tex);
}
function measurementLabelPoint(o, d, model, tex, screen = false) {
  placePendingMeasurementLabels();
  const orbital =
    o.gtriName && !o.labelOffset && !o.labelPosition
      ? gtriLabelLayout(o, d, tex)?.placed.find((entry) => entry.label.key === o.partKey)
      : null;
  if (orbital?.orbital) return screen ? screenFromModel(orbital.p) : orbital.p;
  let p =
    o.gtriName || !o.labelPlacement
      ? defaultMeasurementLabelPoint(o, d, tex)
      : measurementPlacementPoint(o, d, model);
  if (!o.gtriName && !o.labelPlacement) p = avoidDefaultLabelCollision(o, d, p, tex);
  if (o.labelOffset) {
    const f = measurementLabelFrame(o, d);
    p = H.add(f.origin, H.add(H.scale(f.u, o.labelOffset.x), H.scale(f.v, o.labelOffset.y)));
  } else if (o.labelPosition) p = o.labelPosition;
  return screen ? toScreen(p) : modelPoint(p);
}
// ---- Text objects, page side: the inline editor, placement, and the panel/menu controls ----------------------
// Each text control edits one property of one object as a single undo step; the context menu edits the whole
// selection through the same functions.
