// ==== END GTRI DIAGRAM (shared) ====

// ==== GEOMETRY (pure, Node-testable) ====
// No DOM, browser globals, or application state occurs in this block.
(function (root) {
  const EPS = 1e-9,
    TAU = 2 * Math.PI;
  const C = (x = 0, y = 0) => ({ x, y });
  const add = (a, b) => C(a.x + b.x, a.y + b.y),
    sub = (a, b) => C(a.x - b.x, a.y - b.y);
  const mul = (a, b) => C(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  const scale = (a, s) => C(a.x * s, a.y * s),
    neg = (a) => C(-a.x, -a.y);
  const conj = (a) => C(a.x, -a.y),
    dot = (a, b) => a.x * b.x + a.y * b.y,
    cross = (a, b) => a.x * b.y - a.y * b.x;
  const abs2 = (a) => dot(a, a),
    abs = (a) => Math.hypot(a.x, a.y);
  const div = (a, b) => {
    const d = abs2(b);
    return C((a.x * b.x + a.y * b.y) / d, (a.y * b.x - a.x * b.y) / d);
  };
  const unit = (a) => {
    const n = abs(a);
    return n < EPS ? C(1, 0) : scale(a, 1 / n);
  };
  const rot = (a, t) => {
    const c = Math.cos(t),
      s = Math.sin(t);
    return C(c * a.x - s * a.y, s * a.x + c * a.y);
  };
  const perp = (a) => C(-a.y, a.x),
    lerp = (a, b, t) => add(a, scale(sub(b, a), t));
  const nearly = (a, b, eps = EPS) => Math.abs(a - b) < eps;
  const samePoint = (a, b, eps = 1e-7) => abs(sub(a, b)) < eps;
  const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
  const artanh = (x) => Math.atanh(clamp(x, -1 + 1e-15, 1 - 1e-15));
  const acosh = (x) => Math.acosh(Math.max(1, x));
  const dist = (a, b) => acosh(1 + (2 * abs2(sub(a, b))) / ((1 - abs2(a)) * (1 - abs2(b))));
  const klein = (z) => {
    const d = 1 + abs2(z);
    return C((2 * z.x) / d, (2 * z.y) / d);
  };
  const fromKlein = (k) => {
    const r = Math.min(1, abs(k)),
      c = 1 + Math.sqrt(Math.max(0, 1 - r * r));
    return C(k.x / c, k.y / c);
  };
  const uhp = (z) => div(C(-z.y, z.x + 1), sub(C(1, 0), z)); // i(1+z)/(1-z)
  const fromUhp = (w) => div(sub(w, C(0, 1)), add(w, C(0, 1))); // (w-i)/(w+i)
  // Exponential band chart, centred on the horizontal geodesic: |Im z|<pi/2.
  const band = (z) => {
    const q = abs(z) > 1 - 1e-12 ? scale(z, 1 - 1e-12) : z,
      w = uhp(q);
    return C(Math.log(abs(w)), Math.atan2(w.y, w.x) - Math.PI / 2);
  };
  const fromBand = (z) => {
    const r = Math.exp(z.x),
      t = z.y + Math.PI / 2;
    return fromUhp(C(r * Math.cos(t), r * Math.sin(t)));
  };
  // Explicit band-coordinate curve equations. w=x+iy=log(zeta)-i*pi/2 and
  // zeta=i(1+z)/(1-z), hence Im(zeta)=exp(x)*cos(y).
  function bandCirclePoint(x0, y0, radius, theta) {
    const u = -Math.exp(x0) * Math.sin(y0),
      v = Math.exp(x0) * Math.cos(y0),
      sh = Math.sinh(radius),
      ch = Math.cosh(radius),
      zeta = { x: u + v * sh * Math.cos(theta), y: v * (ch + sh * Math.sin(theta)) };
    return C(Math.log(abs(zeta)), Math.atan2(zeta.y, zeta.x) - Math.PI / 2);
  }
  function bandCircleResidual(w, x0, y0, radius) {
    return (
      Math.cosh(w.x - x0) -
      Math.cos(w.y - y0) -
      (Math.cosh(radius) - 1) * Math.cos(w.y) * Math.cos(y0)
    );
  }
  function bandDistance(a, b) {
    const argument =
      1 + (Math.cosh(a.x - b.x) - Math.cos(a.y - b.y)) / (Math.cos(a.y) * Math.cos(b.y));
    return acosh(Math.max(1, argument));
  }
  // A nonvertical UHP geodesic has |zeta-m|=R. The quadratic in exp(x) has
  // two candidates; accepting only positive roots avoids spurious branches.
  function bandGeodesicX(m, radius, y, branch = 1) {
    const root = Math.sqrt(Math.max(0, m * m * Math.sin(y) ** 2 - m * m + radius * radius)),
      value = -m * Math.sin(y) + branch * root;
    return value > 0 ? Math.log(value) : NaN;
  }
  function bandVerticalGeodesicX(u, y) {
    return Math.log(-u / Math.sin(y));
  }

  // Exact expression trees. Rationals are decimal strings, so JSON never contains BigInt.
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
          name = raw.toLowerCase();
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
          take('(');
          const args = [expr()];
          while (peek(',')) {
            p++;
            args.push(expr());
          }
          take(')');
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

  function geodesicFromPoints(a, b) {
    if (samePoint(a, b)) throw Error('A geodesic needs two distinct points');
    if (
      Math.abs(cross(a, b)) < 1e-8 &&
      (abs(a) < 1e-8 || abs(b) < 1e-8 || Math.abs(cross(unit(a), unit(b))) < 1e-8)
    ) {
      const u = unit(abs(a) > EPS ? a : b);
      return { diameter: true, c: C(0, 0), r: 0, endpoints: [u, neg(u)] };
    }
    const rhs = (a2) => (abs2(a2) + 1) / 2,
      det = cross(a, b);
    if (Math.abs(det) < 1e-12) throw Error('Degenerate geodesic');
    const c = C((rhs(a) * b.y - a.y * rhs(b)) / det, (a.x * rhs(b) - rhs(a) * b.x) / det),
      r = Math.sqrt(Math.max(0, abs2(c) - 1));
    const t = unit(c),
      u = scale(c, 1 / abs2(c)),
      v = scale(perp(t), r / abs(c));
    return { diameter: false, c, r, endpoints: [add(u, v), sub(u, v)] };
  }
  function geodesicFromTangent(point, tangent) {
    const u = unit(tangent);
    if (abs(u) < 1e-15) throw Error('A tangent direction is required');
    return geodesicFromPoints(mobiusPlus(point, u), mobiusPlus(point, neg(u)));
  }
  function geodesicFromEndpoints(a, b) {
    return geodesicFromPoints(a, b);
  }
  function orthogonalResidual(g) {
    return g.diameter ? 0 : abs2(g.c) - g.r * g.r - 1;
  }
  function mobiusMinus(z, a) {
    return div(sub(z, a), sub(C(1, 0), mul(conj(a), z)));
  }
  function mobiusPlus(a, z) {
    return div(add(z, a), add(C(1, 0), mul(conj(a), z)));
  }
  function canonical(g) {
    let m = C(0, 0);
    if (!g.diameter) m = scale(g.c, (abs(g.c) - g.r) / abs(g.c));
    const p = mobiusMinus(g.endpoints[0], m),
      theta = -Math.atan2(p.y, p.x);
    const phi = (z) => rot(mobiusMinus(z, m), theta),
      inv = (z) => mobiusPlus(m, rot(z, -theta));
    return { phi, inv, m, theta };
  }
  function reflectPoint(z, g) {
    if (g.diameter) {
      const n = perp(unit(g.endpoints[0]));
      return sub(z, scale(n, 2 * dot(z, n)));
    }
    const v = sub(z, g.c);
    return add(g.c, scale(v, (g.r * g.r) / abs2(v)));
  }
  function rotatePoint(z, a, angle) {
    return mobiusPlus(a, rot(mobiusMinus(z, a), angle));
  }
  // Regular polygons are computed in a canonical disk chart, then returned by the same
  // exact Möbius translation used elsewhere. Only their ordinary vertices are stored.
  function regularPolygonCircumradius(n, theta) {
    if (!Number.isInteger(n) || n < 3) throw Error('Sides must be an integer at least 3.');
    const upper = ((n - 2) * Math.PI) / n;
    if (!Number.isFinite(theta) || theta < 0 || theta >= upper)
      throw Error('Interior angle must satisfy 0 ≤ θ < (n−2)π/n.');
    if (theta === 0) return { radius: Infinity, rho: 1, ideal: true };
    const coshR = (1 / Math.tan(Math.PI / n)) * (1 / Math.tan(theta / 2)),
      radius = Math.acosh(coshR),
      rho = Math.tanh(radius / 2);
    if (!Number.isFinite(radius) || !(rho > 0 && rho < 1))
      throw Error('The regular polygon is numerically degenerate.');
    return { radius, rho, ideal: false };
  }
  function regularPolygonCentre(centre) {
    if (!centre || ![centre.x, centre.y].every(Number.isFinite) || abs(centre) >= 1 - 1e-9)
      throw Error('Choose a finite centre.');
  }
  function regularPolygonFromLocal(n, centre, first, ideal) {
    const points = Array.from({ length: n }, (_, i) =>
      mobiusPlus(centre, rot(first, (TAU * i) / n))
    );
    if (ideal) for (let i = 0; i < points.length; i++) points[i] = unit(points[i]);
    if (points.some((z) => ![z.x, z.y].every(Number.isFinite) || abs(z) > 1 + 1e-7))
      throw Error('The regular polygon could not be computed.');
    return points;
  }
  function regularPolygonFromVertex(n, centre, first, ideal = false) {
    regularPolygonCentre(centre);
    if (!Number.isInteger(n) || n < 3) throw Error('Sides must be an integer at least 3.');
    if (!first || ![first.x, first.y].every(Number.isFinite))
      throw Error('Choose a valid first vertex.');
    const local = mobiusMinus(first, centre),
      rho = abs(local);
    if (!(rho > 1e-10)) throw Error('The first vertex must differ from the centre.');
    if (rho > 1 + 1e-7) throw Error('Choose a first vertex in the disk or on its boundary.');
    const boundary = ideal || Math.abs(rho - 1) < 1e-7,
      canonical = boundary ? unit(local) : local,
      points = regularPolygonFromLocal(n, centre, canonical, boundary);
    points[0] = first;
    return points;
  }
  function regularPolygonFromAngle(n, theta, centre, direction) {
    regularPolygonCentre(centre);
    const { rho, ideal } = regularPolygonCircumradius(n, theta),
      local = direction && mobiusMinus(direction, centre);
    if (!local || ![local.x, local.y].every(Number.isFinite) || abs(local) <= 1e-10)
      throw Error('The direction must differ from the centre.');
    return regularPolygonFromLocal(n, centre, scale(unit(local), rho), ideal);
  }
  function translation(g, d) {
    const f = canonical(g),
      t = C(Math.tanh(d / 2), 0);
    return (z) => f.inv(mobiusPlus(t, f.phi(z)));
  }
  function translatePoint(z, g, d) {
    return translation(g, d)(z);
  }
  function geodesicIntersection(g, h) {
    const inside = (p) => abs(p) < 1 - 1e-7,
      results = [];
    if (g.diameter && h.diameter) {
      const a = g.endpoints[0],
        b = h.endpoints[0],
        t = unit(a),
        u = unit(b);
      if (Math.abs(cross(t, u)) > EPS) results.push(C(0, 0));
    } else if (g.diameter || h.diameter) {
      const d = g.diameter ? g : h,
        o = g.diameter ? h : g,
        t = unit(d.endpoints[0]),
        v = sub(o.c, C(0, 0));
      const B = 2 * dot(t, v),
        D = abs2(v) - o.r * o.r,
        disc = B * B - 4 * D;
      if (disc >= 0) {
        for (const s of [(B + Math.sqrt(disc)) / 2, (B - Math.sqrt(disc)) / 2])
          results.push(scale(t, s));
      }
    } else {
      const delta = sub(h.c, g.c),
        d = abs(delta);
      if (d > EPS && Math.abs(g.r - h.r) - EPS <= d && d <= g.r + h.r + EPS) {
        const a = (g.r * g.r - h.r * h.r + d * d) / (2 * d),
          hh = Math.sqrt(Math.max(0, g.r * g.r - a * a)),
          u = scale(delta, 1 / d),
          base = add(g.c, scale(u, a));
        results.push(add(base, scale(perp(u), hh)), add(base, scale(perp(u), -hh)));
      }
    }
    return results.find(inside) || null;
  }
  function sharedIdeal(g, h) {
    for (const a of g.endpoints) for (const b of h.endpoints) if (samePoint(a, b, 1e-6)) return a;
    return null;
  }
  function sampleGeodesic(g, n = 100) {
    if (g.diameter)
      return Array.from({ length: n + 1 }, (_, i) => lerp(g.endpoints[0], g.endpoints[1], i / n));
    const a = g.endpoints[0],
      b = g.endpoints[1],
      t0 = Math.atan2(a.y - g.c.y, a.x - g.c.x);
    let delta = Math.atan2(b.y - g.c.y, b.x - g.c.x) - t0;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    let mid = add(g.c, scale(C(Math.cos(t0 + delta / 2), Math.sin(t0 + delta / 2)), g.r));
    if (abs(mid) > 1) delta = delta > 0 ? delta - TAU : delta + TAU;
    return Array.from({ length: n + 1 }, (_, i) =>
      add(g.c, scale(C(Math.cos(t0 + (delta * i) / n), Math.sin(t0 + (delta * i) / n)), g.r))
    );
  }
  function geodesicSegmentSamples(g, a, b, n = 24) {
    const f = canonical(g),
      x = f.phi(a).x,
      y = f.phi(b).x;
    return Array.from({ length: n + 1 }, (_, i) => f.inv(C(x + ((y - x) * i) / n, 0)));
  }
  function geodesicMidpoint(g, a, b) {
    const f = canonical(g),
      x = Math.tanh((Math.atanh(f.phi(a).x) + Math.atanh(f.phi(b).x)) / 2);
    return f.inv(C(x, 0));
  }
  function tangentAt(g, p, toward) {
    if (g.diameter) {
      const t = unit(g.endpoints[1]);
      if (!toward) return t;
      const v = sub(toward, p);
      return scale(t, dot(t, v) >= 0 ? 1 : -1);
    }
    let t = unit(perp(sub(p, g.c)));
    if (toward && dot(t, sub(toward, p)) < 0) t = neg(t);
    return t;
  }
  function pointToGeodesic(p, g) {
    const f = canonical(g),
      z = f.phi(p),
      x = z.x,
      s = abs2(z);
    let t = 0;
    if (Math.abs(x) > 1e-12) {
      const q = 1 + s;
      t = (2 * x) / (q + Math.sqrt(Math.max(0, q * q - 4 * x * x)));
    }
    const foot = f.inv(C(t, 0));
    return { distance: dist(z, C(t, 0)), foot };
  }
  // Smallest distance in the disk from a point to a closed geodesic segment.
  // The orthogonal projection is used only when it lies between the endpoints.
  function distanceToGeodesicSegment(point, a, b) {
    if (samePoint(a, b)) return dist(point, a);
    const g = geodesicFromPoints(a, b),
      f = canonical(g),
      projection = pointToGeodesic(point, g),
      xa = f.phi(a).x,
      xb = f.phi(b).x,
      // foot is in disk coordinates. Compare it with the endpoints in the
      // geodesic's canonical coordinate system, not in that disk coordinate.
      xf = f.phi(projection.foot).x,
      tolerance = 1e-10;
    if (xf >= Math.min(xa, xb) - tolerance && xf <= Math.max(xa, xb) + tolerance)
      return projection.distance;
    return Math.min(dist(point, a), dist(point, b));
  }

  // Exact distance to a convex geodesic polygon. Klein geodesics are straight,
  // so ordinary half-plane tests decide whether the point is inside.
  function distanceToTilingPolygon(point, polygon) {
    const vertices = polygon.points || polygon,
      projected = [point, ...vertices].map(klein);
    if (projected.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) {
      const centre = projected[0];
      let positive = false,
        negative = false;
      for (let i = 1; i < projected.length; i++) {
        const a = projected[i],
          b = projected[i === projected.length - 1 ? 1 : i + 1],
          side = (b.x - a.x) * (centre.y - a.y) - (b.y - a.y) * (centre.x - a.x);
        if (side > 0) positive = true;
        if (side < 0) negative = true;
      }
      if (!(positive && negative)) return 0;
    }
    let result = Infinity;
    for (let i = 0; i < vertices.length; i++)
      result = Math.min(
        result,
        distanceToGeodesicSegment(point, vertices[i], vertices[(i + 1) % vertices.length])
      );
    return result;
  }

  function commonPerpendicular(g, h) {
    const meet = geodesicIntersection(g, h),
      asymptotic = sharedIdeal(g, h);
    if (meet || asymptotic)
      return {
        kind: meet ? 'intersecting' : 'asymptotic',
        distance: 0,
        geodesic: null,
        feet: null,
        reason: 'No common perpendicular',
      };
    const f = canonical(g),
      hh = geodesicFromPoints(f.phi(h.endpoints[0]), f.phi(h.endpoints[1]));
    let q;
    if (hh.diameter) throw Error('Invalid ultraparallel configuration');
    if (Math.abs(hh.c.x) < 1e-8)
      q = { diameter: true, c: C(0, 0), r: 0, endpoints: [C(0, 1), C(0, -1)] };
    else {
      const s = 1 / hh.c.x,
        c = C(s, 0),
        r = Math.sqrt(Math.max(0, s * s - 1)),
        u = scale(c, 1 / abs2(c)),
        v = scale(perp(unit(c)), r / abs(c));
      q = { diameter: false, c, r, endpoints: [add(u, v), sub(u, v)] };
    }
    const geo = geodesicFromPoints(f.inv(q.endpoints[0]), f.inv(q.endpoints[1])),
      f2 = geodesicIntersection(h, geo);
    if (!f2) throw Error('Could not locate common-perpendicular feet');
    // A diameter has two intersections with the perpendicular circle. Choose by projection onto g,
    // not by which signed x happens to appear first in geodesicIntersection.
    const f1 = pointToGeodesic(f2, g).foot;
    return { kind: 'ultraparallel', distance: dist(f1, f2), geodesic: geo, feet: [f1, f2] };
  }
  function endpointCrossRatio(g, h) {
    const [a, b] = g.endpoints,
      [c, d] = h.endpoints;
    return div(mul(sub(a, c), sub(b, d)), mul(sub(a, d), sub(b, c))).x;
  }
  // For disjoint geodesics cosh(d)=|(CR+1)/(CR-1)|. The often miscopied
  // |log(CR)| expression is an intersection-angle formula, not this distance.
  function crossRatioDistance(g, h) {
    const cr = endpointCrossRatio(g, h);
    return acosh(Math.abs((cr + 1) / (cr - 1)));
  }
  function hyperbolicCircle(c, r) {
    const rho = Math.tanh(r / 2),
      den = 1 - abs2(c) * rho * rho;
    return { center: scale(c, (1 - rho * rho) / den), radius: (rho * (1 - abs2(c))) / den, rho };
  }
  function circumcircle(a, b, c) {
    const d = 2 * cross(sub(b, a), sub(c, a));
    if (Math.abs(d) < EPS) throw Error('Points are collinear');
    const aa = abs2(a),
      bb = abs2(b),
      cc = abs2(c);
    const ux = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d,
      uy = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d;
    const center = C(ux, uy);
    return { center, radius: abs(sub(a, center)) };
  }
  // Fit one Euclidean line or circle to chart-space samples. The tileArc/tileLine records are shared by SVG and TikZ.
  // A residual check rejects polylines and genuinely non-circular curves, which retain their sampled representation.
  function circularArcFromPoints(points) {
    const ps = points.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    if (ps.length < 2) return null;
    const a = ps[0],
      b = ps[ps.length - 1],
      span = Math.max(1, ...ps.map(abs)),
      closed = abs(sub(a, b)) < 1e-9 * span,
      mid = ps[Math.floor((ps.length - 1) / 2)];
    if (abs(sub(a, mid)) < 1e-14 || (abs(sub(b, mid)) < 1e-14 && !closed)) return null;
    const ab = sub(b, a),
      am = sub(mid, a),
      det = cross(ab, am),
      line = abs(det) < 1e-12 * Math.max(1, abs(ab) * abs(am));
    if (!closed && abs(am) > 1e-14) {
      const direction = unit(am),
        tolerance = 2e-8 * Math.max(1, Math.min(span, 100));
      let straight = true;
      for (const p of ps)
        if (Math.abs(cross(direction, sub(p, a))) > tolerance) {
          straight = false;
          break;
        }
      if (straight) return { kind: 'tileLine', a, b, points: [a, b] };
    }
    if (line && !closed) {
      const direction = unit(ab);
      for (const p of ps) if (Math.abs(cross(direction, sub(p, a))) > 2e-8 * span) return null;
      return { kind: 'tileLine', a, b, points: [a, b] };
    }
    const third = closed ? ps[Math.floor((3 * (ps.length - 1)) / 4)] : b;
    let cc;
    try {
      cc = circumcircle(a, mid, third);
    } catch (e) {
      return null;
    }
    const c = cc.center,
      radius = cc.radius;
    if (!Number.isFinite(radius) || !(radius > 0)) return null;
    for (const p of ps) if (Math.abs(abs(sub(p, c)) - radius) > 2e-6 * span) return null;
    const start = Math.atan2(a.y - c.y, a.x - c.x),
      end = Math.atan2(b.y - c.y, b.x - c.x),
      midAngle = Math.atan2(mid.y - c.y, mid.x - c.x);
    let delta;
    if (closed) {
      const next = ps.find((p) => abs(sub(p, a)) > 1e-10 * span) || mid,
        nextAngle = Math.atan2(next.y - c.y, next.x - c.x),
        step = Math.atan2(Math.sin(nextAngle - start), Math.cos(nextAngle - start));
      delta = step >= 0 ? TAU : -TAU;
    } else {
      delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
      const positive = delta > 0,
        midSweep = positive
          ? (((midAngle - start) % TAU) + TAU) % TAU
          : (((start - midAngle) % TAU) + TAU) % TAU;
      if (midSweep > Math.abs(delta) + 1e-10) delta += positive ? -TAU : TAU;
    }
    return {
      kind: 'tileArc',
      a,
      b,
      mid: closed ? sub(c, sub(a, c)) : mid,
      c,
      radius,
      start,
      delta,
      closed,
      points: [a, b],
    };
  }
  function circleThroughThree(a, b, c) {
    const e = circumcircle(a, b, c),
      m = abs(e.center);
    if (m < EPS) return { center: C(0, 0), radius: 2 * artanh(e.radius), euclidean: e };
    if (m + e.radius >= 1) throw Error('The circle is not contained in the disk');
    const direction = scale(e.center, 1 / m),
      lo = m - e.radius,
      hi = m + e.radius,
      s = Math.tanh((artanh(lo) + artanh(hi)) / 2),
      center = scale(direction, s),
      radius = artanh(hi) - artanh(lo);
    return { center, radius, euclidean: hyperbolicCircle(center, radius) };
  }
  function hypercycle(g, d) {
    const f = canonical(g),
      y = Math.tanh(d / 2),
      h = (y * y - 1) / (2 * y),
      r = Math.sqrt(1 + h * h);
    const make = (hh) => {
      const c = C(0, hh),
        a = f.inv(add(c, C(r, 0))),
        b = f.inv(sub(c, C(r, 0))),
        mid = f.inv(add(c, C(0, hh < 0 ? r : -r)));
      return circleFromThreePoints(a, b, mid);
    };
    return { branches: [make(h), make(-h)], canonical: f, y0: y };
  }
  function circleFromThreePoints(a, b, c) {
    const cc = circumcircle(a, b, c);
    return { c: cc.center, r: cc.radius };
  }
  function sampleHypercycle(h, n = 100) {
    return h.branches.map((e) => {
      const tc = Math.atan2(-e.c.y, -e.c.x),
        cs = (abs2(e.c) + e.r * e.r - 1) / (2 * abs(e.c) * e.r),
        delta = Math.acos(clamp(cs));
      return Array.from({ length: n + 1 }, (_, i) => {
        const t = tc - delta + (2 * delta * i) / n;
        return add(e.c, C(e.r * Math.cos(t), e.r * Math.sin(t)));
      });
    });
  }
  function horocycle(xi, p) {
    const den = 2 * (1 - dot(p, xi));
    if (Math.abs(den) < EPS) throw Error('The point is the ideal tangency point');
    const radius = abs2(sub(p, xi)) / den;
    return { center: scale(xi, 1 - radius), radius, xi };
  }
  function horocycleLevel(xi, level) {
    const b = Math.exp(-level),
      radius = (2 * b) / (1 + b),
      p = scale(xi, 1 - radius);
    return horocycle(xi, p);
  }
  function sampleCircle(c, r, n = 180) {
    return Array.from({ length: n + 1 }, (_, i) =>
      add(c, C(r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n)))
    );
  }
  function polygonAngles(vertices) {
    const orientation =
      vertices.reduce((s, v, i) => s + cross(v, vertices[(i + 1) % vertices.length]), 0) < 0
        ? -1
        : 1;
    return vertices.map((v, i) => {
      if (Math.abs(abs(v) - 1) < 1e-6) return 0;
      const prev = vertices[(i + vertices.length - 1) % vertices.length],
        next = vertices[(i + 1) % vertices.length],
        incoming = neg(tangentAt(geodesicFromPoints(v, prev), v, prev)),
        outgoing = tangentAt(geodesicFromPoints(v, next), v, next),
        exterior = Math.atan2(cross(incoming, outgoing), dot(incoming, outgoing)),
        interior = orientation > 0 ? Math.PI - exterior : Math.PI + exterior;
      return ((interior % TAU) + TAU) % TAU;
    });
  }
  function polygonArea(vertices) {
    return Math.max(
      0,
      (vertices.length - 2) * Math.PI - polygonAngles(vertices).reduce((a, b) => a + b, 0)
    );
  }
  function polygonPerimeter(vertices) {
    return vertices.reduce(
      (s, v, i) =>
        s +
        (abs(v) < 1 - 1e-7 && abs(vertices[(i + 1) % vertices.length]) < 1 - 1e-7
          ? dist(v, vertices[(i + 1) % vertices.length])
          : Infinity),
      0
    );
  }
  function seedTessellation(p, q, depth = 2) {
    const R = acosh(1 / Math.tan(Math.PI / p) / Math.tan(Math.PI / q)),
      rho = Math.tanh(R / 2),
      seed = Array.from({ length: p }, (_, i) =>
        C(rho * Math.cos((TAU * i) / p), rho * Math.sin((TAU * i) / p))
      );
    const polys = [seed],
      seen = new Set();
    const key = (v) => {
      const c = v.reduce(add, C(0, 0));
      return (
        v
          .map((z) => Math.round(z.x * 1e6) + ',' + Math.round(z.y * 1e6))
          .sort()
          .join('|') +
        '@' +
        Math.round(c.x * 1e6) +
        ',' +
        Math.round(c.y * 1e6)
      );
    };
    seen.add(key(seed));
    let frontier = [seed];
    for (let d = 0; d < depth; d++) {
      const next = [];
      for (const poly of frontier)
        for (let i = 0; i < p; i++) {
          const g = geodesicFromPoints(poly[i], poly[(i + 1) % p]),
            mirror = poly.map((z) => reflectPoint(z, g)),
            k = key(mirror);
          if (!seen.has(k) && mirror.every((z) => abs(z) < 1 + 1e-6)) {
            seen.add(k);
            polys.push(mirror);
            next.push(mirror);
          }
        }
      frontier = next;
    }
    return { polygons: polygonsFix(polys), radius: R, rho };
  }
  // Pure combinatorial vertex-corona generation. The boundary is a cyclic list
  // of oriented polygon sides { seq, q, i }: the exact star word, the side index
  // and the number of inside stars at the tail vertex. No parameter-specific
  // transition table, coordinates, spatial hash, alias or merge pass is used.
  function coronaStarLayers(
    P,
    Q,
    R,
    layerCount = 1,
    includeStates = false,
    analysis = false,
    parentFilter = null
  ) {
    P = Number(P);
    Q = Number(Q);
    R = Number(R);
    layerCount = Number(layerCount);
    if (![P, Q, R, layerCount].every(Number.isInteger) || P < 2 || Q < 2 || R < 2 || layerCount < 1)
      throw Error('p, q, r must be integers at least 2, and Coronas a positive integer.');
    if (P * Q + Q * R + R * P >= P * Q * R)
      throw Error('A hyperbolic triangle tiling needs 1/p + 1/q + 1/r < 1.');
    const twoType = P > 2 && Q > 2,
      L = twoType ? 2 * R : R,
      isA = (q) => (twoType ? q % 2 === 0 : Q === 2),
      valence = (q) => (isA(q) ? P : Q),
      genName = (q) => (isA(q) ? 1 : 2),
      inSide = (q) => (twoType && !isA(q) ? 0 : L - 1),
      outSide = (q) => (twoType && !isA(q) ? 1 : 0),
      zExponent = (q) => (twoType ? Math.floor(q / 2) : q);

    // The root star's exposed arc is its full polygon, with one inside star at
    // every vertex. Every later generation reads only this finite boundary list.
    const suffixCache = [null, new Map(), new Map(), new Map()];
    function generatorPair(type, power) {
      const cache = suffixCache[type];
      if (!cache.has(power)) cache.set(power, [type, power]);
      return cache.get(power);
    }
    const rootSeq = [];
    let boundary = Array.from({ length: L }, (_, q) => ({ seq: rootSeq, q, i: 1 })),
      total = 1;
    const records = [
      [
        {
          seq: rootSeq,
          parent: null,
          k: -1,
          a: 0,
          arcStart: 0,
          arcLen: L,
          ...(includeStates
            ? { parentSide: -1, parentState: null, state: [0, L, Array(L).fill(1)] }
            : {}),
        },
      ],
    ];
    for (let n = 1; n < layerCount; n++) {
      const polygonLimit = analysis ? 200000 : 20000,
        triangleLimit = analysis ? 2000000 : 200000,
        parentStates = includeStates
          ? new Map(records.at(-1).map((star) => [JSON.stringify(star.seq), star.state]))
          : null,
        m = boundary.length,
        gaps = new Int32Array(m);
      for (let k = 0; k < m; k++) {
        gaps[k] = valence(boundary[k].q) - boundary[k].i;
        if (gaps[k] < 1) throw Error('invalid boundary gap');
      }
      const stars = [],
        indexOfA1 = new Int32Array(m).fill(-1);

      // At a tail vertex with gap g=V-i, there are g outside stars. The fan
      // C_a = W Z^ell G^(-a), a=1,...,g, runs from the outgoing side to the
      // incoming side. Entry sides (g>1) own C_1; gap-1 exit sides emit none.
      for (let k = 0; k < m; k++) {
        const g = gaps[k];
        if (g < 2) continue;
        const e = boundary[k];
        if (parentFilter && !parentFilter(e.seq)) continue;
        const q = e.q,
          type = genName(q),
          order = valence(q),
          l = zExponent(q),
          prefix = l ? e.seq.concat([generatorPair(3, l)]) : e.seq;
        for (let a = g - 1; a >= 1; a--) {
          const power = (order - (a % order)) % order,
            seq = prefix.concat([generatorPair(type, power)]);
          // The internal sides always form one cyclic chain, so no temporary
          // set is needed. a=1 additionally follows gap-1 continuations.
          let continuations = 0;
          if (a === 1) {
            let next = (k + 1) % m,
              nextGap = gaps[next],
              guard = 0;
            while (true) {
              continuations++;
              if (nextGap > 1) break;
              next = (next + 1) % m;
              nextGap = gaps[next];
              if (++guard > m) throw Error('gap-1 chain did not terminate');
            }
          }
          const arcLen = L - 2 - continuations,
            arcStart = arcLen > 0 ? (outSide(q) + 1) % L : 0;
          stars.push({
            seq,
            parent: e.seq,
            k,
            a,
            arcStart,
            arcLen,
            ...(includeStates ? { parentSide: q, parentState: null, state: null } : {}),
          });
          if (a === 1) indexOfA1[k] = stars.length - 1;
        }
      }

      // R=2, valence-3 zero-arc correction: the two flanking stars share an
      // edge at the zero star's opposite valence-3 vertex. Each loses one
      // exposed side; the special zero arc adds no junction occupancy.
      const specialZero = new Uint8Array(stars.length);
      if (R === 2 && stars.length) {
        const previous = new Int32Array(stars.length).fill(-1),
          next = new Int32Array(stars.length).fill(-1);
        let last = -1;
        for (let i = 0; i < stars.length; i++) {
          if (stars[i].arcLen > 0) last = i;
          previous[i] = last;
        }
        if (last < 0) throw Error('no positive arc');
        const final = last;
        for (let i = 0; i < stars.length; i++) if (previous[i] < 0) previous[i] = final;
        last = -1;
        for (let i = stars.length - 1; i >= 0; i--) {
          if (stars[i].arcLen > 0) last = i;
          next[i] = last;
        }
        if (last < 0) throw Error('no positive arc');
        const first = last;
        for (let i = stars.length - 1; i >= 0; i--) if (next[i] < 0) next[i] = first;
        for (let j = 0; j < m; j++) {
          if (gaps[j] !== 1 || valence(boundary[j].q) !== 3) continue;
          const k = (j - 1 + m) % m,
            zi = indexOfA1[k];
          if (zi < 0 && parentFilter) continue;
          if (zi < 0 || stars[zi].arcLen !== 0) throw Error('missing valence-3 zero arc');
          specialZero[zi] = 1;
          const left = previous[zi],
            right = next[zi];
          if (left === right) {
            if (stars[left].arcLen < 2) throw Error('shared arc too short');
            stars[left].arcLen -= 2;
            stars[left].arcStart = (stars[left].arcStart + 1) % L;
          } else {
            if (stars[left].arcLen < 1 || stars[right].arcLen < 1)
              throw Error('flanking arc too short');
            stars[left].arcLen--;
            stars[right].arcStart = (stars[right].arcStart + 1) % L;
            stars[right].arcLen--;
          }
        }
      }

      // Internal vertices have occupancy 1. A junction has two flanking stars
      // plus one star per ordinary intervening zero arc.
      const nextBoundary = [];
      let zeroRun = 0;
      // The final record is used directly. Only a later generation needs
      // the much larger boundary adjacency list, so skip just that list.
      const buildBoundary = n + 1 !== layerCount || includeStates;
      for (let si = 0; buildBoundary && si < stars.length; si++) {
        const star = stars[si];
        if (star.arcLen === 0) {
          if (!specialZero[si]) zeroRun++;
          continue;
        }
        const junction = 2 + zeroRun;
        zeroRun = 0;
        for (let t = 0; t < star.arcLen; t++) {
          nextBoundary.push({
            seq: star.seq,
            q: (star.arcStart + t) % L,
            i: t === 0 ? junction : 1,
          });
        }
      }
      if (zeroRun > 0 && nextBoundary.length) nextBoundary[0].i += zeroRun;
      total += stars.length;
      if (total > polygonLimit || 2 * R * total > triangleLimit)
        throw Error('More than 20,000 polygons or 200,000 triangles; reduce Coronas.');
      if (includeStates) {
        const indices = new Map(stars.map((star, index) => [JSON.stringify(star.seq), index])),
          occupancies = stars.map(() => Array(L).fill(1));
        for (const edge of nextBoundary) {
          const index = indices.get(JSON.stringify(edge.seq));
          if (index === undefined) throw Error('boundary word lost its star state');
          occupancies[index][edge.q] = edge.i;
        }
        for (let index = 0; index < stars.length; index++) {
          const star = stars[index];
          star.state = [star.arcStart, star.arcLen, occupancies[index]];
          star.parentState = parentStates.get(JSON.stringify(star.parent));
          if (!star.parentState) throw Error('designated parent lost its state');
        }
      }
      records.push(stars);
      boundary = buildBoundary ? nextBoundary : [];
    }
    return { records, total };
  }

  // Exhaust the finite per-star boundary states at runtime. The root-to-second-
  // corona transitions are the base case. Evaluate one generic step at a time,
  // stopping as soon as no new state or conflicting transition appears.
  function coronaStateClosure(P, Q, R, maxLayers = 4) {
    if (!Number.isInteger(maxLayers) || maxLayers < 2)
      throw Error('state closure needs at least two coronas');
    const states = new Map(),
      transitions = new Map(),
      conflicts = [],
      counts = [];
    let saturatedCorona = null,
      maximumOccupancy = 0,
      capError = null;
    for (let depth = 1; depth <= maxLayers; depth++) {
      let traced;
      try {
        traced = coronaStarLayers(P, Q, R, depth, true, true);
      } catch (error) {
        if (!/reduce Coronas/.test(error.message)) throw error;
        capError = error.message;
        break;
      }
      const { records } = traced,
        n = records.length - 1;
      for (const star of records[n]) {
        for (const occupancy of star.state[2])
          maximumOccupancy = Math.max(maximumOccupancy, occupancy);
        const key = JSON.stringify(star.state);
        if (!states.has(key)) states.set(key, { corona: n + 1, state: star.state });
      }
      if (n >= 1) {
        for (const star of records[n]) {
          const key = JSON.stringify([star.parentState, star.parentSide, star.a]),
            child = JSON.stringify(star.state);
          if (transitions.has(key) && transitions.get(key) !== child)
            conflicts.push({ key, first: transitions.get(key), second: child });
          transitions.set(key, child);
          if (!states.has(JSON.stringify(star.parentState)))
            throw Error('transition starts from an unknown parent state');
        }
      }
      const previous = counts.at(-1);
      counts.push({ corona: n + 1, states: states.size, transitions: transitions.size });
      if (previous && states.size === previous.states) {
        saturatedCorona = n + 1;
        break;
      }
    }
    return {
      p: P,
      q: Q,
      r: R,
      complete: saturatedCorona !== null,
      saturatedCorona,
      capError,
      states: states.size,
      transitions: transitions.size,
      counts,
      conflicts,
      maximumOccupancy,
    };
  }

  function triangleTilingCoronas(P, Q, R, layers = 1, sort = true, starFilter = null) {
    P = Number(P);
    Q = Number(Q);
    R = Number(R);
    const requestedP = P,
      requestedQ = Q,
      requestedR = R,
      I = [1, 0, 0, 1],
      mm = (a, b) => [
        a[0] * b[0] + a[1] * b[2],
        a[0] * b[1] + a[1] * b[3],
        a[2] * b[0] + a[3] * b[2],
        a[2] * b[1] + a[3] * b[3],
      ];
    const rot = (t) => {
        const c = Math.cos(t / 2),
          s = Math.sin(t / 2);
        return [c, s, -s, c];
      },
      up = (t) => [Math.exp(t / 2), 0, 0, Math.exp(-t / 2)];
    const apply = (m, z) => {
      const nx = m[0] * z.x + m[1],
        ny = m[0] * z.y,
        dx = m[2] * z.x + m[3],
        dy = m[2] * z.y,
        dd = dx * dx + dy * dy;
      return { x: (nx * dx + ny * dy) / dd, y: (ny * dx - nx * dy) / dd };
    };
    const disk = (m, z) => {
      const w = apply(m, z),
        d = w.x * w.x + (w.y + 1) ** 2;
      return C((w.x * w.x + w.y * w.y - 1) / d, (-2 * w.x) / d);
    };
    const alpha = Math.PI / P,
      beta = Math.PI / Q,
      gamma = Math.PI / R,
      a = acosh(
        (Math.cos(alpha) + Math.cos(beta) * Math.cos(gamma)) / (Math.sin(beta) * Math.sin(gamma))
      ),
      b = acosh(
        (Math.cos(beta) + Math.cos(alpha) * Math.cos(gamma)) / (Math.sin(alpha) * Math.sin(gamma))
      ),
      A = { x: 0, y: Math.exp(b) },
      B = apply(mm(rot(gamma), up(a)), { x: 0, y: 1 }),
      D = apply(mm(rot(-gamma), up(a)), { x: 0, y: 1 }),
      origin = { x: 0, y: 1 };
    const X = Array.from({ length: P + 1 }, () => I),
      Y = Array.from({ length: Q + 1 }, () => I),
      Z = Array.from({ length: R + 1 }, () => I);
    for (let k = 1; k < P; k++) X[k] = mm(mm(up(b), rot(2 * alpha * k)), up(-b));
    for (let k = 1; k < Q; k++)
      Y[k] = mm(mm(mm(mm(rot(gamma), up(a)), rot(2 * beta * k)), up(-a)), rot(-gamma));
    for (let k = 1; k < R; k++) Z[k] = rot(2 * gamma * k);
    const branchMatrices = new Map();
    function branchMatrix(seq) {
      if (branchMatrices.has(seq)) return branchMatrices.get(seq);
      let m = I;
      for (const [type, power] of seq) m = mm(m, (type === 1 ? X : type === 2 ? Y : Z)[power]);
      branchMatrices.set(seq, m);
      return m;
    }
    function radiusPointsForStar() {
      if (this.radiusPoints) return this.radiusPoints;
      const points = [];
      for (let j = 0; j < R; j++) {
        const kiteMatrix = mm(this.m, Z[j]);
        if (P > 2) points.push(disk(kiteMatrix, A));
        points.push(disk(kiteMatrix, B));
      }
      this.radiusPoints = points;
      return points;
    }
    // Radius expansion and exact output membership use different tests. The
    // parent callback needs only a cheap expanded-radius circumradius bound.
    const parentFilter = starFilter
        ? (seq) => starFilter({ center: disk(branchMatrix(seq), origin), boundaryParent: true })
        : null,
      generated = coronaStarLayers(P, Q, R, layers, false, Boolean(starFilter), parentFilter);
    const wordKey = (seq) => seq.map((x) => x.join(':')).join(';');

    // Drawing starts here. A child suffix has at most a Z move and one X/Y
    // power, so multiply that suffix by its parent's matrix once. Object-keyed
    // word identity avoids rescanning words or serializing them for lookup.
    const rootWord = generated.records[0][0].seq,
      parentMatrices = new Map([[rootWord, I]]),
      drawnStars = generated.records.map((layer) =>
        layer.map((drawn) => {
          let m = I;
          if (drawn.parent) {
            m = parentMatrices.get(drawn.parent);
            if (!m) throw Error('parent matrix missing');
          }
          const suffixStart = drawn.parent ? drawn.parent.length : 0;
          for (let at = suffixStart; at < drawn.seq.length; at++) {
            const [type, power] = drawn.seq[at];
            m = mm(m, (type === 1 ? X : type === 2 ? Y : Z)[power]);
          }
          parentMatrices.set(drawn.seq, m);
          drawn.m = m;
          if (starFilter) {
            drawn.center = disk(m, origin);
            drawn.pointsForRadius = radiusPointsForStar;
          }
          return drawn;
        })
      );

    // A radius filter still advances every exact parent matrix above, but
    // constructs kites only for retained stars. The wholly excluded stopping
    // corona therefore needs no fan geometry. Its raw automaton may be large
    // even when the retained output is small, so the output caps apply here.
    const visibleStars = starFilter
        ? drawnStars.map((layer, level) =>
            layer.filter((star, sourceIndex) => starFilter(star, sourceIndex, level))
          )
        : drawnStars,
      visibleCount = visibleStars.reduce((n, layer) => n + layer.length, 0);
    for (const layer of visibleStars)
      for (const star of layer) if (!star.starKey) star.starKey = wordKey(star.seq);
    if (visibleCount > 20000 || 2 * R * visibleCount > 200000)
      throw Error('More than 20,000 polygons or 200,000 triangles; reduce Coronas.');
    // Evaluate each oriented kite once. Its A, B, D and centre points are
    // shared by polygons and both triangle presentations without duplication.
    const oriented = visibleStars.map((layer) =>
      layer.flatMap((star) =>
        Array.from({ length: R }, (_, j) => {
          const m = mm(star.m, Z[j]);
          return {
            m,
            starKey: star.starKey,
            atA: disk(m, A),
            atB: disk(m, B),
            atD: disk(m, D),
            atOrigin: disk(m, origin),
          };
        })
      )
    );
    const records = visibleStars.map((layer, level) =>
      layer.flatMap((star, index) =>
        oriented[level].slice(index * R, (index + 1) * R).map((kite, j) => ({
          seq: j ? star.seq.concat([[3, j]]) : star.seq,
          m: kite.m,
          starKey: star.starKey,
          starMatrix: star.m,
          parentKey: star.parent ? wordKey(star.parent) : null,
        }))
      )
    );
    const polygonLayers = visibleStars.map((layer, level) =>
      layer.map((star, index) => {
        const points = [];
        if (star.pointsForRadius) points.push(...star.pointsForRadius());
        else
          for (const kite of oriented[level].slice(index * R, (index + 1) * R)) {
            if (P > 2) points.push(kite.atA);
            points.push(kite.atB);
          }
        return {
          points,
          center: star.center || disk(star.m, origin),
          starKey: star.starKey,
        };
      })
    );
    const publicFan = sort && requestedR < Math.max(P, Q),
      triangleLayers = publicFan
        ? visibleStars.map((layer, level) =>
            layer.flatMap((star, index) => {
              const centre = disk(star.m, origin),
                tiles = [];
              for (let j = 0; j < R; j++) {
                const kite = oriented[level][index * R + j],
                  next = oriented[level][index * R + ((j + 1) % R)];
                if (P === 2) {
                  // Möbius translation by kite.atB maps next.atB to w on a
                  // diameter. If rho=|w|, its midpoint is exactly
                  // kite.atB + w/(1+sqrt(1-rho^2) in inverse Möbius coordinates.
                  const displaced = mobiusMinus(next.atB, kite.atB),
                    rho = abs(displaced),
                    midpoint = mobiusPlus(
                      kite.atB,
                      scale(displaced, 1 / (1 + Math.sqrt((1 - rho) * (1 + rho))))
                    );
                  tiles.push(
                    { points: [centre, kite.atB, midpoint], shaded: false },
                    { points: [centre, midpoint, next.atB], shaded: false }
                  );
                } else {
                  tiles.push(
                    { points: [centre, kite.atA, kite.atB], shaded: false },
                    { points: [centre, kite.atB, next.atA], shaded: true }
                  );
                }
              }
              return tiles;
            })
          )
        : oriented.map((layer) =>
            layer.flatMap((kite) => [
              { points: [kite.atA, kite.atB, kite.atOrigin], shaded: false, starKey: kite.starKey },
              { points: [kite.atA, kite.atOrigin, kite.atD], shaded: true, starKey: kite.starKey },
            ])
          );
    // Each kite is one matched ABC/ACD pair: consecutive triangles therefore
    // alternate. This is the same reflection parity as checkerTriangleColours,
    // computed without a second, expensive geometric adjacency search.
    const triangles = triangleLayers.flat();
    triangles.forEach((tile, i) => (tile.shaded = i % 2 === 1));
    return {
      p: requestedP,
      q: requestedQ,
      r: requestedR,
      triangleLayers,
      polygonLayers,
      triangles,
      polygons: polygonLayers.flat(),
      automatonRecords: records,
      generator: 'automaton',
    };
  }
  // Radius output uses exact distance to each convex star polygon. Its parent's
  // expanded-radius circumradius test is only a sound branch-pruning bound.
  // Each star has the same circumradius under the triangle group.
  function coronaRadiusCircumradius(tile) {
    return tile.points.reduce((radius, point) => Math.max(radius, dist(tile.center, point)), 0);
  }
  // If a child meets the ball, a geodesic from its centre to that child
  // meets a previous-corona tile T adjacent to it. The designated parent P
  // touches that child as well. Hence dist(c,P) <= dist(c,T) + diam(child)
  // < rho + 2R. We expand every such parent, then use exact distance for output.
  function triangleTilingRadiusResult(P, Q, R, sort, radius) {
    const rootTile = triangleTilingCoronas(P, Q, R, 1, sort).polygonLayers[0][0],
      centre = rootTile.center,
      tileRadius = coronaRadiusCircumradius(rootTile);
    for (let corona = 1; ; corona++) {
      const result = triangleTilingCoronas(P, Q, R, corona, sort, (star) => {
        const lowerBound = dist(centre, star.center) - tileRadius;
        if (star.boundaryParent) return lowerBound < radius + 2 * tileRadius;
        if (lowerBound >= radius) return false;
        return distanceToTilingPolygon(centre, star.pointsForRadius()) < radius;
      });
      if (result.polygonLayers.at(-1).length) continue;
      result.polygonLayers.pop();
      result.triangleLayers.pop();
      result.automatonRecords.pop();
      result.polygons = result.polygonLayers.flat();
      result.triangles = result.triangleLayers.flat();
      return {
        ...result,
        extent: 'radius',
        radius,
        radiusFraction: Math.tanh(radius / 2),
        stoppingCorona: corona,
      };
    }
  }

  function triangleTiling(P, Q, R, layers = 1, sort = true, radius = null) {
    if (radius === null) return triangleTilingCoronas(P, Q, R, layers, sort);
    radius = Number(radius);
    if (!Number.isFinite(radius) || radius < 0)
      throw Error('Tiling radius must be a finite nonnegative hyperbolic distance.');
    return triangleTilingRadiusResult(P, Q, R, sort, radius);
  }
  function tileCentre(poly) {
    return scale(poly.reduce(add, C()), 1 / poly.length);
  }
  // Rotating a seed around every displayed vertex gives the full vertex corona, including vertex-only
  // contacts. Centres travel with the polygons so their triangle fans are available without a second family.
  // Independent geometric rotation-BFS test oracle; never called by the generator.
  function tileCoronaLayers(seed, orders, layers, limit = 20000) {
    const eps = 1e-9,
      bins = new Map(),
      seen = [];
    const find = (c) => {
      const x = Math.floor(c.x / eps),
        y = Math.floor(c.y / eps);
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++)
          for (const k of bins.get(i + ',' + j) || []) if (abs(sub(seen[k], c)) <= eps) return true;
      return false;
    };
    const addUnique = (tile) => {
      const c = tileCentre(tile.points);
      if (find(c)) return false;
      const n = seen.length,
        x = Math.floor(c.x / eps),
        y = Math.floor(c.y / eps),
        key = x + ',' + y;
      seen.push(c);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(n);
      return true;
    };
    let front = [seed],
      total = 1;
    addUnique(seed);
    const out = [front];
    while (out.length < layers) {
      const next = [];
      for (const tile of front)
        for (let i = 0; i < tile.points.length; i++) {
          const order = typeof orders === 'number' ? orders : orders[i];
          for (let k = 1; k < order; k++) {
            const points = tile.points.map((z) =>
                rotatePoint(z, tile.points[i], (TAU * k) / order)
              ),
              image = {
                points,
                center: rotatePoint(tile.center, tile.points[i], (TAU * k) / order),
              };
            if (addUnique(image)) {
              if (total + next.length + 1 > limit)
                throw Error('More than 20,000 polygons; reduce Coronas.');
              next.push(image);
            }
          }
        }
      total += next.length;
      front = next;
      out.push(front);
    }
    return out;
  }
  function regularCoronaTiling(p, q, layers, details = false) {
    const seed = triangleTiling(2, q, p, 1, false).polygonLayers[0][0],
      out = tileCoronaLayers({ points: seed.points, center: C() }, q, layers);
    return details ? out : out.map((layer) => layer.map((tile) => tile.points));
  }
  function coronaTriangleLayers(layers, regular) {
    return layers.map((layer) =>
      layer.flatMap((tile) => {
        const c = tile.center,
          p = tile.points;
        if (!regular)
          return p.map((a, i) => ({ points: [c, a, p[(i + 1) % p.length]], shaded: false }));
        return p.flatMap((a, i) => {
          const b = p[(i + 1) % p.length],
            mid = geodesicMidpoint(geodesicFromPoints(a, b), a, b);
          return [
            { points: [c, a, mid], shaded: false },
            { points: [c, mid, b], shaded: false },
          ];
        });
      })
    );
  }

  function regularTiling(p, q, layers = 1, radius = null) {
    p = Number(p);
    q = Number(q);
    layers = Number(layers);
    if (![p, q].every(Number.isInteger) || p < 3 || q < 3)
      throw Error('p and q must be integers at least 3.');
    if (radius === null && (!Number.isInteger(layers) || layers < 1))
      throw Error('Coronas must be a positive integer.');
    if (radius !== null && (!Number.isFinite(radius) || radius < 0))
      throw Error('Tiling radius must be a finite nonnegative hyperbolic distance.');
    if ((p - 2) * (q - 2) <= 4) throw Error('A hyperbolic {P,Q} tiling needs (p−2)(q−2)>4.');
    const triangle = triangleTiling(2, q, p, layers, true, radius),
      out = triangle.polygonLayers.map((layer) => layer.map((x) => x.points));
    if (out.reduce((n, x) => n + x.length, 0) > 20000)
      throw Error('More than 20,000 polygons; reduce Coronas.');
    return {
      polygons: out.flat(),
      layers: out,
      branch: 'triangle-group',
      extent: triangle.extent,
      radius: triangle.radius,
      stoppingCorona: triangle.stoppingCorona,
      radiusFraction: triangle.radiusFraction,
    };
  }
  // Checkerboard colours are the reflection parity, propagated across shared edges from
  // the base ABC/ACD pair. No word-traversal assumptions or floating-point tile deduplication.
  function checkerTriangleColours(triangles) {
    const edge = new Map(),
      neighbours = triangles.map(() => []),
      point = (z) => Math.round(z.x * 1e9) + ',' + Math.round(z.y * 1e9);
    triangles.forEach((tile, i) =>
      tile.points.forEach((a, j) => {
        const key = [point(a), point(tile.points[(j + 1) % 3])].sort().join('|'),
          old = edge.get(key);
        if (old === undefined) edge.set(key, i);
        else if (old !== i) {
          neighbours[old].push(i);
          neighbours[i].push(old);
        }
      })
    );
    const colours = Array(triangles.length);
    for (let start = 0; start < triangles.length; start++)
      if (colours[start] === undefined) {
        colours[start] = false;
        const queue = [start];
        for (let at = 0; at < queue.length; at++)
          for (const n of neighbours[queue[at]]) {
            const opposite = !colours[queue[at]];
            if (colours[n] === undefined) {
              colours[n] = opposite;
              queue.push(n);
            } else if (colours[n] !== opposite) return null;
          }
      }
    return colours;
  }
  // Null means that the edge-adjacency graph is not bipartite; otherwise one boolean per polygon.
  function bipartiteTileColours(polygons) {
    const edge = new Map(),
      neighbours = polygons.map(() => []),
      point = (z) => Math.round(z.x * 1e8) + ',' + Math.round(z.y * 1e8);
    polygons.forEach((poly, i) =>
      poly.forEach((a, j) => {
        const key = [point(a), point(poly[(j + 1) % poly.length])].sort().join('|'),
          old = edge.get(key);
        if (old === undefined) edge.set(key, i);
        else if (old !== i) {
          neighbours[old].push(i);
          neighbours[i].push(old);
        }
      })
    );
    const colours = Array(polygons.length);
    for (let start = 0; start < polygons.length; start++)
      if (colours[start] === undefined) {
        colours[start] = false;
        const queue = [start];
        for (let at = 0; at < queue.length; at++)
          for (const n of neighbours[queue[at]]) {
            if (colours[n] === undefined) {
              colours[n] = !colours[queue[at]];
              queue.push(n);
            } else if (colours[n] === colours[queue[at]]) return null;
          }
      }
    return colours;
  }
  function polygonsFix(p) {
    return p;
  }
  function reflectObjectSamples(samples, g) {
    return samples.map((branch) => branch.map((z) => reflectPoint(z, g)));
  }

  root.HyperGeometry = {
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
    geodesicFromPoints,
    geodesicFromTangent,
    geodesicFromEndpoints,
    orthogonalResidual,
    mobiusMinus,
    mobiusPlus,
    canonical,
    reflectPoint,
    rotatePoint,
    regularPolygonCircumradius,
    regularPolygonFromVertex,
    regularPolygonFromAngle,
    translatePoint,
    geodesicIntersection,
    sharedIdeal,
    sampleGeodesic,
    geodesicSegmentSamples,
    tangentAt,
    pointToGeodesic,
    distanceToGeodesicSegment,
    distanceToTilingPolygon,
    commonPerpendicular,
    crossRatioDistance,
    hyperbolicCircle,
    circumcircle,
    circleThroughThree,
    circularArcFromPoints,
    endpointCrossRatio,
    crossRatioDistance,
    hypercycle,
    sampleHypercircle: sampleHypercycle,
    sampleHypercycle,
    horocycle,
    horocycleLevel,
    sampleCircle,
    polygonAngles,
    polygonArea,
    polygonPerimeter,
    geodesicMidpoint,
    seedTessellation,
    coronaStarLayers,
    coronaStateClosure,
    triangleTilingCoronas,
    coronaRadiusCircumradius,
    triangleTiling,
    tileCoronaLayers,
    regularCoronaTiling,
    regularTiling,
    bipartiteTileColours,
    checkerTriangleColours,
    tileCentre,
    reflectObjectSamples,
  };
})(typeof window !== 'undefined' ? window : globalThis);
// ==== END GEOMETRY ====
