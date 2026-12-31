// ==== MEASUREMENTS AND ANNOTATIONS (pure, Node-testable) ====
// A measurement is an object of type 'measure' with parents, a mode and a 'show' switch. When shown it is drawn
// (and exported) as an annotation in the 'measurement' style; a hidden one is kept but not drawn.
// Which measurement a set of parent resolutions makes: the same pairing the measure tool uses.
function measureKind(parents, mode = 'auto') {
  const k = (r) =>
    !r || r.kind === 'error'
      ? 'error'
      : r.kind === 'point'
        ? 'point'
        : r.kind === 'polygon'
          ? 'polygon'
          : r.geo
            ? 'curve'
            : 'other';
  if (mode === 'length') return parents.length === 1 ? 'length' : 'unsupported';
  if (mode === 'area')
    return parents.length === 1 && k(parents[0]) === 'polygon' ? 'area' : 'unsupported';
  if (mode === 'angle') {
    if (parents.length === 3 && parents.some((r) => k(r) === 'point')) return 'angle';
    if (parents.length === 2 && parents.every((r) => k(r) === 'curve')) return 'angle';
    return 'unsupported';
  }
  if (mode === 'pointGeo')
    return parents.length === 2 &&
      parents.some((r) => k(r) === 'point') &&
      parents.some((r) => k(r) === 'curve')
      ? 'pointGeo'
      : 'unsupported';
  if (mode === 'geoGeo')
    return parents.length === 2 && parents.every((r) => k(r) === 'curve')
      ? 'geoGeo'
      : 'unsupported';
  // automatic
  const ks = parents.map(k);
  if (parents.length === 1 && ks[0] === 'polygon') return 'area';
  if (parents.length === 1 && ks[0] === 'curve') return 'length';
  if (parents.length === 2 && ks[0] === 'curve' && ks[1] === 'curve') {
    // two geodesics: the angle where they meet, otherwise the distance between them (section 5)
    const cp =
      parents[0] && parents[0].geo && parents[1] && parents[1].geo
        ? globalThis.HyperGeometry.commonPerpendicular(parents[0].geo, parents[1].geo)
        : null;
    return cp && cp.kind === 'intersecting' ? 'angle' : 'geoGeo';
  }
  if (parents.length === 2 && ks[0] === 'point' && ks[1] === 'point') return 'distance';
  if (
    parents.length === 2 &&
    ((ks[0] === 'point' && ks[1] === 'curve') || (ks[0] === 'curve' && ks[1] === 'point'))
  )
    return 'distance';
  if (parents.length === 3 && ks.includes('point')) return 'angle';
  return 'unsupported';
}
// A measurement's name, as the panel shows it: d(A,B), s(g), ∠(g1,g2), area(P), d(P,g), d(g1,g2).
function measurementName(kind, labels) {
  const L = labels || [];
  const nm = (i) => L[i] || '#' + (i + 1);
  if (kind === 'distance') return `d(${nm(0)},${nm(1)})`;
  if (kind === 'length' || kind === 'segment') return `s(${nm(0)})`;
  if (kind === 'angle' && /^vertex \d+ of /.test(L[1] || '')) return `∠ ${L[1]}`;
  if (kind === 'angle')
    return L.length >= 3 ? `∠(${nm(1)};${nm(0)},${nm(2)})` : `∠(${nm(0)},${nm(1)})`;
  if (kind === 'area') return L.length > 1 ? `area(${L[1]})` : `area(${nm(0)})`; // [kind placeholder, polygon]
  if (kind === 'pointGeo') return `d(${nm(0)},${nm(1)})`;
  if (kind === 'geoGeo') return `d(${nm(0)},${nm(1)})`;
  return '';
}
// Exact display for the values the expression layer keeps exact: a rational multiple of pi, a logarithm, a
// rational. Anything else uses the configured decimals.
function exactPi(v, den = 24) {
  if (!Number.isFinite(v)) return null;
  const ratio = v / Math.PI,
    gcd = (a, b) => (b ? gcd(b, a % b) : a);
  for (let d = 1; d <= den; d++) {
    const n = Math.round(ratio * d);
    if (n !== 0 && Math.abs(ratio - n / d) < 1e-9) {
      const g = gcd(Math.abs(n), d),
        nn = n / g,
        dd = d / g;
      if (dd === 1) return nn === 1 ? 'π' : nn === -1 ? '-π' : `${nn}π`;
      return nn === 1 ? `π/${dd}` : nn === -1 ? `-π/${dd}` : `${nn}π/${dd}`;
    }
  }
  return null;
}
function exactLog(v) {
  // log n when e^v is the small integer n (log 2, log 3, ...); otherwise nothing
  const e = Math.exp(v);
  for (let n = 2; n <= 64; n++) {
    if (Math.abs(e - n) < 1e-9 * Math.max(1, n)) return `log ${n}`;
  }
  return null;
}
function exactAcosH(v) {
  for (let n = 2; n <= 64; n++) if (Math.abs(Math.acosh(n) - v) < 1e-9) return n;
  return null;
}
function exactValue(v) {
  if (!Number.isFinite(v)) return String(v);
  const p = exactPi(v);
  if (p) return p;
  const r = exactRational(v);
  if (r) return r;
  const l = exactLog(v);
  if (l) return l;
  const a = exactAcosH(v);
  return a === null ? null : 'acosh ' + a;
}
function exactRational(v) {
  for (let d = 1; d <= 64; d++) {
    const n = v * d;
    if (Math.abs(n - Math.round(n)) < 1e-9 && Math.abs(v) > 1e-12)
      return d === 1 ? String(Math.round(n)) : `${Math.round(n)}/${d}`;
  }
  return v === 0 ? '0' : null;
}
// A LaTeX form of an exact value for TikZ ("$\log 2$", "$\pi/3$"), or the decimal.
function exactTex(v, decimals = 6) {
  const l = exactLaTeX(v);
  if (l) return l;
  if (Number.isFinite(v)) return Number(v).toFixed(decimals);
  return v > 0 ? '\\infty' : '\\textrm{undefined}';
}
// The LaTeX for a value where it is exact, null where it is not.
function exactLaTeX(v) {
  const p = exactPi(v);
  if (p) {
    const m = /^(-?)(\d*)π(?:\/(\d+))?$/.exec(p),
      n = m[2] ? m[2] + '\\pi' : '\\pi';
    return m[3] ? `\\frac{${m[1]}${n}}{${m[3]}}` : m[1] + n;
  }
  const r = exactRational(v);
  if (r) {
    const m = /^(\d+)\/(\d+)$/.exec(r);
    return m ? `\\frac{${m[1]}}{${m[2]}}` : r;
  }
  const l = exactLog(v);
  if (l) return l.replace(/^log (\d+)$/, '\\log $1');
  const a = exactAcosH(v);
  if (a !== null) return `\\mathop{\\mathrm{arccosh}}\\nolimits ${a}`;
  return v === 0 ? '0' : null;
}
// The text of an annotation: the value alone, or "name = value" when the object says so.
// A measurement's name with its LaTeX parts, without any DOM: d(A,B), \angle(g1,g2), area(P1), s(g1).
function texMeasName(kind, labels) {
  const L = labels || [];
  if (kind === 'angle')
    return L.length >= 3
      ? ['$\\angle(' + L[1] + ';' + L[0] + ',' + L[2] + ')$']
      : ['$\\angle(' + L[0] + ',' + L[1] + ')$'];
  const nm = measurementName(kind, L)
    .replace(/^d\(/, '\\mathrm{d}(')
    .replace(/^area\(/, '\\mathrm{area}(')
    .replace(/∠/g, '\\angle');
  return ['$' + nm + '$'];
}
const ANGLE_UNITS = ['radians', 'degrees', 'pi'];
// All angle readouts share plain and math-mode forms. Small-denominator pi forms belong to pi
// mode; the default radians mode keeps the existing exact-value behaviour.
function exactPiFraction(v) {
  const ratio = v / Math.PI,
    gcd = (a, b) => (b ? gcd(b, a % b) : a);
  for (let d = 1; d <= 24; d++) {
    const n = Math.round(ratio * d);
    if (Math.abs(ratio - n / d) < 1e-9) {
      const g = gcd(Math.abs(n), d);
      return { n: n / g, d: d / g };
    }
  }
  return null;
}
function formatAngle(value, decimals = 6, unit = 'radians') {
  unit = ANGLE_UNITS.includes(unit) ? unit : 'radians';
  const finite = Number.isFinite(value);
  if (finite && unit === 'degrees') {
    const exact = exactPiFraction(value),
      simple = exact ? String(Number(((exact.n / exact.d) * 180).toFixed(decimals))) : null;
    const text = simple === null ? ((value * 180) / Math.PI).toFixed(decimals) : simple;
    return { text: text + '°', tex: '$' + text + '^\\circ$', body: text + '^\\circ' };
  }
  if (finite && unit === 'pi') {
    if (value === 0) return { text: '0', tex: '$0$', body: '0' };
    const exact = exactPiFraction(value);
    if (exact) {
      const nn = exact.n,
        dd = exact.d,
        num = nn === 1 ? 'π' : nn === -1 ? '-π' : nn + 'π';
      if (dd === 1) {
        const body = nn === 1 ? '\\pi' : nn === -1 ? '-\\pi' : nn + '\\pi';
        return { text: num, tex: '$' + body + '$', body };
      }
      const texBody =
        nn === 1
          ? `\\frac{\\pi}{${dd}}`
          : nn === -1
            ? `\\frac{-\\pi}{${dd}}`
            : `\\frac{${nn}\\pi}{${dd}}`;
      return { text: num + '/' + dd, tex: '$' + texBody + '$', body: texBody };
    }
    const ratio = value / Math.PI,
      text = ratio.toFixed(decimals);
    return { text: text + 'π', tex: '$' + text + '\\pi$', body: text + '\\pi' };
  }
  const exact =
    (finite && value > 0 ? exactPi(value) : null) ||
    exactRational(value) ||
    (finite && value > 0 ? exactLog(value) : null);
  const text = exact || (finite ? Number(value).toFixed(decimals) : String(value));
  const tex = finite
    ? exact
      ? exact === 'π'
        ? '$\\pi$'
        : '$' + exactTex(value, decimals) + '$'
      : '$' + Number(value).toFixed(decimals) + '$'
    : value === Infinity
      ? '$\\infty$'
      : String(value);
  return { text, tex, body: tex.startsWith('$') ? tex.slice(1, -1) : tex };
}
function annotationText(
  o,
  kind,
  value,
  decimals = 6,
  labels,
  angleUnit = 'radians',
  display = 'exact'
) {
  const decimalAngle = () => {
      const n =
          angleUnit === 'degrees'
            ? (value * 180) / Math.PI
            : angleUnit === 'pi'
              ? value / Math.PI
              : value,
        text = Number(n).toFixed(decimals),
        suffix = angleUnit === 'degrees' ? '^\\circ' : angleUnit === 'pi' ? '\\pi' : '';
      return {
        text: text + (angleUnit === 'degrees' ? '°' : angleUnit === 'pi' ? 'π' : ''),
        tex: '$' + text + suffix + '$',
        body: text + suffix,
      };
    },
    numeric =
      display === 'decimal' && kind === 'angle'
        ? decimalAngle()
        : kind === 'angle'
          ? formatAngle(value, decimals, angleUnit)
          : null;
  const exact = numeric
    ? numeric.text
    : (() => {
        if (display !== 'exact') return null;
        const plain =
          (value > 0 ? exactPi(value) : null) ||
          exactRational(value) ||
          (value > 0 ? exactLog(value) : null);
        if (plain) return plain;
        const a = Number.isFinite(value) && exactAcosH(value) !== null ? exactAcosH(value) : null;
        return a === null ? null : 'acosh ' + a;
      })();
  const tex = numeric
    ? numeric.tex
    : Number.isFinite(value) && value !== null
      ? exact
        ? exact === 'π'
          ? '$\\pi$'
          : '$' + exactTex(value, decimals) + '$'
        : '$' + Number(value).toFixed(decimals) + '$'
      : value === Infinity
        ? '$\\infty$'
        : String(value);
  const texName = labels && labels.length ? texMeasName(kind, labels).join('') : '';
  return {
    text:
      o && o.annotateName && labels?.length
        ? `${measurementName(kind, labels)} = ${exact || (Number.isFinite(value) ? Number(value).toFixed(decimals) : value === Infinity ? '∞' : String(value))}`
        : exact ||
          (Number.isFinite(value)
            ? Number(value).toFixed(decimals)
            : value === Infinity
              ? '∞'
              : String(value)),
    tex: o && o.annotateName && labels?.length ? texName + ' = ' + tex : tex,
    body: tex.startsWith('$') ? tex.slice(1, -1) : tex,
  };
}
// ==== TEXT OBJECTS (pure, Node-testable) ====
// A text object's content is LaTeX: text mode with $...$ maths, or (fs='math') one display formula without the $.
// sizes follow ipe's text presets; the point sizes are the on-screen ones (TeX's 10pt/12pt/17.28pt, scaled).
const TEXT_SIZES = {
  small: { px: 11, pt: 7.8 },
  normal: { px: 14, pt: 10 },
  large: { px: 20, pt: 14.4 },
};
const TEXT_ALIGN = ['left', 'center', 'right'];
function textSize(o) {
  return TEXT_SIZES[(o && o.fs) || 'normal'] || TEXT_SIZES.normal;
}
// The maths or LaTeX to hand to KaTeX for one piece of content: a bare formula, or the whole text in text mode.
// An empty piece renders as nothing at all.
function textSource(content, math) {
  const s = String(content == null ? '' : content);
  if (!s.trim()) return null;
  if (math) return { tex: s, display: false, mode: 'math' };
  // text mode: the text is LaTeX (accents, macros), so it goes into \textrm{...}; $...$ inside it is maths
  // a $...$ piece inside the text is maths: KaTeX reads maths inside \textrm{...}, so the whole piece stays in one
  // text wrapper, and each piece is its own group (see tests: a bare $ piece at the top level is not accepted)
  const parts = s.split(/(\$[^$]*\$)/).filter((p) => p !== '');
  // inside \textrm{...} these are still LaTeX's specials (a '#' alone ends the argument): they are escaped, nothing else
  // a maths piece goes in as the formula itself: KaTeX does not switch on $ inside \textrm{...}
  return {
    tex: parts
      .map((p) =>
        /^\$[\s\S]*\$$/.test(p)
          ? p.slice(1, -1)
          : '\\textrm{' + p.replace(/([#%&_{}])/g, '\\$1') + '}'
      )
      .join(''),
    display: false,
    mode: 'text',
  };
}
// A tilde is a non-breaking space in LaTeX; nothing else about the content is rewritten.
// Content reaches the TikZ node verbatim; only a tilde (which LaTeX makes a non-breaking space) is named.
function textTikzContent(content, math) {
  const s = String(content == null ? '' : content);
  return math ? s : s.replace(/~/g, '\\textasciitilde{}');
}
// ipe's alignment names, and where the node's anchor puts the box relative to the point.
function textAlign(o) {
  const a = o && o.align;
  return TEXT_ALIGN.includes(a) ? a : 'left';
}
function textAnchorFor(align) {
  return align === 'center' ? 'base' : align === 'right' ? 'base east' : 'base west';
}
// Where a text object sits: at its own point, or pinned to an object (a point, or a curve at a parameter 0..1).
function textPlacement(o, place) {
  // place: {point(id)->z, curve(id,t)->{point,tangent}}
  const pin = o && o.pin;
  if (!pin || !pin.target) return null;
  if (pin.kind === 'point') {
    const z = place.point(pin.target);
    if (!z) return null;
    const d = pin.offset || { x: 0, y: 0 };
    return { point: { x: z.x + d.x, y: z.y + d.y }, offset: d };
  }
  if (pin.kind === 'curve') {
    const q = place.curve(pin.target, pin.t == null ? 0.5 : pin.t);
    if (!q) return null;
    const dir = q.tangent || { x: 1, y: 0 };
    const n = { x: -dir.y, y: dir.x };
    const d = pin.offset || 0;
    return {
      point: { x: q.point.x + n.x * d, y: q.point.y + n.y * d },
      offset: pin.offset || 0,
      tangent: dir,
    };
  }
  return null;
}
// The text and label items an export carries. A text object is one box at its place; a label is one at the offset
// its object gives it. Both carry the LaTeX source and the colour, so the SVG serialiser can typeset them too.
function textItem(o, model, M, screen) {
  if (!o || o.type !== 'text') return null;
  const at = textPosition(o);
  if (!at || !String(o.text ?? '').trim()) return null;
  return {
    id: o.id,
    kind: 'text',
    annotation: true,
    model,
    point: screen ? screen(at.point) : M(at.point),
    text: String(o.text),
    math: !!o.math,
    align: textAlign(o),
    fs: o.fs || 'normal',
    styleName: o.style || 'main',
    paint: objectPaint(o, 'light'),
  };
}
function labelItem(o, r, model, M, screen) {
  if (!o.label || o.type === 'measure' || o.type === 'text' || o.type === 'measure') return null;
  const lp = labelPoint(r);
  if (!lp) return null;
  const off = objectLabelOffset(o),
    labelledPoint =
      ['halfplane', 'band'].includes(model) && H.abs(lp) > 1 - 1e-7 ? H.scale(lp, 0.9) : lp,
    base = screen ? screen(labelledPoint) : M(labelledPoint);
  return {
    id: o.id + '-label',
    kind: 'text',
    annotation: true,
    label: true,
    model,
    point: {
      x: base.x + off.dist * Math.cos(off.angle),
      y: base.y + off.dist * Math.sin(off.angle),
    },
    angle: off.angle,
    dist: off.dist,
    tex: texLabelTikz(o.label),
    screenTex: texLabel(o.label),
    label: true,
    styleName: o.style || 'main',
    paint: objectPaint(o, 'light'),
  };
}
function bareLabelFormula(s) {
  return /^\\[A-Za-z]+(?:_(?:\{[A-Za-z0-9]+\}|[A-Za-z0-9]+)|')*$/.test(s);
}
function texLabel(s) {
  if (!s) return '';
  s = String(s).replaceAll('‴', "'''").replaceAll('″', "''").replaceAll('′', "'");
  // a label may be LaTeX already ($...$ or a bare control word); a short simple name reads as maths (A_1, D'); any
  // other text is text. The TikZ file gets the maths forms under \ensuremath, so a control word like \alpha compiles.
  if (/^\$[\s\S]*\$$/.test(s.trim())) return s.trim();
  if (bareLabelFormula(s.trim())) return '$' + s.trim() + '$';
  if (/^[A-Za-z0-9_^{}'\s.+-]*$/.test(s) && !s.includes(' ')) return '$' + s + '$';
  return '\\textrm{' + s.replace(/([%&#{}_])/g, '\\$1') + '}';
}
// The same label for TikZ: maths under \ensuremath and text under core LaTeX \textrm.
function texLabelTikz(s) {
  const t = texLabel(s);
  if (/^\$[\s\S]*\$$/.test(t)) return '\\ensuremath{' + t.slice(1, -1) + '}';
  if (/^\\[A-Za-z]+\s*$/.test(t)) return '\\ensuremath{' + t.trim() + '}';
  if (/^\\textrm\{/.test(t)) return t;
  return '\\ensuremath{' + t + '}';
}
function displayPiecesOf(s) {
  return s
    .split(/(\$[^$]*\$)/)
    .filter(function (p) {
      return p !== '';
    })
    .map(function (p) {
      if (/^\$[\s\S]*\$$/.test(p)) return p.slice(1, -1);
      if (bareLabelFormula(p)) return p; // a bare control word like \alpha in a label is already a formula
      return '\\textrm{' + p.replace(/([#%&_{}])/g, '\\$1') + '}';
    });
}
// ==== END TEXT OBJECTS ====
// ==== END MEASUREMENTS ====
// ==== END EXPORT ====
