// Assemble HyperFig from its canonical triangle data and engine sources.
import { syncHyperFig } from './sync-source-utils.mjs';
syncHyperFig('Triangle-surface engine and data', [
  'src/shared/triangle-surfaces-data.js',
  'src/shared/triangle-surfaces-engine.js',
]);
