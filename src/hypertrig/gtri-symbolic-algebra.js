// ==== BEGIN GTRI SYMBOLIC FORMULAS (HyperTrig only) ====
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
          acosh: '\\operatorname{arcosh}',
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
  return {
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
  };
})();
