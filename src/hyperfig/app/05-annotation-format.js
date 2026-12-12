// ==== ANNOTATION GEOMETRY (page only; the pure export block never needs the DOM) ====
// A polygon's outline the way the figure itself is drawn: every side is a geodesic segment, so an annotation of
// its area shades the region bounded by the geodesic sides (a straight chord would bulge past the drawn sides
// in the disk model). In Klein the same sampled points go straight through the chords; the upper half-plane
// maps them with the model change, as every other object is drawn.
function polygonGeodesicOutline(points, model) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    const seg = H.geodesicSegmentSamples(H.geodesicFromPoints(a, b), a, b, 24);
    for (let k = 0; k < seg.length - 1; k++) out.push(seg[k]);
  }
  const M =
    model === 'klein'
      ? (z) => H.klein(z)
      : model === 'band'
        ? (z) => H.band(z)
        : model === 'halfplane'
          ? (z) => H.uhp(z)
          : (z) => z;
  return out.map(M);
}
// ==== END ANNOTATION GEOMETRY ====
