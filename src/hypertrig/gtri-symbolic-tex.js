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
  } = GTRISymbolic;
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

  Object.assign(GTRISymbolic, { prettyTex, productParts, compactCrossedTerm });
})();
