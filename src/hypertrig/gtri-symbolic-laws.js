(() => {
  const {
    texNames,
    E,
    is,
    number,
    zero,
    one,
    variable,
    name,
    evaluate,
    sum,
    neg,
    sub,
    mul,
    div,
    power,
    pow2,
    sqrt,
    abs,
    definition,
    mathNames,
    fn,
    literal,
    sameType,
    finiteSide,
    epsilon,
    psi,
    sigma,
    substitute,
    depends,
    initial,
    forward,
    prettyTex,
    productParts,
    compactCrossedTerm,
  } = GTRISymbolic;
  function rowsFor(p, law, base, C, order, context) {
    return [...new Set(order)]
      .filter((i) => !base.C[i] && C[i] && (i < 3 ? p.types[i] !== 'A' : finiteSide(p, i - 3)))
      .map((i) => {
        let x = C[i],
          inverse;
        if (i < 3 && p.types[i] === 'I') {
          const signed = law.supplements.has(i) ? neg(x) : x;
          inverse = law.supplements.has(i)
            ? sub(number(Math.PI), fn('arccos', x))
            : fn('arccos', x);
          x = signed;
        } else inverse = fn(i < 3 || sameType(p, i - 3) ? 'arccosh' : 'arsinh', abs(x));
        const value = evaluate(inverse, context),
          transform = i < 3 && p.types[i] === 'I' ? x : abs(x),
          physicalSign = i < 3 ? law.vertexSigns[i] : law.sideSigns[i - 3],
          scope = { ...context, physicalSign },
          functionName =
            i < 3 && p.types[i] === 'I'
              ? '\\cos'
              : i < 3 || sameType(p, i - 3)
                ? '\\cosh'
                : '\\sinh';
        return {
          index: i,
          name: texNames[i],
          expression: x,
          transformTex: functionName + '{' + texNames[i] + '}=' + prettyTex(transform, scope),
          inverseTex: texNames[i] + '=' + prettyTex(inverse, scope),
          expandedTex:
            texNames[i] + '=' + prettyTex(inverse, { ...scope, expandDefinitions: true }),
          tex: '$$' + texNames[i] + '=' + prettyTex(inverse, scope) + '$$',
          value,
          rawValue: evaluate(x, context),
        };
      });
  }
  function readerVertex(p, law, i) {
    const suffix = law.supplements.has(i) || law.vertexSigns[i] < 0 ? '-' : '';
    return suffix + '\\' + (p.types[i] === 'I' ? 'cos' : 'cosh') + ' ' + texNames[i];
  }
  function gramCondition(p, law) {
    const C = [0, 1, 2].map((i) => readerVertex(p, law, i));
    const squared = (term) =>
      term.startsWith('-')
        ? '\\left(' + term + '\\right)^2'
        : term.replace(/^(\\(?:cos|cosh|sin|sinh)) /, '$1^{2}');
    return String.raw`1-${squared(C[0])}-${squared(C[1])}-${squared(C[2])}-2(${C[0]})(${C[1]})(${C[2]})<0`;
  }
  function lawConditions(p, law) {
    const conditions = [];
    for (let i = 0; i < 3; i++) {
      if (p.types[i] === 'I') conditions.push('0<' + texNames[i] + '<\\pi');
      else if (p.types[i] === 'U') conditions.push('\\cosh ' + texNames[i] + '>1');
      if (!finiteSide(p, i)) continue;
      conditions.push(
        '\\' +
          (sameType(p, i) ? 'cosh' : 'sinh') +
          ' ' +
          texNames[i + 3] +
          '>' +
          (sameType(p, i) ? '1' : '0')
      );
    }
    conditions.push(gramCondition(p, law));
    return conditions.join(',\\qquad ');
  }
  function validNumericBranch(p, law, base, C, rows, context, extra) {
    if (!base.numericValues) return true;
    const tolerance = 1e-9;
    for (const row of rows) {
      const x = row.rawValue,
        sign = row.index < 3 ? law.vertexSigns[row.index] : law.sideSigns[row.index - 3];
      if (!Number.isFinite(x)) return false;
      if (row.index < 3 && p.types[row.index] === 'I') {
        if (Math.abs(x) > 1 + tolerance) return false;
      } else if (x * sign < -tolerance * Math.max(1, Math.abs(x))) return false;
      if (
        (row.index < 3 && p.types[row.index] === 'U') ||
        (row.index >= 3 && sameType(p, row.index - 3))
      )
        if (Math.abs(x) < 1 - tolerance) return false;
    }
    const vertices = C.slice(0, 3).map((x) => evaluate(x, context));
    if (!vertices.every(Number.isFinite)) return false;
    const [A, B, D] = vertices,
      determinant = 1 - 2 * A * B * D - A * A - B * B - D * D;
    if (!(determinant < 0)) return false;
    if (extra.validRoot) {
      const [actual, expected] = extra.validRoot.map((x) => evaluate(x, context));
      if (
        !(Math.abs(actual - expected) <= 1e-8 * Math.max(1, Math.abs(actual), Math.abs(expected)))
      )
        return false;
    }
    return true;
  }
  function makeResult(p, law, base, C, order, context, extra = {}) {
    const rows = rowsFor(p, law, base, C, order, context);
    const values = base.values.map(
      (x, i) => rows.find((r) => r.index === i)?.value ?? evaluate(x, context)
    );
    const branch = {
      order,
      rows,
      values,
      condition: extra.condition || lawConditions(p, law),
      definitions: extra.definitions || [],
      linearLimit: extra.linearLimit,
      law,
    };
    const complete = C.every((x, i) =>
      i < 3 ? p.types[i] === 'A' || x : !finiteSide(p, i - 3) || x
    );
    if (
      !complete ||
      (base.numericValues && !validNumericBranch(p, law, base, C, rows, context, extra))
    )
      return null;
    return branch;
  }
  function quadraticDomain(p, law, index, root) {
    const physicalSign = index < 3 ? law.vertexSigns[index] : law.sideSigns[index - 3];
    const scope = { physicalSign };
    const x = prettyTex(root, scope),
      same = index >= 3 && sameType(p, index - 3);
    let result =
      index < 3
        ? p.types[index] === 'I'
          ? '-1<' + x + '<1'
          : '1<' + prettyTex(abs(root), scope)
        : same
          ? '1<' + prettyTex(abs(root), scope)
          : x + '\\neq 0';
    if (index >= 3 && !same) result = physicalSign < 0 ? x + '<0' : '0<' + x;
    return result;
  }
  function universalQuadratics(p, law, base, context) {
    const vertices = base.C.slice(0, 3)
        .map((x, i) => (x ? i : -1))
        .filter((i) => i >= 0),
      sides = [0, 1, 2].filter((i) => finiteSide(p, i) && base.C[i + 3]),
      branches = [],
      definitions = [];
    const aux = (label, expression) => {
      const used = new Set([...base.names, ...definitions.map((d) => d.name)]);
      let name = label;
      for (let k = 0; used.has(name); k++) name = label + '_' + k;
      definitions.push({ name, expression, tex: name + '=' + prettyTex(expression, context) });
      return definition(name, expression);
    };
    let index = -1,
      candidates,
      seed,
      unsquared,
      linearLimit;
    if (vertices.length === 2 && sides.length === 1 && vertices.includes(sides[0])) {
      // Q1: C_h C_u - P_g S_h S_u = -C_g.
      const g = sides[0],
        h = vertices.find((i) => i !== g),
        u = 3 - g - h;
      const Ch = base.C[h],
        Cg = base.C[g],
        Pg = base.C[g + 3],
        Sh = sigma(p, h, base.C);
      const eta = p.types[u] === 'I' ? 1 : -1;
      const R = aux('R', sum(pow2(Ch), mul(number(eta), pow2(Pg), pow2(Sh))));
      const D = aux(
        'D',
        sub(mul(pow2(Ch), pow2(Cg)), mul(R, sub(pow2(Cg), mul(number(eta), pow2(Pg), pow2(Sh)))))
      );
      candidates = [-1, 1].map((sign) => ({
        root: div(sum(neg(mul(Ch, Cg)), mul(number(sign), sqrt(D))), R),
        discriminant: D,
        R,
      }));
      linearLimit = div(
        sub(mul(number(eta), pow2(Pg), pow2(Sh)), pow2(Cg)),
        mul(number(2), Ch, Cg)
      );
      index = u;
      seed = (root) => {
        const C = base.C.slice();
        C[u] = root;
        return C;
      };
      unsquared = (X) => {
        const actual = sub(mul(Ch, X), mul(Pg, Sh, sigma(p, u, seed(X)))),
          target = neg(Cg);
        return {
          values: [actual, target],
          tex: prettyTex(actual, context) + '=' + prettyTex(target, context),
        };
      };
    } else if (vertices.length === 1 && sides.length === 2 && sides.includes(vertices[0])) {
      // Q2: P_u P_v - C_g Q_u Q_v = epsilon_g P_g.
      const g = vertices[0],
        v = [0, 1, 2].find((i) => i !== g && !sides.includes(i)),
        u = 3 - g - v;
      const Pg = base.C[g + 3],
        Pu = base.C[u + 3],
        Cg = base.C[g],
        Qu = psi(p, law, u, base.C);
      const eps = epsilon(p, g),
        delta = sameType(p, v) ? 1 : -1;
      const R = aux('R', sub(pow2(Pu), mul(pow2(Cg), pow2(Qu))));
      const D = aux(
        'D',
        sub(mul(pow2(Pg), pow2(Pu)), mul(R, sum(pow2(Pg), mul(number(delta), pow2(Cg), pow2(Qu)))))
      );
      candidates = [-1, 1].map((sign) => ({
        root: div(sum(mul(eps, Pg, Pu), mul(number(sign), sqrt(D))), R),
        discriminant: D,
        R,
      }));
      linearLimit = div(
        sum(pow2(Pg), mul(number(delta), pow2(Cg), pow2(Qu))),
        mul(number(2), eps, Pg, Pu)
      );
      index = v + 3;
      seed = (root) => {
        const C = base.C.slice();
        C[v + 3] = root;
        return C;
      };
      unsquared = (X) => {
        const C = seed(X),
          actual = sub(mul(Pu, X), mul(Cg, Qu, psi(p, law, v, C))),
          target = mul(eps, Pg);
        return {
          values: [actual, target],
          tex: prettyTex(actual, context) + '=' + prettyTex(target, context),
        };
      };
    }
    if (index < 0) return [];
    const sharedDefinitions = definitions.slice();
    for (const [rootIndex, { root, discriminant, R }] of candidates.entries()) {
      const suffix = candidates.length === 2 ? (rootIndex === 0 ? '_{-}' : '_{+}') : '';
      // The exact R=0 quadratic quotient is 0/0. Substitute its continuous
      // limiting expression into the actual branch instead of evaluating it.
      const singular = base.numericValues && Math.abs(evaluate(R, context)) < 1e-9;
      if (singular && rootIndex > 0) continue;
      const X = aux('X' + suffix, singular ? linearLimit : root),
        C = seed(X),
        filled = forward(p, law, C);
      const conditions = [
        prettyTex(discriminant, context) + '\\geq 0',
        prettyTex(R, context) + (singular ? '=0' : '\\neq 0'),
        quadraticDomain(p, law, index, X),
        unsquared(X).tex,
        gramCondition(p, law),
      ];
      if (p.name === 'III') conditions.push('\\alpha+\\beta+\\gamma<\\pi');
      const branch = makeResult(p, law, base, filled.C, [index, ...filled.order], context, {
        condition: conditions.join(',\\qquad '),
        definitions: [
          ...sharedDefinitions,
          { name: X.args[1], expression: X, tex: X.args[1] + '=' + prettyTex(X.args[0], context) },
        ],
        validRoot: unsquared(X).values,
        rootDenominator: R,
        linearLimit: {
          expression: linearLimit,
          tex:
            prettyTex(R, context) +
            '=0:\\qquad ' +
            X.tex(context).tex +
            '=' +
            prettyTex(linearLimit, context),
          value: evaluate(linearLimit, context),
        },
      });
      if (branch) branches.push(branch);
    }
    return branches;
  }
  function solveOne(p, law, base, context) {
    const direct = forward(p, law, base.C);
    const directResult = makeResult(p, law, base, direct.C, direct.order, context);
    if (directResult) return [directResult];
    return universalQuadratics(p, law, base, context);
  }
  function laws(p, crossed, given) {
    const plain = { supplements: new Set(), vertexSigns: [1, 1, 1], sideSigns: [1, 1, 1] };
    if (!crossed) return [plain];
    const result = [];
    if (p.name === 'UUU')
      for (let middle = 0; middle < 3; middle++)
        result.push({
          ...plain,
          middle,
          vertexSigns: [0, 1, 2].map((i) => (i === middle ? -1 : 1)),
          sideSigns: [-1, -1, -1],
        });
    else if (p.name === 'IIU' || p.name === 'IUU')
      for (const [cross, negative] of p.name === 'IIU'
        ? [
            [0, 1],
            [1, 0],
          ]
        : [
            [0, 1],
            [0, 2],
          ])
        result.push({
          ...plain,
          supplements: new Set([cross]),
          sideSigns: [0, 1, 2].map((i) => (i === negative ? -1 : 1)),
        });
    else if (p.name === 'IAU')
      result.push({ ...plain, supplements: new Set([0]), sideSigns: [1, -1, 1] });
    else if (p.name === 'AUU')
      result.push({ ...plain, vertexSigns: [1, -1, 1], sideSigns: [-1, 1, 1] });
    else if (p.name === 'AAU') result.push({ ...plain, vertexSigns: [1, 1, -1] });
    return result;
  }
  function canonicalPermutation(p) {
    if (typeof p === 'string') p = { name: p, types: [...p] };
    const canonical = ['III', 'IIA', 'IAA', 'AAA', 'IIU', 'IAU', 'AAU', 'IUU', 'AUU', 'UUU'];
    if (canonical.includes(p.name)) return null;
    const permutations = [
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
      [0, 2, 1],
      [2, 1, 0],
      [1, 0, 2],
    ];
    for (const name of canonical)
      for (const map of permutations)
        if (map.map((index) => p.types[index]).join('') === name) return { name, map };
    return null;
  }
  function mappedIndex(permutation, index) {
    const offset = index < 3 ? 0 : 3;
    return (
      offset +
      (Array.isArray(permutation) ? permutation[index - offset] : (index + permutation) % 3)
    );
  }
  function inverseIndex(permutation, index) {
    const offset = index < 3 ? 0 : 3;
    if (Array.isArray(permutation)) return offset + permutation.indexOf(index - offset);
    return offset + ((index + 3 - permutation) % 3);
  }
  function renameQuantityTeX(text, rotation) {
    const names = ['\\alpha', '\\beta', '\\gamma', 'a', 'b', 'c'];
    const actual = (index) => names[mappedIndex(rotation, index)];
    let result = String(text);
    result = result.replace(/\\(alpha|beta|gamma)\b/g, (match, name) =>
      actual(['alpha', 'beta', 'gamma'].indexOf(name))
    );
    result = result.replace(
      /(\\\\cos|\\\\cosh|\\\\sinh)\{(a|b|c)\}/g,
      (whole, fn, name) => fn + '{' + actual(3 + ['a', 'b', 'c'].indexOf(name)) + '}'
    );
    result = result.replace(/\b([CP])_(?:hi_)?([012])/g, (whole, letter, index) => {
      const target = mappedIndex(rotation, 3 + Number(index)) - 3;
      return (whole.startsWith('Phi_') ? '\\Phi_' : 'C_') + target;
    });
    return result;
  }
  function permuteBranch(branch, rotation) {
    const permuted = (index) => mappedIndex(rotation, index);
    const reorder = (items) => [0, 1, 2, 3, 4, 5].map((i) => items[inverseIndex(rotation, i)]);
    return {
      ...branch,
      order: branch.order.map(permuted),
      values: reorder(branch.values),
      rows: branch.rows.map((row) => {
        const index = permuted(row.index),
          label = texNames[index];
        return {
          ...row,
          index,
          name: label,
          transformTex: renameQuantityTeX(
            row.transformTex.replaceAll('{' + row.name + '}', '{' + label + '}'),
            rotation
          ),
          inverseTex:
            label + '=' + renameQuantityTeX(row.inverseTex.slice(row.name.length + 1), rotation),
          expandedTex:
            label + '=' + renameQuantityTeX(row.expandedTex.slice(row.name.length + 1), rotation),
          tex:
            '$$' +
            label +
            '=' +
            renameQuantityTeX(row.tex.slice(row.tex.indexOf('=', row.name.length) + 1), rotation) +
            '$$',
        };
      }),
      condition: renameQuantityTeX(branch.condition, rotation),
      definitions: (branch.definitions || []).map((definition) => ({
        ...definition,
        tex: renameQuantityTeX(definition.tex, rotation),
      })),
      linearLimit: branch.linearLimit && {
        ...branch.linearLimit,
        tex: renameQuantityTeX(branch.linearLimit.tex, rotation),
      },
    };
  }
  function solve(pattern, crossed, given) {
    const permutation = canonicalPermutation(pattern);
    if (permutation) {
      const rotated = [0, 1, 2, 3, 4, 5].map(
        (i) =>
          (i < 3
            ? given[mappedIndex(permutation.map, i)]
            : given[mappedIndex(permutation.map, i)]) || null
      );
      const result = solve(permutation.name, crossed, rotated);
      if (!result.ok) return result;
      const branches = result.branches.map((branch) => permuteBranch(branch, permutation.map));
      return { ...result, order: branches[0]?.order || [], branches };
    }
    const p = typeof pattern === 'string' ? { name: pattern, types: [...pattern] } : pattern;
    const context = {
      input: {
        ...Object.fromEntries(
          given
            .map((q) =>
              q && q.kind === 'symbol' && Number.isFinite(q.value) ? [q.name, q.value] : null
            )
            .filter(Boolean)
        ),
        $text: Object.fromEntries(
          given
            .filter((q) => q && q.kind !== 'symbol')
            .map((q) => [q.text ?? String(q.value), q.value])
        ),
      },
    };
    const branches = [];
    for (const law of laws(p, crossed, given)) {
      const base = initial(p, law, given);
      const found = solveOne(p, law, base, context);
      branches.push(...found);
      // Every allowed crossed convention must be considered. An inverse-squared
      // root may be invalid in one convention but valid in another.
    }
    const unique = [];
    for (const branch of branches) {
      const key = branch.rows.map((r) => r.inverseTex).join(';');
      if (!unique.some((b) => b.rows.map((r) => r.inverseTex).join(';') === key))
        unique.push(branch);
    }
    if (unique.length)
      return {
        ok: true,
        kind: unique.length > 1 ? 'law branches' : 'direct',
        order: unique[0].order,
        branches: unique,
      };
    return {
      ok: false,
      error: 'No closed-form solution was found from the unified cosine and sine laws.',
    };
  }
  function parseName(text) {
    return /^(?:[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?|\\[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?|[α-ωΑ-Ωϐϑϕϖϱςϵϝ](?:_[A-Za-z0-9]+)?)$/.test(
      String(text).trim()
    );
  }
  const _test = {
    number,
    variable,
    sum,
    mul,
    sub,
    pow2,
    power,
    substitute,
    evaluate,
    depends,
    literal,
    prettyTex,
    productParts,
    compactCrossedTerm,
  };
  Object.assign(GTRISymbolic, { solve, parseName, texNames, _test });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GTRISymbolic;
// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====
