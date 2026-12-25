import fs from 'node:fs';
import crypto from 'node:crypto';

const input = process.argv[2] || 'hyperfig.html';
const html = fs.readFileSync(input, 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
const source = scripts.length ? scripts.at(-1)[1] : html;
let parsers;
try {
  ({ parsers } = await import('../node_modules/prettier/plugins/babel.mjs'));
} catch (error) {
  throw Error('Run npm ci before scripts/declaration-set.mjs: ' + error.message);
}
const ast = parsers.babel.parse(source, { sourceType: 'script' });
const normalized = (node) => source.slice(node.start, node.end).replace(/\s+/g, ' ').trim();
const hash = (node) => crypto.createHash('sha256').update(normalized(node)).digest('hex');
const patternName = (pattern) => {
  if (pattern.type === 'Identifier') return pattern.name;
  return source.slice(pattern.start, pattern.end).replace(/\s+/g, ' ').trim();
};
const declarations = [],
  statements = [];
for (const node of ast.program.body) {
  if (node.type === 'VariableDeclaration') {
    declarations.push({
      name: node.declarations.map((declaration) => patternName(declaration.id)).join(','),
      kind: node.kind,
      hash: hash(node),
    });
  } else if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
    declarations.push({
      name: node.id ? node.id.name : '(anonymous)',
      kind: node.type === 'FunctionDeclaration' ? 'function' : 'class',
      hash: hash(node),
    });
  } else {
    statements.push({ type: node.type, hash: hash(node) });
  }
}
console.log(JSON.stringify({ declarations, statements }, null, 2) + '\n');
