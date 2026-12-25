// Refresh HyperTrig's generated shared regions inside its standalone page.
// Usage: node scripts/build-hypertrig.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  count,
  source,
  expandMarked,
  expandKatex,
  expandLabelHelpers,
  validateKatex,
  validateLabels,
  KATEX_SOURCE,
  LABELS_SOURCE,
} from './katex-inline.mjs';
import { writeAtomicFile } from './lib/text-utils.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.join(root, 'hypertrig.html');
export const regions = [
  [
    [
      'src/shared/gtri-engine-core.js',
      'src/shared/gtri-engine-solve.js',
      'src/shared/gtri-engine-identities.js',
      'src/shared/gtri-engine-state.js',
    ],
    '// ==== GTRI ENGINE (pure) ====',
    '// ==== END GTRI ENGINE ====',
  ],
  [
    [
      'src/shared/gtri-diagram-figures.js',
      'src/shared/gtri-diagram-boxes.js',
      'src/shared/gtri-diagram-unbounded.js',
      'src/shared/gtri-diagram.js',
      'src/shared/gtri-diagram-svg.js',
    ],
    '// ==== GTRI DIAGRAM (shared) ====',
    '// ==== END GTRI DIAGRAM (shared) ====',
  ],
  [
    [
      'src/hypertrig/gtri-symbolic-algebra.js',
      'src/hypertrig/gtri-symbolic-tex.js',
      'src/hypertrig/gtri-symbolic-laws.js',
    ],
    '// ==== BEGIN GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
    '// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
  ],
];
export function assembleHyperTrig(current = fs.readFileSync(file, 'utf8')) {
  let html = expandKatex(current, 'HyperTrig');
  html = expandLabelHelpers(html, 'HyperTrig');
  for (const [relatives, begin, end] of regions) {
    html = expandMarked(
      html,
      'HyperTrig',
      begin,
      end,
      relatives.map((relative) => source(relative)).join('')
    );
    if (count(html, begin) !== 1 || count(html, end) !== 1)
      throw Error(`HyperTrig: ${relatives.join(', ')} must be embedded exactly once`);
  }
  validateKatex(html, 'generated HyperTrig');
  validateLabels(html, 'generated HyperTrig');
  if (!html.endsWith('</script></body></html>\n')) throw Error('HyperTrig closing bytes changed');
  return html;
}
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--check') || args.length > 1)
    throw Error('Usage: node scripts/build-hypertrig.mjs [--check]');
  const check = args.includes('--check'),
    current = fs.readFileSync(file, 'utf8'),
    updated = assembleHyperTrig(current);
  if (check && updated !== current)
    throw Error('Generated HyperTrig shared regions differ; run node scripts/build-hypertrig.mjs');
  if (!check) writeAtomicFile(file, updated);
  console.log(
    JSON.stringify({
      ok: true,
      mode: check ? 'check' : 'write',
      bytes: Buffer.byteLength(updated),
      shared: [KATEX_SOURCE, LABELS_SOURCE, ...regions.flatMap((r) => r[0])],
    })
  );
}
