function exportTikZ() {
  refreshScreenTextBoxes();
  return tikzDocument(exportItems(), state.view.model, state.styles, false, currentLatex());
}
// Labels are typeset over the canvas (HTML), not in the SVG: before anything reads the items, their positions are
// brought up to date with the drawing, which is what the export and picking read.
function refreshScreenTextBoxes() {
  const layer = $('labelLayer');
  if (!layer) return;
  layoutLabelLayer();
}
function svgLabelAndTextItems(M) {
  const items = [];
  for (const o of objectsInDrawOrder()) {
    if (
      !o.visible ||
      !layerOK(o) ||
      o.type === 'measure' ||
      o.sourceType === 'measure' ||
      o.type === 'gtri' ||
      o.type === 'isometry' ||
      o.type === 'tessellation' ||
      !o.label ||
      !objectPaint(o).labelVisible
    )
      continue;
    const r = resolve(o.id);
    if (!r || r.kind === 'error') continue;
    const it = labelItem(o, r, state.view.model, M);
    if (it) items.push(it);
  }
  const texts = [];
  for (const o of objectsInDrawOrder()) {
    if (!o.visible || !layerOK(o) || o.type !== 'text') continue;
    const it = textItem(o, state.view.model, M, null);
    if (it) texts.push(it);
  }
  return { items, texts };
}
function exportSvgSkeleton() {
  refreshScreenTextBoxes();
  const M = (z) => toScreen(z),
    items = exportItems(true);
  const { items: labelItems, texts } = svgLabelAndTextItems(M);
  items.push(...labelItems);
  const boxItems = texts.concat(items.filter((i) => i.kind === 'text' || i.annotation)),
    clone = $('canvas').cloneNode(true);
  flattenTextBoxes(clone, boxItems);
  return clone;
}
function exportContentBox() {
  const { w, h } = size();
  if (state.view.model === 'halfplane' || state.view.model === 'band')
    return { x0: 0, y0: 0, x1: w, y1: h };
  const clone = exportSvgSkeleton();
  clone
    .querySelectorAll(
      'defs,[data-preview],[data-boundary],[data-grid],.hit,.handle,[data-selection-highlight],[data-marquee],#selectionLayer'
    )
    .forEach((e) => e.remove());
  clone.setAttribute('width', w);
  clone.setAttribute('height', h);
  clone.style.cssText = `position:fixed;left:-10000px;top:0;width:${w}px;height:${h}px;visibility:hidden;pointer-events:none`;
  document.body.appendChild(clone);
  const rootRect = clone.getBoundingClientRect();
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const e of clone.querySelectorAll('path,rect,circle,line,polyline,polygon,text')) {
    let b;
    try {
      b = e.getBoundingClientRect();
    } catch (err) {
      continue;
    }
    if (![b.x, b.y, b.width, b.height].every(Number.isFinite) || (b.width === 0 && b.height === 0))
      continue;
    const x = b.x - rootRect.x,
      y = b.y - rootRect.y;
    if (getComputedStyle(e).display === 'none') continue;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + b.width);
    y1 = Math.max(y1, y + b.height);
  }
  for (const item of exportItems()) {
    const points = [];
    if (item.point) points.push(item.point);
    if (item.points) points.push(...item.points);
    if (item.geo) points.push(...item.geo.endpoints);
    for (const modelPoint of points) {
      const p = screenFromModel(modelPoint);
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
  }
  clone.remove();
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: w, y1: h };
}
function resolveExportCssColours(clone) {
  const computed = getComputedStyle(document.documentElement),
    cache = new Map(),
    resolve = (value) =>
      value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (match, name) => {
        if (!cache.has(name)) {
          const colour = computed.getPropertyValue(name).trim();
          if (!colour) throw Error(`Cannot export unresolved CSS colour ${name}`);
          cache.set(name, colour);
        }
        return cache.get(name);
      });
  for (const e of [clone, ...clone.querySelectorAll('*')])
    for (const attribute of [...e.attributes])
      if (attribute.value.includes('var('))
        e.setAttribute(attribute.name, resolve(attribute.value));
  for (const style of clone.querySelectorAll('style'))
    style.textContent = resolve(style.textContent);
}
function exportSVG(background = exportPrefs.svgBackground || 'transparent') {
  render();
  refreshScreenTextBoxes();
  // the items' model points are what the SVG page draws (model to screen, y down): the file's only geometry
  const M = (z) => toScreen(z);
  const items = exportItems(true);
  const { items: labelItems, texts } = svgLabelAndTextItems(M);
  items.push(...labelItems);
  const boxItems = texts.concat(items.filter((i) => i.kind === 'text' || i.annotation));
  const clone = $('canvas').cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', size().w);
  clone.setAttribute('height', size().h);
  if (!exportPrefs.boundary) clone.querySelectorAll('[data-boundary]').forEach((e) => e.remove());
  const includeLabels = true;
  if (!includeLabels) clone.querySelectorAll('[data-label]').forEach((e) => e.remove());
  clone
    .querySelectorAll(
      '.hit,.handle,[data-edit-handle],[data-helper-handle],[data-preview],[data-selection-highlight],[data-gtri-ghost],[data-marquee],#selectionLayer'
    )
    .forEach((e) => e.remove());
  // the model boundary's clip keeps labels inside the disk; the export has no such frame
  if (includeLabels !== false) flattenTextBoxes(clone, boxItems);
  for (const e of clone.querySelectorAll('[data-id]')) {
    const o = objectById(e.dataset.id);
    if (!o) continue;
    const paint =
      e.dataset.annotation === '1' || e.classList.contains('annotation')
        ? objectPaint({ style: 'measurement', override: o.override }, 'light')
        : objectPaint(o, 'light');
    if (e.dataset.override) e.setAttribute('data-override', e.dataset.override);
    if (e.hasAttribute('stroke') && e.getAttribute('stroke') !== 'none')
      e.setAttribute('stroke', paint.stroke);
    if (e.hasAttribute('stroke-width')) e.setAttribute('stroke-width', paint['stroke-width']);
    if (e.hasAttribute('stroke-dasharray'))
      e.setAttribute('stroke-dasharray', paint['stroke-dasharray']);
    const tilingRole = e.dataset.tilingFill;
    if (tilingRole) {
      const spec =
        tilingRole === 'first'
          ? tilingFirstFill(o, 'light', e.dataset.fillLineStyle || o.style || 'main')
          : tilingRole === 'second'
            ? tilingSecondFill(o, 'light')
            : null;
      if (e.hasAttribute('fill')) e.setAttribute('fill', spec ? spec.color : 'none');
      if (e.hasAttribute('fill-opacity')) e.setAttribute('fill-opacity', spec ? spec.opacity : 0);
    } else {
      if (
        e.hasAttribute('fill') &&
        e.getAttribute('fill') !== 'none' &&
        e.getAttribute('fill') !== 'var(--canvas)'
      )
        e.setAttribute('fill', e.classList.contains('poly-fill') ? paint.fill : paint.stroke);
      if (e.hasAttribute('fill-opacity'))
        e.setAttribute('fill-opacity', paint['fill-opacity'] ?? 0.09);
    }
    if (e.dataset.label) e.setAttribute('fill', paint.stroke);
    if (e.hasAttribute('font-size') && Number(paint.labelSize))
      e.setAttribute('font-size', paint.labelSize);
  }
  if (!exportPrefs.boundary) {
    const b = exportContentBox(),
      m = Math.max(0, Number(exportPrefs.svgMarginPx) || 0),
      x = b.x0 - m,
      y = b.y0 - m,
      w = b.x1 - b.x0 + 2 * m,
      h = b.y1 - b.y0 + 2 * m;
    clone.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.dataset.cropped = 'true';
  }
  if (background === 'white') {
    const [x, y, width, height] = clone.getAttribute('viewBox').split(/\s+/).map(Number),
      rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [name, value] of Object.entries({
      x,
      y,
      width,
      height,
      fill: '#ffffff',
      'data-export-background': '1',
    }))
      rect.setAttribute(name, String(value));
    const defs = clone.querySelector('defs');
    if (defs) defs.after(rect);
    else clone.prepend(rect);
  }
  clone.setAttribute('data-generator', HYPERFIG_VERSION_LABEL);
  const metadata = document.createElementNS('http://www.w3.org/2000/svg', 'metadata');
  metadata.textContent = 'Generated by ' + HYPERFIG_VERSION_LABEL;
  clone.prepend(metadata);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent =
    '.label{font:13px system-ui,sans-serif;paint-order:stroke;stroke:#fff;stroke-width:3px}' +
    (clone.querySelector('.textbox') ? texFontStyles() : '');
  clone.prepend(style);
  resolveExportCssColours(clone);
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' +
    HYPERFIG_VERSION_LABEL +
    ' -->\n' +
    new XMLSerializer().serializeToString(clone)
  );
}
const SVG_SCENE_NS = 'https://hyperfig.app/ns/scene/1',
  SVG_ELEMENT_NS = 'http://www.w3.org/2000/svg',
  XHTML_ELEMENT_NS = 'http://www.w3.org/1999/xhtml';
