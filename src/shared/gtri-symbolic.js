// ==== BEGIN SYMBOLIC FORMULAS (HyperTrig only) ====
// Closed-form substitution through the same three unified laws as GTRI.lawData.
// C[i] is a vertex cosine/cosh; C[i+3] is Phi_i, not always cosh(side).
const GTRISymbolic = (() => {
  'use strict';
  const texNames = ['\\alpha', '\\beta', '\\gamma', 'a', 'b', 'c'];
  const greek = [
    'alpha',
    'beta',
    'gamma',
    'delta',
    'epsilon',
    'zeta',
    'eta',
    'theta',
    'iota',
    'kappa',
    'lambda',
    'mu',
    'nu',
    'xi',
    'omicron',
    'pi',
    'rho',
    'sigma',
    'tau',
    'upsilon',
    'phi',
    'chi',
    'psi',
    'omega',
  ];
  const E = (kind, args, tex, evaluate) => ({ kind, args, tex, evaluate });
  const is = (x, kind) => x && x.kind === kind;
  const number = (x) =>
    E(
      'number',
      [x],
      () => ({ tex: String(x) }),
      () => x
    );
  const zero = number(0),
    one = number(1);
  const variable = (key) =>
    E(
      'variable',
      [key],
      () => ({ tex: key === 'Vx' ? 'x' : key === 'Vy' ? 'y' : key }),
      (env) => env[key]
    );
  function name(key) {
    let base = key.replace(/_.*$/, '');
    if (greek.includes(base.replace(/^\\/, ''))) base = '\\' + base.replace(/^\\/, '');
    const tex = key.includes('_') ? base + '_{' + key.slice(key.indexOf('_') + 1) + '}' : base;
    return E(
      'name',
      [key],
      () => ({ tex }),
      (env) => env[key]
    );
  }
  const evaluate = (x, env = {}) => (x ? x.evaluate(env.input || env) : NaN);
  const sum = (...xs) => {
    if (xs.some((x) => !x)) return null;
    let n = 0;
    const kept = xs.filter((x) => {
      if (is(x, 'number')) {
        n += x.args[0];
        return false;
      }
      return true;
    });
    if (n) kept.push(number(n));
    if (!kept.length) return zero;
    if (kept.length === 1) return kept[0];
    return E(
      'sum',
      kept,
      (s) => ({
        tex: kept
          .map((x) => (is(x, 'neg') ? x.tex(s).tex : '(' + x.tex(s).tex + ')'))
          .join(is(kept[0], 'neg') ? ' + ' : ' + ')
          .replaceAll('+ -', '- '),
      }),
      (env) => kept.reduce((a, x) => a + evaluate(x, env), 0)
    );
  };
  const neg = (x) =>
    is(x, 'number')
      ? number(-x.args[0])
      : E(
          'neg',
          [x],
          (s) => ({ tex: '-\\left(' + x.tex(s).tex + '\\right)' }),
          (env) => -evaluate(x, env)
        );
  const sub = (a, b) => sum(a, neg(b));
  const mul = (...xs) => {
    if (xs.some((x) => !x)) return null;
    let n = 1;
    const kept = xs.filter((x) => {
      if (is(x, 'number')) {
        n *= x.args[0];
        return false;
      }
      return true;
    });
    if (n === 0) return zero;
    if (n !== 1) kept.unshift(number(n));
    if (!kept.length) return one;
    if (kept.length === 1) return kept[0];
    return E(
      'mul',
      kept,
      (s) => ({ tex: kept.map((x) => '\\left(' + x.tex(s).tex + '\\right)').join('\\,') }),
      (env) => kept.reduce((a, x) => a * evaluate(x, env), 1)
    );
  };
  const div = (a, b) => {
    if (!a || !b) return null;
    if (is(a, 'number') && a.args[0] === 0) return zero;
    return E(
      'div',
      [a, b],
      (s) => ({ tex: '\\frac{' + a.tex(s).tex + '}{' + b.tex(s).tex + '}' }),
      (env) => evaluate(a, env) / evaluate(b, env)
    );
  };
  const power = (a, n) => {
    if (n === 0) return one;
    if (n === 1) return a;
    if (is(a, 'number')) return number(a.args[0] ** n);
    return E(
      'power',
      [a, n],
      (s) => ({ tex: '\\left(' + a.tex(s).tex + '\\right)^{' + n + '}' }),
      (env) => evaluate(a, env) ** n
    );
  };
  const pow2 = (x) => power(x, 2);
  const sqrt = (x) =>
    E(
      'sqrt',
      [x],
      (s) => ({ tex: '\\sqrt{' + x.tex(s).tex + '}' }),
      (env) => Math.sqrt(evaluate(x, env))
    );
  const abs = (x) =>
    is(x, 'number')
      ? number(Math.abs(x.args[0]))
      : E(
          'abs',
          [x],
          (s) => ({ tex: '\\left|' + x.tex(s).tex + '\\right|' }),
          (env) => Math.abs(evaluate(x, env))
        );
  const definition = (key, expression) =>
    E(
      'definition',
      [expression, key],
      (scope) => ({ tex: scope?.expandDefinitions ? expression.tex(scope).tex : key }),
      (env) => evaluate(expression, env)
    );
  const mathNames = { arccos: 'acos', arccosh: 'acosh', arcsin: 'asin', arsinh: 'asinh' };
  const fn = (kind, x) =>
    E(
      kind,
      [x],
      (s) => ({ tex: '\\' + kind + '\\left(' + x.tex(s).tex + '\\right)' }),
      (env) => Number(Math[mathNames[kind] || kind](evaluate(x, env)))
    );
  function literal(text) {
    const original = String(text).trim();
    const tex = original.replace(
      /\*|[A-Za-z]+/g,
      (word) =>
        ({
          acosh: '\\operatorname{arccosh}',
          asinh: '\\operatorname{arsinh}',
          acos: '\\arccos',
          asin: '\\arcsin',
          cosh: '\\cosh',
          sinh: '\\sinh',
          cos: '\\cos',
          sin: '\\sin',
          sqrt: '\\sqrt',
          pi: '\\pi',
          log: '\\log',
          '*': '\\,',
        })[word] || word
    );
    return E(
      'verbatim',
      [original],
      () => ({ tex: '\\left(' + tex + '\\right)' }),
      (env) => env.$text?.[original]
    );
  }
  const sameType = (p, i) => p.types[(i + 1) % 3] === p.types[(i + 2) % 3];
  const finiteSide = (p, i) => p.types[(i + 1) % 3] !== 'A' && p.types[(i + 2) % 3] !== 'A';
  const epsilon = (p, i) => (p.types[i] === 'U' ? number(-1) : one);
  function psi(p, law, side, C) {
    const same = sameType(p, side),
      sign = same && law.sideSigns[side] < 0 ? -1 : 1;
    return E(
      'psi',
      [C[side + 3], same ? -1 : 1, sign],
      (s) => ({
        tex:
          (sign < 0 ? '-' : '') +
          '\\sqrt{' +
          C[side + 3].tex(s).tex +
          '^2' +
          (same ? '-1' : '+1') +
          '}',
      }),
      (env) => sign * Math.sqrt(evaluate(C[side + 3], env) ** 2 + (same ? -1 : 1))
    );
  }
  function sigma(p, vertex, C) {
    const Ck = C[vertex],
      type = p.types[vertex];
    if (type === 'A') return zero;
    if (type === 'I' && is(Ck, 'number') && Ck.args[0] === 1) return zero;
    if (type === 'I' && is(Ck, 'number') && Ck.args[0] === 0) return one;
    const sign = type === 'I' ? -1 : 1;
    return E(
      'sigma',
      [Ck, sign],
      (s) => ({
        tex:
          '\\sqrt{' + (sign < 0 ? '1-' : '') + Ck.tex(s).tex + '^2' + (sign > 0 ? '-1' : '') + '}',
      }),
      (env) => Math.sqrt(sign > 0 ? evaluate(Ck, env) ** 2 - 1 : 1 - evaluate(Ck, env) ** 2)
    );
  }
  function substitute(x, replacements) {
    if (is(x, 'name') || is(x, 'variable'))
      return Object.prototype.hasOwnProperty.call(replacements, x.args[0])
        ? replacements[x.args[0]]
        : x;
    if (['number', 'verbatim', 'rightAngle'].includes(x.kind)) return x;
    if (x.kind === 'definition') return definition(x.args[1], substitute(x.args[0], replacements));
    if (x.kind === 'psi' || x.kind === 'sigma') {
      const first = substitute(x.args[0], replacements);
      if (x.kind === 'psi')
        return E(
          'psi',
          [first, x.args[1], x.args[2] || 1],
          (s) => ({
            tex:
              (x.args[2] < 0 ? '-' : '') +
              x.tex(s).tex.replace(x.args[0].tex(s).tex, first.tex(s).tex).replace(/^-/, ''),
          }),
          (env) => (x.args[2] || 1) * Math.sqrt(evaluate(first, env) ** 2 + x.args[1])
        );
      return E(
        'sigma',
        [first, x.args[1]],
        (s) => ({ tex: x.tex(s).tex.replace(x.args[0].tex(s).tex, first.tex(s).tex) }),
        (env) =>
          Math.sqrt(x.args[1] > 0 ? evaluate(first, env) ** 2 - 1 : 1 - evaluate(first, env) ** 2)
      );
    }
    const args = x.args.map((a) => (a && typeof a === 'object' ? substitute(a, replacements) : a));
    switch (x.kind) {
      case 'sum':
        return sum(...args);
      case 'neg':
        return neg(args[0]);
      case 'mul':
        return mul(...args);
      case 'div':
        return div(args[0], args[1]);
      case 'power':
        return power(args[0], args[1]);
      case 'sqrt':
        return sqrt(args[0]);
      case 'abs':
        return abs(args[0]);
      case 'rightAngle':
      case 'verbatim':
      case 'number':
        return x;
      default:
        return fn(x.kind, args[0]);
    }
  }
  function depends(x, key) {
    if ((is(x, 'name') || is(x, 'variable')) && x.args[0] === key) return true;
    return x.args.some((a) => a && typeof a === 'object' && depends(a, key));
  }
  function initial(p, law, given) {
    const C = Array(6).fill(null),
      values = Array(6).fill(null);
    for (let i = 0; i < 6; i++) {
      const q = given[i];
      if (!q) continue;
      const x = q.kind === 'symbol' ? name(q.name) : literal(q.text ?? String(q.value));
      values[i] = x;
      if (i < 3 && p.types[i] === 'A') C[i] = one;
      else if (i < 3 && p.types[i] === 'I' && q.kind !== 'symbol' && Math.abs(q.value) < 1e-12)
        C[i] = one;
      else if (
        i < 3 &&
        p.types[i] === 'I' &&
        q.kind !== 'symbol' &&
        Math.abs(q.value - Math.PI / 2) < 1e-12
      )
        C[i] = zero;
      else if (i < 3)
        C[i] = mul(
          number(law.vertexSigns[i] * (law.supplements.has(i) ? -1 : 1)),
          fn(p.types[i] === 'I' ? 'cos' : 'cosh', x)
        );
      else C[i + 0] = C[i];
      if (i >= 3)
        C[i] = mul(number(law.sideSigns[i - 3]), fn(sameType(p, i - 3) ? 'cosh' : 'sinh', x));
    }
    return {
      C,
      values,
      names: given.map((q) => q?.name || ''),
      numericValues: given.every((q) => !q || Number.isFinite(q.value)),
    };
  }
  // Return Phi_i from the second law, or kappa_i from the dual first law.
  function forward(p, law, input) {
    const C = input.slice(),
      order = [];
    for (let round = 0; round < 12; round++) {
      let changed = false;
      const put = (i, x) => {
        if ((i < 3 && p.types[i] === 'A') || C[i] || !x) return;
        C[i] = x;
        order.push(i);
        changed = true;
      };
      for (let i = 0; i < 3; i++) {
        if (!finiteSide(p, i)) continue;
        const j = (i + 1) % 3,
          k = (i + 2) % 3;
        if (!C[i + 3] && C[i] && C[j] && C[k])
          put(i + 3, div(sum(C[i], mul(C[j], C[k])), mul(sigma(p, j, C), sigma(p, k, C))));
        if (!C[i] && C[j] && C[k] && C[i + 3] && (!C[j + 3] || !C[k + 3]))
          put(i, sum(neg(mul(C[j], C[k])), mul(sigma(p, j, C), sigma(p, k, C), C[i + 3])));
        if (!C[i] && C[i + 3] && C[j + 3] && C[k + 3])
          put(
            i,
            div(
              sub(mul(C[j + 3], C[k + 3]), mul(epsilon(p, i), C[i + 3])),
              mul(psi(p, law, j, C), psi(p, law, k, C))
            )
          );
        if (!C[i + 3] && C[i] && C[j + 3] && C[k + 3])
          put(
            i + 3,
            mul(
              epsilon(p, i),
              sub(mul(C[j + 3], C[k + 3]), mul(psi(p, law, j, C), psi(p, law, k, C), C[i]))
            )
          );
        // A missing adjacent side also occurs inside its own Psi in the
        // first law. That is a quadratic, so it belongs to the indirect path.
      }
      if (!changed) break;
    }
    return { C, order };
  }
  function residuals(p, law, C) {
    const equations = [];
    for (let i = 0; i < 3; i++) {
      if (!finiteSide(p, i) || [C[i], C[i + 3]].some((x) => !x)) continue;
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      if (C[j] && C[k]) {
        equations.push(
          sub(C[i + 3], div(sum(C[i], mul(C[j], C[k])), mul(sigma(p, j, C), sigma(p, k, C))))
        );
        if (C[j + 3] && C[k + 3])
          equations.push(
            sub(
              mul(epsilon(p, i), C[i + 3]),
              sub(mul(C[j + 3], C[k + 3]), mul(psi(p, law, j, C), psi(p, law, k, C), C[i]))
            )
          );
      }
    }
    return equations;
  }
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
        const value = evaluate(inverse, context);
        const transform = i < 3 && p.types[i] === 'I' ? x : abs(x);
        return {
          index: i,
          name: texNames[i],
          expression: x,
          transformTex:
            (i < 3 && p.types[i] === 'I'
              ? '\\cos'
              : i < 3 || sameType(p, i - 3)
                ? '\\cosh'
                : '\\sinh') +
            '\\left(' +
            texNames[i] +
            '\\right)=' +
            transform.tex(context).tex,
          inverseTex: texNames[i] + '=' + inverse.tex(context).tex,
          expandedTex: texNames[i] + '=' + inverse.tex({ ...context, expandDefinitions: true }).tex,
          tex: '$$' + texNames[i] + '=' + inverse.tex(context).tex + '$$',
          value,
          rawValue: evaluate(x, context),
        };
      });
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
      condition: extra.condition || '',
      definitions: extra.definitions || [],
      linearLimit: extra.linearLimit,
      law,
    };
    const complete = C.every((x, i) =>
      i < 3 ? p.types[i] === 'A' || x : !finiteSide(p, i - 3) || x
    );
    if (!complete || (base.numericValues && rows.some((r) => !Number.isFinite(r.value))))
      return null;
    return branch;
  }
  function quadraticDomain(p, law, index, root) {
    const x = root.tex().tex,
      same = index >= 3 && sameType(p, index - 3);
    let result =
      index < 3
        ? p.types[index] === 'I'
          ? '-1<' + x + '<1'
          : '1<' + abs(root).tex().tex
        : same
          ? '1<' + abs(root).tex().tex
          : x + '\\neq 0';
    if (index >= 3)
      result += law.sideSigns[index - 3] < 0 ? ',\\qquad ' + x + '<0' : ',\\qquad 0<' + x;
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
      definitions.push({ name, expression, tex: name + '=' + expression.tex(context).tex });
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
      unsquared = (X) =>
        Ch.tex(context).tex +
        X.tex(context).tex +
        '-' +
        Pg.tex(context).tex +
        '\\,' +
        Sh.tex(context).tex +
        '\\,' +
        sqrt(sum(number(eta), mul(number(-eta), pow2(X)))).tex(context).tex +
        '=-' +
        Cg.tex(context).tex;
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
        const C = base.C.slice();
        C[v + 3] = X;
        return (
          Pu.tex(context).tex +
          X.tex(context).tex +
          '-' +
          Cg.tex(context).tex +
          '\\,' +
          Qu.tex(context).tex +
          '\\,' +
          psi(p, law, v, C).tex(context).tex +
          '=' +
          mul(eps, Pg).tex(context).tex
        );
      };
    }
    if (index < 0) return [];
    for (const { root, discriminant, R } of candidates) {
      const sharedDefinitions = [...definitions];
      const X = aux('X', root),
        C = seed(X),
        filled = forward(p, law, C);
      const conditions = [
        discriminant.tex(context).tex + '\\geq 0',
        R.tex(context).tex + '\\neq 0',
        quadraticDomain(p, law, index, X),
        unsquared(X),
        '1-C_0^2-C_1^2-C_2^2-2C_0C_1C_2<0',
      ];
      if (p.name === 'III') conditions.push('\\alpha+\\beta+\\gamma<\\pi');
      const branch = makeResult(p, law, base, filled.C, [index, ...filled.order], context, {
        condition: conditions.join(',\\qquad '),
        definitions: [
          ...sharedDefinitions,
          { name: X.args[1], expression: X, tex: X.args[1] + '=' + X.args[0].tex(context).tex },
        ],
        linearLimit: {
          expression: linearLimit,
          tex:
            R.tex(context).tex +
            '=0:\\qquad ' +
            X.tex(context).tex +
            '=' +
            linearLimit.tex(context).tex,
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
  function solve(pattern, crossed, given) {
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
  };
  return { solve, parseName, texNames, _test };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GTRISymbolic;
// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====
