import fs from 'node:fs';
import vm from 'node:vm';

// The exact KaTeX 0.16.25 runtime, fonts and licence shipped in both applications.
// Reading the committed bundle keeps documentation generation independent of any
// local npm cache or downloaded package directory.
export function documentationKaTeX() {
  const source = fs.readFileSync(
    new URL('../src/shared/katex-0.16.25.html', import.meta.url),
    'utf8'
  );
  function part(begin, end) {
    const start = source.indexOf(begin);
    if (start < 0) throw Error(`Missing KaTeX bundle marker: ${begin}`);
    const from = start + begin.length,
      stop = source.indexOf(end, from);
    if (stop < 0) throw Error(`Missing KaTeX bundle marker: ${end}`);
    return source.slice(from, stop);
  }
  const script = part('<script id="katex-script">', '</script>'),
    sandbox = { module: { exports: {} }, exports: {} };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(script, sandbox, { filename: 'katex-0.16.25.min.js' });
  const katex = sandbox.module.exports.default || sandbox.module.exports;
  if (katex.version !== '0.16.25' || typeof katex.renderToString !== 'function')
    throw Error('The committed KaTeX 0.16.25 runtime could not be loaded');
  return {
    katex,
    katexCss: part('<style id="katex-style">', '</style>'),
    licence: part('<style id="katex-css">', '</style>').replace(/^ {5}/gm, '').replace(/^\s+/, ''),
  };
}
