import fs from 'node:fs';
const app=fs.readFileSync('hyperfig.html','utf8'),engine=fs.readFileSync('scripts/group-domain.js','utf8');
const begin='// ==== GROUP DOMAIN (pure, Node-testable) ====',end='// ==== END GROUP DOMAIN ====',next='// ==== COORDINATE GRIDS (pure, Node-testable) ====';
const block=begin+'\n'+engine+'\n'+end;
let out;
if(app.includes(begin)&&app.includes(end))out=app.slice(0,app.indexOf(begin))+block+app.slice(app.indexOf(end)+end.length);
else if(app.includes(next))out=app.replace(next,block+'\n'+next);
else throw Error('Group-domain insertion point not found');
if(process.argv.includes('--check')){
 if(out!==app){console.error('Group-domain engine is out of sync; run node scripts/sync-domain.mjs');process.exitCode=1;}
 else console.log(JSON.stringify({checked:'Group & domain engine',bytes:engine.length}));
}else{fs.writeFileSync('hyperfig.html',out);console.log(JSON.stringify({injected:'Group & domain engine',bytes:engine.length}));}
