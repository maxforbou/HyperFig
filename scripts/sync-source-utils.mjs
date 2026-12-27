// Utilities for source-owned HyperFig and HyperTrig.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { count, writeAtomicFile } from './lib/text-utils.mjs';

export { count } from './lib/text-utils.mjs';

export const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const checkRequested = () => process.argv.includes('--check');
export function sourceText(relative) {
  return fs.readFileSync(path.join(repoRoot, relative), 'utf8');
}
export function build(check = checkRequested()) {
  const result = spawnSync(
    process.execPath,
    [path.join(repoRoot, 'scripts/build-hyperfig.mjs'), ...(check ? ['--check'] : [])],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (result.status !== 0)
    throw Error((result.stderr || result.stdout || 'HyperFig build failed').trim());
  return JSON.parse(result.stdout);
}
export function syncHyperFig(label, sources, extra = {}) {
  for (const relative of sources) {
    const text = sourceText(relative);
    if (!text.length) throw Error('Empty canonical source: ' + relative);
  }
  const report = build();
  console.log(
    JSON.stringify({
      [checkRequested() ? 'checked' : 'assembled']: label,
      sources,
      ...extra,
      ...report,
    })
  );
}
export function exactlyOnce(text, marker, file) {
  if (count(text, marker) !== 1) throw Error(`${file}: expected exactly one ${marker}`);
}
export function replaceMarkedBlock(html, file, begin, end, block, insertAfterEnd = null) {
  const a = html.indexOf(begin),
    b = html.indexOf(end);
  if (a >= 0 || b >= 0) {
    if (a < 0 || b < 0 || count(html, begin) !== 1 || count(html, end) !== 1 || b < a)
      throw Error(`${file}: incomplete, duplicate or reversed shared-block markers`);
    return html.slice(0, a) + block + html.slice(b + end.length);
  }
  if (!insertAfterEnd) throw Error(`${file}: shared block markers missing: ${begin}`);
  exactlyOnce(html, insertAfterEnd, file);
  return html.replace(insertAfterEnd, insertAfterEnd + '\n' + block);
}
export function writeAtomic(relative, text) {
  writeAtomicFile(
    path.join(repoRoot, relative),
    text,
    path.join(repoRoot, `${path.basename(relative)}.${process.pid}.tmp`)
  );
}
export function syncHypertrig(updated, check = checkRequested()) {
  const relative = 'hypertrig.html',
    current = sourceText(relative);
  if (updated !== current) {
    if (check)
      throw Error(
        'hypertrig.html: shared block is out of sync; rerun the corresponding sync script without --check'
      );
    writeAtomic(relative, updated);
  }
  const result = spawnSync(
    process.execPath,
    [path.join(repoRoot, 'scripts/build-hypertrig.mjs'), ...(check ? ['--check'] : [])],
    { cwd: repoRoot, encoding: 'utf8' }
  );
  if (result.status !== 0)
    throw Error((result.stderr || result.stdout || 'HyperTrig build failed').trim());
  const assembled = sourceText(relative);
  if (assembled !== updated)
    throw Error('HyperTrig manifest assembly does not reproduce the synchronized shared block');
  console.log(result.stdout.trim());
}
export function syncStandalone(label, relative, begin, end, block, insertAfterEnd = null) {
  const check = checkRequested(),
    relatives = Array.isArray(relative) ? relative : [relative];
  for (const file of relatives) {
    const engine = sourceText(file);
    if (!engine.length) throw Error('Empty canonical source: ' + file);
  }
  exactlyOnce(block, begin, relatives.join(', '));
  exactlyOnce(block, end, relatives.join(', '));
  const html = sourceText('hypertrig.html'),
    updated = replaceMarkedBlock(html, 'hypertrig.html', begin, end, block, insertAfterEnd);
  syncHypertrig(updated, check);
  syncHyperFig(label, relatives);
}
import { appRecords } from '../src/hyperfig/manifest.mjs';
const manifestPaths = new Set(appRecords.map((record) => record.path));
for (const required of [
  'src/shared/gtri-engine-core.js',
  'src/shared/gtri-engine-solve.js',
  'src/shared/gtri-engine-identities.js',
  'src/shared/gtri-engine-state.js',
  'src/shared/gtri-diagram-figures.js',
  'src/shared/gtri-diagram-boxes.js',
  'src/shared/gtri-diagram-unbounded.js',
  'src/shared/gtri-diagram.js',
  'src/shared/gtri-diagram-svg.js',
  'src/shared/triangle-surfaces-data.js',
  'src/shared/triangle-surfaces-engine.js',
  'src/shared/group-domain.js',
  'src/shared/group-action.js',
])
  if (!manifestPaths.has(required))
    throw Error('Canonical source is absent from the HyperFig manifest: ' + required);
