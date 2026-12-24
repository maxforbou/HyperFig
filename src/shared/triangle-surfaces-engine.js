// Pure triangle-group quotient and Dirichlet-domain engine, loaded after ISOMETRY.
var HyperTriangle = (() => {
  'use strict';
  const C = H.C,
    EYE = () => C();
  const cache = new Map();
  const normalizePoint = (z) => C(z.x, z.y);
  const keyPoint = (z, n = 9) =>
    Math.round(z.x * 10 ** n) / 10 ** n + ',' + Math.round(z.y * 10 ** n) / 10 ** n;

  function parseWord(text) {
    const tokens =
      String(text)
        .replaceAll('*', ' ')
        .match(/[xyz]|\^-?\d+|\(|\)/g) || [];
    if (!tokens.length) throw Error('Cannot parse relator ' + text);
    let pos = 0;
    function sequence() {
      const out = [];
      while (pos < tokens.length && tokens[pos] !== ')') {
        let w,
          t = tokens[pos];
        if (t === '(') {
          pos++;
          w = sequence();
          if (tokens[pos] !== ')') throw Error('Unclosed parenthesis in ' + text);
          pos++;
        } else {
          w = [[t, 1]];
          pos++;
        }
        if (pos < tokens.length && tokens[pos].startsWith('^')) {
          let e = Number(tokens[pos++].slice(1));
          if (e < 0)
            w = w
              .slice()
              .reverse()
              .map(([g, s]) => [g, -s]);
          w = Array.from({ length: Math.abs(e) }, () => w).flat();
        }
        out.push(...w);
      }
      return out;
    }
    const word = sequence();
    if (pos !== tokens.length) throw Error('Unexpected parenthesis in ' + text);
    return word.map(([g, s]) => (s > 0 ? g : g.toUpperCase()));
  }

  // HLT coset enumeration of the trivial subgroup. This is the same presentation-level
  // computation as scripts/dirichlet.py, with no geometry stored in the quotient table.
  function toddCoxeter(input) {
    const rels = input.map(parseWord),
      cols = ['x', 'y', 'z', 'X', 'Y', 'Z'],
      idx = Object.fromEntries(cols.map((g, i) => [g, i]));
    const inverseCol = (col) => (col < 3 ? col + 3 : col - 3),
      table = [[-1, -1, -1, -1, -1, -1]],
      parents = [0];
    function find(a) {
      while (parents[a] !== a) {
        parents[a] = parents[parents[a]];
        a = parents[a];
      }
      return a;
    }
    function extend(c, col) {
      const n = table.length;
      table.push([-1, -1, -1, -1, -1, -1]);
      parents.push(n);
      table[c][col] = n;
      const g = cols[col];
      table[n][inverseCol(col)] = c;
      return n;
    }
    function coincide(a, b) {
      const queue = [[a, b]];
      while (queue.length) {
        [a, b] = queue.pop();
        a = find(a);
        b = find(b);
        if (a === b) continue;
        if (b < a) {
          const t = a;
          a = b;
          b = t;
        }
        parents[b] = a;
        for (let col = 0; col < 6; col++) {
          const t = table[b][col];
          if (t >= 0) table[t][inverseCol(col)] = find(t) === b ? -1 : table[t][inverseCol(col)];
          const ta = table[a][col];
          if (ta < 0) {
            if (t >= 0) {
              table[a][col] = t;
              table[t][inverseCol(col)] = a;
            }
          } else if (t >= 0) queue.push([ta, t]);
        }
      }
    }
    function scan(c, rel) {
      let f = c,
        i = 0,
        b = c,
        j = rel.length - 1;
      for (let guard = 0; guard < 10000; guard++) {
        while (i <= j && table[find(f)][idx[rel[i]]] >= 0) {
          f = find(table[find(f)][idx[rel[i]]]);
          i++;
        }
        if (i > j) {
          if (find(f) !== find(b)) coincide(f, b);
          return;
        }
        while (j >= i && table[find(b)][inverseCol(idx[rel[j]])] >= 0) {
          b = find(table[find(b)][inverseCol(idx[rel[j]])]);
          j--;
        }
        if (j < i) {
          coincide(f, b);
          return;
        }
        if (i === j) {
          const g = rel[i];
          f = find(f);
          b = find(b);
          table[f][idx[g]] = b;
          table[b][inverseCol(idx[g])] = f;
          return;
        }
        extend(find(f), idx[rel[i]]);
      }
      throw Error('Coset scan did not converge');
    }
    let c = 0;
    while (c < table.length) {
      if (find(c) === c) {
        for (const rel of rels) {
          if (find(c) !== c) break;
          scan(c, rel);
        }
        if (find(c) === c)
          for (let col = 0; col < 6; col++) if (table[find(c)][col] < 0) extend(find(c), col);
      }
      c++;
      if (table.length > 100000) throw Error('Too many cosets in triangle quotient');
    }
    const live = [];
    for (let i = 0; i < table.length; i++) if (find(i) === i) live.push(i);
    if (!live.length || live.length > 2000)
      throw Error('Unexpected triangle quotient size ' + live.length);
    const number = new Map(live.map((c, i) => [c, i])),
      perms = {};
    for (let k = 0; k < 3; k++) {
      const g = cols[k];
      perms[g] = live.map((c) => number.get(find(table[c][k])));
      const inv = Array(live.length).fill(0);
      for (let i = 0; i < live.length; i++) inv[perms[g][i]] = i;
      perms[cols[k + 3]] = inv;
    }
    return { order: live.length, perms };
  }
  function rotationAbout(z, angle) {
    return ISO.rotation(z, angle);
  }
  function triangleAction(action, centre = 'r') {
    if (!['p', 'q', 'r'].includes(centre)) throw Error('Centre must be p, q or r');
    const [p, q, r] = action.signature,
      cos = Math.cos,
      sin = Math.sin,
      pi = Math.PI;
    const a = pi / p,
      b = pi / q,
      c = pi / r,
      dCA = Math.acosh((cos(b) + cos(a) * cos(c)) / (sin(a) * sin(c))),
      A = C(Math.tanh(dCA / 2));
    const dCB = Math.acosh((cos(a) + cos(b) * cos(c)) / (sin(b) * sin(c))),
      B = H.rot(C(Math.tanh(dCB / 2)), Math.PI / r);
    const origin = centre === 'r' ? EYE() : centre === 'p' ? A : B,
      shift = ISO.make(C(1), H.neg(origin)),
      unshift = ISO.inverse(shift);
    const conjugate = (M) => ISO.compose(shift, ISO.compose(M, unshift));
    const Z0 = rotationAbout(EYE(), (2 * Math.PI) / r),
      X0 = rotationAbout(A, (2 * Math.PI) / p),
      Y0 = ISO.compose(ISO.inverse(X0), ISO.inverse(Z0));
    const mats = { x: conjugate(X0), y: conjugate(Y0), z: conjugate(Z0) };
    mats.X = ISO.inverse(mats.x);
    mats.Y = ISO.inverse(mats.y);
    mats.Z = ISO.inverse(mats.z);
    return { mats, shift };
  }
  function automatonCoset(record, quotient) {
    let coset = 0;
    for (const step of record.seq) {
      if (!Array.isArray(step) || step.length !== 2)
        throw Error('Malformed triangle-automaton word');
      const [kind, power] = step,
        g = 'xyz'[kind - 1];
      if (!g || !Number.isInteger(power) || power < 0)
        throw Error('Malformed triangle-automaton power');
      for (let i = 0; i < power; i++) coset = quotient.perms[g][coset];
    }
    return coset;
  }
  // Kernel translates of the triangle-group fundamental domain. Membership is decided only by
  // the finite quotient action on the exact automaton word; the established automaton supplies geometry.
  function kernelTiling(actionOrLabel, layers = 1) {
    const action = recordOf(actionOrLabel),
      count = Number(layers);
    if (!Number.isInteger(count) || count < 1) throw Error('Coronas must be a positive integer.');
    const quotient = toddCoxeter(action.relators);
    if (quotient.order !== action.order)
      throw Error(`${action.label}: quotient order ${quotient.order}, expected ${action.order}`);
    let raw,
      found = [];
    for (let depth = 1; depth <= 12; depth++) {
      raw = H.triangleTiling(...action.signature, depth, false);
      found = raw.automatonRecords
        .map((records, level) => ({
          level,
          accepted: records.filter((record) => automatonCoset(record, quotient) === 0),
        }))
        .filter((layer) => layer.accepted.length);
      if (found.length >= count) break;
      if (depth === 12)
        throw Error(
          `${action.label}: only ${found.length} nonempty kernel coronas found in 12 automaton levels`
        );
    }
    const selected = found.slice(0, count),
      automatonRecords = [],
      triangleLayers = [],
      polygonLayers = [];
    for (const { level, accepted } of selected) {
      const indices = new Set(
          accepted.map((record) => raw.automatonRecords[level].indexOf(record))
        ),
        stars = new Set(accepted.map((record) => record.starKey));
      const triangles = raw.triangleLayers[level].filter((_, index) =>
        indices.has(Math.floor(index / 2))
      );
      const polygons = raw.polygonLayers[level].filter((poly) => stars.has(poly.starKey));
      if (!triangles.length || !polygons.length)
        throw Error(
          `${action.label}: could not associate kernel words with automaton geometry in corona ${level + 1}`
        );
      automatonRecords.push(accepted);
      triangleLayers.push(triangles);
      polygonLayers.push(polygons);
    }
    return {
      ...raw,
      automatonRecords,
      triangleLayers,
      polygonLayers,
      triangles: triangleLayers.flat(),
      polygons: polygonLayers.flat(),
      kernelVerified: true,
      layerWordCounts: automatonRecords.map((layer) => layer.length),
      sourceLayers: selected.map((layer) => layer.level + 1),
      quotientOrder: quotient.order,
    };
  }
  function kernelElements(action, quotient, centre) {
    const { mats } = triangleAction(action, centre),
      letters = 'xyzXYZ',
      probe = C(0.123, 0.0456),
      seen = new Set([keyPoint(probe)]);
    const key = (M) => keyPoint(ISO.apply(M, probe));
    seen.add(key(ISO.identity()));
    let front = [{ M: ISO.identity(), coset: 0 }],
      kernel = [];
    for (let depth = 0; depth < 60; depth++) {
      const next = [];
      for (const rec of front)
        for (const g of letters) {
          const M = ISO.compose(rec.M, mats[g]),
            keyM = key(M);
          if (seen.has(keyM)) continue;
          const w = ISO.apply(M, probe);
          if (H.abs(w) > 0.9995) continue;
          seen.add(keyM);
          const coset = quotient.perms[g][rec.coset],
            item = { M, coset };
          next.push(item);
          if (coset === 0) kernel.push(M);
        }
      front = next;
    }
    return kernel;
  }
  function dirichlet(kernel) {
    const pts = kernel
      .map((M) => {
        const w = ISO.apply(M, EYE());
        return { M, w, d: 2 * H.artanh(H.abs(w)) };
      })
      .filter((x) => H.abs(x.w) > 1e-9)
      .sort((a, b) => a.d - b.d)
      .slice(0, 400);
    const lines = pts.map((x) => ({ u: H.unit(x.w), h: Math.tanh(x.d / 2), M: x.M, d: x.d }));
    let poly = [C(-1, -1), C(1, -1), C(1, 1), C(-1, 1)];
    const used = [];
    for (const line of lines) {
      const next = [];
      let changed = false;
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i],
          B = poly[(i + 1) % poly.length],
          fa = H.dot(A, line.u) - line.h,
          fb = H.dot(B, line.u) - line.h;
        if (fa <= 1e-12) next.push(A);
        if (fa < 0 !== fb < 0 && Math.abs(fa - fb) > 1e-15) {
          next.push(H.lerp(A, B, fa / (fa - fb)));
          changed = true;
        }
        if (fa > 1e-12) changed = true;
      }
      if (changed) used.push(line);
      poly = next;
    }
    const clean = [];
    for (const z of poly) if (!clean.length || H.abs(H.sub(z, clean.at(-1))) > 1e-9) clean.push(z);
    if (clean.length > 1 && H.abs(H.sub(clean[0], clean.at(-1))) < 1e-9) clean.pop();
    poly = clean;
    const sides = poly.map((A, i) => {
      const B = poly[(i + 1) % poly.length],
        mid = H.scale(H.add(A, B), 0.5);
      let best = null,
        error = Infinity;
      for (const line of used) {
        const e = Math.abs(H.dot(mid, line.u) - line.h);
        if (e < error) {
          error = e;
          best = line;
        }
      }
      return best;
    });
    const inverse = sides.map((s) => ISO.inverse(s.M)),
      distance = (A, B) => {
        const a1 = ISO.apply(A, C(0.123, 0.0456)),
          b1 = ISO.apply(B, C(0.123, 0.0456)),
          a2 = ISO.apply(A, C(-0.271, 0.083)),
          b2 = ISO.apply(B, C(-0.271, 0.083));
        return Math.max(H.abs(H.sub(a1, b1)), H.abs(H.sub(a2, b2)));
      },
      pairing = inverse.map((N) => {
        let best = -1,
          error = Infinity;
        for (let i = 0; i < sides.length; i++) {
          const e = distance(sides[i].M, N);
          if (e < error) {
            error = e;
            best = i;
          }
        }
        if (error > 1e-4) throw Error('Could not match Dirichlet side inverses: ' + error);
        return best;
      });
    const kleinToDisk = (k) => H.scale(k, 1 / (1 + Math.sqrt(Math.max(0, 1 - H.abs2(k))))),
      points = poly.map(kleinToDisk).map(normalizePoint);
    let systole = Infinity;
    for (const M of kernel) {
      const length = ISO.info(M).length;
      if (length !== null) systole = Math.min(systole, length);
    }
    return { points, klein: poly, sides, pairing, systole };
  }
  function recordOf(actionOrLabel) {
    if (typeof actionOrLabel === 'object') return actionOrLabel;
    const label = String(actionOrLabel);
    for (const a of TRIANGLE_SURFACE_DATA) {
      if (a.label === label) return a;
      const alias = (a.triangleAliases || []).find((x) => x.label === label);
      if (alias)
        return {
          ...alias,
          genus: a.genus,
          order: alias.order || 0,
          systole: a.systole,
          aliases: a.aliases,
          parentLabel: a.label,
        };
    }
    throw Error('Unknown triangle surface ' + label);
  }
  function aliasActions(action) {
    return [action, ...(action.triangleAliases || []).map((a) => recordOf(a.label))];
  }

  function domain(actionOrLabel, centre = 'r') {
    const action = recordOf(actionOrLabel),
      key = action.label + '/' + centre;
    if (cache.has(key)) return cache.get(key);
    const quotient = toddCoxeter(action.relators);
    if (quotient.order !== action.order)
      throw Error(`${action.label}: quotient order ${quotient.order}, expected ${action.order}`);
    const kernel = kernelElements(action, quotient, centre);
    let result,
      fallback = false;
    try {
      result = dirichlet(kernel);
    } catch (error) {
      if (centre === 'r') throw error;
      const base = domain(action, 'r'),
        shift = triangleAction(action, centre).shift,
        unshift = ISO.inverse(shift);
      fallback = true;
      result = {
        ...base,
        points: base.points.map((z) => ISO.apply(shift, z)),
        klein: base.points.map((z) => H.klein(ISO.apply(shift, z))),
        sides: base.sides.map((side) => ({
          ...side,
          M: ISO.compose(shift, ISO.compose(side.M, unshift)),
        })),
        pairing: base.pairing.slice(),
        centre,
        recentred: true,
      };
    }
    const computedSystole = result.systole,
      out = {
        ...result,
        action,
        centre,
        kernel,
        quotient,
        computedSystole,
        fallback,
        systole:
          Math.abs(computedSystole - action.systole) <= 2e-6 ? computedSystole : action.systole,
      };
    cache.set(key, out);
    return out;
  }
  function triangleGeometryGlobal(actionOrLabel, centre) {
    return triangleAction(recordOf(actionOrLabel), centre).shift;
  }
  function clearCache() {
    cache.clear();
  }
  return {
    parseWord,
    toddCoxeter,
    triangleAction,
    automatonCoset,
    kernelTiling,
    kernelElements,
    dirichlet,
    domain,
    clearCache,
    recordOf,
    aliasActions,
    triangleGeometryGlobal,
  };
})();
