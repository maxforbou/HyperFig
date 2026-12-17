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
  // Display the exact internal expression with the sign conventions of the
  // identity sheet, never with its implementation-only square roots and abs.
  // The algebraic/numerical AST is intentionally left unchanged.
  function sumParts(x) {
    if (x.kind === 'neg') return sumParts(x.args[0]).map((part) => ({ ...part, sign: -part.sign }));
    if (x.kind === 'sum') return x.args.flatMap(sumParts);
    return [{ expression: x, sign: 1 }];
  }
  function productParts(x) {
    if (x.kind === 'number') return { coefficient: x.args[0], factors: [] };
    if (x.kind === 'psi' && x.args[2] < 0)
      return { coefficient: -1, factors: [compactCrossedTerm(x, -1)] };
    if (x.kind === 'neg') {
      const part = productParts(x.args[0]);
      return { coefficient: -part.coefficient, factors: part.factors };
    }
    if (x.kind !== 'mul') return { coefficient: 1, factors: [x] };
    let coefficient = 1;
    const factors = [];
    for (const factor of x.args) {
      const part = productParts(factor);
      coefficient *= part.coefficient;
      factors.push(...part.factors);
    }
    return { coefficient, factors };
  }
  function simpleFunction(x) {
    if (['cos', 'cosh', 'sin', 'sinh'].includes(x.kind))
      return { kind: x.kind, argument: x.args[0] };
    if (x.kind === 'mul') {
      const compact = productParts(x);
      if (Math.abs(compact.coefficient) === 1 && compact.factors.length === 1)
        return simpleFunction(compact.factors[0]);
    }
    return null;
  }
  function elementary(x) {
    const f = simpleFunction(x);
    if (!f) return null;
    const sine = f.kind === 'cosh' ? 'sinh' : f.kind === 'cos' ? 'sin' : 'cosh';
    return { kind: sine, argument: f.argument };
  }
  function evenPowerBase(x, scope = {}) {
    if (x.kind === 'definition' && scope.expandDefinitions) return evenPowerBase(x.args[0], scope);
    if (x.kind === 'neg') return x.args[0];
    if (x.kind === 'mul') {
      const parts = productParts(x);
      if (parts.coefficient < 0) return mul(number(-parts.coefficient), ...parts.factors);
    }
    return x;
  }
  function squaredRootBase(x, scope) {
    const base = evenPowerBase(x, scope);
    if (base.kind !== 'sum') return base;
    const first = sumParts(base)[0];
    const product = productParts(first.expression);
    return first.sign * product.coefficient < 0 ? neg(base) : base;
  }
  function texNeedsGroup(x, scope) {
    if (x.kind === 'definition' && scope.expandDefinitions) return texNeedsGroup(x.args[0], scope);
    return (
      ['sum', 'neg', 'div'].includes(x.kind) ||
      (x.kind === 'mul' && productParts(x).coefficient < 0) ||
      (x.kind === 'psi' && x.args[2] < 0)
    );
  }
  function groupedTex(x, scope) {
    // A definition expands to its expression, so its semantic precedence must
    // determine grouping in products, powers and ordinary-function arguments.
    return texNeedsGroup(x, scope)
      ? '\\left(' + prettyTex(x, scope) + '\\right)'
      : prettyTex(x, scope);
  }
  function prettyTex(x, scope = {}) {
    if (!x) return '';
    if (x.kind === 'verbatim') return x.tex(scope).tex;
    if (['number', 'name', 'variable'].includes(x.kind)) return x.tex(scope).tex;
    if (x.kind === 'definition')
      return scope.expandDefinitions ? prettyTex(x.args[0], scope) : x.args[1];
    if (x.kind === 'abs') {
      if (scope.physicalSign < 0)
        return prettyTex(compactCrossedTerm(x.args[0], -1), { ...scope, physicalSign: 0 });
      if (scope.physicalSign > 0) return prettyTex(x.args[0], { ...scope, physicalSign: 0 });
      return '\\left|' + prettyTex(x.args[0], scope) + '\\right|';
    }
    if (x.kind === 'sum') {
      const parts = sumParts(x);
      return parts
        .map(({ expression, sign }, i) => {
          const product = productParts(expression);
          const negate = (scope.negateSum || 1) * sign * (product.coefficient < 0 ? -1 : 1) < 0;
          const text = productTex(
            { ...product, coefficient: Math.abs(product.coefficient) },
            { ...scope, negateSum: 1 }
          );
          return (i === 0 ? (negate ? '-' : '') : negate ? ' - ' : ' + ') + text;
        })
        .join('')
        .replaceAll('+ -', '-');
    }
    if (x.kind === 'neg') {
      const childScope = { ...scope, negateSum: 1 };
      if (x.args[0].kind === 'div')
        return prettyTex(div(neg(x.args[0].args[0]), x.args[0].args[1]), childScope);
      if (x.args[0].kind === 'sum') return prettyTex(sum(...x.args[0].args.map(neg)), childScope);
      const text = prettyTex(x.args[0], childScope);
      return '-' + (texNeedsGroup(x.args[0], childScope) ? '\\left(' + text + '\\right)' : text);
    }
    if (x.kind === 'mul') return productTex(productParts(x), scope);
    if (x.kind === 'div') {
      const numerator = prettyTex(x.args[0], scope),
        denominator = prettyTex(x.args[1], scope);
      if (x.args[1].kind === 'number' && x.args[1].args[0] === 1) return numerator;
      return '\\frac{' + numerator + '}{' + denominator + '}';
    }
    if (x.kind === 'power') {
      if (x.args[1] % 2 === 0) {
        const base = x.args[0],
          positiveBase = evenPowerBase(base, scope);
        if (positiveBase !== base) return prettyTex(power(positiveBase, x.args[1]), scope);
      }
      if (x.args[1] === 2) {
        const basic = simpleFunction(x.args[0]);
        if (basic) return '\\' + basic.kind + '^{2}' + groupedTex(basic.argument, scope);
        const elementaryRoot =
          x.args[0].kind === 'sigma'
            ? elementary(x.args[0].args[0])
            : x.args[0].kind === 'psi'
              ? elementary(x.args[0].args[0])
              : null;
        if (elementaryRoot) {
          const q =
            elementaryRoot.kind === 'sinh'
              ? '\\sinh '
              : elementaryRoot.kind === 'sin'
                ? '\\sin '
                : '\\cosh ';
          return '\\' + elementaryRoot.kind + '^{2}' + groupedTex(elementaryRoot.argument, scope);
        }
      }
      if (['sin', 'cos', 'sinh', 'cosh'].includes(x.args[0].kind))
        return (
          '\\' + x.args[0].kind + '^{' + x.args[1] + '}' + groupedTex(x.args[0].args[0], scope)
        );
      return groupedTex(x.args[0], scope) + '^{' + x.args[1] + '}';
    }
    if (x.kind === 'sqrt') return '\\sqrt{' + prettyTex(x.args[0], scope) + '}';
    if (x.kind === 'sigma') {
      const f = elementary(x.args[0]);
      return f
        ? functionTex(f.kind, groupedTex(f.argument, scope))
        : '\\sqrt{' +
            (x.args[1] < 0 ? '1-' : '') +
            groupedTex(squaredRootBase(x.args[0], scope), scope) +
            '^{2}' +
            (x.args[1] > 0 ? '-1' : '') +
            '}';
    }
    if (x.kind === 'psi') {
      const f = elementary(x.args[0]);
      if (f) return (x.args[2] < 0 ? '-' : '') + functionTex(f.kind, groupedTex(f.argument, scope));
      return (
        (x.args[2] < 0 ? '-' : '') +
        '\\sqrt{' +
        groupedTex(squaredRootBase(x.args[0], scope), scope) +
        '^{2}' +
        (x.args[1] >= 0 ? '+' : '-') +
        Math.abs(x.args[1]) +
        '}'
      );
    }
    if (x.kind === 'cbrt') return '\\sqrt[3]{' + prettyTex(x.args[0], scope) + '}';
    const operations = ['sin', 'cos', 'sinh', 'cosh', 'sqrt'];
    if (operations.includes(x.kind)) return functionTex(x.kind, groupedTex(x.args[0], scope));
    if (['arccosh', 'arsinh'].includes(x.kind))
      return (
        '\\operatorname{' +
        (x.kind === 'arccosh' ? 'arcosh' : 'arsinh') +
        '}\\left(' +
        prettyTex(x.args[0], scope) +
        '\\right)'
      );
    return '\\' + x.kind + '\\left(' + prettyTex(x.args[0], scope) + '\\right)';
  }
  function functionTex(kind, argument) {
    return '\\' + kind + ' ' + argument;
  }
  function productTex({ coefficient, factors }, scope) {
    const negative = coefficient < 0;
    coefficient = Math.abs(coefficient);
    if (negative && coefficient === 1 && factors.length === 1 && factors[0].kind === 'sum')
      return prettyTex(factors[0], { ...scope, negateSum: -1 });
    const body = factors
      .map((factor) => {
        const text = prettyTex(factor, scope);
        return texNeedsGroup(factor, scope) ? '\\left(' + text + '\\right)' : text;
      })
      .join('\\,');
    if (coefficient === 0) return '0';
    if (coefficient === 1) return (negative ? '-' : '') + (body || '1');
    return (negative ? '-' : '') + String(coefficient) + (body ? '\\,' + body : '');
  }

  // Multiply an expression by sign, making that sign visible and cancelling
  // signed square roots where possible. Rebuild every node whose value changes:
  // spreading an AST node would retain closures over its original arguments.
  function compactCrossedTerm(x, sign = 1) {
    if (sign > 0) return x;
    if (x.kind === 'number') return number(-x.args[0]);
    if (x.kind === 'neg') return x.args[0];
    if (x.kind === 'sum') return sum(...x.args.map((child) => compactCrossedTerm(child, sign)));
    if (x.kind === 'div') return div(compactCrossedTerm(x.args[0], sign), x.args[1]);
    if (x.kind === 'mul') {
      const index = x.args.findIndex((factor) => factor.kind !== 'number');
      if (index < 0) return mul(...x.args, number(sign));
      return mul(
        ...x.args.map((factor, i) => (i === index ? compactCrossedTerm(factor, sign) : factor))
      );
    }
    if (x.kind === 'psi') {
      const argument = x.args[0],
        offset = x.args[1],
        rootSign = -(x.args[2] || 1);
      return E(
        'psi',
        [argument, offset, rootSign],
        (s) => ({
          tex:
            (rootSign < 0 ? '-' : '') +
            '\\sqrt{' +
            argument.tex(s).tex +
            '^2' +
            (offset < 0 ? '-1' : '+1') +
            '}',
        }),
        (env) => rootSign * Math.sqrt(evaluate(argument, env) ** 2 + offset)
      );
    }
    // In particular, -X must not replace the value behind the defined name X.
    return neg(x);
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
  return { solve, parseName, texNames, _test };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = GTRISymbolic;
// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====
