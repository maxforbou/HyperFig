import './tests/node/05-102b-formatting-is-enforced.test.mjs';
import './tests/node/05-documented-upper-half-plane.test.mjs';
import './tests/node/05-measurements-names-exact-values.test.mjs';
import './tests/node/05-72-custom-pairing-rejects.test.mjs';
import './tests/node/152-math.test.mjs';
import {
  pendingTests,
  testConcurrency,
  testContext,
  testPages,
  githubTestAnnotation,
} from './tests/lib/harness.mjs';
import { playwright } from './tests/lib/browser.mjs';

if (playwright) {
  for (const file of [
    './tests/browser/45-header-menus-are-hit.test.mjs',
    './tests/browser/45-fig-purple-ui-passes.test.mjs',
    './tests/browser/45-arc-radius-inspector-updates.test.mjs',
    './tests/browser/45-dragged-angle-labels-canvas.test.mjs',
    './tests/browser/45-polygon-tool-closes-on.test.mjs',
    './tests/browser/45-selection-opens-its-own.test.mjs',
    './tests/browser/45-tiling-tikz-fills-connected.test.mjs',
    './tests/browser/45-tikz-dialog-disables-margin.test.mjs',
    './tests/browser/45-measurement-scene-value-display.test.mjs',
    './tests/browser/45-56-geometry-ideal-boundaries.test.mjs',
    './tests/browser/45-generalized-triangle-fields-infer.test.mjs',
    './tests/browser/45-63-composition-inverse-matrices.test.mjs',
    './tests/browser/45-70-recentring-preserves-hyperbolic.test.mjs',
    './tests/browser/45-72-saved-isometry-generators.test.mjs',
    './tests/browser/45-77-dirichlet-py-reproduces.test.mjs',
    './tests/browser/45-91-domain-controls-show.test.mjs',
    './tests/browser/45-83-neutral-centred-scrollbars.test.mjs',
    './tests/browser/45-90-92-trim-replaces.test.mjs',
    './tests/browser/45-93-persistent-defaults-export.test.mjs',
    './tests/browser/45-96-polygon-vertex-angle.test.mjs',
    './tests/browser/45-1-autosave-serializes-across.test.mjs',
    './tests/browser/45-3-real-fill-palette.test.mjs',
    './tests/browser/45-99-documentation-renders-every.test.mjs',
    './tests/browser/45-105-one-tiling-button.test.mjs',
    './tests/browser/45-107-direct-trims-arbitrary.test.mjs',
    './tests/browser/45-109-backspace-removes-a.test.mjs',
    './tests/browser/45-111-free-polygon-previews.test.mjs',
    './tests/browser/45-114-real-tiling-clicks.test.mjs',
    './tests/browser/45-116-reflex-labels-sector.test.mjs',
    './tests/browser/45-118b-letter-f-has.test.mjs',
    './tests/browser/45-120-helper-geodesics-select.test.mjs',
    './tests/browser/45-122-objects-disclosures-toggle.test.mjs',
    './tests/browser/45-124-tiling-overrides-agree.test.mjs',
    './tests/browser/45-126-ordinary-right-angle.test.mjs',
    './tests/browser/45-128-gtri-labels-crossed.test.mjs',
    './tests/browser/45-129-directed-repeated-translations.test.mjs',
    './tests/browser/45-131-isometry-controls-words.test.mjs',
    './tests/browser/45-137-radius-ui-exact.test.mjs',
    './tests/browser/45-139c-139e-triangle-labels.test.mjs',
    './tests/browser/45-141e-flattened-svg-labels.test.mjs',
    './tests/browser/45-142b-screen-qualifying-inside.test.mjs',
    './tests/browser/45-145-exact-geodesic-angle.test.mjs',
    './tests/browser/45-145-exact-tangent-ring.test.mjs',
    './tests/browser/45-147-nonconvex-polygons-exact.test.mjs',
    './tests/browser/152-interaction.test.mjs',
    './tests/browser/153-dialogs.test.mjs',
    './tests/browser/154-labels.test.mjs',
    './tests/browser/154h-paper-labels.test.mjs',
    './tests/browser/157-regressions.test.mjs',
    './tests/browser/157b-regressions.test.mjs',
    './tests/browser/157c-regressions.test.mjs',
    './tests/browser/158-regressions.test.mjs',
  ])
    await import(file);
}
if (testConcurrency)
  while (pendingTests.length) {
    const tasks = pendingTests.splice(0, testConcurrency).map((task) => task());
    await Promise.all(tasks);
  }
await Promise.all(pendingTests);
const { passed, failed } = await import('./tests/lib/harness.mjs');
console.log(`\n${passed} checks passed; ${failed} failed.`);
githubTestAnnotation('notice', 'HyperFig tests', `${passed} passed; ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