function exportEditableSVG() {
  const source = exportSVG();
  // Build metadata as XML, never as JSON-derived markup. Splitting a CDATA end
  // delimiter also preserves arbitrary text fields without producing markup.
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
    metadata = doc.createElementNS(SVG_ELEMENT_NS, 'metadata'),
    scene = doc.createElementNS(SVG_SCENE_NS, 'hyperfig:scene');
  scene.setAttribute('version', '1');
  const json = saveText();
  let offset = 0;
  while (true) {
    const end = json.indexOf(']]>', offset);
    if (end < 0) {
      scene.appendChild(doc.createCDATASection(json.slice(offset)));
      break;
    }
    // Keep the two closing brackets in this section and the greater-than sign
    // for the next, so no individual CDATA body contains its end delimiter.
    scene.appendChild(doc.createCDATASection(json.slice(offset, end + 2)));
    offset = end + 2;
  }
  metadata.appendChild(scene);
  const rootStart = source.indexOf('<svg'),
    insertAt = source.indexOf('>', rootStart) + 1;
  if (rootStart < 0 || insertAt <= 0) throw Error('Could not write editable SVG metadata');
  // Insert into the paper export verbatim, so its only difference is metadata.
  return (
    source.slice(0, insertAt) +
    new XMLSerializer().serializeToString(metadata) +
    source.slice(insertAt)
  );
}
function sceneTextFromEditableSVG(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (
    doc.querySelector('parsererror') ||
    doc.documentElement.localName !== 'svg' ||
    doc.documentElement.namespaceURI !== SVG_ELEMENT_NS
  )
    throw Error('Invalid SVG: expected a well-formed SVG document.');
  if (doc.doctype)
    throw Error('This SVG cannot be opened because it has a document type declaration.');
  const scenes = doc.getElementsByTagNameNS(SVG_SCENE_NS, 'scene');
  if (!scenes.length) throw Error('This SVG does not contain an editable HyperFig scene.');
  if (scenes.length !== 1 || scenes[0].getAttribute('version') !== '1')
    throw Error('This SVG does not contain exactly one supported HyperFig scene.');
  const scene = scenes[0],
    metadata = scene.parentElement;
  if (!metadata || metadata.localName !== 'metadata' || metadata.namespaceURI !== SVG_ELEMENT_NS)
    throw Error('The HyperFig scene must be inside an SVG metadata element.');
  const activeElements = new Set([
    'script',
    'foreignobject',
    'iframe',
    'object',
    'embed',
    'audio',
    'video',
    'link',
  ]);
  for (const element of doc.querySelectorAll('*')) {
    if (
      element.namespaceURI === XHTML_ELEMENT_NS ||
      activeElements.has(element.localName.toLowerCase())
    )
      throw Error('This SVG contains active or HTML content and cannot be opened.');
    for (const attribute of element.attributes) {
      const name = attribute.localName.toLowerCase(),
        value = attribute.value.replace(/\s/g, '').toLowerCase();
      if (
        name.startsWith('on') ||
        ((name === 'href' || name.endsWith(':href')) &&
          (value.startsWith('javascript:') || value.startsWith('data:text/html')))
      )
        throw Error('This SVG contains active or HTML content and cannot be opened.');
    }
  }
  // loadScene performs exactly the same JSON validation as File → Open on JSON.
  return scene.textContent;
}
async function openSceneText(text, name = '') {
  const isSVG =
    /\.svg$/i.test(name) || (!/\.json$/i.test(name) && /^(?:\s*<\?xml\b|\s*<svg\b)/i.test(text));
  const json = isSVG ? sceneTextFromEditableSVG(text) : text;
  if (state.dirty) {
    const choice = await Dialogs.askChoice({
      title: 'Open scene',
      message: 'Discard the current unsaved scene?',
      anchor: $('openBtn'),
      choices: [
        { id: 'discard', label: 'Discard scene', primary: true },
        { id: 'keep', label: 'Keep it', safe: true },
      ],
    });
    if (choice !== 'discard') return false;
  }
  loadScene(json);
  activeFileName = name || null;
  activeFileFormat = isSVG ? 'svg' : 'json';
  autosaveSuppressed = false;
  syncHeader();
  flushAutosave();
  return activeFileFormat;
}
async function exportPNG(scale = 1, background = 'transparent') {
  scale = Number(scale);
  if (![1, 2, 4].includes(scale)) throw Error('PNG scale must be 1, 2 or 4');
  if (!['transparent', 'white'].includes(background))
    throw Error('PNG background must be transparent or white');
  const source = exportSVG('transparent'),
    url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error('The SVG could not be rasterized as PNG'));
      image.src = url;
    });
    const dimensions = svgDimensionsFromExport(source),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(dimensions.width * scale));
    canvas.height = Math.max(1, Math.round(dimensions.height * scale));
    const ctx = canvas.getContext('2d');
    if (background === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG encoding failed'))), 'image/png')
    );
    return { blob, width: canvas.width, height: canvas.height, scale, background };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function svgDimensionsFromExport(source) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'),
    root = doc.documentElement,
    width = Number(root.getAttribute('width')),
    height = Number(root.getAttribute('height')),
    vb = (root.getAttribute('viewBox') || '0 0 1 1').split(/\s+/).map(Number);
  return {
    width: Number.isFinite(width) && width > 0 ? width : vb[2],
    height: Number.isFinite(height) && height > 0 ? height : vb[3],
  };
}
async function copySVGToClipboard() {
  const ok = await copyText(exportSVG());
  if (ok) passiveMessage('Copied SVG.');
  else message('SVG could not be copied', true);
  return ok;
}
async function transformDeflate(bytes, decompress = false) {
  const Ctor = decompress ? DecompressionStream : CompressionStream;
  if (
    (decompress && typeof DecompressionStream === 'undefined') ||
    (!decompress && typeof CompressionStream === 'undefined')
  )
    throw Error('This browser does not support deflate scene links.');
  const stream = new Blob([bytes]).stream().pipeThrough(new Ctor('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function base64url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function unbase64url(text) {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
async function shareSceneLink() {
  finishNudgeBurst();
  const encoded = base64url(await transformDeflate(new TextEncoder().encode(saveText()))),
    link = location.href.split('#')[0] + '#scene=' + encoded;
  const copied = await copyText(link);
  copied ? passiveMessage('Copied scene link.') : message('Scene link could not be copied.', true);
  return link;
}
async function openSharedScene() {
  if (!location.hash.startsWith('#scene=')) return false;
  try {
    if (state.objects.length) {
      const choice = await Dialogs.askChoice({
        title: 'Linked figure',
        message: 'Replace the current scene with the linked figure?',
        choices: [
          { id: 'replace', label: 'Replace scene', primary: true },
          { id: 'keep', label: 'Keep current scene', safe: true },
        ],
      });
      if (choice !== 'replace') {
        message('Shared scene not loaded.');
        return false;
      }
    }
    const data = unbase64url(location.hash.slice(7)),
      json = new TextDecoder().decode(await transformDeflate(data, true));
    loadScene(json);
    passiveMessage('Scene loaded from shared link.');
    return true;
  } catch (e) {
    message('Invalid shared scene link: ' + e.message, true);
    return false;
  }
}
const EXPORT_PREFS_KEY = 'hyperfig.exportOptions';
let exportPrefs = {
  boundary: appSettings.export.boundary,
  margin: appSettings.export.margin,
  svgMarginPx: appSettings.export.svgMarginPx,
  svgBackground: appSettings.export.svgBackground || 'transparent',
};
try {
  const saved = JSON.parse(localStorage.getItem(EXPORT_PREFS_KEY) || 'null');
  if (saved) exportPrefs = { ...exportPrefs, ...saved };
} catch (e) {}
function saveExportPrefs() {
  try {
    const saved = { ...exportPrefs };
    if (saved.svgBackground === 'transparent') delete saved.svgBackground;
    localStorage.setItem(EXPORT_PREFS_KEY, JSON.stringify(saved));
  } catch (e) {}
}
const TIKZ_PREFS_KEY = 'hyperfig.tikzExport';
let tikzPrefs = {
  output: appSettings.export.output,
  macros: appSettings.export.macros,
  size: appSettings.export.size,
  width: appSettings.export.width,
};
try {
  const saved = JSON.parse(localStorage.getItem(TIKZ_PREFS_KEY) || 'null');
  if (saved) tikzPrefs = { ...tikzPrefs, ...saved };
} catch (e) {}
function tikzOptions() {
  const options = {
    output: $('tikzOutput').value,
    macros: $('tikzMacros').value,
    size: $('tikzSize').value,
    width: $('tikzWidth').value,
    boundary: $('tikzBoundary').checked,
    margin: $('tikzMargin').value,
    svgMarginPx: exportPrefs.svgMarginPx,
  };
  tikzPrefs = { ...options };
  exportPrefs = { ...exportPrefs, boundary: options.boundary, margin: options.margin };
  $('exportBoundary').checked = exportPrefs.boundary;
  saveExportPrefs();
  try {
    localStorage.setItem(TIKZ_PREFS_KEY, JSON.stringify(tikzPrefs));
  } catch (e) {}
  return options;
}
function measurementTikZExportItems(options) {
  let items = exportItems(),
    scale = measurementTikZPlacementScale(options, items);
  for (let pass = 0; pass < 8; pass++) {
    items = withMeasurementTikZPlacements(scale, () => exportItems());
    if (options.size !== 'width') break;
    const next = measurementTikZPlacementScale(options, items);
    if (next === null || Math.abs(next - scale) < 0.001) break;
    scale = next;
  }
  return items;
}
function makeTikZSources(options) {
  const items = measurementTikZExportItems(options);
  return tikzExportSources(items, state.view.model, state.styles, {
    ...options,
    latex: currentLatex(),
  });
}
function applyGlobalExportDefaults() {
  tikzPrefs = {
    output: appSettings.export.output,
    macros: appSettings.export.macros,
    size: appSettings.export.size,
    width: appSettings.export.width,
  };
  exportPrefs = {
    ...exportPrefs,
    boundary: appSettings.export.boundary,
    margin: appSettings.export.margin,
    svgMarginPx: appSettings.export.svgMarginPx,
    svgBackground: appSettings.export.svgBackground || 'transparent',
  };
  $('svgBackground').value = exportPrefs.svgBackground;
  saveExportPrefs();
  try {
    localStorage.setItem(TIKZ_PREFS_KEY, JSON.stringify(tikzPrefs));
  } catch (e) {}
}
function syncTikzOptions() {
  $('tikzWidth').disabled = $('tikzSize').value !== 'width';
  $('tikzMargin').disabled = $('tikzBoundary').checked;
}
function openTikZExport() {
  const d = $('tikzExportDialog');
  if (d.open) return;
  for (const k of ['output', 'macros', 'size'])
    if (['standalone', 'picture', 'inline', 'sty', 'natural', 'width'].includes(tikzPrefs[k]))
      $('tikz' + k[0].toUpperCase() + k.slice(1)).value = tikzPrefs[k];
  $('tikzWidth').value = tikzPrefs.width || '0.6\\textwidth';
  $('tikzBoundary').checked = exportPrefs.boundary;
  $('tikzMargin').value = exportPrefs.margin || '2mm';
  syncTikzOptions();
  d.showModal();
  $('tikzOutput').focus();
}
function downloadTikZ() {
  try {
    const result = makeTikZSources(tikzOptions());
    io.saveText('hyperfig-figure.tex', result.tex, 'text/x-tex');
    if (result.sty) io.saveText('hyperfig.sty', result.sty, 'text/x-tex');
    $('tikzExportDialog').close();
    passiveMessage(result.sty ? 'Downloaded TikZ and hyperfig.sty.' : 'Downloaded TikZ.');
  } catch (e) {
    message(e.message, true);
  }
}
async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {}
  const area = document.createElement('textarea');
  area.value = text;
  area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  ($('tikzExportDialog').open ? $('tikzExportForm') : document.body).appendChild(area);
  area.focus();
  area.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (e) {}
  area.remove();
  return copied;
}
async function copyTikZ() {
  try {
    const options = tikzOptions(),
      result = makeTikZSources(options),
      text = result.sty ? makeTikZSources({ ...options, output: 'picture' }).tex : result.tex,
      copied = await copyText(text);
    copied
      ? passiveMessage(result.sty ? 'Copied TikZ picture.' : 'Copied TikZ source.')
      : message('Clipboard copy failed.', true);
  } catch (e) {
    message(e.message, true);
  }
}
function printFigure() {
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position:fixed;left:-100000px;top:0;width:273mm;height:186mm;border:0;visibility:hidden';
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      setTimeout(() => frame.remove(), 1000);
    }
  };
  document.body.appendChild(frame);
  frame.srcdoc =
    '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}svg{display:block;width:auto;height:auto;max-width:100%;max-height:186mm;break-inside:avoid;page-break-inside:avoid}@page{size:A4 landscape;margin:12mm}</style>' +
    exportSVG();
}
