// KaTeX-backed native-SVG labels shared by HyperFig's small diagrams and HyperTrig.
// HTML is used only as an off-screen measuring surface. Screen and exported SVG contain
// ordinary glyph <text> elements and rules, never foreignObject, HTML or MathML content.
(function (root) {
  'use strict';
  const NAMES = { α: '\\alpha', β: '\\beta', γ: '\\gamma', a: 'a', b: 'b', c: 'c' };
  const xml = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]
    );
  function texName(name) {
    const text = String(name),
      infinite = text.endsWith('∞'),
      base = infinite ? text.slice(0, -1) : text;
    return (NAMES[base] || base) + (infinite ? '\\infty' : '');
  }
  function plain(tex) {
    return String(tex)
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
      .replace(/\\alpha/g, 'α')
      .replace(/\\beta/g, 'β')
      .replace(/\\gamma/g, 'γ')
      .replace(/\\pi/g, 'π')
      .replace(/\\infty/g, '∞')
      .replace(/[{}]/g, '');
  }
  function label({
    tex,
    text,
    x,
    y,
    className = '',
    data = {},
    colour = 'currentColor',
    background = 'transparent',
    fontSize = 13,
    centre = false,
  }) {
    const original = text == null ? plain(tex) : String(text);
    const attrs = Object.entries(data)
      .map(([key, value]) => ` data-${key}="${xml(value)}"`)
      .join('');
    return `<text class="${xml(className)}"${attrs} data-math-source="${xml(tex)}" data-math-text="${xml(original)}" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="${centre ? 'central' : 'auto'}" fill="${xml(colour)}" stroke="${xml(background)}" stroke-width="1.1" paint-order="stroke" font-size="${fontSize}">${xml(original)}</text>`;
  }
  function measurement(doc) {
    let host = doc.getElementById('hyper-math-label-measure');
    if (!host) {
      host = doc.createElement('div');
      host.id = 'hyper-math-label-measure';
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText =
        'position:fixed;left:-100000px;top:0;pointer-events:none;white-space:nowrap;line-height:normal;';
      (doc.body || doc.documentElement).appendChild(host);
    }
    return host;
  }
  function convert(element, doc) {
    if (!root.katex || typeof root.katex.renderToString !== 'function')
      throw Error('KaTeX is unavailable');
    const tex = element.dataset.mathSource || '',
      original = element.dataset.mathText || plain(tex);
    const style = root.getComputedStyle(element),
      fontSize = parseFloat(style.fontSize) || 13;
    const host = measurement(doc),
      work = doc.createElement('span');
    work.style.fontSize = fontSize + 'px';
    work.innerHTML = root.katex.renderToString(tex, {
      displayMode: false,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });
    const visual = work.querySelector('.katex');
    if (!visual) throw Error('KaTeX returned no visual label');
    visual.style.fontSize = '1em';
    // This probe gives the actual alphabetic baseline of the line containing the formula.
    const probe = doc.createElement('span');
    probe.style.cssText =
      'font-family:KaTeX_Main;font-style:normal;font-weight:400;font-size:' + fontSize + 'px';
    probe.textContent = 'x';
    work.appendChild(probe);
    host.replaceChildren(work);
    const box = visual.getBoundingClientRect();
    const canvas = measurementCanvas || (measurementCanvas = doc.createElement('canvas')),
      context = canvas.getContext('2d');
    const walker = doc.createTreeWalker(visual, root.NodeFilter.SHOW_TEXT);
    const pieces = [];
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue;
      if (!value || !value.trim()) continue;
      const parent = node.parentElement,
        cs = root.getComputedStyle(parent);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const range = doc.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (!(r.width > 0) || !Number.isFinite(r.left + r.top)) continue;
      context.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const metric = context.measureText(value),
        ascent =
          metric.fontBoundingBoxAscent ||
          metric.actualBoundingBoxAscent ||
          parseFloat(cs.fontSize) * 0.8;
      pieces.push(
        `<text x="${(r.left - box.left).toFixed(3)}" y="${(r.top + ascent - box.top).toFixed(3)}" fill="inherit" stroke="inherit" font-family="${xml(cs.fontFamily)}" font-size="${xml(cs.fontSize)}" font-style="${xml(cs.fontStyle)}" font-weight="${xml(cs.fontWeight)}" text-anchor="start">${xml(value)}</text>`
      );
    }
    if (!pieces.length) throw Error('KaTeX returned no glyphs');
    // Fraction vincula and similar CSS rules are real SVG lines, not HTML borders.
    for (const span of visual.querySelectorAll('*')) {
      const cs = root.getComputedStyle(span),
        width = parseFloat(cs.borderBottomWidth);
      if (!(width > 0) || cs.borderBottomStyle === 'none') continue;
      const r = span.getBoundingClientRect();
      if (!(r.width > 0)) continue;
      const ends = `x1="${(r.left - box.left).toFixed(3)}" x2="${(r.right - box.left).toFixed(3)}" y1="${(r.bottom - width / 2 - box.top).toFixed(3)}" y2="${(r.bottom - width / 2 - box.top).toFixed(3)}"`;
      pieces.push(
        `<line ${ends} stroke="${xml(style.stroke)}" stroke-width="${(width + 1.1).toFixed(3)}" data-math-rule-halo="1.1" paint-order="normal"/>`,
        `<line ${ends} stroke="${xml(style.fill)}" stroke-width="${width.toFixed(3)}" paint-order="normal"/>`
      );
    }
    context.font = `${fontSize}px KaTeX_Main`;
    const probeRange = doc.createRange();
    probeRange.selectNodeContents(probe);
    const probeRect = probeRange.getBoundingClientRect(),
      probeMetric = context.measureText('x');
    const baseline =
      probeRect.top +
      (probeMetric.fontBoundingBoxAscent || probeMetric.actualBoundingBoxAscent || fontSize * 0.8) -
      box.top;
    const x = Number(element.getAttribute('x') ?? element.dataset.x),
      y = Number(element.getAttribute('y') ?? element.dataset.y);
    if (!Number.isFinite(x + y)) throw Error('Mathematical label has no finite anchor');
    const group = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
    const centred = element.getAttribute('dominant-baseline') === 'central';
    for (const attr of [...element.attributes]) {
      if (['x', 'y', 'text-anchor', 'font-family', 'font-weight'].includes(attr.name)) continue;
      group.setAttribute(attr.name, attr.value);
    }
    group.setAttribute(
      'transform',
      `translate(${(x - box.width / 2).toFixed(3)} ${(centred ? y - box.height / 2 : y - baseline).toFixed(3)})`
    );
    group.setAttribute('data-x', String(x));
    group.setAttribute('data-y', String(y));
    group.setAttribute('data-katex', '1');
    group.setAttribute('role', 'img');
    group.setAttribute('aria-label', original);
    const title = doc.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = original;
    group.appendChild(title);
    for (const piece of pieces) {
      const holder = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
      holder.innerHTML = piece;
      group.appendChild(holder.firstElementChild);
    }
    element.replaceWith(group);
  }
  let measurementCanvas = null;
  function upgrade(scope) {
    const doc =
      (scope && scope.ownerDocument) || (scope && scope.nodeType === 9 ? scope : root.document);
    if (!doc) return;
    const labels = [];
    if (scope.nodeType === 1 && scope.matches && scope.matches('[data-math-source]'))
      labels.push(scope);
    if (scope.querySelectorAll) labels.push(...scope.querySelectorAll('[data-math-source]'));
    for (const element of labels) {
      try {
        convert(element, doc);
      } catch (error) {
        // Failure must preserve the exact, human-readable input instead of dropping the label.
        let failed = element;
        if (element.tagName.toLowerCase() !== 'text') {
          failed = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
          for (const attr of [...element.attributes])
            if (!['transform', 'data-x', 'data-y', 'data-katex'].includes(attr.name))
              failed.setAttribute(attr.name, attr.value);
          failed.setAttribute('x', element.dataset.x || '0');
          failed.setAttribute('y', element.dataset.y || '0');
          failed.setAttribute('text-anchor', 'middle');
          failed.textContent = element.dataset.mathText || plain(element.dataset.mathSource || '');
          element.replaceWith(failed);
        } else
          failed.textContent = element.dataset.mathText || plain(element.dataset.mathSource || '');
        failed.setAttribute('data-katex', 'error');
        failed.setAttribute('data-katex-error', String((error && error.message) || error));
      }
    }
    doc.querySelectorAll('#hyper-math-label-measure').forEach((host) => host.replaceChildren());
  }
  function refresh(scope) {
    upgrade(scope);
    const doc = (scope && scope.ownerDocument) || root.document;
    if (doc && doc.fonts && doc.fonts.ready)
      doc.fonts.ready
        .then(() => {
          upgrade(scope);
          return doc.fonts.ready;
        })
        .then(() => upgrade(scope));
  }
  function fontCSS(doc) {
    const css = [];
    for (const sheet of doc.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (error) {
        continue;
      }
      for (const rule of rules)
        if (rule.type === root.CSSRule.FONT_FACE_RULE && /KaTeX_/.test(rule.cssText))
          css.push(rule.cssText);
    }
    return css.join('\n');
  }
  function standalone(markup) {
    if (!root.document) return markup;
    const holder = root.document.createElement('div');
    holder.innerHTML = markup;
    const svg = holder.querySelector('svg');
    if (!svg) throw Error('No SVG figure to export');
    upgrade(svg);
    const defs = root.document.createElementNS('http://www.w3.org/2000/svg', 'defs'),
      style = root.document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.setAttribute('id', 'katex-svg-fonts');
    style.textContent = fontCSS(root.document);
    defs.appendChild(style);
    svg.insertBefore(defs, svg.firstChild);
    return new root.XMLSerializer().serializeToString(svg);
  }
  root.HyperMathLabels = { texName, plain, label, upgrade, refresh, standalone, fontCSS };
})(typeof window !== 'undefined' ? window : globalThis);
