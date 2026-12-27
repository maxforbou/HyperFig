// Isolated assembler checks. No production source or generated HTML is modified.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appRecords, templateRecords, katexRecord } from '../src/hypertrig/manifest.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'hypertrig-build-test-'));
const copy = (file) => {
  const target = path.join(fixture, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
};
const run = () =>
  spawnSync(process.execPath, [path.join(fixture, 'scripts/build-hypertrig.mjs'), '--check'], {
    cwd: fixture,
    encoding: 'utf8',
  });
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
try {
  copy('hypertrig.html');
  copy('scripts/build-hypertrig.mjs');
  copy('scripts/katex-inline.mjs');
  copy('scripts/lib/text-utils.mjs');
  copy('src/hypertrig/manifest.mjs');
  copy(katexRecord.path);
  for (const record of [...appRecords, ...templateRecords]) copy(record.path);
  const syntaxTargets = [
    'src/hypertrig/manifest.mjs',
    'scripts/build-hypertrig.mjs',
    'scripts/test-hypertrig-build.mjs',
    'scripts/katex-inline.mjs',
    'scripts/lib/text-utils.mjs',
    ...appRecords.map((record) => record.path),
  ];
  for (const file of syntaxTargets) {
    const check = spawnSync(process.execPath, ['--check', path.join(root, file)], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(check.status, 0, `${file}: ${check.stderr || check.stdout}`);
  }
  const initial = run();
  assert.equal(initial.status, 0, initial.stderr || initial.stdout);
  const fixtureHtml = fs.readFileSync(path.join(fixture, 'hypertrig.html'), 'utf8'),
    appOpen = fixtureHtml.lastIndexOf('<script>') + 8,
    appClose = fixtureHtml.lastIndexOf('</script>');
  fs.writeFileSync(path.join(fixture, 'assembled-app.js'), fixtureHtml.slice(appOpen, appClose));
  const appSyntax = spawnSync(
    process.execPath,
    ['--check', path.join(fixture, 'assembled-app.js')],
    { cwd: fixture, encoding: 'utf8' }
  );
  assert.equal(appSyntax.status, 0, appSyntax.stderr || appSyntax.stdout);
  const before = sha(path.join(fixture, 'hypertrig.html'));
  const victim = path.join(fixture, 'src/hypertrig/app/00-page-patterns.js');
  fs.appendFileSync(victim, '// Deliberate isolated assembler perturbation.\n');
  const rejected = run();
  assert.equal(
    rejected.status,
    1,
    '--check accepted a perturbed source: ' + rejected.stdout + rejected.stderr
  );
  assert.match(rejected.stderr, /Generated HyperTrig differs from committed output at byte \d+/);
  assert.match(
    rejected.stderr,
    new RegExp(`committed ${fs.statSync(path.join(fixture, 'hypertrig.html')).size} bytes`)
  );
  assert.equal(
    sha(path.join(fixture, 'hypertrig.html')),
    before,
    '--check modified generated output'
  );
  assert.equal(
    fs.readdirSync(fixture).some((name) => /^hypertrig\.html\..*\.tmp$/.test(name)),
    false,
    'atomic temporary file left behind'
  );
  const summary = JSON.parse(initial.stdout);
  console.log(
    JSON.stringify({
      ok: true,
      isolatedPerturbationRejected: true,
      checkDidNotWrite: true,
      javascriptSyntaxChecks: syntaxTargets.length + 1,
      ...summary,
    })
  );
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
