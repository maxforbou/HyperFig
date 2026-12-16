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

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.join(root, 'hypertrig.html');
const regions = [
  ['src/shared/gtri-engine.js', '// ==== GTRI ENGINE (pure) ====', '// ==== END GTRI ENGINE ===='],
  [
    'src/shared/gtri-diagram.js',
    '// ==== GTRI DIAGRAM (shared) ====',
    '// ==== END GTRI DIAGRAM (shared) ====',
  ],
  [
    'src/shared/gtri-symbolic.js',
    '// ==== BEGIN SYMBOLIC FORMULAS (HyperTrig only) ====',
    '// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
  ],
];
export function assembleHyperTrig(current = fs.readFileSync(file, 'utf8')) {
  let html = expandKatex(current, 'HyperTrig');
  html = expandLabelHelpers(html, 'HyperTrig');
  for (const [relative, begin, end] of regions) {
    html = expandMarked(html, 'HyperTrig', begin, end, source(relative));
    if (count(html, begin) !== 1 || count(html, end) !== 1)
      throw Error(`HyperTrig: ${relative} must be embedded exactly once`);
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
  if (!check) {
    const temp = file + '.' + process.pid + '.tmp';
    try {
      fs.writeFileSync(temp, updated, { flag: 'wx' });
      fs.renameSync(temp, file);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
  console.log(
    JSON.stringify({
      ok: true,
      mode: check ? 'check' : 'write',
      bytes: Buffer.byteLength(updated),
      shared: [KATEX_SOURCE, LABELS_SOURCE, ...regions.map((r) => r[0])],
    })
  );
}
