const katexCache = new Map();
function katexRender(src, display) {
  const macroSource = latexMacroSource(),
    key = (display ? 'D|' : 'I|') + macroSource + '|' + src;
  if (katexCache.has(key)) return katexCache.get(key);
  // the global KaTeX (the bundle's own `katex` is not in this scope: its factory is a parameter of its wrapper)
  let out;
  try {
    out = {
      html: window.katex.renderToString(src, {
        displayMode: display,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
        output: 'html',
        macros: latexKatexMacros(macroSource).macros,
      }),
      warning: null,
    };
  } catch (e) {
    out = {
      html: null,
      warning: String((e && e.message) || e).replace(/^KaTeX parse error: /, ''),
    };
  }
  katexCache.set(key, out);
  return out;
}
// Applies one piece of content to an element: the KaTeX markup, or the source in monospace with a warning marker.
// Content to HTML with the maths displayed (no MathML, which would print as its own text when the DOM is read).
// The TeX for each piece of content, in order: a $...$ piece is maths (its dollars are TeX-source syntax, KaTeX takes
// the formula itself), everything else in text mode is text. The pieces are typeset separately and laid side by side,
// which is how text-mode LaTeX takes maths: KaTeX does not switch on $ inside \text{...}.
// Display HTML for a piece of LaTeX source, laid out piece by piece: a $...$ piece is maths (its dollars are TeX
// source syntax, KaTeX takes the formula itself), anything else is text mode text.

