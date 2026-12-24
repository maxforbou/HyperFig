function tilingRotation(o, domain, override) {
  if (override) return override;
  const target = objectById(o.clipId),
    preset = target?.type === 'fundamental' ? target.preset : null,
    p = objectNumber(o.p),
    q = objectNumber(o.q),
    defaults = { klein: [7, 3, -Math.PI / 7], bolza: [8, 3, -Math.PI / 8] },
    natural =
      target?.type === 'fundamental' ? HyperDomain.preset(preset, domainGenusValue(target)) : null,
    d = defaults[preset] || natural?.tiling;
  if (o.rotation !== undefined)
    return {
      angle: objectNumber(o.rotation),
      centre: o.rotationCentre || (domain ? centroid(domain) : H.C()),
    };
  if (d && d[0] === p && d[1] === q) {
    if (d[2] === 'vertices' && domain?.length) {
      const source = H.regularTiling(p, q, 1).polygons[0][0],
        at = domain[0];
      return {
        angle: Math.atan2(at.y, at.x) - Math.atan2(source.y, source.x),
        centre: centroid(domain),
      };
    }
    return { angle: d[2], centre: o.rotationCentre || (domain ? centroid(domain) : H.C()) };
  }
  return { angle: 0, centre: o.rotationCentre || (domain ? centroid(domain) : H.C()) };
}

function rotateTilingData(tiling, turn) {
  if (!turn || !turn.angle) return tiling;
  const rotate = (z) => H.rotatePoint(z, turn.centre, turn.angle),
    layers = tiling.layers?.map((layer) => layer.map((poly) => poly.map(rotate)));
  return {
    ...tiling,
    polygons: tiling.polygons.map((poly) => poly.map(rotate)),
    ...(layers ? { layers } : {}),
  };
}
function tilingPairCandidates(pair, polygon, endpointReversed = false) {
  const a = polygon[pair.source],
    b = polygon[(pair.source + 1) % polygon.length],
    c = polygon[pair.target],
    d = polygon[(pair.target + 1) % polygon.length];
  return endpointReversed ? [ISO.pairMap(a, b, d, c, !!pair.reflected)] : [pair.map];
}
function tilingGroupCheck(o, override) {
  const target = objectById(o.clipId),
    domain = target?.type === 'fundamental' ? resolve(target.id) : null;
  if (!domain || domain.kind !== 'domain' || !domain.pairs.length) return { applicable: false };
  const turn = tilingRotation(o, domain.domain, override),
    rotate = (z) => H.rotatePoint(z, turn.centre, turn.angle),
    p = objectNumber(o.p),
    q = objectNumber(o.q),
    source = H.regularTiling(p, q, 1).polygons[0].map(rotate),
    natural = HyperDomain.preset(target.preset, domainGenusValue(target))?.tiling,
    vertexAligned = natural?.[0] === p && natural?.[1] === q && natural?.[2] === 'vertices',
    vertices = vertexAligned ? [...source] : H.regularTiling(p, q, 3).polygons.flat().map(rotate);
  // A vertex-aligned domain needs only its adjacent tiles; other preset domains can map farther into the tiling.
  if (vertexAligned)
    for (const centre of source)
      for (let k = 1; k < q; k++)
        for (const z of source) vertices.push(H.rotatePoint(z, centre, (H.TAU * k) / q));
  const cell = 1e-5,
    bins = new Map(),
    key = (x, y) => x + ',' + y;
  for (const z of vertices) {
    const x = Math.floor(z.x / cell),
      y = Math.floor(z.y / cell),
      k = key(x, y);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(z);
  }
  const nearest = (z) => {
    const x = Math.floor(z.x / cell),
      y = Math.floor(z.y / cell);
    let best = Infinity;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const u of bins.get(key(i, j)) || []) best = Math.min(best, H.abs(H.sub(z, u)));
    return best;
  };
  const error = (map) => {
    let worst = 0;
    for (const v of source) worst = Math.max(worst, nearest(ISO.apply(map, v)));
    return worst;
  };
  let worst = 0;
  for (const pair of domain.pairs) {
    const e = Math.min(
      ...tilingPairCandidates(pair, domain.domain, target.preset === 'klein').map(error)
    );
    if (e > 1e-9) return { applicable: true, valid: false, pair: pair.index, error: e };
    worst = Math.max(worst, e);
  }
  return { applicable: true, valid: true, error: worst, centre: turn.centre, angle: turn.angle };
}

