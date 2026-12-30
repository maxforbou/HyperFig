// Naming rule used by the editor; kept here beside the export helpers so tests can load it without a DOM.
function pointLabelNameSequence(count, existing) {
  // Pure naming rule: A..Z, then A_1..Z_1, A_2.. ; names already in use (any object) are skipped.
  const key = (label) => {
    const t = String(label || '')
      .trim()
      .replace(/[\\$(){}]/g, '');
    let m = /^([A-Za-z]+)(?:_(\d+))?$/.exec(t);
    if (!m) return null;
    const base = m[1].toUpperCase(),
      index = m[2] ? parseInt(m[2], 10) : 0;
    return base + ':' + index;
  };
  const used = new Set(existing.map(key).filter(Boolean));
  const nameAt = (i) => {
    const letter = String.fromCharCode(65 + (i % 26)),
      k = Math.floor(i / 26);
    return { name: k ? letter + '_' + k : letter, key: letter + ':' + k };
  };
  const out = [];
  for (let i = 0; out.length < count; i++) {
    const entry = nameAt(i);
    if (used.has(entry.key)) continue;
    used.add(entry.key);
    out.push(entry.name);
  }
  return out;
}
function tikzLabelPlacement(offset, model = 'disk') {
  const angle = Number(offset && offset.angle),
    dist = Number(offset && offset.dist);
  if (Number.isFinite(angle) && Number.isFinite(dist)) {
    // Offset is a screen angle (y down, 0 = right). Offset +45deg points down-right, so the text sits up-left.
    const screen = (angle * 180) / Math.PI,
      sector = ((screen % 360) + 360) % 360;
    let anchor = 'west';
    if (sector >= 22.5 && sector < 67.5) anchor = 'north west';
    else if (sector >= 67.5 && sector < 112.5) anchor = 'north';
    else if (sector >= 112.5 && sector < 157.5) anchor = 'north east';
    else if (sector >= 157.5 && sector < 202.5) anchor = 'east';
    else if (sector >= 202.5 && sector < 247.5) anchor = 'south east';
    else if (sector >= 247.5 && sector < 292.5) anchor = 'south';
    else if (sector >= 292.5 && sector < 337.5) anchor = 'south west';
    // The app offset is in screen pixels; TikZ needs a length. 1 px at 100% zoom is 0.75 pt, and the
    // anchor already places the text at the point, so only the part beyond the anchor radius is shifted.
    const gap = Math.max(0, dist - 6) * 0.75;
    return {
      anchor,
      direction: tikzNumber(-screen),
      shift: `${tikzNumber(gap)}pt`,
      shiftPt: Number(tikzNumber(gap)),
    };
  }
  return { anchor: 'west' };
}
function exportQuantity(e) {
  const tex = (
    typeof HyperGeometry !== 'undefined' ? HyperGeometry : globalThis.HyperGeometry
  ).latex(e);
  return e.k === 'op' && e.op === '/' ? tex : '$' + tex + '$';
}
function hasLogFunction(e) {
  return (
    !!e &&
    typeof e === 'object' &&
    ((e.k === 'fn' && (e.name === 'ln' || e.name === 'log' || e.args.some(hasLogFunction))) ||
      (e.k === 'op' && (hasLogFunction(e.l) || hasLogFunction(e.r))))
  );
}
function pgfExpression(e, parameters = {}) {
  if (!Number.isFinite(globalThis.HyperGeometry.evalExpr(e, parameters)))
    throw Error('Cannot export a non-finite numeric expression.');
  // PGF Math has no inverse hyperbolic functions; log output stays numeric for compatibility.
  // Rewrite inverse hyperbolic functions through log2, so parameters are substituted consistently in animated frames.
  if (hasLogFunction(e)) return String(globalThis.HyperGeometry.evalExpr(e, parameters));
  if (e.k === 'num') return String(Number(e.v));
  if (e.k === 'param') {
    if (!Object.prototype.hasOwnProperty.call(parameters, e.name))
      throw Error('Unknown parameter ' + e.name);
    return String(Number(parameters[e.name]));
  }
  if (e.k === 'rat') return e.d === '1' ? e.n : '(' + e.n + '/' + e.d + ')';
  if (e.k === 'const') return e.name === 'pi' ? 'pi' : 'exp(1)';
  if (e.k === 'fn') {
    const a = e.args.map((x) => pgfExpression(x, parameters));
    if (e.name === 'log')
      return a.length === 2
        ? '(log2(' + a[0] + ')/log2(' + a[1] + '))'
        : '(log2(' + a[0] + ')*0.6931471805599453)';
    if (e.name === 'acosh')
      return '(log2((' + a[0] + ')+sqrt((' + a[0] + ')^2-1))*0.6931471805599453)';
    if (e.name === 'asinh')
      return '(log2((' + a[0] + ')+sqrt((' + a[0] + ')^2+1))*0.6931471805599453)';
    if (e.name === 'atanh')
      return '(0.34657359027997264*(log2(1+(' + a[0] + '))-log2(1-(' + a[0] + '))))';
    return e.name + '(' + a[0] + ')';
  }
  return '(' + pgfExpression(e.l, parameters) + e.op + pgfExpression(e.r, parameters) + ')';
}
// ==== STYLE PRESETS AND PER-OBJECT OVERRIDES (pure, Node-testable) ====
// A preset is a stylesheet: four semantic styles plus the colour palette the context menu offers.
// An object carries a `style` name (which preset entry it takes) and an `override` of individual
// properties; anything the override leaves out comes from the style.
const STYLE_PRESETS = {
  plain: {
    label: 'Plain',
    bg: '#ffffff',
    palette: ['black', 'red', 'blue', 'green!60!black', 'orange', 'violet', 'gray', 'white'],
    styles: {
      main: {
        color: 'black',
        width: 0.6,
        dash: '',
        fill: 'none',
        fillOpacity: 0.12,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
      construction: {
        color: 'black',
        width: 0.4,
        dash: '',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 11,
        labelVisible: true,
      },
      accent: {
        color: 'black',
        width: 0.8,
        dash: '',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
      measure: {
        color: 'black',
        width: 0.4,
        dash: '',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 11,
        labelVisible: true,
      },
      measurement: {
        color: 'black',
        width: 0.6,
        dash: '',
        fill: 'none',
        fillOpacity: 0.08,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 12,
        labelVisible: true,
        arcRadius: 6,
      },
    },
  },
  paper: {
    label: 'Paper',
    bg: '#ffffff',
    palette: ['black', 'red', 'blue', 'green!60!black', 'orange', 'violet', 'gray', 'white'],
    styles: {
      main: {
        color: 'black',
        width: 0.6,
        dash: '',
        fill: 'none',
        fillOpacity: 0.12,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
      construction: {
        color: 'gray',
        width: 0.4,
        dash: '3 2',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 11,
        labelVisible: true,
      },
      accent: {
        color: 'blue',
        width: 0.8,
        dash: '',
        fill: 'blue',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
      measure: {
        color: 'red!70!black',
        width: 0.4,
        dash: '2 2',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 11,
        labelVisible: true,
      },
      measurement: {
        color: 'red!70!black',
        width: 0.6,
        dash: '',
        fill: 'none',
        fillOpacity: 0.08,
        pointSize: 2,
        pointShape: 'disk',
        labelSize: 12,
        labelVisible: true,
        arcRadius: 6,
      },
    },
  },
  lecture: {
    label: 'Lecture',
    bg: '#ffffff',
    palette: ['#111111', '#c0102a', '#0b5bb5', '#0b7a3b', '#7a2ca0', '#e08a1e', '#555555'],
    styles: {
      main: {
        color: '#111111',
        width: 1.6,
        dash: '',
        fill: 'none',
        fillOpacity: 0.18,
        pointSize: 3.5,
        pointShape: 'disk',
        labelSize: 18,
        labelVisible: true,
      },
      construction: {
        color: '#777777',
        width: 0.9,
        dash: '5 3',
        fill: 'none',
        fillOpacity: 0.12,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 14,
        labelVisible: true,
      },
      accent: {
        color: '#c0102a',
        width: 2.2,
        dash: '',
        fill: 'red',
        fillOpacity: 0.16,
        pointSize: 3.5,
        pointShape: 'disk',
        labelSize: 18,
        labelVisible: true,
      },
      measure: {
        color: '#0b5bb5',
        width: 1.2,
        dash: '3 2',
        fill: 'none',
        fillOpacity: 0.12,
        pointSize: 3,
        pointShape: 'disk',
        labelSize: 16,
        labelVisible: true,
      },
      measurement: {
        color: '#c0102a',
        width: 1.3,
        dash: '',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 16,
        labelVisible: true,
        arcRadius: 6,
      },
    },
  },
  colour: {
    label: 'Colour',
    bg: '#fffdf6',
    palette: ['#1d3f6e', '#d1495b', '#2a9d8f', '#e9a212', '#7b4b94', '#3c8f3c', '#5b5b5b'],
    styles: {
      main: {
        color: '#1d3f6e',
        width: 0.8,
        dash: '',
        fill: 'blue',
        fillOpacity: 0.14,
        pointSize: 3,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
      },
      construction: {
        color: '#2a9d8f',
        width: 0.6,
        dash: '4 2',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'circle',
        labelSize: 11,
        labelVisible: true,
      },
      accent: {
        color: '#d1495b',
        width: 1.1,
        dash: '',
        fill: 'red',
        fillOpacity: 0.14,
        pointSize: 3,
        pointShape: 'square',
        labelSize: 13,
        labelVisible: true,
      },
      measure: {
        color: '#7b4b94',
        width: 0.6,
        dash: '2 3',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'cross',
        labelSize: 11,
        labelVisible: true,
      },
      measurement: {
        color: '#d1495b',
        width: 0.9,
        dash: '',
        fill: 'none',
        fillOpacity: 0.1,
        pointSize: 2.5,
        pointShape: 'disk',
        labelSize: 13,
        labelVisible: true,
        arcRadius: 6,
      },
    },
  },
};
const PRESET_NAMES = Object.keys(STYLE_PRESETS);
const DEFAULT_NEW_SCENE_PRESET = 'plain';
const STYLE_KEYS = ['main', 'construction', 'accent', 'measure', 'measurement'];
const ARROW_MODES = ['none', 'end', 'start', 'both', 'middle', 'middle2'],
  TICK_COUNTS = [0, 1, 2, 3],
  ANGLE_MARK_MODES = ['arc1', 'arc2', 'arc3', 'tick1', 'tick2'];
// Dash names used by the context menu and the picker; the stored form is an SVG dash array (pt).
const DASH_PATTERNS = { solid: '', dashed: '5 3', dotted: '1.2 2', dashdotted: '5 2 1.2 2' };
const POINT_SHAPES = ['disk', 'circle', 'square', 'cross'];
function presetOf(name) {
  if (name && typeof name === 'object')
    return { ...(STYLE_PRESETS[name.preset] || STYLE_PRESETS.paper), ...name };
  return STYLE_PRESETS[name] || STYLE_PRESETS.paper;
}
function styleFor(stylesheet, style) {
  if (!stylesheet) return null;
  const s = stylesheet.styles || {},
    key = style === 'measurementLabel' ? 'measurement' : style;
  return { ...(s.main || {}), ...(s[key] || {}) };
}
const TIKZ_FILL_COLOURS = {
  blue: 'blue!12',
  red: 'red!14',
  green: 'green!14',
  orange: 'orange!18',
  purple: 'violet!14',
  teal: 'teal!14',
  gray: 'gray!14',
  black: 'black!8',
};
const TIKZ_XCOLOR = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  gray: [128, 128, 128],
  darkgray: [64, 64, 64],
  lightgray: [191, 191, 191],
  red: [255, 0, 0],
  green: [0, 255, 0],
  blue: [0, 0, 255],
  cyan: [0, 255, 255],
  magenta: [255, 0, 255],
  yellow: [255, 255, 0],
  orange: [255, 128, 0],
  violet: [128, 0, 128],
  purple: [191, 64, 191],
  brown: [191, 128, 64],
  olive: [128, 128, 0],
  teal: [0, 128, 128],
  lime: [191, 255, 0],
  pink: [255, 128, 191],
  bluegray: [51, 51, 153],
};
function colourHex(rgb) {
  return (
    '#' +
    rgb
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
// The portable colour value is the user's exact xcolor expression. Only screen/SVG paint turns it into hex.
// Accepted forms are base names, name!percent (the usual white mix), and name!percent!otherName.
function parseColourInput(value) {
  const text = String(value ?? '').trim(),
    hex = /^#?([0-9a-f]{6})$/i.exec(text);
  if (hex) return { value: '#' + hex[1].toLowerCase(), hex: '#' + hex[1].toLowerCase() };
  const m = /^([a-z]+)(?:!(\d+(?:\.\d+)?)(?:!([a-z]+))?)?$/.exec(text);
  if (!m)
    throw Error(
      'Invalid colour “' +
        text +
        '”. Use a six-digit hex code or an xcolor name/simple mix, such as blue or red!70!black.'
    );
  const first = TIKZ_XCOLOR[m[1]],
    second = TIKZ_XCOLOR[m[3] || 'white'];
  let percent = m[2] === undefined ? 100 : Number(m[2]);
  if (!first || !second || !Number.isFinite(percent) || percent < 0 || percent > 100)
    throw Error(
      'Invalid colour “' +
        text +
        '”. Use a six-digit hex code or an xcolor name/simple mix, such as blue or red!70!black.'
    );
  const expression =
      m[2] === undefined ? m[1] : m[1] + '!' + String(percent) + (m[3] ? '!' + m[3] : ''),
    rgb = first.map((v, i) => (v * percent) / 100 + second[i] * (1 - percent / 100));
  return { value: expression, hex: colourHex(rgb) };
}
function resolveColourHex(value, stylesheet) {
  const s = String(value ?? ''),
    m = /^palette:(\d+)$/.exec(s),
    raw = m ? ((stylesheet && stylesheet.palette) || [])[Number(m[1])] || '#000000' : s;
  try {
    return parseColourInput(raw).hex;
  } catch (e) {
    return raw || '#000000';
  }
}
function tikzColourName(value) {
  const text = String(value ?? '').trim();
  try {
    const c = parseColourInput(text),
      hex = /^#[0-9a-f]{6}$/i.exec(text);
    if (!hex) return c.value;
    for (const [name, rgb] of Object.entries(TIKZ_XCOLOR))
      if (colourHex(rgb) === c.hex) return name;
  } catch (e) {}
  return null;
}
function tikzRgbBlock(value) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(value || ''));
  if (!m) return null;
  const parts = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  return `{rgb,255:red,${parts[0]};green,${parts[1]};blue,${parts[2]}}`;
}
function tikzConcreteColour(c, stylesheet) {
  let s = String(c ?? '');
  const m = /^palette:(\d+)$/.exec(s);
  if (m) s = ((stylesheet && stylesheet.palette) || [])[Number(m[1])] || '';
  return tikzColourName(s) || tikzRgbBlock(s);
}
// A dashed stroke asked for as "dash 5 3" cannot be expressed as an option with a clean name; the
// style key does it, so a preset dash is only spelled as an option when it is one of the menu's four.
function dashOptionName(dash) {
  for (const [name, d] of Object.entries(DASH_PATTERNS))
    if (d === (dash || '')) return name === 'solid' ? null : name;
  return null;
}
// TikZ options for an exported item: the semantic style key plus the overrides that were set.
// Overrides reset the preset's own property first, so an override wins even over a styled key.
// A TikZ colour for a preset colour value: an xcolor name, or the preamble's \definecolor'd 'hypLn' (the
// object's own colour, set at the start of its line). A palette slot resolves against the preset first and is
// never emitted as a key.
function tikzColour(c, stylesheet) {
  if (c === undefined || c === null || c === '') return null;
  let s = String(c);
  const m = /^palette:(\d+)$/.exec(s);
  if (m) s = ((stylesheet && stylesheet.palette) || [])[Number(m[1])] || '';
  const named = tikzColourName(s);
  if (named) return named;
  return /^#([0-9a-f]{6})$/i.test(s) ? 'hypLn' : null;
}
// Every distinct object colour gets its own defined name so a picture with several overrides stays exact.
function tikzObjectColour(c, stylesheet) {
  let s = String(c === undefined || c === null ? '' : c);
  const m = /^palette:(\d+)$/.exec(s);
  if (m) s = ((stylesheet && stylesheet.palette) || [])[Number(m[1])] || '';
  return s;
}
function tikzDefineHypLn(c) {
  const rgb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(c || ''));
  const parts = rgb
    ? [parseInt(rgb[1], 16), parseInt(rgb[2], 16), parseInt(rgb[3], 16)]
    : [0, 0, 0];
  return `\\definecolor{hypLn}{RGB}{${parts.join(',')}}`;
}
// The base style a style name draws from (its own entry, else main).
function baseStyleOf(p, styleName) {
  const key = styleName === 'measurementLabel' ? 'measurement' : styleName;
  return (p.styles && (p.styles[key] || p.styles.main)) || {};
}
// TikZ options for an exported item: the semantic style key plus the overrides that were set.
// A change against the object's own style is written as an explicit option (never as a bare colour name
// that could be mistaken for a key), so the named style keys carry the preset and the options the edit.
function tikzStyleOptions(it, preset) {
  const p = presetOf(preset),
    styleName = it.styleName || 'main',
    ov = it.override || {},
    style = styleFor(p, styleName) || {},
    fillable = it.kind !== 'point' && it.kind !== 'label';
  const base =
      styleName === 'label' ? { color: (p.styles.main || {}).color } : baseStyleOf(p, styleName),
    opts = [];
  const effective = (k) => {
    if (ov[k] !== undefined && ov[k] !== null) return ov[k];
    if (style[k] !== undefined && style[k] !== null) return style[k];
    return base[k];
  };
  const textLike = it.kind === 'label' || it.kind === 'text';
  if (
    textLike &&
    !['main', 'label', 'measurementLabel'].includes(styleName) &&
    ov.color === undefined
  ) {
    const colour = tikzColour(effective('color'), p);
    if (colour) opts.push(`text=${colour}`);
    // The object's style draws its lines; a label written in that style must not get a frame.
    if (it.kind === 'label') opts.push('draw=none', 'fill=none');
  }
  if (effective('color') !== (base.color || '') || ov.color !== undefined) {
    const colour = tikzColour(effective('color'), p);
    if (colour) opts.push(textLike ? `text=${colour}` : colour);
  }
  if (
    it.kind !== 'label' &&
    it.kind !== 'point' &&
    (effective('width') !== (base.width || 0) || ov.width !== undefined)
  )
    opts.push(`line width=${tikzNumber(effective('width') || 0)}pt`);
  if ((effective('dash') || '') !== (base.dash || '') || ov.dash !== undefined) {
    const n = dashOptionName(effective('dash'));
    if (n) opts.push(n);
  }
  if (textLike && Number.isFinite(it.fontScale) && it.fontScale !== 1)
    opts.push(`scale=${tikzNumber(it.fontScale, 2)}`);
  if (textLike && Number.isFinite(it.rotation) && it.rotation)
    opts.push(`rotate=${tikzNumber((it.rotation * 180) / Math.PI, 2)}`);
  // 'palette' is the UI's polygon-fill marker; polygonExportFill writes its resolved fill separately.
  opts.push(...tikzCurveDecorationOptions(it, preset));
  const fill = fillable ? effective('fill') : null;
  if (fill && fill !== 'none' && fill !== 'palette') {
    const name = String(fill),
      texColour = name === 'light' ? TIKZ_FILL_COLOURS.blue : TIKZ_FILL_COLOURS[name] || name;
    const op = Number(effective('fillOpacity'));
    opts.push(`fill=${texColour}`, Number.isFinite(op) ? `fill opacity=${tikzNumber(op)}` : null);
  }
  return opts.filter(Boolean);
}
function decorationValue(it, key, preset) {
  const p = presetOf(preset),
    ov = it.override || {},
    style = styleFor(p, it.styleName || 'main') || {},
    base = baseStyleOf(p, it.styleName || 'main');
  if (ov[key] !== undefined && ov[key] !== null) return ov[key];
  if (style[key] !== undefined && style[key] !== null) return style[key];
  return key === 'arrows' ? 'none' : key === 'ticks' ? 0 : 'arc1';
}
function tikzCurveDecorationOptions(it, preset) {
  if (['point', 'label', 'text'].includes(it.kind)) return [];
  const arrows = decorationValue(it, 'arrows', preset),
    ticks = Number(decorationValue(it, 'ticks', preset)) || 0,
    opts = [],
    native = {
      end: String.raw`-{Stealth[length=8pt]}`,
      start: String.raw`{Stealth[length=8pt]}-`,
      both: String.raw`{Stealth[length=8pt]}-{Stealth[length=8pt]}`,
    }[arrows];
  if (native) opts.push(native);
  const marks = [],
    add = (pos, tip) => marks.push(String.raw`mark=at position ${pos} with {\arrow${tip}}`);
  if (arrows === 'middle') add(0.5, String.raw`{Stealth[length=8pt]}`);
  else if (arrows === 'middle2') {
    add(0.47, String.raw`{Stealth[length=8pt]}`);
    add(0.53, String.raw`{Stealth[length=8pt]}`);
  }
  const positions =
    ticks === 1 ? [0.5] : ticks === 2 ? [0.47, 0.53] : ticks === 3 ? [0.44, 0.5, 0.56] : [];
  for (const pos of positions) add(pos, String.raw`{Bar[width=7pt]}`);
  if (marks.length) opts.push('postaction={decorate}', `decoration={markings,${marks.join(',')}}`);
  return opts;
}
function hasTikzCurveDecorations(it, preset) {
  return (
    decorationValue(it, 'arrows', preset) !== 'none' ||
    Number(decorationValue(it, 'ticks', preset)) > 0
  );
}
function usesTikzDecorationsForItems(items, preset) {
  return items.some(
    (it) =>
      (it.sides ||
        [
          'path',
          'tileArc',
          'tileLine',
          'geodesic',
          'segment',
          'ray',
          'polygon',
          'circle',
          'hypercycle',
          'horocycle',
        ].includes(it.kind)) &&
      usesTikzDecorations(it, preset)
  );
}
function usesTikzDecorations(it, preset) {
  const arrows = decorationValue(it, 'arrows', preset);
  return (
    arrows === 'middle' || arrows === 'middle2' || Number(decorationValue(it, 'ticks', preset)) > 0
  );
}
function effectiveColorOf(it, preset) {
  const p = presetOf(preset),
    ov = it.override || {},
    style = styleFor(p, it.styleName || 'main') || {},
    base =
      it.styleName === 'label'
        ? { color: (p.styles.main || {}).color }
        : baseStyleOf(p, it.styleName || 'main');
  return ov.color !== undefined && ov.color !== null
    ? ov.color
    : style.color !== undefined && style.color !== null
      ? style.color
      : base.color;
}
// A style name is emitted as a key only when it is a valid TikZ key name (palette slots and the like are not).
function tikzStyleKey(name) {
  if (name === undefined || name === null) return null;
  const s = String(name);
  return /^[A-Za-z][A-Za-z0-9 _-]*$/.test(s) ? s : null;
}
// Every style a key can name, plus the node form of the measurement style (text only, never a frame).
const TIKZ_STYLE_KEYS = [
  'main',
  'construction',
  'accent',
  'measure',
  'measurement',
  'measurementLabel',
  'label',
];
// Every named style an item can carry is defined for the preset, so no key is ever unknown to pgfkeys.
function tikzStyleDefinitions(preset, needed = null) {
  const p = presetOf(preset),
    out = [];
  for (const key of TIKZ_STYLE_KEYS) {
    if (needed && !needed.has(key)) continue;
    const s = key === 'label' ? { color: (p.styles.main || {}).color } : baseStyleOf(p, key),
      parts = [];
    const colour = tikzConcreteColour(s.color, p);
    // A style applied to a \\node is a node style: it colours the text and never draws a frame. Only the
    // path styles of the drawing objects carry a stroke.
    if (key === 'label' || key === 'measurementLabel') {
      if (colour) parts.push(`text=${colour}`);
    } else {
      if (colour) parts.push(`draw=${colour}`);
      if (Number(s.width) > 0) parts.push(`line width=${tikzNumber(s.width)}pt`);
      const d = dashOptionName(s.dash);
      if (d) parts.push(d);
    }
    out.push(tikzStyleLine(key, parts));
  }
  return out.join('\n');
}
function styleComment(styleName, override) {
  if (!override || !Object.keys(override).length) return null;
  return `override: ${Object.entries(override)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')} (style ${styleName || 'main'})`;
}
// SVG paint for an object drawn with a stylesheet (with another theme for export).
function svgPaintFor(stylesheet, styleName, override, theme = 'light') {
  const style = styleFor(stylesheet, styleName) || {},
    ov = override || {},
    eff = (k) => (ov[k] !== undefined && ov[k] !== null ? ov[k] : style[k]);
  let colour = resolveColourHex(eff('color') || '#000000', stylesheet);
  const fillColour =
      ov.fillColor !== undefined ? resolveColourHex(ov.fillColor, stylesheet) : colour,
    fill = eff('fill'),
    op = Number(eff('fillOpacity'));
  return {
    stroke: colour,
    'stroke-width': Number(eff('width') || 0.6),
    'stroke-dasharray': eff('dash') || 'none',
    fill: fill && fill !== 'none' ? fillColour : 'none',
    'fill-opacity': fill && fill !== 'none' && Number.isFinite(op) ? op : undefined,
    pointSize: Number(eff('pointSize') || 3),
    pointShape: eff('pointShape') || 'disk',
    labelSize: Number(eff('labelSize') || 13),
    labelVisible: eff('labelVisible') !== false,
    arrows: eff('arrows') || 'none',
    ticks: Number(eff('ticks') || 0),
    marks: eff('marks') || 'arc1',
  };
}
// ==== END STYLE PRESETS ====
