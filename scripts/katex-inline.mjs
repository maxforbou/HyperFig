// One offline KaTeX 0.16.25 source, expanded into both generated applications.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const KATEX_SOURCE = 'src/shared/katex-0.16.25.html';
export const KATEX_BEGIN = '<!-- GENERATED KATEX INLINE -->';
export const KATEX_END = '<!-- END GENERATED KATEX INLINE -->';
export const LABELS_SOURCE = 'src/shared/katex-figure-labels.js';
export const LABELS_BEGIN = '// ==== KATEX FIGURE LABELS (shared) ====';
export const LABELS_END = '// ==== END KATEX FIGURE LABELS (shared) ====';

export function count(text, fragment) {
  let total = 0,
    at = 0;
  while ((at = text.indexOf(fragment, at)) >= 0) {
    total++;
    at += fragment.length;
  }
  return total;
}
export function source(relative) {
  const text = fs.readFileSync(path.join(root, relative), 'utf8');
  if (!text) throw Error('Empty generated include: ' + relative);
  return text;
}
export function expandMarked(html, file, begin, end, content) {
  const a = html.indexOf(begin),
    b = html.indexOf(end);
  if (a < 0 || b < a || count(html, begin) !== 1 || count(html, end) !== 1)
    throw Error(`${file}: missing, duplicated or reversed include markers: ${begin}`);
  const body =
    content.includes(begin) && content.includes(end)
      ? content.replace(/\n$/, '')
      : begin + '\n' + content + '\n' + end;
  return html.slice(0, a) + body + html.slice(b + end.length);
}
export function expandKatex(html, file) {
  return expandMarked(html, file, KATEX_BEGIN, KATEX_END, source(KATEX_SOURCE));
}
export function expandLabelHelpers(html, file) {
  return expandMarked(html, file, LABELS_BEGIN, LABELS_END, source(LABELS_SOURCE));
}
export function validateKatex(html, file) {
  if (html.lastIndexOf('<script>') < html.lastIndexOf(KATEX_END))
    throw Error(`${file}: the KaTeX HTML include must precede the application script`);
  for (const marker of [
    KATEX_BEGIN,
    KATEX_END,
    '<style id="katex-css">',
    '<style id="katex-style">',
    '<script id="katex-script">',
  ])
    if (count(html, marker) !== 1)
      throw Error(`${file}: KaTeX include must occur exactly once: ${marker}`);
  const payload = source(KATEX_SOURCE);
  if (count(payload, 'data:font/woff2') !== 20)
    throw Error('Canonical KaTeX source must retain all 20 WOFF2 fonts');
  if (count(payload, 'KaTeX 0.16.25') !== 1 || !payload.includes('The MIT License (MIT)'))
    throw Error('Canonical KaTeX version/licence notice is missing');
}
export function validateLabels(html, file) {
  for (const marker of [LABELS_BEGIN, LABELS_END])
    if (count(html, marker) !== 1)
      throw Error(`${file}: shared KaTeX label helper must occur exactly once`);
}
