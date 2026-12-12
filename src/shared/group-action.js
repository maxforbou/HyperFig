// Group-action helpers for the Group tab and the Dirichlet-domain systole search.
// This deliberately uses Dirichlet tiles and matrices of deck transformations only.
// It uses ordinary side-pairing matrices and direct geometric equivalence only.
(function (root) {
  'use strict';
  if (!root.H && typeof HyperGeometry !== 'undefined') root.H = HyperGeometry;
  if (!root.ISO && typeof ISO !== 'undefined') root.ISO = ISO;
  if (!root.HyperTriangle && typeof HyperTriangle !== 'undefined')
    root.HyperTriangle = HyperTriangle;
  if (!root.HyperDomain && typeof HyperDomain !== 'undefined') root.HyperDomain = HyperDomain;
  const qaEPS = 1e-7;
  function axisFromMatrix(M) {
    const info = root.ISO.info(M);
    if (info.kind !== 'hyperbolic')
      throw Error('The element is ' + info.kind + '; no translation axis.');
    const [a, b, c, d] = info.matrix.flat(),
      roots = [];
    if (Math.abs(c) < 1e-14) {
      roots.push(root.H.C(1, 0));
      if (Math.abs(d - a) > 1e-14) roots.push(root.H.fromUhp(root.H.C(b / (d - a), 0)));
    } else {
      const disc = Math.sqrt(Math.max(0, (d - a) * (d - a) + 4 * b * c)),
        first = (a - d + disc) / (2 * c),
        second = (a - d - disc) / (2 * c),
        large = Math.abs(first) >= Math.abs(second) ? first : second,
        small = Math.abs(large) > 1e-15 ? -b / (c * large) : large === first ? second : first;
      for (const x of [large, small]) roots.push(root.H.fromUhp(root.H.C(x, 0)));
    }
    if (roots.length !== 2) throw Error('Could not determine the axis endpoints');
    return { geo: root.H.geodesicFromEndpoints(...roots), transform: M, length: info.length };
  }
  function axisKey(g) {
    return g.endpoints
      .map((z) => [z.x.toFixed(7), z.y.toFixed(7)].join(','))
      .sort()
      .join('|');
  }
  function sameAxis(a, b, eps = 1e-6) {
    return [0, 1].some((reverse) =>
      a.endpoints.every(
        (z, i) =>
          root.H.abs(
            root.H.sub(root.H.unit(z), root.H.unit(b.endpoints[i === 0 ? reverse : 1 - reverse]))
          ) < eps
      )
    );
  }
  const NAMED_ACTIONS = {
    bolza: 'T2.1',
    klein: 'T3.1',
    picard: 'T3.3',
    bring: 'T4.2',
    macbeath: 'T7.1',
  };
  function angularPair(g) {
    return g.endpoints.map((z) => Math.atan2(z.y, z.x)).sort((a, b) => a - b);
  }
  function quotientClasses(candidates, elements) {
    // Direct geometric matching under the finite Dirichlet set. The angular index only
    // accelerates lookup: every proposed match is checked again at both endpoints.
    const remaining = new Set(candidates.map((_, i) => i)),
      cell = 1e-4,
      buckets = new Map(),
      out = [];
    const key = (a, b) => a + ',' + b;
    for (const i of remaining) {
      const pair = angularPair(candidates[i].axis);
      for (const delta0 of [-1, 0, 1])
        for (const delta1 of [-1, 0, 1]) {
          const k = key(Math.floor(pair[0] / cell) + delta0, Math.floor(pair[1] / cell) + delta1),
            list = buckets.get(k) || [];
          list.push(i);
          buckets.set(k, list);
        }
    }
    const closeAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 2e-5;
    while (remaining.size) {
      const index = remaining.values().next().value,
        candidate = candidates[index],
        representative = { ...candidate, equivalents: [candidate] };
      remaining.delete(index);
      out.push(representative);
      const matches = new Set();
      for (const M of elements) {
        const mapped = { endpoints: candidate.axis.endpoints.map((z) => root.ISO.apply(M, z)) },
          pair = angularPair(mapped),
          near = buckets.get(key(Math.floor(pair[0] / cell), Math.floor(pair[1] / cell))) || [];
        for (const other of near)
          if (remaining.has(other)) {
            const target = angularPair(candidates[other].axis);
            if (closeAngle(pair[0], target[0]) && closeAngle(pair[1], target[1]))
              matches.add(other);
          }
      }
      for (const other of matches) {
        remaining.delete(other);
        representative.equivalents.push(candidates[other]);
      }
    }
    return out;
  }
  function enterData(domainId, preset, kind, centre) {
    if (preset === 'triangleSurface' || Object.hasOwn(NAMED_ACTIONS, preset)) {
      const id = Object.hasOwn(NAMED_ACTIONS, preset) ? NAMED_ACTIONS[preset] : domainId;
      const action = root.HyperTriangle.recordOf(id),
        data = root.HyperTriangle.domain(action, centre || 'r');
      return {
        polygon: data.points,
        elements: data.kernel,
        boundaryPairs: data.sides,
        action,
        finite: true,
      };
    }
    throw Error('Complete systole lists require one of the named surfaces.');
  }
  function matrixKey(M) {
    const z = root.ISO.apply(M, root.H.C());
    return z.x.toFixed(7) + ',' + z.y.toFixed(7);
  }
  function boundedElements(data, bound) {
    const generators = data.boundaryPairs.flatMap((side) => [side.M, root.ISO.inverse(side.M)]),
      centre = root.H.C(),
      seen = new Set(),
      all = [];
    const add = (M) => {
      const key = matrixKey(M);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    };
    add(root.ISO.identity());
    let levels = [root.ISO.identity()];
    // Finite, centre-connected Dirichlet expansion. Every retained candidate is also
    // compared geometrically with every candidate axis, not only with BFS words.
    for (let depth = 0; depth < 100 && levels.length; depth++) {
      const next = [];
      for (const M of levels)
        for (const gen of generators) {
          const N = root.ISO.compose(gen, M),
            displacement = root.H.dist(centre, root.ISO.apply(N, centre));
          if (displacement > bound + 1e-8 || !add(N)) continue;
          all.push(N);
          next.push(N);
        }
      levels = next;
    }
    if (levels.length) throw Error('The finite Dirichlet-radius expansion did not terminate.');
    return all;
  }
  function complete(data, L) {
    // The finite-search bound below is due to Craig D. Hodgson and Jeffrey R. Weeks.
    // If rho = max_{z in D} d(c,z), then a closed geodesic of length <= L has a lift
    // starting in D. Its endpoint lies in a translate in B(c,L,rho), and every tile met
    // by that lift lies in B(c,L,2rho). Thus only translations with d(c,gc) <= L+2rho
    // need to be considered. The finite Dirichlet expansion supplies matrices in this ball.
    // Named quotients are searched through their Dirichlet side pairings in this
    // finite centre-connected ball, using only ordinary deck-transformation products.
    const centre = root.H.C(),
      rho = Math.max(...data.polygon.map((z) => root.H.dist(centre, z))),
      bound = L + 2 * rho,
      axes = [];
    const visit = (rec) => {
      if (rec.info.kind !== 'hyperbolic') return;
      let axis;
      try {
        axis = axisFromMatrix(rec.M);
      } catch (e) {
        return;
      }
      if (axis.length < L + qaEPS) {
        const g = axis.geo;
        // Deduplicate unoriented numeric axes before direct quotient-element matching.
        if (!axes.some((existing) => sameAxis(existing.axis, g, 2e-5)))
          axes.push({
            axis: g,
            key: axisKey(g),
            length: axis.length,
            transform: rec.M,
            word: rec.word,
            displacement: 2 * root.H.artanh(root.H.abs(root.ISO.apply(rec.M, centre))),
          });
      }
    };
    const elements = boundedElements(data, bound);
    for (const element of elements) visit({ M: element, info: root.ISO.info(element) });
    let shortest = Infinity;
    for (const axis of axes) shortest = Math.min(shortest, axis.length);
    const systoles = axes.filter((axis) => Math.abs(axis.length - shortest) < 1e-7);
    return {
      bound,
      rho,
      elements,
      axes: axes.sort((a, b) => a.length - b.length),
      systoles: quotientClasses(systoles, elements),
      length: shortest,
    };
  }
  function namedSystoles(data) {
    // A shortest transformation already present supplies only a finite search bound;
    // the displayed answers are recomputed from all side-pairing products inside it.
    let L = Infinity;
    for (const element of data.elements) {
      const M = element.M || element,
        info = root.ISO.info(M);
      if (info.kind === 'hyperbolic') L = Math.min(L, info.length);
    }
    if (!Number.isFinite(L))
      throw Error('No hyperbolic element was found in the initial Dirichlet tiles.');
    const out = complete(data, L + 1e-7);
    if (out.systoles.length) {
      delete out.axes;
      return out;
    }
    throw Error('No systole was found in the finite Dirichlet-radius expansion.');
  }
  function quotedSystoles(domainId, preset = 'triangleSurface', centre = 'r') {
    const data = enterData(domainId, preset, null, centre);
    if (!data.finite) throw Error('Complete systole lists are implemented for named surfaces.');
    return namedSystoles(data);
  }
  function matrixAxisCopy(matrix) {
    return JSON.parse(JSON.stringify(matrix));
  }
  root.GroupAction = {
    axisFromMatrix,
    axisKey,
    sameAxis,
    enterData,
    boundedElements,
    quotientClasses,
    complete,
    namedSystoles,
    quotedSystoles,
    matrixAxisCopy,
  };
})(typeof window !== 'undefined' ? window : globalThis);
