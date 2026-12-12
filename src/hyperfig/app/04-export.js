// ==== EXPORT (pure, Node-testable) ====
const HYPERFIG_VERSION = '0.9.0';
const HYPERFIG_VERSION_LABEL = 'HyperFig ' + HYPERFIG_VERSION;
function latexExtra(latex, key) {
  const value = latex && latex[key];
  return typeof value === 'string' && value.trim() ? value.trim() + '\n' : '';
}
function usesAmssymbForItems(items) {
  return items.some((it) => typeof it.text === 'string' && it.text.includes('\\Rrightarrow'));
}
function tikzPreamble(preset = 'paper', needsAmssymb = false, latex = {}) {
  const p = presetOf(preset),
    st = (k) => styleFor(p, k) || {};
  const colOf = (k) => tikzConcreteColour(styleFor(p, k).color || '#000000', p) || 'black';
  const styleLine = (macro, key) =>
    `\\tikzset{${macro}/.style={draw=${colOf(key)},line width=${Number(st(key).width || 0.6).toFixed(2)}pt}}`;
  const presetLines = [
    '% Preset ' +
      p.label +
      ' (the Styles tab switches it); redefine any key below to restyle a paper.',
    `\\tikzset{hypPointStyle/.style={fill=${colOf('main')},draw=${colOf('main')}}}`,
    styleLine('hypGeodesicStyle', 'main'),
    styleLine('hypCircleStyle', 'main'),
    styleLine('hypArcStyle', 'main'),
    styleLine('hypPolygonStyle', 'main'),
    styleLine('hypHypercycleStyle', 'accent'),
    styleLine('hypHorocycleStyle', 'accent'),
    `\\tikzset{hypLabelStyle/.style={text=${colOf('main')}}}`,
  ].join('\n');
  const amsLine = needsAmssymb ? String.raw`\usepackage{amssymb}` + '\n' : '';
  const macros = String.raw`% Point dots are paper marks: their radius is a physical length, not a model distance.
\newcommand{\hypPoint}[3][]{\node[hypPointStyle,circle,inner sep=0pt,minimum size=3.068pt,anchor=center,#1,draw=none] at (#2,#3) {};}
\newcommand{\hypGeodesic}[5][]{%
\pgfmathsetmacro{\hmx}{((#2)+(#4))/2}\pgfmathsetmacro{\hmy}{((#3)+(#5))/2}%
\pgfmathsetmacro{\hmtwo}{\hmx*\hmx+\hmy*\hmy}%
\pgfmathsetmacro{\hcx}{\hmx/\hmtwo}\pgfmathsetmacro{\hcy}{\hmy/\hmtwo}%
\pgfmathsetmacro{\hr}{sqrt(\hcx*\hcx+\hcy*\hcy-1)}%
\pgfmathsetmacro{\ha}{atan2((#3)-\hcy,(#2)-\hcx)}%
\pgfmathsetmacro{\hd}{atan2(sin(atan2((#5)-\hcy,(#4)-\hcx)-\ha),cos(atan2((#5)-\hcy,(#4)-\hcx)-\ha))}%
\draw[hypGeodesicStyle,#1] (#2,#3) arc[radius=\hr,start angle=\ha,delta angle=\hd];}
\newcommand{\hypDiameter}[5][]{\draw[hypGeodesicStyle,#1] (#2,#3)--(#4,#5);}
\newcommand{\hypCircle}[4][]{%
\pgfmathsetmacro{\hrho}{tanh((#4)/2)}\pgfmathsetmacro{\hd}{1-((#2)^2+(#3)^2)*\hrho^2}%
\pgfmathsetmacro{\hex}{(#2)*(1-\hrho^2)/\hd}\pgfmathsetmacro{\hey}{(#3)*(1-\hrho^2)/\hd}%
\pgfmathsetmacro{\her}{\hrho*(1-(#2)^2-(#3)^2)/\hd}%
\draw[hypCircleStyle,#1] (\hex,\hey) circle[radius=\her];}
% Generic Euclidean arc; used for resolved hypercycles and clipped curve pieces.
\newcommand{\hypArc}[2][]{\draw[hypArcStyle,#1] plot coordinates {#2};}
\newcommand{\hypPolygon}[2][]{\draw[hypPolygonStyle,#1] plot coordinates {#2}--cycle;}
\newcommand{\hypHypercycle}[4][]{\draw[hypHypercycleStyle,#1] (#2,#3) circle[radius=#4];}
\newcommand{\hypHorocycle}[5][]{%
\pgfmathsetmacro{\hden}{2*(1-(#2)*(#4)-(#3)*(#5))}%
\pgfmathsetmacro{\hr}{((#4-(#2))^2+(#5-(#3))^2)/\hden}%
\pgfmathsetmacro{\hex}{(1-\hr)*(#2)}\pgfmathsetmacro{\hey}{(1-\hr)*(#3)}%
\draw[hypHorocycleStyle,#1] (\hex,\hey) circle[radius=\hr];}
% Anchor/direction keys: process east, up, left etc. rotate with a direction key from the app.
\newcommand{\hypLabelA}[5][]{\node[hypLabelStyle,anchor=#4,#1] at (#2,#3) {#5};}
\newcommand{\hypLabelD}[7][]{\node[hypLabelStyle,anchor=#4,#1,inner sep=1pt,shift={(#6:{(#7)})}] at (#2,#3) {#5};}
\newcommand{\hypLabel}[4][]{\node[hypLabelStyle,anchor=west,#1] at (#2,#3) {#4};}
`;
  return (
    String.raw`\documentclass[tikz,border=4pt]{standalone}
\usepackage{amsmath}
${amsLine}\usetikzlibrary{arrows.meta}
% HyperFig semantic Poincare-disk macros. Redefine these to restyle a paper.
% HyperFig semantic Poincare-disk macros. Redefine these to restyle a paper.
` +
    tikzDefineHypLn((p.styles.main || {}).color) +
    '\n' +
    macros +
    presetLines +
    '\n' +
    tikzStyleDefinitions(preset) +
    '\n' +
    latexExtra(latex, 'preamble') +
    latexExtra(latex, 'macros')
  );
}
function tikzCoordinates(points) {
  return points
    .filter(
      (p) =>
        p &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        Math.abs(p.x) < 100 &&
        Math.abs(p.y) < 100
    )
    .map((p) => `(${p.x.toFixed(6)},${p.y.toFixed(6)})`)
    .join(' ');
}
function tikzTilingSide(s, move = true) {
  const point = (p) => `(${p.x.toFixed(6)},${p.y.toFixed(6)})`;
  if (s.kind === 'tileSamples')
    return (move ? `${point(s.points[0])} ` : ``) + s.points.slice(1).map(point).join(' ');
  if (s.kind === 'tileLine') return (move ? `${point(s.a)} ` : ``) + `-- ${point(s.b)}`;
  return (
    (move ? `${point(s.a)} ` : ``) +
    `arc[radius=${s.radius.toFixed(6)},start angle=${((s.start * 180) / Math.PI).toFixed(4)},delta angle=${((s.delta * 180) / Math.PI).toFixed(4)}]`
  );
}
function tikzDocument(items, model = 'disk', preset = 'paper', paperScale = false, latex = {}) {
  const insideKlein = model === 'klein',
    klein = (z) => {
      const d = 1 + z.x * z.x + z.y * z.y;
      return { x: (2 * z.x) / d, y: (2 * z.y) / d };
    };
  const preamble = usesTikzDecorationsForItems(items, preset)
    ? tikzPreamble(preset, usesAmssymbForItems(items), latex).replace(
        '\\usetikzlibrary{arrows.meta}',
        '\\usetikzlibrary{arrows.meta,decorations.markings}'
      )
    : tikzPreamble(preset, usesAmssymbForItems(items), latex);
  const lines = [
    preamble,
    model === 'klein'
      ? '% Klein model (projective): geodesics are straight chords of the unit disk.'
      : '% HyperFig coordinates: ' +
        (model === 'disk'
          ? 'Poincare disk, unit disk at origin, y-axis up.'
          : model === 'band'
            ? 'band model, horizontal strip |Im z|<pi/2.'
            : 'upper half-plane, Euclidean x,y with y>0.'),
    String.raw`\begin{document}` +
      '\n' +
      String.raw`\begin{tikzpicture}[scale=3,line cap=round,line join=round]`,
  ];
  let scopeOpen = false;
  const boundaryStyle =
    presetOf(preset).label === 'Plain' ? 'black,line width=.4pt,solid' : 'gray!55,line width=.4pt';
  if (model === 'disk' || model === 'klein') {
    lines.push(String.raw`\begin{scope}`);
    scopeOpen = true;
    lines.push(
      `\\draw[${boundaryStyle}] (0,0) circle[radius=1];` +
        '\n' +
        String.raw`\clip (0,0) circle[radius=1];`
    );
  } else if (model === 'halfplane') lines.push(`\\draw[${boundaryStyle}] (-2,0)--(2,0);`);
  else {
    lines.push(String.raw`\begin{scope}`);
    scopeOpen = true;
    lines.push(`\\draw[${boundaryStyle}] (-5,-1.570796)--(5,-1.570796);
\\draw[${boundaryStyle}] (-5,1.570796)--(5,1.570796);
\\clip (-5,-1.570796) rectangle (5,1.570796);`);
  }
  /* The whole clipped scene comes first, then every label. Closing at the first object that has
    a label would put its neighbours and the polygon outside the scope. */
  for (const it of items
    .filter((it) => it.kind !== 'text' && it.kind !== 'label')
    .concat(items.filter((it) => it.kind === 'text' || it.kind === 'label'))) {
    if (scopeOpen && (it.kind === 'text' || it.kind === 'label')) {
      lines.push(String.raw`\end{scope}`);
      scopeOpen = false;
    }
    const ovNote = styleComment(it.styleName || 'main', it.override);
    lines.push(
      `% ${ovNote ? String(it.comment || it.id || 'object').replace(' / ' + ovNote, '') : it.comment || it.id || 'object'}`
    );
    const rawColour =
        it.kind === 'tilePolygon' && it.filled
          ? (it.fillColor ?? effectiveColorOf(it, preset))
          : effectiveColorOf(it, preset),
      usesLn = tikzColour(rawColour, presetOf(preset)) === 'hypLn';
    if (usesLn) lines.push(tikzDefineHypLn(tikzObjectColour(rawColour, presetOf(preset))));
    const clippedMatter = it.clipPoints && it.clipPoints.length > 2;
    if (clippedMatter)
      lines.push(
        String.raw`\begin{scope}`,
        String.raw`\clip plot coordinates {${tikzCoordinates(it.clipPoints)}}--cycle;`
      );
    const ovs = tikzStyleOptions(it, preset),
      styleRef = tikzStyleKey(it.styleName || (STYLE_KEYS.includes(it.style) ? it.style : null)),
      s = [styleRef, ...ovs].filter(Boolean).join(','),
      styleList = s;
    const note = styleComment(styleRef || it.styleName || 'main', it.override);
    if (note) lines.push(`% ${note}`);
    if (it.kind === 'tilePolygon' && it.filled) {
      const path = it.sides.map((s, i) => tikzTilingSide(s, i === 0)).join(' ') + ' -- cycle',
        raw = it.fillColor ?? effectiveColorOf(it, preset),
        colour = tikzColour(raw, presetOf(preset)) || tikzObjectColour(raw, presetOf(preset));
      lines.push(
        `\\fill[${colour},fill opacity=${Math.max(0, Math.min(1, it.fillOpacity ?? 0.16)).toFixed(2)}] ${path};`
      );
    } else if (it.kind === 'tilePolygon' && it.outline) {
      const path = it.sides.map((s, i) => tikzTilingSide(s, i === 0)).join(' ') + ' -- cycle';
      lines.push(`\\draw[hypArcStyle,${s}] ${path};`);
    } else if (it.kind === 'tileArc' || it.kind === 'tileLine')
      lines.push(`\\draw[hypArcStyle,${s}] ${tikzTilingSide(it)};`);
    else if (it.kind === 'point' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y))
      lines.push(`\\hypPoint[${s}]{${it.point.x.toFixed(6)}}{${it.point.y.toFixed(6)}}`);
    else if (it.kind === 'geodesic') {
      const [a, b] = it.geo.endpoints;
      if (insideKlein) {
        const A = klein(a),
          B = klein(b);
        lines.push(
          `\\draw[hypGeodesicStyle,${s}] (${A.x.toFixed(6)},${A.y.toFixed(6)})--(${B.x.toFixed(6)},${B.y.toFixed(6)});`
        );
      } else {
        const macro =
          it.geo.diameter || !Number.isFinite(it.geo.r) || Math.abs(it.geo.r) > 50
            ? 'hypDiameter'
            : 'hypGeodesic';
        lines.push(
          `\\${macro}[${s}]{${a.x.toFixed(6)}}{${a.y.toFixed(6)}}{${b.x.toFixed(6)}}{${b.y.toFixed(6)}}`
        );
      }
    } else if (it.kind === 'circle')
      lines.push(
        `\\hypCircle[${s}]{${it.center.x.toFixed(6)}}{${it.center.y.toFixed(6)}}{${it.radiusPGF || it.radiusTex}}`
      );
    else if (it.kind === 'polygon') {
      const pts = it.points || [];
      const closed = [...pts, pts[0]];
      if (it.filled) {
        const colour =
          tikzColour(effectiveColorOf(it, preset), presetOf(preset)) ||
          tikzObjectColour(effectiveColorOf(it, preset), presetOf(preset));
        lines.push(
          `\\fill[${colour},fill opacity=${Math.max(0, Math.min(1, it.fillOpacity ?? 0.09)).toFixed(2)}] ${tikzCoordinates(closed).replace(/ /g, ' -- ')} -- cycle;`
        );
      }
      // an annotation's area outline is a straight polygon in any view; a drawn polygon keeps its curved edges
      if (it.mark)
        lines.push(
          `\\draw[hypPolygonStyle,${styleList}] ${tikzCoordinates(closed).replace(/ /g, ' -- ')} -- cycle;`
        );
      else if (it.sides && hasTikzCurveDecorations(it, preset))
        for (const side of it.sides)
          lines.push(
            `\\draw[hypPolygonStyle,${s}] plot coordinates {${tikzCoordinates(side.points)}};`
          );
      else lines.push(`\\hypPolygon[${s}]{${tikzCoordinates(pts)}}`);
    } else if (it.kind === 'angleArc') {
      const c = (it.points || []).flat();
      if (c.length > 2) {
        if (it.paperFixed && it.vertex && paperScale) {
          const tag = (n) => {
              let id = '';
              do {
                id = String.fromCharCode(97 + (n % 26)) + id;
                n = Math.floor(n / 26) - 1;
              } while (n >= 0);
              return id;
            },
            metrics = [],
            coords = [];
          c.forEach((q, i) => {
            const names = ['hypa' + tag(i) + 'x', 'hypa' + tag(i) + 'y'];
            metrics.push(
              `\\pgfmathsetmacro{\\${names[0]}}{${it.vertex.x}+(${q.x}-${it.vertex.x})*3/\\hypWidthScale}`,
              `\\pgfmathsetmacro{\\${names[1]}}{${it.vertex.y}+(${q.y}-${it.vertex.y})*3/\\hypWidthScale}`
            );
            coords.push(`(\\${names[0]},\\${names[1]})`);
          });
          lines.push(metrics.join('\n'));
          lines.push(
            `\\draw[hypArcStyle,${styleList}] plot[smooth] coordinates {${coords.join(' ')}};`
          );
        } else
          lines.push(
            `\\draw[hypArcStyle,${styleList}] plot[smooth] coordinates {${tikzCoordinates(c)}};`
          );
      }
    } else if (it.kind === 'hypercycle')
      for (const e of it.circles)
        lines.push(
          `\\hypHypercycle[${s}]{${e.c.x.toFixed(6)}}{${e.c.y.toFixed(6)}}{${e.r.toFixed(6)}}`
        );
    else if (it.kind === 'horocycle')
      lines.push(
        `\\hypHorocycle[${s}]{${it.xi.x.toFixed(6)}}{${it.xi.y.toFixed(6)}}{${it.point.x.toFixed(6)}}{${it.point.y.toFixed(6)}}`
      );
    else if (it.kind === 'path') {
      if (it.mark)
        lines.push(
          `\\draw[hypArcStyle,${styleList}] plot coordinates {${tikzCoordinates(it.points)}};`
        );
      else lines.push(`\\hypArc[${s}]{${tikzCoordinates(it.points)}}`);
    } else if (it.kind === 'label' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y)) {
      const hasOffset = it.direction !== undefined && it.shift !== undefined,
        point =
          it.paperFixedLabel && it.vertex && paperScale
            ? (lines.push(
                `\\pgfmathsetmacro{\\hypLabelX}{${it.vertex.x}+(${it.point.x}-${it.vertex.x})*3/\\hypWidthScale}`,
                `\\pgfmathsetmacro{\\hypLabelY}{${it.vertex.y}+(${it.point.y}-${it.vertex.y})*3/\\hypWidthScale}`
              ),
              { x: '\\hypLabelX', y: '\\hypLabelY' })
            : it.point;
      lines.push(
        hasOffset
          ? `\\hypLabelD[${s}]{${point.x.toFixed ? point.x.toFixed(6) : point.x}}{${point.y.toFixed ? point.y.toFixed(6) : point.y}}{${it.anchor || 'west'}}{${it.text}}{${it.direction}}{${it.shift}}`
          : it.anchor
            ? `\\hypLabelA[${s}]{${point.x.toFixed ? point.x.toFixed(6) : point.x}}{${point.y.toFixed ? point.y.toFixed(6) : point.y}}{${it.anchor}}{${it.text}}`
            : `\\hypLabel[${s}]{${point.x.toFixed ? point.x.toFixed(6) : point.x}}{${point.y.toFixed ? point.y.toFixed(6) : point.y}}{${it.text}}`
      );
    } else if (it.kind === 'text' && Number.isFinite(it.point.x) && Number.isFinite(it.point.y))
      lines.push(tikzTextNode(it, s));
    if (it.measureTex) lines.push(`% measured value: ${it.measureTex}`);
    if (clippedMatter) lines.push(String.raw`\end{scope}`);
  }
  if (scopeOpen) lines.push(String.raw`\end{scope}`);
  lines.push(String.raw`\end{tikzpicture}` + '\n' + String.raw`\end{document}` + '\n');
  return lines.join('\n');
}
// A text object as a TikZ node. `text` holds the content verbatim (LaTeX text with $...$ maths, or a display formula),
// so the document's own packages typeset it exactly as the user would; only ~ is escaped, as LaTeX reads it as a
// non-breaking space. The node's anchor follows the object's alignment, and its colour comes from the style preset.
function tikzMacroBlock(preset) {
  const doc = tikzPreamble(preset),
    colour = doc.indexOf('\\definecolor{hypLn}'),
    macros = doc.indexOf('\\newcommand{\\hypPoint}');
  return doc.slice(colour >= 0 ? colour : macros);
}
// Model-space bounds for width mode. In the browser this includes the rendered labels and text;
// Node checks without a DOM use the model boundary, which contains their sample labels.
function tikzExportContentBox(model, boundary) {
  let x0 = model === 'band' ? -2 : -1,
    y0 = model === 'band' ? -Math.PI / 2 : -1,
    x1 = model === 'band' ? 2 : 1,
    y1 = model === 'band' ? Math.PI / 2 : 1;
  if (typeof exportContentBox === 'function' && typeof fromScreen === 'function') {
    const box = exportContentBox(),
      M = (z) =>
        model === 'klein'
          ? H.klein(z)
          : model === 'band'
            ? H.band(z)
            : model === 'halfplane'
              ? H.uhp(z)
              : z;
    const map = (x, y) => M(fromScreen({ x, y })),
      a = map(box.x0, box.y0),
      b = map(box.x1, box.y1);
    x0 = Math.min(a.x, b.x);
    y0 = Math.min(a.y, b.y);
    x1 = Math.max(a.x, b.x);
    y1 = Math.max(a.y, b.y);
    for (const it of exportItems()) {
      const points = [];
      if (it.point) points.push(it.point);
      if (it.points) points.push(...it.points);
      if (it.geo) points.push(...it.geo.endpoints);
      for (const z of points) {
        const p = M(z);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    }
  } else if (!boundary || model === 'halfplane' || model === 'band')
    throw Error('The current view is needed to fit this figure.');
  if (boundary && model !== 'halfplane' && model !== 'band') {
    x0 = Math.min(x0, -1);
    y0 = Math.min(y0, -1);
    x1 = Math.max(x1, 1);
    y1 = Math.max(y1, 1);
  }
  if (boundary && model === 'halfplane') {
    x0 = Math.min(x0, -2);
    x1 = Math.max(x1, 2);
    y0 = Math.min(y0, 0);
  }
  if (boundary && model === 'band') {
    x0 = Math.min(x0, -5);
    y0 = Math.min(y0, -Math.PI / 2);
    x1 = Math.max(x1, 5);
    y1 = Math.max(y1, Math.PI / 2);
  }
  return { x0, y0, x1, y1 };
}
function tikzExportSources(items, model = 'disk', preset = 'paper', options = {}) {
  const output = options.output || 'standalone',
    macroMode = options.macros || 'inline',
    size = options.size || 'natural',
    width = String(options.width || '0.6\\textwidth').trim(),
    boundary = options.boundary !== false,
    margin = String(options.margin || '2mm').trim();
  if (
    !['standalone', 'picture'].includes(output) ||
    !['inline', 'sty'].includes(macroMode) ||
    !['natural', 'width'].includes(size)
  )
    throw Error('Invalid TikZ export options.');
  if (size === 'width' && !width)
    throw Error('Enter a TeX width, for example 0.6\\textwidth or 8cm.');
  const original = tikzDocument(items, model, preset, size === 'width', options.latex || {}),
    start = original.indexOf('\\begin{tikzpicture}'),
    endMark = '\\end{tikzpicture}',
    end = original.indexOf(endMark, start) + endMark.length;
  let picture = original.slice(start, end);
  if (!boundary) {
    if (!margin) throw Error('Enter a TeX margin, for example 2mm.');
    picture = picture.replace(
      /\\draw\[(?:gray!55|black),line width=\.4pt(?:,solid)?\] \(0,0\) circle\[radius=1\];\n|\\clip \(0,0\) circle\[radius=1\];\n/g,
      ''
    );
    const box = tikzExportContentBox(model, false),
      x0 = box.x0.toFixed(6),
      y0 = box.y0.toFixed(6),
      x1 = box.x1.toFixed(6),
      y1 = box.y1.toFixed(6);
    picture = picture.replace(
      endMark,
      `\\pgfresetboundingbox\n\\path[reset cm,use as bounding box] ([xshift=-${margin},yshift=-${margin}]${x0}*3,${y0}*3) rectangle ([xshift=${margin},yshift=${margin}]${x1}*3,${y1}*3);\n${endMark}`
    );
  }
  if (size === 'width') {
    const box = tikzExportContentBox(model, boundary),
      span = box.x1 - box.x0;
    if (!(span > 0)) throw Error('The figure needs a nonzero width for width mode.');
    const scale = `((${width})${boundary ? '' : '-2*(' + margin + ')'})/(${span.toFixed(8)}*1cm)`;
    const metrics =
      [
        '\\pgfmathsetmacro{\\hypWidthScale}{' + scale + '}',
        '\\pgfmathsetmacro{\\hypBoxXa}{(' + box.x0.toFixed(6) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxYa}{(' + box.y0.toFixed(6) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxXb}{(' + box.x1.toFixed(6) + ')*\\hypWidthScale}',
        '\\pgfmathsetmacro{\\hypBoxYb}{(' + box.y1.toFixed(6) + ')*\\hypWidthScale}',
      ].join('\n') + '\n';
    picture = metrics + picture.replace('scale=3,', 'scale=\\hypWidthScale,');
    const boxPath = `\\pgfresetboundingbox\n\\path[reset cm,use as bounding box] ${boundary ? '(' : `([xshift=-${margin},yshift=-${margin}]`}\\hypBoxXa,\\hypBoxYa${boundary ? ')' : ')'} rectangle ${boundary ? '(' : `([xshift=${margin},yshift=${margin}]`}\\hypBoxXb,\\hypBoxYb${boundary ? ')' : ')'};\n`;
    // In boundary-off width mode this replaces the natural-size crop path just added.
    if (!boundary)
      picture = picture.replace(
        /\\pgfresetboundingbox\n\\path\[reset cm,use as bounding box\][\s\S]*?;\n(?=\\end\{tikzpicture\})/,
        ''
      );
    picture = picture.replace(endMark, boxPath + endMark);
  }
  const needsDecorations = usesTikzDecorationsForItems(items, preset),
    needsAmssymb = usesAmssymbForItems(items),
    library = needsDecorations ? '\\usetikzlibrary{decorations.markings}\n' : '',
    macroBlock = tikzMacroBlock(preset),
    guarded =
      latexExtra(options.latex, 'macros') +
      '\\ifdefined\\hypPoint\\else\n' +
      library +
      macroBlock +
      '\\fi\n',
    sty =
      '% HyperFig semantic drawing macros\n\\ProvidesPackage{hyperfig}\n\\RequirePackage{tikz,amsmath}\n' +
      (needsAmssymb ? '\\RequirePackage{amssymb}\n' : '') +
      macroBlock +
      (needsDecorations ? '\\usetikzlibrary{decorations.markings}\n' : '') +
      latexExtra(options.latex, 'macros');
  let tex;
  if (output === 'standalone') {
    const border = size === 'width' || !boundary ? '0pt' : '4pt';
    tex =
      (size === 'width'
        ? '\\documentclass[varwidth,border=0pt]{standalone}\n\\usepackage{tikz,amsmath}'
        : '\\documentclass[tikz,border=' + border + ']{standalone}\n\\usepackage{amsmath}') +
      (needsAmssymb ? '\n\\usepackage{amssymb}' : '') +
      latexExtra(options.latex, 'preamble') +
      '\n\\usetikzlibrary{arrows.meta' +
      (needsDecorations ? ',decorations.markings' : '') +
      '}\n' +
      (macroMode === 'sty' ? '\\usepackage{hyperfig}\n' : guarded) +
      '\\begin{document}\n' +
      picture +
      '\n\\end{document}\n';
  } else tex = macroMode === 'sty' ? '% needs \\usepackage{hyperfig}\n' : '';
  if (output === 'picture') tex += (macroMode === 'inline' ? guarded : '') + picture + '\n';
  return {
    tex: '% ' + HYPERFIG_VERSION_LABEL + '\n' + tex,
    sty: macroMode === 'sty' ? sty : null,
    packageText: macroMode === 'sty' ? sty : '',
    copyOnlyPicture: macroMode === 'sty',
  };
}
function tikzTextNode(it, s) {
  const align = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left';
  const size = it.fs === 'small' ? '\\small' : it.fs === 'large' ? '\\large' : '';
  // a text node is text: no frame, and no extra inner separation (the on-screen box sets its own spacing)
  const opts = [
    s,
    `anchor=${it.anchor || (align === 'center' ? 'base' : align === 'right' ? 'base east' : 'base west')}`,
    'draw=none',
    'inner sep=0pt',
    'outer sep=0pt',
  ];
  if (it.display) opts.push('align=center');
  else opts.push(`align=${align}`);
  return `\\node[${opts.filter(Boolean).join(',')}] at (${it.point.x.toFixed(6)},${it.point.y.toFixed(6)}) {${size} ${it.math && it.text.includes('$') ? textTikzContent(it.text, true) : it.math ? '$' + textTikzContent(it.text, true) + '$' : textTikzContent(it.text, false)}};`;
}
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
      direction: (-screen).toFixed(2),
      shift: `${gap.toFixed(2)}pt`,
      shiftPt: Number(gap.toFixed(2)),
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
const OVERRIDE_KEYS = [
  'color',
  'width',
  'dash',
  'fill',
  'fillColor',
  'fillOpacity',
  'secondFill',
  'secondFillOpacity',
  'pointSize',
  'pointShape',
  'labelVisible',
  'labelSize',
  'arrows',
  'ticks',
  'marks',
];
const ARROW_MODES = ['none', 'end', 'start', 'both', 'middle', 'middle2'],
  TICK_COUNTS = [0, 1, 2, 3],
  ANGLE_MARK_MODES = ['arc1', 'arc2', 'arc3', 'tick1', 'tick2'];
// Dash names used by the context menu and the picker; the stored form is an SVG dash array (pt).
const DASH_PATTERNS = { solid: '', dashed: '5 3', dotted: '1.2 2', dashdotted: '5 2 1.2 2' };
const POINT_SHAPES = ['disk', 'circle', 'square', 'cross'];
const FILL_NAMES = ['none', 'light', 'palette'];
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
    opts.push(`line width=${Number(effective('width') || 0).toFixed(2)}pt`);
  if ((effective('dash') || '') !== (base.dash || '') || ov.dash !== undefined) {
    const n = dashOptionName(effective('dash'));
    if (n) opts.push(n);
  }
  // 'palette' is the UI's polygon-fill marker; polygonExportFill writes its resolved fill separately.
  opts.push(...tikzCurveDecorationOptions(it, preset));
  const fill = fillable ? effective('fill') : null;
  if (fill && fill !== 'none' && fill !== 'palette') {
    const name = String(fill),
      texColour = name === 'light' ? TIKZ_FILL_COLOURS.blue : TIKZ_FILL_COLOURS[name] || name;
    const op = Number(effective('fillOpacity'));
    opts.push(`fill=${texColour}`, Number.isFinite(op) ? `fill opacity=${op.toFixed(2)}` : null);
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
function tikzStyleDefinitions(preset) {
  const p = presetOf(preset),
    out = [];
  for (const key of TIKZ_STYLE_KEYS) {
    const s = key === 'label' ? { color: (p.styles.main || {}).color } : baseStyleOf(p, key),
      parts = [];
    const colour = tikzConcreteColour(s.color, p);
    // A style applied to a \\node is a node style: it colours the text and never draws a frame. Only the
    // path styles of the drawing objects carry a stroke.
    if (key === 'label' || key === 'measurementLabel') {
      if (colour) parts.push(`text=${colour}`);
    } else {
      if (colour) parts.push(`draw=${colour}`);
      if (Number(s.width) > 0) parts.push(`line width=${Number(s.width).toFixed(2)}pt`);
      const d = dashOptionName(s.dash);
      if (d) parts.push(d);
    }
    out.push(`\\tikzset{${key}/.style={${parts.join(',')}}}`);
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
  const fill = eff('fill'),
    op = Number(eff('fillOpacity'));
  return {
    stroke: colour,
    'stroke-width': Number(eff('width') || 0.6),
    'stroke-dasharray': eff('dash') || 'none',
    fill: fill && fill !== 'none' ? colour : 'none',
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
// ==== MEASUREMENTS AND ANNOTATIONS (pure, Node-testable) ====
// A measurement is an object of type 'measure' with parents, a mode and a 'show' switch. When shown it is drawn
// (and exported) as an annotation in the 'measurement' style; a hidden one is kept but not drawn.
const MEASURE_MODES = ['auto', 'length', 'angle', 'area', 'pointGeo', 'geoGeo'];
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
  if (kind === 'angle')
    return L.length >= 3 ? `∠(${nm(1)};${nm(0)},${nm(2)})` : `∠(${nm(0)},${nm(1)})`;
  if (kind === 'area') return L.length > 1 ? `area(${L[1]})` : `area(${nm(0)})`; // [kind placeholder, polygon]
  if (kind === 'pointGeo') return `d(${nm(0)},${nm(1)})`;
  if (kind === 'geoGeo') return `d(${nm(0)},${nm(1)})`;
  return '';
}
// Exact display for the values the expression layer keeps exact: a rational multiple of pi, a logarithm, a
// rational. Anything else uses the configured decimals.
const PIS = [1, 'π', '2π', '3π', '4π', '5π', '6π']; // multiples of π/6 kept symbolically up to π
function exactPi(v, den = 6) {
  if (!Number.isFinite(v)) return null;
  const t = v / Math.PI,
    k = Math.round(t * den);
  if (Math.abs(t - k / den) > 1e-9 || k === 0) return null;
  const g = (a, b) => (b ? g(b, a % b) : a);
  const n = Math.abs(k),
    d = den,
    gg = g(n, d);
  const nn = n / gg,
    dd = d / gg;
  if (dd === 1) return nn === 1 ? 'π' : `${nn}π`;
  return nn === 1 ? (dd === 2 ? 'π/2' : `π/${dd}`) : `${nn}π/${dd}`;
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
      return Math.round(n) === 1
        ? `1/${d}`
        : d === 1
          ? String(Math.round(n))
          : `${Math.round(n)}/${d}`;
  }
  return v === 0 ? '0' : null;
}
// A LaTeX form of an exact value for TikZ ("$\log 2$", "$\pi/3$"), or the decimal.
function exactTex(v, decimals = 6) {
  const l = exactLaTeX(v);
  if (l) return l;
  if (Number.isFinite(v)) return Number(v).toFixed(decimals);
  return v > 0 ? '\\infty' : '\\text{undefined}';
}
// The LaTeX for a value where it is exact, null where it is not.
function exactLaTeX(v) {
  const p = exactPi(v);
  if (p) {
    const m = /^(\d*)π(?:\/(\d+))?$/.exec(p);
    const n = m[1] ? m[1] + '\\pi' : '\\pi';
    return m[2] ? `\\frac{${n}}{${m[2]}}` : n;
  }
  const r = exactRational(v);
  if (r) {
    const m = /^(\d+)\/(\d+)$/.exec(r);
    return m ? `\\frac{${m[1]}}{${m[2]}}` : r;
  }
  const l = exactLog(v);
  if (l) return l.replace(/^log (\d+)$/, '\\log $1');
  const a = exactAcosH(v);
  if (a !== null) return `\\operatorname{arccosh} ${a}`;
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
    .replace(/^d\(/, '\\operatorname{d}(')
    .replace(/^area\(/, '\\operatorname{area}(')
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
      o && o.annotateName
        ? `${measurementName(kind, labels)} = ${exact || (Number.isFinite(value) ? Number(value).toFixed(decimals) : value === Infinity ? '∞' : String(value))}`
        : exact ||
          (Number.isFinite(value)
            ? Number(value).toFixed(decimals)
            : value === Infinity
              ? '∞'
              : String(value)),
    tex: o && o.annotateName ? texName + ' = ' + tex : tex,
    body: tex.startsWith('$') ? tex.slice(1, -1) : tex,
  };
}
const MEASUREMENT_FIELD = [
  'colours',
  'dash',
  'width',
  'pointSize',
  'pointShape',
  'labelSize',
  'labelVisible',
  'fill',
  'fillOpacity',
];
function measurementStyle() {
  return {
    color: '#a33a16',
    width: 0.6,
    dash: '',
    fill: 'none',
    fillOpacity: 0.08,
    pointSize: 2,
    pointShape: 'disk',
    labelSize: 12,
    labelVisible: true,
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
  // text mode: the text is LaTeX (accents, macros), so it goes into \text{...}; $...$ inside it is maths
  // a $...$ piece inside the text is maths: KaTeX reads maths inside \text{...}, so the whole piece stays in one
  // text wrapper, and each piece is its own group (see tests: a bare $ piece at the top level is not accepted)
  const parts = s.split(/(\$[^$]*\$)/).filter((p) => p !== '');
  // inside \text{...} these are still LaTeX's specials (a '#' alone ends the argument): they are escaped, nothing else
  // a maths piece goes in as the formula itself: KaTeX does not switch on $ inside \text{...}
  return {
    tex: parts
      .map((p, i) =>
        i % 2 ? p.replace(/^\$|\$$/g, '') : '\\text{' + p.replace(/([#%&_{}])/g, '\\$1') + '}'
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
  const off = objectLabelOffset(o);
  const base = screen ? screen(lp) : M(lp);
  return {
    id: o.id + '-label',
    kind: 'text',
    annotation: true,
    label: true,
    model,
    point: { x: base.x + Math.cos(off.angle), y: base.y + Math.sin(off.angle) },
    angle: off.angle,
    dist: off.dist,
    tex: texLabelTikz(o.label),
    screenTex: texLabel(o.label),
    label: true,
    styleName: o.style || 'main',
    paint: objectPaint(o, 'light'),
  };
}
function texLabel(s) {
  if (!s) return '';
  s = String(s).replaceAll('‴', "'''").replaceAll('″', "''").replaceAll('′', "'");
  // a label may be LaTeX already ($...$ or a bare control word); a short simple name reads as maths (A_1, D'); any
  // other text is text. The TikZ file gets the maths forms under \ensuremath, so a control word like \alpha compiles.
  if (/^\$[\s\S]*\$$/.test(s.trim())) return s.trim();
  if (/^\\[A-Za-z]+\s*$/.test(s)) return s.trim();
  if (/^[A-Za-z0-9_^{}'\s.+-]*$/.test(s) && !s.includes(' ')) return '$' + s + '$';
  return '\\text{' + s.replace(/([%&#{}_])/g, '\\$1') + '}';
}
// The same label for the TikZ file: maths forms under \ensuremath, the text form as it is (amsmath's \text).
function texLabelTikz(s) {
  const t = texLabel(s);
  if (/^\$[\s\S]*\$$/.test(t)) return '\\ensuremath{' + t.slice(1, -1) + '}';
  if (/^\\[A-Za-z]+\s*$/.test(t)) return '\\ensuremath{' + t.trim() + '}';
  if (/^\\text\{/.test(t)) return t;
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
      if (/^\\[A-Za-z]+$/.test(p)) return p; // a bare control word like \alpha in a label is already a formula
      return '\\text{' + p.replace(/([#%&_{}])/g, '\\$1') + '}';
    });
}
// ==== END TEXT OBJECTS ====
// ==== END MEASUREMENTS ====
// ==== END EXPORT ====