// The TeX of each piece: a $...$ piece is maths (KaTeX takes the formula itself), the rest is text mode.
function katexDisplayTeX(tex) {
  return katexDisplayPieces(displayPiecesOf(String(tex)));
}
function katexDisplayHTML(content, math) {
  const s = String(content == null ? '' : content);
  return katexDisplayPieces(math ? [s] : displayPiecesOf(s));
}
// Each piece's visual copy, side by side: the .katex wrapper and its .katex-html are stripped (the latter is the
// absolutely-positioned copy inside KaTeX's own wrapper, and CSS hides it outside one).
function katexDisplayPieces(texes) {
  if (!texes.length) return null;
  const out = [];
  for (const tex of texes) {
    const r = katexRender(tex, false);
    if (!r.html) return null;
    const m = /<span class="katex(?:-display)?">([\s\S]*)<\/span>$/.exec(r.html.trim());
    let inner = m ? m[1] : r.html;
    inner = inner.replace(/^\s*<span class="katex-html"[^>]*>/, '').replace(/<\/span>\s*$/, '');
    out.push('<span class="tex-piece">' + inner + '</span>');
  }
  return '<span class="katex"><span class="katex-html tex-seq">' + out.join('') + '</span></span>';
}
// Typesets one piece of content into a host element.
//   {content, math}  content is the app's text-mode-with-$maths form, or one formula with math
//   {tex}            content is LaTeX source as it is (a label's texLabel, a measurement's name = value)
// A render that fails never throws: the host gets the source in monospace and a small warning marker.
function applyKatex(host, opts) {
  const o = opts || {};
  host.classList.add('katex-host');
  const tex = o.tex !== undefined ? String(o.tex) : null;
  const content = o.content == null ? '' : String(o.content);
  if (tex === null && !content.trim()) {
    host.textContent = '';
    return null;
  }
  let html = tex !== null ? katexDisplayTeX(tex) : katexDisplayHTML(content, !!o.math);
  let warning = null;
  if (!html) {
    const src = tex !== null ? tex : (textSource(content, !!o.math) || { tex: '' }).tex;
    warning = katexRender(src, false).warning || 'cannot render';
  }
  if (o.color) host.style.color = o.color;
  if (html) {
    host.classList.remove('katex-fail');
    host.innerHTML = html;
    host.dataset.katex = '1';
    delete host.dataset.warn;
    return null;
  }
  host.classList.add('katex-fail');
  host.textContent = tex !== null ? tex : content;
  host.dataset.warn = warning;
  const mark = document.createElement('span');
  mark.className = 'tex-warn';
  mark.textContent = '!';
  mark.title = 'This LaTeX cannot be rendered: ' + warning;
  host.appendChild(mark);
  return warning;
}
// One text object on the figure: typeset at its place, aligned the way it is set, with its box as the hit target.
function drawTextObject(o, group, r) {
  const pos = r.point;
  const s = toScreen(pos);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
  const paint = objectPaint(o);
  const align = textAlign(o);
  const anchor = { left: 'start', center: 'middle', right: 'end' }[align];
  // A text object is typeset over the canvas, like a label (HTML crushes stretched glyphs cleanly); the drawing gets
  // the same content as a text element of its own (it is what an export carries), and it stays pickable there.
  const layer = $('labelLayer');
  if (!layer) return;
  const div = document.createElement('div');
  div.className = 'tex-overlay tex-object';
  div.dataset.id = o.id;
  div.dataset.label = '1';
  div.dataset.text = String(o.text ?? '');
  div.dataset.fs = o.fs || 'normal';
  div.dataset.align = align;
  div.dataset.math = o.math ? '1' : '0';
  div.style.fontSize = textSize(o).px + 'px';
  div.style.color = paint.stroke;
  div.style.whiteSpace = 'pre-wrap';
  div.style.maxWidth = Math.max(60, size().w * 0.6) + 'px';
  div.style.textAlign = align;
  applyKatex(div, { content: r.text, math: !!o.math, color: paint.stroke });
  layer.appendChild(div);
  const t = el(
    'text',
    {
      x: s.x,
      y: s.y,
      fill: 'transparent',
      class: 'tex-copy',
      'data-id': o.id,
      'data-label': '1',
      'data-text-object': 'true',
    },
    group
  );
  t.textContent = r.text || ' ';
}
// Places every label overlay at its object's label position, from the same conversion the drawing uses. Called after
// each render, so a label always points at its object (a point otherwise sits under the label it drags).
function layoutLabelLayer() {
  const layer = $('labelLayer');
  if (!layer || !layer.children.length) return;
  for (const div of layer.children) {
    if (div.classList.contains('gtri-metric-probe')) continue;
    if (div.dataset.measure === '1') {
      // a measurement annotation: at the point it was drawn at
      const x = +div.dataset.sx,
        y = +div.dataset.sy;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        div.style.display = 'none';
        continue;
      }
      div.style.display = '';
      div.style.left = x + 'px';
      div.style.top = y + 'px';
      div.style.transform =
        (div.dataset.labelAnchor
          ? `translate(${div.dataset.labelTranslateX},${div.dataset.labelTranslateY})`
          : 'translate(0,-100%)') +
        (div.dataset.labelRotation ? `rotate(${div.dataset.labelRotation}deg)` : '');
      continue;
    }
    if (div.dataset.fs !== undefined) {
      // a text object: at its own point, aligned the way it is set
      const id = div.dataset.id;
      const g = screenTextCopy(id);
      const x = g ? +g.getAttribute('x') : NaN,
        y = g ? +g.getAttribute('y') : NaN;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        div.style.display = 'none';
        continue;
      }
      div.style.display = '';
      div.style.left = x + 'px';
      div.style.top = y + 'px'; // the canvas is at the label layer's origin
      const al = div.dataset.align;
      const dy = div.offsetHeight / 2; // the drawn copy sits on the text's vertical centre
      div.style.transform =
        'translate(' +
        (al === 'center' ? '-50%' : al === 'right' ? '-100%' : '0') +
        ',calc(-100% + ' +
        dy +
        'px))';
      continue;
    }
    // a label: at its offset from its object, as TikZ's \hypLabelD has it
    const off = { angle: +div.dataset.angle, dist: +div.dataset.dist };
    const s = { x: +div.dataset.sx, y: +div.dataset.sy };
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) {
      div.style.display = 'none';
      continue;
    }
    div.style.display = '';
    div.style.left = s.x + Math.cos(off.angle) * off.dist + 'px';
    div.style.top = s.y + Math.sin(off.angle) * off.dist + 'px';
    div.style.transform =
      'translate(' +
      (Math.cos(off.angle) > 0.35 ? '0' : Math.cos(off.angle) < -0.35 ? '-100%' : '-50%') +
      ',-50%)';
  }
}

