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
  ...fs
    .readdirSync(path.join(root, 'scripts'))
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => path.join('scripts', name)),
  'test.mjs',
  'hypertrig.test.mjs',
  'src/hyperfig/manifest.mjs',
]
  .filter((file) => !file.endsWith('triangle-surfaces-data.js'))
  .sort();

function generatedRegions(source, owner) {
  // Only this manifest-owned source contains actual generated icon spans.
  // Generators and tests contain marker literals that must not be intercepted.
  if (owner.split(path.sep).join('/') !== 'src/hyperfig/app/11-tools.js') return [];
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
      const button = begin.startsWith('<!-- GENERATED BUTTON ICON')
        ? /^<!-- GENERATED BUTTON ICON (\w+) -->/.exec(source.slice(start))
        : null;
      if (begin.startsWith('<!-- GENERATED BUTTON ICON') && !button) {
        from = start + begin.length;
        continue;
      }
      const actualEnd = button ? `<!-- END GENERATED BUTTON ICON ${button[1]} -->` : end;
      const stop = source.indexOf(actualEnd, start);
      if (stop < 0) throw new Error(`Generated region has no end marker: ${begin}`);
      regions.push({ start, stop: stop + actualEnd.length });
      from = stop + actualEnd.length;
    }
  }
  return regions;
}

function protectGenerated(source, owner) {
  const regions = generatedRegions(source, owner).sort((a, b) => b.start - a.start);
  const replacements = [];
  let protectedSource = source;
  for (const [index, region] of regions.entries()) {
    const token = `__HYPERFIG_GENERATED_${index}__`;
    const placeholder = `const ${token} = null;`;
    replacements.push({ placeholder, body: source.slice(region.start, region.stop) });
    protectedSource =
      protectedSource.slice(0, region.start) + placeholder + protectedSource.slice(region.stop);
  }
  return { protectedSource, replacements };
}
function restoreGenerated(source, replacements) {
  let restored = source;
  for (const { placeholder, body } of replacements) {
    const parts = restored.split(placeholder);
    if (parts.length !== 2)
      throw new Error(`Generated placeholder was not preserved: ${placeholder}`);
    restored = parts.join(body);
  }
  return restored;
}
async function main() {
  const changed = [];
  for (const file of files) {
    const target = path.join(root, file);
    const before = fs.readFileSync(target, 'utf8');
    const config = (await prettier.resolveConfig(target)) || {};
    const { protectedSource, replacements } = protectGenerated(before, file);
    let after = await prettier.format(protectedSource, { ...config, filepath: target });
    after = restoreGenerated(after, replacements);
    await prettier.__debug.parse(after, { parser: 'babel', filepath: target });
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
