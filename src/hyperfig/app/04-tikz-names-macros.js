// ==== EXPORT (pure, Node-testable) ====
const HYPERFIG_VERSION = '1.1.0';
const HYPERFIG_VERSION_LABEL = 'HyperFig ' + HYPERFIG_VERSION;
function latexExtra(latex, key) {
  const value = latex && latex[key];
  return typeof value === 'string' && value.trim() ? value.trim() + '\n' : '';
}
function tikzNumber(value, precision = 4) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw Error('Cannot export a non-finite numeric value.');
  let out = n.toFixed(precision).replace(/(?:\.0+|(\.\d*?[1-9])0+)$/, '$1');
  if (out === '-0') out = '0';
  return out;
}
function tikzFormula(value) {
  const text = String(value);
  if (Number.isFinite(Number(text)) && text.trim()) return tikzNumber(Number(text));
  return text.replace(/-?\d+\.\d{5,}/g, (number) => tikzNumber(Number(number)));
}
function texPointBaseName(label) {
  const plain = String(label || '')
    .trim()
    .replace(/^\$|\$$/g, '')
    .replace(/[_${}]/g, '');
  return /^[A-Za-z]+[0-9]*$/.test(plain) ? plain : '';
}
function tikzUniqueName(base, used, fallback) {
  const stem = base || fallback;
  if (!used.has(stem)) return stem;
  let i = 2;
  while (used.has(stem + i)) i++;
  return stem + i;
}
function exportDefinitionFor(o, r, model) {
  if (!o || !r) return null;
  const map = (z) =>
    model === 'klein'
      ? H.klein(z)
      : model === 'band'
        ? H.band(z)
        : model === 'halfplane'
          ? H.uhp(z)
          : z;
  const ref = (point, object = null) => ({
    id: object?.id || null,
    label: object?.label || '',
    point: map(point),
  });
  const own = () => ref(r.point, o),
    pattern = (kind, points, extend = false) => ({
      kind,
      points,
      extend,
      atPoint: r.kind === 'point',
    }),
    parents = (o.parents || [])
      .map((id) => objectById(id))
      .filter((p) => p?.type === 'point' && resolve(p.id)?.point);
  if (r.kind === 'point') return pattern('point', [own()]);
  if (model !== 'disk') return null;
  if (model !== 'disk') return null;
  if (r.kind === 'ray' && o.mode === 'angleFrom') return null;
  if ((r.kind === 'geodesic' || r.kind === 'commonPerp') && (o.mode || r.kind === 'commonPerp')) {
    const geo = r.geo || r.geodesic;
    if (!geo) return null;
    return pattern(
      'geodesic',
      geo.endpoints.map((z) => ref(z)),
      false
    );
  }
  if (/^(geodesic|segment|ray|commonPerp)$/.test(r.kind)) {
    const endpoints = [r.from, r.to],
      allFinite = endpoints.every(
        (z) => z && Number.isFinite(z.x) && Number.isFinite(z.y) && H.abs(z) <= 1 + 1e-9
      );
    if (allFinite && r.kind !== 'commonPerp')
      return pattern(
        r.kind,
        endpoints.map((z) => {
          const parent = parents.find((p) => {
            const q = resolve(p.id).point;
            return Math.abs(q.x - z.x) + Math.abs(q.y - z.y) < 1e-8;
          });
          return ref(z, parent);
        }),
        true
      );
    if (r.feet?.length === 2)
      return pattern(
        'geodesic',
        r.feet.map((z) => ref(z)),
        true
      );
    const geo = r.geo || r.geodesic;
    if (geo)
      return pattern(
        'geodesic',
        geo.endpoints.map((z) => ref(z)),
        false
      );
  }
  if (r.kind === 'circle') {
    const centre = parents.find((p) => H.dist(resolve(p.id).point, r.center) < 1e-8);
    return {
      kind: 'circle',
      points: [centre ? ref(r.center, centre) : ref(r.center)],
      atPoint: false,
    };
  }
  if (r.kind === 'polygon')
    return {
      kind: 'polygon',
      points: r.points.map((z, i) =>
        ref(z, parents.length === r.points.length ? parents[i] : null)
      ),
      atPoint: false,
    };
  if (r.kind === 'horocycle') {
    const pts = parents.map((p) => ref(resolve(p.id).point, p));
    const xiRef = pts.find(
        (p) =>
          Math.abs(p.point.x - r.horocycle.xi.x) + Math.abs(p.point.y - r.horocycle.xi.y) < 1e-8
      ),
      pRef = pts.find((p) => p !== xiRef);
    return {
      kind: 'horocycle',
      points: [xiRef || ref(r.horocycle.xi), pRef || ref(r.point)],
      atPoint: false,
    };
  }
  return null;
}
function tikzDefinitionForItem(it) {
  if (it.definition) return it.definition;
  const ref = (id, point) => ({ id: id || null, label: '', point });
  if (it.kind === 'point') return { kind: 'point', points: [ref(it.id, it.point)], atPoint: true };
  if (it.kind === 'geodesic')
    return {
      kind: 'geodesic',
      points: (it.geo || it.geodesic).endpoints.map((p, i) => ref(it.id + '-ideal-' + i, p)),
      extend: false,
      atPoint: false,
    };
  if (it.kind === 'circle')
    return { kind: 'circle', points: [ref(it.id + '-centre', it.center)], atPoint: false };
  if (it.kind === 'horocycle')
    return {
      kind: 'horocycle',
      points: [ref(it.id + '-xi', it.xi), ref(it.id + '-point', it.point)],
      atPoint: false,
    };
  if (it.kind === 'label' && it.id?.endsWith('-label'))
    return {
      kind: 'label',
      points: [ref(it.id.slice(0, -6), it.point)],
      atPoint: true,
    };
  return null;
}
function tikzPointRegistry(items) {
  const names = new Map(),
    used = new Set(),
    coords = [],
    heightCap = state.view.model === 'halfplane' ? halfplaneFiniteHeightCap() : Infinity,
    capped = (p) => (p.y > heightCap ? { x: p.x, y: heightCap } : p);
  let anonymous = 0;
  const key = (ref) => ref.id || JSON.stringify([ref.point.x, ref.point.y]);
  for (const it of items) {
    const def = tikzDefinitionForItem(it);
    if (!def?.points?.length) continue;
    for (const ref of def.points) {
      if (!ref?.point || !Number.isFinite(ref.point.x) || !Number.isFinite(ref.point.y)) continue;
      const k = key(ref);
      if (names.has(k)) continue;
      const shared = !ref.label
        ? coords.find(
            (c) =>
              Math.abs(c.point.x - ref.point.x) < 1e-12 && Math.abs(c.point.y - ref.point.y) < 1e-12
          )
        : null;
      if (shared) {
        names.set(k, shared.name);
        continue;
      }
      const fallback = 'p' + ++anonymous,
        name = tikzUniqueName(texPointBaseName(ref.label), used, fallback);
      used.add(name);
      names.set(k, name);
      coords.push({ name, point: capped(ref.point) });
    }
  }
  for (const it of items) {
    if (it.kind === 'hypercycle')
      it.circles.forEach((circle, i) => {
        const id = it.id + '-hypercycle-' + i;
        if (names.has(id)) return;
        const name = 'p' + ++anonymous;
        names.set(id, name);
        used.add(name);
        coords.push({ name, point: capped(circle.c) });
      });
    const geo = it.geo || it.geodesic;
    if (
      it.kind === 'geodesic' &&
      it.definition?.extend &&
      geo &&
      (geo.diameter ||
        Math.abs(geo.r) > 50 ||
        tikzDiameterLike(it.definition.points.map((p) => p.point)))
    )
      geo.endpoints.forEach((point, i) => {
        const id = it.id + '-ideal-' + i;
        if (names.has(id)) return;
        const name = 'p' + ++anonymous;
        names.set(id, name);
        used.add(name);
        coords.push({ name, point: capped(point) });
      });
  }
  return {
    coords,
    name(def, index) {
      const ref = def?.points?.[index];
      return ref ? names.get(key(ref)) || null : null;
    },
    extra(id) {
      return names.get(id) || null;
    },
    at(def) {
      if (!def?.atPoint) return null;
      const ref = def.points[0];
      return ref ? names.get(key(ref)) : null;
    },
  };
}
function usesAmssymbForItems(items) {
  return items.some(
    (it) =>
      typeof it.text === 'string' && /\\(?:mathbb|Rrightarrow|varnothing|leqslant)/.test(it.text)
  );
}
function usesAmsmathForItems(items) {
  return items.some(
    (it) =>
      typeof it.text === 'string' &&
      /\\(?:text|operatorname|dfrac|tfrac|binom|substack)|\\begin\{(?:matrix|array|aligned|cases)\}/.test(
        it.text
      )
  );
}
function tikzStyleLine(macro, parts) {
  const options = parts.filter(Boolean).join(',\n    '),
    line = `\\tikzset{${macro}/.style={${options}}}`;
  return line.replace('{/', '{\n  /').replace('}}', '\n}}');
}
function tikzPreamble(preset = 'paper', needsAmssymb = false, latex = {}, usage = null) {
  const p = presetOf(preset),
    needed = usage?.macros || new Set(TIKZ_MACRO_ORDER),
    styles = usage?.styles || new Set(TIKZ_STYLE_KEYS),
    styleMacros = new Set(usage?.styleMacros || []);
  for (const name of needed)
    for (const style of TIKZ_MACROS[name]?.styleMacros || []) styleMacros.add(style);
  const st = (k) => styleFor(p, k) || {},
    colOf = (k) => tikzConcreteColour(styleFor(p, k).color || '#000000', p) || 'black',
    styleLine = (macro, key) =>
      tikzStyleLine(macro, [
        'draw=' + colOf(key),
        'line width=' + tikzNumber(st(key).width || 0.6) + 'pt',
      ]);
  const presetLines = ['% Preset ' + p.label + '; redefine these keys to restyle a paper.'];
  for (const macro of styleMacros) {
    const kind = macro.endsWith('PointStyle')
      ? 'point'
      : macro.endsWith('LabelStyle')
        ? 'label'
        : 'draw';
    const base =
      macro === 'hypHypercycleStyle' || macro === 'hypHorocycleStyle' ? 'accent' : 'main';
    presetLines.push(
      kind === 'point'
        ? tikzStyleLine(macro, ['fill=' + colOf(base), 'draw=' + colOf(base)])
        : kind === 'label'
          ? tikzStyleLine(macro, ['text=' + colOf(base)])
          : styleLine(macro, base)
    );
  }
  const usedDefinitions = [];
  for (const name of TIKZ_MACRO_ORDER)
    if (needed.has(name)) usedDefinitions.push(TIKZ_MACROS[name].text);
  return (
    String.raw`\documentclass[tikz,border=4pt]{standalone}` +
    '\n' +
    (usesAmsmathForUsage(usage) ? String.raw`\usepackage{amsmath}` + '\n' : '') +
    (needsAmssymb ? String.raw`\usepackage{amssymb}` + '\n' : '') +
    (usage?.libraries?.size ? '\\usetikzlibrary{' + [...usage.libraries].join(',') + '}\n' : '') +
    '% HyperFig semantic Poincare-disk macros. Redefine these to restyle a paper.\n' +
    usedDefinitions.join('\n') +
    '\n' +
    presetLines.join('\n') +
    '\n' +
    tikzStyleDefinitions(preset, styles) +
    '\n' +
    latexExtra(latex, 'preamble') +
    latexExtra(latex, 'macros')
  );
}
function usesAmsmathForUsage(usage) {
  return usage?.amsmath ?? true;
}
function tikzUsage(items, preset, text = '') {
  const macros = new Set([...text.matchAll(/\\(hyp[A-Z][A-Za-z]+)(?![A-Za-z])/g)].map((m) => m[1])),
    styles = new Set(),
    styleMacros = new Set([...text.matchAll(/(hyp[A-Z][A-Za-z]+Style)/g)].map((m) => m[1]));
  for (const key of TIKZ_STYLE_KEYS)
    if (new RegExp('(?:\\[|,)\\s*' + key + '(?:,|\\])').test(text)) styles.add(key);
  const libraries = new Set();
  if (
    macros.has('hypGeodesic') ||
    macros.has('hypSegment') ||
    macros.has('hypRay') ||
    macros.has('hypCircle') ||
    macros.has('hypHorocycle') ||
    macros.has('hypGeodesicIdeal') ||
    macros.has('hypDiameter')
  )
    libraries.add('calc');
  if (usesTikzDecorationsForItems(items, preset)) libraries.add('decorations.markings');
  if (
    usesTikzDecorationsForItems(items, preset) ||
    items.some((it) => decorationValue(it, 'arrows', preset) !== 'none')
  )
    libraries.add('arrows.meta');
  return {
    macros,
    styles,
    styleMacros,
    libraries,
    amsmath: usesAmsmathForItems(items),
  };
}
function tikzCalc(names, calculations) {
  const points = names.map((name, i) => `\\p${i + 1}=(${name})`).join(',\n    ');
  return (
    `let \\p0=(1,0),\n    ${points}\n` +
    `  in \\pgfextra{\n` +
    calculations.map((s) => `      ${s}`).join('\n') +
    '\n    }'
  );
}
function tikzArcCalculations() {
  return [
    '\\pgfmathsetmacro{\\\haa}{\\nax*\\nax+\\nay*\\nay+1}',
    '\\pgfmathsetmacro{\\\hbb}{\\nbx*\\nbx+\\nby*\\nby+1}',
    '\\pgfmathsetmacro{\\\hdet}{\\nax*\\nby-\\nay*\\nbx}',
    '\\pgfmathsetmacro{\\hcx}{(\\haa*\\nby-\\nay*\\hbb)/(2*\\hdet)}',
    '\\pgfmathsetmacro{\\hcy}{(\\nax*\\hbb-\\haa*\\nbx)/(2*\\hdet)}',
    '\\pgfmathsetmacro{\\hr}{sqrt(max(0,\\hcx*\\hcx+\\hcy*\\hcy-1))}',
    '\\pgfmathsetmacro{\\ha}{atan2(\\nay-\\hcy,\\nax-\\hcx)}',
    '\\pgfmathsetmacro{\\hd}{atan2(sin(atan2(\\nby-\\hcy,\\nbx-\\hcx)-\\ha),' +
      '\n        cos(atan2(\\nby-\\hcy,\\nbx-\\hcx)-\\ha))}',
  ];
}
function tikzInitCoordinates() {
  return [
    '\\pgfmathsetmacro{\\nax}{\\x1/\\x0}',
    '\\pgfmathsetmacro{\\nay}{\\y1/\\x0}',
    '\\pgfmathsetmacro{\\nbx}{\\x2/\\x0}',
    '\\pgfmathsetmacro{\\nby}{\\y2/\\x0}',
  ];
}
const TIKZ_MACROS = {
  hypPoint: {
    styleMacros: ['hypPointStyle'],
    text: String.raw`\newcommand{\hypPoint}[2][]{%
  \node[hypPointStyle,circle,inner sep=0pt,minimum size=3.068pt,anchor=center,#1,draw=none]
    at (#2) {};
}`,
  },
  hypGeodesic: {
    styleMacros: ['hypGeodesicStyle'],
    text: String.raw`\newcommand{\hypGeodesic}[3][]{%
  \draw[hypGeodesicStyle,#1] __CALC__ __ARC__;
}`,
  },
  hypDiameter: {
    styleMacros: ['hypGeodesicStyle'],
    text: String.raw`\newcommand{\hypDiameter}[3][]{%
  \draw[hypGeodesicStyle,#1] (#2)--(#3);
}`,
  },
  hypSegment: {
    styleMacros: ['hypGeodesicStyle'],
    text: String.raw`\newcommand{\hypSegment}[3][]{%
  \draw[hypGeodesicStyle,#1] __CALC__ __ARC__;
}`,
  },
  hypRay: {
    styleMacros: ['hypGeodesicStyle'],
    text: String.raw`\newcommand{\hypRay}[3][]{%
  \draw[hypGeodesicStyle,#1] __CALC__;
}`,
  },
  hypCircle: {
    styleMacros: ['hypCircleStyle'],
    text: String.raw`\newcommand{\hypCircle}[3][]{%
  \draw[hypCircleStyle,#1] __CIRCLE_CALC__ (\hex,\hey) circle[radius=\her];
}`,
  },
  hypPolygon: {
    styleMacros: ['hypPolygonStyle'],
    text: String.raw`\newcommand{\hypPolygon}[2][]{%
  \draw[hypPolygonStyle,#1] #2;
}`,
  },
  hypPolygonSamples: {
    styleMacros: ['hypPolygonStyle'],
    text: String.raw`\newcommand{\hypPolygonSamples}[2][]{%
  \draw[hypPolygonStyle,#1] plot coordinates {#2}--cycle;
}`,
  },
  hypArc: {
    styleMacros: ['hypArcStyle'],
    text: String.raw`\newcommand{\hypArc}[2][]{%
  \draw[hypArcStyle,#1] plot coordinates {#2};
}`,
  },
  hypHypercycle: {
    styleMacros: ['hypHypercycleStyle'],
    text: String.raw`\newcommand{\hypHypercycle}[3][]{%
  \draw[hypHypercycleStyle,#1] (#2) circle[radius=#3];
}`,
  },
  hypHorocycle: {
    styleMacros: ['hypHorocycleStyle'],
    text: String.raw`\newcommand{\hypHorocycle}[3][]{%
  \draw[hypHorocycleStyle,#1] __CIRCLE_CALC__ (\hex,\hey) circle[radius=\hr];
}`,
  },
  hypLabel: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabel}[4][]{%
  \node[hypLabelStyle,anchor=west,#1] at (#2,#3) {#4};
}`,
  },
  hypLabelA: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabelA}[5][]{%
  \node[hypLabelStyle,anchor=#4,#1] at (#2,#3) {#5};
}`,
  },
  hypLabelD: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabelD}[7][]{%
  \node[hypLabelStyle,anchor=#4,#1,inner sep=1pt,shift={(#6:{(#7)})}] at (#2,#3) {#5};
}`,
  },
  hypLabelAt: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabelAt}[3][]{%
  \node[hypLabelStyle,anchor=west,#1] at (#2) {#3};
}`,
  },
  hypLabelAAt: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabelAAt}[4][]{%
  \node[hypLabelStyle,anchor=#3,#1] at (#2) {#4};
}`,
  },
  hypLabelDAt: {
    styleMacros: ['hypLabelStyle'],
    text: String.raw`\newcommand{\hypLabelDAt}[6][]{%
  \node[hypLabelStyle,anchor=#3,#1,inner sep=1pt,shift={(#5:{(#6)})}] at (#2) {#4};
}`,
  },
};
const TIKZ_MACRO_ORDER = Object.keys(TIKZ_MACROS);
TIKZ_MACROS.hypCircle.text = TIKZ_MACROS.hypCircle.text.replace(
  '__CIRCLE_CALC__',
  tikzCalc(
    ['#2'],
    [
      '\\pgfmathsetmacro{\\nax}{\\x1/\\x0}',
      '\\pgfmathsetmacro{\\nay}{\\y1/\\x0}',
      '\\pgfmathsetmacro{\\hrho}{tanh((#3)/2)}',
      '\\pgfmathsetmacro{\\hd}{1-(\\nax*\\nax+\\nay*\\nay)*\\hrho^2}',
      '\\pgfmathsetmacro{\\hex}{\\nax*(1-\\hrho^2)/\\hd}',
      '\\pgfmathsetmacro{\\hey}{\\nay*(1-\\hrho^2)/\\hd}',
      '\\pgfmathsetmacro{\\her}{\\hrho*(1-\\nax*\\nax-\\nay*\\nay)/\\hd}',
    ]
  )
);
TIKZ_MACROS.hypHorocycle.text = TIKZ_MACROS.hypHorocycle.text.replace(
  '__CIRCLE_CALC__',
  tikzCalc(
    ['#2', '#3'],
    [
      ...tikzInitCoordinates(),
      '\\pgfmathsetmacro{\\hden}{2*(1-\\nax*\\nbx-\\nay*\\nby)}',
      '\\pgfmathsetmacro{\\hr}{((\\nbx-\\nax)^2+(\\nby-\\nay)^2)/\\hden}',
      '\\pgfmathsetmacro{\\hex}{(1-\\hr)*\\nax}',
      '\\pgfmathsetmacro{\\hey}{(1-\\hr)*\\nay}',
    ]
  )
);
// c/|c|² ± perp(c)r/|c|² are the ideal endpoints used by H.geodesicFromPoints.
function tikzCentreCalculations() {
  return tikzArcCalculations().slice(0, 5);
}
function tikzIdealEndpointCalculations() {
  return [
    '\\pgfmathsetmacro{\\hr}{sqrt(max(0,\\hcx*\\hcx+\\hcy*\\hcy-1))}',
    '\\pgfmathsetmacro{\\hh}{\\hcx*\\hcx+\\hcy*\\hcy}',
    '\\pgfmathsetmacro{\\hux}{\\hcx/\\hh}',
    '\\pgfmathsetmacro{\\huy}{\\hcy/\\hh}',
    '\\pgfmathsetmacro{\\hvx}{-\\hcy*\\hr/\\hh}',
    '\\pgfmathsetmacro{\\hvy}{\\hcx*\\hr/\\hh}',
  ];
}
function tikzIdealPointAssignments(nameX, nameY, sign) {
  const s = sign < 0 ? '-' : '+';
  return [
    `\\pgfmathsetmacro{\\${nameX}}{\\hux${s}\\hvx}`,
    `\\pgfmathsetmacro{\\${nameY}}{\\huy${s}\\hvy}`,
  ];
}
for (const name of ['hypGeodesic', 'hypSegment']) {
  const calculations = [
    ...tikzInitCoordinates(),
    ...(name === 'hypGeodesic'
      ? [
          ...tikzCentreCalculations(),
          ...tikzIdealEndpointCalculations(),
          ...tikzIdealPointAssignments('nax', 'nay', 1),
          ...tikzIdealPointAssignments('nbx', 'nby', -1),
        ]
      : []),
    ...tikzArcCalculations(),
  ];
  const calc = tikzCalc(['#2', '#3'], calculations);
  TIKZ_MACROS[name].text = TIKZ_MACROS[name].text
    .replace('__CALC__', calc)
    .replace('__ARC__', '(\\nax,\\nay) arc[radius=\\hr,start angle=\\ha,delta angle=\\hd]');
}
TIKZ_MACROS.hypRay.text = TIKZ_MACROS.hypRay.text.replace(
  '__CALC__',
  tikzCalc(
    ['#2', '#3'],
    [
      ...tikzInitCoordinates(),
      ...tikzCentreCalculations(),
      ...tikzIdealEndpointCalculations(),
      ...tikzIdealPointAssignments('hax', 'hay', 1),
      ...tikzIdealPointAssignments('hbx', 'hby', -1),
      '\\pgfmathsetmacro{\\hda}{(\\hax-\\nbx)^2+(\\hay-\\nby)^2}',
      '\\pgfmathsetmacro{\\hdb}{(\\hbx-\\nbx)^2+(\\hby-\\nby)^2}',
      '\\pgfmathsetmacro{\\hsgn}{(\\hda<\\hdb ? 1 : -1)}',
      '\\pgfmathsetmacro{\\nendx}{\\hux+\\hsgn*\\hvx}',
      '\\pgfmathsetmacro{\\nendy}{\\huy+\\hsgn*\\hvy}',
      '\\pgfmathsetmacro{\\nbx}{\\nendx}',
      '\\pgfmathsetmacro{\\nby}{\\nendy}',
      ...tikzArcCalculations(),
    ]
  ) + '\n  (#2) arc[radius=\\hr,start angle=\\ha,delta angle=\\hd]'
);
// \hypRay{B}{C} draws from B through C to that direction's boundary point.

function tikzIdealArcCalculations() {
  return [
    '\\pgfmathsetmacro{\\hmx}{(\\nax+\\nbx)/2}',
    '\\pgfmathsetmacro{\\hmy}{(\\nay+\\nby)/2}',
    '\\pgfmathsetmacro{\\hmtwo}{\\hmx*\\hmx+\\hmy*\\hmy}',
    '\\pgfmathsetmacro{\\hcx}{\\hmx/\\hmtwo}',
    '\\pgfmathsetmacro{\\hcy}{\\hmy/\\hmtwo}',
    ...tikzArcCalculations().slice(5),
  ];
}
// Use the exact ideal carrier when it is available, rather than a nearby fitted circle.
TIKZ_MACROS.hypGeodesicIdeal = {
  styleMacros: ['hypGeodesicStyle'],
  text: String.raw`\newcommand{\hypGeodesicIdeal}[3][]{%
  \draw[hypGeodesicStyle,#1] __CALC__ (\nax,\nay) arc[radius=\hr,start angle=\ha,delta angle=\hd];
}`,
};
TIKZ_MACROS.hypGeodesicIdeal.text = TIKZ_MACROS.hypGeodesicIdeal.text.replace(
  '__CALC__',
  tikzCalc(['#2', '#3'], [...tikzInitCoordinates(), ...tikzIdealArcCalculations()])
);
TIKZ_MACRO_ORDER.push('hypGeodesicIdeal');
function tikzIndexLetters(value) {
  let n = value,
    name = '';
  do {
    name = String.fromCharCode(97 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}
function tikzPaperScaledCoordinate(vertex, point) {
  const a = tikzNumber(vertex);
  return `${a}+(${tikzNumber(point)}-${a})*3/\\hypWidthScale`;
}
function tikzCoordinates(points) {
  const heightCap = state.view.model === 'halfplane' ? halfplaneFiniteHeightCap() : Infinity;
  return points
    .map((p) => (p && p.y > heightCap ? { x: p.x, y: heightCap } : p))
    .filter(
      (p) =>
        p &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Math.abs(p.x) < 100 &&
        Math.abs(p.y) < 100
    )
    .map((p) => `(${tikzNumber(p.x)},${tikzNumber(p.y)})`)
    .join(' ');
}
function tikzTilingSide(s, move = true) {
  const point = (p) => `(${tikzNumber(p.x)},${tikzNumber(p.y)})`;
  if (s.kind === 'tileSamples')
    return (
      (move ? point(s.points[0]) : '') +
      s.points
        .slice(1)
        .map((p) => ` -- ${point(p)}`)
        .join('')
    );
  if (s.kind === 'tileLine') return (move ? `${point(s.a)} ` : '') + `-- ${point(s.b)}`;
  return (
    (move ? `${point(s.a)} ` : '') +
    `arc[radius=${tikzNumber(s.radius)},start angle=${tikzNumber((s.start * 180) / Math.PI)},delta angle=${tikzNumber((s.delta * 180) / Math.PI)}]`
  );
}
function tikzTilingPath(sides, close = false) {
  return (
    sides.map((side, i) => tikzTilingSide(side, i === 0)).join(' ') + (close ? ' -- cycle' : '')
  );
}
function tikzComment(it) {
  const raw = String(it.comment || '').trim(),
    id = /(o\d+(?:-[A-Za-z0-9-]+)?)/.exec(it.id || raw)?.[1] || it.id || '';
  if (!raw || /^(\s*\/)/.test(raw)) return `${it.kind || 'object'} (${id})`;
  if (raw.startsWith(it.id + ' regular tile '))
    return `tile ${raw.slice(raw.lastIndexOf(' ') + 1)} (of tessellation, ${id})`;
  if (/\s\/\s/.test(raw)) {
    const parts = raw
      .split(/\s\/\s/)
      .filter(Boolean)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 1) return parts[0];
    if (parts.length >= 2) return `${parts.slice(2).join(' ') || parts[0]} (${parts[1]})`;
  }
  const owner = /\bo\d+\b/.exec(it.id || raw)?.[0];
  if (owner && (raw.startsWith(owner + ' ') || raw.includes('(' + owner + ')'))) return raw;
  return `${raw}${id && !raw.includes(id) ? ' (' + id + ')' : ''}`;
}
function tikzPush(lines, indent, text) {
  lines.push(' '.repeat(indent) + text);
}
function tikzOptionParts(style) {
  const parts = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < style.length; i++) {
    const c = style[i];
    if (c === '{') depth++;
    else if (c === '}') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) {
      parts.push(style.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(style.slice(start));
  return parts;
}
function tikzCall(lines, indent, macro, style, args) {
  const lead = '\\' + macro + (style ? '[' + style + ']' : ''),
    content = args.map((a) => '{' + a + '}').join('');
  if ((lead + content).length + indent <= 100) return tikzPush(lines, indent, lead + content);
  const chunks = style ? tikzOptionParts(style) : [];
  tikzPush(
    lines,
    indent,
    '\\' + macro + (chunks.length ? '[' + chunks[0] + (chunks.length > 1 ? ',' : ']') : '')
  );
  if (chunks.length > 1)
    chunks
      .slice(1)
      .forEach((part, i) =>
        tikzPush(lines, indent + 2, part + (i + 2 === chunks.length ? ']' : ','))
      );
  if (chunks.length === 0 && args.length > 1) tikzPush(lines, indent + 2, '{' + args[0] + '}');
  for (const arg of args.slice(chunks.length === 0 && args.length > 1 ? 1 : 0))
    tikzPush(lines, indent + 2, '{' + arg + '}');
}
function tikzAppendPath(lines, indent, command, path) {
  if (/^\s*(?:\([^)]*\)\s*)+(?:-- cycle\s*)?$/.test(path)) {
    const points = path.match(/\([^)]*\)/g) || [],
      close = /-- cycle\s*$/.test(path),
      chunks = [];
    let row = '';
    for (const q of points) {
      if (!row) row = q;
      else if (row.length + q.length + 1 <= Math.max(24, 84 - indent)) row += ' ' + q;
      else {
        chunks.push(row);
        row = q;
      }
    }
    if (row || !chunks.length) chunks.push(row || '-- cycle');
    chunks.forEach((chunk, i) =>
      tikzPush(
        lines,
        indent + (i ? 2 : 0),
        (i ? '' : command) + chunk + (i + 1 === chunks.length ? (close ? ' -- cycle;' : ';') : '')
      )
    );
    return;
  }
  const plot = /^(.*?)plot coordinates \{([^}]*)\}(.*)$/s.exec(path);
  if (plot) {
    tikzPush(lines, indent, command + plot[1] + 'plot coordinates {');
    let points = '';
    for (const q of plot[2].trim().split(/\s+/)) {
      if (points && points.length + q.length + 1 > Math.max(24, 84 - indent)) {
        tikzPush(lines, indent + 2, points);
        points = '';
      }
      points += (points ? ' ' : '') + q;
    }
    if (points) tikzPush(lines, indent + 2, points);
    tikzPush(lines, indent + 2, '}' + plot[3] + ';');
    return;
  }
  const parts = path.split(/\s+(?=arc\[|--(?:\s|$))/);
  tikzPush(lines, indent, command + parts[0]);
  for (const part of parts.slice(1, -1)) tikzPush(lines, indent + 2, part);
  if (parts.length > 1) tikzPush(lines, indent + 2, parts.at(-1) + ';');
  else lines[lines.length - 1] += ';';
}
function tikzPolygonOutline(it) {
  if (it.sides?.length) {
    const safe = it.sides.every(
      (side) =>
        side.kind === 'tileLine' ||
        !side.points ||
        (Number.isFinite(side.radius) && Math.abs(side.radius) <= 15)
    );
    if (safe) return tikzTilingPath(it.sides, true);
  }
  return `plot coordinates {${tikzCoordinates(it.points || [])}}--cycle`;
}
function tikzPolygonCommand(lines, indent, it, style) {
  const wrapped = [];
  tikzAppendPath(wrapped, 0, '', tikzPolygonOutline(it));
  if (!wrapped.length) return;
  const last = wrapped.at(-1).trimEnd();
  if (wrapped.length === 1)
    return tikzPush(lines, indent, `\\hypPolygon[${style}]{${last.slice(0, -1)}};`);
  tikzPush(lines, indent, `\\hypPolygon[${style}]{${wrapped.shift()}`);
  while (wrapped.length > 1) tikzPush(lines, indent + 2, wrapped.shift());
  tikzPush(lines, indent + 2, last.slice(0, -1) + '};');
}
function tikzPreferResolvedGeometry(it, def) {
  const H = HyperGeometry;
  if (!def || !['geodesic', 'segment', 'ray', 'polygon'].includes(def.kind)) return false;
  if (hasTikzCurveDecorations(it, 'paper') || it.clipPoints?.length > 2) return true;
  if (def.kind !== 'polygon' && tikzDiameterLike(def.points.map((ref) => ref.point))) return false;
  const geo = it.geo || it.geodesic;
  if (def.kind === 'geodesic' && geo && (geo.diameter || Math.abs(geo.r) > 50)) return false;
  if (geo && !geo.diameter && (!Number.isFinite(geo.r) || Math.abs(geo.r) > 15)) return true;
  if (def.kind === 'polygon') {
    for (const side of it.sides || []) {
      if (!side.a || !side.b) continue;
      const carrier = H.geodesicFromPoints(side.a, side.b);
      if (carrier.diameter || !Number.isFinite(carrier.r) || Math.abs(carrier.r) > 15) return true;
    }
  }
  // Explicit ideal endpoints have their own safe carrier calculation below.
  return (
    (def.kind !== 'geodesic' || def.extend === true) &&
    def.points.some((ref) => {
      const p = ref.point;
      return p && Math.hypot(p.x, p.y) >= 0.97;
    })
  );
}
function tikzEmitResolvedCurve(lines, indent, it, style, preset) {
  const H = HyperGeometry;
  if (it.kind === 'polygon') {
    const polygonDrawStyle = it.gtriCrossed
        ? style.replace(/,?(?:fill|fill opacity)=[^,\]]+/g, '')
        : style,
      points = it.points || [];
    if (it.gtriCrossed && it.filled) {
      const colour =
        tikzColour(effectiveColorOf(it, preset), presetOf(preset)) ||
        tikzObjectColour(effectiveColorOf(it, preset), presetOf(preset));
      tikzAppendPath(
        lines,
        indent,
        `\\fill[${colour},fill opacity=${tikzNumber(it.fillOpacity ?? 0.09)}] `,
        tikzPolygonOutline(it)
      );
    }
    if (it.mark)
      tikzAppendPath(
        lines,
        indent,
        `\\draw[hypPolygonStyle,${style}] `,
        `${tikzCoordinates([...points, points[0]]).replace(/ /g, ' -- ')} -- cycle`
      );
    else if (it.sides && hasTikzCurveDecorations(it, 'paper'))
      for (const side of it.sides)
        tikzAppendPath(
          lines,
          indent,
          `\\draw[hypPolygonStyle,${polygonDrawStyle}] `,
          `plot coordinates {${tikzCoordinates(side.points)}}`
        );
    else tikzPolygonCommand(lines, indent, it, polygonDrawStyle);
    return true;
  }
  let branches = [],
    r = null;
  if (it.id && typeof resolve === 'function' && typeof worldResult === 'function')
    r = worldResult(resolve(it.id));
  if (r && typeof samplesFor === 'function') branches = samplesFor(r);
  else if (it.kind === 'geodesic') branches = [it.geo.endpoints];
  else {
    const [a, b] = it.definition.points.map((ref) => ref.point),
      geo = it.geo || it.geodesic,
      z =
        it.kind === 'ray'
          ? it.b ||
            geo.endpoints.reduce((best, p) =>
              H.abs2(H.sub(p, b)) < H.abs2(H.sub(best, b)) ? p : best
            )
          : b;
    branches = [H.geodesicSegmentSamples(geo, a, z, 100)];
  }
  const heightCap = state.view.model === 'halfplane' ? halfplaneFiniteHeightCap() : Infinity;
  for (const branch of branches) {
    const points = branch
        .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
        .map((p) => (p.y > heightCap ? { x: p.x, y: heightCap } : p)),
      side = H.circularArcFromPoints(points),
      path =
        side && Number.isFinite(side.radius) && Math.abs(side.radius) < 50
          ? tikzTilingSide({ ...it, ...side })
          : `plot coordinates {${tikzCoordinates(points)}}`;
    tikzAppendPath(lines, indent, `\\draw[hypGeodesicStyle,${style}] `, path);
  }
  return true;
}
function tikzDiameterLike(points) {
  if (!points || points.length < 2) return false;
  const [a, b] = points,
    cross = Math.abs(a.x * b.y - a.y * b.x),
    len = Math.hypot(b.x - a.x, b.y - a.y);
  return cross < 1e-8 * len || Math.hypot(a.x + b.x, a.y + b.y) > 1e4;
}
