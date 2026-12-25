// resolve(id) returns a model-independent result. Its kind determines its fields:
// point: point; segment/ray/geodesic/arc: points, from, to and geo, with ray.through,
// geodesic.directedGeo and optional arcCircle/arcKind/arcCarrier/arcAxis/arcRadius;
// circle: center, radius, circle and radiusExpr; polygon: points;
// hypercycle: hypercycle and distance; horocycle: horocycle, point and level;
// commonPerp: the common-perpendicular fields plus cause; isometry: mode and transform;
// rightAngleMarker/measure: the measurement fields; text: text and math plus point or missing;
// tessellation: tessellation; groupOrbit: depth and clipMode;
// triangleTiling: tiling, draw, colouring and shadeABC;
// coordinateGrid: mode, items and showAxis; gtri: solution and internal; error: error.
// freeGeometry supplies staticResult directly; image/groupImage, wrappedGeodesic and fundamental
// retain the fields of their transformed, wrapped or domain result respectively.
// renderCache memoizes results by id. Geometry, scene, model and parameter changes clear it,
// dependent invalidation deletes selected entries, and preview/frame rendering saves or clears it.
// stack is only the active recursion path used to detect dependency cycles, not a cache.
// staticPoints[i] is a fixed disk point used in place of parent i, notably when a deleted point's
// dependents are retained; an empty or null slot means resolve that parent normally.
function resolve(id, stack = new Set()) {
  if (renderCache.has(id)) return renderCache.get(id);
  const o = objectById(id);
  if (!o) return null;
  if (stack.has(id)) throw Error('Dependency cycle at ' + id);
  stack.add(id);
  const P = (i) => {
      const fixed = o.staticPoints?.[i];
      if (fixed) return fixed;
      const r = resolve(o.parents[i], stack);
      return r && r.point;
    },
    G = (i) => {
      const r = resolve(o.parents[i], stack);
      return r && r.geo;
    };
  let r = null;
  try {
    switch (o.type) {
      case 'point': {
        let p;
        if (o.staticPoint) p = o.staticPoint;
        else if (o.mode === 'midpoint') {
          let a, b;
          if (o.parents.length === 1) {
            const side = resolve(o.parents[0], stack);
            a = side.from;
            b = side.to;
          } else {
            a = P(0);
            b = P(1);
          }
          if (!a || !b) throw Error('Midpoint needs two endpoints');
          if (Math.abs(H.abs(a) - 1) < 1e-7 || Math.abs(H.abs(b) - 1) < 1e-7)
            throw Error('No hyperbolic midpoint exists when either point is ideal.');
          p = H.geodesicMidpoint(H.geodesicFromPoints(a, b), a, b);
        } else if (o.mode === 'onObject')
          p = projectPointOntoResult(pointValue(o), resolve(o.parents[0], stack));
        else if (o.mode === 'intersection') {
          const near = pointValue(o);
          p = intersectionForResults(
            resolve(o.parents[0], stack),
            resolve(o.parents[1], stack),
            near
          );
          if (!p) throw Error('The two curves no longer meet inside the disk.');
        } else if (o.mode === 'atDistance') {
          const a = P(0),
            g = G(1),
            f = H.canonical(resolve(o.parents[1], stack)?.directedGeo || g),
            foot = H.pointToGeodesic(a, g).foot,
            x = f.phi(foot).x,
            t = Math.tanh(H.artanh(x) + val(o.distance) / 2);
          p = f.inv(H.C(t, 0));
        } else p = pointValue(o);
        r = { kind: 'point', point: p };
        break;
      }
      case 'segment': {
        const a = P(0),
          b = P(1),
          g = H.geodesicFromPoints(a, b);
        r = {
          kind: 'segment',
          points: H.geodesicSegmentSamples(g, a, b, 48),
          from: a,
          to: b,
          geo: g,
        };
        break;
      }
      case 'ray': {
        const a = P(0);
        let end0, through;
        if (o.mode === 'angleFrom') {
          const carrier = resolve(o.parents[1], stack),
            g = carrier && carrier.geo;
          if (!g) throw Error('Choose a geodesic or ray for the base direction.');
          const start = H.pointToGeodesic(a, g).foot,
            guide =
              carrier.kind === 'ray'
                ? carrier.through
                : o.direction < 0
                  ? g.endpoints[0]
                  : g.endpoints[1],
            t = H.rot(H.tangentAt(g, start, guide), val(o.angle)),
            b = H.mobiusPlus(start, H.unit(t)),
            geo = H.geodesicFromTangent(start, t),
            f = H.canonical(geo),
            end = f.inv(H.C(f.phi(b).x >= f.phi(start).x ? 1 : -1, 0));
          r = {
            kind: 'ray',
            points: H.geodesicSegmentSamples(geo, start, end, 48),
            from: start,
            to: end,
            through: b,
            geo,
            angle: o.angle,
            direction: o.direction,
          };
          break;
        }
        const b0 = P(1),
          g0 = H.geodesicFromPoints(a, b0),
          f0 = H.canonical(g0);
        end0 = f0.inv(H.C(f0.phi(b0).x >= f0.phi(a).x ? 1 : -1, 0));
        through = b0;
        r = {
          kind: 'ray',
          points: H.geodesicSegmentSamples(g0, a, end0, 48),
          from: a,
          to: end0,
          through,
          geo: g0,
        };
        break;
      }
      case 'geodesic': {
        if (o.staticGeo) {
          r = {
            kind: 'geodesic',
            geo: o.staticGeo,
            from: o.staticGeo.endpoints[0],
            to: o.staticGeo.endpoints[1],
          };
          break;
        }
        let a, b;
        if (o.mode === 'angleFrom') {
          const carrier = resolve(o.parents[1], stack);
          a = P(0);
          const g = carrier && carrier.geo;
          if (!g) throw Error('Choose a geodesic or ray for the base direction.');
          const start = H.pointToGeodesic(a, g).foot,
            guide =
              carrier.kind === 'ray'
                ? carrier.through
                : o.direction < 0
                  ? g.endpoints[0]
                  : g.endpoints[1],
            t = H.rot(H.tangentAt(g, start, guide), val(o.angle));
          b = H.mobiusPlus(start, H.unit(t));
          r = {
            kind: 'geodesic',
            geo: H.geodesicFromTangent(start, t),
            from: start,
            to: b,
            angle: o.angle,
            direction: o.direction,
          };
          break;
        }
        if (o.mode === 'bisector') {
          const u = P(0),
            v = P(1),
            base = H.geodesicFromPoints(u, v),
            f = H.canonical(base),
            x = f.phi(u).x,
            y = f.phi(v).x,
            m = f.inv(H.C(Math.tanh((H.artanh(x) + H.artanh(y)) / 2), 0)),
            z = f.phi(m).x;
          let q =
            Math.abs(z) < 1e-8 ? { diameter: true, endpoints: [H.C(0, 1), H.C(0, -1)] } : null;
          if (!q) {
            const c = H.C((1 + z * z) / (2 * z), 0),
              rr = Math.sqrt(Math.max(0, H.abs2(c) - 1));
            q = H.geodesicFromPoints(H.C(c.x, rr), H.C(c.x, -rr));
          }
          a = f.inv(q.endpoints[0]);
          b = f.inv(q.endpoints[1]);
        } else if (o.mode === 'angleBisector') {
          const u = P(0),
            v = P(1),
            w = P(2),
            f = (z) => H.mobiusMinus(z, v),
            du = H.unit(f(u)),
            dw = H.unit(f(w)),
            sum = H.add(du, dw),
            d = H.abs(sum) > 1e-12 ? H.unit(sum) : H.perp(du);
          a = v;
          b = H.mobiusPlus(v, d);
        } else if (o.mode === 'perpendicular') {
          const point = P(0),
            carrier = G(1),
            foot = H.pointToGeodesic(point, carrier).foot;
          if (H.dist(point, foot) < 1e-7) {
            a = foot;
            b = H.mobiusPlus(foot, H.perp(H.tangentAt(carrier, foot, carrier.endpoints[1])));
          } else {
            a = point;
            b = foot;
          }
        } else {
          a = P(0);
          b = P(1);
        }
        const geo = H.geodesicFromPoints(a, b);
        let directedGeo = geo;
        if (o.directedPtoQ !== false) {
          const f = H.canonical(geo);
          if (f.phi(a).x > f.phi(b).x)
            directedGeo = { ...geo, endpoints: [geo.endpoints[1], geo.endpoints[0]] };
        }
        r = {
          kind: 'geodesic',
          geo,
          directedGeo,
          from: a,
          to: b,
          directedPtoQ: o.directedPtoQ !== false,
        };
        break;
      }
      case 'circle': {
        if (o.mode === 'three') {
          const cc = H.circleThroughThree(P(0), P(1), P(2));
          r = {
            kind: 'circle',
            center: cc.center,
            radius: cc.radius,
            circle: cc.euclidean,
            radiusExpr: null,
          };
        } else {
          const c = P(0),
            radius = val(o.radius),
            circle = H.hyperbolicCircle(c, radius);
          r = { kind: 'circle', center: c, radius, circle, radiusExpr: o.radius };
        }
        break;
      }
      case 'polygon':
        r = { kind: 'polygon', points: o.parents.map((_, i) => P(i)) };
        break;
      case 'hypercycle': {
        const geo = G(0),
          distance = o.distance ? val(o.distance) : H.pointToGeodesic(P(1), geo).distance;
        if (Math.abs(distance) < 1e-12) throw Error('Hypercycle distance must be nonzero.');
        r = { kind: 'hypercycle', hypercycle: H.hypercycle(geo, distance), distance };
        break;
      }
      case 'horocycle': {
        const xi = P(0),
          point = o.level
            ? H.scale(xi, 1 - (2 * Math.exp(-val(o.level))) / (1 + Math.exp(-val(o.level))))
            : P(1);
        r = { kind: 'horocycle', horocycle: H.horocycle(xi, point), point, level: o.level };
        break;
      }
      case 'commonPerp':
        const cp = H.commonPerpendicular(G(0), G(1));
        r = { ...cp, kind: 'commonPerp', cause: cp.kind };
        break;
      case 'arc': {
        const base = resolve(o.parents[0], stack);
        let a = P(1),
          b = P(2);
        let arcCircle = null,
          arcKind = null,
          arcCarrier = null,
          arcAxis = null,
          arcRadius = null,
          points = null;
        if (!base.geo) {
          arcAxis =
            base.kind === 'hypercycle' && objectById(o.parents[0])?.parents?.[0]
              ? resolve(objectById(o.parents[0]).parents[0], stack).geo
              : null;
          const candidates =
              base.kind === 'circle' && base.circle
                ? [{ circle: base.circle, kind: 'circle', carrier: base }]
                : base.kind === 'hypercycle'
                  ? base.hypercycle.branches.map((circle) => ({
                      circle,
                      kind: 'hypercycle',
                      carrier: base,
                    }))
                  : base.kind === 'horocycle'
                    ? [{ circle: base.horocycle, kind: 'horocycle', carrier: base }]
                    : [],
            project = (circle, z) => {
              const centre = circle.center || circle.c,
                radius = circle.radius ?? circle.r,
                v = H.sub(z, centre);
              return H.add(centre, H.scale(v, radius / H.abs(v)));
            };
          let best = Infinity;
          for (const candidate of candidates) {
            const circle = candidate.circle,
              centre = circle.center || circle.c,
              radius = circle.radius ?? circle.r,
              error =
                Math.abs(H.abs(H.sub(a, centre)) - radius) +
                Math.abs(H.abs(H.sub(b, centre)) - radius);
            if (error < best) {
              best = error;
              arcCircle = circle;
              arcKind = candidate.kind;
              arcCarrier = candidate.carrier;
            }
          }
          if (arcCircle) {
            const centre = arcCircle.center || arcCircle.c,
              aa = project(arcCircle, a),
              bb = project(arcCircle, b),
              alpha = Math.atan2(aa.y - centre.y, aa.x - centre.x),
              beta = Math.atan2(bb.y - centre.y, bb.x - centre.x);
            arcRadius = Math.atan2(Math.sin(beta - alpha), Math.cos(beta - alpha));
            points = Array.from({ length: 49 }, (_, i) => {
              const angle = alpha + (arcRadius * i) / 48;
              return H.add(
                centre,
                H.C(
                  (arcCircle.radius ?? arcCircle.r) * Math.cos(angle),
                  (arcCircle.radius ?? arcCircle.r) * Math.sin(angle)
                )
              );
            });
            a = aa;
            b = bb;
          }
        }
        if (!base.geo && !points) points = samplesFor(base)[0] || [];
        r = {
          kind: 'arc',
          points: base.geo ? H.geodesicSegmentSamples(base.geo, a, b, 24) : points,
          from: a,
          to: b,
          geo: base.geo,
          ...(arcCircle ? { arcCircle, arcKind, arcCarrier, arcAxis, arcRadius } : {}),
        };
        break;
      }
      case 'freeGeometry':
        r = o.staticResult || null;
        break;
      case 'isometry':
        r = { kind: 'isometry', mode: o.mode, transform: isometryTransform(o, stack) };
        break;
      case 'image': {
        const src = resolve(o.parents[0], stack),
          tr = transformFunction(o);
        r = transformResult(src, tr);
        break;
      }
      case 'rightAngleMarker':
        r = { ...measureResult(o), kind: 'rightAngleMarker' };
        break;
      case 'measure':
        r = measureResult(o);
        break;
      case 'text': {
        const at = textPosition(o);
        r = at
          ? { kind: 'text', point: at.point, text: String(o.text ?? ''), math: !!o.math }
          : { kind: 'text', missing: true, text: String(o.text ?? ''), math: !!o.math };
        break;
      }
      case 'tessellation':
        r = { kind: 'tessellation', tessellation: regularTilingResult(o) };
        break;
      case 'wrappedGeodesic':
        r = wrappedGeodesicResult(o);
        break;
      case 'groupImage': {
        const src = resolve(o.parents[0]),
          domain = resolve(o.parents[1]);
        let transform = ISO.identity();
        for (const k of o.word || []) {
          const pair = domain.pairs[Math.abs(k) - 1];
          transform = ISO.compose(transform, groupWordMap(pair, domain.domain, k < 0));
        }
        r = transformResult(src, (z) => ISO.apply(transform, z));
        break;
      }
      case 'groupOrbit':
        r = { kind: 'groupOrbit', depth: o.depth, clipMode: o.clipMode };
        break;
      case 'triangleTiling':
        r = {
          kind: 'triangleTiling',
          tiling: triangleTilingResult(o),
          draw: o.draw || 'triangles',
          colouring: o.colouring || 'checkerboard',
          shadeABC: !!o.shadeABC,
        };
        break;
      case 'coordinateGrid': {
        const grid = gridResolve(o);
        r = { kind: 'coordinateGrid', mode: o.mode, items: grid.items, showAxis: o.axisMain };
        break;
      }
      case 'gtri':
        r = { kind: 'gtri', solution: o.solution, internal: o.internal };
        break;
      case 'fundamental':
        r = domainResult(o);
        break;
      default:
        r = null;
    }
  } catch (e) {
    r = { kind: 'error', error: e.message };
  }
  stack.delete(id);
  renderCache.set(id, r);
  return r;
}
