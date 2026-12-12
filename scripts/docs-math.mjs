// Plain-text math in the hand-written documentation goes through the same KaTeX
// renderer as math() snippets. A <code> example may intentionally show $ delimiters.
// Keep this dependency-free so both the generator and test suite can validate all output.
const TEX_COMMANDS = [
  'operatorname',
  'mathbb',
  'mathcal',
  'mathrm',
  'mathbf',
  'mathsf',
  'mathit',
  'begin',
  'end',
  'overline',
  'underline',
  'pmatrix',
  'bmatrix',
  'matrix',
  'mapsto',
  'to',
  'circ',
  'cdot',
  'cdots',
  'ldots',
  'dots',
  'times',
  'frac',
  'sqrt',
  'arccos',
  'arcsin',
  'arctan',
  'acosh',
  'asinh',
  'atanh',
  'cosh',
  'sinh',
  'tanh',
  'sin',
  'cos',
  'tan',
  'log',
  'exp',
  'infty',
  'alpha',
  'beta',
  'gamma',
  'delta',
  'theta',
  'rho',
  'pi',
  'varepsilon',
  'Phi',
  'Psi',
  'leq',
  'geq',
  'le',
  'ge',
  'pm',
  'mp',
  'max',
  'min',
  'lim',
  'left',
  'right',
  'displaystyle',
  'text',
  'textbf',
  'emph',
  'notin',
  'subseteq',
  'subset',
  'wedge',
  'vee',
  'cap',
  'cup',
];
const BARE_COMMAND = new RegExp('(?<![A-Za-z\\\\])(?:' + TEX_COMMANDS.join('|') + ')\\b');
const CONTROL_CHARACTERS = /[\x00-\x1f\x7f]/;
export function decodeDocumentationEntities(text) {
  const named = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  return String(text).replace(/&(?:amp|lt|gt|quot|#39|#x[0-9a-f]+|#[0-9]+);/gi, (entity) => {
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const hex = /^&#x([0-9a-f]+);$/i.exec(entity),
      decimal = /^&#([0-9]+);$/.exec(entity);
    return hex
      ? String.fromCodePoint(parseInt(hex[1], 16))
      : decimal
        ? String.fromCodePoint(Number(decimal[1]))
        : entity;
  });
}
export function renderDocumentationMath(html, renderToString) {
  return String(html)
    .split(/(<code\b[^>]*>[\s\S]*?<\/code>)/gi)
    .map((chunk, index) => {
      if (index % 2) return chunk;
      return chunk.replace(
        /(?<!\\)\$([^$]+)\$/g,
        (_, formula) =>
          '<span class="math">' + renderToString(decodeDocumentationEntities(formula)) + '</span>'
      );
    })
    .join('');
}
export function findInvalidInlineMath(text) {
  const problems = [];
  for (const match of String(text).matchAll(/(?<!\\)\$([^$]+)\$/g)) {
    const formula = decodeDocumentationEntities(match[1]);
    if (CONTROL_CHARACTERS.test(formula) || BARE_COMMAND.test(formula)) problems.push(formula);
  }
  return problems;
}
