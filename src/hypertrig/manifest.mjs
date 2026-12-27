// Explicit source order for the generated single-file HyperTrig application.
// Shared engine and diagram files remain in src/shared; HyperFig is separate.
export const templateRecords = [
  { id: 'prefix', path: 'src/hypertrig/template/prefix.html' },
  { id: 'suffix', path: 'src/hypertrig/template/suffix.html' },
];
export const katexRecord = {
  id: 'katex',
  path: 'src/shared/katex-0.16.25.html',
};
const labels = {
  id: 'katex-figure-labels',
  path: 'src/shared/katex-figure-labels.js',
  syntax: 'javascript',
  before: '\n// ==== KATEX FIGURE LABELS (shared) ====\n',
  after: '\n// ==== END KATEX FIGURE LABELS (shared) ====\n',
};
const engine = [
  ['gtri-engine-core', 'src/shared/gtri-engine-core.js', '', ''],
  ['gtri-engine-solve', 'src/shared/gtri-engine-solve.js', '', ''],
  ['gtri-engine-identities', 'src/shared/gtri-engine-identities.js', '', ''],
  ['gtri-engine-state', 'src/shared/gtri-engine-state.js', '', ''],
];
const diagram = [
  [
    'gtri-diagram-figures',
    'src/shared/gtri-diagram-figures.js',
    '// ==== GTRI DIAGRAM (shared) ====\n',
    '',
  ],
  ['gtri-diagram-boxes', 'src/shared/gtri-diagram-boxes.js', '', ''],
  ['gtri-diagram-unbounded', 'src/shared/gtri-diagram-unbounded.js', '', ''],
  ['gtri-diagram-layout', 'src/shared/gtri-diagram.js', '', ''],
  [
    'gtri-diagram-svg',
    'src/shared/gtri-diagram-svg.js',
    '',
    '\n// ==== END GTRI DIAGRAM (shared) ====\n',
  ],
];
const symbolic = [
  ['gtri-symbolic-algebra', 'src/hypertrig/gtri-symbolic-algebra.js', '', ''],
  ['gtri-symbolic-tex', 'src/hypertrig/gtri-symbolic-tex.js', '', ''],
  ['gtri-symbolic-laws', 'src/hypertrig/gtri-symbolic-laws.js', '', ''],
];
const record = ([id, path, before, after]) => ({ id, path, syntax: 'javascript', before, after });
const application = [
  '00-page-patterns',
  '01-pattern-mapping',
  '02-inputs-and-state',
  '03-pattern-icons',
  '04-inputs-panel',
  '05-solve-and-identities',
  '06-figure-geometry',
  '07-render-svg',
  '08-export-and-save',
  '09-bootstrap',
].map((id) => ({
  id,
  path: `src/hypertrig/app/${id}.js`,
  syntax: 'javascript',
  after: id === '06-figure-geometry' ? '\n' : '',
}));
export const appRecords = [
  labels,
  ...engine.map(record),
  ...diagram.map(record),
  application[0],
  ...symbolic.map(record),
  ...application.slice(1),
];
export const sharedRegions = [
  [
    engine.map(([, path]) => path),
    '// ==== GTRI ENGINE (pure) ====',
    '// ==== END GTRI ENGINE ====',
  ],
  [
    diagram.map(([, path]) => path),
    '// ==== GTRI DIAGRAM (shared) ====',
    '// ==== END GTRI DIAGRAM (shared) ====',
  ],
  [
    symbolic.map(([, path]) => path),
    '// ==== BEGIN GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
    '// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
  ],
];
export const requiredSpans = [
  {
    name: 'KATEX FIGURE LABELS',
    begin: '// ==== KATEX FIGURE LABELS (shared) ====',
    end: '// ==== END KATEX FIGURE LABELS (shared) ====',
  },
  {
    name: 'GTRI ENGINE',
    begin: '// ==== GTRI ENGINE (pure) ====',
    end: '// ==== END GTRI ENGINE ====',
  },
  {
    name: 'GTRI DIAGRAM',
    begin: '// ==== GTRI DIAGRAM (shared) ====',
    end: '// ==== END GTRI DIAGRAM (shared) ====',
  },
  {
    name: 'GTRI SYMBOLIC FORMULAS',
    begin: '// ==== BEGIN GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
    end: '// ==== END GTRI SYMBOLIC FORMULAS (HyperTrig only) ====',
  },
];
