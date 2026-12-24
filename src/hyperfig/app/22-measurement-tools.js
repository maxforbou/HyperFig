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
