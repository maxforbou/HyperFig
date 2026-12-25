(function (root) {
  const {
    EPS,
    TAU,
    C,
    add,
    sub,
    mul,
    div,
    scale,
    neg,
    conj,
    dot,
    cross,
    abs2,
    abs,
    unit,
    rot,
    perp,
    lerp,
    dist,
    uhp,
    fromUhp,
    band,
    fromBand,
    bandCirclePoint,
    bandCircleResidual,
    bandDistance,
    bandGeodesicX,
    bandVerticalGeodesicX,
    klein,
    fromKlein,
    artanh,
    acosh,
  } = root.HyperGeometry;
  const R = (n) => ({ k: 'rat', n: String(n), d: '1' }),
    Sym = (name) => ({ k: 'const', name });
  // A measured decimal from a click/drag, not a typed formula. Kept as a decimal through JSON and TeX.
  const Num = (value) => ({ k: 'num', v: Number(value) });
  const isNumericExpr = (e) => !!e && e.k === 'num';
  const Op = (op, l, r) => ({ k: 'op', op, l, r }),
    Fn = (name, args) => ({ k: 'fn', name, args });
  const bigint = (x) => BigInt(x),
    gcd = (a, b) => {
      a = a < 0n ? -a : a;
      b = b < 0n ? -b : b;
      while (b) {
        const t = a % b;
        a = b;
        b = t;
      }
      return a || 1n;
    };
  function rat(n, d = 1n) {
    n = bigint(n);
    d = bigint(d);
    if (d === 0n) throw Error('Division by zero');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    return { k: 'rat', n: String(n / g), d: String(d / g) };
  }
  function isRat(e) {
    return e && e.k === 'rat';
  }
  function rval(e) {
    return Number(e.n) / Number(e.d);
  }
  function exactOp(op, a, b) {
    if (!(isRat(a) && isRat(b))) return Op(op, a, b);
    const an = bigint(a.n),
      ad = bigint(a.d),
      bn = bigint(b.n),
      bd = bigint(b.d);
    if (op === '+') return rat(an * bd + bn * ad, ad * bd);
    if (op === '-') return rat(an * bd - bn * ad, ad * bd);
    if (op === '*') return rat(an * bn, ad * bd);
    if (op === '/') return rat(an * bd, ad * bn);
    if (op === '^' && bd === 1n && bn >= -64n && bn <= 64n) {
      if (bn === 0n) return R(1);
      let p = rat(an, ad);
      if (bn > 0n) {
        for (let i = 1n; i < bn; i++) p = exactOp('*', p, a);
        return p;
      }
      p = exactOp('/', R(1), a);
      let q = p;
      for (let i = 1n; i < -bn; i++) q = exactOp('*', q, p);
      return q;
    }
    return Op(op, a, b);
  }
  function tokenize(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      if (/\s/.test(s[i])) {
        i++;
        continue;
      }
      const m = s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (m) {
        out.push({ t: 'num', v: m[0] });
        i += m[0].length;
        continue;
      }
      const id = s.slice(i).match(/^[\p{L}_][\p{L}\p{N}_]*/u);
      if (id) {
        out.push({ t: 'id', v: id[0] });
        i += id[0].length;
        continue;
      }
      if ('+-*/^(),'.includes(s[i])) {
        out.push({ t: s[i], v: s[i] });
        i++;
        continue;
      }
      throw Error('Unexpected character ' + s[i]);
    }
    out.push({ t: 'end', v: '' });
    return out;
  }
  // Conventional inverse-hyperbolic spellings and application without parentheses.
  const FUNCTION_ALIASES = {
    arccosh: 'acosh',
    arcosh: 'acosh',
    arsinh: 'asinh',
    arcsinh: 'asinh',
    artanh: 'atanh',
    arctanh: 'atanh',
  };
  function parseExpr(source) {
    const text = String(source).trim();
    if (!text) throw Error('Empty formula');
    const ts = tokenize(text);
    let p = 0;
    const peek = (t) => ts[p].t === t,
      take = (t) => {
        if (!peek(t)) throw Error('Expected ' + t + ' at token ' + (p + 1));
        return ts[p++];
      };
    const primary = () => {
      if (peek('num')) {
        const v = ts[p++].v;
        const [a, b = ''] = v.split('.');
        const digits = a + b || '0';
        return rat(BigInt(digits), 10n ** BigInt(b.length));
      }
      if (peek('(')) {
        p++;
        const e = expr();
        take(')');
        return e;
      }
      if (peek('id')) {
        const raw = ts[p++].v,
          requestedName = raw.toLowerCase(),
          name = FUNCTION_ALIASES[requestedName] || requestedName;
        if (name === 'pi' || name === 'e') return Sym(name);
        if (
          [
            'sqrt',
            'abs',
            'exp',
            'ln',
            'log',
            'sinh',
            'cosh',
            'tanh',
            'asinh',
            'acosh',
            'atanh',
          ].includes(name)
        ) {
          const args = [];
          if (peek('(')) {
            p++;
            args.push(expr());
            while (peek(',')) {
              p++;
              args.push(expr());
            }
            take(')');
          } else args.push(unary());
          if (name === 'log' ? args.length < 1 || args.length > 2 : args.length !== 1)
            throw Error('Wrong number of arguments for ' + name);
          if (name === 'abs' && isRat(args[0]))
            return rat(
              bigint(args[0].n) < 0n ? -bigint(args[0].n) : bigint(args[0].n),
              bigint(args[0].d)
            );
          return Fn(name, args);
        }
        return { k: 'param', name: raw };
      }
      throw Error('Expected quantity at token ' + (p + 1));
    };
    const power = () => {
      let a = primary();
      if (peek('^')) {
        p++;
        a = exactOp('^', a, unary());
      }
      return a;
    };
    const unary = () => {
      if (peek('+')) {
        p++;
        return unary();
      }
      if (peek('-')) {
        p++;
        return exactOp('-', R(0), unary());
      }
      return power();
    };
    const term = () => {
      let a = unary();
      while (peek('*') || peek('/')) {
        const op = ts[p++].t;
        a = exactOp(op, a, unary());
      }
      return a;
    };
    const expr = () => {
      let a = term();
      while (peek('+') || peek('-')) {
        const op = ts[p++].t;
        a = exactOp(op, a, term());
      }
      return a;
    };
    const result = expr();
    take('end');
    return result;
  }
  function evalExpr(e, parameters = {}) {
    switch (e.k) {
      case 'num':
        return Number(e.v);
      case 'rat':
        return rval(e);
      case 'const':
        return e.name === 'pi' ? Math.PI : Math.E;
      case 'param': {
        if (!Object.prototype.hasOwnProperty.call(parameters, e.name))
          throw Error('Unknown parameter ' + e.name);
        return Number(parameters[e.name]);
      }
      case 'op': {
        const a = evalExpr(e.l, parameters),
          b = evalExpr(e.r, parameters);
        return e.op === '+'
          ? a + b
          : e.op === '-'
            ? a - b
            : e.op === '*'
              ? a * b
              : e.op === '/'
                ? a / b
                : a ** b;
      }
      case 'fn': {
        const a = e.args.map((x) => evalExpr(x, parameters)),
          v = a[0];
        switch (e.name) {
          case 'sqrt':
            return Math.sqrt(v);
          case 'abs':
            return Math.abs(v);
          case 'exp':
            return Math.exp(v);
          case 'ln':
            return Math.log(v);
          case 'log':
            return a.length === 1 ? Math.log(v) : Math.log(v) / Math.log(a[1]);
          case 'sinh':
            return Math.sinh(v);
          case 'cosh':
            return Math.cosh(v);
          case 'tanh':
            return Math.tanh(v);
          case 'asinh':
            return Math.asinh(v);
          case 'acosh':
            return Math.acosh(v);
          case 'atanh':
            return Math.atanh(v);
        }
      }
    }
    throw Error('Invalid expression');
  }
  function parametersInExpr(e, out = new Set()) {
    if (!e || typeof e !== 'object') return out;
    if (e.k === 'param') out.add(e.name);
    for (const key of ['l', 'r', 'args'])
      if (e[key]) {
        const value = e[key];
        for (const child of Array.isArray(value) ? value : [value]) parametersInExpr(child, out);
      }
    return out;
  }
  const TEX_PARAM_NAMES = {
    alpha: '\\alpha',
    β: '\\beta',
    α: '\\alpha',
    β: '\\beta',
    γ: '\\gamma',
    θ: '\\theta',
    λ: '\\lambda',
    μ: '\\mu',
    φ: '\\phi',
    beta: '\\beta',
    gamma: '\\gamma',
    theta: '\\theta',
    lambda: '\\lambda',
    mu: '\\mu',
    phi: '\\phi',
  };
  function precedence(e) {
    return e.k === 'op' ? { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 }[e.op] : 9;
  }
  function pretty(e, parent = 0) {
    if (e.k === 'param') return e.name;
    if (e.k === 'num') {
      const v = Number(e.v);
      return Number.isFinite(v) ? String(v) : '0';
    }
    if (e.k === 'rat') {
      if (e.d === '1') return e.n;
      if (bigint(e.n) < 0n)
        return -1 < parent ? '-(' + e.n + '/' + e.d + ')' : '-' + e.n + '/' + e.d;
      return parent > 2 ? '(' + e.n + '/' + e.d + ')' : e.n + '/' + e.d;
    }
    if (e.k === 'const') return e.name;
    if (e.k === 'fn') {
      return (
        (e.name === 'ln' ? 'log' : e.name) +
        ' ' +
        e.args
          .map((a) => {
            const s = pretty(a);
            return a.k === 'rat' ? s : '(' + s + ')';
          })
          .join(', ')
      );
    }
    const prec = precedence(e),
      l = pretty(e.l, prec),
      r = pretty(e.r, prec + (e.op === '^' ? -1 : 1)),
      s = l + ' ' + e.op + ' ' + r;
    return prec < parent ? '(' + s + ')' : s;
  }
  function latex(e, parent = 0) {
    if (e.k === 'param') return TEX_PARAM_NAMES[e.name.toLowerCase()] || e.name;
    if (e.k === 'num') {
      const v = Number(e.v);
      return (v < 0 ? '-' : '') + Math.abs(v).toFixed(9).replace(/0+$/, '').replace(/\.$/, '');
    }
    if (e.k === 'rat') {
      if (e.d === '1') return e.n;
      const s = '\\frac{' + e.n + '}{' + e.d + '}';
      return parent > 2 ? '\\left(' + s + '\\right)' : s;
    }
    if (e.k === 'const') return e.name === 'pi' ? '\\pi' : 'e';
    if (e.k === 'fn') {
      const names = {
        sqrt: '\\sqrt',
        abs: '\\left|',
        exp: '\\exp',
        ln: '\\log',
        log: '\\log',
        sinh: '\\sinh',
        cosh: '\\cosh',
        tanh: '\\tanh',
        asinh: '\\operatorname{asinh}',
        acosh: '\\operatorname{acosh}',
        atanh: '\\operatorname{atanh}',
      };
      if (e.name === 'sqrt') return '\\sqrt{' + latex(e.args[0]) + '}';
      if (e.name === 'abs') return '\\left|' + latex(e.args[0]) + '\\right|';
      if (e.name === 'log' && e.args.length === 2)
        return '\\log_{' + latex(e.args[1]) + '}\\left(' + latex(e.args[0]) + '\\right)';
      return names[e.name] + '(' + latex(e.args[0]) + ')';
    }
    const prec = precedence(e);
    let l = latex(e.l, prec),
      r = latex(e.r, prec + (e.op === '^' ? -1 : 1)),
      s;
    if (e.op === '/') s = '\\frac{' + latex(e.l) + '}{' + latex(e.r) + '}';
    else if (e.op === '^') s = '{' + l + '}^{' + latex(e.r) + '}';
    else {
      s = l + (e.op === '*' ? ' \\cdot ' : e.op) + r;
    }
    return prec < parent ? '\\left(' + s + '\\right)' : s;
  }

  Object.assign(root.HyperGeometry, {
    R,
    Sym,
    Op,
    Fn,
    Num,
    isNumericExpr,
    rat,
    isRat,
    rval,
    parseExpr,
    evalExpr,
    parametersInExpr,
    pretty,
    latex,
  });
})(typeof window !== 'undefined' ? window : globalThis);
