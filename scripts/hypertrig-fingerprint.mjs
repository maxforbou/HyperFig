import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output = process.argv[2];
if (!output) throw Error('Usage: node scripts/hypertrig-fingerprint.mjs OUTPUT.jsonl');
const { chromium } = await import(
  path.join(root, '.scratch/browser/node_modules/playwright/index.mjs')
);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const records = [];
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('file://' + path.join(root, 'hypertrig.html'));
  await page.waitForFunction(
    () => window.GTRIPage && window.GTRIDiagram && typeof GTRI !== 'undefined'
  );
  for (const pattern of await page.evaluate(() => GTRI.patterns.map((p) => p.name))) {
    const result = await page.evaluate((name) => {
      const figure = GTRIDiagram.figure(name, false),
        ideal = [...name].flatMap((type, index) => (type === 'A' ? [index] : [])),
        pagePattern = ['III', 'IIU', 'IUU', 'UUU'].find(
          (candidate) => [...candidate].filter((type) => type === 'U').length === ideal.length
        ),
        save = GTRI.serializeState({
          pattern: name,
          pagePattern,
          ideal,
          crossed: false,
          given: figure.vertices.map((value) => (value == null ? null : String(value))),
        });
      return { save, svg: exportFigureSVG(figure, 0, 'poincare') };
    }, pattern);
    records.push({
      pattern,
      save: hash(result.save),
      svg: hash(result.svg),
    });
  }
  await page.close();
} finally {
  await browser.close();
}
fs.writeFileSync(output, records.map((record) => JSON.stringify(record)).join('\n') + '\n');
console.log(`${records.length} HyperTrig fingerprints written to ${output}`);
