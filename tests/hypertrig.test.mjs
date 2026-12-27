import { failed, passed, pendingTests } from './hypertrig/lib/harness.mjs';

import './hypertrig/00-engine-page.test.mjs';
import './hypertrig/01-solving.test.mjs';
import './hypertrig/02-page-klein.test.mjs';
import './hypertrig/03-symbolic.test.mjs';
import './hypertrig/04-browser-foundations.test.mjs';
import './hypertrig/05-icons.test.mjs';
import './hypertrig/06-browser-ui.test.mjs';
import './hypertrig/07-shared-diagrams.test.mjs';
import './hypertrig/08-labels-and-notation.test.mjs';
import './hypertrig/09-state-and-paper.test.mjs';

function status0() {
  return false;
}
await Promise.all(pendingTests);
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
