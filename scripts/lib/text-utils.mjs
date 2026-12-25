import fs from 'node:fs';

export function count(text, needle) {
  let n = 0,
    at = 0;
  if (!needle) throw Error('Empty marker');
  while ((at = text.indexOf(needle, at)) >= 0) {
    n++;
    at += needle.length;
  }
  return n;
}

export function writeAtomicFile(target, text, temporary = `${target}.${process.pid}.tmp`) {
  try {
    fs.writeFileSync(temporary, text, { flag: 'wx' });
    fs.renameSync(temporary, target);
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}