function findTilingGroupAlignment(o) {
  const target = objectById(o.clipId),
    domain = target?.type === 'fundamental' ? resolve(target.id) : null;
  if (!domain || domain.kind !== 'domain') return null;
  const centre = centroid(domain.domain),
    n = domain.domain.length;
  for (let k = 0; k < 2 * n; k++) {
    const angle = ((k >= n ? k - 2 * n : k) * Math.PI) / n,
      check = tilingGroupCheck(o, { angle, centre });
    if (check.valid) return { angle, centre, error: check.error };
  }
  return null;
}
function geodesicPieceInDomain(g, A, B, polygon, forced = null, allowVertex = false) {
  const f = H.canonical(g),
    xa = f.phi(A).x,
    xb = f.phi(B).x,
    crossings = [],
    outline = polygonGeodesicOutline(polygon, 'disk');
  const on = (p, a, b) => H.dist(a, p) + H.dist(p, b) <= H.dist(a, b) + 1e-8;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length],
      p = H.geodesicIntersection(g, H.geodesicFromPoints(a, b));
    if (!p || !on(p, a, b)) continue;
    if (!crossings.some((q) => H.abs(H.sub(q.p, p)) < 1e-9))
      crossings.push({ p, side: i, x: f.phi(p).x });
  }
  if (!allowVertex)
    for (const q of crossings)
      if (polygon.some((v) => H.abs(H.sub(v, q.p)) < 1e-9)) return { vertex: q.p };
  crossings.sort((a, b) => a.x - b.x);
  if (crossings.length < 2) return null;
  const inside = (p) =>
    pointInDrawnPolygon(p, outline) ||
    (allowVertex && polygon.some((a, i) => on(p, a, polygon[(i + 1) % polygon.length])));
  if (forced) {
    const entry = crossings.find(
      (q) => q.side === forced.side && H.abs(H.sub(q.p, forced.point)) < 1e-7
    );
    if (!allowVertex && entry && polygon.some((v) => H.abs(H.sub(v, entry.p)) < 1e-9))
      return { vertex: entry.p };
    if (!entry) return null;
    const exit = crossings.find(
      (q) => q !== entry && inside(H.geodesicSegmentSamples(g, entry.p, q.p, 2)[1])
    );
    if (!exit) return null;
    return { entry: entry.p, exit: exit.p, entrySide: entry.side, exitSide: exit.side };
  }
  let chosen = null;
  for (let i = 0; i < crossings.length - 1; i++) {
    const a = crossings[i],
      b = crossings[i + 1],
      mid = H.geodesicSegmentSamples(g, a.p, b.p, 2)[1];
    if (inside(mid)) {
      chosen = [a, b];
      break;
    }
  }
  if (!chosen) return null;
  const forward = xb >= xa ? chosen : chosen.slice().reverse();
  return {
    entry: forward[0].p,
    exit: forward[1].p,
    entrySide: forward[0].side,
    exitSide: forward[1].side,
  };
}
function closureCandidate(base, pieces, T) {
  const info = ISO.info(T),
    traceLength = 2 * H.acosh(Math.abs(info.trace) / 2),
    pieceLength = pieces.reduce((n, p) => n + p.length, 0),
    u = ISO.apply(T, base.endpoints[0]),
    v = ISO.apply(T, base.endpoints[1]),
    a = base.endpoints[0],
    b = base.endpoints[1],
    axisError = Math.min(
      H.abs(H.sub(u, a)) + H.abs(H.sub(v, b)),
      H.abs(H.sub(u, b)) + H.abs(H.sub(v, a))
    );
  return {
    info,
    traceLength,
    pieceLength,
    axisError,
    valid:
      info.kind === 'hyperbolic' && axisError < 1e-8 && Math.abs(pieceLength - traceLength) < 1e-8,
  };
}
function wrappedGeodesicResult(o) {
  const domain = resolve(o.parents[1]);
  let source;
  try {
    source =
      o.mode === 'axis'
        ? axisFromWord(o.parents[1], o.word)
        : o.mode === 'matrixAxis'
          ? o.sourceGeo
            ? {
                geo: o.sourceGeo,
                transform: decodeIsometryTransform(o.matrix),
                length: o.sourceLength,
              }
            : GroupAction.axisFromMatrix(decodeIsometryTransform(o.matrix))
          : resolve(o.parents[0]);
  } catch (e) {
    return { kind: 'error', error: e.message };
  }
  if (!source?.geo) return { kind: 'error', error: 'Choose a geodesic, segment or ray.' };
  if (!domain || domain.kind !== 'domain' || !domain.pairs.length)
    return { kind: 'error', error: 'Choose a fundamental domain with side pairings.' };
  const cap = Math.max(1, Math.min(200, Math.floor(objectNumber(o.cap) || 50))),
    base = source.geo,
    by = HyperDomain.augmentPairs(
      domain.domain,
      domain.pairs.map((pair) => ({ ...pair, map: groupWordMap(pair, domain.domain) }))
    ),
    pieces = [],
    crossings = [];
  let T = ISO.identity(),
    forced = null,
    error = '';
  for (let step = 0; step < cap; step++) {
    let polygon, piece, entry, exit;
    if (o.mode === 'matrixAxis' || o.mode === 'axis') {
      // Pull the moving axis back into the fixed Dirichlet chart. Rebuilding a distant
      // polygon after dozens of compositions can collapse its vertices at |z|≈1.
      const inverse = ISO.inverse(T),
        local = H.geodesicFromPoints(
          ISO.apply(inverse, base.endpoints[0]),
          ISO.apply(inverse, base.endpoints[1])
        ),
        localForced = forced && { point: ISO.apply(inverse, forced.point), side: forced.side };
      polygon = domain.domain;
      piece = geodesicPieceInDomain(
        local,
        local.endpoints[0],
        local.endpoints[1],
        polygon,
        localForced,
        !!o.axisFallback
      );
      if (piece && !piece.vertex) {
        entry = ISO.apply(T, piece.entry);
        exit = ISO.apply(T, piece.exit);
      }
    } else {
      polygon = domain.domain.map((z) => ISO.apply(T, z));
      piece = geodesicPieceInDomain(
        base,
        base.endpoints[0],
        base.endpoints[1],
        polygon,
        forced,
        !!o.axisFallback
      );
      entry = piece?.entry;
      exit = piece?.exit;
    }
    if (piece?.vertex) {
      error =
        'The geodesic meets a domain vertex; wrapping is undefined there. Use an axis word instead.';
      break;
    }
    if (!piece) {
      error = 'The geodesic left the domain without a paired exit.';
      break;
    }
    const inverse = ISO.inverse(T),
      a = ISO.apply(inverse, entry),
      b = ISO.apply(inverse, exit),
      geo = H.geodesicFromPoints(a, b),
      length = H.dist(a, b);
    pieces.push({
      a,
      b,
      geo,
      length,
      points: H.geodesicSegmentSamples(geo, a, b, 24),
      entrySide: piece.entrySide,
      exitSide: piece.exitSide,
    });
    if (o.axisFallback && Number.isFinite(source.length) && Math.abs(length - source.length) < 1e-8)
      return wrappedSuccess(o, pieces, [], source.transform, {
        traceLength: source.length,
        pieceLength: length,
      });
    const gen = by.get(piece.exitSide);
    if (!gen) {
      error = 'The geodesic crossed an unpaired domain side.';
      break;
    }
    const stepMap = ISO.inverse(gen.map);
    crossings.push({ side: piece.exitSide, partner: gen.target, index: gen.index, map: stepMap });
    T = ISO.compose(T, stepMap);
    const candidate = closureCandidate(base, pieces, T);
    if (candidate.valid) {
      const resultCandidate =
        o.mode === 'axis' && Number.isFinite(source.length)
          ? { ...candidate, closureTraceLength: candidate.traceLength, traceLength: source.length }
          : candidate;
      return wrappedSuccess(o, pieces, crossings, T, resultCandidate);
    }
    forced = { point: exit, side: gen.target };
  }
  if (o.mode === 'matrixAxis' && o.allowMatrixLiftFallback !== false)
    return matrixAxisLiftResult(o, source);
  return {
    kind: 'wrapped',
    ok: false,
    closed: false,
    pieces,
    crossings,
    error: `The geodesic did not close after ${pieces.length} pieces.${error ? ' ' + error : ''}`,
  };
}
function wrappedSuccess(o, pieces, crossings, closure, candidate) {
  const length = candidate.pieceLength,
    liftBranches = [];
  if (o.lifts) {
    const domain = resolve(o.parents[1]),
      by = HyperDomain.augmentPairs(
        domain.domain,
        domain.pairs.map((pair) => ({ ...pair, map: groupWordMap(pair, domain.domain) }))
      ),
      levels = HyperDomain.genericLayers(
        domain.domain,
        [...by.values()],
        Math.max(1, Math.min(4, o.liftLayers || 2))
      );
    for (const rec of levels.flat().slice(1))
      for (const piece of pieces) {
        const a = ISO.apply(rec.T, piece.a),
          b = ISO.apply(rec.T, piece.b),
          geo = H.geodesicFromPoints(a, b);
        liftBranches.push(H.geodesicSegmentSamples(geo, a, b, 24));
      }
  }
  return {
    kind: 'wrapped',
    ok: true,
    closed: true,
    pieces,
    crossings,
    word: crossings.map((x) => x.index),
    length,
    traceLength: candidate.traceLength,
    primitive: Math.abs(candidate.traceLength - candidate.pieceLength) > 1e-8,
    closure,
    lengthError: Math.abs(length - (candidate.closureTraceLength ?? candidate.traceLength)),
    label: o.word || '',
    showLength: o.showLength !== false,
    lifts: !!o.lifts,
    liftBranches,
    axisFallback: !!o.axisFallback,
  };
}
function groupWordMap(pair, polygon, invert = false) {
  return invert ? ISO.inverse(pair.map) : pair.map;
}
function axisFromWord(domainId, input) {
  const domain = resolve(domainId);
  if (!domain || domain.kind !== 'domain') throw Error('Choose a fundamental domain.');
  const parsed = parseGroupWord(domain, input),
    info = ISO.info(parsed.transform);
  if (info.kind !== 'hyperbolic')
    throw Error('The element is ' + info.kind + '; no translation axis.');
  const [a, b, c, d] = info.matrix.flat(),
    roots = [];
  if (Math.abs(c) < 1e-14) {
    roots.push(H.C(1, 0));
    if (Math.abs(d - a) > 1e-14) roots.push(H.fromUhp(H.C(b / (d - a), 0)));
  } else {
    const disc = Math.sqrt(Math.max(0, (d - a) * (d - a) + 4 * b * c));
    for (const x of [(a - d + disc) / (2 * c), (a - d - disc) / (2 * c)])
      roots.push(H.fromUhp(H.C(x, 0)));
  }
  if (roots.length !== 2) throw Error('Could not determine the axis endpoints.');
  return {
    geo: H.geodesicFromPoints(roots[0], roots[1]),
    word: parsed.normalized,
    transform: parsed.transform,
    length: info.length,
  };
}
function parseGroupWord(domain, text) {
  const input = String(text || '').trim(),
    tokens = /\s/.test(input)
      ? input.split(/\s+/).filter(Boolean)
      : /^[A-Za-z]+$/.test(input)
        ? [...input]
        : input
          ? [input]
          : [];
  if (!tokens.length) throw Error('Enter a word in the generators.');
  let transform = ISO.identity(),
    signed = [];
  for (const token of tokens) {
    const m = /^(-?)([A-Za-z]|\d+)(?:⁻¹|\^-1|\^\{-1\})?$/.exec(token);
    if (!m) throw Error('Cannot parse generator ' + token + '.');
    const base = m[2];
    let index;
    if (/^[A-Za-z]$/.test(base)) {
      index = base.toLowerCase().charCodeAt(0) - 96;
    } else index = Number(base);
    const pair = domain.pairs[index - 1];
    if (!pair) throw Error('Unknown generator ' + base + '.');
    const inverse =
      !!m[1] ||
      base !== base.toLowerCase() ||
      token.includes('⁻¹') ||
      token.includes('^-1') ||
      token.includes('^{-1}');
    signed.push(inverse ? -pair.index : pair.index);
    transform = ISO.compose(transform, groupWordMap(pair, domain.domain, inverse));
  }
  let normalized = [...signed],
    g = /^g([2-6])$/.exec(domain.preset || '');
  if (g) normalized = HyperDomain.normalForm(normalized, Number(g[1]));
  let normalTransform = ISO.identity();
  for (const k of normalized) {
    const pair = domain.pairs[Math.abs(k) - 1];
    normalTransform = ISO.compose(normalTransform, groupWordMap(pair, domain.domain, k < 0));
  }
  return {
    transform: normalTransform,
    signed: normalized,
    normalized: normalized.map((k) => (k < 0 ? '-' : '') + Math.abs(k)).join(' '),
  };
}
function tilingPlacementTransform(o) {
  if (!o.parents?.[0]) return null;
  const centre = resolve(o.parents[0])?.point;
  if (!centre) return null;
  const guide = o.parents[1] && resolve(o.parents[1])?.point,
    local = guide && H.mobiusMinus(guide, centre),
    angle = local && H.abs(local) > 1e-12 ? Math.atan2(local.y, local.x) : 0;
  return (z) => H.mobiusPlus(centre, H.rot(z, angle));
}
function regularTilingResult(o) {
  const p = objectNumber(o.p),
    q = objectNumber(o.q),
    domain = clipDomainPoints(o),
    turn = tilingRotation(o, domain),
    base = rotateTilingData(
      o.layers !== undefined
        ? cachedRegularTiling(
            p,
            q,
            objectNumber(o.layers),
            tilingExtentOf(o),
            objectNumber(tilingRadiusExpression(o))
          )
        : H.seedTessellation(p, q, o.depth),
      turn
    );
  if (!domain || domain.length < 3 || o.fillDomain === false) {
    const map = domain ? null : tilingPlacementTransform(o);
    return map
      ? transformResult({ kind: 'tessellation', tessellation: base }, map).tessellation
      : base;
  }
  const meets = (tile) => geodesicPolygonsMeet(tile, domain),
    source = base.layers || [base.polygons],
    layers = source.map((layer) => layer.filter(meets));
  let depth = source.length;
  while (true) {
    const expanded = rotateTilingData(H.regularTiling(p, q, depth + 1), turn),
      next = expanded.layers?.[depth];
    if (!next) break;
    const kept = next.filter(meets);
    if (!kept.length) break;
    layers.push(kept);
    depth++;
  }
  return {
    ...base,
    layers,
    polygons: layers.flat(),
    domainFill: true,
    domainFillLayers: layers.length,
    groupRotation: turn.angle,
  };
}
function reflectionGroup(points, depth) {
  let polys = [points],
    front = [points];
  const keys = new Set([
    points
      .map((p) => p.x.toFixed(5) + ',' + p.y.toFixed(5))
      .sort()
      .join('|'),
  ]);
  for (let d = 0; d < depth; d++) {
    const next = [];
    for (const poly of front)
      for (let i = 0; i < poly.length; i++) {
        const mirror = poly.map((z) =>
            H.reflectPoint(z, H.geodesicFromPoints(poly[i], poly[(i + 1) % poly.length]))
          ),
          key = mirror
            .map((p) => p.x.toFixed(5) + ',' + p.y.toFixed(5))
            .sort()
            .join('|');
        if (!keys.has(key)) {
          keys.add(key);
          polys.push(mirror);
          next.push(mirror);
        }
      }
    front = next;
  }
  return polys;
}
// A measurement is only made when the picked objects can be measured together; a pick that cannot be measured
// reports in the status bar and leaves the scene alone (no object, nothing selected as pending agreement).
