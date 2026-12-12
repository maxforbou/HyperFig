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
function addPolygonVertexAngle(polygonId, pointId) {
  const polygon = objectById(polygonId),
    r = polygon && resolve(polygonId),
    point = pointId && resolve(pointId)?.point;
  if (!polygon || polygon.type !== 'polygon' || !r?.points?.length || !point)
    throw Error('Choose a polygon and one of its vertices.');
  const n = r.points.length,
    index = r.points.findIndex((v) => H.dist(v, point) < 1e-7);
  if (index < 0) throw Error('Choose a vertex of this polygon, not merely a point on a side.');
  const parents = [(index + n - 1) % n, index, (index + 1) % n].map((i) => polygon.parents[i]);
  return addMeasurement(parents, 'angle');
}

// The status bar's message is the last thing that happened; a hint about the next pick replaces it (the tool's own
// instruction is restored when the measurement completes).
