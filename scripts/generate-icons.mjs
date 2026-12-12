// Apply owner-drawn icons to their source-owned spans, then rebuild HyperFig.
// Drawings live only in scripts/icons.py and scripts/icons.json; never edit them here.
// Usage: node scripts/generate-icons.mjs [--check]
import { appRecords } from '../src/hyperfig/manifest.mjs';
import {
  sourceText,
  syncHyperFig,
  replaceMarkedBlock,
  exactlyOnce,
  writeAtomic,
} from './sync-source-utils.mjs';

const toolSource = 'src/hyperfig/app/11-tools.js',
  templateSource = 'src/hyperfig/template/prefix.html';
if (!appRecords.some((record) => record.path === toolSource))
  throw Error('Tool/icon source is absent from the HyperFig manifest');
const files = [toolSource, templateSource],
  original = Object.fromEntries(files.map((file) => [file, sourceText(file)])),
  output = { ...original };
const { icons, models, buttons = {} } = JSON.parse(sourceText('scripts/icons.json'));
const start = original[toolSource].indexOf('const TOOLS = [');
if (start < 0) throw Error(toolSource + ': missing const TOOLS=[');
const end = original[toolSource].indexOf('];', start);
if (end < 0) throw Error(toolSource + ': unterminated TOOLS declaration');
const tools = new Set(
  [...original[toolSource].slice(start, end).matchAll(/\['(\w+)',/g)].map((match) => match[1])
);
const marker = {
  hyperBegin: '/* BEGIN GENERATED HYPERBOLIC ICONS */',
  hyperEnd: '/* END GENERATED HYPERBOLIC ICONS */',
  buttonBegin: (id) => `<!-- GENERATED BUTTON ICON ${id} -->`,
  buttonEnd: (id) => `<!-- END GENERATED BUTTON ICON ${id} -->`,
  modelBegin: (id) => `<!-- GENERATED MODEL ICON ${id} -->`,
  modelEnd: (id) => `<!-- END GENERATED MODEL ICON ${id} -->`,
};
function replaceOwned(begin, end, replacement) {
  if (files.filter((file) => output[file].includes(begin)).length !== 1)
    throw Error('Icon start marker must have exactly one owning source: ' + begin);
  const owner = files.find((file) => output[file].includes(begin));
  output[owner] = replaceMarkedBlock(output[owner], owner, begin, end, replacement);
  exactlyOnce(output[owner], begin, owner);
  exactlyOnce(output[owner], end, owner);
}
const hyperBlock =
  marker.hyperBegin +
  '\nconst GENERATED_ICONS={\n' +
  Object.entries(icons)
    .filter(([key]) => tools.has(key) || key === 'tessellation')
    .map(([key, value]) => ` ${key}:${JSON.stringify(value)}`)
    .join(',\n') +
  '\n};\n' +
  marker.hyperEnd;
replaceOwned(marker.hyperBegin, marker.hyperEnd, hyperBlock);
for (const [name, body] of Object.entries(buttons))
  replaceOwned(
    marker.buttonBegin(name),
    marker.buttonEnd(name),
    marker.buttonBegin(name) + body + marker.buttonEnd(name)
  );
for (const [name, body] of Object.entries(models))
  replaceOwned(
    marker.modelBegin(name),
    marker.modelEnd(name),
    marker.modelBegin(name) + body + marker.modelEnd(name)
  );
const check = process.argv.includes('--check'),
  stale = files.filter((file) => output[file] !== original[file]);
if (stale.length) {
  if (check)
    throw Error(
      `${stale.join(', ')}: icons are stale; run node scripts/generate-icons.mjs (or python scripts/icons.py)`
    );
  for (const file of stale) writeAtomic(file, output[file]);
}
const count = Object.keys(icons).filter((key) => tools.has(key) || key === 'tessellation').length;
syncHyperFig('Toolbar/model icons', [toolSource, templateSource]);
console.log(
  JSON.stringify({ ok: true, icons: count, models: Object.keys(models).length, changed: stale })
);
