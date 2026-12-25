import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output = process.argv[2];
if (!output) throw Error('Usage: node scripts/export-fingerprint.mjs OUTPUT.jsonl');
const { chromium } = await import(
  path.join(root, '.scratch/browser/node_modules/playwright/index.mjs')
);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const targets = fs
  .readdirSync(path.join(root, 'images'))
  .filter((name) => name.endsWith('.json'))
  .sort();
const records = [];
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex');
try {
  const trianglePage = await browser.newPage();
  await trianglePage.goto('file://' + path.join(root, 'hypertrig.html'));
  await trianglePage.waitForFunction(() => window.GTRIPage);
  const placements = await trianglePage.evaluate(() =>
    GTRI.patterns.map((pattern) => {
      const figure = GTRIDiagram.figure(pattern.name, false);
      return {
        variant: pattern.name,
        pattern: pattern.name,
        crossed: false,
        ideal: pattern.types.flatMap((type, index) => (type === 'A' ? [index] : [])),
        given: figure.vertices,
      };
    })
  );
  await trianglePage.close();
  for (const target of [...targets, ...placements]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const isTriangle = typeof target === 'object';
    const url = isTriangle
      ? 'file://' +
        path.join(root, 'hyperfig.html') +
        '#gtri=' +
        encodeURIComponent(JSON.stringify(target))
      : 'file://' + path.join(root, 'hyperfig.html');
    await page.goto(url);
    await page.waitForFunction(() => window.HyperFig?.state);
    if (!isTriangle)
      await page.evaluate(
        (text) => loadScene(text),
        fs.readFileSync(path.join(root, 'images', target), 'utf8')
      );
    for (const model of ['disk', 'halfplane', 'band', 'klein'])
      for (const preset of ['paper', 'plain', 'colour'])
        for (const theme of ['light', 'dark']) {
          const result = await page.evaluate(
            ({ model, preset, theme }) => {
              state.view.model = model;
              state.styles = clonePreset(preset);
              state.theme = theme;
              syncUI();
              render();
              return {
                svg: exportSVG(),
                editable: exportEditableSVG(),
                tikz: makeTikZSources({
                  output: 'standalone',
                  macros: 'inline',
                  size: 'natural',
                  boundary: true,
                }).tex,
                scene: saveText(),
              };
            },
            { model, preset, theme }
          );
          records.push({
            target: isTriangle ? target.variant : target,
            model,
            preset,
            theme,
            svg: hash(result.svg),
            editable: hash(result.editable),
            tikz: hash(result.tikz),
            scene: hash(result.scene),
          });
        }
    await page.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(output, records.map((record) => JSON.stringify(record)).join('\n') + '\n');
console.log(`${records.length} export fingerprints written to ${output}`);
