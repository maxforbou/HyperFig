// Share the canonical GTRI engine between generated HyperFig and standalone HyperTrig.
import { sourceText, syncStandalone } from './sync-source-utils.mjs';
const relative = 'src/shared/gtri-engine.js',
  begin = '// ==== GTRI ENGINE (pure) ====',
  end = '// ==== END GTRI ENGINE ====';
const engine = sourceText(relative);
if (!engine.endsWith(end + '\n'))
  throw Error(relative + ': must end with its engine end marker and one newline');
syncStandalone('GTRI engine', relative, begin, end, engine.trimEnd());
