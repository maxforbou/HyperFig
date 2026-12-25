// ---- Measurements: the panel, their live values, and their annotations on the figure ----
// A measured value and everything needed to annotate it, from the parents' resolutions.
function measureData(o) {
  if (o.type === 'image' && o.sourceType === 'measure') return resolve(o.id).data;
  const rs = o.parents.map((id, i) =>
    o.staticPoints?.[i] ? { kind: 'point', point: o.staticPoints[i] } : resolve(id)
  );
  const kind = measureKind(rs, o.mode || 'auto');
  const labels = o.parents.map((id, index) => measureLabelOf(id, o, index));
  const out = { kind, labels, value: null, detail: null };
  if (kind === 'distance' || kind === 'pointGeo') {
    const p = rs.find((r) => r.point),
      q = rs.find((r) => !r.point);
    if (q && q.geo) {
      const d = H.pointToGeodesic(p.point, q.geo);
      out.value = d.distance;
      out.perp = [p.point, d.foot];
      out.anchor = H.lerp(p.point, d.foot, 0.5);
    } else if (kind === 'distance' && rs[0].point && rs[1].point) {
      out.value = H.dist(rs[0].point, rs[1].point);
      out.segment = [rs[0].point, rs[1].point];
      out.anchor = centroid([rs[0].point, rs[1].point]);
    } else out.kind = 'unsupported';
  } else if (
    kind === 'geoGeo' ||
    (kind === 'distance' && rs.length === 2 && rs.every((r) => r && r.geo))
  ) {
    const cp = H.commonPerpendicular(rs[0].geo, rs[1].geo);
    out.value = cp.distance;
    if (cp.geodesic) {
      out.segments = [H.geodesicSegmentSamples(cp.geodesic, cp.feet[0], cp.feet[1], 24)];
      out.anchor = H.lerp(cp.feet[0], cp.feet[1], 0.5);
      out.note = 'no common perpendicular (' + cp.kind + ')';
    } else {
      out.note = 'no common perpendicular (' + cp.kind + ')';
      out.anchor = H.C();
    }
  } else if (kind === 'angle') {
    let v = null,
      at = null;
    if (rs.length === 3 && rs.every((r) => r.point)) {
      const toward0 = rs[0].point,
        at0 = rs[1].point,
        toward1 = rs[2].point,
        g0 = H.geodesicFromPoints(at0, toward0),
        g1 = H.geodesicFromPoints(at0, toward1),
        t0 = H.tangentAt(g0, at0, toward0),
        t1 = H.tangentAt(g1, at0, toward1),
        a = H.dot(t0, t1) / (H.abs(t0) * H.abs(t1));
      v = Math.abs(Math.atan2(H.cross(t0, t1), a));
      at = at0;
      out.tangents = [t0, t1];
    } else if (rs.length === 3) {
      const at0 = rs.find((r) => r.point).point,
        curves = rs.filter((r) => !r.point),
        ts = curves.map((r) => curveTangent(r, at0));
      v = Math.abs(
        Math.atan2(H.cross(ts[0], ts[1]), H.dot(ts[0], ts[1]) / (H.abs(ts[0]) * H.abs(ts[1])))
      );
      at = at0;
    } else {
      const x = H.geodesicIntersection(rs[0].geo, rs[1].geo);
      // meet inside the disk (the centre counts)
      if (x && !(H.abs(x) > 1 - 1e-7)) {
        const ts = exactAngleTangents(rs, x);
        v = Math.abs(
          Math.atan2(H.cross(ts[0], ts[1]), H.dot(ts[0], ts[1]) / (H.abs(ts[0]) * H.abs(ts[1])))
        );
        at = x;
      }
    }
    if (v === null) out.kind = 'unsupported';
    else {
      out.value = v;
      out.at = at;
      out.anchor = at;
      if (!rs.every((r) => r.point))
        out.tangents = exactAngleTangents(
          rs.filter((r) => r.geo),
          at
        );
      out.tangents = gtriAngleTangents(o, at, out.tangents);
      let effectiveAngleOrder = o.angleOrder;
      if (o.angleOrder === 'interior' && o.polygonId) {
        const polygon = objectById(o.polygonId),
          index = polygon?.parents.indexOf(o.parents[1]);
        if (polygon && index >= 0) {
          const value = H.polygonAngles(resolve(o.polygonId).points)[index];
          out.value = value;
          if (value > Math.PI) {
            const [t0, t1] = out.tangents,
              rotation = Math.atan2(H.cross(t0, t1), H.dot(t0, t1));
            effectiveAngleOrder = 'ccw';
            if (rotation > 0) out.tangents = [t1, t0];
          }
        }
      }
      if (effectiveAngleOrder === 'ccw') {
        const [t0, t1] = out.tangents,
          rotation = Math.atan2(H.cross(t0, t1), H.dot(t0, t1));
        out.value = rotation < 0 ? rotation + 2 * Math.PI : rotation;
      }
      out.angleOrder = effectiveAngleOrder || null;
      out.arcRadiusMm = angleArcRadiusMm(o);
      out.arcRadius = out.arcRadiusMm / 30;
      out.arc = angleArc(at, out.tangents, out.arcRadius, out.angleOrder);
    }
  } else if (kind === 'area') {
    const v = rs[0].points;
    out.value = H.polygonArea(v);
    out.perimeter = H.polygonPerimeter(v);
    out.sum = H.polygonAngles(v).reduce((a, b) => a + b, 0);
    out.anchor = v.some((q) => H.abs(q) >= 1 - 1e-7)
      ? H.fromKlein(centroid(v.map((q) => H.klein(q))))
      : centroid(v);
    out.points = v;
  } else if (kind === 'length') {
    const r = rs[0],
      a = r.from || (r.geo && r.geo.endpoints[0]),
      b = r.to || (r.geo && r.geo.endpoints[1]);
    if (r.kind === 'arc' && r.arcCircle) {
      if (r.arcKind === 'circle') {
        const centre = r.arcCarrier.center,
          a = H.mobiusMinus(r.from, centre),
          b = H.mobiusMinus(r.to, centre),
          alpha = Math.atan2(a.y, a.x),
          beta = Math.atan2(b.y, b.x);
        let delta = Math.atan2(Math.sin(beta - alpha), Math.cos(beta - alpha));
        if (r.arcRadius < 0 && delta > 0) delta -= 2 * Math.PI;
        if (r.arcRadius > 0 && delta < 0) delta += 2 * Math.PI;
        out.value = Math.sinh(r.arcCarrier.radius) * Math.abs(delta);
      } else if (r.arcKind === 'hypercycle') {
        const footA = H.pointToGeodesic(r.from, r.arcAxis).foot,
          footB = H.pointToGeodesic(r.to, r.arcAxis).foot;
        out.value = Math.cosh(r.arcCarrier.distance) * H.dist(footA, footB);
      } else if (r.arcKind === 'horocycle') {
        const xi = r.arcCarrier.horocycle.xi,
          wa = H.uhp(H.mul(H.conj(xi), r.from)),
          wb = H.uhp(H.mul(H.conj(xi), r.to));
        out.value = Math.abs(wa.x - wb.x) / wa.y;
      }
      out.path = r.points;
      out.anchor = r.points[Math.floor(r.points.length / 2)];
    } else if (r.kind === 'ray') {
      out.value = Infinity;
      out.segment = [r.from, r.to];
      out.anchor = centroid([r.from, r.to]);
      out.path = r.points;
    } else if (r.geo && a && b) {
      out.value = H.dist(a, b);
      out.segment = [a, b];
      out.anchor = centroid([a, b]);
      out.path = H.geodesicSegmentSamples(r.geo, a, b, 24);
    } else if (r.points) {
      out.value = r.points.slice(1).reduce((sum, point, i) => sum + H.dist(r.points[i], point), 0);
      out.path = r.points;
      out.anchor = r.points[Math.floor(r.points.length / 2)];
    } else out.kind = 'unsupported';
  }
  if (out.kind === 'angle' && (o.gtriName || o.type === 'rightAngleMarker')) {
    const lengths = gtriAngleLegLengths(o, out.at);
    if (lengths.length === 2 && lengths.every((length) => Number.isFinite(length) && length > 0)) {
      out.rightLegLengths = lengths;
      out.squareLegLimit = Math.min(out.arcRadius * 0.7, 0.4 * lengths[0], 0.4 * lengths[1]);
      out.arcRadius = Math.min(out.arcRadius, 0.4 * lengths[0], 0.4 * lengths[1]);
      out.arc = angleArc(out.at, out.tangents, out.arcRadius, out.angleOrder);
    }
  }
  if (o.gtriValue !== undefined) out.value = o.gtriValue;
  if (o.type === 'rightAngleMarker' && out.kind === 'angle') {
    // The shared Gram construction makes these feet orthogonal exactly. Don't replace
    // that fact with a coarse sampled intersection or tangent approximation.
    out.value = Math.PI / 2;
    if (o.geoFoot) {
      const controller = o.groupId && objectById(o.groupId),
        at = controller ? gtriApply(controller.transform || gtriIdentity(), o.geoFoot) : o.geoFoot;
      out.at = at;
      out.anchor = at;
      const targets = o.geoLegTargets || gtriFootLegTargets(controller, o),
        transform = controller.transform || gtriIdentity();
      out.tangents = o.parents.map((id, i) => {
        const g = resolve(id).geo;
        return targets
          ? gtriFootSideTangent(g, at, gtriApply(transform, targets[i]))
          : H.tangentAt(g, at, g.endpoints[1]);
      });
      if (!targets) out.tangents = gtriAngleTangents(o, at, out.tangents);
    }
  }
  return out;
}
// A perpendicular foot is a vertex of the truncated polygon, including either lobe of a
// crossed figure. Its legs follow the finite sides, not a carrier orientation or a
// centroid chosen using the convention for an uncrossed figure.
