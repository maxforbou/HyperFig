function measurePlan() {
  const mode = $('measureMode').value;
  return mode;
}
function pendingDistance() {
  return (
    measurePlan() === 'auto' &&
    steps.length === 2 &&
    steps.every((id) => resolve(id)?.kind === 'point')
  );
}
function finishPendingDistance() {
  if (!pendingDistance()) return false;
  addMeasurement([...steps], 'auto');
  steps = [];
  pendingSegment = null;
  statusHint('Distance measured.');
  schedule();
  return true;
}
let measureAnglePolygonId = null;
function keepPolygonForNextAngle(polygonId) {
  measureAnglePolygonId = polygonId;
  statusHint(
    'Interior angle measured. Click another vertex, or click elsewhere to start a new angle.'
  );
  schedule();
}
function stopRepeatedPolygonAngle() {
  measureAnglePolygonId = null;
}
function resetMeasurementPicks() {
  steps = [];
  pendingSegment = null;
  stopRepeatedPolygonAngle();
}
function reconcileMeasurementPicks() {
  if (measureAnglePolygonId && objectById(measureAnglePolygonId)?.type !== 'polygon')
    stopRepeatedPolygonAngle();
  if (pendingSegment && !objectById(pendingSegment)) pendingSegment = null;
  if (steps.some((id) => !objectById(id))) steps = [];
}
function addPolygonVertexAngle(polygonId, pointId, options = {}) {
  const polygon = objectById(polygonId),
    r = polygon && resolve(polygonId),
    point = pointId && resolve(pointId)?.point;
  if (!polygon || polygon.type !== 'polygon' || !r?.points?.length || !point)
    throw Error('Choose a polygon and one of its vertices.');
  const n = r.points.length,
    explicitIndex = polygon.parents.indexOf(pointId),
    index =
      explicitIndex >= 0
        ? explicitIndex
        : r.points.findIndex((v) => {
            const distance = H.dist(v, point);
            return Number.isFinite(distance) && distance < 1e-7;
          });
  if (index < 0) throw Error('Choose a vertex of this polygon, not merely a point on a side.');
  const parents = [(index + n - 1) % n, index, (index + 1) % n].map((i) => polygon.parents[i]),
    measurement = addMeasurement(parents, 'angle', {
      polygonId,
      angleOrder: 'interior',
      ...options,
    });
  if (measurement) keepPolygonForNextAngle(polygonId);
  return measurement;
}

function measureAllPolygonAngles(polygonId) {
  const polygon = objectById(polygonId),
    r = polygon && resolve(polygonId);
  if (!polygon || polygon.type !== 'polygon' || !r?.points?.length) return false;
  const before = snapshot(),
    made = [],
    oldSetting = appSettings.showNewMeasurements;
  appSettings.showNewMeasurements = true;
  for (let i = 0; i < r.points.length; i++) {
    const measurement = addPolygonVertexAngle(polygonId, polygon.parents[i], {
      angleOrder: 'interior',
    });
    if (measurement) made.push(measurement.id);
  }
  appSettings.showNewMeasurements = oldSetting;
  if (before !== snapshot()) commit(before);
  if (made.length !== r.points.length) return false;
  selected = new Set(made);
  stopRepeatedPolygonAngle();
  message(`Showing all ${made.length} interior angles.`);
  schedule();
  return true;
}

// The status bar's message is the last thing that happened; a hint about the next pick replaces it (the tool's own
// instruction is restored when the measurement completes).

