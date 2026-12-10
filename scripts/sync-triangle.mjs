import fs from 'node:fs';
const app=fs.readFileSync('hyperfig.html','utf8'),data=fs.readFileSync('scripts/triangle-surfaces-data.js','utf8'),engine=fs.readFileSync('scripts/triangle-surfaces-engine.js','utf8');
const begin='// ==== TRIANGLE SURFACES (pure, Node-testable) ====',end='// ==== END TRIANGLE SURFACES ====',next='// ==== GROUP DOMAIN (pure, Node-testable) ====';
const block=begin+'\n'+data+'\n'+engine+'\n'+end;
let out;
if(app.includes(begin)&&app.includes(end))out=app.slice(0,app.indexOf(begin))+block+app.slice(app.indexOf(end)+end.length);
else if(app.includes(next))out=app.replace(next,block+'\n'+next);
else throw Error('Triangle-surface insertion point not found');
if(process.argv.includes('--check')){
 if(out!==app){console.error('Triangle-surface engine or data is out of sync; run node scripts/sync-triangle.mjs');process.exitCode=1;}
 else console.log(JSON.stringify({checked:'Triangle-surface engine and data'}));
}else{fs.writeFileSync('hyperfig.html',out);console.log(JSON.stringify({injected:'Triangle-surface engine and data'}));}
