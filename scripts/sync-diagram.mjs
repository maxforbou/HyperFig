// Share the engine-driven GTRI diagram without touching owner-drawn toolbar icons.
import { sourceText, syncStandalone } from './sync-source-utils.mjs';
const relatives = [
    'src/shared/gtri-diagram-figures.js',
    'src/shared/gtri-diagram-boxes.js',
    'src/shared/gtri-diagram-unbounded.js',
    'src/shared/gtri-diagram.js',
    'src/shared/gtri-diagram-svg.js',
  ],
  mark = '// ==== GTRI DIAGRAM (shared) ====',
  end = '// ==== END GTRI DIAGRAM (shared) ====',
  engineEnd = '// ==== END GTRI ENGINE ====';
const source = relatives.map(sourceText).join(''),
  block = mark + '\n' + source + '\n' + end;
syncStandalone('GTRI diagram', relatives, mark, end, block, engineEnd);
