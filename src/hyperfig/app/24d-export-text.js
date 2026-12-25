let texFontCss = null;
function texFontStyles() {
  if (texFontCss !== null) return texFontCss;
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules = null;
    try {
      rules = sheet.cssRules;
    } catch (e) {
      continue;
    }
    for (const rule of rules) {
      const t = rule.cssText || '';
      if (t.startsWith('@font-face')) out.push(t);
    }
  }
  out.push('.textbox text{white-space:pre}');
  texFontCss = out.join('\n');
  return texFontCss;
}
// Every run of text inside a typeset box, at its position and with its font: one <text> per run.
function flattenRendered(host, originX, originY) {
  const parts = [],
    hostBox = host.getBoundingClientRect(),
    range = document.createRange();
  const walk = (el) => {
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        const text = child.nodeValue;
        if (!text || !text.trim()) continue;
        const e = child.parentElement;
        if (!e) continue;
        range.selectNodeContents(child);
        const box = range.getBoundingClientRect(),
          cs = getComputedStyle(e),
          size = parseFloat(cs.fontSize) || 13;
        parts.push({
          text,
          x: originX + box.left - hostBox.left,
          y: originY + box.top - hostBox.top + size * 0.86,
          width: box.width,
          size,
          family: cs.fontFamily,
          style: cs.fontStyle,
          weight: cs.fontWeight,
          color: cs.color,
        });
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (child.classList && child.classList.contains('katex-mathml')) continue;
      if (child.tagName !== 'svg') walk(child);
    }
  };
  const visuals = [...host.querySelectorAll('.katex-html')];
  if (visuals.length) for (const v of visuals) walk(v);
  else walk(host);
  range.detach();
  return parts;
}

function escapeXml(t) {
  return String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}
