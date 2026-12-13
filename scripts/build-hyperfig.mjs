// Assemble the classic inline HyperFig script and its single-file HTML template.
// Usage: node scripts/build-hyperfig.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { appRecords, templateRecords, requiredSpans } from '../src/hyperfig/manifest.mjs';
import { expandKatex, validateKatex, validateLabels } from './katex-inline.mjs';

const defaultRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outputName = path.join('hyperfig.html');
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const utf8 = (data) =>
  Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.from(data).toString('utf8');
function count(text, needle) {
  if (!needle) throw Error('A required marker is empty');
  let n = 0,
    at = 0;
  while ((at = text.indexOf(needle, at)) >= 0) {
    n++;
    at += needle.length;
  }
  return n;
}
function sourcePath(root, relative, owner) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative))
    throw Error(`${owner}: invalid repository-relative source path`);
  const base = path.resolve(root),
    target = path.resolve(base, relative);
  if (target !== base && !target.startsWith(base + path.sep))
    throw Error(`${owner}: source escapes the repository: ${relative}`);
  return target;
}
function validateWrapper(record) {
  if (record.syntax !== undefined && record.syntax !== 'javascript')
    throw Error(`${record.id}: unsupported syntax ${record.syntax}`);
  for (const key of ['before', 'after']) {
    const value = record[key] || '';
    if (typeof value !== 'string') throw Error(`${record.id}: ${key} must be a string`);
    for (const line of value.split('\n'))
      if (line.trim() && !line.trim().startsWith('//'))
        throw Error(
          `${record.id}: ${key} may contain only original whitespace and line-comment sentinels`
        );
  }
}
function readRecord(root, record, kind) {
  if (!record || typeof record.id !== 'string' || !record.id)
    throw Error(`Missing ${kind} record id`);
  validateWrapper(record);
  const target = sourcePath(root, record.path, record.id);
  let source;
  try {
    source = fs.readFileSync(target);
  } catch (error) {
    throw Error(`${record.id}: cannot read ${record.path}: ${error.message}`);
  }
  if (!source.length) throw Error(`${record.id}: empty source ${record.path}`);
  const before = Buffer.from(record.before || ''),
    after = Buffer.from(record.after || '');
  const expanded = Buffer.concat([before, source, after]);
  for (const marker of record.markers || [])
    if (count(utf8(expanded), marker) !== 1)
      throw Error(`${record.id}: must own its marker exactly once: ${marker}`);
  return { ...record, source, expanded };
}
function validateUnique(records, kind) {
  const ids = new Set(),
    paths = new Set();
  for (const record of records) {
    if (ids.has(record.id)) throw Error(`Duplicate ${kind} record id: ${record.id}`);
    if (paths.has(record.path)) throw Error(`Duplicate/overlapping ${kind} source: ${record.path}`);
    ids.add(record.id);
    paths.add(record.path);
  }
  if (!records.length) throw Error(`The ${kind} manifest is empty`);
}
function validateApp(app, records) {
  const markers = new Set();
  for (const record of records) for (const marker of record.markers || []) markers.add(marker);
  for (const span of requiredSpans) {
    if (!span.name || !span.begin || !span.end) throw Error('Invalid required declaration span');
    markers.add(span.begin);
    markers.add(span.end);
  }
  for (const marker of markers)
    if (count(app, marker) !== 1)
      throw Error(`Assembled app must contain exactly one marker: ${marker}`);
  for (const span of requiredSpans) {
    const begin = app.indexOf(span.begin),
      end = app.indexOf(span.end, begin + span.begin.length);
    if (begin < 0 || end < 0)
      throw Error(`Required declaration span is missing or reversed: ${span.name}`);
  }
  const open = app.indexOf('<script'),
    close = app.indexOf('</script');
  if (open >= 0 || close >= 0)
    throw Error('An app fragment unexpectedly contains an HTML script delimiter');
}
function validateTemplate(prefix, suffix, records) {
  const text = utf8(Buffer.concat([prefix, suffix]));
  for (const record of records)
    for (const marker of record.markers || [])
      if (count(text, marker) !== 1)
        throw Error(
          `Assembled template must contain exactly one marker owned by ${record.id}: ${marker}`
        );
  if (!prefix.toString('utf8').endsWith('<script>'))
    throw Error('The prefix must end at the classic application <script> opener');
  const closing = suffix.toString('utf8');
  if (!closing.startsWith('</script>') || !closing.endsWith('</html>\n'))
    throw Error('The suffix must preserve the original closing script/body/html bytes');
  if (/<script\b[^>]*\btype\s*=\s*["']?module/i.test(text))
    throw Error('HyperFig must not become an ECMAScript module');
}
export function assembleHyperFig(root = defaultRoot) {
  validateUnique(appRecords, 'app');
  validateUnique(templateRecords, 'template');
  const apps = appRecords.map((record) => readRecord(root, record, 'app'));
  const templates = templateRecords.map((record) => readRecord(root, record, 'template'));
  const app = Buffer.concat(apps.map((record) => record.expanded));
  const rawPrefix = templates.find((record) => record.id === 'prefix')?.expanded;
  const prefix = rawPrefix && Buffer.from(expandKatex(utf8(rawPrefix), 'HyperFig prefix'), 'utf8');
  const suffix = templates.find((record) => record.id === 'suffix')?.expanded;
  if (!prefix || !suffix || templates.length !== 2)
    throw Error('Template manifest must own exactly one prefix and one suffix');
  validateApp(utf8(app), apps);
  validateTemplate(prefix, suffix, templates);
  const html = Buffer.concat([prefix, app, suffix]);
  validateKatex(utf8(html), 'generated HyperFig');
  validateLabels(utf8(html), 'generated HyperFig');
  return {
    root,
    html,
    app,
    records: apps,
    templates,
    digest: {
      bytes: html.length,
      sha256: sha256(html),
      appBytes: app.length,
      appSha256: sha256(app),
    },
  };
}
function firstDifference(a, b) {
  const length = Math.min(a.length, b.length);
  let i = 0;
  while (i < length && a[i] === b[i]) i++;
  return i;
}
function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--check') || args.length > 1)
    throw Error('Usage: node scripts/build-hyperfig.mjs [--check]');
  const check = args.includes('--check'),
    result = assembleHyperFig(defaultRoot),
    output = path.join(defaultRoot, outputName);
  if (check) {
    let committed;
    try {
      committed = fs.readFileSync(output);
    } catch (error) {
      throw Error(`Cannot read committed hyperfig.html for --check: ${error.message}`);
    }
    if (!result.html.equals(committed)) {
      const offset = firstDifference(result.html, committed);
      throw Error(
        `Generated HyperFig differs from committed output at byte ${offset}; generated ${result.html.length} bytes/${result.digest.sha256}, committed ${committed.length} bytes/${sha256(committed)}. Run node scripts/build-hyperfig.mjs after reviewing source changes.`
      );
    }
  } else {
    const temp = path.join(defaultRoot, `hyperfig.html.${process.pid}.tmp`);
    try {
      fs.writeFileSync(temp, result.html, { flag: 'wx' });
      fs.renameSync(temp, output);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
  console.log(
    JSON.stringify({
      ok: true,
      mode: check ? 'check' : 'write',
      fragments: result.records.length,
      templateFragments: result.templates.length,
      ...result.digest,
    })
  );
}
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked)
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
