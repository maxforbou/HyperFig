// Utilities for source-owned HyperFig and the still-standalone HyperTrig page.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
export function count(text, needle) {
  let n = 0,
    at = 0;
  if (!needle) throw Error('Empty sync marker');
  while ((at = text.indexOf(needle, at)) >= 0) {
    n++;
    at += needle.length;
  }
  return n;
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
  const target = path.join(repoRoot, relative),
    temp = path.join(repoRoot, `${path.basename(relative)}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(temp, text, { flag: 'wx' });
    fs.renameSync(temp, target);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
export function syncHypertrig(updated, check = checkRequested()) {
  const relative = 'hypertrig.html',
    current = sourceText(relative);
  if (updated === current) {
    console.log('hypertrig.html: shared block current');
    return;
  }
  if (check)
    throw Error(
      'hypertrig.html: shared block is out of sync; rerun the corresponding sync script without --check'
    );
  writeAtomic(relative, updated);
  console.log('hypertrig.html: shared block updated');
}
export function syncStandalone(label, relative, begin, end, block, insertAfterEnd = null) {
  const check = checkRequested(),
    engine = sourceText(relative);
  if (!engine.length) throw Error('Empty canonical source: ' + relative);
  exactlyOnce(block, begin, relative);
  exactlyOnce(block, end, relative);
  const html = sourceText('hypertrig.html'),
    updated = replaceMarkedBlock(html, 'hypertrig.html', begin, end, block, insertAfterEnd);
  syncHypertrig(updated, check);
  syncHyperFig(label, [relative]);
}
import { appRecords } from '../src/hyperfig/manifest.mjs';
const manifestPaths = new Set(appRecords.map((record) => record.path));
for (const required of [
  'src/shared/gtri-engine.js',
  'src/shared/gtri-diagram.js',
  'src/shared/triangle-surfaces-data.js',
  'src/shared/triangle-surfaces-engine.js',
  'src/shared/group-domain.js',
  'src/shared/group-action.js',
])
  if (!manifestPaths.has(required))
    throw Error('Canonical source is absent from the HyperFig manifest: ' + required);
