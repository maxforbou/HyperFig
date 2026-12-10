// Write the toolbar and model icons from scripts/icons.json into hyperfig.html.
// The icons themselves are drawn by scripts/icons.py (exact hyperbolic geometry; run it with Python
// after changing a drawing). This script applies the same JSON without Python, and --check verifies it.
// Usage: node scripts/generate-icons.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file=process.argv[2]&&process.argv[2]!=='--check'?process.argv[2]:path.join(root,'hyperfig.html');
const check=process.argv.includes('--check');
const html=fs.readFileSync(file,'utf8');
const {icons,models,buttons={}}=JSON.parse(fs.readFileSync(path.join(root,'scripts','icons.json'),'utf8'));
// Only tools that exist get an icon (an icon may be drawn before its tool lands).
const start=html.indexOf('const TOOLS=['),tools=new Set([...html.slice(start,html.indexOf('];',start)).matchAll(/\['(\w+)',/g)].map(m=>m[1]));
const block='/* BEGIN GENERATED HYPERBOLIC ICONS */\nconst GENERATED_ICONS={\n'+Object.entries(icons).filter(([key])=>tools.has(key)).map(([key,value])=>` ${key}:${JSON.stringify(value)}`).join(',\n')+'\n};\n/* END GENERATED HYPERBOLIC ICONS */';
let output=html.replace(/\/\* BEGIN GENERATED HYPERBOLIC ICONS \*\/[\s\S]*?\/\* END GENERATED HYPERBOLIC ICONS \*\//,()=>block);
for(const[name,body]of Object.entries(buttons)){const re=new RegExp(`<!-- GENERATED BUTTON ICON ${name} -->[\\s\\S]*?<!-- END GENERATED BUTTON ICON ${name} -->`);output=output.replace(re,()=>`<!-- GENERATED BUTTON ICON ${name} -->${body}<!-- END GENERATED BUTTON ICON ${name} -->`);}
for(const[name,body]of Object.entries(models)){const re=new RegExp(`<!-- GENERATED MODEL ICON ${name} -->[\\s\\S]*?<!-- END GENERATED MODEL ICON ${name} -->`);output=output.replace(re,()=>`<!-- GENERATED MODEL ICON ${name} -->${body}<!-- END GENERATED MODEL ICON ${name} -->`);}
const count=Object.keys(icons).filter(key=>tools.has(key)).length;
if(check){if(output!==html){console.error(`${file}: icons are stale; run node scripts/generate-icons.mjs (or python scripts/icons.py)`);process.exitCode=1;}else console.log(JSON.stringify({ok:true,icons:count,models:Object.keys(models).length}));}
else{if(output!==html)fs.writeFileSync(file,output);console.log(JSON.stringify({output:file,icons:count,models:Object.keys(models).length,changed:output!==html}));}
