// Build the public surface metadata from the sanitized, deduplicated working list.
import fs from 'node:fs';
const input = process.argv[2] || '.scratch/triangle/distinct_surfaces.json';
const output = process.argv[3] || 'src/shared/triangle-surfaces-data.js';
const data = JSON.parse(fs.readFileSync(input, 'utf8')).map((a) => ({
  label: a.label,
  genus: a.genus,
  order: a.order,
  signature: a.signature,
  relators: a.relators,
  aliases: a.aliases || [a.label],
  ...(a.triangleAliases ? { triangleAliases: a.triangleAliases } : {}),
  ...(a.name ? { name: a.name } : {}),
  systole: a.systole,
}));
const credit =
  '// Internal finite triangle-group data (credited in README and offline documentation).\n// Duplicate actions were removed offline. Only one systole per surface is embedded.\n';
fs.writeFileSync(
  output,
  credit + 'const TRIANGLE_SURFACE_DATA=' + JSON.stringify(data, null, 1) + ';\n'
);
console.log(JSON.stringify({ output, records: data.length, bytes: fs.statSync(output).size }));
