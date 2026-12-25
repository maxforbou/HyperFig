(function (root) {
  const {
    NAMES,
    PLAIN,
    CROSSED,
    engine,
    clamp,
    unit,
    K,
    pair,
    idealEnds,
    outline,
    candidates,
    figure,
    rightAngleMarks,
    diskCarrierTangent,
    placementGeoSamples,
    turn,
    segmentHitsBox,
    clearLabelAnchors,
    labelBox,
    boxesOverlap,
    pointSegmentDistance,
    segmentIntersection,
    pointSegmentDistanceSquared,
    boxSegmentDistance,
    boxSegmentPenetration,
    boxDistanceSquared,
    boxDistance,
    samplePath,
    boxOutsideUnitCircle,
    indexSampledPaths,
    boxEdgeToward,
    segmentsMeetBeyondOrigin,
    boundaryCentre,
    labelsAndOrder,
    placeLabelsUnbounded,
    orbitalPaperLayout,
    placeLabels,
  } = root.GTRIDiagram;
  function feature(k, name, type, point, extra = {}) {
    return {
      index: k < 3 ? k : k - 3,
      key: name,
      name,
      type,
      colour: type === 'side' ? '#1769aa' : 'var(--draw-accent)',
      ...extra,
    };
  }
  function tangent(f, k, end) {
    const q = f.points[k],
      other =
        end ||
        f.sides.flatMap((s) => (s.line === k ? [s.a, s.b] : [])).find((z) => z && pair(z, q));
    if (!other) return { x: 1, y: 0 };
    return unit(other.x - q.x, other.y - q.y);
  }
  function data(name, crossed = false, opts = {}) {
    const f = opts.figure || figure(name, crossed),
      types = [...name],
      corners = outline(f),
      points = corners.concat(
        f.points.filter(Boolean).map(K),
        f.feet.filter(Boolean).flatMap((x) => x.map((y) => K(y.point)))
      );
    let radius = 1.08;
    for (const q of points) radius = Math.max(radius, Math.hypot(q.x, q.y) * 1.05);
    radius = clamp(radius, 1.08, 1.6);
    const S = 70 / radius,
      T = (q) => ({ x: 80 + S * q.x, y: 80 - S * q.y }),
      features = [],
      marks = [],
      lines = [];
    for (let i = 0; i < 3; i++) {
      const [a, b] = idealEnds(f.normals[i]);
      lines.push({ a: T(a), b: T(b) });
    }
    const centroid = corners.length
      ? corners.reduce(
          (s, q) => ({ x: s.x + q.x / corners.length, y: s.y + q.y / corners.length }),
          { x: 0, y: 0 }
        )
      : { x: 0, y: 0 };
    for (let k = 0; k < 3; k++) {
      const name = NAMES[k],
        type = types[k];
      if (type === 'I') {
        const at = K(f.points[k]),
          t1 = tangent(f, k, f.sides.find((s) => s.line === k)?.a),
          t2 = tangent(f, k, f.sides.find((s) => s.line === k)?.b),
          a = Math.atan2(t1.y, t1.x),
          b = Math.atan2(t2.y, t2.x),
          delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
        const arc = Array.from({ length: 21 }, (_, j) => {
          const x = a + (delta * j) / 20;
          return { x: at.x + 0.095 * Math.cos(x), y: at.y + 0.095 * Math.sin(x) };
        }).map(T);
        const mid = arc[Math.floor(arc.length / 2)],
          dir = unit(mid.x - 80, mid.y - 80);
        features.push(
          feature(k, name, 'vertex', T(at), {
            location: 'angle',
            anchor: { x: mid.x + dir.x * 12, y: mid.y + dir.y * 12 },
            vertex: at,
          })
        );
        marks.push({ kind: 'path', feature: k, points: arc });
      } else if (type === 'A') {
        const q = K(f.points[k]),
          at = T(q),
          dir = unit(at.x - centroid.x, at.y - centroid.y);
        features.push(
          feature(k, name, 'vertex', at, {
            location: 'cusp',
            anchor: { x: at.x + dir.x * 13, y: at.y + dir.y * 13 },
          })
        );
        marks.push({ kind: 'cusp', feature: k, point: at });
      } else {
        const feet = f.feet[k].map((x) => K(x.point)),
          a = T(feet[0]),
          b = T(feet[1]),
          mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          dir = unit(mid.x - centroid.x, mid.y - centroid.y);
        features.push(
          feature(k, name, 'vertex', mid, {
            location: 'perpendicular',
            anchor: { x: mid.x + dir.x * 13, y: mid.y + dir.y * 13 },
          })
        );
        marks.push({ kind: 'perpendicular', feature: k, a, b });
      }
    }
    for (let i = 0; i < 3; i++) {
      const side = f.sides[i],
        a = side.a && K(side.a),
        b = side.b && K(side.b),
        mid = pair(a, b)
          ? T({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
          : T(K(side.geodesic ? side.geodesic.mid : side.a)),
        dir = unit(mid.x - centroid.x, mid.y - centroid.y),
        infinite = !pair(a, b);
      features.push(
        feature(i + 3, NAMES[i + 3], 'side', mid, {
          location: 'side',
          anchor: { x: mid.x + dir.x * 13, y: mid.y + dir.y * 13 },
          infinite,
          line: i,
        })
      );
      marks.push({ kind: 'side', feature: i + 3, a, b, infinite: a ? T(a) : null, line: lines[i] });
    }
    for (const f of features)
      f.anchor = { x: clamp(f.anchor.x, 9, 151), y: clamp(f.anchor.y, 11, 149) };
    const Kf = (q) => q && K(q),
      straight = (g) => ({ diameter: true, a: K(g.a), b: K(g.b) }),
      placementFigure = {
        ...f,
        crossed,
        points: f.points.map(Kf),
        sides: f.sides.map((side) => ({ ...side, a: Kf(side.a), b: Kf(side.b) })),
        geodesics: f.geodesics.map(straight),
        feet: f.feet.map(
          (feet) => feet && feet.map((foot) => ({ ...foot, point: Kf(foot.point) }))
        ),
        orthogeodesics: f.orthogeodesics.map((g) => g && straight(g)),
      },
      labelLayout = figureLabelPlacement(placementFigure, {
        scale: S,
        fontSize: 13,
        arcRadius: 0.095,
      });
    for (const feature of features) {
      const at = labelLayout.positions[feature.key],
        box = labelLayout.boxes[feature.key];
      if (!at) continue;
      feature.anchor = feature.location === 'angle' ? feature.vertex : T(at);
      feature.layoutBox = {
        x0: 80 + S * box.x0,
        x1: 80 + S * box.x1,
        y0: 80 - S * box.y1,
        y1: 80 - S * box.y0,
      };
    }
    clearLabelAnchors({ features, marks, lines, corners: corners.map(T) });
    return {
      pattern: name,
      crossed,
      types,
      f,
      corners: corners.map(T),
      lines,
      features,
      marks,
      rightMarks: rightAngleMarks(f).map((m) => ({ ...m, points: m.points.map((z) => T(K(z))) })),
    };
  }
  function figureLabelPlacement(f, options = {}) {
    const scale = options.scale || 280,
      font = options.fontSize || 13,
      specs = options.labels || {},
      labels = [],
      boundary = [],
      vertices = [];
    const dimension = (key) => {
      const text = options.texts?.[key] || key;
      return {
        width: (String(text).length * font * 0.38 + 2) / scale,
        height: (font * 1.35) / scale,
        gap: (0.6 * 96) / 2.54 / scale,
      };
    };
    for (let k = 0; k < 3; k++) {
      const key = NAMES[k],
        type = f.pattern[k],
        custom = specs[key] || {};
      if (type === 'I' && f.points[k]) {
        const at = f.points[k],
          rays = [];
        for (const side of f.sides) {
          const ends = [side.a, side.b],
            end = ends.findIndex((q) => q && Math.hypot(q.x - at.x, q.y - at.y) < 1e-8);
          if (end >= 0) rays.push(diskCarrierTangent(f.geodesics[side.line], at, ends[1 - end]));
        }
        if (rays.length === 2)
          labels.push({
            key,
            kind: 'angle',
            at,
            tangents: rays,
            arcRadius: options.arcRadius ?? 0.1,
            ...dimension(key),
            ...custom,
          });
      } else if (type === 'U' && f.feet[k]?.length === 2) {
        const a = f.feet[k][0].point,
          b = f.feet[k][1].point,
          path = placementGeoSamples(f.orthogeodesics[k], a, b);
        boundary.push(path);
        labels.push({ key, kind: 'length', path, ...dimension(key), ...custom });
      }
    }
    for (let i = 0; i < 3; i++) {
      const side = f.sides[i];
      if (!side.a || !side.b) continue;
      const path = placementGeoSamples(f.geodesics[side.line], side.a, side.b);
      boundary.push(path);
      vertices.push(side.a, side.b);
      const key = NAMES[i + 3],
        custom = specs[key] || {};
      labels.push({ key, kind: 'length', path, ...dimension(key), ...custom });
    }
    return placeLabels({
      crossed: !!inputCrossed(f),
      labels,
      boundary,
      vertices,
      centre: options.centre,
      bounded: options.bounded ?? false,
    });
  }
  function inputCrossed(f) {
    return !!f.crossed;
  }

  const fixed = (x) => Number(x.toFixed(2));
  const pt = (q) => `${fixed(q.x)},${fixed(q.y)}`;
  function svg(name, crossed = false, opts = {}) {
    const d = data(name, crossed, opts),
      colour = '#1769aa',
      out = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" role="img" aria-label="${crossed ? 'Crossed ' : ''}${name} labelled hyperbolic construction" data-gtri-diagram="${crossed ? '×' : ''}${name}">`,
        '<title>' + (crossed ? '×' : '') + name + ': vertex and side labels</title>',
      ];
    out.push(
      '<defs><clipPath id="gtri-panel-clip"><rect x="2" y="2" width="156" height="156"/></clipPath></defs><g clip-path="url(#gtri-panel-clip)">'
    );
    for (const l of d.lines)
      out.push(
        `<line x1="${fixed(l.a.x)}" y1="${fixed(l.a.y)}" x2="${fixed(l.b.x)}" y2="${fixed(l.b.y)}" stroke="currentColor" stroke-opacity=".34" stroke-width="1.1" fill="none"/>`
      );
    out.push('</g>');
    if (d.corners.length >= 3)
      out.push(
        `<polygon points="${d.corners.map(pt).join(' ')}" fill="var(--draw-accent)" fill-opacity=".1" stroke="var(--draw-accent)" stroke-width="1.2" fill-rule="nonzero"/>`
      );
    for (const m of d.rightMarks)
      out.push(
        `<path class="gtri-right-angle" data-right-angle="${m.key}" d="M${m.points.map(pt).join(' L')}" fill="none" stroke="var(--measure, #c65327)" stroke-width="1.1"/>`
      );
    for (const [i, f] of d.features.entries()) {
      out.push(
        `<g class="gtri-diagram-feature" data-gd-feature="${f.name}" data-gd-type="${f.type}" data-gd-index="${f.index}" style="--gd-color:${f.colour}">`
      );
      const m = d.marks[i];

      if (m.kind === 'path')
        out.push(
          `<path class="gtri-angle" d="M${m.points.map(pt).join(' L')}" fill="none" stroke="var(--gd-color)" stroke-width="1.3"/>`
        );
      if (m.kind === 'cusp')
        out.push(
          `<circle class="gtri-cusp" cx="${fixed(m.point.x)}" cy="${fixed(m.point.y)}" r="3.1" fill="var(--panel)" stroke="var(--gd-color)" stroke-width="1.5"/>`
        );
      if (m.kind === 'perpendicular')
        out.push(
          `<line class="gtri-perpendicular" x1="${fixed(m.a.x)}" y1="${fixed(m.a.y)}" x2="${fixed(m.b.x)}" y2="${fixed(m.b.y)}" stroke="var(--gd-color)" stroke-width="1.4" stroke-dasharray="4 2.7"/>`
        );
      if (m.kind === 'side' && pair(m.a, m.b))
        out.push(
          `<line class="gtri-side" x1="${fixed(m.a.x)}" y1="${fixed(m.a.y)}" x2="${fixed(m.b.x)}" y2="${fixed(m.b.y)}" stroke="var(--gd-color)" stroke-width="1.2"/>`
        );
      const source = f.name + (f.infinite ? '∞' : '');
      out.push(
        (root.HyperMathLabels
          ? root.HyperMathLabels.label({
              tex: root.HyperMathLabels.texName(source),
              text: source,
              x: fixed(f.anchor.x),
              y: fixed(f.anchor.y),
              className: 'gtri-feature-label',
              data: { 'gd-label': f.name },
              colour: 'var(--gd-color)',
              background: 'var(--panel)',
              centre: true,
            })
          : `<text class="gtri-feature-label" data-gd-label="${f.name}" x="${fixed(f.anchor.x)}" y="${fixed(f.anchor.y)}" text-anchor="middle" dominant-baseline="central" fill="var(--gd-color)" stroke="var(--panel)" stroke-width="1.1" paint-order="stroke" font-size="13">${source}</text>`) +
          '</g>'
      );
    }
    out.push('</svg>');
    return out.join('');
  }
  function bind(host, fields) {
    root.HyperMathLabels?.refresh(host);
    const result = new Map(fields.map((f) => [f.dataset.gdFeature, f]));
    const on = (name, active) => {
      host
        .querySelectorAll('[data-gd-feature]')
        .forEach((e) => e.classList.toggle('is-active', active && e.dataset.gdFeature === name));
      for (const [key, field] of result) {
        const activeOne = active && key === name;
        field.closest('label')?.classList.toggle('is-active', activeOne);
        if (activeOne) field.setAttribute('data-highlighted', 'true');
        else delete field.dataset.highlighted;
      }
      host.dataset.activeFeature = active ? name : '';
      root.HyperMathLabels?.refresh(host);
    };
    host.querySelectorAll('[data-gd-feature]').forEach((e) => {
      e.addEventListener('pointerenter', () => on(e.dataset.gdFeature, true));
      e.addEventListener('pointerleave', () => on('', false));
    });
    for (const [key, field] of result) {
      field.addEventListener('pointerenter', () => on(key, true));
      field.addEventListener('pointerleave', () => on('', false));
      field.addEventListener('focus', () => on(key, true));
      field.addEventListener('blur', () => on('', false));
    }
    return on;
  }
  Object.assign(root.GTRIDiagram, { data, figureLabelPlacement, svg, bind });
})(typeof window !== 'undefined' ? window : globalThis);
