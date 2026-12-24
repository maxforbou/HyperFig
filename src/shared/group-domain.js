// Pure hyperbolic group/domain engine. Injected into hyperfig.html and used directly in tests.
var HyperDomain = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clonePoints = (pts) => pts.map((z) => ({ x: z.x, y: z.y }));
  function area(pts) {
    return H.polygonArea(pts);
  }
  function angleSum(pts, start) {
    return start + area(pts) - TAU;
  }
  function shortlex(a, b) {
    if (a.length !== b.length) return a.length - b.length;
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  }
  function inverseWord(w) {
    return w
      .slice()
      .reverse()
      .map((x) => -x);
  }
  function freeReduce(w) {
    const out = [];
    for (const x of w) {
      if (out.length && out.at(-1) === -x) out.pop();
      else out.push(x);
    }
    return out;
  }
  function rotations(w) {
    return w.map((_, i) => w.slice(i).concat(w.slice(0, i)));
  }
  function relator(g) {
    const w = [];
    for (let i = 1; i <= g; i++) w.push(2 * i - 1, 2 * i, -2 * i + 1, -2 * i);
    return w;
  }
  function normalForm(input, g) {
    let w = freeReduce(input),
      R = relator(g),
      limit = 200;
    const variants = [...rotations(R), ...rotations(inverseWord(R))];
    while (limit-- > 0) {
      let best = w,
        bestExtended = false,
        n = w.length;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j <= n; j++) {
          const part = w.slice(i, j),
            L = part.length;
          if (L * 2 < R.length) continue;
          for (const V of variants)
            for (let k = 0; k + L <= V.length; k++) {
              if (V.slice(k, k + L).some((x, i) => x !== part[i])) continue;
              const right = V.slice(k + L),
                left = V.slice(0, k),
                candidate = freeReduce([
                  ...w.slice(0, i),
                  ...inverseWord([...right, ...left]),
                  ...w.slice(j),
                ]);
              if (shortlex(candidate, best) < 0) {
                best = candidate;
                bestExtended = true;
              }
            }
        }
      w = best;
      if (!bestExtended) break;
    }
    return w;
  }
  function wordString(w) {
    return w.join(',');
  }
  function pointsInConvex(pt, poly) {
    let total = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length],
        side = H.cross(H.sub(b, a), H.sub(pt, a));
      total += side >= -1e-10 ? 1 : -1;
    }
    return Math.abs(total) === poly.length;
  }
  function regularPolygon(n, angle) {
    const cot = (x) => 1 / Math.tan(x),
      R = Math.acosh(cot(Math.PI / n) * cot(angle / 2)),
      rho = Math.tanh(R / 2);
    return Array.from({ length: n }, (_, i) =>
      H.scale(
        H.C(Math.cos(Math.PI / 2 + (TAU * i) / n), Math.sin(Math.PI / 2 + (TAU * i) / n)),
        rho
      )
    );
  }
  function operatorPair(a, b, c, d, reflected = false) {
    return ISO.pairMap(a, b, c, d, reflected);
  }
  function pairingIsometric(polygon, source, target, reflected = false) {
    const n = polygon.length,
      A = polygon[source % n],
      B = polygon[(source + 1) % n],
      C = polygon[target % n],
      D = polygon[(target + 1) % n],
      la = H.dist(A, B),
      lb = H.dist(C, D);
    if (Math.abs(la - lb) > 1e-8)
      throw Error(
        `Sides have unequal hyperbolic lengths: ${la.toFixed(8)} versus ${lb.toFixed(8)}.`
      );
    const map = reflected ? operatorPair(A, B, D, C, false) : operatorPair(A, B, C, D, true),
      centre = H.scale(polygon.reduce(H.add, H.C()), 1 / n),
      image = apply(map, centre);
    if (pointsInConvex(image, polygon))
      throw Error('Side pairing does not take the domain to the far side.');
    return { source, target, reflected, map, length: la, targetLength: lb };
  }
  function apply(T, z) {
    return ISO.apply(T, z);
  }
  function tileTransform(poly, T) {
    return poly.map((z) => apply(T, z));
  }
  function pairSpec(polygon, source, target, reflection = true) {
    return pairingIsometric(polygon, source, target, reflection);
  }
  function makePairs(polygon, recipe) {
    const maps = [];
    for (const [a, b, orientation = 'reverse'] of recipe)
      maps.push(pairingIsometric(polygon, a, b, orientation === 'reverse'));
    const n = polygon.length,
      seen = new Map();
    for (const pair of maps) {
      if (seen.has(pair.source) || seen.has(pair.target))
        throw Error(
          'Each side can occur in at most one pairing: ' +
            maps.map((p) => [p.source, p.target].join('→')).join(', ')
        );
      seen.set(pair.source, pair.target);
      seen.set(pair.target, pair.source);
    }
    return maps.map((p, i) => ({ ...p, label: String(i + 1), index: i + 1 }));
  }
  function augmentPairs(polygon, pairs) {
    const bySide = new Map();
    for (const p of pairs) {
      bySide.set(p.source, p);
      bySide.set(p.target, {
        ...p,
        source: p.target,
        target: p.source,
        map: ISO.inverse(p.map),
        reflected: p.reflected,
      });
    }
    return bySide;
  }
  function recipe4g(g) {
    const out = [];
    for (let i = 0; i < g; i++)
      out.push([4 * i, 4 * i + 2, 'reverse'], [4 * i + 1, 4 * i + 3, 'reverse']);
    return out;
  }
  function oppositeRecipe(n) {
    return Array.from({ length: n / 2 }, (_, i) => [i, i + n / 2, 'reverse']);
  }
  function preset(key, genus = 2) {
    if (key === 'wiman1' || key === 'wiman2') {
      const g = Number(genus);
      if (!Number.isInteger(g) || g < 2 || g > 8)
        throw Error('Wiman presets need an integer genus from 2 to 8.');
      const type = key === 'wiman1' ? 1 : 2,
        n = type === 1 ? 4 * g + 2 : 4 * g,
        angle = type === 1 ? (2 * Math.PI) / (2 * g + 1) : Math.PI / (2 * g),
        tiling = type === 1 ? [n, 2 * g + 1, 'vertices'] : [n, n, 'vertices'];
      return polygonPreset(
        key,
        n,
        angle,
        oppositeRecipe(n),
        `Wiman type ${type === 1 ? 'I' : 'II'}, genus ${g}: regular ${n}-gon with opposite sides paired (angles ${angleText(angle)}).`,
        { genus: g, tiling }
      );
    }
    if (key === 'picard' || key === 'bring') return explicitSurfacePreset(key);
    if (key === 'bolza')
      return polygonPreset(
        'bolza',
        8,
        Math.PI / 4,
        oppositeRecipe(8),
        'Opposite sides of the regular hyperbolic octagon (angles π/4), paired with reversed boundary direction.'
      );
    if (key === 'klein')
      return polygonPreset(
        'klein',
        14,
        (2 * Math.PI) / 7,
        [
          [0, 5, 'reverse'],
          [1, 10, 'reverse'],
          [2, 7, 'reverse'],
          [3, 12, 'reverse'],
          [4, 9, 'reverse'],
          [6, 11, 'reverse'],
          [8, 13, 'reverse'],
        ],
        'Regular hyperbolic 14-gon (angles 2π/7), with the numeral side pairing shown in Fig. 1 of arXiv 2111.14699.'
      );
    const m = /^g([2-6])$/.exec(key);
    if (m) {
      const g = +m[1];
      return polygonPreset(
        key,
        4 * g,
        (2 * Math.PI) / (4 * g),
        recipe4g(g),
        `Standard surface pairing of the regular ${4 * g}-gon (angles ${(2 * Math.PI) / (4 * g)}).`
      );
    }
    return null;
  }
  function explicitSurfacePreset(key) {
    const picard = key === 'picard',
      n = picard ? 24 : 20,
      even = picard ? 0.826445825140535 : 0.945741609003172,
      odd = picard ? 0.855599677167352 : 0.899453719973931;
    const pairing = picard
      ? [7, 18, 9, 20, 11, 22, 13, 0, 15, 2, 17, 4, 19, 6, 21, 8, 23, 10, 1, 12, 3, 14, 5, 16]
      : [9, 12, 15, 10, 13, 16, 19, 14, 17, 0, 3, 18, 1, 4, 7, 2, 5, 8, 11, 6];
    const points = Array.from({ length: n }, (_, k) => {
      const angle = picard ? ((k - 5) * Math.PI) / 12 : (k / 10 - 1 / 2) * Math.PI,
        radius = k % 2 ? odd : even;
      return H.C(radius * Math.cos(angle), radius * Math.sin(angle));
    });
    const recipe = pairing.flatMap((target, source) =>
        source < target ? [[source, target, 'reverse']] : []
      ),
      g = picard ? 3 : 4;
    return surfacePreset(
      key,
      points,
      recipe,
      picard
        ? 'Picard curve: the Dirichlet domain centred at the order-12 point for T3.3.'
        : 'Bring curve: the Dirichlet domain centred at the order-5 point for T4.2.',
      { genus: g, tiling: null }
    );
  }
  function polygonPreset(key, n, angle, recipe, note, extra = {}) {
    const points = regularPolygon(n, angle).map((z) =>
      key === 'klein' ? H.rot(z, -Math.PI / n) : z
    );
    return surfacePreset(key, points, recipe, note, extra);
  }
  function surfacePreset(key, points, recipe, note, extra = {}) {
    const n = points.length,
      pairs = makePairs(points, recipe),
      paper = PAPER_SIDE_NUMBERS[key],
      sideNumbers = paper
        ? Array.from(
            { length: n },
            (_, side) => paper[(key === 'bolza' ? n - 1 - side : n - side + n) % n]
          )
        : Array.from(
            { length: n },
            (_, side) =>
              pairs.find((p) => p.source === side || p.target === side)?.index ?? side + 1
          );
    return { ...extra, key, n, points, pairs, recipe, note, kind: 'surface', sideNumbers };
  }

  function numericLabelPairs(pairs) {
    const out = pairs.map((p) => ({ ...p, label: String(p.index % 7 || 7) }));
    return out;
  }
  const PAPER_SIDE_NUMBERS = {
    klein: [5, 2, 4, 1, 3, 7, 2, 6, 1, 5, 7, 4, 6, 3],
    bolza: [2, 1, 4, 3, 2, 1, 4, 3],
  };
  function generators(polygon, pairs) {
    const by = augmentPairs(polygon, pairs),
      out = [];
    for (const p of by.values()) out.push(p);
    return out;
  }
  function validateReflection() {
    return {
      type: 'reflection',
      valid: true,
      text: 'reflection group (Coxeter polygon)',
      cycles: [],
    };
  }
  function validateSurface(polygon, pairs) {
    const n = polygon.length,
      by = augmentPairs(polygon, pairs),
      angles = H.polygonAngles(polygon),
      complete = pairs.length * 2 === n,
      parent = Array.from({ length: n }, (_, i) => i),
      find = (i) => {
        while (parent[i] !== i) {
          parent[i] = parent[parent[i]];
          i = parent[i];
        }
        return i;
      },
      union = (a, b) => {
        parent[find(a)] = find(b);
      };
    // Endpoint identification is an equivalence relation. Following one outgoing side
    // is not sufficient when direct and reverse identifications are mixed.
    for (const p of pairs)
      for (const offset of [0, 1]) {
        const source = (p.source + offset) % n,
          image = apply(p.map, polygon[source]),
          a = polygon[p.target % n],
          b = polygon[(p.target + 1) % n],
          target = H.dist(image, a) < H.dist(image, b) ? p.target % n : (p.target + 1) % n;
        union(source, target);
      }
    const cycles = [];
    for (let start = 0; start < n; start++) {
      if (find(start) !== start) continue;
      const vertices = [];
      for (let i = 0; i < n; i++) if (find(i) === start) vertices.push(i);
      const sum = vertices.reduce((s, i) => s + angles[i], 0);
      cycles.push({ vertices, sum, targetRatio: sum / TAU });
    }
    if (!complete)
      return {
        type: 'partial',
        valid: false,
        text: `partial gluing: ${pairs.length} of ${n / 2} pairs`,
        cycles,
      };
    const orientable = [...by.values()].every((p) => !p.map.reflection),
      withOrders = cycles.map((c) => ({
        ...c,
        order: c.sum > 1e-12 ? Math.round(TAU / c.sum) : 0,
      })),
      failures = withOrders.filter((c) => c.order < 1 || Math.abs(c.sum - TAU / c.order) > 1e-7),
      // V − E + F = number of cycles − number of pairs + 1.
      characteristic = cycles.length - pairs.length + 1,
      genus = orientable ? 1 - characteristic / 2 : 2 - characteristic,
      orders = withOrders.filter((c) => c.order > 1).map((c) => c.order),
      orientableText = orientable ? 'orientable' : 'non-orientable';
    let type = orders.length ? 'orbifold' : 'closed',
      text = orders.length
        ? `orbifold, signature (${genus}; ${orders.join(', ')}), ${orientableText}`
        : orientable
          ? `closed surface of genus ${genus}`
          : `closed non-orientable surface of genus ${genus}`;
    if (failures.length) {
      type = 'warning';
      const f = failures[0],
        index = withOrders.indexOf(f) + 1,
        ratio = f.sum / Math.PI,
        rounded = Math.round(ratio),
        amount =
          f.sum > TAU + 1e-7 && Math.abs(ratio - rounded) < 1e-7 ? `${rounded}π` : angleText(f.sum);
      text =
        f.sum > TAU + 1e-7
          ? `Not a hyperbolic surface or orbifold: vertex cycle ${index} sums to ${amount} (more than 2π).`
          : `Not a hyperbolic surface or orbifold: vertex cycle ${index} sums to ${amount}, needs 2π/k.`;
    }
    return {
      type,
      valid: !failures.length,
      text,
      cycles: withOrders,
      orientable,
      genus,
      orders,
      characteristic,
    };
  }
  function angleText(v) {
    const r = v / Math.PI,
      rounded = Math.abs(r - Math.round(r)) < 1e-7;
    return (
      r.toFixed(8) +
      'π (≈ ' +
      (rounded ? '2π/' + Math.round(2 / r) : v.toFixed(6) + ' radians') +
      ')'
    );
  }
  class SpatialKey {
    constructor(tol = 1e-8) {
      this.tol = tol;
      this.cell = 1e-5;
      this.bins = new Map();
      this.count = 0;
    }
    where(p) {
      return [Math.floor(p.x / this.cell), Math.floor(p.y / this.cell)];
    }
    add(p) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
      const [x, y] = this.where(p);
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++) {
          const b = this.bins.get(i + ',' + j) || [];
          for (const q of b) if (H.dist(p, q) <= this.tol) return false;
        }
      const b = this.bins.get(x + ',' + y) || [];
      b.push(p);
      this.bins.set(x + ',' + y, b);
      this.count++;
      return true;
    }
  }
  function tiny(points) {
    if (typeof size !== 'function' || typeof toScreen !== 'function') return false;
    let a,
      d = 0;
    for (const p of points)
      for (const q of points)
        if (p !== q) {
          const s = Math.hypot(toScreen(p).x - toScreen(q).x, toScreen(p).y - toScreen(q).y);
          d = Math.max(d, s);
        }
    return d < 0.5;
  }
  function genericLayers(polygon, gens, layers = 2, base = H.C(0.013, 0.007), includeTiny = false) {
    const seen = new SpatialKey(1e-8),
      levels = [[{ T: ISO.identity(), points: clonePoints(polygon), word: [] }]];
    seen.add(base);
    for (let depth = 1; depth < layers; depth++) {
      const next = [],
        dedup = seen,
        total = levels.reduce((n, level) => n + level.length, 0);
      for (const record of levels.at(-1))
        for (const gen of gens) {
          const T = ISO.compose(gen.map, record.T),
            tile = tileTransform(polygon, T),
            point = apply(T, base);
          if ((!includeTiny && tiny(tile)) || !dedup.add(point)) continue;
          if (total + next.length >= 20000)
            throw Error('More than 20,000 polygons; reduce Coronas.');
          next.push({ T, points: tile, word: [...record.word, gen] });
        }
      if (!next.length) break;
      levels.push(next);
    }
    return levels;
  }
  function vertexCoronaLayers(polygon, pairs, layers = 2) {
    const by = augmentPairs(polygon, pairs),
      identity = { T: ISO.identity(), points: clonePoints(polygon), word: [] },
      recipes = [...by.values()],
      levels = [[identity]],
      seen = new SpatialKey(1e-8),
      base = H.C(0.013, 0.007),
      cell = 1e-6,
      bin = (z) => `${Math.floor(z.x / cell)},${Math.floor(z.y / cell)}`;
    seen.add(base);
    for (let depth = 1; depth < layers; depth++) {
      const bins = new Map();
      for (const rec of levels.flat())
        for (const z of rec.points) {
          const k = bin(z);
          if (!bins.has(k)) bins.set(k, []);
          bins.get(k).push(z);
        }
      const touches = (points) => {
        for (const z of points) {
          const bx = Math.floor(z.x / cell),
            by = Math.floor(z.y / cell);
          for (let dx = -1; dx <= 1; dx++)
            for (let dy = -1; dy <= 1; dy++)
              for (const q of bins.get(`${bx + dx},${by + dy}`) || [])
                if (H.abs(H.sub(z, q)) < cell) return true;
        }
        return false;
      };
      const previous = levels.flat(),
        next = [],
        queue = [...previous];
      for (let at = 0; at < queue.length; at++) {
        const rec = queue[at];
        for (const gen of recipes) {
          const T = ISO.compose(gen.map, rec.T),
            tile = tileTransform(polygon, T),
            point = apply(T, base);
          if (!touches(tile) || !seen.add(point)) continue;
          const image = { T, points: tile, word: [...rec.word, gen] };
          next.push(image);
          queue.push(image);
          if (previous.length + next.length >= 20000)
            throw Error('More than 20,000 polygons; reduce Coronas.');
        }
      }
      if (!next.length) break;
      levels.push(next);
    }
    return levels;
  }
  function normalSurfaceLayers(polygon, pairs, layers = 2) {
    const by = augmentPairs(polygon, pairs),
      recipes = [...by.values()],
      levels = [[{ T: ISO.identity(), points: clonePoints(polygon), word: [] }]],
      seen = new Set(['']),
      g = pairs.length / 2;
    for (let depth = 1; depth < layers; depth++) {
      const next = [],
        total = levels.reduce((n, level) => n + level.length, 0);
      for (const rec of levels.at(-1))
        for (const gen of recipes) {
          const letter = gen.source < gen.target ? gen.index : -gen.index,
            w = normalForm([...rec.word, letter], g),
            key = wordString(w);
          if (seen.has(key)) continue;
          seen.add(key);
          if (total + next.length >= 20000)
            throw Error('More than 20,000 polygons; reduce Coronas.');
          const T = ISO.compose(gen.map, rec.T);
          next.push({ T, points: tileTransform(polygon, T), word: w });
        }
      levels.push(next);
    }
    return levels;
  }
  return {
    clonePoints,
    regularPolygon,
    oppositeRecipe,
    pairingIsometric,
    makePairs,
    augmentPairs,
    preset,
    recipe4g,
    shortlex,
    inverseWord,
    freeReduce,
    relator,
    normalForm,
    wordString,
    validateReflection,
    validateSurface,
    genericLayers,
    vertexCoronaLayers,
    normalSurfaceLayers,
    tileTransform,
    angleText,
    SpatialKey,
    pointsInConvex,
  };
})();