// One exported box (a text object or a label) as a group of glyph runs, positioned at its model point in the file.
// An exported SVG uses the page's coordinate system, with its own width/height for the same pixels (the app draws in
// CSS pixels, then an export carries that geometry 1:1), so no scaling is applied between the two.
function texBoxGroup(item) {
  const isLabel = !!item.label,
    ink =
      item.styleName === 'measurementLabel'
        ? (item.paint && item.paint.stroke) || annotationPaint().stroke
        : item.paint && item.paint.stroke;
  let px, html;
  if (isLabel) {
    const src = textSource(item.screenTex != null ? item.screenTex : item.tex, false);
    if (!src) return null;
    const r = katexRender(src.tex, false);
    html = r.html;
    px = item.annotation ? item.paint?.labelSize || 12 : 13;
  } // a label's TeX is a text-mode source: $...$ holds its maths
  else {
    const src = textSource(item.annotation ? item.screenTex || item.text : item.text, !!item.math);
    if (!src) return null;
    const disp =
      src.mode === 'text'
        ? katexDisplayHTML(item.annotation ? item.screenTex || item.text : item.text, false) ||
          katexRender(src.tex, false).html
        : katexRender(src.tex, false).html;
    html = disp;
    px = item.annotation
      ? item.paint?.labelSize || 12
      : (TEXT_SIZES[item.fs] || TEXT_SIZES.normal).px;
  }
  // the box's width comes from the same rendering on screen (the overlay), never from the flattened copy
  const scratch = document.createElement('div');
  scratch.className = 'tex-overlay';
  scratch.setAttribute(
    'style',
    `position:absolute;left:-9999px;top:-9999px;white-space:${isLabel || item.annotation ? 'nowrap' : 'pre-wrap'};line-height:1.2;font-size:${px}px;display:inline-block`
  );
  scratch.innerHTML = html;
  ($('labelLayer') || document.body).appendChild(scratch);
  const box = scratch.getBoundingClientRect();
  const runs = flattenRendered(scratch, 0, 0);
  scratch.remove();
  // the on-screen overlay of the same content gives the box as the reader saw it (a stretched glyph is wider than its
  // flattened text, and a text object may wrap); the run positions are taken from the scratch box's own left/top
  const measurementId = item.centreLabel ? item.id.replace(/-annotation$/, '') : null;
  const live =
    $('labelLayer') &&
    [...$('labelLayer').children].filter(
      (d) => d.dataset.id === item.id || d.dataset.measureLabel === measurementId
    );
  const liveBox =
    live && live.length ? live.find((d) => d.dataset.text !== undefined) || live[0] : null;
  const liveRect = liveBox ? liveBox.getBoundingClientRect() : null;
  const boxW = item.rotation
      ? box.width
      : liveRect && liveRect.width > 0
        ? liveRect.width
        : box.width,
    boxH = item.rotation
      ? box.height
      : liveRect && liveRect.height > 0
        ? liveRect.height
        : box.height;
  const align = isLabel
    ? Math.cos(item.angle) > 0.35
      ? 'left'
      : Math.cos(item.angle) < -0.35
        ? 'right'
        : 'center'
    : item.align || 'left';
  const left = align === 'center' ? -boxW / 2 : align === 'right' ? -boxW : 0;
  const pt = item.point;
  if (!html)
    return `<g class="textbox tex-fail" data-id="${item.id}" transform="translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})"><text x="0" y="0" font-family="monospace" font-size="${px || 12}" fill="${ink || '#a33a16'}" xml:space="preserve">${escapeXml(isLabel ? item.screenTex || item.tex : item.text)}</text><text x="6" y="-6" fill="#b3261e">!</text></g>`;
  const out = runs
    .map(
      (run) =>
        `<text x="${run.x.toFixed(2)}" y="${run.y.toFixed(2)}" textLength="${run.width.toFixed(2)}" lengthAdjust="spacingAndGlyphs" font-size="${run.size.toFixed(2)}" font-family="${run.family.replace(/"/g, '')}" font-style="${run.style}" font-weight="${run.weight}" fill="${ink || run.color}" xml:space="preserve">${escapeXml(run.text)}</text>`
    )
    .join('');
  const top = item.centreLabel ? -boxH / 2 : -boxH;
  let dx = 0,
    dy = 0;
  if (liveRect && item.centreLabel && !item.rotation) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', size().w);
    svg.setAttribute('height', size().h);
    svg.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
    svg.innerHTML = `<g class="textbox" data-id="${item.id}" transform="translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)})"><g transform="translate(${left.toFixed(2)} ${top.toFixed(2)})">${out}</g></g>`;
    document.body.appendChild(svg);
    const group = svg.querySelector('.textbox'),
      groupRect = group.getBoundingClientRect(),
      svgRect = svg.getBoundingClientRect(),
      canvasRect = $('canvas').getBoundingClientRect(),
      targetX = liveRect.left + liveRect.width / 2 - canvasRect.left,
      targetY = liveRect.top + liveRect.height / 2 - canvasRect.top;
    dx = targetX - (groupRect.left + groupRect.width / 2 - svgRect.left);
    dy = targetY - (groupRect.top + groupRect.height / 2 - svgRect.top);
    svg.remove();
  }
  const padding = 1.5,
    background = item.orbital
      ? `<rect data-label-background="gtri-ring" x="${(left - padding).toFixed(2)}" y="${(top - padding).toFixed(2)}" width="${(boxW + 2 * padding).toFixed(2)}" height="${(boxH + 2 * padding).toFixed(2)}" fill="${presetOf(state.styles).bg || '#ffffff'}" stroke="none"/>`
      : '';
  return `<g class="textbox" data-id="${item.id}" transform="translate(${(pt.x + dx).toFixed(2)} ${(pt.y + dy).toFixed(2)})${item.rotation ? ` rotate(${(item.rotation * 180) / Math.PI})` : ''}"><g transform="translate(${left.toFixed(2)} ${top.toFixed(2)})">${background}${out}</g></g>`;
}
// Takes the typeset boxes out of the export clone and appends their glyph-run boxes at the items' model points.
function flattenTextBoxes(clone, items) {
  for (const fo of [...clone.querySelectorAll('foreignObject')]) {
    const wrap = fo.closest('g.tex');
    if (wrap) wrap.remove();
    else fo.remove();
  }
  for (const item of items.filter((it) => it.kind === 'text' || it.annotation)) {
    const g = texBoxGroup(item);
    if (!g) continue;
    const holder = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    holder.innerHTML = g;
    clone.appendChild(holder);
  }
}