function measureClick(ev) {
  reconcileMeasurementPicks();
  if (measureAnglePolygonId && measurePlan() === 'angle') {
    const polygon = objectById(measureAnglePolygonId),
      // The polygon's broad SVG hit path covers its vertices, so use the geometric point priority instead.
      vertexId = polygonVertexAtEvent(polygon, ev);
    if (vertexId) {
      if (addPolygonVertexAngle(polygon.id, vertexId)) {
        keepPolygonForNextAngle(polygon.id);
        return;
      }
    }
    const picked = pickFromEvent(ev),
      point = objectById(picked.id);
    if (!point) {
      steps = [];
      stopRepeatedPolygonAngle();
      return message('Choose a new polygon or a point for a new angle.');
    }
    if (point.type !== 'point')
      return message(
        'Choose a vertex of this polygon, or click elsewhere to start a new angle.',
        true
      );
    if (addPolygonVertexAngle(polygon.id, picked.id)) {
      keepPolygonForNextAngle(polygon.id);
      return;
    }
  }
  const picked = pickFromEvent(ev);
  // A measurement value is draggable in Select mode, but it is not itself measurable.
  // If it covers a defining point, Measure must still be able to choose that point.
  if (objectById(picked.id)?.type === 'measure') {
    const candidates = pickCandidatesAtScreenPoint(picked.p),
      pointId = candidates.find((id) => objectById(id)?.type === 'point'),
      curveId = candidates.find((id) => objectById(id)?.type !== 'measure' && resolve(id)?.geo);
    if (pointId) picked.id = pointId;
    else if (curveId) picked.id = curveId;
  }
  const id = picked.id;
  const o = objectById(id);
  if (!o) return message('Choose an object for measurement.', true);
  const mode = measurePlan(),
    kindOf = (x) => {
      const r = resolve(x);
      if (!r || r.kind === 'error') return 'error';
      if (r.kind === 'point') return 'point';
      if (r.kind === 'polygon') return 'polygon';
      if (r.kind === 'geodesic') return 'geodesic';
      if (r.geo || r.circle || r.hypercycle || r.horocycle || r.kind === 'commonPerp')
        return 'curve';
      return 'other';
    };
  const kind = kindOf(id);
  const reset = (msg) => {
    if (msg) message(msg, true);
    steps = [];
    schedule();
  };
  if (mode === 'length') {
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Length: choose a segment (a geodesic) to measure.');
    addMeasurement([id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'area') {
    if (kind !== 'polygon') return reset('Area: choose a polygon.');
    addMeasurement([id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'angle') {
    if (!steps.length) {
      if (kind === 'polygon') {
        steps.push(id);
        statusHint('Choose a vertex of this polygon.');
        return;
      }
      if (kind !== 'point')
        return reset(
          'Angle: choose a point on one ray, the vertex, then a point on the other ray. Or choose a polygon.'
        );
      steps.push(id);
      statusHint(
        'Choose the vertex, then a point on the other ray or two curves, counterclockwise from the first choice.'
      );
      return;
    }
    if (steps.length === 1 && objectById(steps[0])?.type === 'polygon') {
      if (kind !== 'point') {
        steps = [];
        stopRepeatedPolygonAngle();
        return reset('Choose the polygon vertex whose interior angle you want.');
      }
      addPolygonVertexAngle(steps[0], id);
      steps = [];
      return;
    }
    if (kind === 'polygon') {
      addPolygonVertexAngle(id, steps[0]);
      steps = [];
      return;
    }
    if (kind === 'point') {
      steps.push(id);
      if (steps.length === 2 && steps.every((id) => resolve(id).kind === 'point')) {
        statusHint(
          'Choose a point on the other ray to complete the angle counterclockwise from the first choice.'
        );
        return;
      }
      addMeasurement([...steps], 'angle');
      steps = [];
      statusHint('Angle measured.');
      schedule();
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Angle: choose the other point, or two curves through the vertex.');
    if (steps.length === 2 && steps.every((id) => resolve(id)?.kind === 'point'))
      return reset('Choose a point on the other ray, not a curve.');
    if (steps.length === 1 && objectById(steps[0])?.type === 'point') {
      steps.push(id);
      statusHint(
        'Choose the second curve through the vertex, counterclockwise from the first choice.'
      );
      schedule();
      return;
    }
    steps.push(id);
    addMeasurement([...steps], 'angle');
    steps = [];
    statusHint('Angle measured.');
    schedule();
    return;
  }
  if (mode === 'pointGeo') {
    if (!steps.length) {
      if (kind !== 'point') return reset('Point to geodesic: choose the point first.');
      statusHint('Now choose the geodesic.');
      steps.push(id);
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Point to geodesic: now choose a geodesic.');
    addMeasurement([steps[0], id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (mode === 'geoGeo') {
    if (!steps.length) {
      if (kind !== 'geodesic' && kind !== 'curve')
        return reset('Geodesic to geodesic: choose the first geodesic.');
      statusHint('Now choose the second geodesic.');
      steps.push(id);
      return;
    }
    if (kind !== 'geodesic' && kind !== 'curve')
      return reset('Geodesic to geodesic: now choose the second geodesic.');
    addMeasurement([steps[0], id], mode);
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  // automatic: two points -> their distance; a polygon -> area, perimeter and angle sum; two curves through a
  // chosen vertex -> their angle; two geodesics -> their angle or distance; a point and a geodesic -> their distance.
  // A click on the figure's fill or edge is already turned into the polygon above; a point pick is a point.
  if (kind === 'polygon') {
    // picking the same polygon again (or a polygon it already measured) must not make a second identical measurement
    const same = state.objects.find(
      (x) => x.type === 'measure' && x.parents.length === 1 && x.parents[0] === id
    );
    if (same) {
      selected = new Set([same.id]);
      showTab('measurements');
      steps = [];
      statusHint('That polygon is already measured: its row is selected.');
      schedule();
      return;
    }
    addMeasurement([id], 'auto');
    steps = [];
    statusHint('Measured.');
    schedule();
    return;
  }
  if (kind === 'point') {
    if (!steps.length) {
      statusHint('Point A chosen: choose a second point for the distance.');
      steps.push(id);
      return;
    }
    const first = objectById(steps[0]),
      firstKind = first && kindOf(first.id);
    if (firstKind === 'point') {
      steps.push(id);
      if (steps.length === 2) {
        statusHint(
          'Click a third point for the angle at the second, or press Enter for the distance'
        );
        schedule();
        return;
      }
      addMeasurement([...steps], 'angle');
      steps = [];
      statusHint('Angle measured.');
      schedule();
      return;
    }
    if (firstKind === 'geodesic' || firstKind === 'curve') {
      addMeasurement([steps[0], id], 'auto');
      steps = [];
      statusHint('Measured.');
      schedule();
      return;
    }
    return reset('Choose a second point for the distance, or a geodesic for the angle.');
  }
  if (kind === 'geodesic' || kind === 'curve') {
    // Nothing picked yet: this click may be the start of an angle or distance, or the segment's own length. The
    // next click decides; a second click on the same segment measures it.
    if (!steps.length) {
      pendingSegment = id;
      const noun = objectById(id)?.type === 'segment' ? 'Segment' : 'Geodesic';
      statusHint(
        `${noun} chosen: click another geodesic for the angle or distance, or it again for its length.`
      );
      steps.push(id);
      return;
    }
    if (steps.length === 1 && steps[0] === id) {
      addMeasurement([id], 'auto');
      steps = [];
      pendingSegment = null;
      statusHint('Length measured.');
      schedule();
      return;
    }
    const first = objectById(steps[0]),
      firstKind = first && kindOf(first.id);
    if (firstKind === 'point') {
      addMeasurement([steps[0], id], 'auto');
      steps = [];
      statusHint('Distance measured.');
      schedule();
      return;
    }
    if (firstKind !== 'geodesic' && firstKind !== 'curve')
      return reset('That first object cannot be measured with a geodesic.');
    // a geodesic and a point on it: the angle there; two geodesics: their angle if they meet, else the distance
    const a = resolve(steps[0]),
      b = resolve(id);
    // They meet -> the angle at the meeting point; disjoint -> the distance (section 5).
    const meet = a.geo && b.geo ? H.commonPerpendicular(a.geo, b.geo).kind : null;
    addMeasurement([steps[0], id], meet === 'intersecting' ? 'angle' : 'auto');
    steps = [];
    pendingSegment = null;
    statusHint('Measured.');
    schedule();
    return;
  }
  reset(
    'This selection cannot be measured: two points (distance), a segment (length), a polygon (area), a point and a geodesic, or two geodesics.'
  );
}
// A measure whose parents exist as objects but cannot be measured together reports that, rather than failing with a
// property error half way through the arithmetic.
// What the figure shows for a measurement: its annotation when shown, nothing when hidden.
function measureResult(o) {
  if (o.type === 'measure' && !o.show) return null;
  const d = measureData(o);
  if (d.kind === 'unsupported')
    return { kind: 'measure', text: 'Measure: unsupported selection', point: H.C(0, 0) };
  // `text` (plain, as the rows show it) is what an export writes; the figure's typeset form comes from `tex`
  return {
    kind: 'measure',
    text: o.annotateName
      ? measureText(o, d)
      : annotationText(
          null,
          d.kind,
          d.value,
          state.decimals,
          null,
          state.angleUnit,
          labelDisplay(o)
        ).text || fmt(d.value),
    tex: annotationText(
      o,
      d.kind,
      d.value,
      state.decimals,
      annotationLabelsForMeasurement(o),
      state.angleUnit,
      labelDisplay(o)
    ).tex,
    point: d.anchor || H.C(),
    data: d,
  };
}
