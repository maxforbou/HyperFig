function objectNumber(x) {
  return typeof x === 'number' ? x : val(x);
}
function transformFunction(o) {
  if (o.isometryId || (o.parents[1] && objectById(o.parents[1])?.type === 'isometry')) {
    const id = o.isometryId || o.parents[1],
      t = resolve(id).transform,
      n = o.power || 1;
    return (z) => ISO.apply(ISO.power(t, n), z);
  }
  if (o.mode === 'reflect') {
    const g = resolve(o.parents[1]).geo;
    return (z) => H.reflectPoint(z, g);
  }
  if (o.mode === 'rotate') {
    const a = resolve(o.parents[1]).point,
      t = val(o.angle);
    return (z) => H.rotatePoint(z, a, t);
  }
  const reference = resolve(o.parents[1]),
    g = reference.directedGeo || reference.geo,
    d = val(o.distance);
  return (z) => H.translatePoint(z, g, d);
}
function transformResult(r, tr) {
  if (!r) return null;
  if (r.kind === 'arc' || r.kind === 'segment' || r.kind === 'ray')
    return {
      ...r,
      points: r.points.map(tr),
      from: r.from && tr(r.from),
      to: r.to && tr(r.to),
      geo: r.geo && transformResult({ geo: r.geo }, tr).geo,
    };
  if (r.kind === 'measure') {
    const d = r.data || {};
    return {
      ...r,
      point: tr(r.point),
      data: {
        ...d,
        path: d.path && d.path.map(tr),
        arc: d.arc && d.arc.map((branch) => branch.map(tr)),
        segment: d.segment && d.segment.map(tr),
        perp: d.perp && d.perp.map(tr),
        segments: d.segments && d.segments.map((s) => s.map(tr)),
        points: d.points && d.points.map(tr),
        anchor: d.anchor && tr(d.anchor),
        at: d.at && tr(d.at),
      },
    };
  }
  if (r.kind === 'commonPerp') {
    const q = r.geodesic && transformResult({ geo: r.geodesic }, tr).geo;
    return { ...r, geodesic: q, feet: r.feet && r.feet.map(tr) };
  }
  if (r.tiling)
    return {
      ...r,
      tiling: {
        ...r.tiling,
        triangles: r.tiling.triangles.map((t) => ({
          ...t,
          points: t.points.map(tr),
          center: t.center && tr(t.center),
        })),
        polygons: r.tiling.polygons.map((t) => ({
          ...t,
          points: t.points.map(tr),
          center: t.center && tr(t.center),
        })),
      },
    };
  if (r.tessellation)
    return {
      ...r,
      tessellation: {
        ...r.tessellation,
        polygons: r.tessellation.polygons.map((poly) => poly.map(tr)),
      },
    };
  if (r.point) return { ...r, point: tr(r.point) };
  if (r.geo) {
    const g = r.geo,
      a = tr(g.endpoints[0]),
      b = tr(g.endpoints[1]);
    return {
      ...r,
      geo: H.geodesicFromPoints(a, b),
      ...(r.directedGeo
        ? {
            directedGeo: H.geodesicFromPoints(
              tr(r.directedGeo.endpoints[0]),
              tr(r.directedGeo.endpoints[1])
            ),
          }
        : {}),
      from: r.from && tr(r.from),
      to: r.to && tr(r.to),
    };
  }
  if (r.points) return { ...r, points: r.points.map(tr) };
  if (r.kind === 'circle' && r.center && Number.isFinite(r.radius)) {
    // Hyperbolic isometries map the hyperbolic centre and preserve every radius.
    // Avoid reconstructing a circle through three nearby chart-space samples:
    // even an ordinary quarter-circle can make that fit very ill-conditioned.
    const center = tr(r.center);
    return { ...r, center, circle: H.hyperbolicCircle(center, r.radius) };
  }
  if (r.circle) {
    const e = r.circle,
      a = tr(H.add(e.center, H.C(e.radius, 0))),
      b = tr(H.add(e.center, H.C(0, e.radius))),
      c = tr(H.sub(e.center, H.C(e.radius, 0))),
      cc = H.circumcircle(a, b, c);
    return { ...r, kind: 'path', points: H.sampleCircle(cc.center, cc.radius) };
  }
  const branches = samplesFor(r);
  if (branches.length) return { ...r, kind: 'paths', branches: branches.map((s) => s.map(tr)) };
  return r;
}
function primeLabel(label, n = 1) {
  if (!label) return '';
  const marks = ['', '′', '″', '‴'];
  return label + (n <= 3 ? marks[n] : '_' + n);
}
function transformedObjectNoun(type) {
  return (
    {
      gtri: 'generalized triangle',
      group: 'group',
      isometry: 'saved isometry',
      measure: 'measurement',
      tessellation: 'regular tiling',
      triangleTiling: 'triangle tiling',
      wrappedGeodesic: 'wrapped geodesic',
    }[type] ||
    type ||
    'object'
  );
}
function transformedDisplayName(object) {
  const image =
      object.type === 'image'
        ? object
        : object.type === 'group' && object.sourceGroup
          ? object.parents.map(objectById).find((o) => o?.type === 'image')
          : null,
    base =
      object.label ||
      (object.figureKind
        ? figureName(object.figureKind)
        : image
          ? transformedObjectNoun(image.sourceType)
          : isoObjectName(object));
  if (!image) return base;
  const power = Math.max(1, Math.floor(Number(image.power) || 1)),
    isoId =
      image.isometryId || (objectById(image.parents[1])?.type === 'isometry' && image.parents[1]);
  if (isoId) {
    const iso = objectById(isoId),
      superscript = String(power).replace(/\d/g, (digit) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(digit)]);
    return `${base} — ${iso?.label || 'saved isometry'}${power === 1 ? '' : superscript}`;
  }
  const reference = objectById(image.parents[1]),
    article = reference?.type === 'point' ? 'a point' : 'a geodesic',
    quantity = (expr) => String(val(expr));
  if (image.mode === 'reflect')
    return `${base} — reflection in ${reference?.label || 'the geodesic'}`;
  if (image.mode === 'rotate') {
    const angle = val(image.angle),
      unit = state.angleUnit === 'radians' && exactPiFraction(angle) ? 'pi' : state.angleUnit;
    return `${base} — rotation about ${reference?.label || article} by ${formatAngle(angle, state.decimals, unit).text}`;
  }
  if (image.mode === 'translate')
    return `${base} — translation along ${reference?.label || article} by ${quantity(image.distance)}`;
  return base;
}
function linkedImage(src, isoId, n) {
  return newObject('image', {
    parents: [src.id, isoId],
    isometryId: isoId,
    power: n,
    // Preserve the semantic source through repeated copy-of-copy transforms.
    sourceType: src.sourceType || src.type,
    label: primeLabel(src.label, n),
    style: src.style,
    override: src.override ? JSON.parse(JSON.stringify(src.override)) : undefined,
    visible: src.visible,
    layer: src.layer,
    show: src.show,
    annotateName: src.annotateName,
    gtriName: src.gtriName,
    gtriValue: src.gtriValue,
  });
}
function transformationTarget(id) {
  const object = objectById(id);
  if (!object || (figureEditingGroup && figureEditingMember(id))) return id;
  return outermostGroupRoots([id])[0] || id;
}
function applySourceIds(ids) {
  const out = [],
    units = figureEditingGroup
      ? ids.flatMap((id) => (figureEditingMember(id) ? [id] : selectionUnits([id])))
      : selectionUnits(ids);
  for (const id of units) {
    const o = objectById(id);
    if (!o || o.type === 'isometry') continue;
    if (o.type === 'gtri') {
      for (const child of state.objects) if (child.groupId === o.id) out.push(child.id);
    } else out.push(id);
  }
  return [...new Set(out)];
}
function copyTransformedSources(sources, groupRoots, makeImage, groupMetadata = {}) {
  const made = [],
    imageIdBySource = new Map(),
    childrenByGroup = new Map(groupRoots.map((g) => [g.id, []]));
  for (const src of sources) {
    const image = makeImage(src);
    made.push(image.id);
    imageIdBySource.set(src.id, image.id);
    const root = groupRoots.find((g) => groupDescendants(g.id).has(src.id));
    if (root) childrenByGroup.get(root.id).push(image.id);
  }
  for (const root of groupRoots) {
    const children = childrenByGroup.get(root.id);
    if (!children.length) continue;
    const imageGroup = newObject('group', {
      parents: children,
      label: primeLabel(root.label, groupMetadata.power || 1),
      style: root.style,
      visible: root.visible,
      layer: root.layer,
      figureKind: root.figureKind,
      figureSize: root.figureSize,
      figureCentre: imageIdBySource.get(root.figureCentre),
      figureOrientation: root.figureOrientation
        ?.map((id) => imageIdBySource.get(id))
        .filter(Boolean),
      sourceGroup: root.id,
      ...groupMetadata,
    });
    made.push(imageGroup.id);
  }
  return made;
}
function applyDirectSelection(ids, mode, referenceId, properties = {}) {
  ids = ids.map(transformationTarget);
  const before = snapshot(),
    sources = applySourceIds(ids).map(objectById).filter(Boolean),
    groupRoots = selectionTopUnits(ids)
      .map(objectById)
      .filter((o) => o?.type === 'group' && !(figureEditingGroup && figureEditingMember(o.id)));
  const made = copyTransformedSources(
    sources,
    groupRoots,
    (src) => {
      const image = linkedImage(src, null, 1);
      image.parents = [src.id, referenceId];
      image.mode = mode;
      delete image.isometryId;
      delete image.power;
      Object.assign(image, properties);
      return image;
    },
    {}
  );
  selected = new Set(made);
  commit(before);
  return objectById(made.at(-1));
}
function applySelection(ids, isoId, action = 'copy', copies = 1, before = snapshot()) {
  copies = Math.max(1, Math.floor(Number(copies) || 1));
  if (action !== 'move') action = 'copy';
  ids = ids.map(transformationTarget);
  const sources = applySourceIds(ids).map(objectById).filter(Boolean);
  if (!sources.length) throw Error('Select at least one drawable object');
  const made = [],
    groupRoots = selectionTopUnits(ids)
      .map(objectById)
      .filter((o) => o?.type === 'group' && !(figureEditingGroup && figureEditingMember(o.id)));
  if (action === 'copy')
    for (let n = 1; n <= copies; n++)
      made.push(
        ...copyTransformedSources(sources, groupRoots, (src) => linkedImage(src, isoId, n), {
          isometryId: isoId,
          power: n,
        })
      );
  else {
    const constrained = [];
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i],
        free =
          (src.type === 'point' && !src.parents.length && !src.groupId) ||
          (src.type === 'text' && !src.parents.length && !src.pin);
      if (!free) {
        constrained.push(src.label || src.id);
        continue;
      }
      const transformed = ISO.apply(
        ISO.power(resolve(isoId).transform, copies),
        resolve(src.id).point
      );
      src.x = numberExpr(transformed.x);
      src.y = numberExpr(transformed.y);
      made.push(src.id);
    }
    if (constrained.length)
      message(
        'Move changed free objects only; constrained objects were left alone: ' +
          constrained.join(', '),
        true
      );
  }
  selected = new Set(made);
  commit(before);
  if (action === 'copy')
    message(
      `${made.length} linked image${made.length === 1 ? '' : 's'} created (${copies} ${copies === 1 ? 'copy' : 'copies'}).`
    );
  return made;
}
function detachImages(ids, before = snapshot(), record = true) {
  const images = ids.map(objectById).filter((o) => o && o.type === 'image');
  if (!images.length) throw Error('Select linked images to detach');
  const made = [];
  for (const image of images) {
    const r = resolve(image.id),
      common = {
        parents: [],
        label: image.label,
        style: image.style,
        override: image.override ? JSON.parse(JSON.stringify(image.override)) : undefined,
        visible: image.visible,
        layer: image.layer,
        show: image.show,
        annotateName: image.annotateName,
        gtriName: image.gtriName,
        gtriValue: image.gtriValue,
      };
    let o;
    if (r.kind === 'point')
      o = newObject('point', {
        ...common,
        staticPoint: r.point,
        x: numberExpr(r.point.x),
        y: numberExpr(r.point.y),
        ideal: image.ideal,
      });
    else if (r.kind === 'geodesic') o = newObject('geodesic', { ...common, staticGeo: r.geo });
    else o = newObject('freeGeometry', { ...common, staticResult: JSON.parse(JSON.stringify(r)) });
    made.push(o.id);
  }
  selected = new Set(made);
  if (record) {
    commit(before);
    message(
      `${made.length} image${made.length === 1 ? '' : 's'} detached: independent geometry, no isometry link.`
    );
  }
  return made;
}
// ---- Round 63: step-built saved isometries, their panel, selector and selection-only previews. ----
