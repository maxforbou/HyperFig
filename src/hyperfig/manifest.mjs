// Explicit source order for the generated single-file HyperFig application.
// Paths are repository-relative. Wrappers contain only original whitespace and
// shared-engine sentinels; no executable application logic lives in this file.
export const templateRecords = [
  {
    id: 'prefix',
    path: 'src/hyperfig/template/prefix.html',
    markers: [
      '<!-- GENERATED BUTTON ICON undoBtn -->',
      '<!-- END GENERATED BUTTON ICON undoBtn -->',
      '<!-- GENERATED BUTTON ICON redoBtn -->',
      '<!-- END GENERATED BUTTON ICON redoBtn -->',
      '<!-- GENERATED MODEL ICON disk -->',
      '<!-- END GENERATED MODEL ICON disk -->',
      '<!-- GENERATED MODEL ICON klein -->',
      '<!-- END GENERATED MODEL ICON klein -->',
      '<!-- GENERATED MODEL ICON halfplane -->',
      '<!-- END GENERATED MODEL ICON halfplane -->',
      '<!-- GENERATED MODEL ICON band -->',
      '<!-- END GENERATED MODEL ICON band -->',
    ],
  },
  {
    id: 'suffix',
    path: 'src/hyperfig/template/suffix.html',
  },
];
export const katexRecord = {
  id: 'katex',
  path: 'src/shared/katex-0.16.25.html',
};
export const appRecords = [
  {
    id: 'autosave',
    path: 'src/hyperfig/app/00-autosave.js',
    syntax: 'javascript',
  },
  {
    id: 'katex-figure-labels',
    path: 'src/shared/katex-figure-labels.js',
    syntax: 'javascript',
    before: '// ==== KATEX FIGURE LABELS (shared) ====\n',
    after: '// ==== END KATEX FIGURE LABELS (shared) ====\n',
  },
  {
    id: 'gtri-engine-core',
    path: 'src/shared/gtri-engine-core.js',
    syntax: 'javascript',
    before: '\n',
    markers: ['// ==== GTRI ENGINE (pure) ===='],
  },
  {
    id: 'gtri-engine-solve',
    path: 'src/shared/gtri-engine-solve.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-engine-identities',
    path: 'src/shared/gtri-engine-identities.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-engine-state',
    path: 'src/shared/gtri-engine-state.js',
    syntax: 'javascript',
    after: '// ==== GTRI DIAGRAM (shared) ====\n',
    markers: ['// ==== END GTRI ENGINE ===='],
  },
  {
    id: 'gtri-diagram-figures',
    path: 'src/shared/gtri-diagram-figures.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-diagram-boxes',
    path: 'src/shared/gtri-diagram-boxes.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-diagram-unbounded',
    path: 'src/shared/gtri-diagram-unbounded.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-diagram-layout',
    path: 'src/shared/gtri-diagram.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-diagram-svg',
    path: 'src/shared/gtri-diagram-svg.js',
    syntax: 'javascript',
  },
  {
    id: 'geometry-core',
    path: 'src/hyperfig/app/03-geometry-core.js',
    syntax: 'javascript',
    markers: [
      '// ==== END GTRI DIAGRAM (shared) ====',
      '// ==== GEOMETRY (pure, Node-testable) ====',
    ],
  },
  {
    id: 'expressions',
    path: 'src/hyperfig/app/03b-expressions.js',
    syntax: 'javascript',
  },
  {
    id: 'curves',
    path: 'src/hyperfig/app/03c-curves.js',
    syntax: 'javascript',
  },
  {
    id: 'tilings',
    path: 'src/hyperfig/app/03d-tilings.js',
    syntax: 'javascript',
    markers: ['// ==== END GEOMETRY ===='],
  },
  {
    id: 'globals',
    path: 'src/hyperfig/app/03z-globals.js',
    syntax: 'javascript',
  },
  {
    id: 'export-tikz-names-macros',
    path: 'src/hyperfig/app/04-tikz-names-macros.js',
    syntax: 'javascript',
    markers: ['// ==== EXPORT (pure, Node-testable) ====', 'const HYPERFIG_VERSION ='],
  },
  {
    id: 'export-tikz-document',
    path: 'src/hyperfig/app/04b-tikz-document.js',
    syntax: 'javascript',
  },
  {
    id: 'export-style-presets',
    path: 'src/hyperfig/app/04c-style-presets.js',
    syntax: 'javascript',
  },
  {
    id: 'export-measurement-text',
    path: 'src/hyperfig/app/04d-measurement-text.js',
    syntax: 'javascript',
    markers: ['// ==== END EXPORT ===='],
  },
  {
    id: 'annotation-isometry-annotation-format',
    path: 'src/hyperfig/app/05-annotation-format.js',
    syntax: 'javascript',
    markers: [
      '// ==== ANNOTATION GEOMETRY (page only; the pure export block never needs the DOM) ====',
      '// ==== END ANNOTATION GEOMETRY ====',
    ],
  },
  {
    id: 'annotation-isometry-isometry',
    path: 'src/hyperfig/app/06-isometry.js',
    syntax: 'javascript',
    markers: ['// ==== ISOMETRY (pure, Node-testable) ====', '// ==== END ISOMETRY ===='],
  },
  {
    id: 'triangle-data',
    path: 'src/shared/triangle-surfaces-data.js',
    syntax: 'javascript',
    before: '// ==== TRIANGLE SURFACES (pure, Node-testable) ====\n',
    after: '\n',
    markers: [],
  },
  {
    id: 'triangle-engine',
    path: 'src/shared/triangle-surfaces-engine.js',
    syntax: 'javascript',
    after:
      '\n// ==== END TRIANGLE SURFACES ====\n// ==== GROUP DOMAIN (pure, Node-testable) ====\n',
    markers: [],
  },
  {
    id: 'group-domain',
    path: 'src/shared/group-domain.js',
    syntax: 'javascript',
    after: '\n// ==== END GROUP DOMAIN ====\n\n// ==== GROUP ACTION (pure, Node-testable) ====\n',
    markers: [],
  },
  {
    id: 'group-action',
    path: 'src/shared/group-action.js',
    syntax: 'javascript',
  },
  {
    id: 'tools',
    path: 'src/hyperfig/app/11-tools.js',
    syntax: 'javascript',
    markers: [
      '// ==== END GROUP ACTION ====',
      '// ==== COORDINATE GRIDS (pure, Node-testable) ====',
      '// ==== END COORDINATE GRIDS ====',
      'const TOOLS',
      'const GENERATED_ICONS',
      '/* BEGIN GENERATED HYPERBOLIC ICONS */',
      '/* END GENERATED HYPERBOLIC ICONS */',
      'const ICONS',
      'const TOOL_GROUPS',
      'const SHORTCUTS',
      'const HINTS',
      '<!-- GENERATED BUTTON ICON fitBtn -->',
      '<!-- END GENERATED BUTTON ICON fitBtn -->',
      '<!-- GENERATED BUTTON ICON themeBtn -->',
      '<!-- END GENERATED BUTTON ICON themeBtn -->',
      '<!-- GENERATED BUTTON ICON movePlaneBtn -->',
      '<!-- END GENERATED BUTTON ICON movePlaneBtn -->',
      '<!-- GENERATED BUTTON ICON centreSelectionBtn -->',
      '<!-- END GENERATED BUTTON ICON centreSelectionBtn -->',
      '<!-- GENERATED BUTTON ICON snapToggle -->',
      '<!-- END GENERATED BUTTON ICON snapToggle -->',
    ],
  },
  {
    id: 'state',
    path: 'src/hyperfig/app/12-state.js',
    syntax: 'javascript',
    markers: ['function clonePreset'],
  },
  {
    id: 'resolution-gtri-resolution',
    path: 'src/hyperfig/app/13-resolution.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-placement',
    path: 'src/hyperfig/app/14-gtri-placement.js',
    syntax: 'javascript',
  },
  {
    id: 'coordinate-grid',
    path: 'src/hyperfig/app/15-coordinate-grid.js',
    syntax: 'javascript',
  },
  {
    id: 'parameters',
    path: 'src/hyperfig/app/15b-parameters.js',
    syntax: 'javascript',
  },
  {
    id: 'frames-export',
    path: 'src/hyperfig/app/15c-frames-export.js',
    syntax: 'javascript',
  },
  {
    id: 'transform-helpers',
    path: 'src/hyperfig/app/16-transform-helpers.js',
    syntax: 'javascript',
  },
  {
    id: 'isometry-meta',
    path: 'src/hyperfig/app/16b-isometry-meta.js',
    syntax: 'javascript',
  },
  {
    id: 'transform-domain-isometry-editor',
    path: 'src/hyperfig/app/17-isometry-editor.js',
    syntax: 'javascript',
  },
  {
    id: 'isometry-dialog',
    path: 'src/hyperfig/app/17b-isometry-dialog.js',
    syntax: 'javascript',
  },
  {
    id: 'transform-domain-geometry-samples',
    path: 'src/hyperfig/app/18-geometry-samples.js',
    syntax: 'javascript',
  },
  {
    id: 'transform-domain-domain-options',
    path: 'src/hyperfig/app/19-domain-options.js',
    syntax: 'javascript',
  },
  {
    id: 'domain-clipping',
    path: 'src/hyperfig/app/20-domain-clipping.js',
    syntax: 'javascript',
  },
  {
    id: 'transform-domain-tiling',
    path: 'src/hyperfig/app/21-tiling.js',
    syntax: 'javascript',
  },
  {
    id: 'model-interaction-measurement-tools',
    path: 'src/hyperfig/app/22-measurement-tools.js',
    syntax: 'javascript',
    markers: [],
  },
  {
    id: 'shortcuts-status',
    path: 'src/hyperfig/app/23-shortcuts-status.js',
    syntax: 'javascript',
    markers: ['const IS_MAC_PLATFORM', 'function formatShortcutLabels'],
  },
  {
    id: 'view-fit',
    path: 'src/hyperfig/app/23b-view-fit.js',
    syntax: 'javascript',
  },
  {
    id: 'screen-coordinates',
    path: 'src/hyperfig/app/23c-screen-coordinates.js',
    syntax: 'javascript',
  },
  {
    id: 'render-helpers',
    path: 'src/hyperfig/app/24-render-helpers.js',
    syntax: 'javascript',
  },
  {
    id: 'render',
    path: 'src/hyperfig/app/24b-render.js',
    syntax: 'javascript',
  },
  {
    id: 'render-katex',
    path: 'src/hyperfig/app/24c-katex.js',
    syntax: 'javascript',
  },
  {
    id: 'render-export-text',
    path: 'src/hyperfig/app/24d-export-text.js',
    syntax: 'javascript',
  },
  {
    id: 'render-schedule-sync',
    path: 'src/hyperfig/app/24e-schedule-sync.js',
    syntax: 'javascript',
  },
  {
    id: 'menus-tools-menus',
    path: 'src/hyperfig/app/25-menus.js',
    syntax: 'javascript',
  },
  {
    id: 'polygon-tool',
    path: 'src/hyperfig/app/26-polygon-tool.js',
    syntax: 'javascript',
  },
  {
    id: 'tiling-mode',
    path: 'src/hyperfig/app/26b-tiling-mode.js',
    syntax: 'javascript',
  },
  {
    id: 'shape-placement',
    path: 'src/hyperfig/app/26c-shape-placement.js',
    syntax: 'javascript',
  },
  {
    id: 'construction-preview',
    path: 'src/hyperfig/app/26d-construction-preview.js',
    syntax: 'javascript',
  },
  {
    id: 'figure-bank',
    path: 'src/hyperfig/app/25b-figure-bank.js',
    syntax: 'javascript',
  },
  {
    id: 'menus-tools-tool-state',
    path: 'src/hyperfig/app/27-tool-state.js',
    syntax: 'javascript',
  },
  {
    id: 'menus-tools-style-editor',
    path: 'src/hyperfig/app/28-style-editor.js',
    syntax: 'javascript',
  },
  {
    id: 'measure-data',
    path: 'src/hyperfig/app/29-measure-data.js',
    syntax: 'javascript',
  },
  {
    id: 'gtri-label-layout',
    path: 'src/hyperfig/app/29b-gtri-label-layout.js',
    syntax: 'javascript',
  },
  {
    id: 'measurement-panel',
    path: 'src/hyperfig/app/29c-measurement-panel.js',
    syntax: 'javascript',
  },
  {
    id: 'annotations',
    path: 'src/hyperfig/app/29d-annotations.js',
    syntax: 'javascript',
  },
  {
    id: 'measurement-label-placement',
    path: 'src/hyperfig/app/29f-label-placement.js',
    syntax: 'javascript',
  },
  {
    id: 'tikz-label-placement',
    path: 'src/hyperfig/app/29g-tikz-label-placement.js',
    syntax: 'javascript',
  },
  {
    id: 'text-inline-edit',
    path: 'src/hyperfig/app/29e-text-inline-edit.js',
    syntax: 'javascript',
  },
  {
    id: 'inspectors-object-and-text-inspector',
    path: 'src/hyperfig/app/30-object-and-text-inspector.js',
    syntax: 'javascript',
  },
  {
    id: 'inspectors-selection-clipboard',
    path: 'src/hyperfig/app/31-selection-clipboard.js',
    syntax: 'javascript',
  },
  {
    id: 'inspectors-style-overrides',
    path: 'src/hyperfig/app/32-style-overrides.js',
    syntax: 'javascript',
  },
  {
    id: 'inspectors-domain-inspector',
    path: 'src/hyperfig/app/33-domain-inspector.js',
    syntax: 'javascript',
  },
  {
    id: 'inspectors-inspector',
    path: 'src/hyperfig/app/34-inspector.js',
    syntax: 'javascript',
  },
  {
    id: 'trim-tool',
    path: 'src/hyperfig/app/35-trim-tool.js',
    syntax: 'javascript',
  },
  {
    id: 'corona-menu',
    path: 'src/hyperfig/app/35b-corona-menu.js',
    syntax: 'javascript',
  },
  {
    id: 'context-items',
    path: 'src/hyperfig/app/35c-context-items.js',
    syntax: 'javascript',
  },
  {
    id: 'context-menu-ui',
    path: 'src/hyperfig/app/35d-context-menu-ui.js',
    syntax: 'javascript',
  },
  {
    id: 'input-point-picking',
    path: 'src/hyperfig/app/36-point-picking.js',
    syntax: 'javascript',
  },
  {
    id: 'input-construction',
    path: 'src/hyperfig/app/37-construction.js',
    syntax: 'javascript',
  },
  {
    id: 'input-view-input',
    path: 'src/hyperfig/app/38-view-input.js',
    syntax: 'javascript',
  },
  {
    id: 'input-scroll-view',
    path: 'src/hyperfig/app/39-scroll-view.js',
    syntax: 'javascript',
  },
  {
    id: 'input-export-tools',
    path: 'src/hyperfig/app/40-export-tools.js',
    syntax: 'javascript',
  },
  {
    id: 'export-items',
    path: 'src/hyperfig/app/41-export-items.js',
    syntax: 'javascript',
  },
  {
    id: 'export-files',
    path: 'src/hyperfig/app/42-export-files.js',
    syntax: 'javascript',
  },
  {
    id: 'scene-files',
    path: 'src/hyperfig/app/43-scene-files.js',
    syntax: 'javascript',
  },
  {
    id: 'bind-ui',
    path: 'src/hyperfig/app/44-bind-ui.js',
    syntax: 'javascript',
  },
  {
    id: 'dialogs',
    path: 'src/hyperfig/app/45a-dialogs.js',
    syntax: 'javascript',
  },
  {
    id: 'keyboard',
    path: 'src/hyperfig/app/45-keyboard.js',
    syntax: 'javascript',
  },
  {
    id: 'bootstrap',
    path: 'src/hyperfig/app/46-bootstrap.js',
    syntax: 'javascript',
    markers: ['window.HyperFigApp'],
  },
];
export const requiredSpans = [
  {
    name: 'GEOMETRY',
    begin: '// ==== GEOMETRY (pure, Node-testable) ====',
    end: '// ==== END GEOMETRY ====',
  },
  {
    name: 'EXPORT',
    begin: '// ==== EXPORT (pure, Node-testable) ====',
    end: '// ==== END EXPORT ====',
  },
  {
    name: 'ISOMETRY',
    begin: '// ==== ISOMETRY (pure, Node-testable) ====',
    end: '// ==== END ISOMETRY ====',
  },
  {
    name: 'COORDINATE GRIDS',
    begin: '// ==== COORDINATE GRIDS (pure, Node-testable) ====',
    end: '// ==== END COORDINATE GRIDS ====',
  },
  {
    name: 'TRIANGLE SURFACES',
    begin: '// ==== TRIANGLE SURFACES (pure, Node-testable) ====',
    end: '// ==== END TRIANGLE SURFACES ====',
  },
  {
    name: 'GROUP DOMAIN',
    begin: '// ==== GROUP DOMAIN (pure, Node-testable) ====',
    end: '// ==== END GROUP DOMAIN ====',
  },
  {
    name: 'GROUP ACTION',
    begin: '// ==== GROUP ACTION (pure, Node-testable) ====',
    end: '// ==== END GROUP ACTION ====',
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
    name: 'TOOLS to ICONS',
    begin: 'const TOOLS',
    end: 'const ICONS',
  },
  {
    name: 'TOOLS to GENERATED_ICONS',
    begin: 'const TOOLS',
    end: 'const GENERATED_ICONS',
  },
  {
    name: 'TOOLS to HINTS',
    begin: 'const TOOLS',
    end: 'const HINTS',
  },
  {
    name: 'ICONS to TOOL_GROUPS',
    begin: 'const ICONS',
    end: 'const TOOL_GROUPS',
  },
  {
    name: 'HINTS to clonePreset',
    begin: 'const HINTS',
    end: 'function clonePreset',
  },
  {
    name: 'TOOL_GROUPS to SHORTCUTS',
    begin: 'const TOOL_GROUPS',
    end: 'const SHORTCUTS',
  },
  {
    name: 'shortcut formatter',
    begin: 'const IS_MAC_PLATFORM',
    end: 'function formatShortcutLabels',
  },
];
