// Explicit source order for the generated single-file HyperFig application.
// Paths are repository-relative. Wrappers contain only original whitespace and
// shared-engine sentinels; no executable application logic lives in this file.
export const templateRecords=[
  {
    "id": "prefix",
    "path": "src/hyperfig/template/prefix.html",
    "markers": [
      "<!-- GENERATED BUTTON ICON undoBtn -->",
      "<!-- END GENERATED BUTTON ICON undoBtn -->",
      "<!-- GENERATED BUTTON ICON redoBtn -->",
      "<!-- END GENERATED BUTTON ICON redoBtn -->",
      "<!-- GENERATED MODEL ICON disk -->",
      "<!-- END GENERATED MODEL ICON disk -->",
      "<!-- GENERATED MODEL ICON klein -->",
      "<!-- END GENERATED MODEL ICON klein -->",
      "<!-- GENERATED MODEL ICON halfplane -->",
      "<!-- END GENERATED MODEL ICON halfplane -->",
      "<!-- GENERATED MODEL ICON band -->",
      "<!-- END GENERATED MODEL ICON band -->"
    ]
  },
  {
    "id": "suffix",
    "path": "src/hyperfig/template/suffix.html"
  }
];
export const appRecords=[
  {
    "id": "prelude",
    "path": "src/hyperfig/app/00-prelude.js",
    "syntax": "javascript"
  },
  {
    "id": "gtri-engine",
    "path": "scripts/gtri-engine.js",
    "syntax": "javascript",
    "before": "\n",
    "after": "// ==== GTRI DIAGRAM (shared) ====\n",
    "markers": [
      "// ==== GTRI ENGINE (pure) ====",
      "// ==== END GTRI ENGINE ====",
      "// ==== GTRI DIAGRAM (shared) ===="
    ]
  },
  {
    "id": "gtri-diagram",
    "path": "scripts/gtri-diagram.js",
    "syntax": "javascript"
  },
  {
    "id": "geometry",
    "path": "src/hyperfig/app/03-geometry.js",
    "syntax": "javascript",
    "markers": [
      "// ==== END GTRI DIAGRAM (shared) ====",
      "// ==== GEOMETRY (pure, Node-testable) ====",
      "// ==== END GEOMETRY ===="
    ]
  },
  {
    "id": "export",
    "path": "src/hyperfig/app/04-export.js",
    "syntax": "javascript",
    "markers": [
      "// ==== EXPORT (pure, Node-testable) ====",
      "const HYPERFIG_VERSION='0.9.0';",
      "// ==== END EXPORT ===="
    ]
  },
  {
    "id": "annotation-isometry",
    "path": "src/hyperfig/app/05-annotation-isometry.js",
    "syntax": "javascript",
    "markers": [
      "// ==== ANNOTATION GEOMETRY (page only; the pure export block never needs the DOM) ====",
      "// ==== END ANNOTATION GEOMETRY ====",
      "// ==== ISOMETRY (pure, Node-testable) ====",
      "// ==== END ISOMETRY ===="
    ]
  },
  {
    "id": "triangle-data",
    "path": "scripts/triangle-surfaces-data.js",
    "syntax": "javascript",
    "before": "// ==== TRIANGLE SURFACES (pure, Node-testable) ====\n",
    "after": "\n",
    "markers": [
      "// ==== TRIANGLE SURFACES (pure, Node-testable) ===="
    ]
  },
  {
    "id": "triangle-engine",
    "path": "scripts/triangle-surfaces-engine.js",
    "syntax": "javascript",
    "after": "\n// ==== END TRIANGLE SURFACES ====\n// ==== GROUP DOMAIN (pure, Node-testable) ====\n",
    "markers": [
      "// ==== END TRIANGLE SURFACES ====",
      "// ==== GROUP DOMAIN (pure, Node-testable) ===="
    ]
  },
  {
    "id": "group-domain",
    "path": "scripts/group-domain.js",
    "syntax": "javascript",
    "after": "\n// ==== END GROUP DOMAIN ====\n\n// ==== GROUP ACTION (pure, Node-testable) ====\n",
    "markers": [
      "// ==== END GROUP DOMAIN ====",
      "// ==== GROUP ACTION (pure, Node-testable) ===="
    ]
  },
  {
    "id": "group-action",
    "path": "scripts/group-action.js",
    "syntax": "javascript"
  },
  {
    "id": "tools",
    "path": "src/hyperfig/app/10-tools.js",
    "syntax": "javascript",
    "markers": [
      "// ==== END GROUP ACTION ====",
      "// ==== COORDINATE GRIDS (pure, Node-testable) ====",
      "// ==== END COORDINATE GRIDS ====",
      "const TOOLS=",
      "const GENERATED_ICONS=",
      "/* BEGIN GENERATED HYPERBOLIC ICONS */",
      "/* END GENERATED HYPERBOLIC ICONS */",
      "const ICONS=",
      "const TOOL_GROUPS=",
      "const SHORTCUTS=",
      "const HINTS=",
      "<!-- GENERATED BUTTON ICON fitBtn -->",
      "<!-- END GENERATED BUTTON ICON fitBtn -->",
      "<!-- GENERATED BUTTON ICON themeBtn -->",
      "<!-- END GENERATED BUTTON ICON themeBtn -->",
      "<!-- GENERATED BUTTON ICON movePlaneBtn -->",
      "<!-- END GENERATED BUTTON ICON movePlaneBtn -->",
      "<!-- GENERATED BUTTON ICON centreSelectionBtn -->",
      "<!-- END GENERATED BUTTON ICON centreSelectionBtn -->",
      "<!-- GENERATED BUTTON ICON snapToggle -->",
      "<!-- END GENERATED BUTTON ICON snapToggle -->"
    ]
  },
  {
    "id": "state",
    "path": "src/hyperfig/app/11-state.js",
    "syntax": "javascript",
    "markers": [
      "function clonePreset"
    ]
  },
  {
    "id": "resolution-gtri",
    "path": "src/hyperfig/app/12-resolution-gtri.js",
    "syntax": "javascript"
  },
  {
    "id": "transform-domain",
    "path": "src/hyperfig/app/13-transform-domain.js",
    "syntax": "javascript"
  },
  {
    "id": "model-interaction",
    "path": "src/hyperfig/app/14-model-interaction.js",
    "syntax": "javascript",
    "markers": [
      "const IS_MAC_PLATFORM=",
      "function formatShortcutLabels"
    ]
  },
  {
    "id": "rendering",
    "path": "src/hyperfig/app/15-rendering.js",
    "syntax": "javascript"
  },
  {
    "id": "menus-tools",
    "path": "src/hyperfig/app/16-menus-tools.js",
    "syntax": "javascript"
  },
  {
    "id": "inspectors",
    "path": "src/hyperfig/app/17-inspectors.js",
    "syntax": "javascript"
  },
  {
    "id": "input",
    "path": "src/hyperfig/app/18-input.js",
    "syntax": "javascript"
  },
  {
    "id": "io-bootstrap",
    "path": "src/hyperfig/app/19-io-bootstrap.js",
    "syntax": "javascript",
    "markers": [
      "window.HyperFigApp=window.HyperDrawApp="
    ]
  }
];
export const requiredSpans=[
  {
    "name": "GEOMETRY",
    "begin": "// ==== GEOMETRY (pure, Node-testable) ====",
    "end": "// ==== END GEOMETRY ===="
  },
  {
    "name": "EXPORT",
    "begin": "// ==== EXPORT (pure, Node-testable) ====",
    "end": "// ==== END EXPORT ===="
  },
  {
    "name": "ISOMETRY",
    "begin": "// ==== ISOMETRY (pure, Node-testable) ====",
    "end": "// ==== END ISOMETRY ===="
  },
  {
    "name": "COORDINATE GRIDS",
    "begin": "// ==== COORDINATE GRIDS (pure, Node-testable) ====",
    "end": "// ==== END COORDINATE GRIDS ===="
  },
  {
    "name": "TRIANGLE SURFACES",
    "begin": "// ==== TRIANGLE SURFACES (pure, Node-testable) ====",
    "end": "// ==== END TRIANGLE SURFACES ===="
  },
  {
    "name": "GROUP DOMAIN",
    "begin": "// ==== GROUP DOMAIN (pure, Node-testable) ====",
    "end": "// ==== END GROUP DOMAIN ===="
  },
  {
    "name": "GROUP ACTION",
    "begin": "// ==== GROUP ACTION (pure, Node-testable) ====",
    "end": "// ==== END GROUP ACTION ===="
  },
  {
    "name": "GTRI ENGINE",
    "begin": "// ==== GTRI ENGINE (pure) ====",
    "end": "// ==== END GTRI ENGINE ===="
  },
  {
    "name": "GTRI DIAGRAM",
    "begin": "// ==== GTRI DIAGRAM (shared) ====",
    "end": "// ==== END GTRI DIAGRAM (shared) ===="
  },
  {
    "name": "TOOLS to ICONS",
    "begin": "const TOOLS=",
    "end": "const ICONS="
  },
  {
    "name": "TOOLS to GENERATED_ICONS",
    "begin": "const TOOLS=",
    "end": "const GENERATED_ICONS="
  },
  {
    "name": "TOOLS to HINTS",
    "begin": "const TOOLS=",
    "end": "const HINTS="
  },
  {
    "name": "ICONS to TOOL_GROUPS",
    "begin": "const ICONS=",
    "end": "const TOOL_GROUPS="
  },
  {
    "name": "HINTS to clonePreset",
    "begin": "const HINTS=",
    "end": "function clonePreset"
  },
  {
    "name": "TOOL_GROUPS to SHORTCUTS",
    "begin": "const TOOL_GROUPS=",
    "end": "const SHORTCUTS="
  },
  {
    "name": "shortcut formatter",
    "begin": "const IS_MAC_PLATFORM=",
    "end": "function formatShortcutLabels"
  }
];
