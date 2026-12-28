import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  cwd: path.dirname(path.dirname(fileURLToPath(import.meta.url))),
  encoding: 'utf8',
}).trim();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const budget = JSON.parse(read('scripts/budgets.json'));
const allowlist = budget.allowlist || {};
const exempt = new Set(
  Array.isArray(budget.exempt) ? budget.exempt : Object.keys(budget.exempt || {})
);
const failures = [];
const files = execFileSync(
  'git',
  ['ls-files', '-z', '--', 'src', 'scripts', 'test.mjs', 'hypertrig.test.mjs', 'tests'],
  {
    cwd: root,
    encoding: 'utf8',
  }
)
  .split('\0')
  .filter(Boolean);
const sources = files.filter((file) => /\.(?:js|mjs|css|html)$/.test(file));
const lines = (file) => read(file).split('\n').length - 1;
for (const file of sources) {
  const count = lines(file);
  if (allowlist[file] !== undefined) {
    if (count > allowlist[file])
      failures.push(
        `ALLOWLIST: ${file} is ${count} lines, above its ratchet ${allowlist[file]}; split it, do not raise the entry.`
      );
    if (count < allowlist[file])
      failures.push(
        `ALLOWLIST: ${file} is ${count} lines, below its ratchet ${allowlist[file]}; lower the entry to ${count}.`
      );
    if (count <= 1000)
      failures.push(
        `ALLOWLIST: ${file} is at or below 1,000 lines; remove the entry because the split is done.`
      );
  } else if (!exempt.has(file) && count > 1000) {
    failures.push(
      `BUDGET: ${file} is ${count} lines and is neither allowlisted nor exempt; split it or add a justified exemption.`
    );
  }
}
for (const file of sources.filter((file) => file.startsWith('src/'))) {
  const native = /\b(?:prompt|confirm|alert)\s*\(/.exec(read(file));
  if (native)
    failures.push(
      `NATIVE DIALOG: ${file} uses ${native[0].trim()} Use the shared in-app Dialogs component instead.`
    );
}
const topLevel = new Map();
for (const [file, source] of sources.map((file) => [file, read(file)])) {
  const names = [...source.matchAll(/^function\s+([\w$]+)\s*\(/gm)].map((match) => match[1]);
  for (const name of file.startsWith('src/hyperfig/app/') ? names : []) {
    if (topLevel.has(name))
      failures.push(
        `DUPLICATE: top-level function ${name} is declared in both ${topLevel.get(name)} and ${file}.`
      );
    else topLevel.set(name, file);
  }
  const internal = file.startsWith('src/shared/')
    ? [...source.matchAll(/^  function\s+([\w$]+)\s*\(/gm)].map((match) => match[1])
    : [];
  const internalDuplicates = (file.startsWith('src/shared/') ? internal : []).filter(
    (name, index) => internal.indexOf(name) !== index
  );
  if (internalDuplicates.length)
    failures.push(
      `DUPLICATE: IIFE function ${[...new Set(internalDuplicates)].join(', ')} is declared more than once in ${file}.`
    );
}
const sleepCounts = { 'test.mjs': 0, 'hypertrig.test.mjs': 0 };
for (const file of files.filter(
  (file) =>
    file === 'test.mjs' ||
    file === 'hypertrig.test.mjs' ||
    (file.startsWith('tests/') && file.endsWith('.mjs'))
)) {
  const source = read(file),
    key = file === 'hypertrig.test.mjs' ? file : 'test.mjs',
    count =
      (source.match(/waitForTimeout\s*\(/g) || []).length +
      (source.match(/new Promise\([^)]*setTimeout/g) || []).length;
  sleepCounts[key] += count;
  if (sleepCounts[key] > (budget.waitForTimeout?.[key] ?? 0))
    failures.push(
      `RATCHET: ${key} has ${sleepCounts[key]} fixed sleeps, above its ratchet ${budget.waitForTimeout?.[key] ?? 0}; use state waits instead.`
    );
}
let baseText = null;
const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
  cwd: root,
  encoding: 'utf8',
}).trim();
const baseRef = process.env.HYPERFIG_BASE || (branch === 'main' ? 'origin/main~1' : 'origin/main');
try {
  baseText = execFileSync('git', ['show', `${baseRef}:scripts/budgets.json`], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
} catch {}
if (baseText) {
  const base = JSON.parse(baseText),
    oldAllowlist = base.allowlist || {};
  for (const [file, count] of Object.entries(allowlist)) {
    // HyperTrig was added after the older baseline used by branch CI. Existing
    // entries keep their ratchets; a new file uses its current values as its baseline.
    if (!(file in oldAllowlist)) {
      if (file !== 'hypertrig.test.mjs')
        failures.push(`RATCHET: new allowlist key ${file} is not in ${baseRef}; remove it.`);
    } else if (count > oldAllowlist[file])
      failures.push(
        `RATCHET: ${file} was raised from ${oldAllowlist[file]} to ${count}; lower it instead.`
      );
  }
  for (const [file, count] of Object.entries(sleepCounts)) {
    const old = base.waitForTimeout?.[file] ?? count;
    if (count > old)
      failures.push(
        `RATCHET: fixed sleeps in ${file} rose from ${old} to ${count}; use state waits instead.`
      );
  }
}
for (const file of Object.keys(allowlist))
  if (!sources.includes(file)) failures.push(`ALLOWLIST: entry ${file} names a missing file.`);
if (failures.length) {
  for (const failure of failures) {
    console.error(failure);
    if (process.env.GITHUB_ACTIONS)
      console.error(
        `::error title=HyperFig budgets::${failure.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`
      );
  }
  process.exitCode = 1;
} else {
  console.log(
    JSON.stringify({ ok: true, files: sources.length, waitForTimeout: sleepCounts, duplicates: 0 })
  );
}
