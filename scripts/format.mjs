import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const prettier = await import('prettier');

const check = process.argv.slice(2).includes('--check');
if (process.argv.slice(2).some((argument) => argument !== '--check')) {
  throw new Error('Usage: node scripts/format.mjs [--check]');
}

function filesUnder(relative) {
  const base = path.join(root, relative);
  return fs
    .readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
}

const files = [
  ...filesUnder('src'),
  ...filesUnder('scripts'),
  ...fs.readdirSync(path.join(root, 'scripts'))
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => path.join('scripts', name)),
  'test.mjs',
].filter((file) => !file.endsWith('triangle-surfaces-data.js')).sort();

function generatedRegions(source) {
  const regions = [];
  const groups = [
    ['<!-- GENERATED BUTTON ICON', '<!-- END GENERATED BUTTON ICON'],
    ['/* BEGIN GENERATED HYPERBOLIC ICONS */', '/* END GENERATED HYPERBOLIC ICONS */'],
  ];
  for (const [begin, end] of groups) {
    let from = 0;
    while (true) {
      const start = source.indexOf(begin, from);
      if (start < 0) break;
      const stop = source.indexOf(end, start);
      if (stop < 0) throw new Error(`Generated region has no end marker: ${begin}`);
      regions.push({ start, stop: stop + end.length, beginMarker: source.slice(start, start + begin.length), endMarker: source.slice(stop - end.length, stop) });
      from = stop + end.length;
    }
  }
  return regions;
}

function restoreGenerated(source, original) {
  const regions = generatedRegions(original).reverse();
  let formatted = source;
  for (const [index, region] of regions.entries()) {
    const token = `__HYPERFIG_GENERATED_${index}__`;
    formatted = formatted.slice(0, region.start) + token + formatted.slice(region.stop);
  }
  for (const [index, region] of regions.entries()) {
    const token = `__HYPERFIG_GENERATED_${index}__`;
    formatted = formatted.replace(token, original.slice(region.start, region.stop));
  }
  return formatted;
}
async function main() {
  const changed = [];
  for (const file of files) {
    const target = path.join(root, file);
    const before = fs.readFileSync(target, 'utf8');
    const config = (await prettier.resolveConfig(target)) || {};
    let after = await prettier.format(before, { ...config, filepath: target });
    after = restoreGenerated(after, before);
    if (after === before) continue;
    changed.push(file);
    if (!check) {
      const temporary = `${target}.${process.pid}.format-tmp`;
      fs.writeFileSync(temporary, after, { flag: 'wx' });
      fs.renameSync(temporary, target);
    }
  }
  console.log(JSON.stringify({ check, files: files.length, changed }, null, 2));
  if (check && changed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
