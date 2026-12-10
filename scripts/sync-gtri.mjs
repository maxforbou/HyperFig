// Copy the one canonical Lorentzian engine into both single-file applications.
import fs from 'node:fs';
const engine=fs.readFileSync('scripts/gtri-engine.js','utf8').trim();
const begin='// ==== GTRI ENGINE (pure) ====',end='// ==== END GTRI ENGINE ====';
for(const file of ['hyperfig.html','hypertrig.html']){
 const html=fs.readFileSync(file,'utf8'),a=html.indexOf(begin),b=html.indexOf(end,a);
 if(a<0||b<0)throw Error(`GTRI block markers missing in ${file}`);
 const updated=html.slice(0,a)+engine+html.slice(b+end.length);
 fs.writeFileSync(file,updated);
}