// After a render: every text object's box also gets a transparent hit rectangle (a click anywhere on the text picks
// it), and every label overlay is placed.
function finishTextBoxes(parent) {
  for (const g of parent.querySelectorAll('g.tex')) {
    const f = g.querySelector('foreignObject');
    if (!f) continue;
    const x = +f.getAttribute('x'),
      y = +f.getAttribute('y'),
      w = +f.getAttribute('width'),
      h = +f.getAttribute('height');
    el(
      'rect',
      {
        x,
        y,
        width: Math.max(w, 1),
        height: Math.max(h, 1),
        fill: 'transparent',
        class: 'tex-hit',
        'data-id': g.dataset.id,
        'data-label': '1',
      },
      g
    );
  }
}
// A text object's box on screen (the typeset box, not an estimate): null when it is not on the figure.
// A text object's copy in the drawing (an SVG <text>, found by tag and class: a selector with its namespace is fragile).
function screenTextCopy(id) {
  const layer = $('sceneLayer');
  if (!layer) return null;
  for (const t of layer.getElementsByTagName('text'))
    if (t.classList && t.classList.contains('tex-copy') && t.dataset.id === id) return t;
  return null;
}
function textBoxScreen(o) {
  const g = screenTextCopy(o.id);
  if (!g) return null;
  const x = +g.getAttribute('x'),
    y = +g.getAttribute('y');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const div =
    $('labelLayer') &&
    [...$('labelLayer').children].find(
      (d) => d.dataset.id === o.id && d.dataset.text !== undefined
    );
  const r = div ? div.getBoundingClientRect() : null;
  if (!r) return { x, y, w: 12, h: 14 };
  const canvas = $('canvas').getBoundingClientRect();
  const al = textAlign(o);
  return {
    x: x + (al === 'center' ? -r.width / 2 : al === 'right' ? -r.width : 0),
    y: y - r.height,
    w: r.width,
    h: r.height,
  };
}
function addLabel(o, parent, p) {
  if (!o.label) return;
  const paint = objectPaint(o);
  if (!paint.labelVisible) return;
  addText(o, parent, p, o.label, false, true);
}
function addText(o, parent, p, text, measure = false, isObjectLabel = false) {
  // an object's label is LaTeX (texLabel gives the same string to the TikZ node), typeset with KaTeX over the canvas
  if (isObjectLabel) {
    const paint = objectPaint(o);
    const s0 = toScreen(p);
    if (!Number.isFinite(s0.x) || !Number.isFinite(s0.y)) return;
    const off =
      o.type === 'polygon' && !o.labelOffset ? { angle: 0, dist: 7 } : objectLabelOffset(o);
    const layer = $('labelLayer');
    if (!layer) return;
    const div = document.createElement('div');
    div.className = 'tex-overlay tex-object-label';
    div.dataset.id = o.id;
    div.dataset.label = '1';
    bindObjectLabel(div, o);
    div.dataset.angle = String(off.angle);
    div.dataset.dist = String(off.dist);
    div.dataset.sx = String(s0.x);
    div.dataset.sy = String(s0.y);
    div.style.fontSize = (paint.labelSize || 13) + 'px';
    div.style.color = paint.stroke;
    div.style.textAlign =
      Math.cos(off.angle) > 0.35 ? 'left' : Math.cos(off.angle) < -0.35 ? 'right' : 'center';
    // texLabel gives $-wrapped maths for a short label: KaTeX takes it unwrapped
    const lt = texLabel(text);
    const formula = /^\$[\s\S]*\$$/.test(lt);
    div.dataset.src = formula ? lt.slice(1, -1) : lt;
    applyKatex(div, { tex: lt, color: paint.stroke }); // the label is typeset over the canvas; an export draws it too
    layer.appendChild(div);
    return;
  }
  const s = toScreen(p);
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
  const q = isObjectLabel ? labelScreenPosition(o, s) : { x: s.x + 7, y: s.y - 7 };
  const anchor = isObjectLabel
    ? q.x - s.x > 4
      ? 'start'
      : q.x - s.x < -4
        ? 'end'
        : 'middle'
    : 'start';
  const paint = objectPaint(o),
    t = el(
      'text',
      {
        x: q.x,
        y: q.y,
        fill: paint.stroke,
        class: 'label',
        'data-id': o.id,
        'data-label': '1',
        'data-label-size': paint.labelSize,
        'font-size': paint.labelSize || undefined,
        'text-anchor': anchor,
      },
      parent
    );
  t.textContent = text;
}
// ---- Exported text: typeset boxes leave the app as glyph runs, not as foreignObject (a viewer with neither KaTeX
// nor the fonts still shows them). Each box is typeset off-screen once, its glyph positions are read from the DOM,
// and written as <text> runs; the KaTeX font faces the runs use travel with the file, inlined as data URLs.
