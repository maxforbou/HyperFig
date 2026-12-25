(function (root) {
  const {
    EPS,
    TAU,
    C,
    add,
    sub,
    mul,
    div,
    scale,
    neg,
    conj,
    dot,
    cross,
    abs2,
    abs,
    unit,
    rot,
    perp,
    lerp,
    dist,
    uhp,
    fromUhp,
    band,
    fromBand,
    bandCirclePoint,
    bandCircleResidual,
    bandDistance,
    bandGeodesicX,
    bandVerticalGeodesicX,
    klein,
    fromKlein,
    artanh,
    acosh,
    nearly,
    samePoint,
    clamp,
    geodesicFromPoints,
    geodesicFromTangent,
    geodesicFromEndpoints,
    orthogonalResidual,
    mobiusMinus,
    mobiusPlus,
    canonical,
    reflectPoint,
    rotatePoint,
    regularPolygonCircumradius,
    regularPolygonFromVertex,
    regularPolygonFromAngle,
    translatePoint,
    geodesicIntersection,
    sharedIdeal,
    sampleGeodesic,
    geodesicSegmentSamples,
    tangentAt,
    pointToGeodesic,
    distanceToGeodesicSegment,
    distanceToTilingPolygon,
    commonPerpendicular,
    crossRatioDistance,
    hyperbolicCircle,
    circumcircle,
    circleThroughThree,
    circularArcFromPoints,
    endpointCrossRatio,
    hypercycle,
    sampleHypercycle,
    horocycle,
    horocycleLevel,
    sampleCircle,
    polygonAngles,
    polygonArea,
    polygonPerimeter,
    geodesicMidpoint,
  } = root.HyperGeometry;
  function seedTessellation(p, q, depth = 2) {
    const R = acosh(1 / Math.tan(Math.PI / p) / Math.tan(Math.PI / q)),
      rho = Math.tanh(R / 2),
      seed = Array.from({ length: p }, (_, i) =>
        C(rho * Math.cos((TAU * i) / p), rho * Math.sin((TAU * i) / p))
      );
    const polys = [seed],
      seen = new Set();
    const key = (v) => {
      const c = v.reduce(add, C(0, 0));
      return (
        v
          .map((z) => Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6))
          .sort()
          .join('|') +
        '@' +
        Math.round(c.x * 1e6) +
        ',' +
        Math.round(c.y * 1e6)
      );
    };
    seen.add(key(seed));
    let frontier = [seed];
    for (let d = 0; d < depth; d++) {
      const next = [];
      for (const poly of frontier)
        for (let i = 0; i < p; i++) {
          const g = geodesicFromPoints(poly[i], poly[(i + 1) % p]),
            mirror = poly.map((z) => reflectPoint(z, g)),
            k = key(mirror);
          if (!seen.has(k) && mirror.every((z) => abs(z) < 1 + 1e-6)) {
            seen.add(k);
            polys.push(mirror);
            next.push(mirror);
          }
        }
      frontier = next;
    }
    return { polygons: polygonsFix(polys), radius: R, rho };
  }
  // Pure combinatorial vertex-corona generation. The boundary is a cyclic list
  // of oriented polygon sides { seq, q, i }: the exact star word, the side index
  // and the number of inside stars at the tail vertex. No parameter-specific
  // transition table, coordinates, spatial hash, alias or merge pass is used.
  function coronaStarLayers(
    P,
    Q,
    R,
    layerCount = 1,
    includeStates = false,
    analysis = false,
    parentFilter = null
  ) {
    P = Number(P);
    Q = Number(Q);
    R = Number(R);
    layerCount = Number(layerCount);
    if (![P, Q, R, layerCount].every(Number.isInteger) || P < 2 || Q < 2 || R < 2 || layerCount < 1)
      throw Error('p, q, r must be integers at least 2, and Coronas a positive integer.');
    if (P * Q + Q * R + R * P >= P * Q * R)
      throw Error('A hyperbolic triangle tiling needs 1/p + 1/q + 1/r < 1.');
    const twoType = P > 2 && Q > 2,
      L = twoType ? 2 * R : R,
      isA = (q) => (twoType ? q % 2 === 0 : Q === 2),
      valence = (q) => (isA(q) ? P : Q),
      genName = (q) => (isA(q) ? 1 : 2),
      inSide = (q) => (twoType && !isA(q) ? 0 : L - 1),
      outSide = (q) => (twoType && !isA(q) ? 1 : 0),
      zExponent = (q) => (twoType ? Math.floor(q / 2) : q);

    // The root star's exposed arc is its full polygon, with one inside star at
    // every vertex. Every later generation reads only this finite boundary list.
    const suffixCache = [null, new Map(), new Map(), new Map()];
    function generatorPair(type, power) {
      const cache = suffixCache[type];
      if (!cache.has(power)) cache.set(power, [type, power]);
      return cache.get(power);
    }
    const rootSeq = [];
    let boundary = Array.from({ length: L }, (_, q) => ({ seq: rootSeq, q, i: 1 })),
      total = 1;
    const records = [
      [
        {
          seq: rootSeq,
          parent: null,
          k: -1,
          a: 0,
          arcStart: 0,
          arcLen: L,
          ...(includeStates
            ? { parentSide: -1, parentState: null, state: [0, L, Array(L).fill(1)] }
            : {}),
        },
      ],
    ];
    for (let n = 1; n < layerCount; n++) {
      const polygonLimit = analysis ? 200000 : 20000,
        triangleLimit = analysis ? 2000000 : 200000,
        parentStates = includeStates
          ? new Map(records.at(-1).map((star) => [JSON.stringify(star.seq), star.state]))
          : null,
        m = boundary.length,
        gaps = new Int32Array(m);
      for (let k = 0; k < m; k++) {
        gaps[k] = valence(boundary[k].q) - boundary[k].i;
        if (gaps[k] < 1) throw Error('invalid boundary gap');
      }
      const stars = [],
        indexOfA1 = new Int32Array(m).fill(-1);

      // At a tail vertex with gap g=V-i, there are g outside stars. The fan
      // C_a = W Z^ell G^(-a), a=1,...,g, runs from the outgoing side to the
      // incoming side. Entry sides (g>1) own C_1; gap-1 exit sides emit none.
      for (let k = 0; k < m; k++) {
        const g = gaps[k];
        if (g < 2) continue;
        const e = boundary[k];
        if (parentFilter && !parentFilter(e.seq)) continue;
        const q = e.q,
          type = genName(q),
          order = valence(q),
          l = zExponent(q),
          prefix = l ? e.seq.concat([generatorPair(3, l)]) : e.seq;
        for (let a = g - 1; a >= 1; a--) {
          const power = (order - (a % order)) % order,
            seq = prefix.concat([generatorPair(type, power)]);
          // The internal sides always form one cyclic chain, so no temporary
          // set is needed. a=1 additionally follows gap-1 continuations.
          let continuations = 0;
          if (a === 1) {
            let next = (k + 1) % m,
              nextGap = gaps[next],
              guard = 0;
            while (true) {
              continuations++;
              if (nextGap > 1) break;
              next = (next + 1) % m;
              nextGap = gaps[next];
              if (++guard > m) throw Error('gap-1 chain did not terminate');
            }
          }
          const arcLen = L - 2 - continuations,
            arcStart = arcLen > 0 ? (outSide(q) + 1) % L : 0;
          stars.push({
            seq,
            parent: e.seq,
            k,
            a,
            arcStart,
            arcLen,
            ...(includeStates ? { parentSide: q, parentState: null, state: null } : {}),
          });
          if (a === 1) indexOfA1[k] = stars.length - 1;
        }
      }

      // R=2, valence-3 zero-arc correction: the two flanking stars share an
      // edge at the zero star's opposite valence-3 vertex. Each loses one
      // exposed side; the special zero arc adds no junction occupancy.
      const specialZero = new Uint8Array(stars.length);
      if (R === 2 && stars.length) {
        const previous = new Int32Array(stars.length).fill(-1),
          next = new Int32Array(stars.length).fill(-1);
        let last = -1;
        for (let i = 0; i < stars.length; i++) {
          if (stars[i].arcLen > 0) last = i;
          previous[i] = last;
        }
        if (last < 0) throw Error('no positive arc');
        const final = last;
        for (let i = 0; i < stars.length; i++) if (previous[i] < 0) previous[i] = final;
        last = -1;
        for (let i = stars.length - 1; i >= 0; i--) {
          if (stars[i].arcLen > 0) last = i;
          next[i] = last;
        }
        if (last < 0) throw Error('no positive arc');
        const first = last;
        for (let i = stars.length - 1; i >= 0; i--) if (next[i] < 0) next[i] = first;
        for (let j = 0; j < m; j++) {
          if (gaps[j] !== 1 || valence(boundary[j].q) !== 3) continue;
          const k = (j - 1 + m) % m,
            zi = indexOfA1[k];
          if (zi < 0 && parentFilter) continue;
          if (zi < 0 || stars[zi].arcLen !== 0) throw Error('missing valence-3 zero arc');
          specialZero[zi] = 1;
          const left = previous[zi],
            right = next[zi];
          if (left === right) {
            if (stars[left].arcLen < 2) throw Error('shared arc too short');
            stars[left].arcLen -= 2;
            stars[left].arcStart = (stars[left].arcStart + 1) % L;
          } else {
            if (stars[left].arcLen < 1 || stars[right].arcLen < 1)
              throw Error('flanking arc too short');
            stars[left].arcLen--;
            stars[right].arcStart = (stars[right].arcStart + 1) % L;
            stars[right].arcLen--;
          }
        }
      }

      // Internal vertices have occupancy 1. A junction has two flanking stars
      // plus one star per ordinary intervening zero arc.
      const nextBoundary = [];
      let zeroRun = 0;
      // The final record is used directly. Only a later generation needs
      // the much larger boundary adjacency list, so skip just that list.
      const buildBoundary = n + 1 !== layerCount || includeStates;
      for (let si = 0; buildBoundary && si < stars.length; si++) {
        const star = stars[si];
        if (star.arcLen === 0) {
          if (!specialZero[si]) zeroRun++;
          continue;
        }
        const junction = 2 + zeroRun;
        zeroRun = 0;
        for (let t = 0; t < star.arcLen; t++) {
          nextBoundary.push({
            seq: star.seq,
            q: (star.arcStart + t) % L,
            i: t === 0 ? junction : 1,
          });
        }
      }
      if (zeroRun > 0 && nextBoundary.length) nextBoundary[0].i += zeroRun;
      total += stars.length;
      if (total > polygonLimit || 2 * R * total > triangleLimit)
        throw Error('More than 20,000 polygons or 200,000 triangles; reduce Coronas.');
      if (includeStates) {
        const indices = new Map(stars.map((star, index) => [JSON.stringify(star.seq), index])),
          occupancies = stars.map(() => Array(L).fill(1));
        for (const edge of nextBoundary) {
          const index = indices.get(JSON.stringify(edge.seq));
          if (index === undefined) throw Error('boundary word lost its star state');
          occupancies[index][edge.q] = edge.i;
        }
        for (let index = 0; index < stars.length; index++) {
          const star = stars[index];
          star.state = [star.arcStart, star.arcLen, occupancies[index]];
          star.parentState = parentStates.get(JSON.stringify(star.parent));
          if (!star.parentState) throw Error('designated parent lost its state');
        }
      }
      records.push(stars);
      boundary = buildBoundary ? nextBoundary : [];
    }
    return { records, total };
  }

  // Exhaust the finite per-star boundary states at runtime. The root-to-second-
  // corona transitions are the base case. Evaluate one generic step at a time,
  // stopping as soon as no new state or conflicting transition appears.
  function coronaStateClosure(P, Q, R, maxLayers = 4) {
    if (!Number.isInteger(maxLayers) || maxLayers < 2)
      throw Error('state closure needs at least two coronas');
    const states = new Map(),
      transitions = new Map(),
      conflicts = [],
      counts = [];
    let saturatedCorona = null,
      maximumOccupancy = 0,
      capError = null;
    for (let depth = 1; depth <= maxLayers; depth++) {
      let traced;
      try {
        traced = coronaStarLayers(P, Q, R, depth, true, true);
      } catch (error) {
        if (!/reduce Coronas/.test(error.message)) throw error;
        capError = error.message;
        break;
      }
      const { records } = traced,
        n = records.length - 1;
      for (const star of records[n]) {
        for (const occupancy of star.state[2])
          maximumOccupancy = Math.max(maximumOccupancy, occupancy);
        const key = JSON.stringify(star.state);
        if (!states.has(key)) states.set(key, { corona: n + 1, state: star.state });
      }
      if (n >= 1) {
        for (const star of records[n]) {
          const key = JSON.stringify([star.parentState, star.parentSide, star.a]),
            child = JSON.stringify(star.state);
          if (transitions.has(key) && transitions.get(key) !== child)
            conflicts.push({ key, first: transitions.get(key), second: child });
          transitions.set(key, child);
          if (!states.has(JSON.stringify(star.parentState)))
            throw Error('transition starts from an unknown parent state');
        }
      }
      const previous = counts.at(-1);
      counts.push({ corona: n + 1, states: states.size, transitions: transitions.size });
      if (previous && states.size === previous.states) {
        saturatedCorona = n + 1;
        break;
      }
    }
    return {
      p: P,
      q: Q,
      r: R,
      complete: saturatedCorona !== null,
      saturatedCorona,
      capError,
      states: states.size,
      transitions: transitions.size,
      counts,
      conflicts,
      maximumOccupancy,
    };
  }

  function triangleTilingCoronas(P, Q, R, layers = 1, sort = true, starFilter = null) {
    P = Number(P);
    Q = Number(Q);
    R = Number(R);
    const requestedP = P,
      requestedQ = Q,
      requestedR = R,
      I = [1, 0, 0, 1],
      mm = (a, b) => [
        a[0] * b[0] + a[1] * b[2],
        a[0] * b[1] + a[1] * b[3],
        a[2] * b[0] + a[3] * b[2],
        a[2] * b[1] + a[3] * b[3],
      ];
    const rot = (t) => {
        const c = Math.cos(t / 2),
          s = Math.sin(t / 2);
        return [c, s, -s, c];
      },
      up = (t) => [Math.exp(t / 2), 0, 0, Math.exp(-t / 2)];
    const apply = (m, z) => {
      const nx = m[0] * z.x + m[1],
        ny = m[0] * z.y,
        dx = m[2] * z.x + m[3],
        dy = m[2] * z.y,
        dd = dx * dx + dy * dy;
      return { x: (nx * dx + ny * dy) / dd, y: (ny * dx - nx * dy) / dd };
    };
    const disk = (m, z) => {
      const w = apply(m, z),
        d = w.x * w.x + (w.y + 1) ** 2;
      return C((w.x * w.x + w.y * w.y - 1) / d, (-2 * w.x) / d);
    };
    const alpha = Math.PI / P,
      beta = Math.PI / Q,
      gamma = Math.PI / R,
      a = acosh(
        (Math.cos(alpha) + Math.cos(beta) * Math.cos(gamma)) / (Math.sin(beta) * Math.sin(gamma))
      ),
      b = acosh(
        (Math.cos(beta) + Math.cos(alpha) * Math.cos(gamma)) / (Math.sin(alpha) * Math.sin(gamma))
      ),
      A = { x: 0, y: Math.exp(b) },
      B = apply(mm(rot(gamma), up(a)), { x: 0, y: 1 }),
      D = apply(mm(rot(-gamma), up(a)), { x: 0, y: 1 }),
      origin = { x: 0, y: 1 };
    const X = Array.from({ length: P + 1 }, () => I),
      Y = Array.from({ length: Q + 1 }, () => I),
      Z = Array.from({ length: R + 1 }, () => I);
    for (let k = 1; k < P; k++) X[k] = mm(mm(up(b), rot(2 * alpha * k)), up(-b));
    for (let k = 1; k < Q; k++)
      Y[k] = mm(mm(mm(mm(rot(gamma), up(a)), rot(2 * beta * k)), up(-a)), rot(-gamma));
    for (let k = 1; k < R; k++) Z[k] = rot(2 * gamma * k);
    const branchMatrices = new Map();
    function branchMatrix(seq) {
      if (branchMatrices.has(seq)) return branchMatrices.get(seq);
      let m = I;
      for (const [type, power] of seq) m = mm(m, (type === 1 ? X : type === 2 ? Y : Z)[power]);
      branchMatrices.set(seq, m);
      return m;
    }
    function radiusPointsForStar() {
      if (this.radiusPoints) return this.radiusPoints;
      const points = [];
      for (let j = 0; j < R; j++) {
        const kiteMatrix = mm(this.m, Z[j]);
        if (P > 2) points.push(disk(kiteMatrix, A));
        points.push(disk(kiteMatrix, B));
      }
      this.radiusPoints = points;
      return points;
    }
    // Radius expansion and exact output membership use different tests. The
    // parent callback needs only a cheap expanded-radius circumradius bound.
    const parentFilter = starFilter
        ? (seq) => starFilter({ center: disk(branchMatrix(seq), origin), boundaryParent: true })
        : null,
      generated = coronaStarLayers(P, Q, R, layers, false, Boolean(starFilter), parentFilter);
    const wordKey = (seq) => seq.map((x) => x.join(':')).join(';');

    // Drawing starts here. A child suffix has at most a Z move and one X/Y
    // power, so multiply that suffix by its parent's matrix once. Object-keyed
    // word identity avoids rescanning words or serializing them for lookup.
    const rootWord = generated.records[0][0].seq,
      parentMatrices = new Map([[rootWord, I]]),
      drawnStars = generated.records.map((layer) =>
        layer.map((drawn) => {
          let m = I;
          if (drawn.parent) {
            m = parentMatrices.get(drawn.parent);
            if (!m) throw Error('parent matrix missing');
          }
          const suffixStart = drawn.parent ? drawn.parent.length : 0;
          for (let at = suffixStart; at < drawn.seq.length; at++) {
            const [type, power] = drawn.seq[at];
            m = mm(m, (type === 1 ? X : type === 2 ? Y : Z)[power]);
          }
          parentMatrices.set(drawn.seq, m);
          drawn.m = m;
          if (starFilter) {
            drawn.center = disk(m, origin);
            drawn.pointsForRadius = radiusPointsForStar;
          }
          return drawn;
        })
      );

    // A radius filter still advances every exact parent matrix above, but
    // constructs kites only for retained stars. The wholly excluded stopping
    // corona therefore needs no fan geometry. Its raw automaton may be large
    // even when the retained output is small, so the output caps apply here.
    const visibleStars = starFilter
        ? drawnStars.map((layer, level) =>
            layer.filter((star, sourceIndex) => starFilter(star, sourceIndex, level))
          )
        : drawnStars,
      visibleCount = visibleStars.reduce((n, layer) => n + layer.length, 0);
    for (const layer of visibleStars)
      for (const star of layer) if (!star.starKey) star.starKey = wordKey(star.seq);
    if (visibleCount > 20000 || 2 * R * visibleCount > 200000)
      throw Error('More than 20,000 polygons or 200,000 triangles; reduce Coronas.');
    // Evaluate each oriented kite once. Its A, B, D and centre points are
    // shared by polygons and both triangle presentations without duplication.
    const oriented = visibleStars.map((layer) =>
      layer.flatMap((star) =>
        Array.from({ length: R }, (_, j) => {
          const m = mm(star.m, Z[j]);
          return {
            m,
            starKey: star.starKey,
            atA: disk(m, A),
            atB: disk(m, B),
            atD: disk(m, D),
            atOrigin: disk(m, origin),
          };
        })
      )
    );
    const records = visibleStars.map((layer, level) =>
      layer.flatMap((star, index) =>
        oriented[level].slice(index * R, (index + 1) * R).map((kite, j) => ({
          seq: j ? star.seq.concat([[3, j]]) : star.seq,
          m: kite.m,
          starKey: star.starKey,
          starMatrix: star.m,
          parentKey: star.parent ? wordKey(star.parent) : null,
        }))
      )
    );
    const polygonLayers = visibleStars.map((layer, level) =>
      layer.map((star, index) => {
        const points = [];
        if (star.pointsForRadius) points.push(...star.pointsForRadius());
        else
          for (const kite of oriented[level].slice(index * R, (index + 1) * R)) {
            if (P > 2) points.push(kite.atA);
            points.push(kite.atB);
          }
        return {
          points,
          center: star.center || disk(star.m, origin),
          starKey: star.starKey,
        };
      })
    );
    const publicFan = sort && requestedR < Math.max(P, Q),
      triangleLayers = publicFan
        ? visibleStars.map((layer, level) =>
            layer.flatMap((star, index) => {
              const centre = disk(star.m, origin),
                tiles = [];
              for (let j = 0; j < R; j++) {
                const kite = oriented[level][index * R + j],
                  next = oriented[level][index * R + ((j + 1) % R)];
                if (P === 2) {
                  // Möbius translation by kite.atB maps next.atB to w on a
                  // diameter. If rho=|w|, its midpoint is exactly
                  // kite.atB + w/(1+sqrt(1-rho^2) in inverse Möbius coordinates.
                  const displaced = mobiusMinus(next.atB, kite.atB),
                    rho = abs(displaced),
                    midpoint = mobiusPlus(
                      kite.atB,
                      scale(displaced, 1 / (1 + Math.sqrt((1 - rho) * (1 + rho))))
                    );
                  tiles.push(
                    { points: [centre, kite.atB, midpoint], shaded: false },
                    { points: [centre, midpoint, next.atB], shaded: false }
                  );
                } else {
                  tiles.push(
                    { points: [centre, kite.atA, kite.atB], shaded: false },
                    { points: [centre, kite.atB, next.atA], shaded: true }
                  );
                }
              }
              return tiles;
            })
          )
        : oriented.map((layer) =>
            layer.flatMap((kite) => [
              { points: [kite.atA, kite.atB, kite.atOrigin], shaded: false, starKey: kite.starKey },
              { points: [kite.atA, kite.atOrigin, kite.atD], shaded: true, starKey: kite.starKey },
            ])
          );
    // Each kite is one matched ABC/ACD pair: consecutive triangles therefore
    // alternate. This is the same reflection parity as checkerTriangleColours,
    // computed without a second, expensive geometric adjacency search.
    const triangles = triangleLayers.flat();
    triangles.forEach((tile, i) => (tile.shaded = i % 2 === 1));
    return {
      p: requestedP,
      q: requestedQ,
      r: requestedR,
      triangleLayers,
      polygonLayers,
      triangles,
      polygons: polygonLayers.flat(),
      automatonRecords: records,
      generator: 'automaton',
    };
  }
  // Radius output uses exact distance to each convex star polygon. Its parent's
  // expanded-radius circumradius test is only a sound branch-pruning bound.
  // Each star has the same circumradius under the triangle group.
  function coronaRadiusCircumradius(tile) {
    return tile.points.reduce((radius, point) => Math.max(radius, dist(tile.center, point)), 0);
  }
  // If a child meets the ball, a geodesic from its centre to that child
  // meets a previous-corona tile T adjacent to it. The designated parent P
  // touches that child as well. Hence dist(c,P) <= dist(c,T) + diam(child)
  // < rho + 2R. We expand every such parent, then use exact distance for output.
  function triangleTilingRadiusResult(P, Q, R, sort, radius) {
    const rootTile = triangleTilingCoronas(P, Q, R, 1, sort).polygonLayers[0][0],
      centre = rootTile.center,
      tileRadius = coronaRadiusCircumradius(rootTile);
    for (let corona = 1; ; corona++) {
      const result = triangleTilingCoronas(P, Q, R, corona, sort, (star) => {
        const lowerBound = dist(centre, star.center) - tileRadius;
        if (star.boundaryParent) return lowerBound < radius + 2 * tileRadius;
        if (lowerBound >= radius) return false;
        return distanceToTilingPolygon(centre, star.pointsForRadius()) < radius;
      });
      if (result.polygonLayers.at(-1).length) continue;
      result.polygonLayers.pop();
      result.triangleLayers.pop();
      result.automatonRecords.pop();
      result.polygons = result.polygonLayers.flat();
      result.triangles = result.triangleLayers.flat();
      return {
        ...result,
        extent: 'radius',
        radius,
        radiusFraction: Math.tanh(radius / 2),
        stoppingCorona: corona,
      };
    }
  }

  function triangleTiling(P, Q, R, layers = 1, sort = true, radius = null) {
    if (radius === null) return triangleTilingCoronas(P, Q, R, layers, sort);
    radius = Number(radius);
    if (!Number.isFinite(radius) || radius < 0)
      throw Error('Tiling radius must be a finite nonnegative hyperbolic distance.');
    return triangleTilingRadiusResult(P, Q, R, sort, radius);
  }
  function tileCentre(poly) {
    return scale(poly.reduce(add, C()), 1 / poly.length);
  }
  // Rotating a seed around every displayed vertex gives the full vertex corona, including vertex-only
  // contacts. Centres travel with the polygons so their triangle fans are available without a second family.
  // Independent geometric rotation-BFS test oracle; never called by the generator.
  function tileCoronaLayers(seed, orders, layers, limit = 20000) {
    const eps = 1e-9,
      bins = new Map(),
      seen = [];
    const find = (c) => {
      const x = Math.floor(c.x / eps),
        y = Math.floor(c.y / eps);
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++)
          for (const k of bins.get(i + ',' + j) || []) if (abs(sub(seen[k], c)) <= eps) return true;
      return false;
    };
    const addUnique = (tile) => {
      const c = tileCentre(tile.points);
      if (find(c)) return false;
      const n = seen.length,
        x = Math.floor(c.x / eps),
        y = Math.floor(c.y / eps),
        key = x + ',' + y;
      seen.push(c);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(n);
      return true;
    };
    let front = [seed],
      total = 1;
    addUnique(seed);
    const out = [front];
    while (out.length < layers) {
      const next = [];
      for (const tile of front)
        for (let i = 0; i < tile.points.length; i++) {
          const order = typeof orders === 'number' ? orders : orders[i];
          for (let k = 1; k < order; k++) {
            const points = tile.points.map((z) =>
                rotatePoint(z, tile.points[i], (TAU * k) / order)
              ),
              image = {
                points,
                center: rotatePoint(tile.center, tile.points[i], (TAU * k) / order),
              };
            if (addUnique(image)) {
              if (total + next.length + 1 > limit)
                throw Error('More than 20,000 polygons; reduce Coronas.');
              next.push(image);
            }
          }
        }
      total += next.length;
      front = next;
      out.push(front);
    }
    return out;
  }
  function regularCoronaTiling(p, q, layers, details = false) {
    const seed = triangleTiling(2, q, p, 1, false).polygonLayers[0][0],
      out = tileCoronaLayers({ points: seed.points, center: C() }, q, layers);
    return details ? out : out.map((layer) => layer.map((tile) => tile.points));
  }
  function regularTiling(p, q, layers = 1, radius = null) {
    p = Number(p);
    q = Number(q);
    layers = Number(layers);
    if (![p, q].every(Number.isInteger) || p < 3 || q < 3)
      throw Error('p and q must be integers at least 3.');
    if (radius === null && (!Number.isInteger(layers) || layers < 1))
      throw Error('Coronas must be a positive integer.');
    if (radius !== null && (!Number.isFinite(radius) || radius < 0))
      throw Error('Tiling radius must be a finite nonnegative hyperbolic distance.');
    if ((p - 2) * (q - 2) <= 4) throw Error('A hyperbolic {P,Q} tiling needs (p−2)(q−2)>4.');
    const triangle = triangleTiling(2, q, p, layers, true, radius),
      out = triangle.polygonLayers.map((layer) => layer.map((x) => x.points));
    if (out.reduce((n, x) => n + x.length, 0) > 20000)
      throw Error('More than 20,000 polygons; reduce Coronas.');
    return {
      polygons: out.flat(),
      layers: out,
      branch: 'triangle-group',
      extent: triangle.extent,
      radius: triangle.radius,
      stoppingCorona: triangle.stoppingCorona,
      radiusFraction: triangle.radiusFraction,
    };
  }
  // Checkerboard colours are the reflection parity, propagated across shared edges from
  // the base ABC/ACD pair. No word-traversal assumptions or floating-point tile deduplication.
  function checkerTriangleColours(triangles) {
    const edge = new Map(),
      neighbours = triangles.map(() => []),
      point = (z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9);
    triangles.forEach((tile, i) =>
      tile.points.forEach((a, j) => {
        const key = [point(a), point(tile.points[(j + 1) % 3])].sort().join('|'),
          old = edge.get(key);
        if (old === undefined) edge.set(key, i);
        else if (old !== i) {
          neighbours[old].push(i);
          neighbours[i].push(old);
        }
      })
    );
    const colours = Array(triangles.length);
    for (let start = 0; start < triangles.length; start++)
      if (colours[start] === undefined) {
        colours[start] = false;
        const queue = [start];
        for (let at = 0; at < queue.length; at++)
          for (const n of neighbours[queue[at]]) {
            const opposite = !colours[queue[at]];
            if (colours[n] === undefined) {
              colours[n] = opposite;
              queue.push(n);
            } else if (colours[n] !== opposite) return null;
          }
      }
    return colours;
  }
  // Null means that the edge-adjacency graph is not bipartite; otherwise one boolean per polygon.
  function bipartiteTileColours(polygons) {
    const edge = new Map(),
      neighbours = polygons.map(() => []),
      point = (z) => Math.round(z.x * 1e8) + ',' + Math.round(z.y * 1e8);
    polygons.forEach((poly, i) =>
      poly.forEach((a, j) => {
        const key = [point(a), point(poly[(j + 1) % poly.length])].sort().join('|'),
          old = edge.get(key);
        if (old === undefined) edge.set(key, i);
        else if (old !== i) {
          neighbours[old].push(i);
          neighbours[i].push(old);
        }
      })
    );
    const colours = Array(polygons.length);
    for (let start = 0; start < polygons.length; start++)
      if (colours[start] === undefined) {
        colours[start] = false;
        const queue = [start];
        for (let at = 0; at < queue.length; at++)
          for (const n of neighbours[queue[at]]) {
            if (colours[n] === undefined) {
              colours[n] = !colours[queue[at]];
              queue.push(n);
            } else if (colours[n] === colours[queue[at]]) return null;
          }
      }
    return colours;
  }
  function polygonsFix(p) {
    return p;
  }
  function reflectObjectSamples(samples, g) {
    return samples.map((branch) => branch.map((z) => reflectPoint(z, g)));
  }

  Object.assign(root.HyperGeometry, {
    seedTessellation,
    coronaStarLayers,
    coronaStateClosure,
    triangleTilingCoronas,
    coronaRadiusCircumradius,
    triangleTiling,
    tileCoronaLayers,
    regularCoronaTiling,
    regularTiling,
    bipartiteTileColours,
    checkerTriangleColours,
    tileCentre,
    reflectObjectSamples,
  });
})(typeof window !== 'undefined' ? window : globalThis);
// ==== END GEOMETRY ====
