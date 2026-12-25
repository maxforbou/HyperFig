(() => {
  const {
    getPattern,
    signs,
    gram,
    realizable,
    det,
    inverse,
    eigenSymmetric,
    normalsFromGram,
    gramOfRows,
    quantities,
    sidesFromGram,
    geodesic,
    figure,
    combinations,
    solve,
    solveRaw,
    lawData,
    signedSides,
    classify,
    measuredSides,
    displayQuantities,
    positiveCrossedMeasurements,
    lawC,
    lawS,
    sameType,
    finiteSide,
    sidesL2,
    makeSolution,
    decorate,
    sameSolution,
  } = GTRI;
  function crossedIdentityLaws(p, sol, add) {
    const vertexNames = ['α', 'β', 'γ'],
      vertexTex = ['\\alpha', '\\beta', '\\gamma'],
      sideNames = ['a', 'b', 'c'];
    const us = p.types.map((t, i) => (t === 'U' ? i : -1)).filter((i) => i >= 0),
      canonical = us.length === 3 ? 0 : us.length === 2 ? 1 : 2;
    let x = us[0];
    if (sol) {
      const crossings = figure(sol).crossings,
        actual = us.filter((k) => crossings[k]);
      if (actual.length === 1) x = actual[0];
      else if (actual.length > 1)
        throw Error('More than one crossing vertex: ' + actual.join(', '));
      else if (sol.middle != null) x = sol.middle;
      else if (us.length === 1) x = us[0];
    } else if (us.length === 1) x = us[0];
    const rotation = (canonical - x + 3) % 3,
      ordinary = p.types.findIndex((type) => type !== 'U'),
      otherU = us.find((k) => k !== x),
      // Preserve both the crossing and the type roles. In IUU the sole ordinary
      // vertex is canonical alpha; beta is the actual crossing, not a rotation of
      // the other U into the ordinary position.
      toActual =
        us.length === 1 || us.length === 3
          ? (k) => (k - rotation + 3) % 3
          : (k) => (k === 0 ? ordinary : k === 1 ? x : otherU),
      fromActual =
        us.length === 1 || us.length === 3
          ? (k) => (k + rotation) % 3
          : (k) => (k === ordinary ? 0 : k === x ? 1 : 2),
      same = (i) => p.types[toActual((i + 1) % 3)] === p.types[toActual((i + 2) % 3)],
      fin = [0, 1, 2].filter((i) => finiteSide(p, toActual(i))),
      V = (k, tex) => (tex ? vertexTex[toActual(k)] : vertexNames[toActual(k)]),
      S = (i) => sideNames[toActual(i)],
      Ct = (k, tex = false) => {
        const type = p.types[toActual(k)];
        return type === 'A'
          ? '1'
          : (type === 'I' ? (tex ? '\\cos ' : 'cos ') : tex ? '\\cosh ' : 'cosh ') + V(k, tex);
      },
      St = (k, tex = false) => {
        const type = p.types[toActual(k)];
        return type === 'A'
          ? '0'
          : (type === 'I' ? (tex ? '\\sin ' : 'sin ') : tex ? '\\sinh ' : 'sinh ') + V(k, tex);
      },
      Phi = (i, tex = false) =>
        (same(i) ? (tex ? '\\cosh ' : 'cosh ') : tex ? '\\sinh ' : 'sinh ') + S(i),
      Psi = (i, tex = false) =>
        (same(i) ? (tex ? '\\sinh ' : 'sinh ') : tex ? '\\cosh ' : 'cosh ') + S(i);
    add(
      `Crossed figure: the plain laws with cosh -> -cosh at the crossed vertex ${V(canonical)} and C -> -C for every side.`,
      `\\text{Crossed figure: }\\cosh\\mapsto-\\cosh\\text{ at the crossed vertex }` +
        `${vertexTex[x]}\\text{ and }C\\mapsto-C\\text{ for every side.}`,
      () => 0
    );
    const sameValue = (p, i) => p.types[(i + 1) % 3] === p.types[(i + 2) % 3],
      values = (s) => {
        const measured = positiveCrossedMeasurements(s),
          mapped = toActual;
        return {
          C: (k) =>
            p.types[mapped(k)] === 'A'
              ? 1
              : p.types[mapped(k)] === 'I'
                ? Math.cos(measured[mapped(k)])
                : Math.cosh(measured[mapped(k)]),
          S: (k) =>
            p.types[mapped(k)] === 'A'
              ? 0
              : p.types[mapped(k)] === 'I'
                ? Math.sin(measured[mapped(k)])
                : Math.sinh(measured[mapped(k)]),
          Phi: (i) =>
            sameValue(p, toActual(i))
              ? Math.cosh(measured[3 + toActual(i)])
              : Math.sinh(measured[3 + toActual(i)]),
          Psi: (i) =>
            sameValue(p, toActual(i))
              ? Math.sinh(measured[3 + toActual(i)])
              : Math.cosh(measured[3 + toActual(i)]),
        };
      },
      product = (factors, tex) => {
        if (factors.some((factor) => factor === '0')) return null;
        const kept = factors.filter((factor) => factor !== '1');
        // Expand products in the sheet's order, including its cyclic variants.
        const key = (factor) => {
          const name = factor.slice(factor.lastIndexOf(' ') + 1),
            side = sideNames.includes(name);
          return side ? sideNames.indexOf(name) : vertexNames.indexOf(name);
        };
        const name0 = kept[0]?.slice(kept[0].lastIndexOf(' ') + 1),
          name1 = kept[1]?.slice(kept[1].lastIndexOf(' ') + 1);
        if (
          (sideNames.includes(name0) && sideNames.includes(name1)) ||
          (vertexNames.includes(name0) && vertexNames.includes(name1))
        ) {
          const ordered = [kept[0], kept[1]].sort((a, b) => key(a) - key(b));
          kept.splice(0, 2, ...ordered);
        }
        return kept.length ? kept.join(tex ? '\\,' : ' ') : '1';
      },
      terms = (parts, tex) => {
        let result = '';
        for (const [sign, factors] of parts) {
          const rendered = product(
            factors.map((factor) => factor(tex)),
            tex
          );
          if (rendered === null) continue;
          if (!result) result = (sign < 0 ? (tex ? '-' : '−') : '') + rendered;
          else result += (sign < 0 ? (tex ? ' - ' : ' − ') : ' + ') + rendered;
        }
        return result || '0';
      },
      law = (i, left, check, parts) => {
        const text = terms(parts, false),
          latex = terms(parts, true);
        add(left(false) + ' = ' + text, left(true) + '=' + latex, (s) => {
          const V = values(s),
            value = (factor) => {
              if (factor === '0' || factor === '1') return Number(factor);
              const split = factor.lastIndexOf(' '),
                kind = factor.slice(0, split),
                name = factor.slice(split + 1),
                displayed = vertexNames.includes(name)
                  ? vertexNames.indexOf(name)
                  : sideNames.indexOf(name);
              if (displayed < 0) throw Error('Unknown identity factor ' + factor);
              const k = fromActual(displayed),
                side = sideNames.includes(name);
              if (kind === 'cos') return V.C(k);
              if (kind === 'sin') return V.S(k);
              if (kind === 'cosh') return side ? (same(k) ? V.Phi(k) : V.Psi(k)) : V.C(k);
              if (kind === 'sinh') return side ? (same(k) ? V.Psi(k) : V.Phi(k)) : V.S(k);
              throw Error('Unknown factor ' + factor);
            },
            result = check(V),
            expected = parts.reduce((sum, [sign, parts]) => {
              const product = parts.reduce(
                (product, factor) =>
                  product * value(typeof factor === 'function' ? factor(false) : factor),
                1
              );
              return sum + sign * product;
            }, 0);
          return Math.abs(result - expected) / Math.max(1, Math.abs(result), Math.abs(expected));
        });
      };
    const i = (k) => (k + 1) % 3,
      j = (k) => (k + 2) % 3;
    if (us.length === 1)
      for (const k of fin) {
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            [
              [k < 2 ? -1 : 1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
              [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
            ]
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k < 2 ? -1 : 1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    else if (us.length === 2)
      for (const k of fin) {
        const first =
          k === 0
            ? [
                [-1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
                [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
              ]
            : k === 1
              ? [
                  [1, [(tex) => Phi(j(k), tex), (tex) => Phi(i(k), tex)]],
                  [1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
                ]
              : [
                  [1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
                  [-1, [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)]],
                ];
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            first
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k === 1 ? 1 : -1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    else
      for (const k of fin) {
        if (fin.length === 3)
          law(
            k,
            (tex) => Phi(k, tex),
            (V) => V.Phi(k),
            [
              [1, [(tex) => Phi(i(k), tex), (tex) => Phi(j(k), tex)]],
              [
                k === 0 ? 1 : -1,
                [(tex) => Psi(i(k), tex), (tex) => Psi(j(k), tex), (tex) => Ct(k, tex)],
              ],
            ]
          );
        law(
          k,
          (tex) => Ct(k, tex),
          (V) => V.C(k),
          [
            [1, [(tex) => Ct(i(k), tex), (tex) => Ct(j(k), tex)]],
            [
              k === 0 ? 1 : -1,
              [(tex) => St(i(k), tex), (tex) => St(j(k), tex), (tex) => Phi(k, tex)],
            ],
          ]
        );
      }
    if (fin.length === 3)
      add(
        `${St(0)} / ${Psi(0)} = ${St(1)} / ${Psi(1)} = ${St(2)} / ${Psi(2)}`,
        `\\frac{${St(0, 1)}}{${Psi(0, 1)}}=\\frac{${St(1, 1)}}{${Psi(1, 1)}}=\\frac{${St(2, 1)}}{${Psi(2, 1)}}`,
        (s) => {
          const V = values(s),
            ratios = [0, 1, 2].map((k) => V.S(k) / V.Psi(k));
          return (Math.max(...ratios) - Math.min(...ratios)) / Math.max(...ratios.map(Math.abs));
        }
      );
  }

  function identities(pattern, crossed, ctx) {
    const p = getPattern(pattern);
    crossed = !!crossed;
    ctx = ctx || {};
    const sol = ctx.solution || null,
      out = [];
    const middle = sol && sol.middle != null ? sol.middle : 0;
    const vertexNames = ['α', 'β', 'γ'],
      vertexTex = ['\\alpha', '\\beta', '\\gamma'],
      sideNames = ['a', 'b', 'c'];
    const vName = (k, tex) => (tex ? vertexTex[k] : vertexNames[k]);
    const sN = (i) => sideNames[i],
      vN = (k, tex) => vName(k, tex);
    const Ct = (k, tex) =>
      p.types[k] === 'I'
        ? tex
          ? `\\cos ${vN(k, 1)}`
          : `cos ${vN(k)}`
        : p.types[k] === 'A'
          ? '1'
          : (p.name === 'UUU' && crossed && k === middle ? '−' : '') +
            (tex ? `\\cosh ${vN(k, 1)}` : `cosh ${vN(k)}`);
    const St = (k, tex) =>
      p.types[k] === 'I'
        ? tex
          ? `\\sin ${vN(k, 1)}`
          : `sin ${vN(k)}`
        : tex
          ? `\\sinh ${vN(k, 1)}`
          : `sinh ${vN(k)}`;
    const Phi = (i, tex) =>
      sameType(p, i)
        ? tex
          ? `\\cosh ${sN(i, 1)}`
          : `cosh ${sN(i)}`
        : tex
          ? `\\sinh ${sN(i, 1)}`
          : `sinh ${sN(i)}`;
    const Psi = (i, tex) =>
      sameType(p, i)
        ? tex
          ? `\\sinh ${sN(i, 1)}`
          : `sinh ${sN(i)}`
        : tex
          ? `\\cosh ${sN(i, 1)}`
          : `cosh ${sN(i)}`;
    const prod = (a, b, tex) => (a === '1' ? b : b === '1' ? a : `${a}${tex ? '\\,' : ' '}${b}`);
    function add(text, latex, check) {
      out.push({ text, latex, check });
    }
    const L = (s) =>
      lawData(
        p,
        s.gramCrossed !== undefined ? s.gramCrossed : crossed,
        s.plainVertices || s.vertices
      );
    const phiV = (i, s) => (sameType(p, i) ? Math.sign(s) * Math.cosh(s) : Math.sinh(s)),
      psiV = (i, s) => (sameType(p, i) ? Math.sinh(s) : Math.cosh(s));
    const rel = (a, b) => Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
    const fin = [0, 1, 2].filter((i) => finiteSide(p, i));
    if (crossed) {
      crossedIdentityLaws(p, sol, add);
      return out;
    }
    if (fin.some((i) => sameType(p, i)))
      add(
        'Sides are signed (spec 3b): for a side between vertices of the same type, "cosh s" means sgn(s)·cosh s and "sinh s" is signed.',
        '\\text{signed sides}',
        () => 0
      );
    for (const i of fin) {
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      add(
        `${Phi(i)} = (${Ct(i)} + ${prod(Ct(j), Ct(k))}) / (${prod(St(j), St(k))})`,
        `${Phi(i, 1)}=\\frac{${Ct(i, 1)}+${prod(Ct(j, 1), Ct(k, 1), 1)}}{${prod(St(j, 1), St(k, 1), 1)}}`,
        (s) => {
          const D = L(s),
            m = measuredSides(s);
          return rel(phiV(i, m[i]), (D.C[i] + D.C[j] * D.C[k]) / (D.S[j] * D.S[k]));
        }
      );
    }
    if (fin.length === 3) {
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3,
          k = (i + 2) % 3,
          eps = p.types[i] === 'I' ? 1 : -1;
        add(
          `${Ct(i)} = (${eps > 0 ? '−' : ''}${Phi(i)} + ${prod(Phi(j), Phi(k))}) / (${prod(Psi(j), Psi(k))})`,
          `${Ct(i, 1)}=\\frac{${eps > 0 ? '-' : ''}${Phi(i, 1)}+${prod(Phi(j, 1), Phi(k, 1), 1)}}{${prod(Psi(j, 1), Psi(k, 1), 1)}}`,
          (s) => {
            const D = L(s),
              m = measuredSides(s);
            return rel(
              D.C[i],
              (-eps * phiV(i, m[i]) + phiV(j, m[j]) * phiV(k, m[k])) /
                (psiV(j, m[j]) * psiV(k, m[k]))
            );
          }
        );
      }
      add(
        `${St(0)} / ${Psi(0)} = ${St(1)} / ${Psi(1)} = ${St(2)} / ${Psi(2)}`,
        `\\frac{${St(0, 1)}}{${Psi(0, 1)}}=\\frac{${St(1, 1)}}{${Psi(1, 1)}}=\\frac{${St(2, 1)}}{${Psi(2, 1)}}`,
        (s) => {
          const D = L(s),
            m = measuredSides(s),
            r = [0, 1, 2].map((i) => D.S[i] / psiV(i, m[i]));
          return (Math.max(...r) - Math.min(...r)) / Math.max(...r.map(Math.abs));
        }
      );
    }
    if (p.types.every((t) => t === 'A'))
      add('The ideal triangle is unique up to isometry.', '\\alpha=\\beta=\\gamma=0', () => 0);
    if (p.types.filter((t) => t === 'A').length === 2 && p.types.includes('U'))
      add(
        'The orthogeodesic length γ is the only invariant; all sides are infinite.',
        '\\gamma>0,\\quad a=b=c=\\infty',
        () => 0
      );
    if (p.types.filter((t) => t === 'A').length === 2 && !p.types.includes('U'))
      add(
        'One finite angle α; the other two vertices are ideal and every side is infinite.',
        '0<\\alpha<\\pi',
        () => 0
      );
    // Spec 3d: right-angle subcases (plain figures only).
    const right =
      ctx.right ||
      (sol && sol.type === 'plain'
        ? [0, 1, 2].filter(
            (k) => p.types[k] === 'I' && Math.abs(sol.vertices[k] - Math.PI / 2) < 1e-12
          )
        : []);
    const M = (s) => measuredSides(s).map(Math.abs),
      A = (s, k) => s.vertices[k];
    for (const r of right) {
      if (p.types[r] !== 'I') continue;
      if (p.types.every((t) => t === 'I')) {
        const j = (r + 1) % 3,
          k = (r + 2) % 3,
          h = sN(r),
          a = sN(j),
          b = sN(k),
          al = vN(j),
          be = vN(k);
        add(
          `Right triangle (right angle at vertex ${r + 1}): cosh ${h} = cosh ${a} cosh ${b}`,
          `\\cosh ${sN(r, 1)}=\\cosh ${sN(j, 1)}\\cosh ${sN(k, 1)}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[r]), Math.cosh(m[j]) * Math.cosh(m[k]));
          }
        );
        add(
          `cosh ${h} = cot ${al} cot ${be}`,
          `\\cosh ${sN(r, 1)}=\\cot ${vN(j, 1)}\\cot ${vN(k, 1)}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[r]), 1 / Math.tan(A(s, j)) / Math.tan(A(s, k)));
          }
        );
        for (const [x, y] of [
          [j, k],
          [k, j],
        ]) {
          const X = vN(x),
            Y = vN(y),
            sx = sN(x),
            sy = sN(y);
          add(
            `sin ${X} = sinh ${sx} / sinh ${h};  cos ${X} = tanh ${sy} / tanh ${h};  tan ${X} = tanh ${sx} / sinh ${sy};  cos ${X} = cosh ${sx} sin ${Y}`,
            `\\sin ${vN(x, 1)}=\\tfrac{\\sinh ${sN(x, 1)}}{\\sinh ${sN(r, 1)}},\\ \\cos ${vN(x, 1)}=\\tfrac{\\tanh ${sN(y, 1)}}{\\tanh ${sN(r, 1)}},\\ \\tan ${vN(x, 1)}=\\tfrac{\\tanh ${sN(x, 1)}}{\\sinh ${sN(y, 1)}},\\ \\cos ${vN(x, 1)}=\\cosh ${sN(x, 1)}\\sin ${vN(y, 1)}`,
            (s) => {
              const m = M(s),
                t = A(s, x),
                u = A(s, y);
              return Math.max(
                rel(Math.sin(t), Math.sinh(m[x]) / Math.sinh(m[r])),
                rel(Math.cos(t), Math.tanh(m[y]) / Math.tanh(m[r])),
                rel(Math.tan(t), Math.tanh(m[x]) / Math.sinh(m[y])),
                rel(Math.cos(t), Math.cosh(m[x]) * Math.sin(u))
              );
            }
          );
        }
      }
      if (p.types.filter((t) => t === 'A').length === 1 && !p.types.includes('U')) {
        const q = [0, 1, 2].find((k) => p.types[k] === 'I' && k !== r),
          m0 = [0, 1, 2].find((k) => p.types[k] === 'A');
        add(
          `Right angle with an ideal vertex: cosh ${sN(m0)} = 1 / sin ${vN(q)}`,
          `\\cosh ${sN(m0, 1)}=\\frac{1}{\\sin ${vN(q, 1)}}`,
          (s) => {
            const m = M(s);
            return rel(Math.cosh(m[m0]), 1 / Math.sin(A(s, q)));
          }
        );
      }
      if (p.types.filter((t) => t === 'I').length === 2 && p.types.includes('U')) {
        const q = [0, 1, 2].find((k) => p.types[k] === 'I' && k !== r),
          u = [0, 1, 2].find((k) => p.types[k] === 'U');
        add(
          `Lambert quadrilateral (acute angle ${vN(q)}): cos ${vN(q)} = sinh ${sN(q)} sinh ${vN(u)};  cosh ${sN(u)} = cosh ${vN(u)} / sin ${vN(q)};  sinh ${sN(r)} = cot ${vN(q)} coth ${vN(u)}`,
          `\\cos ${vN(q, 1)}=\\sinh ${sN(q, 1)}\\sinh ${vN(u, 1)},\\ \\cosh ${sN(u, 1)}=\\frac{\\cosh ${vN(u, 1)}}{\\sin ${vN(q, 1)}},\\ \\sinh ${sN(r, 1)}=\\cot ${vN(q, 1)}\\coth ${vN(u, 1)}`,
          (s) => {
            const m = M(s),
              b = A(s, q),
              d = A(s, u);
            return Math.max(
              rel(Math.cos(b), Math.sinh(m[q]) * Math.sinh(d)),
              rel(Math.cosh(m[u]), Math.cosh(d) / Math.sin(b)),
              rel(Math.sinh(m[r]), 1 / Math.tan(b) / Math.tanh(d))
            );
          }
        );
      }
      if (p.types.filter((t) => t === 'U').length === 2 && p.types.includes('I')) {
        const j = (r + 1) % 3,
          k = (r + 2) % 3;
        add(
          `Right-angled pentagon: sinh ${sN(j)} sinh ${vN(k)} = cosh ${vN(j)};  sinh ${sN(k)} sinh ${vN(j)} = cosh ${vN(k)};  cosh ${sN(r)} = coth ${vN(j)} coth ${vN(k)}`,
          `\\sinh ${sN(j, 1)}\\sinh ${vN(k, 1)}=\\cosh ${vN(j, 1)},\\ \\sinh ${sN(k, 1)}\\sinh ${vN(j, 1)}=\\cosh ${vN(k, 1)},\\ \\cosh ${sN(r, 1)}=\\coth ${vN(j, 1)}\\coth ${vN(k, 1)}`,
          (s) => {
            const m = M(s),
              dj = A(s, j),
              dk = A(s, k);
            return Math.max(
              rel(Math.sinh(m[j]) * Math.sinh(dk), Math.cosh(dj)),
              rel(Math.sinh(m[k]) * Math.sinh(dj), Math.cosh(dk)),
              rel(Math.cosh(m[r]), 1 / Math.tanh(dj) / Math.tanh(dk))
            );
          }
        );
      }
      if (p.types.includes('A') && p.types.includes('U') && p.types.includes('I')) {
        const u = [0, 1, 2].find((k) => p.types[k] === 'U'),
          f = fin[0];
        add(
          `Right angle: sinh ${sN(f)} = 1 / sinh ${vN(u)}`,
          `\\sinh ${sN(f, 1)}=\\frac{1}{\\sinh ${vN(u, 1)}}`,
          (s) => {
            const m = M(s);
            return rel(Math.sinh(m[f]), 1 / Math.sinh(A(s, u)));
          }
        );
      }
    }
    return out;
  }
  Object.assign(GTRI, { identities });
})();
