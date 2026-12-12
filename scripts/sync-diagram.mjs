// Share the engine-driven GTRI diagram without touching owner-drawn toolbar icons.
import { sourceText, syncStandalone } from './sync-source-utils.mjs';
const relative = 'src/shared/gtri-diagram.js',
  mark = '// ==== GTRI DIAGRAM (shared) ====',
  end = '// ==== END GTRI DIAGRAM (shared) ====',
  engineEnd = '// ==== END GTRI ENGINE ====';
const source = sourceText(relative),
  block = mark + '\n' + source + '\n' + end;
syncStandalone('GTRI diagram', relative, mark, end, block, engineEnd);
