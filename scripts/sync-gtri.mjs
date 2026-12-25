// Share the canonical GTRI engine between generated HyperFig and standalone HyperTrig.
import { sourceText, syncStandalone } from './sync-source-utils.mjs';
const relatives = [
    'src/shared/gtri-engine-core.js',
    'src/shared/gtri-engine-solve.js',
    'src/shared/gtri-engine-identities.js',
    'src/shared/gtri-engine-state.js',
  ],
  begin = '// ==== GTRI ENGINE (pure) ====',
  end = '// ==== END GTRI ENGINE ====';
const engine = relatives.map(sourceText).join('');
if (!engine.endsWith(end + '\n'))
  throw Error('GTRI engine must end with its marker and one newline');
syncStandalone('GTRI engine', relatives, begin, end, engine.trimEnd());
